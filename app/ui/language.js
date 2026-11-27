'use strict';

const { tr } = i18n;

function applyLanguage({ language, messages }) {
  i18n.apply(language, messages);
  document.documentElement.lang = language;
}

function languageSettings() {
  const options = Object.entries(i18n.languages).map(([code, name]) =>
    `<option lang="${code}" value="${code}" ${i18n.language === code ? 'selected' : ''}>${name}</option>`).join('');
  return `<section class="card settings-card"><label>${tr('Interface language')}
    <select id="language-select">${options}</select></label></section>`;
}

function firstRunLanguage() {
  const buttons = Object.entries(i18n.languages).map(([code, name]) =>
    `<button class="btn" type="button" lang="${code}" value="${code}">${name}</button>`).join('');
  root.innerHTML = `<section class="signin"><header class="signin-header">${brand()}</header>
    <div class="card language-welcome"><h1>${tr('Choose your language')}</h1>
    <div class="language-options">${buttons}</div><p role="alert" class="create-error"></p></div></section>`;
  const chooser = $('.language-options');
  chooser.querySelector(`[value="${i18n.language}"]`).focus();
  chooser.onclick = async (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    for (const choice of chooser.children) choice.disabled = true;
    try {
      applyLanguage(await call('setLanguage', button.value));
      await startSession();
    } catch (error) {
      if (!chooser.isConnected) return toast(error.message);
      $('.language-welcome [role=alert]').textContent = error.message;
      for (const choice of chooser.children) choice.disabled = false;
    }
  };
}
