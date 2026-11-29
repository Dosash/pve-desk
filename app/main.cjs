// @ts-check
const { app, BrowserWindow, clipboard, ipcMain, net, safeStorage, shell, dialog, Menu, Tray } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const { createDiagnostics, installFatalHandlers } = require('./diagnostics.cjs');
let portableProfile;
const diagnostics = createDiagnostics(() => portableProfile || app.getPath('userData'));
app.once('quit', installFatalHandlers(diagnostics, code => app.exit(code)));
const language = require('./language.cjs');
const { tr } = language;
const { pathToFileURL } = require('node:url');
const api = require('./proxmox.cjs');
const { Preferences, preparePortableProfile, closeActions, taskNotificationModes } = require('./preferences.cjs');
const { latestBackupAttempt, nodeBackupSummary } = require('./backup-attempt.cjs');
const { availableUpdate, repositoryURL, latestReleaseURL } = require('./releases.cjs');
const { createOptions, createParams, downloadTemplate } = require('./create-container.cjs');
const { createTaskMonitor, createTaskBalloons, taskNotification } = require('./task-notifications.cjs');
const { checkConsoleAccess, openConsole, closeConsoles, updateConsoleTicket } = require('./console.cjs');

app.setName('PVE Desk');
app.setAppUserModelId('local.pvedesk.windows');
const installerLanguages = { 1033: 'en', 1049: 'ru', 1031: 'de', 3082: 'es', 1034: 'es', 2052: 'zh-CN' };
let installedLanguage;
let portable = false;
if (app.isPackaged) {
  try {
    const id = readFileSync(path.join(process.resourcesPath, 'installer-language'), 'utf8').trim();
    installedLanguage = installerLanguages[id];
  } catch (error) {
    if (error.code !== 'ENOENT') {
      diagnostics.record('startup', error);
      throw error;
    }
    portable = true;
    portableProfile = path.join(path.dirname(process.execPath), 'data');
    try {
      preparePortableProfile(portableProfile);
      app.setPath('userData', portableProfile);
      app.setPath('sessionData', portableProfile);
    } catch (profileError) {
      diagnostics.record('portable-profile', profileError);
      language.activate(language.resolveLanguage(Intl.DateTimeFormat().resolvedOptions().locale));
      dialog.showErrorBox('PVE Desk', tr('PVE Desk cannot write its portable profile. Extract the ZIP to a writable folder, such as Documents, and run PVE Desk there.') + '\n\n' + profileError.message);
      process.exit(1);
    }
  }
}
const preferences = new Preferences(app.getPath('userData'));
let currentLanguage;
const appIcon = path.join(__dirname, 'assets', 'desk.ico');
const documentPath = path.join(__dirname, 'ui', 'index.html');
const localURL = pathToFileURL(documentPath).href;
const ticketFile = path.join(app.getPath('userData'), 'session.bin');
/** @type {BrowserWindow} */
let window;
/** @type {Tray} */
let tray;
let quitting = false;
let closePrompt = false;
let session = null;
let pendingTotp = null;
let epoch = 0;
let writes = Promise.resolve();
let renewing;
let renewalTimer;
let inventory = [];
let pageReads;
let dialogReads = new AbortController();
let visibleReads = new AbortController();
const inFlight = new Set();
const validAge = 2 * 60 * 60 * 1000;
const taskBalloons = createTaskBalloons(() => new Tray(appIcon), ({ node, upid, generation }) => {
  if (epoch !== generation || !session || quitting || !window || window.isDestroyed()) return;
  showWindow();
  window.webContents.send('open-task-log', node, upid);
}, error => diagnostics.record('task-notification', error));
const taskMonitor = createTaskMonitor(async ({ node, upid }) =>
  api.request(api.nodePath(node) + '/tasks/' + encodeURIComponent(upid) + '/status', await active()), (task, result) => {
  if (result === 'error' || result === 'unknown') diagnostics.record('task-result', result === 'error' ? 'failed' : 'unknown');
  if (quitting || !window || window.isDestroyed() || (window.isVisible() && !window.isMinimized())) return;
  const notification = taskNotification(result, preferences.current.taskNotifications);
  if (!notification) return;
  taskBalloons.show(task, {
    title: tr(notification.title),
    content: tr(task.operation) + ' · ' + task.target + '\n' + tr('Node') + ' ' + task.node,
    iconType: notification.iconType,
  });
}, error => diagnostics.record('task-poll', error));

