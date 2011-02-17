var refToolbarInstalled = true;
console.debug(mw.user.options.get('usebetatoolbar'));
if ( wgAction == 'edit' || wgAction == 'submit' ) {
  if (wgServer == "https://secure.wikimedia.org") {
    importScriptURI("https://secure.wikimedia.org/wikipedia/en/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript");
  } else {
    importScriptURI('http://en.wikipedia.org/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript');
  }
  if( mw.user.options.get('usebetatoolbar') && typeof $j.wikiEditor != 'undefined' ) {
    if( mw.user.options.get('usebetatoolbar-cgd') ) {
      importScript('User:Mr.Z-man/refToolbar 2.0.js');
    } else {
      importScript('User:Mr.Z-man/refToolbarIE.js');
    }
  } else {
    importScript('User:Apoc2400/refToolbarPlus.js');
  }
}