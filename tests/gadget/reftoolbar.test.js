'use strict';

const { createEditor, loadGadget, startEditor, toolbarReady } = require('./editor.js');

test('the gadget waits for WikiEditor and adds Cite only once', async () => {
	const editor = createEditor();
	await loadGadget();
	expect(editor.toolbars).toHaveLength(0);
	toolbarReady();
	toolbarReady();
	expect(editor.toolbars).toHaveLength(1);
	expect(editor.toolbars[0].sections.cites.label).toBe('Cite');
	expect(mw.loader.load).not.toHaveBeenCalled();
});

test('the toolbar appears on preview even if WikiEditor was already ready', async () => {
	const editor = createEditor({ action: 'submit' });
	toolbarReady();
	await loadGadget();
	expect(editor.toolbars).toHaveLength(1);
});

test('leave an existing installation alone', async () => {
	const editor = createEditor();
	window.refToolbarInstalled = true;
	await loadGadget();
	toolbarReady();
	expect(editor.toolbars).toHaveLength(0);
});

for (const [description, options] of [
	['page views', { action: 'view' }],
	['non-wikitext pages', { model: 'javascript' }],
	['read-only textareas', { readonly: true }]
]) {
	test('skip the toolbar for ' + description, async () => {
		const editor = await startEditor(options);
		expect(editor.toolbars).toHaveLength(0);
		expect(mw.loader.load).not.toHaveBeenCalled();
	});
}

test('standalone imports request local messages and configuration', async () => {
	const { toolbars } = createEditor();
	require('../../src/base.js');
	require('../../src/main.js');
	await $.ready;
	expect(mw.loader.load).toHaveBeenCalledTimes(1);
	expect(mw.loader.load).toHaveBeenNthCalledWith(1,
		expect.stringMatching(/^\/w\/index\.php\?title=MediaWiki:RefToolbarMessages-en\.js&/));
	require('../../src/messages-en.js');
	await $.ready;
	expect(mw.loader.load).toHaveBeenNthCalledWith(2,
		expect.stringMatching(/^\/w\/index\.php\?title=MediaWiki:RefToolbarConfig\.js&/));
	expect(toolbars).toHaveLength(0);
	require('../../src/config.js');
	await $.ready;
	expect(toolbars).toHaveLength(1);
	expect(mw.loader.load).toHaveBeenCalledTimes(2);
});

test('citation fields have associated labels without layout tables', async () => {
	const { openDialog } = await startEditor();
	const dialog = openDialog('web');
	window.CiteTB.showHideExtra();
	$('#cite-incr-web-author').trigger('click');
	expect(dialog.find('table')).toHaveLength(0);
	expect(dialog.find('#cite-web-first2')).toHaveLength(1);
	for (const input of dialog.find('input[type="text"]')) {
		expect(input.labels).toHaveLength(1);
	}
});

test('rebuilding a citation form does not duplicate access date handlers', async () => {
	await startEditor();
	const { CiteTB } = window;
	const template = CiteTB.Templates['cite web'];
	const formatDate = jest.spyOn(CiteTB, 'formatDate');
	const form = $('<div>').appendTo('body');
	form.append(template.getForm());
	form.empty().append(template.getForm());
	$('#cite-date-web-access-date').trigger('click');
	expect(formatDate).toHaveBeenCalledTimes(1);
});

for (const template of ['web', 'news', 'book', 'journal']) {
	test('cite ' + template + ' builds a named citation with two authors', async () => {
		const { openDialog } = await startEditor();
		const { CiteTB } = window;
		openDialog(template);
		$('#cite-' + template + '-name').val('Example');
		$('#cite-' + template + '-group').val('notes');
		const data = CiteTB.transformCitoidResponse({
			title: 'Science | Art',
			author: [['Ada', 'Lovelace'], ['Grace', 'Hopper']]
		}, template);
		CiteTB.autoFill(data, template, 'url');
		const citation = '{{cite ' + template + ' |last1=Lovelace |first1=Ada |last2=Hopper |first2=Grace' +
			' |title=Science {{!}} Art}}';
		expect(CiteTB.getRef(true, false)).toBe(citation);
		expect(CiteTB.mainRefList).toHaveLength(0);
		expect(CiteTB.getRef(false, true)).toBe('<ref name="Example" group="notes">' + citation + '</ref>');
		expect(CiteTB.mainRefList[0].content).toBe(citation);
	});
}

for (const autoparse of [true, false]) {
	test('named reference previews with autoparse ' + autoparse, async () => {
		const { openDialog } = await startEditor();
		window.CiteTB.UserOptions.autoparse = autoparse;
		$('#wpTextbox1').val('<ref name="001">First</ref><ref name="1">Second</ref><ref name="1" />');
		const parse = jest.spyOn(window.CiteTB, 'parse');
		jest.spyOn(mw.Api.prototype, 'post').mockImplementation(({ action, formatversion, text }) => {
			expect(action).toBe('parse');
			expect(formatversion).toBe(2);
			return $.Deferred().resolve({ parse: { text: '<b>' + text + '</b>' } });
		});
		openDialog('namedrefs');
		const select = $('#cite-namedref-select');
		expect(select.find('option')).toHaveLength(3);
		for (const [name, text] of [['001', 'First'], ['1', 'Second']]) {
			select.val(name).trigger('change');
			expect($('#cite-namedref-preview').text()).toBe(text);
			expect($('#cite-namedref-parsed').text()).toBe('');
			if (!autoparse) {
				$('#cite-nref-parse').trigger('click');
			}
			await parse.mock.results.at(-1).value;
			expect($('#cite-namedref-parsed b').text()).toBe(text);
			select.trigger('change');
		}
		expect(parse).toHaveBeenCalledTimes(2);
		select.val('').trigger('change');
		expect($('#cite-namedref-preview').text()).toBe('');
		expect($('#cite-namedref-parsed').text()).toBe('');
	});
}