function watchSubmittedTask(generation, result, operation, target) {
  if (generation !== epoch) throw new Error(tr('The session has changed.'));
  if (!quitting && preferences.current.taskNotifications !== 'off') {
    taskMonitor.track({ ...result, operation, target, generation });
  }
  return result;
}

function storeTicket(value, current) {
  const write = async () => {
    if (!value) return fs.rm(ticketFile, { force: true });
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(value));
    if (current && !current()) return;
    await fs.writeFile(ticketFile + '.tmp', encrypted);
    if (current && !current()) return fs.rm(ticketFile + '.tmp', { force: true });
    await fs.rename(ticketFile + '.tmp', ticketFile);
    // A canceled interactive login can finish writing after the next login has started.
    // Remove its ticket within this same queued write, before a later ticket can be saved.
    if (current && !current()) await fs.rm(ticketFile, { force: true });
  };
  writes = writes.catch(() => {}).then(write);
  return writes;
}

async function restore() {
  try {
    const raw = await safeStorage.decryptStringAsync(await fs.readFile(ticketFile));
    const saved = JSON.parse(typeof raw === 'string' ? raw : raw.result);
    const endpoint = saved.server;
    const server = preferences.server;
    if (server && endpoint && endpoint.origin === server.origin && endpoint.fingerprint === server.fingerprint &&
        typeof saved.username === 'string' && saved.username && saved.ticket && !api.isChallengeTicket(saved) &&
        saved.csrf && Date.now() - saved.issued < validAge) {
      session = { ...saved, server };
      scheduleRenewal();
    } else await storeTicket(null);
  } catch (error) {
    if (error.code !== 'ENOENT') diagnostics.record('restore-session', error);
  }
}

function resetLogin() {
  pendingTotp = null;
  return ++epoch;
}

async function clearSession() {
  resetLogin();
  pauseReads();
  cancelDialogReads();
  clearTimeout(renewalTimer);
  taskMonitor.clear();
  taskBalloons.clear();
  session = null;
  inventory = [];
  renewing = null;
  inFlight.clear();
  await Promise.all([storeTicket(null), closeConsoles()]);
}

// The renderer can be idle for hours. Keep the authenticated ticket alive in main.
function scheduleRenewal(retryDelay) {
  clearTimeout(renewalTimer);
  const initial = session;
  if (!initial || quitting) return;
  const due = initial.issued + validAge / 2 - Date.now();
  renewalTimer = setTimeout(async () => {
    if (session !== initial || quitting) return;
    try {
      await active();
      if (session === initial) scheduleRenewal(); // The system clock may have moved backwards.
    } catch (error) {
      if (session !== initial || quitting) return;
      diagnostics.record('renew-session', error);
      if (error.status !== 401 && Date.now() - initial.issued < validAge) {
        scheduleRenewal(60000);
        return;
      }
      const cleared = clearSession();
      if (window && !window.isDestroyed()) window.webContents.send('session-ended');
      await cleared.catch(error => diagnostics.record('clear-session', error));
    }
  }, retryDelay ?? Math.max(0, due));
}

async function active() {
  if (!session) throw Object.assign(new Error(tr('Sign in to Proxmox.')), { status: 401 });
  if (Date.now() - session.issued < validAge / 2) return session;
  if (!renewing) {
    const initial = session;
    renewing = (async () => {
      const next = await api.login(initial.server, initial.username, initial.ticket);
      if (session !== initial) throw new Error(tr('The session has changed.'));
      session = next;
      scheduleRenewal();
      await Promise.all([storeTicket(next), updateConsoleTicket(next)]);
      return next;
    })();
    const pending = renewing;
    try {
      return await pending;
    } finally {
      if (renewing === pending) renewing = null;
    }
  }
  return renewing;
}

