const { tr } = require('./language.cjs');
const { BrowserWindow, session } = require('electron');
const api = require('./proxmox.cjs');

const consoles = new Map();
let consoleSession;
let partition = 0;

function newConsoleSession(endpoint) {
  const isolated = session.fromPartition('pve-console-' + ++partition, { cache: false });
  const server = new URL(endpoint.origin);
  const websocketOrigin = 'wss://' + server.host;
  isolated.setCertificateVerifyProc(({ hostname, certificate }, done) => {
    done(hostname.replace(/^\[|\]$/g, '') === server.hostname.replace(/^\[|\]$/g, '') &&
      api.trustedCertificate(certificate.data, endpoint.fingerprint) ? 0 : -2);
  });
  isolated.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (request, done) => {
    const origin = new URL(request.url).origin;
    done({ cancel: origin !== server.origin && origin !== websocketOrigin });
  });
  isolated.setPermissionRequestHandler((_web, _permission, done) => done(false));
  isolated.setPermissionCheckHandler(() => false);
  return isolated;
}

function updateConsoleTicket(auth) {
  return consoleSession?.cookies.set({
    url: auth.server.origin, name: 'PVEAuthCookie', value: auth.ticket, path: '/', secure: true, httpOnly: true,
  });
}

async function openConsole(parent, guest, auth) {
  const isolated = consoleSession ??= newConsoleSession(auth.server);
  await updateConsoleTicket(auth);
  if (consoleSession !== isolated || parent.isDestroyed()) throw new Error(tr('The session has changed.'));
  const existing = consoles.get(guest.id);
  if (existing) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }
  const url = new URL(auth.server.origin);
  url.search = new URLSearchParams({
    console: 'lxc', xtermjs: '1', node: guest.node, vmid: guest.vmid, vmname: guest.name || '',
  }).toString();
  const terminal = new BrowserWindow({
    parent, title: tr('LXC console ·') + ' ' + guest.vmid, width: 960, height: 620, show: false,
    backgroundColor: '#141414',
    webPreferences: { session: isolated, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  consoles.set(guest.id, terminal);
  terminal.once('closed', () => consoles.delete(guest.id));
  terminal.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  terminal.webContents.on('will-navigate', (event) => {
    const next = new URL(event.url);
    // Proxmox can reconnect this console on a different node after migration.
    if (next.origin !== url.origin || next.pathname !== '/' || next.searchParams.get('console') !== 'lxc'
      || next.searchParams.get('vmid') !== String(guest.vmid) || next.searchParams.get('xtermjs') !== '1') event.preventDefault();
  });
  // The web terminal registers beforeunload while connected. Honor the native close button.
  terminal.webContents.on('will-prevent-unload', (event) => event.preventDefault());
  try {
    await terminal.loadURL(url.href);
    const show = () => { if (!terminal.isDestroyed()) terminal.show(); };
    if (parent.isVisible()) show();
    else parent.once('show', show);
  } catch (error) {
    if (!terminal.isDestroyed()) terminal.destroy();
    throw new Error(tr('Could not open the Proxmox console.') + ' ' + error.message);
  }
}

function closeConsoles() {
  for (const terminal of consoles.values()) terminal.destroy();
  const isolated = consoleSession;
  consoleSession = undefined;
  return isolated?.clearStorageData();
}

module.exports = { openConsole, closeConsoles, updateConsoleTicket };
