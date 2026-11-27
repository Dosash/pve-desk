const { app, BrowserWindow, ipcMain, safeStorage, shell, dialog, Menu, Tray } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const api = require('./proxmox.cjs');
const { createOptions, createParams, downloadTemplate } = require('./create-container.cjs');
const { openConsole, closeConsoles, updateConsoleTicket } = require('./console.cjs');

app.setName('PVE Desk');
app.setAppUserModelId('local.pvedesk.windows');
const preferences = require('./preferences.cjs');
const appIcon = path.join(__dirname, 'assets', 'desk.ico');
const documentPath = path.join(__dirname, 'ui', 'index.html');
const localURL = pathToFileURL(documentPath).href;
const ticketFile = path.join(app.getPath('userData'), 'session.bin');
let window;
let tray;
let quitting = false;
let closePrompt = false;
let session = null;
let epoch = 0;
let writes = Promise.resolve();
let renewing;
let inventory = [];
const inFlight = new Set();
const validAge = 2 * 60 * 60 * 1000;

function storeTicket(value) {
  const write = async () => {
    if (!value) return fs.rm(ticketFile, { force: true });
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(value));
    await fs.writeFile(ticketFile + '.tmp', encrypted);
    await fs.rename(ticketFile + '.tmp', ticketFile);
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
        saved.username && saved.ticket && saved.csrf && Date.now() - saved.issued < validAge) {
      session = { ...saved, server };
    } else await storeTicket(null);
  } catch {
    /* First launch and expired local credentials lead to sign-in. */
  }
}

async function clearSession() {
  epoch++;
  session = null;
  inventory = [];
  renewing = null;
  inFlight.clear();
  await Promise.all([storeTicket(null), closeConsoles()]);
}

async function active() {
  if (!session) throw Object.assign(new Error('Войдите в Proxmox.'), { status: 401 });
  if (Date.now() - session.issued < validAge / 2) return session;
  if (!renewing) {
    const initial = session;
    renewing = (async () => {
      const next = await api.login(initial.server, initial.username, initial.ticket);
      if (session !== initial) throw new Error('Сеанс изменился.');
      session = next;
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
      throw new Error('Недопустимый источник запроса.');
    }
    const atStart = epoch;
    try {
      return { ok: true, value: await action(...args) };
    } catch (err) {
      const auth = err.status === 401 && name !== 'login' && epoch === atStart;
      if (auth) await clearSession();
      const networkErrors = ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN'];
      return {
        ok: false,
        auth,
        message: networkErrors.includes(err.code)
          ? 'Сервер недоступен. Проверьте локальную сеть.'
          : err.message,
      };
    }
  });
}

function findGuest(id) {
  const guest = inventory.find((r) => r.id === id && ['lxc', 'qemu'].includes(r.type));
  if (!guest) throw new Error('Гость не найден. Обновите список ресурсов.');
  return guest;
}

function findContainer(id) {
  const guest = findGuest(id);
  if (guest.type !== 'lxc') throw new Error('Выберите контейнер LXC.');
  return guest;
}

function selectedNode(node) {
  if (!inventory.some((r) => r.type === 'node' && r.node === node && r.status === 'online'))
    throw new Error('Выбранный узел недоступен. Обновите список ресурсов.');
  return node;
}

function connection() {
  return {
    origin: preferences.server?.origin,
    fingerprint: preferences.server?.fingerprint,
    servers: preferences.current.servers.map((s) => s.origin),
    closeAction: preferences.current.closeAction,
    username: session?.username,
  };
}
function requireSignedOut() {
  if (session) throw new Error('Сначала выйдите из текущей учётной записи.');
}
handle('connection', connection);
handle('selectServer', async (origin) => {
  savedServer(origin);
  if (session?.server.origin === origin) throw new Error('Этот сервер уже подключён.');
  preferences.save({ selected: origin });
  if (session) await clearSession();
  else epoch++;
  return connection();
});
function serverChangeGuard() {
  const atStart = epoch;
  const servers = preferences.current.servers;
  return () => {
    if (atStart !== epoch || servers !== preferences.current.servers)
      throw new Error('Сеанс или список серверов изменился. Повторите действие.');
  };
}