function handle(name, action) {
  ipcMain.handle(name, async (event, ...args) => {
    if (
      event.sender !== window?.webContents ||
      event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame.url !== localURL
    ) {
      throw new Error(tr('Invalid request source.'));
    }
    const atStart = epoch;
    try {
      return { ok: true, value: await action(...args) };
    } catch (err) {
      const auth = err.status === 401 && name !== 'login' && name !== 'completeTotp' && epoch === atStart;
      if (auth && session) await clearSession();
      const networkErrors = ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN'];
      return {
        ok: false,
        auth,
        message: networkErrors.includes(err.code)
          ? tr('The server is unreachable. Check your local network.')
          : err.message,
      };
    }
  });
}

function findGuest(id) {
  const guest = inventory.find((r) => r.id === id && ['lxc', 'qemu'].includes(r.type));
  if (!guest) throw new Error(tr('Guest not found. Refresh the resource list.'));
  return guest;
}

function findContainer(id) {
  const guest = findGuest(id);
  if (guest.type !== 'lxc') throw new Error(tr('Select an LXC container.'));
  return guest;
}

function selectedNode(node) {
  if (!inventory.some((r) => r.type === 'node' && r.node === node && r.status === 'online'))
    throw new Error(tr('The selected node is unavailable. Refresh the resource list.'));
  return node;
}

function connection() {
  return {
    appVersion: app.getVersion(),
    origin: preferences.server?.origin,
    fingerprint: preferences.server?.fingerprint,
    servers: preferences.current.servers.map((s) => s.origin),
    closeAction: preferences.current.closeAction,
    taskNotifications: preferences.current.taskNotifications,
    username: session?.username,
  };
}
function requireSignedOut() {
  if (session) throw new Error(tr('Sign out of the current account first.'));
}
handle('connection', connection);
handle('copyDiagnostics', () => clipboard.writeText(diagnostics.report(app.getVersion())));
handle('checkForUpdate', () => availableUpdate(app.getVersion(), (url, options) => net.fetch(url, options)));
handle('openRepository', () => shell.openExternal(repositoryURL));
handle('openLatestRelease', () => shell.openExternal(latestReleaseURL));
handle('openCloudTips', () => shell.openExternal('https://pay.cloudtips.ru/p/894f4248'));
handle('getLanguage', () => ({ ...currentLanguage, choose: portable && !preferences.current.language }));
handle('setLanguage', (code) => {
  if (!language.supported(code)) throw new Error(tr('Choose a language.'));
  preferences.save({ language: code });
  currentLanguage = language.activate(code);
  updateTrayMenu();
  return currentLanguage;
});
handle('selectServer', async (origin) => {
  savedServer(origin);
  if (session?.server.origin === origin) throw new Error(tr('You are already connected to this server.'));
  preferences.save({ selected: origin });
  if (session) await clearSession();
  else resetLogin();
  return connection();
});
function serverChangeGuard() {
  const atStart = epoch;
  const servers = preferences.current.servers;
  return () => {
    if (atStart !== epoch || servers !== preferences.current.servers)
      throw new Error(tr('The session or server list has changed. Try again.'));
  };
}

async function verifyServer(origin, check, previous) {
  const known = preferences.current.servers.find((s) => s.origin === origin) ?? previous;
  const { fingerprint, authorized } = await api.inspectServer(origin);
  check();
  if (known ? known.fingerprint !== fingerprint : !authorized) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning', title: tr('Proxmox certificate'),
      message: known ? tr('The server certificate has changed') : tr('Trust the server certificate?'),
      detail: origin + '\n\nSHA-256\n' + fingerprint + '\n\n' + tr('Compare the fingerprint with the certificate on the Proxmox node.'),
      buttons: [tr('Trust'), tr('Cancel')], defaultId: 1, cancelId: 1, noLink: true,
    });
    if (response !== 0) throw new Error(tr('Connection canceled.'));
  }
  return { ...known, origin, fingerprint };
}

