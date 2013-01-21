if ( $.inArray( mw.config.get( 'wgAction' ), [ 'edit', 'submit' ] ) !== -1 ) {
	mw.loader.load( '//en.wikipedia.org/w/index.php?title=User:Mr.Z-man/refToolbar_2.0/base.js&action=raw&ctype=text/javascript' );
	if ( $.wikiEditor !== undefined && $.wikiEditor.modules !== undefined && $.wikiEditor.modules.dialogs !== undefined ) {
		importScript( 'User:Mr.Z-man/refToolbar 2.0.js' );
	} else if ( $.wikiEditor !== undefined ) {
		importScript( 'User:Mr.Z-man/refToolbarIE.js' );
	} else {
		importScript( 'User:Apoc2400/refToolbarPlus.js' );
	}
	window.refToolbarInstalled = true;
}