var refToolbarInstalled = true;
console.debug(typeof $j.wikiEditor);
console.debug(mw.user.options.get( 'usebetatoolbar' ));
if (wgServer == "https://secure.wikimedia.org") {
  importScriptURI("https://secure.wikimedia.org/wikipedia/en/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript");
} else {
  importScriptURI('http://en.wikipedia.org/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript');
}
if( typeof $j.wikiEditor != 'undefined' && (wgAction == 'edit' || wgAction == 'submit') ) {
// if( wgWikiEditorPreferences.toolbar.enable && wgWikiEditorPreferences.toolbar.dialogs /*&& navigator.userAgent.indexOf('MSIE') == -1*/ ) {
  importScript('User:Mr.Z-man/refToolbar 2.0.js');
// } else if( wgWikiEditorPreferences.toolbar.enable ) {
//  importScript('User:Mr.Z-man/refToolbarIE.js');
// }
} else if (wgAction == 'edit' || wgAction == 'submit') {
  importScript('User:Apoc2400/refToolbarPlus.js');
}