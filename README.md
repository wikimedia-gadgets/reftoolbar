# RefToolbar

[RefToolbar](https://en.wikipedia.org/wiki/Wikipedia:RefToolbar) adds citation tools to the Wikipedia wikitext editor. It helps editors insert citation templates, reuse named references and check references for errors.

## Source files

The `refToolbar` gadget runs the loader, base script, main script, messages and configuration in that order. The hidden `refToolbarBase` gadget temporarily still serves the same base script as it's being loaded by other wikis. 

There is no build step.

| File | Wiki page | Purpose |
| --- | --- | --- |
| `src/loader.js` | [MediaWiki:Gadget-refToolbar.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbar.js) | Start RefToolbar when the editor is ready |
| `src/base.js` | [MediaWiki:Gadget-refToolbarBase.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbarBase.js) | Define citation templates and error checks |
| `src/main.js` | [MediaWiki:Gadget-refToolbarMain.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbarMain.js) | Handle dialogs, autofill and citation insertion |
| `src/main.css` | [MediaWiki:Gadget-refToolbar.css](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbar.css) | Style the citation forms and dialogs |
| `src/messages-en.js` | [MediaWiki:Gadget-refToolbarMessages-en.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbarMessages-en.js) | Supply English interface messages |
| `src/config.js` | [MediaWiki:Gadget-refToolbarConfig.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbarConfig.js) | Configure template fields, defaults and error checks |

[RefToolbar 1.0](https://en.wikipedia.org/wiki/MediaWiki:RefToolbarLegacy.js) is maintained separately on-wiki and loaded as part of the legacyToolbar gadget.

## History

The initial Git history comes from the five original English Wikipedia pages. Each imported commit links to its source revision in the `Wiki-Revision` trailer. The imported email addresses are synthetic. [`.mailmap`](.mailmap) associates known wiki accounts with their public Git identities.

## Development

Use Node.js 22.13 or later in the 22.x series, or Node.js 24 or newer. Run `npm ci` in a Git checkout to install dependencies.

- `npm run lint` checks the gadget, deployment script and tests with ESLint.
- `npm run lint:fix` applies automatic fixes.
- `npm test` runs all offline tests with Jest.
- `npm test -- --selectProjects gadget` runs the gadget tests with jsdom, mock-mediawiki and a small WikiEditor stub.
- `npm test -- --selectProjects scripts` runs the deployment and dev server tests in Node.js.

### Test on a wiki

Temporarily add this to your `Special:MyPage/common.js` on the test wiki of your choice.

```js
mw.loader.load('http://localhost:5511');
```

Run `npm start` and refresh a wikitext edit page to test changes. The server combines the five gadget scripts and stylesheet into one response on each request. Set `PORT` to change the port and update the URL above to match.

For automatic switching, use the [local deployment settings](#publish-locally) for the same wiki and account, with permission to change preferences. `npm start` reads `.env` automatically. It disables RefToolbar on startup and enables it on Ctrl+C or SIGTERM, even if it was previously disabled. Without credentials, switch the gadget manually in `Special:Preferences`. Check there too if the server stops unexpectedly.

## Deployment

### Preview changes

Dry runs compare the gadget files on each wiki and show the proposed edit summaries. They ignore credentials and make only anonymous read requests.

```sh
API_URL=https://test.wikipedia.org/w/api.php npm run deploy -- --dry-run
API_URL=https://en.wikipedia.org/w/api.php npm run deploy -- --dry-run
```

Each edit summary starts with `Repo at <short hash>:` and lists the non-merge commits that changed that file since the page’s last deployment. On the first deployment, the script uses the imported revision if it matches the page. If it cannot identify a starting point, it uses the latest commit for that file.

### Publish with Gadget Deploy

An interface administrator can deploy `main` through [Gadget Deploy](https://gadget-deploy.toolforge.org/) once the repository is registered. The service supplies `API_URL` and an OAuth 2 `ACCESS_TOKEN` and runs `npm ci` followed by `npm run deploy`.

Deploy to Test Wikipedia first. Check that the Cite menu loads once and that citation preview and insertion work. Repeat on English Wikipedia. Neither deployment edits the legacy script or gadget definitions.

The old cross-wiki entry point `MediaWiki:RefToolbar.js` is maintained manually on-wiki.

### Publish locally

Set `API_URL` to the target wiki’s trusted MediaWiki API endpoint and set either `ACCESS_TOKEN` or both `USERNAME` and `PASSWORD` in your environment and run `npm run deploy`. OAuth takes precedence. For username/password login, use a [bot password](https://www.mediawiki.org/wiki/Special:MyLanguage/Manual:Bot_passwords) with the appropriate permissions.

Alternatively, put the following settings in a local `.env` file, which Git ignores. Replace the example values and keep the file private.

```dotenv
API_URL=https://test.wikipedia.org/w/api.php
USERNAME=Example@RefToolbar
PASSWORD=replace-with-bot-password
```

```sh
node --env-file=.env scripts/deploy.js --dry-run
node --env-file=.env scripts/deploy.js
```

### Overwrites and rollback

Review on-wiki changes manually before the first deployment. The [deployment script](scripts/deploy.js) checks all pages before writing, skips unchanged pages and saves the gadget loader last. It uses `mwn.save()` to replace each changed page with the Git version. This can overwrite direct edits, including those made during deployment.

If a deployment stops partway through, check the saved revision IDs and rerun the dry run before retrying. To roll back, revert the source change in Git and deploy the revert.