function savedServer(origin) {
  const server = preferences.current.servers.find((s) => s.origin === origin);
  if (!server) throw new Error(tr('The server has been removed or its address has changed.'));
  return server;
}

async function replaceSavedServer(previous, replacement) {
  const { servers, selected } = preferences.current;
  const updated = replacement ? servers.map((s) => s === previous ? replacement : s) : servers.filter((s) => s !== previous);
  preferences.save({
    servers: updated,
    selected: selected === previous.origin ? replacement?.origin ?? updated[0]?.origin ?? null : selected,
  });
  if (session?.server.origin === previous.origin) await clearSession();
  else if (!session) resetLogin();
  return connection();
}

function requireNewServerAddress(origin) {
  if (preferences.current.servers.some((s) => s.origin === origin))
    throw new Error(tr('A server with this address is already in the list.'));
}

handle('addServer', async (address, { selectForLogin = true } = {}) => {
  const origin = api.normalizeOrigin(address);
  if (selectForLogin) {
    requireSignedOut();
    resetLogin();
  } else {
    requireNewServerAddress(origin);
  }
  const check = serverChangeGuard();
  const server = await verifyServer(origin, check);
  check();
  const servers = preferences.current.servers.filter((s) => s.origin !== origin);
  const selected = selectForLogin ? origin : preferences.current.selected ?? origin;
  preferences.save({ servers: [...servers, server], selected });
  return connection();
});
handle('editServer', async (oldOrigin, address) => {
  const previous = savedServer(oldOrigin);
  const origin = api.normalizeOrigin(address);
  if (origin === oldOrigin) return connection();
  requireNewServerAddress(origin);
  const check = serverChangeGuard();
  const server = await verifyServer(origin, check, previous);
  check();
  return replaceSavedServer(previous, server);
});
handle('removeServer', async (origin) => {
  const previous = savedServer(origin);
  const check = serverChangeGuard();
  const { response } = await dialog.showMessageBox(window, {
    type: 'question', title: tr('Settings'), message: tr('Remove this server from the list?'),
    detail: origin + (session?.server.origin === origin ? '\n\n' + tr('Your current session will end.') : ''),
    buttons: [tr('Remove'), tr('Cancel')], defaultId: 1, cancelId: 1, noLink: true,
  });
  if (response !== 0) return connection();
  check();
  return replaceSavedServer(previous, null);
});
handle('setCloseAction', (closeAction) => {
  if (!closeActions.includes(closeAction)) throw new Error(tr('Choose what happens when closing the window.'));
  preferences.save({ closeAction });
  return closeAction;
});
handle('setTaskNotifications', (mode) => {
  if (!taskNotificationModes.includes(mode)) throw new Error(tr('Invalid notification setting.'));
  preferences.save({ taskNotifications: mode });
  if (mode === 'off') {
    taskMonitor.clear();
    taskBalloons.clear();
  }
  return mode;
});
async function finishLogin(next, atStart) {
  if (atStart !== epoch) throw new Error(tr('The session has changed.'));
  pendingTotp = null;
  await storeTicket(next, () => atStart === epoch);
  if (atStart !== epoch) throw new Error(tr('The session has changed.'));
  session = next;
  scheduleRenewal();
  return next.username;
}

handle('login', async (origin, name, password) => {
  requireSignedOut();
  const atStart = resetLogin();
  const server = preferences.server;
  if (!server || server.origin !== origin) throw new Error(tr('Select a server to sign in to.'));
  if (typeof password !== 'string' || !password || typeof name !== 'string' || !name.trim())
    throw new Error(tr('Enter your username and password.'));
  const user = name.trim();
  const expires = Date.now() + validAge;
  const next = await api.beginLogin(server, user.includes('@') ? user : user + '@pam', password);
  if (atStart !== epoch) throw new Error(tr('The selected server has changed.'));
  if (next.challenge) {
    pendingTotp = { ...next, server, expires };
    return { needsTotp: true };
  }
  return finishLogin(next, atStart);
});

