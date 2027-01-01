'use strict';

afterEach(() => {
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
	// Hooks remember previous events. Give each test its own set.
	const hook = mw.hook;
	jest.spyOn(mw, 'hook').mockImplementation(name => hook(expect.getState().currentTestName + '.' + name));
	jest.spyOn(mw.loader, 'load').mockImplementation(() => {});
	jest.spyOn($, 'ajax').mockImplementation(() => {
		throw new Error('Unexpected network request');
	});

	const dialogs = {};
	$.fn.textSelection = jest.fn(function (method) {
		if (method === 'getContents') {
			return this.val();
		}
	});
	const toolbars = [];
	$.fn.wikiEditor = function (method, data) {
		switch (method) {
			case 'addDialog':
				return Object.assign(dialogs, data);
			case 'addToToolbar':
				return toolbars.push(data);
			default:
				throw new Error('Unexpected WikiEditor method ' + method);
		}
	};

	// WikiEditor creates the dialog on first use and calls open on every visit.
	let activeDialog;
	function openDialog(name) {
		const { id, html, init, dialog } = dialogs[name];
		let element = document.getElementById(id);
		if (!element) {
			element = $('<div>').attr('id', id).addClass('ui-dialog-content ui-widget-content')
				.html(html).appendTo('body')[0];
			// jsdom has no layout. Give the dialog a width for jQuery's :visible selector.
			Object.defineProperty(element, 'offsetWidth', { get: () => activeDialog === element ? 500 : 0 });
			init.call(element);
		}
		activeDialog = element;
		dialog.open.call(element);
		return $(element);
	}

	return { toolbars, openDialog };
}

// Same order as the refToolbar gadget in gadget-definition.txt.
async function loadGadget() {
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

module.exports = { createEditor, loadGadget, toolbarReady };
