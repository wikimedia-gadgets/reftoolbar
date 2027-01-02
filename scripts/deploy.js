'use strict';

const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Mwn } = require('mwn');

const ROOT = path.resolve(__dirname, '..');
const REPO = 'https://github.com/wikimedia-gadgets/reftoolbar';
const ENWIKI = 'https://en.wikipedia.org/w/api.php';

// Publish the entry point last.
const TARGETS = [
	{ file: 'src/main.css', title: 'MediaWiki:Gadget-refToolbar.css' },
	{ file: 'src/base.js', title: 'MediaWiki:Gadget-refToolbarBase.js' },
	{ file: 'src/config.js', title: 'MediaWiki:Gadget-refToolbarConfig.js' },
	{ file: 'src/messages-en.js', title: 'MediaWiki:Gadget-refToolbarMessages-en.js' },
	{ file: 'src/main.js', title: 'MediaWiki:Gadget-refToolbarMain.js' },
	{ file: 'src/loader.js', title: 'MediaWiki:Gadget-refToolbar.js' }
];

function git(...args) {
	return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' }).trimEnd();
}

function buildEditSummary(file, commit, { comment = '', slots }) {
	const previous = comment.match(/^Repo at ([a-f0-9]{4,40}):/)?.[1];
	// Fall back to the latest change to this file when we have no usable deployment marker.
	let range = ['-1', commit];
	if (previous) {
		try {
			git('merge-base', '--is-ancestor', previous, commit);
			range = ['--reverse', previous + '..' + commit];
		} catch {
			// The previous commit may be missing or on a different branch.
		}
	} else {
		// Before the first deployment the wiki may still have the imported version.
		const imported = git('log', '-1', '--format=%H', '--grep=^Wiki-Revision:', commit, '--', file);
		if (imported && git('show', imported + ':' + file) === slots.main.content.trimEnd()) {
			range = ['--reverse', imported + '..' + commit];
		}
	}
	const log = git('log', '--no-merges', '--format=%s', ...range, '--', file);
	const messages = log.split('\n')
		.map((subject) => subject.replace(/^\S+(?::| -) /, '').replace(/\.$/, ''))
		.filter(Boolean);
	const summary = `Repo at ${commit}: ${messages.join('; ') || 'sync with GitHub'}`;

	// MediaWiki counts Unicode code points. String.slice() could split a surrogate pair.
	const chars = Array.from(summary);
	return chars.length > 500 ? chars.slice(0, 499).join('') + '…' : summary;
}

async function deploy({ site, accessToken, username, password, dryRun = false }) {
	if (dryRun) {
		site ||= ENWIKI;
	}

	const commit = git('rev-parse', '--short', 'HEAD');
	const targets = TARGETS.map((target) => {
		// eslint-disable-next-line security/detect-non-literal-fs-filename -- Fixed TARGETS list.
		const text = readFileSync(path.join(ROOT, target.file), 'utf8').trimEnd();
		if (!text) {
			throw new Error('Empty file: ' + target.file);
		}
		return { ...target, text };
	});

	console.log(`${dryRun ? 'Dry run: ' : ''}${site} @ ${commit}`);

	const options = {
		apiUrl: site,
		userAgent: 'RefToolbar-deploy/1.0 (' + REPO + ')',
		silent: true
	};
	// Anonymous dry runs must never initialize an authenticated session.
	const bot = dryRun ? new Mwn(options) : await Mwn.init({
		...options,
		...(accessToken ? { OAuth2AccessToken: accessToken } : { username, password }),
		defaultParams: { assert: 'user' }
	});

	const response = await bot.query({
		prop: 'revisions',
		titles: targets.map((target) => target.title),
		rvprop: 'content|comment',
		rvslots: 'main'
	});

	if (response.warnings || response.continue) {
		throw new Error('Incomplete API response or warning: ' + JSON.stringify(response.warnings || response.continue));
	}

	const changes = [];
	for (const target of targets) {
		const { file, title, text } = target;
		const page = response.query.pages.find((p) => p.title === title);
		const revision = page?.revisions?.[0];
		const slot = revision?.slots?.main;
		const model = file.endsWith('.css') ? 'css' : 'javascript';
		if (slot?.contentmodel !== model || typeof slot.content !== 'string') {
			throw new Error('Missing or unreadable ' + model + ' page: ' + title);
		}
		if (slot.content.trimEnd() === text) {
			console.log(`${title}: unchanged`);
			continue;
		}
		const summary = buildEditSummary(file, commit, revision);
		console.log(`${file} -> ${title}: ${summary}`);
		changes.push({ ...target, summary });
	}

	console.log(`${changes.length} page${changes.length === 1 ? '' : 's'} to update.`);
	if (dryRun) {
		return;
	}

	for (const { title, text, summary } of changes) {
		console.log(`Saving ${title} ...`);
		const edit = await bot.save(title, text, summary, { nocreate: true, bot: false });
		if (edit?.result !== 'Success') {
			throw new Error('Could not confirm save of ' + title);
		}
		console.log(edit.nochange ? `${title}: unchanged` : `${title}: saved revision ${edit.newrevid}`);
	}
}

async function main(args) {
	if (args.some((arg) => arg !== '--dry-run')) {
		throw new Error('Usage: npm run deploy -- [--dry-run]');
	}
	const dryRun = args.includes('--dry-run');
	if (!dryRun && git('status', '--porcelain', '--', 'src')) {
		throw new Error('Commit changes in src/ before deploying.');
	}
	await deploy({
		site: process.env.API_URL,
		accessToken: process.env.ACCESS_TOKEN,
		username: process.env.USERNAME,
		password: process.env.PASSWORD,
		dryRun
	});
}

if (require.main === module) {
	main(process.argv.slice(2)).catch((error) => {
		console.error('Deployment stopped: ' + error.message);
		process.exitCode = 1;
	});
}

module.exports = { deploy };