async function verifyTotp(attempt, code, atStart) {
  let next;
  try {
    next = await api.completeTotp(attempt.server, attempt.username, attempt.challenge, code);
  } catch (error) {
    if (atStart !== epoch) return { expired: true };
    if (Date.now() >= attempt.expires) {
      pendingTotp = null;
      return { expired: true };
    }
    if (error.status === 401) throw new Error(tr('The one-time code was rejected. Try a new code.'));
    throw error;
  }
  return finishLogin(next, atStart);
}

handle('completeTotp', async (code) => {
  requireSignedOut();
  const attempt = pendingTotp;
  if (!attempt || Date.now() >= attempt.expires) {
    pendingTotp = null;
    return { expired: true };
  }
  if (typeof code !== 'string' || !/^[0-9]{2,16}$/.test(code))
    throw new Error(tr('The one-time code was rejected. Try a new code.'));
  if (!attempt.verification) {
    attempt.verification = verifyTotp(attempt, code, epoch).finally(() => { delete attempt.verification; });
  }
  return attempt.verification;
});
handle('cancelLogin', () => {
  if (!session) resetLogin();
});
handle('logout', clearSession);
function cancelDialogReads() {
  dialogReads.abort();
  dialogReads = new AbortController();
}
function pauseReads() {
  pageReads?.abort();
  visibleReads.abort();
  visibleReads = new AbortController();
}
handle('cancelDialogReads', cancelDialogReads);
handle('snapshot', async (selected, page) => {
  pageReads?.abort();
  pageReads = new AbortController();
  const { signal } = pageReads;
  const auth = await active();
  const result = await api.snapshot(auth, selected, page, signal);
  if (page === 'backups') {
    result.backups = await nodeBackupSummary(auth, result.node.node, result.resources, signal);
    result.updated = Date.now();
  }
  signal.throwIfAborted();
  inventory = result.resources;
  return { ...result, favorites: preferences.favoriteGuests(session.username) };
});
handle('setGuestFavorite', (id, pinned) => {
  if (!session || typeof pinned !== 'boolean') throw new Error(tr('This action is unavailable.'));
  return preferences.setGuestFavorite(session.username, findGuest(id).id, pinned);
});
// A live dialog pauses in the tray. A one-shot form load may finish while hidden.
async function readDialog(read, live = true) {
  const signal = live ? AbortSignal.any([dialogReads.signal, visibleReads.signal]) : dialogReads.signal;
  if (live && (!window.isVisible() || window.isMinimized())) return;
  try {
    const auth = await active();
    if (signal.aborted) return;
    const result = await read(auth, signal);
    if (!signal.aborted) return result;
  } catch (error) {
    if (!signal.aborted) throw error;
  }
}
handle('guestStatus', id => readDialog((auth, signal) =>
  api.read(api.guestPath(findGuest(id)) + '/status/current', auth, signal)));
handle('latestVmBackup', id => readDialog((auth, signal) => api.latestVmBackup(auth, findGuest(id), signal)));
handle('vmBackupAttempt', id => readDialog((auth, signal) => latestBackupAttempt(auth, findGuest(id), signal)));
handle('containerConfig', id => readDialog((auth, signal) =>
  api.read(api.guestPath(findContainer(id)) + '/config', auth, signal)));
handle('containerInterfaces', id => readDialog((auth, signal) =>
  api.read(api.guestPath(findContainer(id)) + '/interfaces', auth, signal)));
