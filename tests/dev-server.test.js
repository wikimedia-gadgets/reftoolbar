'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { Mwn } = require('mwn');
const { server, switchGadget } = require('../scripts/dev-server.js');

async function listen(t) {
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	t.after(() => {
		if (server.listening) {
			server.close();
		}
	});
	return `http://127.0.0.1:${server.address().port}/`;
}

test('serves one uncached script in dependency order', async (t) => {
	const url = await listen(t);
	const response = await fetch(url);
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type'), /javascript/);
	assert.equal(response.headers.get('cache-control'), 'no-store');
	const bundle = await response.text();
	assert.match(bundle, /^mw\.loader\.using\('mediawiki\.util'\)/);
	let index = -1;
	for (const name of ['loader', 'base', 'main', 'messages-en', 'config']) {
		// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed list of local scripts.
		const source = readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8');
		const position = bundle.indexOf(source);
		assert.ok(position > index, name);
		index = position;
	}
});

test('shutdown during disable waits for the preference write before re-enabling', async (t) => {
	await listen(t);
	t.mock.method(console, 'log', () => {});
	const writes = [];
	t.mock.method(Mwn, 'init', async () => ({
		async saveOption(name, value) {
			if (value === '0') {
				server.close();
				await once(server, 'close');
			}
			writes.push([name, value]);
			return { options: 'success' };
		}
	}));
	await switchGadget({ API_URL: 'https://example.org/w/api.php', ACCESS_TOKEN: 'mock' });
	assert.deepEqual(writes, [['gadget-refToolbar', '0'], ['gadget-refToolbar', '1']]);
});
