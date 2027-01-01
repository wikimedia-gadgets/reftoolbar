/* global CiteTB */
// TODO: make autodate an option in the CiteTemplate object, not a preference

// Other wikis may load this file directly without the base module.
if (window.CiteTB === undefined) {
	window.CiteTB = {
		Templates: {}, // All templates
		Options: {}, // Global options
		UserOptions: {}, // User options
		DefaultOptions: {}, // Script defaults
		ErrorChecks: {} // Error check functions
	};
}

mw.util.addCSS('.cite-form-td {' +
	'height: 0 !important;' +
	'padding: 0.1em !important;' +
	'}');

// Default options, these mainly exist so the script won't break if a new option is added
CiteTB.DefaultOptions = {
	'date format': '<year>-<zmonth>-<zdate>',
	'autodate fields': [],
	months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
	modal: true,
	autoparse: false,
	expandtemplates: false
};

// Get an option - user settings override global which override defaults
CiteTB.getOption = function (opt) {
	if (CiteTB.UserOptions[opt] !== undefined) {
		return CiteTB.UserOptions[opt];
	} else if (CiteTB.Options[opt] !== undefined) {
		return CiteTB.Options[opt];
	}
	return CiteTB.DefaultOptions[opt];
};

// Keep the styles with the script for wikis that import it directly.
mw.util.addCSS(`
.cite-dialog-overlay {
	position: fixed;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	background: rgba(170, 170, 170, 0.3);
	z-index: 1001;
}

.cite-dialog {
	position: fixed;
	z-index: 1002;
	left: 50%;
	top: 50%;
	transform: translate(-50%, -50%);
	display: flex;
	flex-direction: column;
	overflow: auto;
	box-sizing: border-box;
	max-width: 100vw;
	max-height: 100vh;
	padding: 0.2em;
	border: 1px solid var(--border-color-base, #aaa);
	border-radius: 5px;
	background: var(--background-color-base, #fff);
	color: var(--color-base, #222);
	font: 0.8em sans-serif;
}

.cite-dialog-titlebar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0.4em 0.6em 0.4em 1em;
	border-radius: 4px;
	font-weight: bold;
	border: 1px solid var(--border-color-base, #aaa);
	background: var(--background-color-interactive, #e6e6e6);
	cursor: move;
	touch-action: none;
	user-select: none;
}

.cite-dialog-close {
	background: transparent;
	border: 0;
	color: inherit;
	font: bold 20px/1 sans-serif;
	cursor: pointer;
}

.cite-dialog-content {
	overflow: auto;
	padding: 0.5em 1em;
	flex: 1 1 auto;
	min-height: 0;
}

.cite-dialog input,
.cite-dialog select {
	box-sizing: border-box;
	font: inherit;
}

.cite-dialog-buttons {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	border-top: 1px solid var(--border-color-subtle, #aaa);
	padding: 0.5em 1em;
}

.cite-dialog-buttons button {
	margin: 0.25em 0.2em;
	padding: 0.35em 0.8em;
	font: inherit;
	color: inherit;
	background: var(--background-color-interactive-subtle, #f2f2f2);
	border: 1px solid var(--border-color-base, #ccc);
	border-radius: 4px;
	cursor: pointer;
}

.cite-dialog button:hover {
	background: var(--background-color-interactive, #ddd);
}

.cite-dialog-resize {
	position: absolute;
	bottom: 3px;
	right: 3px;
	width: 14px;
	height: 14px;
	cursor: se-resize;
	touch-action: none;
	background: repeating-linear-gradient(135deg, transparent 0 3px, currentColor 3px 4px);
	clip-path: polygon(100% 0, 100% 100%, 0 100%);
}
`);