handle('containerCreateOptions', node => readDialog((auth, signal) => createOptions(auth, selectedNode(node), signal), false));
handle('containerTemplateCatalog', node => readDialog(async (auth, signal) => {
  const rows = await api.read(api.nodePath(selectedNode(node)) + '/aplinfo', auth, signal);
  return rows.map((r) => r.template).filter(Boolean).sort();
}, false));
handle('downloadContainerTemplate', async (node, storage, template) => {
  const generation = epoch;
  const task = await downloadTemplate(await active(), selectedNode(node), storage, template);
  return watchSubmittedTask(generation, task, /* i18n-keys */ 'Download template', template);
});
handle('createContainer', async (node, input) => {
  const generation = epoch;
  const base = api.nodePath(selectedNode(node));
  const params = createParams(input);
  if (inventory.some((r) => ['qemu', 'lxc'].includes(r.type) && Number(r.vmid) === params.vmid))
    throw new Error(tr('This ID is already in use. Enter another container ID.'));
  const key = 'create/' + params.vmid;
  if (inFlight.has(key)) throw new Error(tr('A request for this ID has already been sent.'));
  inFlight.add(key);
  try {
    const auth = await active();
    let upid;
    try {
      upid = await api.request(base + '/lxc', auth, params);
    } catch (error) {
      if (!error.status) throw new Error(error.message + ' ' + tr('Check the container list and task log before submitting again.'));
      throw error;
    }
    return watchSubmittedTask(generation, { node, upid }, /* i18n-keys */ 'Create LXC container', params.vmid);
  } finally {
    if (generation === epoch) inFlight.delete(key);
  }
});
handle('saveContainerNote', async (id, description, digest) => {
  const base = api.guestPath(findContainer(id));
  if (typeof description !== 'string' || typeof digest !== 'string' || !/^[a-f0-9]{40}$/i.test(digest))
    throw new Error(tr('Refresh the container configuration before saving.'));
  const form = description === '' ? { delete: 'description', digest } : { description, digest };
  return api.request(base + '/config', await active(), form, 'PUT');
});
async function openGuestConsole(id, type) {
  const atStart = epoch;
  const guest = findGuest(id);
  if (guest.type !== type) throw new Error(tr('This action is unavailable.'));
  const auth = await active();
  await checkConsoleAccess(guest, auth);
  if (atStart !== epoch) throw new Error(tr('The session has changed.'));
  await openConsole(window, guest, auth);
}
handle('containerConsole', (id) => openGuestConsole(id, 'lxc'));
handle('vmConsole', (id) => openGuestConsole(id, 'qemu'));
handle('power', async (id, action) => {
  const generation = epoch;
  const guest = findGuest(id);
  const actions = { start: 'stopped', shutdown: 'running', reboot: 'running' };
  if (!Object.hasOwn(actions, action) || guest.template) throw new Error(tr('This action is unavailable.'));
  if (inFlight.has(id)) throw new Error(tr('The command is already being sent.'));
  inFlight.add(id);
  try {
    const auth = await active();
    const base = api.guestPath(guest);
    const current = await api.request(base + '/status/current', auth);
    if (current.status !== actions[action]) throw new Error(tr('The guest status has changed. Refresh the data.'));
    const upid = await api.request(base + '/status/' + action, auth, {});
    const label = /* i18n-keys */ { start: 'Start', shutdown: 'Shut down', reboot: 'Reboot' }[action];
    return watchSubmittedTask(generation, { upid, node: guest.node }, label, (guest.type === 'lxc' ? 'LXC ' : 'VM ') + guest.vmid);
  } finally {
    if (generation === epoch) inFlight.delete(id);
  }
});
handle('task', async (node, upid, start = 0) => {
  if (
    typeof upid !== 'string' ||
    typeof node !== 'string' ||
    !/^[\w.-]+$/.test(node) ||
    !upid.startsWith('UPID:' + node + ':') ||
    !Number.isSafeInteger(start) ||
    start < 0
  )
    throw new Error(tr('Invalid task.'));
  const base = api.nodePath(node) + '/tasks/' + encodeURIComponent(upid);
  return readDialog(async (auth, signal) => {
    const status = await api.read(base + '/status', auth, signal);
    const log = await api.read(base + '/log?start=' + start + '&limit=1000', auth, signal);
    return { status, log, more: log.length === 1000 };
  });
});
handle('web', async (id) => {
  const hash = id ? '#v1:0:=' + encodeURIComponent(findGuest(id).id) + ':4:::::::' : '';
  if (!preferences.server) throw new Error(tr('Select a server first.'));
  await shell.openExternal(preferences.server.origin + '/' + hash);
});

