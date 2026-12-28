'use strict';

const { defineConfig } = require('eslint/config');
const wikimedia = require('eslint-config-wikimedia/flat');

module.exports = defineConfig([
	{
		files: ['eslint.config.js', 'scripts/**/*.js', 'tests/**/*.js'],
		extends: [wikimedia('server')],
		languageOptions: { sourceType: 'commonjs' }
	},
	{
		files: ['src/**/*.js'],
		extends: [wikimedia('client', 'jquery', 'mediawiki')],
		languageOptions: { sourceType: 'script' },
		rules: {
			// These rules fail on the imported gadget. Re-enable them as we clean it up.
			'block-scoped-var': 'off',
			'comma-dangle': 'off',
			'dot-notation': 'off',
			'eol-last': 'off',
			eqeqeq: 'off',
			indent: 'off',
			'jsdoc/check-tag-names': 'off',
			'key-spacing': 'off',
			'max-len': 'off',
			'mediawiki/class-doc': 'off',
			'mediawiki/msg-doc': 'off',
			'new-cap': 'off',
			'no-implicit-globals': 'off',
			'no-jquery/no-event-shorthand': 'off',
			'no-jquery/no-global-selector': 'off',
			'no-jquery/no-in-array': 'off',
			'no-jquery/no-jquery-ui': 'off',
			'no-jquery/no-parse-html-literal': 'off',
			'no-jquery/no-ready-shorthand': 'off',
			'no-jquery/no-sizzle': 'off',
			'no-jquery/no-trim': 'off',
			'no-jquery/variable-pattern': 'off',
			'no-multi-spaces': 'off',
			'no-new': 'off',
			'no-redeclare': 'off',
			'no-trailing-spaces': 'off',
			'no-undef': 'off',
			'no-unused-vars': 'off',
			'no-use-before-define': 'off',
			'no-useless-escape': 'off',
			'no-var': 'off',
			'object-curly-spacing': 'off',
			'prefer-arrow-callback': 'off',
			'quote-props': 'off',
			quotes: 'off',
			semi: 'off',
			'space-before-function-paren': 'off',
			'spaced-comment': 'off'
		}
	},
	{
		// default rules we don't like
		rules: {
			'array-bracket-spacing': ['error', 'never'],
			'arrow-parens': 'off',
			'computed-property-spacing': ['error', 'never'],
			'space-in-parens': ['error', 'never'],
			'template-curly-spacing': ['error', 'never'],
			'no-nested-ternary': 'error'
		}
	}
]);
