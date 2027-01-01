'use strict';

module.exports = {
	projects: [
		{
			displayName: 'gadget',
			roots: ['<rootDir>/tests/gadget'],
			testEnvironment: 'jsdom',
			setupFilesAfterEnv: ['mock-mediawiki'],
			resetModules: true,
			restoreMocks: true
		},
		{
			displayName: 'scripts',
			roots: ['<rootDir>/tests/scripts'],
			testEnvironment: 'node',
			restoreMocks: true
		}
	]
};