function showWindow() {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function updateTrayMenu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr('Open PVE Desk'), click: showWindow },
    { type: 'separator' },
    { label: tr('Quit'), click: () => app.quit() },
  ]));
}

function hideToTray() {
  for (const child of window.getChildWindows()) {
    if (child.isVisible()) {
      child.hide();
      window.once('show', () => { if (!child.isDestroyed()) child.show(); });
    }
  }
  window.hide();
}

async function onWindowClose(event) {
  if (quitting) return;
  event.preventDefault();
  if (closePrompt) return;
  let action = preferences.current.closeAction;
  if (action === 'ask') {
    closePrompt = true;
    try {
      const { response } = await dialog.showMessageBox(window, {
        type: 'question', title: 'PVE Desk', message: tr('Quit the application or minimize it to the system tray?'),
        buttons: [tr('Minimize to tray'), tr('Quit'), tr('Cancel')], defaultId: 0, cancelId: 2, noLink: true,
      });
      action = ['tray', 'quit'][response];
    } finally {
      closePrompt = false;
    }
  }
  if (quitting || !window || window.isDestroyed()) return;
  if (action === 'tray') hideToTray();
  if (action === 'quit') app.quit();
}

async function openWindow() {
  window = new BrowserWindow({
    width: 1400,
    height: 930,
    minWidth: 400,
    minHeight: 540,
    show: false,
    title: 'PVE Desk',
    backgroundColor: '#f5f6f4',
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason !== 'clean-exit') diagnostics.record('renderer-gone', details.reason);
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== localURL) event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  window.once('ready-to-show', () => window.show());
  window.on('hide', pauseReads);
  window.on('minimize', pauseReads);
  window.on('close', event => onWindowClose(event).catch(error => diagnostics.record('window-close', error)));
  window.on('session-end', () => { quitting = true; });
  window.once('closed', async () => {
    try {
      await closeConsoles();
    } catch (error) {
      diagnostics.record('close-consoles', error);
    }
  });
  // Load the exact file URL trusted by the IPC and navigation checks (including 8.3 paths).
  await window.loadURL(localURL);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => {
    quitting = true;
    clearTimeout(renewalTimer);
    taskMonitor.clear();
    taskBalloons.clear();
  });
  app.on('will-quit', () => tray?.destroy());
  app
    .whenReady()
    .then(async () => {
      Menu.setApplicationMenu(null);
      currentLanguage = language.activate(installedLanguage || language.resolveLanguage(app.getLocale()));
      const loaded = preferences.load((backup) => dialog.showMessageBoxSync({
        type: 'warning', title: 'PVE Desk', message: tr('The saved server list is damaged. Open PVE Desk with an empty list?'),
        detail: tr('The original settings will be kept at {backup}. Add each server again and verify its certificate.', { backup }),
        buttons: [tr('Open with an empty list'), tr('Quit')], defaultId: 1, cancelId: 1, noLink: true,
      }) === 0);
      if (!loaded) return app.quit();
      if (preferences.current.language) currentLanguage = language.activate(preferences.current.language);
      if (preferences.server) await restore();
      else await storeTicket(null);
      tray = new Tray(appIcon);
      tray.setToolTip('PVE Desk');
      updateTrayMenu();
      tray.on('click', showWindow);
      await openWindow();
    })
    .catch((err) => {
      diagnostics.record('startup', err);
      dialog.showErrorBox('PVE Desk', err.message);
      app.exit(1);
    });
  app.on('window-all-closed', () => app.quit());
}
