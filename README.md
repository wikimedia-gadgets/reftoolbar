# RefToolbar

[RefToolbar](https://en.wikipedia.org/wiki/Wikipedia:RefToolbar) adds citation tools to the Wikipedia wikitext editor. It helps editors insert citation templates, reuse named references and check references for errors.

## Source files

Each script corresponds to one MediaWiki page. There is no build step.

| File | Wiki page | Purpose |
| --- | --- | --- |
| `src/loader.js` | [MediaWiki:Gadget-refToolbar.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbar.js) | Start RefToolbar when the editor is ready |
| `src/base.js` | [MediaWiki:Gadget-refToolbarBase.js](https://en.wikipedia.org/wiki/MediaWiki:Gadget-refToolbarBase.js) | Define citation templates and error checks |
| `src/main.js` | [MediaWiki:RefToolbar.js](https://en.wikipedia.org/wiki/MediaWiki:RefToolbar.js) | Handle dialogs, autofill and citation insertion |
| `src/messages-en.js` | [MediaWiki:RefToolbarMessages-en.js](https://en.wikipedia.org/wiki/MediaWiki:RefToolbarMessages-en.js) | Supply English interface messages |
| `src/config.js` | [MediaWiki:RefToolbarConfig.js](https://en.wikipedia.org/wiki/MediaWiki:RefToolbarConfig.js) | Configure template fields, defaults and error checks |

[RefToolbar 1.0](https://en.wikipedia.org/wiki/MediaWiki:RefToolbarLegacy.js) is maintained separately on-wiki.

## History

The initial Git history comes from the five English Wikipedia pages above. Each imported commit links to its source revision in the `Wiki-Revision` trailer. The imported email addresses are synthetic. [`.mailmap`](.mailmap) associates known wiki accounts with their public Git identities.
