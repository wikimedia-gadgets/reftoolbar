'use strict';

const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Mwn } = require('mwn');

// Keep the scripts in the same order as the refToolbar entry in gadget-definition.txt.
const scripts = ['loader', 'base', 'main', 'messages-en', 'config'];

const server = http.createServer((req, res) => {
	res.setHeader('Access-Control-Allow-Origin', '*');
	res.setHeader('Access-Control-Allow-Private-Network', 'true');
	res.setHeader('Cache-Control', 'no-store');
	if (req.method === 'OPTIONS') {
		res.writeHead(204).end();
		return;
	}
	if (req.url.split('?')[0] !== '/') {
		res.writeHead(404).end();
		return;
	}

	try {
		const css = readFileSync(path.join(__dirname, '../src/main.css'), 'utf8');
		const bundle = scripts.map((name) => {
			const file = path.join(__dirname, '../src', name + '.js');
			// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed script list above.
			return readFileSync(file, 'utf8');
		}).join('\n;\n');

		const code = `mw.loader.using(['mediawiki.util', 'mediawiki.api']).then(function () {
mw.util.addCSS(${JSON.stringify(css)});
${bundle}
});
`;
		res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
		res.end(code);
	} catch (err) {
		console.error(err.message);
		res.writeHead(500).end();
	}
});

async function setGadget(bot, value) {
	const result = await bot.saveOption('gadget-refToolbar', value);
	if (result.options !== 'success' || result.warnings?.options) {
		throw new Error('The wiki did not accept the gadget preference.');
	}
}

async function switchGadget(env) {
	const { API_URL: apiUrl, ACCESS_TOKEN: token, USERNAME: username, PASSWORD: password } = env;
	if (!apiUrl || (!token && !(username && password))) {
		console.log('Disable RefToolbar manually in Special:Preferences or configure wiki credentials in .env.');
		return;
	}

	const host = new URL(apiUrl).host;
	const bot = await Mwn.init({
		apiUrl,
		...(token ? { OAuth2AccessToken: token } : { username, password }),
		userAgent: 'RefToolbar-dev/1.0 (https://github.com/wikimedia-gadgets/reftoolbar)',
		defaultParams: { assert: 'user' },
		silent: true
	});
	if (!server.listening) {
		return;
	}

	// If we stop during the first request, wait for it to finish before re-enabling.
	const stopped = once(server, 'close');
	await setGadget(bot, '0');
	console.log(`Disabled RefToolbar on ${host}.`);
	await stopped;
	await setGadget(bot, '1');
	console.log(`Re-enabled RefToolbar on ${host}.`);
}

if (require.main === module) {
	const port = Number(process.env.PORT) || 5511;
	server.listen(port, '127.0.0.1', () => {
		console.log('Add this to your common.js:');
		console.log(`mw.loader.load('http://localhost:${port}');`);
		console.log('Refresh the edit page to load local changes. Press Ctrl+C to stop.');
		process.on('SIGINT', () => server.close());
		process.on('SIGTERM', () => server.close());
		switchGadget(process.env).catch((err) => {
			console.error(`Could not ${server.listening ? 'disable' : 're-enable'} RefToolbar: ${err.message}`);
			console.error('Check Special:Preferences manually.');
			process.exitCode = 1;
		});
	});
}

module.exports = { server, switchGadget };
