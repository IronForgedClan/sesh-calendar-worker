/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  env: { es2022: true, node: true, serviceworker: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  extends: ['eslint:recommended', 'prettier'],
  ignorePatterns: ['node_modules/', 'coverage/', 'tmp/', '.wrangler/'],
  globals: {
    caches: 'readonly',
  },
  rules: {
    'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'no-console': 'off',
    eqeqeq: ['error', 'always', { null: 'ignore' }],
  },
};
