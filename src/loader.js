if( wgWikiEditorPreferences && wgWikiEditorPreferences.toolbar && wgWikiEditorPreferences.toolbar.enable && wgWikiEditorPreferences.toolbar.dialogs && navigator.userAgent.indexOf('MSIE') == -1 ) {
  importScript('User:Mr.Z-man/refToolbar 2.0.js');
} else if( wgWikiEditorPreferences && wgWikiEditorPreferences.toolbar && wgWikiEditorPreferences.toolbar.enable ) {
  importScript('User:Intelligentsium/reftools.js');
} else {
  importScript('User:Apoc2400/refToolbarPlus.js');
}