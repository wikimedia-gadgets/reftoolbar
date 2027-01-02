'use strict';

const { startEditor } = require('./editor.js');

function clickButton(label) {
	const buttons = window.CiteTB.activeDialog.$dialog.find('button');
	buttons
		.filter((i, button) => button.textContent === label)
		.trigger('click');
}

test('a citation opens fresh and inserts after the restored selection', async () => {
	const { openDialog, context } = await startEditor();
	const form = openDialog('web');
	const dialog = form.parent();
	expect(
		dialog.find('.cite-dialog-buttons button')
			.get()
			.map(button => button.textContent)
	).toEqual(['Insert', 'Show/hide extra fields', 'Preview', 'Cancel', 'Reset form']);

	$('#cite-web-title').val('Discard this');
	clickButton('Cancel');
	expect($.fn.textSelection).not.toHaveBeenCalled();

	openDialog('web');
	expect($('#cite-web-title').val()).toBe('');
	$('#cite-web-title').val('Example');
	clickButton('Insert');
	expect(context.fn.saveSelection).toHaveBeenCalledTimes(2);
	expect(context.fn.restoreSelection).toHaveBeenCalledTimes(2);
	expect(context.fn.restoreSelection.mock.invocationCallOrder[1])
		.toBeLessThan($.fn.textSelection.mock.invocationCallOrder[0]);
	expect($.fn.textSelection).toHaveBeenCalledWith('encapsulateSelection', {
		post: '<ref>{{cite web |title=Example}}</ref>'
	});
	expect(dialog.css('display')).toBe('none');
});

test('modal dialogs contain focus, close on Escape and leave existing inert elements alone', async () => {
	const { openDialog, context } = await startEditor();
	const background = $('<div inert>').appendTo('body');
	const dialog = openDialog('book').parent();
	expect(dialog.attr('role')).toBe('dialog');
	expect(dialog.attr('aria-modal')).toBe('true');
	expect(document.getElementById(dialog.attr('aria-labelledby')).textContent).toBe('Book citation (RefToolbar)');
	expect($('#wpTextbox1').is('[inert]')).toBe(true);

	const first = document.activeElement;
	expect(first).toBe(dialog.find('input')[0]);
	$(first).trigger($.Event('keydown', { key: 'Tab', shiftKey: true }));
	expect(document.activeElement.textContent).toBe('Reset form');
	$(document.activeElement).trigger($.Event('keydown', { key: 'Tab' }));
	expect(document.activeElement).toBe(first);

	$(first).trigger($.Event('keydown', { key: 'Escape' }));
	expect(context.fn.restoreSelection).toHaveBeenCalledTimes(1);
	expect($('#wpTextbox1').is('[inert]')).toBe(false);
	expect(background.is('[inert]')).toBe(true);
	expect($('.cite-dialog-overlay')).toHaveLength(0);
});

test('non-modal dialogs leave the editor accessible', async () => {
	const { openDialog, context } = await startEditor();
	window.CiteTB.UserOptions.modal = false;
	const dialog = openDialog('news').parent();
	expect(dialog.attr('aria-modal')).toBeUndefined();
	expect($('.cite-dialog-overlay')).toHaveLength(0);

	$('#wpTextbox1').trigger('focus');
	expect(document.activeElement).toBe(context.$textarea[0]);
	dialog.find('.cite-dialog-close').trigger('click');
	expect(context.fn.restoreSelection).toHaveBeenCalledTimes(1);
});

test('a named reference retains its selection across opens and inserts a short tag', async () => {
	const { openDialog } = await startEditor();
	$('#wpTextbox1').val('<ref name="a">Example</ref>');
	openDialog('namedrefs');
	$('#cite-namedref-select').val('a');
	clickButton('Cancel');

	openDialog('namedrefs');
	expect($('#cite-namedref-select').val()).toBe('a');
	clickButton('Insert');
	expect($.fn.textSelection).toHaveBeenLastCalledWith('encapsulateSelection', {
		post: '<ref name="a" />'
	});
});

test('reset keeps form controls working and ignores outstanding previews', async () => {
	const { openDialog } = await startEditor();
	const parse = jest.spyOn(window.CiteTB, 'parse').mockImplementation(() => {});
	const form = openDialog('web');
	clickButton('Preview');
	clickButton('Reset form');
	parse.mock.calls[0][1]('Stale');
	expect(form.find('.cite-preview-parsed').text()).toBe('');

	$('#cite-incr-web-author').trigger('click');
	expect($('#cite-web-last2')).toHaveLength(1);
	clickButton('Show/hide extra fields');
	expect(form.find('.cite-form-status').val()).toBe('open');

	window.CiteTB.UserOptions.autoparse = false;
	clickButton('Preview');
	form.find('.cite-prev-parse').trigger('click');
	expect(parse).toHaveBeenCalledTimes(2);
	parse.mock.calls[1][1]('Fresh');
	expect(form.find('.cite-preview-parsed').text()).toBe('Fresh');
});

test('Check runs the selected tests and closes the dialog', async () => {
	const { openDialog } = await startEditor();
	$('<div id="editpage-copywarn">').appendTo('body');
	$('#wpTextbox1').val('<ref name="example">One</ref><ref name="example">Two</ref>');
	const content = openDialog('errorcheck');
	content.find('input[value="repeated"]').prop('checked', true);
	clickButton('Check');
	expect($('#cite-err-report').text()).toContain('example');
	expect(content.parent().css('display')).toBe('none');
});

test('dragging a tall dialog horizontally preserves its vertical position', async () => {
	const { openDialog } = await startEditor();
	const dialog = openDialog('web').parent();
	dialog.css('height', window.innerHeight);
	dialog[0].getBoundingClientRect = () => ({ left: 0, top: 100 });

	dialog.find('.cite-dialog-titlebar').trigger($.Event('mousedown', { clientX: 10, clientY: 110 }));
	$(document).trigger($.Event('mousemove', { clientX: 50, clientY: 110 }));
	$(document).trigger('mouseup');
	expect(dialog[0].style.left).toBe('40px');
	expect(dialog[0].style.top).toBe('100px');
});

test('moving the mouse after release or close no longer moves the dialog', async () => {
	const { openDialog } = await startEditor();
	const dialog = openDialog('web').parent();
	const title = dialog.find('.cite-dialog-titlebar');
	const move = (x) => $(document).trigger($.Event('mousemove', { clientX: x, clientY: 20 }));

	title.trigger($.Event('mousedown', { clientX: 0, clientY: 0 }));
	move(40);
	expect(dialog[0].style.left).toBe('40px');
	$(document).trigger('mouseup');
	move(80);
	expect(dialog[0].style.left).toBe('40px');

	title.trigger($.Event('mousedown', { clientX: 0, clientY: 0 }));
	clickButton('Cancel');
	move(100);
	expect(dialog[0].style.left).toBe('40px');
});
