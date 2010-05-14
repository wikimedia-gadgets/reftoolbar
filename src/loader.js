var CiteTB = {};
if( typeof wgWikiEditorPreferences != 'undefined' && wgWikiEditorPreferences.toolbar ) {
 if( wgWikiEditorPreferences.toolbar.enable && wgWikiEditorPreferences.toolbar.dialogs /*&& navigator.userAgent.indexOf('MSIE') == -1*/ ) {
  importScript('User:Mr.Z-man/refToolbar 2.0.js');
 } else if( wgWikiEditorPreferences.toolbar.enable ) {
  importScript('User:Mr.Z-man/refToolbarIE.js');
 }
} else if (wgAction == 'edit' || wgAction == 'submit') {
  importScript('User:Apoc2400/refToolbarPlus.js');
}