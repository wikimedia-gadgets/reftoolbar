'use strict';

const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Mwn } = require('mwn');
const { server, switchGadget } = require('../../scripts/dev-server.js');

afterEach(() => {
	if (server.listening) {
		server.close();
	}
});

async function listen() {
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	return `http://127.0.0.1:${server.address().port}/`;
}

test('serves one uncached script in dependency order', async () => {
	const url = await listen();
	const response = await fetch(url);
	expect(response.status).toBe(200);
	expect(response.headers.get('content-type')).toMatch(/javascript/);
	expect(response.headers.get('cache-control')).toBe('no-store');
	const bundle = await response.text();
	expect(bundle).toMatch(/^mw\.loader\.using\(\['mediawiki\.util', 'mediawiki\.api'\]\)/);
	const css = readFileSync(path.join(__dirname, '../../src/main.css'), 'utf8');
	expect(bundle).toContain(`mw.util.addCSS(${JSON.stringify(css)})`);
	let index = -1;
	for (const name of ['loader', 'base', 'main', 'messages-en', 'config']) {
		// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed list of local scripts.
		const source = readFileSync(path.join(__dirname, '../../src', name + '.js'), 'utf8');
		const position = bundle.indexOf(source);
		expect(position).toBeGreaterThan(index);
		index = position;
	}
});

test('shutdown during disable waits for the preference write before re-enabling', async () => {
	await listen();
	jest.spyOn(console, 'log').mockImplementation(() => {});
	const writes = [];
	jest.spyOn(Mwn, 'init').mockImplementation(async () => ({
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
	expect(writes).toEqual([['gadget-refToolbar', '0'], ['gadget-refToolbar', '1']]);
});
