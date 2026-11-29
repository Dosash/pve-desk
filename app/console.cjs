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

async function checkConsoleAccess(guest, auth) {
  if (guest.template) throw new Error(tr('This action is unavailable.'));
  const current = await api.request(api.guestPath(guest) + '/status/current', auth);
  if (current.status !== 'running') throw new Error(tr(guest.type === 'lxc'
    ? 'The console is available only for a running container.' : 'The console is available only for a running VM.'));
  const path = '/vms/' + guest.vmid;
  const permissions = await api.request('/access/permissions?path=' + encodeURIComponent(path), auth);
  // The value describes inheritance. A direct grant may have value 0.
  if (!Object.hasOwn(permissions?.[path] || {}, 'VM.Console'))
    throw new Error(tr(guest.type === 'lxc' ? 'Your account needs VM.Console permission for this container.'
      : 'Your account needs VM.Console permission for this VM.'));
}

function consoleURL(origin, guest) {
  const url = new URL(origin);
  const viewer = guest.type === 'qemu' ? { console: 'kvm', novnc: '1', resize: 'scale' }
    : { console: 'lxc', xtermjs: '1' };
  url.search = new URLSearchParams({ ...viewer, node: guest.node, vmid: guest.vmid, vmname: guest.name || '' }).toString();
  return url;
}

function allowsConsolePage(target, url) {
  if (!URL.canParse(target)) return false;
  const next = new URL(target);
  const viewer = url.searchParams.has('novnc') ? 'novnc' : 'xtermjs';
  for (const key of next.searchParams.keys()) {
    if (!url.searchParams.has(key) || next.searchParams.getAll(key).length !== 1) return false;
  }
  // Proxmox can reconnect this console on a different node after migration.
  return next.origin === url.origin && next.pathname === '/' && !next.username && !next.password
    && next.searchParams.get('console') === url.searchParams.get('console')
    && next.searchParams.get('vmid') === url.searchParams.get('vmid') && next.searchParams.get(viewer) === '1';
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
  const url = consoleURL(auth.server.origin, guest);
  const terminal = new BrowserWindow({
    parent, title: tr(guest.type === 'qemu' ? 'VM console' : 'LXC console ·') + ' ' + guest.vmid, width: 960, height: 620, show: false,
    backgroundColor: '#141414',
    webPreferences: { session: isolated, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  consoles.set(guest.id, terminal);
  terminal.once('closed', () => consoles.delete(guest.id));
  terminal.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const guard = (event) => { if (!allowsConsolePage(event.url, url)) event.preventDefault(); };
  terminal.webContents.on('will-navigate', guard);
  terminal.webContents.on('will-redirect', (event) => { if (event.isMainFrame) guard(event); });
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

module.exports = { checkConsoleAccess, openConsole, closeConsoles, updateConsoleTicket, consoleURL, allowsConsolePage };
