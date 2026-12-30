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
			// Existing field names in the public citeTemplate API.
			camelcase: ['error', { allow: ['^increment_group$', '^increment_button$'] }],
			// These rules fail on the imported gadget. Re-enable them as we clean it up.
			eqeqeq: 'off',
			'max-len': 'off',
			'new-cap': 'off',
			'no-jquery/no-global-selector': 'off',
			'no-jquery/no-jquery-ui': 'off',
			'no-jquery/no-parse-html-literal': 'off',
			'no-jquery/no-sizzle': 'off',
			'no-jquery/variable-pattern': 'off',
			'no-new': 'off',
			'no-use-before-define': 'off',
			'no-useless-escape': 'off',
			'no-var': 'off',
			'object-curly-spacing': 'off',
			'prefer-arrow-callback': 'off',
			quotes: 'off',
			'space-before-function-paren': 'off'
		}
	},
	{
		// default rules we don't like
		rules: {
			'array-bracket-spacing': ['error', 'never'],
			'arrow-parens': 'off',
			'comma-dangle': 'off',
			'computed-property-spacing': ['error', 'never'],
			'space-in-parens': ['error', 'never'],
			'template-curly-spacing': ['error', 'never'],
			'no-nested-ternary': 'error'
		}
	}
]);
