const globals = require('globals');

const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
};

module.exports = [
  { ignores: ['.local/**', 'dist/**', 'app/assets/generated/**'] },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules,
  },
  {
    files: ['app/ui/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser, module: 'readonly' }, // Two UI scripts also run in CommonJS.
    },
    rules,
  },
];