CiteTB.Dialog = class {
	// WikiEditor passes the editor context to callback actions. Build each dialog on first use.
	static action(options) {
		let dialog;
		return {
			type: 'callback',
			execute(context) {
				if (!dialog) {
					dialog = new CiteTB.Dialog(options);
				}
				dialog.open(context);
			}
		};
	}

	constructor({ name, title, template, setup, buttons }) {
		this.template = template;
		const id = 'citetoolbar-' + name;

		const $title = $('<div>')
			.addClass('cite-dialog-titlebar')
			.append(
				$('<span>').attr('id', id + '-title').text(mw.msg(title)),
				$('<button>').attr('type', 'button')
					.addClass('cite-dialog-close')
					.text('×')
					.attr('aria-label', mw.msg('cite-err-report-close'))
					.on('click', () => this.close())
			);
		this.$content = $('<div>').addClass('cite-dialog-content').attr('id', id);

		const $buttons = $('<div>').addClass('cite-dialog-buttons');
		for (const message in buttons) {
			$('<button>')
				.attr('type', 'button')
				.text(mw.msg(message))
				.on('click', () => buttons[message](this))
				.appendTo($buttons);
		}

		const $resize = $('<div>').addClass('cite-dialog-resize');
		this.$dialog = $('<div>').addClass('cite-dialog')
			.attr({
				role: 'dialog',
				tabindex: -1,
				'aria-labelledby': id + '-title'
			})
			.css('width', template ? 720 : 550)
			.append($title, this.$content, $buttons, $resize)
			.hide()
			.appendTo(document.body);

		$title.on('mousedown touchstart', e => this.startDrag(e, false));
		$resize.on('mousedown touchstart', e => this.startDrag(e, true));
		this.$dialog.on('keydown', e => this.onKeyDown(e));

		if (template) {
			this.$content.on('click', '.cite-prev-parse', e => {
				e.preventDefault();
				CiteTB.prevParseClick();
			});
		} else {
			const $loading = $('<img>').attr({
				alt: '',
				src: '//upload.wikimedia.org/wikipedia/commons/4/42/Loading.gif'
			});
			this.$content.append($loading, document.createTextNode(' ' + mw.msg('cite-loading')));

			// Set up each reference dialog once, even if the other dialog loaded the data first.
			const $submit = $buttons.find('button')
				.first()
				.prop('disabled', true);
			CiteTB.refsReady.add(() => {
				setup();
				$submit.prop('disabled', false);
			});
		}
	}

	open(context) {
		if (CiteTB.activeDialog) {
			CiteTB.activeDialog.close();
		}
		CiteTB.activeDialog = this;
		this.context = context;
		context.fn.saveSelection();

		if (this.template) {
			this.$content.empty().append(this.template.getForm());
		} else {
			CiteTB.loadRefs();
		}

		this.modal = CiteTB.getOption('modal');
		if (this.modal) {
			this.$overlay = $('<div>')
				.addClass('cite-dialog-overlay')
				.insertBefore(this.$dialog);
			this.$dialog.attr('aria-modal', 'true');
			this.$background = $('body').children()
				.not(this.$dialog)
				.not(this.$overlay)
				.not('script, style, link, [inert]')
				.attr('inert', '');

			// Older Safari lacks inert. Keep keyboard focus inside the dialog there too.
			$(document).on('focusin.citeDialog', e => {
				if (!this.$dialog[0].contains(e.target)) {
					this.$dialog[0].focus();
				}
			});
		}

		this.$dialog.css({ left: '', top: '', transform: '', maxHeight: '' })
			.show();
		$(window).on('resize.citeDialog', () => {
			if (!this.$dialog[0].style.top) {
				return;
			}
			const rect = this.$dialog[0].getBoundingClientRect();
			this.position(rect.left, rect.top);
		});

		const field = this.$content.find('input:enabled, select:enabled').first()[0];
		(field || this.$dialog[0]).focus();
	}

	close() {
		this.$dialog.hide().removeAttr('aria-modal');
		if (this.template) {
			// Discard the form and detach any outstanding lookups from the next one.
			this.$content.empty();
		}

		$(document).off('.citeDialog .citeDrag');
		$(window).off('.citeDialog .citeDrag');
		if (this.modal) {
			this.$overlay.remove();
			this.$background.removeAttr('inert');
			this.$background = null;
		}

		CiteTB.activeDialog = null;
		this.context.fn.restoreSelection();
	}

	insert(ref) {
		const $textarea = this.context.$textarea;
		this.close();
		if (!$textarea.prop('readOnly')) {
			$textarea.textSelection('encapsulateSelection', { post: ref });
		}
	}

	onKeyDown(e) {
		if (e.key === 'Escape') {
			e.preventDefault();
			this.close();
		} else if (this.modal && e.key === 'Tab') {
			// The citation fields use tabindex="1" and precede the title bar close button.
			const first = this.$content.find('.cite-basic-fields input:enabled')[0] ||
				this.$dialog.find('.cite-dialog-close')[0];
			const last = this.$dialog.find('.cite-dialog-buttons button').last()[0];
			if (e.target === this.$dialog[0] || e.target === (e.shiftKey ? first : last)) {
				e.preventDefault();
				(e.shiftKey ? last : first).focus();
			}
		}
	}

	position(left, top) {
		top = Math.max(0, Math.min(top, window.innerHeight - this.$dialog.outerHeight()));
		left = Math.max(0, Math.min(left, window.innerWidth - this.$dialog.outerWidth()));
		this.$dialog.css({ left, top, transform: 'none', maxHeight: window.innerHeight - top });
	}

	startDrag(e, isResizing) {
		if (e.target.closest('button') || e.button > 0) {
			return;
		}
		e.preventDefault();

		const start = e.touches ? e.touches[0] : e;
		const rect = this.$dialog[0].getBoundingClientRect();
		if (isResizing) {
			this.position(rect.left, rect.top);
		}

		const stop = () => {
			$(document).off('.citeDrag');
			$(window).off('.citeDrag');
		};

		$(window).on('blur.citeDrag', stop);
		$(document).on('mousemove.citeDrag touchmove.citeDrag', event => {
			const point = event.touches ? event.touches[0] : event;
			const dx = point.clientX - start.clientX;
			const dy = point.clientY - start.clientY;
			if (isResizing) {
				this.$dialog.css({
					width: Math.min(window.innerWidth - rect.left, Math.max(300, rect.width + dx)),
					height: Math.min(window.innerHeight - rect.top, Math.max(180, rect.height + dy))
				});
			} else {
				this.position(rect.left + dx, rect.top + dy);
			}
		}).on('mouseup.citeDrag touchend.citeDrag touchcancel.citeDrag', stop);
	}
};

