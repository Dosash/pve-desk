'use strict';

const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Run the production preload, IPC handlers, preferences and ticket writes on an isolated profile.
async function mainFixture(t, configure) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'pve-desk-test-'));
  const origins = ['https://pve.example.invalid', 'https://other.example.invalid'];
  await fs.writeFile(path.join(profile, 'connections.json'), JSON.stringify({
    servers: origins.map(origin => ({ origin, fingerprint: Array(32).fill('AB').join(':') })),
    selected: origins[0], closeAction: 'tray', taskNotifications: 'all', language: 'en',
  }));
  const ready = Promise.withResolvers();
  const handlers = new Map();
  const app = Object.assign(new EventEmitter(), {
    setName() {}, setAppUserModelId() {}, requestSingleInstanceLock: () => true,
    getPath: () => profile, getLocale: () => 'en', getVersion: () => '1.0.0',
    whenReady: () => Promise.resolve(),
    exit(code) { this.exitCode = code; },
  });
  let window, desk;
  const trays = [];
  const ipcRenderer = Object.assign(new EventEmitter(), {
    invoke(name, ...args) {
      const sender = window.webContents;
      return handlers.get(name)({ sender, senderFrame: sender.mainFrame }, ...args);
    },
  });
  class BrowserWindow extends EventEmitter {
    constructor() {
      super();
      window = this;
      this.visible = false;
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler() {}, session: { setPermissionRequestHandler() {} },
        send: (name, ...args) => ipcRenderer.emit(name, {}, ...args),
      });
    }
    async loadFile(file) {
      this.webContents.mainFrame = { url: pathToFileURL(file).href };
      this.emit('ready-to-show');
      ready.resolve();
    }
    show() { this.visible = true; this.emit('show'); }
    hide() { this.visible = false; this.emit('hide'); }
    focus() {}
    isVisible() { return this.visible; }
    isMinimized() { return false; }
    isDestroyed() { return false; }
    getChildWindows() { return []; }
  }
  class Tray extends EventEmitter {
    constructor() { super(); trays.push(this); }
    setToolTip() {}
    setContextMenu() {}
    displayBalloon(options) { this.balloon = options; }
    removeBalloon() {}
    destroy() {}
  }
  const safeStorage = {
    encryptStringAsync: async value => Buffer.from(value),
    decryptStringAsync: async bytes => bytes.toString(),
  };
  const electron = {
    app, BrowserWindow, Tray, Menu: { setApplicationMenu() {}, buildFromTemplate: menu => menu },
    safeStorage, dialog: { showErrorBox: (_title, message) => ready.reject(new Error(message)) },
    contextBridge: { exposeInMainWorld: (_name, api) => { desk = api; } },
    ipcRenderer, ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    clipboard: { writeText(value) { this.text = value; } },
  };
  const originalLoad = Module._load;
  const stub = t.mock.method(Module, '_load', function (name, ...args) {
    return name === 'electron' ? electron : originalLoad.call(this, name, ...args);
  });
  try {
    configure?.(electron, profile);
    for (const file of ['../app/console.cjs', '../app/main.cjs', '../app/preload.cjs'])
      delete require.cache[require.resolve(file)];
    require('../app/main.cjs');
    require('../app/preload.cjs');
    await ready.promise;
  } finally {
    stub.mock.restore();
    t.after(async () => {
      app.emit('before-quit');
      app.emit('quit');
      await fs.rm(profile, { recursive: true, force: true });
    });
  }
  return { desk, window, trays, app, profile, origins, safeStorage, handlers, ipcRenderer, clipboard: electron.clipboard };
}

module.exports = { mainFixture };
