const js = require('@eslint/js');
const pluginCypress = require('eslint-plugin-cypress');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'cypress/reports/**', 'app/data/**'] },
  js.configs.recommended,
  { languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } } },
  {
    files: ['app/public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
    rules: { 'no-unused-vars': 'off' },
  },
  {
    files: ['cypress/**/*.js'],
    ...pluginCypress.configs.recommended,
    languageOptions: { sourceType: 'module', globals: { ...globals.browser, ...globals.mocha, cy: 'readonly', Cypress: 'readonly', expect: 'readonly', assert: 'readonly' } },
  },
];
