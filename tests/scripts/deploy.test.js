'use strict';

const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { Mwn } = require('mwn');
const { deploy } = require('../../scripts/deploy.js');

const enwiki = 'https://en.wikipedia.org/w/api.php';
const testwiki = 'https://test.wikipedia.org/w/api.php';
const options = { site: enwiki, accessToken: 'mock-access-token' };

// Run the deployment script's Git commands in the fixture for the history test.
let mockGitDir;
jest.mock('node:child_process', () => {
	const childProcess = jest.requireActual('node:child_process');
	return {
		...childProcess,
		execFileSync(file, args, opts) {
			if (file === 'git' && mockGitDir) {
				opts = { ...opts, cwd: mockGitDir };
			}
			return childProcess.execFileSync(file, args, opts);
		}
	};
});

afterEach(() => {
	if (mockGitDir) {
		rmSync(mockGitDir, { recursive: true, force: true });
		mockGitDir = undefined;
	}
});

function page(title, file, contentmodel = 'javascript') {
	// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed test filenames.
	const content = readFileSync(path.join(__dirname, '../../src', file), 'utf8');
	return {
		title: 'MediaWiki:' + title,
		revisions: [{ slots: { main: { contentmodel, content } } }]
	};
}

function mockWiki() {
	jest.spyOn(console, 'log').mockImplementation(() => {});
	const pages = [
		page('Gadget-refToolbar.js', 'loader.js'),
		page('Gadget-refToolbarBase.js', 'base.js'),
		page('Gadget-refToolbarMain.js', 'main.js'),
		page('Gadget-refToolbarConfig.js', 'config.js'),
		page('Gadget-refToolbarMessages-en.js', 'messages-en.js'),
		page('Gadget-refToolbar.css', 'main.css', 'css')
	];
	const calls = [];
	const response = { query: { pages } };
	const siteInfo = {
		general: {}, namespaces: {}, namespacealiases: [], userinfo: { rights: [] },
		tokens: { csrftoken: 'mock-csrf-token' }
	};
	const results = [];
	// Exercise mwn's login, OAuth headers, request encoding and error handling offline.
	jest.spyOn(Mwn.prototype, 'rawRequest').mockImplementation(async (request) => {
		let params = request.params;
		if (typeof request.data === 'string') {
			params = Object.fromEntries(new URLSearchParams(request.data));
		} else if (request.data) {
			// Larger scripts use multipart/form-data.
			const body = new Response(request.data.getBuffer(), {
				headers: request.data.getHeaders()
			});
			params = Object.fromEntries(await body.formData());
		}
		calls.push({ request, params });
		if (params.type === 'login') {
			return { data: { query: { tokens: { logintoken: 'mock-login-token' } } } };
		}
		if (params.action === 'login') {
			return { data: { login: { result: 'Success' } } };
		}
		if (params.meta) {
			return { data: { query: siteInfo } };
		}
		if (params.action === 'query') {
			return { data: response };
		}
		expect(params.action).toBe('edit');
		return { data: results.shift() || { edit: { result: 'Success', newrevid: 123 } } };
	});
	return { pages, calls, response, results };
}

for (const site of [enwiki, testwiki]) {
	test('dry run checks all pages anonymously on ' + site, async () => {
		const { calls, pages } = mockWiki();
		await deploy({ ...options, site, dryRun: true, username: 'Test', password: 'mock' });
		expect(calls).toHaveLength(1);
		const { request, params } = calls[0];
		expect(request.url).toBe(site);
		expect(request.method).toBe('get');
		expect(request.headers.Authorization).toBeUndefined();
		expect(params.meta).toBeUndefined();
		expect(params.rvprop).toBe('content|comment');
		expect(params.titles.split('|').sort()).toEqual(pages.map((p) => p.title).sort());
	});

	test('a missing stylesheet stops deployment before any writes on ' + site, async () => {
		const { calls, pages } = mockWiki();
		pages[5] = { title: pages[5].title, missing: true };
		pages[2].revisions[0].slots.main.content = '// old main script';
		await expect(deploy({ ...options, site })).rejects.toThrow(pages[5].title);
		expect(calls.every((c) => c.params.action === 'query')).toBe(true);
	});
}

test('unchanged pages are skipped', async () => {
	const { calls } = mockWiki();
	await deploy(options);
	expect(calls.map((c) => c.params.action)).toEqual(['query', 'query']);
});

test('an existing stylesheet is updated without recreating it', async () => {
	const { calls, pages } = mockWiki();
	pages[5].revisions[0].slots.main.content = '/* old styles */';
	await deploy(options);
	const edits = calls.filter((c) => c.params.action === 'edit');
	expect(edits).toHaveLength(1);
	expect(edits[0].params).toMatchObject({ title: pages[5].title, nocreate: '1' });
});

test('saves only changed pages with OAuth and the loader last', async () => {
	const { calls, pages } = mockWiki();
	const loader = pages[0].revisions[0].slots.main.content;
	pages[0].revisions[0].slots.main.content = '// old loader';
	pages[1].revisions[0].slots.main.content = '// old base';
	await deploy({ ...options, username: 'Ignored', password: 'ignored' });
	const edits = calls.filter((c) => c.params.action === 'edit');
	expect(edits.map((c) => c.params.title)).toEqual([pages[1].title, pages[0].title]);
	expect(edits[1].params.text).toBe(loader.trimEnd());
	for (const { request, params } of calls) {
		expect(request.url).toBe(enwiki);
		expect(request.headers.Authorization).toBe('Bearer mock-access-token');
		expect(params.assert).toBe('user');
	}
	for (const { params } of edits) {
		expect(params.nocreate).toBe('1');
		expect(params.summary).toMatch(/^Repo at [a-f0-9]+: .+/);
	}
});

