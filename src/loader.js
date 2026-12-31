/**
 * RefToolbar
 *
 * Adds tools for citing references to the edit toolbar in 2010 wikitext editor.
 * See [[Wikipedia:RefToolbar]] for further documentation.
 * The citation toolbar for the 2006 wikitext editor is now loaded as part of the legacyToolbar gadget.
 *
 * @see: [[Wikipedia:RefToolbar]]
 * @see: [[MediaWiki:RefToolbar.js]]
 * @see: [[MediaWiki:RefToolbarConfig.js]]
 * @see: [[MediaWiki:RefToolbarMessages-en.js]]
 * @see: [[MediaWiki:Gadget-refToolbarBase.js]]
 * @author: [[User:Mr.Z-man]]
 * @author: [[User:Kaldari]]
 */
(function () {
	'use strict';

	function initializeRefTools() {
		mw.hook('wikiEditor.toolbarReady').add(() => {
			// TODO:
			// * Explicitly declare global variables from [[MediaWiki:RefToolbar.js]] using window.*
			// * Move [[MediaWiki:RefToolbar.js]] to [[MediaWiki:Gadget-refToolbarDialogs.js]]
			// * Create the module 'ext.gadget.refToolbarDialogs' depending on 'ext.gadget.refToolbarBase'
			// * Replace the code below by mw.loader.load( 'ext.gadget.refToolbarDialogs' );
			mw.loader.using('ext.gadget.refToolbarBase', () => {
				mw.loader.load('/w/index.php?title=MediaWiki:RefToolbar.js&action=raw&ctype=text/javascript');
			});
			window.refToolbarInstalled = true;
		});
	}

	if (/^(edit|submit)$/.test(mw.config.get('wgAction')) &&
		mw.config.get('wgPageContentModel') === 'wikitext' &&
		!$('#wpTextbox1[readonly]').length &&
		!window.refToolbarInstalled
	) {
		$(initializeRefTools);
	}

}());
