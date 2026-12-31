/**
 * RefToolbar
 *
 * Adds tools for citing references to the edit toolbar in 2010 wikitext editor.
 * See [[Wikipedia:RefToolbar]] for further documentation.
 * The citation toolbar for the 2006 wikitext editor is now loaded as part of the legacyToolbar gadget.
 *
 * @see [[Wikipedia:RefToolbar]]
 * @see [[MediaWiki:Gadget-refToolbarMain.js]]
 * @see [[MediaWiki:Gadget-refToolbarConfig.js]]
 * @see [[MediaWiki:Gadget-refToolbarMessages-en.js]]
 * @see [[MediaWiki:Gadget-refToolbarBase.js]]
 * @author [[User:Mr.Z-man]]
 * @author [[User:Kaldari]]
 */
(function () {
	'use strict';

	window.refToolbarUseResourceLoader = true;

	if (/^(edit|submit)$/.test(mw.config.get('wgAction')) &&
		mw.config.get('wgPageContentModel') === 'wikitext' &&
		!$('#wpTextbox1[readonly]').length
	) {
		$(function () {
			mw.hook('wikiEditor.toolbarReady').add(() => {
				if (!window.refToolbarInstalled) {
					window.refToolbarInstalled = true;
					window.CiteTB.init();
				}
			});
		});
	}

}());
