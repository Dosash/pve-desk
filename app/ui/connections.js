'use strict';

function savedServersCard() {
  const { origin, servers } = state.connection;
  const rows = servers.map((url) => {
    const address = esc(url);
    const current = url === origin
      ? `<span class="pill">${state.username ? tr('Current session') : tr('Selected for sign-in')}</span>` : '';
    return `<li><div class="saved-address"><span class="mono">${address}</span>${current}</div>
      <div class="server-actions">
        ${url !== origin ? btn('connect-server', tr('Connect'), 'plug', '', `data-origin="${address}" aria-label="${esc(tr('Connect to {address}', { address: url }))}"`) : ''}
        ${btn('edit-server', tr('Edit address'), '', '', `data-origin="${address}" aria-label="${esc(tr('Edit address {address}', { address: url }))}"`)}
        ${btn('remove-server', tr('Remove'), '', 'plain remove-server', `data-origin="${address}" aria-label="${esc(tr('Remove {address} from the list', { address: url }))}"`)}
      </div></li>`;
  }).join('');
  return `<section class="card settings-card"><div class="card-head saved-servers-head">
    <h2>${tr('Saved Proxmox servers')}</h2>${btn('add-server', tr('Add server'), '', 'primary')}</div>
    <ul class="saved-servers">${rows}</ul>
    <div class="card-foot">${btn('copy-diagnostics', tr('Copy diagnostics'), 'copy')}</div></section>`;
}

function signedOutConnections() {
  root.innerHTML = `<section class="signin" id="signed-out-connections">
    <header class="signin-header">${brand()}${btn('back-to-login', tr('Back to sign-in'), '')}</header>
    <div class="connection-manager"><h1 tabindex="-1">${tr('Settings')}</h1>${languageSettings()}${savedServersCard()}</div></section>`;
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
  modal(`<form id="saved-server-form" aria-labelledby="dialog-title">
    <h2 id="dialog-title">${adding ? tr('Add server') : tr('Edit server address')}</h2>
    <div class="create-fields"><label class="wide">${tr('Proxmox address')}
      <input name="address" value="${esc(origin)}" placeholder="pve.example.org:8006" autocomplete="off" autocapitalize="none" spellcheck="false" required>
    </label></div>
    ${active ? `<p class="muted">${tr('After changing the address, sign in to the server again.')}</p>` : ''}
    <p class="create-error" role="alert"></p>
    <div class="modal-actions">${btn('close', tr('Cancel'), '')}<button type="submit" class="btn primary">${tr('Save')}</button></div></form>`);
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
    submit.textContent = tr('Saving…');
    errorBox.textContent = '';
    try {
      const next = adding
        ? await call('addServer', field.value, { selectForLogin: false })
        : await changeSavedServer('editServer', origin, field.value);
      const editedOrigin = next.servers.find(url => !state.connection.servers.includes(url)) || origin;
      closeDialog();
      updateSavedServers(next);
      const opener = adding ? '[data-act=add-server]' : `[data-act=edit-server][data-origin="${CSS.escape(editedOrigin)}"]`;
      $(opener)?.focus();
      if (adding) toast(tr('Server added.'));
      else if (!next.servers.includes(origin)) toast(tr('Server address changed.'));
    } catch (error) {
      if (!form.isConnected) return toast(error.message);
      errorBox.textContent = error.message;
      submit.disabled = cancel.disabled = field.readOnly = false;
      form.removeAttribute('aria-busy');
      submit.textContent = tr('Save');
      field.focus();
    }
  };
}

async function removeSavedServer(origin) {
  const next = await changeSavedServer('removeServer', origin);
  if (next.servers.includes(origin)) return;
  updateSavedServers(next);
  toast(tr('Server removed from the list.'));
}