CiteTB.init = function () {
	if (typeof $('div[rel=cites]')[0] !== 'undefined') { // Mystery IE bug workaround
		return;
	}
	$('head').trigger('reftoolbarbase');
	const $target = $('#wpTextbox1');
	const temlist = {};
	for (const template of Object.values(CiteTB.Templates)) {
		const name = CiteTB.escStr(template.shortform);
		temlist[name] = {
			label: template.templatename,
			action: CiteTB.Dialog.action({
				name,
				template,
				title: 'cite-dialog-' + name,
				buttons: {
					'cite-form-submit': dialog => dialog.insert(CiteTB.getRef(false, true)),
					'cite-form-showhide': CiteTB.showHideExtra,
					'cite-refpreview': CiteTB.preview,
					'wikieditor-toolbar-tool-link-cancel': dialog => dialog.close(),
					'cite-form-reset': CiteTB.resetForm
				}
			})
		};
	}

	const namedRefs = CiteTB.Dialog.action({
		name: 'namedrefs',
		title: 'cite-named-refs-title',
		setup: CiteTB.setupNamedRefs,
		buttons: {
			'cite-form-submit': dialog => {
				const name = $('#cite-namedref-select').val();
				if (name) {
					dialog.insert(CiteTB.getNamedRef(name, true));
				}
			},
			'wikieditor-toolbar-tool-link-cancel': dialog => dialog.close()
		}
	});

	const errorCheck = CiteTB.Dialog.action({
		name: 'errorcheck',
		title: 'cite-errorcheck-label',
		setup: CiteTB.setupErrorCheck,
		buttons: {
			'cite-errorcheck-submit': dialog => {
				let errors = [];
				for (const input of dialog.$content.find('input:checked').get()) {
					errors = errors.concat(CiteTB.ErrorChecks[input.value].run());
				}
				CiteTB.displayErrors(errors);
				dialog.close();
			},
			'wikieditor-toolbar-tool-link-cancel': dialog => dialog.close()
		}
	});

	const refsection = {
		sections: {
			cites: {
				type: 'toolbar',
				label: mw.msg('cite-section-label'),
				groups: {
					template: {
						tools: {
							template: {
								type: 'select',
								label: mw.msg('cite-template-list'),
								list: temlist
							}
						}
					},
					namedrefs: {
						label: mw.msg('cite-named-refs-label'),
						tools: {
							nrefs: {
								type: 'button',
								action: namedRefs,
								icon: '//thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Nuvola_clipboard_lined.svg/60px-Nuvola_clipboard_lined.svg.png',
								section: 'cites',
								group: 'namedrefs',
								label: mw.msg('cite-named-refs-button')
							}
						}
					},
					errorcheck: {
						label: mw.msg('cite-errorcheck-label'),
						tools: {
							echeck: {
								type: 'button',
								action: errorCheck,
								icon: '//thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Nuvola_apps_korganizer-NO.png/60px-Nuvola_apps_korganizer-NO.png',
								section: 'cites',
								group: 'errorcheck',
								label: mw.msg('cite-errorcheck-button')
							}
						}
					}
				}
			}
		}
	};

	try {
		$target.wikiEditor('addToToolbar', refsection);
	} catch (e) {
		// error occurred setting up wikieditor.
	}
};

// Standalone imports on other wikis still need their local messages.
if (!window.refToolbarUseResourceLoader) {
	$(function () {
		mw.loader.load('/w/index.php?title=MediaWiki:RefToolbarMessages-en.js&action=raw&ctype=text/javascript');
	});
}

// Setup the main object
CiteTB.mainRefList = [];
CiteTB.refsReady = $.Callbacks('once memory');

// REF FUNCTIONS
// Actually assemble a ref from user input
CiteTB.getRef = function (inneronly, forinsert) {
	let i, j, g, group;
	const template = CiteTB.getOpenTemplate();
	const templatename = template.templatename;
	let res = '';
	const refobj = { shorttag: false };
	if (!inneronly) {
		group = $('#cite-' + CiteTB.escStr(template.shortform) + '-group').val();
		let refname = $('#cite-' + CiteTB.escStr(template.shortform) + '-name').val();
		res += '<ref';
		if (refname) {
			refname = refname.trim();
			res += ' name=' + CiteTB.getQuotedString(refname);
			refobj.refname = refname;
		}
		if (group) {
			group = group.trim();
			res += ' group=' + CiteTB.getQuotedString(group);
			refobj.refgroup = group;
		}
		res += '>';
	}
	let content = '{{' + templatename;
	for (g in template.incrementables) {
		group = template.incrementables[g];
		for (i = 1; i <= group.val; i++) {
			for (j = 0; j < group.fields.length; j++) {
				const fieldname = group.fields[j].field;
				const fieldid = fieldname.replace('<N>', i.toString());
				const field = $('#cite-' + CiteTB.escStr(template.shortform) + '-' + fieldid).val();
				if (field) {
					content += ' |' + fieldid + '=';
					content += field.trim();
				}
			}
		}
	}
	for (i = 0; i < template.basic.length; i++) {
		if (template.basic[i].increment_group) {
			continue;
		}
		const fieldname = template.basic[i].field;
		const field = $('#cite-' + CiteTB.escStr(template.shortform) + '-' + fieldname).val();
		if (field) {
			content += ' |' + fieldname + '=';
			content += field.trim();
		}
	}
	if ($('#cite-form-status').val() !== 'closed') {
		for (i = 0; i < template.extra.length; i++) {
			if (template.extra[i].increment_group) {
				continue;
			}
			const fieldname = template.extra[i].field;
			const field = $('#cite-' + CiteTB.escStr(template.shortform) + '-' + fieldname).val();
			if (field) {
				content += ' |' + fieldname + '=';
				content += field.trim();
			}
		}
	}
	content += '}}';
	res += content;
	refobj.content = content;
	if (!inneronly) {
		res += '</ref>';
	}
	if (forinsert) {
		CiteTB.mainRefList.push(refobj);
	}
	return res;
};

// Make a reference to a named ref
CiteTB.getNamedRef = function (refname, forinsert) {
	if (forinsert) {
		CiteTB.mainRefList.push({ shorttag: true, refname: refname });
	}
	return '<ref name=' + CiteTB.getQuotedString(refname) + ' />';
};

