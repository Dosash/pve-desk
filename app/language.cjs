const i18n = require('./i18n/index.js');

function supported(code) {
  return typeof code === 'string' && Object.hasOwn(i18n.languages, code);
}

function resolveLanguage(locale) {
  const base = locale.toLowerCase().split('-')[0];
  if (base === 'zh') return 'zh-CN';
  return supported(base) ? base : 'en';
}

function activate(code) {
  if (!supported(code)) throw new Error(i18n.tr('Choose a language.'));
  const messages = code === 'en' ? {} : require('./i18n/' + code + '.json');
  i18n.apply(code, messages);
  return { language: code, messages };
}

module.exports = { activate, supported, resolveLanguage, tr: i18n.tr };
