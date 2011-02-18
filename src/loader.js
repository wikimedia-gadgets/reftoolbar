if ( wgAction == 'edit' || wgAction == 'submit' ) {
  var refToolbarInstalled = true;
  if (wgServer == "https://secure.wikimedia.org") {
    importScriptURI("https://secure.wikimedia.org/wikipedia/en/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript");
  } else {
    importScriptURI('http://en.wikipedia.org/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript');
  }
  if( typeof $.wikiEditor != 'undefined' && typeof $.wikiEditor.modules.dialogs != 'undefined' ) {
    importScript('User:Mr.Z-man/refToolbar 2.0.js');
  } else if( typeof $.wikiEditor != 'undefined' ) {
    importScript('User:Mr.Z-man/refToolbarIE.js');
  } else {
    importScript('User:Apoc2400/refToolbarPlus.js');
  }
}