// Function to load the ref list
CiteTB.loadRefs = function () {
	// Section edits and template expansion fetch the text asynchronously.
	if (CiteTB.refsReady.fired() || (CiteTB.refsRequest && CiteTB.refsRequest.state() === 'pending')) {
		return;
	}
	// A full-page read already includes references inserted through the toolbar.
	if ($("input[name='wpSection']").val() === '') {
		CiteTB.mainRefList.length = 0;
	}
	CiteTB.refsRequest = CiteTB.getPageText(CiteTB.loadRefsInternal);
};

// Function that actually loads the list from the page text
CiteTB.loadRefsInternal = function (text) {
	// What this does:             extract first name/group                                     extract second name/group                                          shorttag   inner content
	const refsregex = /< *ref(?: +(name|group) *= *(?:"([^"]*?)"|'([^']*?)'|([^ '"\/\>]*?)) *)? *(?: +(name|group) *= *(?:"([^"]*?)"|'([^']*?)'|([^ '"\/\>]*?)) *)? *(?:\/ *>|>((?:.|\n)*?)< *\/ *ref *>)/gim;
	// This should work regardless of the quoting used for names/groups and for linebreaks in the inner content
	while (true) {
		const ref = refsregex.exec(text);
		if (ref === null) {
			break;
		}
		const refobj = {};
		if (ref[9]) { // Content + short tag check
			refobj.content = ref[9];
			refobj.shorttag = false;
		} else {
			refobj.shorttag = true;
		}
		if (ref[1] !== '') { // First name/group
			if (ref[2]) {
				refobj['ref' + ref[1]] = ref[2];
			} else if (ref[3]) {
				refobj['ref' + ref[1]] = ref[3];
			} else {
				refobj['ref' + ref[1]] = ref[4];
			}
		}
		if (ref[5] !== '') { // Second name/group
			if (ref[6]) {
				refobj['ref' + ref[5]] = ref[6];
			} else if (ref[7]) {
				refobj['ref' + ref[5]] = ref[7];
			} else {
				refobj['ref' + ref[5]] = ref[8];
			}
		}
		CiteTB.mainRefList.push(refobj);
	}
	CiteTB.refsReady.fire();
};

// AJAX FUNCTIONS
// Parse some wikitext and hand it off to a callback function
CiteTB.parse = function (text, callback) {
	$.post(mw.util.wikiScript('api'),
		{ action: 'parse', title: mw.config.get('wgPageName'), text: text, prop: 'text', format: 'json' },
		function (data) {
			const html = data.parse.text['*'];
			callback(html);
		},
		'json'
	);
};

// Use the API to expand templates on some text
CiteTB.expandtemplates = function (text, callback) {
	return $.post(mw.util.wikiScript('api'),
		{ action: 'expandtemplates', title: mw.config.get('wgPageName'), text: text, format: 'json' },
		function (data) {
			const restext = data.expandtemplates['*'];
			callback(restext);
		},
		'json'
	);
};

// Function to get the page text
CiteTB.getPageText = function (callback) {
	const section = $("input[name='wpSection']").val();
	if (section !== '') {
		const postdata = {
			action: 'query',
			prop: 'revisions',
			rvprop: 'content',
			pageids: mw.config.get('wgArticleId'),
			format: 'json'
		};
		if (CiteTB.getOption('expandtemplates')) {
			postdata.rvexpandtemplates = '1';
		}
		return $.get(mw.util.wikiScript('api'),
			postdata,
			function (data) {
				const pagetext = data.query.pages[mw.config.get('wgArticleId').toString()].revisions[0]['*'];
				callback(pagetext);
			},
			'json'
		);
	}
	const text = $('#wpTextbox1').textSelection('getContents');
	if (CiteTB.getOption('expandtemplates')) {
		return CiteTB.expandtemplates(text, callback);
	}
	callback(text);
};

// Safe version of decodeURIComponent() that doesn't throw exceptions.
// If the native decodeURIComponent() threw an exception, the original string will be returned.
CiteTB.safeDecodeURIComponent = function (s) {
	try {
		s = decodeURIComponent(s);
	} catch (e) {
	}
	return s;
};

/**
 * Convert one Citoid result into RefToolbar autofill properties.
 *
 * The property names must match the "autofillprop" values in
 * MediaWiki:RefToolbarConfig.js, not the citation template parameters.
 *
 * @param {Object} entry One item from the Citoid response body.
 * @param {string} tem Target citation template short name, e.g. 'book'.
 * @return {Object} Autofill properties; empty if nothing matched.
 */