test('a citation already inserted into the full editor appears only once', async () => {
	const { openDialog } = await startEditor();
	window.CiteTB.mainRefList.push({ refname: 'source', content: 'Example' });
	$('#wpTextbox1').val('<ref name="source">Example</ref>');
	const dialog = openDialog('namedrefs');
	expect(dialog.find('option')).toHaveLength(2);
});

test('a page without named references shows an explanation', async () => {
	const { openDialog } = await startEditor();
	$('#wpTextbox1').val('<ref>Unnamed</ref>');
	const dialog = openDialog('namedrefs');
	expect(dialog.text()).toBe(mw.msg('cite-no-namedrefs'));
});

for (const order of [['namedrefs', 'errorcheck'], ['errorcheck', 'namedrefs']]) {
	test('both dialogs populate when opening ' + order.join(' then '), async () => {
		const { openDialog } = await startEditor();
		$('#wpTextbox1').val('<ref name="example">Example</ref>');
		for (const name of order) {
			openDialog(name);
		}
		expect($('#cite-namedref-select option').last().val()).toBe('example');
		expect($('#cite-errcheck-list input')).toHaveLength(3);
		$('#cite-errcheck-list input').first().prop('checked', true);
		openDialog('errorcheck');
		expect($('#cite-errcheck-list input:checked')).toHaveLength(1);
	});
}

test('both dialogs share the pending request for the whole page during a section edit', async () => {
	const { openDialog } = await startEditor();
	$('input[name="wpSection"]').val('2');
	$('#wpTextbox1').val('<ref name="source" />');
	const request = $.Deferred();
	const get = jest.spyOn(mw.Api.prototype, 'get').mockReturnValue(request);
	const dialog = openDialog('namedrefs');
	expect(dialog.find('select')).toHaveLength(0);
	const check = openDialog('errorcheck')
		.siblings('.cite-dialog-buttons')
		.find('button')
		.first();
	expect(check.prop('disabled')).toBe(true);
	expect(get).toHaveBeenCalledTimes(1);
	expect(get).toHaveBeenCalledWith(expect.objectContaining({ formatversion: 2, pageids: 123, rvprop: 'content' }));
	const revisions = [{ content: '<ref name="source">From another section</ref>' }];
	request.resolve({ query: { pages: [{ pageid: 123, revisions }] } });
	await window.CiteTB.refsRequest;
	expect(check.prop('disabled')).toBe(false);
	expect(dialog.find('option').last().val()).toBe('source');
	expect($('#cite-errcheck-list input')).toHaveLength(3);
});

test('a failed template expansion can be retried when the dialog reopens', async () => {
	const { openDialog } = await startEditor();
	window.CiteTB.UserOptions.expandtemplates = true;
	const requests = [];
	$.ajax.mockImplementation(({ data }) => {
		const params = new URLSearchParams(data);
		expect(params.get('action')).toBe('expandtemplates');
		expect(params.get('formatversion')).toBe('2');
		expect(params.get('prop')).toBe('wikitext');
		const request = $.Deferred();
		requests.push(request);
		return request;
	});
	openDialog('namedrefs');
	openDialog('errorcheck');
	expect(requests).toHaveLength(1);
	requests[0].reject();
	await expect(window.CiteTB.refsRequest).rejects.toBe('http');
	openDialog('namedrefs');
	expect(requests).toHaveLength(2);
	// mw.Api rejects API errors even when the HTTP request succeeded.
	requests[1].resolve({ error: { code: 'maxlag' } });
	await expect(window.CiteTB.refsRequest).rejects.toBe('maxlag');
	openDialog('namedrefs');
	expect(requests).toHaveLength(3);
	requests[2].resolve({ expandtemplates: { wikitext: '<ref name="expanded">Example</ref>' } });
	await window.CiteTB.refsRequest;
	expect($('#cite-namedref-select option').last().val()).toBe('expanded');
});

test('error checks distinguish repeated names from duplicate contents', async () => {
	const { openDialog } = await startEditor();
	$('#wpTextbox1').val('<ref name="a">One</ref><ref name="a">Two</ref><ref name="b">One</ref>');
	openDialog('errorcheck');
	const { ErrorChecks } = window.CiteTB;
	expect($('#cite-errcheck-list input')).toHaveLength(3);
	expect(ErrorChecks.repeated.run().map(error => error.err)).toEqual(['a']);
	expect(ErrorChecks.samecontent.run().map(error => error.err)).toEqual(['One']);
});

test('custom search checks receive the current editor text', async () => {
	await startEditor();
	$('#wpTextbox1').val('Unsaved edit');
	const CiteErrorCheck = window.citeErrorCheck;
	const check = new CiteErrorCheck({
		type: 'search',
		testname: 'custom',
		func: text => [text]
	});
	expect(check.run()).toEqual(['Unsaved edit']);
});