test('summaries list only new commits for each page in chronological order', async () => {
	const { calls, pages } = mockWiki();
	// Give the deployment script a known history even in a shallow CI checkout.
	mockGitDir = mkdtempSync(path.join(tmpdir(), 'reftoolbar-'));
	function git(...args) {
		return execFileSync('git', args, { cwd: mockGitDir, encoding: 'utf8' }).trim();
	}
	git('init', '--quiet');
	// eslint-disable-next-line security/detect-non-literal-fs-filename -- Private temporary repository.
	mkdirSync(path.join(mockGitDir, 'src'));
	function commit(file, message) {
		// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed fixture files.
		writeFileSync(path.join(mockGitDir, 'src', file), message);
		git('add', 'src');
		git('-c', 'user.name=Test', '-c', 'user.email=test@example.org',
			'-c', 'commit.gpgSign=false', 'commit', '-qm', message);
		return git('rev-parse', '--short', 'HEAD');
	}
	const initial = commit('loader.js', 'Already deployed');
	const base = commit('base.js', 'Original base');
	const imported = 'Imported configuration\n\nWiki-Revision: https://example.org/?oldid=123';
	commit('config.js', imported);
	commit('config.js', 'Add a field');
	commit('loader.js', 'loader: Load earlier.');
	commit('base.js', 'Update base');
	commit('config.js', 'Fix a label');
	commit('loader.js', 'Check the editor');
	commit('main.js', '📝'.repeat(510));
	const head = git('rev-parse', '--short', 'HEAD');
	pages[0].revisions[0].comment = `Repo at ${initial}: Already deployed`;
	pages[1].revisions[0].comment = `Repo at ${base}: Original base`;
	pages[2].revisions[0].comment = 'Repo at deadbeef: Unavailable commit';
	pages[3].revisions[0].slots.main.content = imported;
	for (const p of pages.slice(0, 3)) {
		p.revisions[0].slots.main.content = '// old version';
	}
	await deploy(options);
	const summaries = calls.filter((c) => c.params.action === 'edit').map((c) => c.params.summary);
	expect(summaries[0]).toBe(`Repo at ${head}: Update base`);
	expect(summaries[1]).toBe(`Repo at ${head}: Add a field; Fix a label`);
	expect(summaries[2]).toMatch(/^Repo at [a-f0-9]+: 📝+…$/u);
	expect(Array.from(summaries[2]).length).toBe(500);
	expect(summaries[3]).toBe(`Repo at ${head}: Load earlier; Check the editor`);
});

test('local bot password login permits a loader update on testwiki', async () => {
	const { calls, pages } = mockWiki();
	pages[0].revisions[0].slots.main.content = '// old loader';
	await deploy({ site: testwiki, username: 'Example@RefToolbar', password: 'mock' });
	const login = calls.find((c) => c.params.action === 'login');
	expect(login.params.lgname).toBe('Example@RefToolbar');
	expect(login.params.lgpassword).toBe('mock');
	expect(login.params.lgtoken).toBe('mock-login-token');
	for (const { request } of calls) {
		expect(request.headers.Authorization).toBeUndefined();
		expect(request.url).toBe(testwiki);
	}
	const edit = calls.at(-1).params;
	expect(edit.action).toBe('edit');
	expect(edit.title).toBe(pages[0].title);
	expect(edit.assert).toBe('user');
});

test('overwrites direct edits on a custom wiki', async () => {
	const { calls, pages } = mockWiki();
	const site = 'http://localhost:4000/api.php';
	const revision = pages[0].revisions[0];
	const loader = revision.slots.main.content;
	const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
	revision.comment = `Repo at ${head}: Previous deployment`;
	revision.slots.main.content = '// manual change';
	await deploy({ ...options, site });
	expect(calls.every((c) => c.request.url === site)).toBe(true);
	const edits = calls.filter((c) => c.params.action === 'edit');
	expect(edits).toHaveLength(1);
	expect(edits[0].params.title).toBe(pages[0].title);
	expect(edits[0].params.text).toBe(loader.trimEnd());
	expect(edits[0].params.summary).toBe(`Repo at ${head}: sync with GitHub`);
});

test('warnings and missing pages abort before writes', async () => {
	const { calls, response, pages } = mockWiki();
	pages[1].revisions[0].slots.main.content = '// old base';
	response.warnings = { main: { warnings: 'Simulated truncated response' } };
	await expect(deploy(options)).rejects.toThrow(/warning/);
	delete response.warnings;
	pages.shift();
	await expect(deploy(options)).rejects.toThrow(/unreadable/);
	expect(calls.every((c) => c.params.action === 'query')).toBe(true);
});

test('a rejected edit stops the deployment before later pages', async () => {
	const { calls, pages, results } = mockWiki();
	for (const p of pages) {
		p.revisions[0].slots.main.content = '// old version';
	}
	results.push({ edit: { result: 'Success', newrevid: 123 } }, { error: { code: 'protectedpage' } });
	await expect(deploy(options)).rejects.toThrow(/protectedpage/);
	expect(calls.filter((c) => c.params.action === 'edit')).toHaveLength(2);
});

test('mwn rejects incomplete local credentials before making a request', async () => {
	const { calls } = mockWiki();
	await expect(deploy({ site: testwiki, username: 'Example' }))
		.rejects.toMatchObject({ code: 'mwn_nologincredentials' });
	expect(calls).toHaveLength(0);
});