CiteTB.transformCitoidResponse = function (entry, tem) {
	const result = {};
	// A pipe ends the template parameter. CiteTB.getRef joins the field
	// values into wikitext and does not escape them.
	const escapePipes = function (text) {
		return typeof text === 'string' ? text.replace(/\|/g, '{{!}}') : text;
	};
	// Citoid puts the chapter in "title" and the book in "bookTitle". Only
	// cite book has a chapter field.
	const isBookSection = entry.itemType === 'bookSection' && tem === 'book';

	Object.keys(entry).forEach(function (key) {
		let value = escapePipes(entry[key]);

		// Zotero has one field name for each item type. The /mediawiki/
		// format keeps them separate, so each case lists all the names that
		// Zotero maps to the same base field.
		switch (key) {
			case 'publicationTitle':
			case 'blogTitle':
			case 'bookTitle':
			case 'dictionaryTitle':
			case 'encyclopediaTitle':
			case 'forumTitle':
			case 'proceedingsTitle':
			case 'programTitle':
			case 'websiteTitle':
				// RefToolbar maps every containing-work title to journal
				if (isBookSection) {
					result.title = value;
				} else {
					result.journal = value;
				}
				break;
			case 'title':
			case 'caseName':
			case 'nameOfAct':
			case 'subject':
				if (isBookSection) {
					result.chapter = value;
				} else {
					result.title = value;
				}
				break;
			case 'volume':
			case 'codeVolume':
			case 'reporterVolume':
				result.volume = value;
				break;
			case 'issue':
				result.issue = value;
				break;
			case 'edition':
				// Citoid returns "1st ed"; the templates want "1st".
				value = value.split(' edition').join('');
				value = value.split(' ed.').join('');
				value = value.split(' ed').join('');
				result.edition = value;
				break;
			case 'publisher':
			case 'company':
			case 'distributor':
			case 'institution':
			case 'label':
			case 'network':
			case 'studio':
			case 'university':
				result.publisher = value;
				break;
			case 'pages':
			case 'codePages':
			case 'firstPage':
				result.pages = value;
				break;
			// Citoid can return several identifiers; the templates take one.
			case 'ISBN':
				result.isbn = escapePipes(Array.isArray(value) ? value[0] : value);
				break;
			case 'ISSN':
				result.issn = escapePipes(Array.isArray(value) ? value[0] : value);
				break;
			case 'date':
			case 'dateDecided':
			case 'dateEnacted':
			case 'issueDate':
				result.date = value;
				break;
			case 'DOI':
				result.doi = value;
				break;
			case 'language':
				result.language = value;
				break;
			case 'place':
				result.location = value;
				break;
			case 'author':
				value.forEach(function (author) {
					// Reject name parts that start with a digit. These are
					// dates from bad metadata.
					const firstName = /^\d/.test(author[0]) ? '' : escapePipes(author[0]);
					const lastName = /^\d/.test(author[1]) ? '' : escapePipes(author[1]);
					// Accept an institutional author, which has no first name.
					if (lastName) {
						if (!result.authors) {
							result.authors = [];
						}
						// CiteTB.autoFill expects [last, first].
						result.authors.push([lastName, firstName || '']);
					}
				});
				break;
		}
	});

	return result;
};

// Autofill a template from an ID (ISBN, DOI, PMID, URL)
CiteTB.initAutofill = function () {
	const $lookup = $(this);
	if ($lookup.data('loading')) {
		return false;
	}
	const elemid = $lookup.attr('id');
	const res = /^cite\-auto\-(.*?)\-(.*)\-(.*)$/.exec(elemid);
	const tem = res[1];
	const field = res[2];
	const autotype = res[3];
	let id = $('#cite-' + tem + '-' + field).val();
	if (!id) {
		return false;
	}
	const serviceUrl = mw.config.get('wgCitoidConfig').citoidServiceUrl;
	if (!serviceUrl) {
		return false;
	}
	// Citoid expects minimally encoded input, so do some speculative decoding here to avoid
	// 404 fetches. https://phabricator.wikimedia.org/T146539
	id = CiteTB.safeDecodeURIComponent(id);
	const $loading = $('<img />').attr({
		src: 'https://upload.wikimedia.org/wikipedia/commons/4/42/Loading.gif',
		alt: mw.messages.get('cite-loading'),
		title: mw.messages.get('cite-loading'),
		width: 20,
		height: 20
	});
	$lookup.data('loading', true).hide().after($loading);
	// This is a close copy of how ve.ui.CitoidInspector does this request:
	(new mw.Api({
		ajax: {
			// Older configuration has a trailing /api
			url: serviceUrl.replace(/\/api$/, '') + '/mediawiki/' + encodeURIComponent(id),
			// Request content language of wiki from citoid service
			headers: { 'accept-language': mw.config.get('wgContentLanguage') },
			timeout: 30 * 1000, // 30 seconds
			type: 'GET'
		}
	})).get().always(function () {
		$loading.remove();
		$lookup.removeData('loading').show();
	}).then(function (results) {
		// A failed lookup is a 404, which rejects. Do not clear the fields
		// the user already filled in.
		if (!results || !results[0] || !document.contains($lookup[0])) {
			return;
		}
		CiteTB.autoFill(CiteTB.transformCitoidResponse(results[0], tem), tem, autotype);
	});
	return false;
};

