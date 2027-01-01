'use strict';

module.exports = {
	testMatch: ['<rootDir>/tests/gadget*.js'],
	testEnvironment: 'jsdom',
	setupFilesAfterEnv: ['mock-mediawiki'],
	resetModules: true,
	restoreMocks: true
};