async function verifyServer(origin, check, previous) {
  const known = preferences.current.servers.find((s) => s.origin === origin) ?? previous;
  const { fingerprint, authorized } = await api.inspectServer(origin);
  check();
  if (known ? known.fingerprint !== fingerprint : !authorized) {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning', title: 'Сертификат Proxmox',
      message: known ? 'Сертификат сервера изменился' : 'Доверять сертификату сервера?',
      detail: origin + '\n\nSHA-256\n' + fingerprint + '\n\nСверьте отпечаток с сертификатом узла Proxmox.',
      buttons: ['Доверять', 'Отмена'], defaultId: 1, cancelId: 1, noLink: true,
    });
    if (response !== 0) throw new Error('Подключение отменено.');
  }
  return { origin, fingerprint };
}

function savedServer(origin) {
  const server = preferences.current.servers.find((s) => s.origin === origin);
  if (!server) throw new Error('Сервер уже удалён или его адрес изменился.');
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
  else if (!session) epoch++;
  return connection();
}

function requireNewServerAddress(origin) {
  if (preferences.current.servers.some((s) => s.origin === origin))
    throw new Error('Сервер с таким адресом уже есть в списке.');
}

handle('addServer', async (address, { selectForLogin = true } = {}) => {
  const origin = api.normalizeOrigin(address);
  if (selectForLogin) {
    requireSignedOut();
    epoch++;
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
    type: 'question', title: 'Подключения', message: 'Удалить сервер из списка?',
    detail: origin + (session?.server.origin === origin ? '\n\nТекущий сеанс будет завершён.' : ''),
    buttons: ['Удалить', 'Отмена'], defaultId: 1, cancelId: 1, noLink: true,
  });
  if (response !== 0) return connection();
  check();
  return replaceSavedServer(previous, null);
});
handle('setCloseAction', (closeAction) => {
  if (!preferences.closeActions.includes(closeAction)) throw new Error('Выберите действие при закрытии.');
  preferences.save({ closeAction });
  return closeAction;
});
handle('login', async (origin, name, password) => {
  requireSignedOut();
  const server = preferences.server;
  if (!server || server.origin !== origin) throw new Error('Выберите сервер для входа.');
  if (typeof password !== 'string' || !password || typeof name !== 'string' || !name.trim())
    throw new Error('Введите имя и пароль.');
  const user = name.trim();
  const atStart = ++epoch;
  const next = await api.login(server, user.includes('@') ? user : user + '@pam', password);
  if (atStart !== epoch) throw new Error('Выбор сервера изменился.');
  session = next;
  try {
    await storeTicket(next);
  } catch (error) {
    if (session === next) await clearSession();
    throw error;
  }
  if (atStart !== epoch) throw new Error('Сеанс изменился.');
  return next.username;
});
handle('logout', clearSession);
handle('snapshot', async (selected, page) => {
  const atStart = epoch;
  const result = await api.snapshot(await active(), selected, page);
  if (atStart !== epoch) throw new Error('Сеанс изменился.');
  inventory = result.resources;
  return result;
});
handle('guestStatus', async (id) =>
  api.request(api.guestPath(findGuest(id)) + '/status/current', await active()),
);
handle('containerConfig', async (id) =>
  api.request(api.guestPath(findContainer(id)) + '/config', await active()),
);
handle('containerInterfaces', async (id) =>
  api.request(api.guestPath(findContainer(id)) + '/interfaces', await active()),
);
handle('containerCreateOptions', async (node) => createOptions(await active(), selectedNode(node)));
handle('containerTemplateCatalog', async (node) => {
  const rows = await api.request(api.nodePath(selectedNode(node)) + '/aplinfo', await active());
  return rows.map((r) => r.template).filter(Boolean).sort();
});
handle('downloadContainerTemplate', async (node, storage, template) =>
  downloadTemplate(await active(), selectedNode(node), storage, template),
);
handle('createContainer', async (node, input) => {
  const base = api.nodePath(selectedNode(node));
  const params = createParams(input);
  if (inventory.some((r) => ['qemu', 'lxc'].includes(r.type) && Number(r.vmid) === params.vmid))
    throw new Error('Этот ID уже занят. Укажите другой ID контейнера.');
  const key = 'create/' + params.vmid;
  if (inFlight.has(key)) throw new Error('Запрос для этого ID уже отправлен.');
  inFlight.add(key);
  try {
    const auth = await active();
    let upid;
    try {
      upid = await api.request(base + '/lxc', auth, params);
    } catch (error) {
      if (!error.status) throw new Error(error.message + ' Перед повторной отправкой проверьте список контейнеров и журнал задач.');
      throw error;
    }
    return { node, upid };
  } finally {
    inFlight.delete(key);
  }
});
handle('saveContainerNote', async (id, description, digest) => {
  const base = api.guestPath(findContainer(id));
  if (typeof description !== 'string' || typeof digest !== 'string' || !/^[a-f0-9]{40}$/i.test(digest))
    throw new Error('Обновите конфигурацию контейнера перед сохранением.');
  const form = description === '' ? { delete: 'description', digest } : { description, digest };
  return api.request(base + '/config', await active(), form, 'PUT');
});
handle('containerConsole', async (id) => {
  const atStart = epoch;
  const guest = findContainer(id);
  const auth = await active();
  const current = await api.request(api.guestPath(guest) + '/status/current', auth);
  if (atStart !== epoch) throw new Error('Сеанс изменился.');
  if (guest.template || current.status !== 'running') throw new Error('Консоль доступна у запущенного контейнера.');
  await openConsole(window, guest, auth);
});
handle('power', async (id, action) => {
  const guest = findGuest(id);
  const actions = { start: 'stopped', shutdown: 'running', reboot: 'running' };
  if (!Object.hasOwn(actions, action) || guest.template) throw new Error('Действие недоступно.');
  if (inFlight.has(id)) throw new Error('Команда уже отправляется.');
  inFlight.add(id);
  try {
    const auth = await active();
    const base = api.guestPath(guest);
    const current = await api.request(base + '/status/current', auth);
    if (current.status !== actions[action]) throw new Error('Состояние гостя изменилось. Обновите данные.');
    const upid = await api.request(base + '/status/' + action, auth, {});
    return { upid, node: guest.node };
  } finally {
    inFlight.delete(id);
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
    throw new Error('Некорректная задача.');
  const auth = await active();
  const base = api.nodePath(node) + '/tasks/' + encodeURIComponent(upid);
  const status = await api.request(base + '/status', auth);
  const log = await api.request(base + '/log?start=' + start + '&limit=1000', auth);
  return { status, log, more: log.length === 1000 };
});
handle('web', async (id) => {
  const hash = id ? '#v1:0:=' + encodeURIComponent(findGuest(id).id) + ':4:::::::' : '';
  if (!preferences.server) throw new Error('Сначала выберите сервер.');
  await shell.openExternal(preferences.server.origin + '/' + hash);
});

function showWindow() {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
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
        type: 'question', title: 'PVE Desk', message: 'Закрыть приложение или свернуть его в трей?',
        buttons: ['Свернуть в трей', 'Закрыть приложение', 'Отмена'], defaultId: 0, cancelId: 2, noLink: true,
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
      backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== localURL) event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  window.once('ready-to-show', () => window.show());
  window.on('close', onWindowClose);
  window.on('session-end', () => { quitting = true; });
  window.once('closed', closeConsoles);
  await window.loadFile(documentPath);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => tray?.destroy());
  app
    .whenReady()
    .then(async () => {
      Menu.setApplicationMenu(null);
      preferences.load();
      await restore();
      tray = new Tray(appIcon);
      tray.setToolTip('PVE Desk');
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'Открыть PVE Desk', click: showWindow },
        { type: 'separator' },
        { label: 'Закрыть приложение', click: () => app.quit() },
      ]));
      tray.on('click', showWindow);
      await openWindow();
    })
    .catch((err) => {
      dialog.showErrorBox('PVE Desk', err.message);
      app.quit();
    });
  app.on('window-all-closed', () => app.quit());
}