// Callback for autofill
// TODO: Autofill the URL, at least for DOI
CiteTB.autoFill = function (data, template, type) {
	const cl = 'cite-' + template + '-';
	$('.' + cl + 'title').val(data.title);
	// Fill in authors
	if (data.authors && data.authors.length > 0) {
		if ($('.' + cl + 'last-incr-1').length !== 0) {
			const classes = $('.' + cl + 'last-incr-1').eq(0).attr('class').split(/\s+/);
			let group = false;
			const patt = /cite-[^-]*?-incr-(.*)/;
			for (let c = 0; c < classes.length; c++) {
				if (patt.exec(classes[c])) {
					group = patt.exec(classes[c])[1];
					break;
				}
			}
			$('.' + cl + 'last-incr-1').val(data.authors[0][0]);
			$('.' + cl + 'first-incr-1').val(data.authors[0][1]);
			const elemid = '#cite-incr-' + template + '-' + group;
			for (let i = 2; i < data.authors.length + 1; i++) {
				$(elemid).trigger('click');
				$('.' + cl + 'last-incr-' + i.toString()).val(data.authors[i - 1][0]);
				$('.' + cl + 'first-incr-' + i.toString()).val(data.authors[i - 1][1]);
			}
		} else if ($('.' + cl + 'author-incr-1').length !== 0) {
			const classes = $('.' + cl + 'author-incr-1').eq(0).attr('class').split(/\s+/);
			let group = false;
			const patt = /cite-[^-]*?-incr-(.*)/;
			for (let c = 0; c < classes.length; c++) {
				if (patt.exec(classes[c])) {
					group = patt.exec(classes[c])[1];
					break;
				}
			}
			$('.' + cl + 'author-incr-1').val(data.authors[0].join(', '));
			const elemid = '#cite-incr-' + template + '-' + group;
			for (let i = 2; i < data.authors.length + 1; i++) {
				$(elemid).trigger('click');
				$('.' + cl + 'author-incr-' + i.toString()).val(data.authors[i - 1].join(', '));
			}
		} else if ($('.' + cl + 'last1').length !== 0) {
			for (let i = 0; data.authors && i < data.authors.length; i++) {
				if ($('.' + cl + 'last' + (i + 1)).length) {
					$('.' + cl + 'last' + (i + 1)).val(data.authors[i][0]);
					$('.' + cl + 'first' + (i + 1)).val(data.authors[i][1]);
				} else {
					const coauthors = [];
					for (let j = i; j < data.authors.length; j++) {
						coauthors.push(data.authors[j].join(', '));
					}
					$('.' + cl + 'coauthors').val(coauthors.join('; '));
					break;
				}
			}
		} else if ($('.' + cl + 'author1').length !== 0) {
			for (let i = 0; data.authors && i < data.authors.length; i++) {
				if ($('.' + cl + 'author' + (i + 1)).length) {
					$('.' + cl + 'author' + (i + 1)).val(data.authors[i].join(', '));
				} else {
					const coauthors = [];
					for (let j = i; j < data.authors.length; j++) {
						coauthors.push(data.authors[j].join(', '));
					}
					$('.' + cl + 'coauthors').val(coauthors.join('; '));
					break;
				}
			}
		} else {
			const authors = [];
			for (let i = 0; data.authors && i < data.authors.length; i++) {
				authors.push(data.authors[i].join(', '));
			}
			$('.' + cl + 'authors').val(authors.join('; '));
		}
	}

	// Format partial dates of the format YYYY-MM, YYYY-MM-XX, or YYYY-MM-DD correctly
	if (data.date) {
		try {
			const DT = new Date(data.date);
			if (/^\d{4}-\d{2}(-XX)?$/i.test(data.date)) {
				data.date = data.date.replace('-XX', '');
				$('.' + cl + 'date').val(CiteTB.formatDate(DT, false, true));
			} else if (/^\d{4}-\d{2}-\d{2}?/i.test(data.date)) {
				$('.' + cl + 'date').val(CiteTB.formatDate(DT, true, true));
			} else {
				$('.' + cl + 'date').val(data.date);
			}
		} catch (e) {
		}
	} else {
		$('.' + cl + 'date').val(data.date);
	}

	if (type === 'pmid' || type === 'doi') {
		$('.' + cl + 'journal').val(data.journal);
		$('.' + cl + 'volume').val(data.volume);
		$('.' + cl + 'issue').val(data.issue);
		$('.' + cl + 'pages').val(data.pages);
		if (type === 'pmid' && data.doi) {
			$('.' + cl + 'doi').val(data.doi);
		}
	} else if (type === 'isbn') {
		$('.' + cl + 'publisher').val(data.publisher);
		$('.' + cl + 'location').val(data.location);
		$('.' + cl + 'edition').val(data.edition);
	} else if (type === 'url') {
		$('.' + cl + 'journal').val(data.journal);
		$('.' + cl + 'volume').val(data.volume);
		$('.' + cl + 'issue').val(data.issue);
		$('.' + cl + 'pages').val(data.pages);
		$('.' + cl + 'publisher').val(data.publisher);
		$('.' + cl + 'edition').val(data.edition);
		$('.' + cl + 'isbn').val(data.isbn);
		$('.' + cl + 'issn').val(data.issn);
		$('.' + cl + 'doi').val(data.doi);
		// "en-US" isn't a valid value for the language parameter
		if (data.language && data.language !== 'en-US' && data.language !== 'en-GB') {
			$('.' + cl + 'language').val(data.language);
		}
		$('.' + cl + 'chapter').val(data.chapter);
	}
};

// FORM DIALOG FUNCTIONS
// Add new incrementable fields
CiteTB.incrementFields = function (e) {
	e.preventDefault();
	const template = CiteTB.getOpenTemplate();
	const currentrow = $(this).parents('tr')[0];
	const elemid = $(this).attr('id');
	$(this).prev().css('width', '100%');
	$(this).remove();
	const res = /^cite\-incr\-(.*?)\-(.*)$/.exec(elemid);
	const increments = template.incrementables[res[2]];
	increments.val += 1;
	const trs = template.makeFormInner(increments.fields, false);
	trs.reverse();
	for (let i = 0; i < trs.length; i++) {
		$(currentrow).after(trs[i]);
	}
};

// fill the accessdate param with the current date
CiteTB.fillAccessdate = function () {
	const elemid = $(this).attr('id');
	const res = /^cite\-date\-(.*?)\-(.*)$/.exec(elemid);
	const id = res[1];
	const field = res[2];
	const DT = new Date();
	const datestr = CiteTB.formatDate(DT);
	$('#cite-' + id + '-' + field).val(datestr);
	return false;
};

