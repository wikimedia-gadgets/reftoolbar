'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { Mwn } = require('mwn');
const { deploy } = require('../scripts/deploy.js');

const enwiki = 'https://en.wikipedia.org/w/api.php';
const testwiki = 'https://test.wikipedia.org/w/api.php';
const options = { site: enwiki, accessToken: 'mock-access-token' };

function page(title, file) {
	// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed test filenames.
	const content = readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
	return {
		title: 'MediaWiki:' + title,
		revisions: [{ slots: { main: { contentmodel: 'javascript', content } } }]
	};
}

function mockWiki(t) {
	t.mock.method(console, 'log', () => {});
	const pages = [
		page('Gadget-refToolbar.js', 'loader.js'),
		page('Gadget-refToolbarBase.js', 'base.js'),
		page('Gadget-refToolbarMain.js', 'main.js'),
		page('Gadget-refToolbarConfig.js', 'config.js'),
		page('Gadget-refToolbarMessages-en.js', 'messages-en.js')
	];
	const calls = [];
	const response = { query: { pages } };
	const siteInfo = {
		general: {}, namespaces: {}, namespacealiases: [], userinfo: { rights: [] },
		tokens: { csrftoken: 'mock-csrf-token' }
	};
	const results = [];
	// Exercise mwn's login, OAuth headers, request encoding and error handling offline.
	t.mock.method(Mwn.prototype, 'rawRequest', async (request) => {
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
		assert.equal(params.action, 'edit');
		return { data: results.shift() || { edit: { result: 'Success', newrevid: 123 } } };
	});
	return { pages, calls, response, results };
}

for (const site of [enwiki, testwiki]) {
	test('dry run checks all five pages anonymously on ' + site, async (t) => {
		const { calls, pages } = mockWiki(t);
		await deploy({ ...options, site, dryRun: true, username: 'Test', password: 'mock' });
		assert.equal(calls.length, 1);
		const { request, params } = calls[0];
		assert.equal(request.url, site);
		assert.equal(request.method, 'get');
		assert.equal(request.headers.Authorization, undefined);
		assert.equal(params.meta, undefined);
		assert.equal(params.rvprop, 'content|comment');
		assert.deepEqual(params.titles.split('|').sort(), pages.map((p) => p.title).sort());
	});
}

test('unchanged pages are skipped', async (t) => {
	const { calls } = mockWiki(t);
	await deploy(options);
	assert.deepEqual(calls.map((c) => c.params.action), ['query', 'query']);
});

test('saves only changed pages with OAuth and the loader last', async (t) => {
	const { calls, pages } = mockWiki(t);
	const loader = pages[0].revisions[0].slots.main.content;
	pages[0].revisions[0].slots.main.content = '// old loader';
	pages[1].revisions[0].slots.main.content = '// old base';
	await deploy({ ...options, username: 'Ignored', password: 'ignored' });
	const edits = calls.filter((c) => c.params.action === 'edit');
	assert.deepEqual(edits.map((c) => c.params.title), [pages[1].title, pages[0].title]);
	assert.equal(edits[1].params.text, loader.trimEnd());
	for (const { request, params } of calls) {
		assert.equal(request.url, enwiki);
		assert.equal(request.headers.Authorization, 'Bearer mock-access-token');
		assert.equal(params.assert, 'user');
		if (params.action === 'edit') {
			assert.equal(params.nocreate, '1');
			assert.match(params.summary, /^Repo at [a-f0-9]+: .+/);
		}
	}
});

test('summaries list only new commits for each page in chronological order', async (t) => {
	const { calls, pages } = mockWiki(t);
	const dir = mkdtempSync(path.join(tmpdir(), 'reftoolbar-'));
	const env = process.env;
	t.after(() => {
		process.env = env;
		rmSync(dir, { recursive: true, force: true });
	});
	// Give the deployment script a known history even in a shallow CI checkout.
	function git(...args) {
		return execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
	}
	git('init', '--quiet');
	process.env = { ...env, GIT_DIR: path.join(dir, '.git'), GIT_WORK_TREE: dir };
	// eslint-disable-next-line security/detect-non-literal-fs-filename -- Private temporary repository.
	mkdirSync(path.join(dir, 'src'));
	function commit(file, message) {
		// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed fixture files.
		writeFileSync(path.join(dir, 'src', file), message);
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
	assert.equal(summaries[0], `Repo at ${head}: Update base`);
	assert.equal(summaries[1], `Repo at ${head}: Add a field; Fix a label`);
	assert.match(summaries[2], /^Repo at [a-f0-9]+: 📝+…$/u);
	assert.equal(Array.from(summaries[2]).length, 500);
	assert.equal(summaries[3], `Repo at ${head}: Load earlier; Check the editor`);
});

test('local bot password login permits a loader update on testwiki', async (t) => {
	const { calls, pages } = mockWiki(t);
	pages[0].revisions[0].slots.main.content = '// old loader';
	await deploy({ site: testwiki, username: 'Example@RefToolbar', password: 'mock' });
	const login = calls.find((c) => c.params.action === 'login');
	assert.equal(login.params.lgname, 'Example@RefToolbar');
	assert.equal(login.params.lgpassword, 'mock');
	assert.equal(login.params.lgtoken, 'mock-login-token');
	assert.ok(calls.every((c) => !c.request.headers.Authorization && c.request.url === testwiki));
	const edit = calls.at(-1).params;
	assert.equal(edit.action, 'edit');
	assert.equal(edit.title, pages[0].title);
	assert.equal(edit.assert, 'user');
});

test('overwrites direct edits on a custom wiki', async (t) => {
	const { calls, pages } = mockWiki(t);
	const site = 'http://localhost:4000/api.php';
	const revision = pages[0].revisions[0];
	const loader = revision.slots.main.content;
	const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
	revision.comment = `Repo at ${head}: Previous deployment`;
	revision.slots.main.content = '// manual change';
	await deploy({ ...options, site });
	assert.ok(calls.every((c) => c.request.url === site));
	const edits = calls.filter((c) => c.params.action === 'edit');
	assert.equal(edits.length, 1);
	assert.equal(edits[0].params.title, pages[0].title);
	assert.equal(edits[0].params.text, loader.trimEnd());
	assert.equal(edits[0].params.summary, `Repo at ${head}: sync with GitHub`);
});

test('warnings and missing pages abort before writes', async (t) => {
	const { calls, response, pages } = mockWiki(t);
	pages[1].revisions[0].slots.main.content = '// old base';
	response.warnings = { main: { warnings: 'Simulated truncated response' } };
	await assert.rejects(deploy(options), /warning/);
	delete response.warnings;
	pages.shift();
	await assert.rejects(deploy(options), /unreadable/);
	assert.ok(calls.every((c) => c.params.action === 'query'));
});

test('a rejected edit stops the deployment before later pages', async (t) => {
	const { calls, pages, results } = mockWiki(t);
	for (const p of pages) {
		p.revisions[0].slots.main.content = '// old version';
	}
	results.push({ edit: { result: 'Success', newrevid: 123 } }, { error: { code: 'protectedpage' } });
	await assert.rejects(deploy(options), /protectedpage/);
	assert.equal(calls.filter((c) => c.params.action === 'edit').length, 2);
});

test('mwn rejects incomplete local credentials before making a request', async (t) => {
	const { calls } = mockWiki(t);
	await assert.rejects(deploy({ site: testwiki, username: 'Example' }),
		{ code: 'mwn_nologincredentials' });
	assert.equal(calls.length, 0);
});
