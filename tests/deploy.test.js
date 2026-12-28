'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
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
		page('RefToolbar.js', 'main.js'),
		page('RefToolbarConfig.js', 'config.js'),
		page('RefToolbarMessages-en.js', 'messages-en.js')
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
			assert.match(params.summary, /^Deploying from commit [a-f0-9]{40}$/);
		}
	}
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
	revision.slots.main.content = '// manual change';
	await deploy({ ...options, site });
	assert.ok(calls.every((c) => c.request.url === site));
	const edits = calls.filter((c) => c.params.action === 'edit');
	assert.equal(edits.length, 1);
	assert.equal(edits[0].params.title, pages[0].title);
	assert.equal(edits[0].params.text, loader.trimEnd());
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