CiteTB.formatDate = function (DT, useday, usemonth) {
	if (typeof useday === 'undefined') {
		useday = true;
	}
	if (typeof usemonth === 'undefined') {
		usemonth = true;
	}
	let datestr = CiteTB.getOption('date format');
	let zmonth = '';
	let month = DT.getUTCMonth() + 1;
	if (month < 10) {
		zmonth = '0' + month.toString();
	} else {
		zmonth = month.toString();
	}
	month = month.toString();
	let zdate = '';
	let date = DT.getUTCDate();
	if (date < 10) {
		zdate = '0' + date.toString();
	} else {
		zdate = date.toString();
	}
	date = date.toString();
	if (useday) {
		datestr = datestr.replace('<date>', date);
		datestr = datestr.replace('<zdate>', zdate);
	} else {
		datestr = datestr.replace('<date>', '');
		datestr = datestr.replace('<zdate>', '');
	}
	if (usemonth) {
		datestr = datestr.replace('<month>', month);
		datestr = datestr.replace('<zmonth>', zmonth);
		datestr = datestr.replace('<monthname>', CiteTB.getOption('months')[DT.getUTCMonth()]);
	} else {
		datestr = datestr.replace('<month>', '');
		datestr = datestr.replace('<zmonth>', '');
		datestr = datestr.replace('<monthname>', '');
	}
	datestr = datestr.replace('<year>', DT.getUTCFullYear().toString());
	return datestr.replace(/^[ \/\-\,\.]*(.*?)[ \/\-\,\.]*$/g, '$1'); // Cleanup any dangling spaces or connectors that might result from omitting date/month
};

// Function called after the ref list is loaded, to actually set the contents of the named ref dialog
// Until the list is loaded, its just a "Loading" placeholder
CiteTB.setupNamedRefs = function () {
	const names = [];
	let i;
	for (i = 0; i < CiteTB.mainRefList.length; i++) {
		if (!CiteTB.mainRefList[i].shorttag && CiteTB.mainRefList[i].refname) {
			names.push(CiteTB.mainRefList[i]);
		}
	}
	const stuff = $('<div>');
	$('#citetoolbar-namedrefs').html(stuff);
	if (names.length === 0) {
		stuff.html(mw.messages.get('cite-no-namedrefs'));
	} else {
		stuff.html(mw.messages.get('cite-namedrefs-intro'));
		const select = $('<select id="cite-namedref-select">');
		select.append($('<option value="" />').text(mw.messages.get('cite-named-refs-dropdown')));
		for (i = 0; i < names.length; i++) {
			select.append($('<option />').text(names[i].refname));
		}
		stuff.after(select);
		select.before('<br />');
		const prevlabel = $('<div id="cite-nref-preview-label" style="display:none;" />').html(mw.messages.get('cite-raw-preview'));
		select.after(prevlabel);
		prevlabel.before('<br /><br />');
		prevlabel.after('<div id="cite-namedref-preview" style="padding:0.5em; font-size:110%" />');
		const parselabel = $('<span id="cite-parsed-label" style="display:none;" />').html(mw.messages.get('cite-parsed-label'));
		$('#cite-namedref-preview').after(parselabel);
		parselabel.after('<div id="cite-namedref-parsed" style="padding-bottom:0.5em; font-size:110%" />');
		const link = $('<a href="#" id="cite-nref-parse" style="margin:0 1em 0 1em; display:none; color:darkblue" />');
		link.html(mw.messages.get('cite-form-parse'));
		$('#cite-namedref-parsed').after(link);

		$('#cite-namedref-select').on('change', CiteTB.namedRefSelectClick);
		$('#cite-nref-parse').on('click', CiteTB.nrefParseClick);
	}
};

// Function to get the errorcheck form HTML
CiteTB.setupErrorCheck = function () {
	const form = $('<div id="cite-errorcheck-heading" />').html(mw.messages.get('cite-errorcheck-heading'));
	const ul = $("<ul id='cite-errcheck-list' />");
	let test;
	for (const t in CiteTB.ErrorChecks) {
		test = CiteTB.ErrorChecks[t];
		ul.append(test.getRow());
	}
	form.append(ul);
	$('#citetoolbar-errorcheck').html(form);
};

// Callback function for parsed preview
CiteTB.fillNrefPreview = function (parsed) {
	$('#cite-parsed-label').show();
	$('#cite-namedref-parsed').html(parsed);
};

// Click handler for the named-ref parsed preview
CiteTB.nrefParseClick = function () {
	const choice = $('#cite-namedref-select').val();
	if (choice === '') {
		$('#cite-parsed-label').hide();
		$('#cite-namedref-parsed').text('');
		return false;
	}
	$('#cite-nref-parse').hide();
	for (let i = 0; i < CiteTB.mainRefList.length; i++) {
		if (!CiteTB.mainRefList[i].shorttag && CiteTB.mainRefList[i].refname === choice) {
			CiteTB.parse(CiteTB.mainRefList[i].content, CiteTB.fillNrefPreview);
			return false;
		}
	}
};

