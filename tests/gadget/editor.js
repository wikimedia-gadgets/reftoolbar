'use strict';

const { readFileSync } = require('node:fs');
const path = require('node:path');

afterEach(() => {
	if (window.CiteTB && window.CiteTB.activeDialog) {
		window.CiteTB.activeDialog.close();
	}
	$(document).off();
	$('head style').remove();
	delete window.CiteTB;
	delete window.citeTemplate;
	delete window.citeErrorCheck;
	delete window.refToolbarUseResourceLoader;
	delete window.refToolbarInstalled;
});

function createEditor({ action = 'edit', model = 'wikitext', readonly = false } = {}) {
	$('body').html('<input name="wpSection" value=""><textarea id="wpTextbox1"></textarea>');
	$('#wpTextbox1').prop('readOnly', readonly);
	mw.config.set({ wgAction: action, wgPageContentModel: model, wgArticleId: 123 });
	mw.messages = new mw.Map();
	mw.messages.set('wikieditor-toolbar-tool-link-cancel', 'Cancel');
	// Hooks remember previous events. Give each test its own set.
	const hook = mw.hook;
	jest.spyOn(mw, 'hook').mockImplementation(name => hook(expect.getState().currentTestName + '.' + name));
	jest.spyOn(mw.loader, 'load').mockImplementation(() => {});
	jest.spyOn($, 'ajax').mockImplementation(() => {
		throw new Error('Unexpected network request');
	});

	$.fn.textSelection = jest.fn(function (method) {
		if (method === 'getContents') {
			return this.val();
		}
	});
	const toolbars = [];
	$.fn.wikiEditor = function (method, data) {
		if (method !== 'addToToolbar') {
			throw new Error('Unexpected WikiEditor method ' + method);
		}
		toolbars.push(data);
	};

	const context = {
		$textarea: $('#wpTextbox1'),
		fn: {
			saveSelection: jest.fn(),
			restoreSelection: jest.fn()
		}
	};

	function openDialog(name) {
		const { template, namedrefs, errorcheck } = toolbars[0].sections.cites.groups;
		const tools = {
			namedrefs: namedrefs.tools.nrefs,
			errorcheck: errorcheck.tools.echeck,
			...template.tools.template.list
		};
		tools[name].action.execute(context);
		return $('#citetoolbar-' + name);
	}

	return { toolbars, openDialog, context };
}

// Same order as the refToolbar gadget in gadget-definition.txt.
async function loadGadget() {
	mw.util.addCSS(readFileSync(path.join(__dirname, '../../src/main.css'), 'utf8'));
	require('../../src/loader.js');
	require('../../src/base.js');
	require('../../src/main.js');
	require('../../src/messages-en.js');
	require('../../src/config.js');
	// Queue behind the gadget's document-ready handlers.
	await $.ready;
}

function toolbarReady() {
	mw.hook('wikiEditor.toolbarReady').fire();
}

async function startEditor(options) {
	const editor = createEditor(options);
	await loadGadget();
	toolbarReady();
	return editor;
}

module.exports = { createEditor, loadGadget, startEditor, toolbarReady };
