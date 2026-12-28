export default {
  semi: false,
  singleQuote: true,
  printWidth: 100,
  arrowParens: 'avoid',
  plugins: ['prettier-plugin-ember-template-tag'],
  overrides: [{ files: '*.gts', options: { templateSingleQuote: false } }],
}