// Click handler for the named-ref dropdown
CiteTB.lastnamedrefchoice = '';
CiteTB.namedRefSelectClick = function () {
	const choice = $('#cite-namedref-select').val();
	if (CiteTB.lastnamedrefchoice === choice) {
		return;
	}
	CiteTB.lastnamedrefchoice = choice;
	$('#cite-parsed-label').hide();
	$('#cite-namedref-parsed').text('');
	if (choice === '') {
		$('#cite-nref-preview-label').hide();
		$('#cite-namedref-preview').text('');
		$('#cite-nref-parse').hide();
		return;
	}
	for (let i = 0; i < CiteTB.mainRefList.length; i++) {
		if (!CiteTB.mainRefList[i].shorttag && CiteTB.mainRefList[i].refname === choice) {
			$('#cite-nref-preview-label').show();
			$('#cite-namedref-preview').text(CiteTB.mainRefList[i].content);
			if (CiteTB.getOption('autoparse')) {
				CiteTB.nrefParseClick();
			} else {
				$('#cite-nref-parse').show();
			}
		}
	}
};

CiteTB.preview = function (dialog) {
	const div = dialog.$content;
	div.find('.cite-preview-label').show();
	div.find('.cite-ref-preview')
		.text(CiteTB.getRef(false, false))
		.show();

	if (CiteTB.getOption('autoparse')) {
		CiteTB.prevParseClick();
	} else {
		div.find('.cite-prev-parse').show();
		div.find('.cite-prev-parsed-label').hide();
		div.find('.cite-preview-parsed').empty();
	}
};

// Keep the response tied to the form that requested it, even after a reset or reopen.
CiteTB.prevParseClick = function () {
	const form = CiteTB.activeDialog.$content.find('.cite-form-container');
	form.find('.cite-prev-parse').hide();
	CiteTB.parse(CiteTB.getRef(true, false), function (text) {
		form.find('.cite-prev-parsed-label').show();
		form.find('.cite-preview-parsed').html(text);
	});
};

// Show/hide the extra fields in the dialog box
CiteTB.showHideExtra = function () {
	const template = CiteTB.getOpenTemplate();
	const div = $('#citetoolbar-' + CiteTB.escStr(template.shortform));
	const setting = div.find('.cite-form-status').val();
	if (setting === 'closed') {
		div.find('.cite-form-status').val('open');
		div.find('.cite-extra-fields').show(1, function () {
			// jQuery adds "display:block", which screws things up
			div.find('.cite-extra-fields').attr('style', 'width:100%; background-color:transparent;');
		});
	} else {
		div.find('.cite-form-status').val('closed');
		div.find('.cite-extra-fields').hide();
	}
};

// Resets form fields and previews
CiteTB.resetForm = function () {
	const template = CiteTB.getOpenTemplate();
	const div = $('#citetoolbar-' + CiteTB.escStr(template.shortform));
	div.html(template.getForm());
};

// STRING UTILITY FUNCTIONS
// Returns a string quoted as necessary for name/group attributes
CiteTB.getQuotedString = function (s) {
	const sq = /\'/.test(s); // single quotes
	const dq = /\"/.test(s); // double quotes
	if (!sq && !dq) { // Always quotes for non-latin alphabet
		return '"' + s + '"';
	} else if (!dq) { // Can use double quotes
		return '"' + s + '"';
	} else if (!sq) { // Can use single quotes
		return "'" + s + "'";
	} else { // Has double and single quotes
		s = s.replace(/\"/g, '\'');
		return '"' + s + '"';
	}
};

// Fix up strings for output - capitalize first char, replace underscores with spaces
CiteTB.fixStr = function (s) {
	s = s.slice(0, 1).toUpperCase() + s.slice(1);
	s = s.replace('_', ' ');
	return s;
};

// Escape spaces and quotes for use in HTML classes/ids
CiteTB.escStr = function (s) {
	return s.replace(' ', '-').replace("'", "\'").replace('"', '\"');
};

// MISC FUNCTIONS
// Determine which template form is open, and get the template object for it
CiteTB.getOpenTemplate = function () {
	return CiteTB.activeDialog && CiteTB.activeDialog.template;
};

// Display the report for the error checks
CiteTB.displayErrors = function (errors) {
	$('#cite-err-report').remove();
	const table = $('<table id="cite-err-report" style="width:100%; border:1px solid #A9A9A9; background-color:#FFEFD5; padding:0.25em; margin-top:0.5em" />');
	$('#editpage-copywarn').before(table);
	let tr;
	const tr1 = $('<tr style="width:100%" />');
	const th1 = $('<th style="width:60%; font-size:110%" />').html(mw.messages.get('cite-err-report-heading'));
	const th2 = $('<th style="text-align:right; width:40%" />');
	const im = $('<img />').attr('src', '//thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Gtk-stop.svg/20px-Gtk-stop.svg.png');
	im.attr('alt', mw.messages.get('cite-err-report-close')).attr('title', mw.messages.get('cite-err-report-close'));
	const ad = $('<a id="cite-err-check-close" />').attr('href', '#');
	ad.append(im);
	th2.append(ad);
	tr1.append(th1).append(th2);
	table.append(tr1);
	$('#cite-err-check-close').on('click', function () {
		$('#cite-err-report').remove();
	});
	if (errors.length === 0) {
		tr = $('<tr style="width:100%;" />');
		const td = $('<td style="text-align:center; margin:1.5px;" />').html(mw.messages.get('cite-err-report-empty'));
		tr.append(td);
		table.append(tr);

		return;
	}
	for (const e in errors) {
		const err = errors[e];
		tr = $('<tr style="width:100%;" />');
		const td1 = $('<td style="border: 1px solid black; margin:1.5px; width:60%" />').html(err.err);
		const td2 = $('<td style="border: 1px solid black; margin:1.5px; width:40%" />').html(mw.messages.get(err.msg));
		tr.append(td1).append(td2);
		table.append(tr);
	}
};
