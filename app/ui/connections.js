'use strict';

function savedServersCard() {
  const { origin, servers } = state.connection;
  const rows = servers.map((url) => {
    const address = esc(url);
    const current = url === origin
      ? `<span class="pill">${state.username ? 'Текущий сеанс' : 'Выбран для входа'}</span>` : '';
    return `<li><div class="saved-address"><span class="mono">${address}</span>${current}</div>
      <div class="server-actions">
        ${url !== origin ? btn('connect-server', 'Подключиться', 'plug', '', `data-origin="${address}" aria-label="Подключиться к ${address}"`) : ''}
        ${btn('edit-server', 'Изменить адрес', '', '', `data-origin="${address}" aria-label="Изменить адрес ${address}"`)}
        ${btn('remove-server', 'Удалить', '', 'plain remove-server', `data-origin="${address}" aria-label="Удалить ${address} из списка"`)}
      </div></li>`;
  }).join('');
  return `<section class="card settings-card"><div class="card-head saved-servers-head">
    <h2>Сохранённые серверы Proxmox</h2>${btn('add-server', 'Добавить сервер', '', 'primary')}</div>
    <ul class="saved-servers">${rows}</ul></section>`;
}

function signedOutConnections() {
  root.innerHTML = `<section class="signin" id="signed-out-connections">
    <header class="signin-header">${brand()}${btn('back-to-login', 'Ко входу', '')}</header>
    <div class="connection-manager"><h1 tabindex="-1">Подключения</h1>${savedServersCard()}</div></section>`;
  $('.connection-manager h1').focus();
}

function updateSavedServers(next) {
  state.connection = next;
  if (next.username) paint();
  else if ($('#signed-out-connections') && next.servers.length) signedOutConnections();
  else signedOut();
}

async function changeSavedServer(method, origin, ...args) {
  try {
    return await call(method, origin, ...args);
  } catch (error) {
    // A local file change can succeed before cleanup of the old session finishes.
    const latest = await call('connection');
    if (!latest.servers.includes(origin) || (state.username && !latest.username)) {
      closeDialog();
      updateSavedServers(latest);
    }
    throw error;
  }
}

async function connectToSavedServer(origin) {
  root.inert = true;
  try {
    state.connection = await changeSavedServer('selectServer', origin);
  } finally {
    root.inert = false;
  }
  signedOut();
}

function showSavedServerForm(origin = '') {
  const adding = !origin;
  const active = state.username && origin === state.connection.origin;
  modal(`<form id="saved-server-form" aria-labelledby="saved-server-title">
    <h2 id="saved-server-title">${adding ? 'Добавить сервер' : 'Изменить адрес сервера'}</h2>
    <div class="create-fields"><label class="wide">Адрес Proxmox
      <input name="address" value="${esc(origin)}" placeholder="pve.example.org:8006" autocomplete="off" autocapitalize="none" spellcheck="false" required>
    </label></div>
    ${active ? '<p class="muted">После смены адреса потребуется войти на сервер снова.</p>' : ''}
    <p class="create-error" role="alert"></p>
    <div class="modal-actions">${btn('close', 'Отмена', '')}<button type="submit" class="btn primary">Сохранить</button></div></form>`);
  const form = $('#saved-server-form');
  const field = form.elements.address;
  field.focus();
  field.select();
  form.onsubmit = async (event) => {
    event.preventDefault();
    const submit = $('[type=submit]', form);
    if (submit.disabled) return;
    const cancel = $('[data-act=close]', form);
    const errorBox = $('[role=alert]', form);
    submit.disabled = cancel.disabled = field.readOnly = true;
    form.setAttribute('aria-busy', 'true');
    submit.textContent = 'Сохраняем…';
    errorBox.textContent = '';
    try {
      const next = adding
        ? await call('addServer', field.value, { selectForLogin: false })
        : await changeSavedServer('editServer', origin, field.value);
      closeDialog();
      updateSavedServers(next);
      if (adding) toast('Сервер добавлен.');
      else if (!next.servers.includes(origin)) toast('Адрес сервера изменён.');
    } catch (error) {
      if (!form.isConnected) return toast(error.message);
      errorBox.textContent = error.message;
      submit.disabled = cancel.disabled = field.readOnly = false;
      form.removeAttribute('aria-busy');
      submit.textContent = 'Сохранить';
      field.focus();
    }
  };
}

async function removeSavedServer(origin) {
  const next = await changeSavedServer('removeServer', origin);
  if (next.servers.includes(origin)) return;
  updateSavedServers(next);
  toast('Сервер удалён из списка.');
}
