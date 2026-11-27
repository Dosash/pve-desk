'use strict';

const i18n = (() => {
  const languages = Object.freeze({
    en: 'English', ru: 'Русский', de: 'Deutsch', es: 'Español', 'zh-CN': '简体中文',
  });
  let language = 'en';
  let messages = {};

  function apply(code, catalog) {
    language = code;
    messages = catalog;
  }

  function tr(key, values) {
    const message = Object.hasOwn(messages, key) ? messages[key] : key;
    return values ? message.replace(/\{(\w+)\}/g, (_, name) => values[name]) : message;
  }

  return { languages, apply, tr, get language() { return language; } };
})();

if (typeof module !== 'undefined') module.exports = i18n;
