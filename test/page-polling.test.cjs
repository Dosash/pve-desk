'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const https = require('node:https');
const { Readable } = require('node:stream');
const test = require('node:test');
const { setImmediate: flush } = require('node:timers/promises');
const vm = require('node:vm');
const { snapshot } = require('../app/proxmox.cjs');

const node = { type: 'node', node: 'demo', id: 'node/demo', status: 'online' };

async function renderer(t, readSnapshot, methods = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const parts = new Map(['#container-sheet', '#dialog-title', '#ct-actions', '.ct-sections', '#ct-panel']
    .map(key => [key, { cloneNode: () => ({}), focus() {} }]));
  const dialog = {
    addEventListener() {}, cloneNode: () => ({}), querySelector: key => parts.get(key) || null,
    showModal() { this.open = true; },
  };
  const events = new EventEmitter();
  const document = {
    hidden: false,
    querySelector: key => key === '#dialog' ? dialog : dialog.querySelector(key),
    addEventListener: (name, callback) => events.on(name, callback),
  };
  const context = vm.createContext({
    document, Date, performance: { now: Date.now }, setTimeout, clearTimeout,
    tr: key => key, i18n: { language: 'en' }, applyLanguage() {},
    window: {
      addEventListener: (name, callback) => events.on(name, callback),
      morphdom(element, next) { element.innerHTML = next.innerHTML; },
      desk: {
        cancelDialogReads: async () => ({ ok: true }),
        onTaskNotification() {}, onSessionEnded() {}, getLanguage: async () => ({ ok: true, value: {} }),
        snapshot: async (selected, page) => ({ ok: true, value: await readSnapshot(selected, page) }),
        ...methods,
      },
    },
  });
  vm.runInContext(readFileSync(require.resolve('../app/ui/renderer.js'), 'utf8'), context);
  vm.runInContext(readFileSync(require.resolve('../app/ui/container.js'), 'utf8'), context);
  vm.runInContext("checkForUpdate = startSession = () => {}; state.username = 'demo@pam'", context);
  await flush();
  return {
    page: vm.runInContext('(page, node) => { state.page = page; return refresh(node); }', context),
    data: () => vm.runInContext('state.data', context),
    watch: read => context.watchDialog('', read, ''),
    guest: id => context.showGuest(id),
    section: section => parts.get('#container-sheet').onclick({ target: { closest: () => ({ dataset: { section } }) } }),
    panel: () => parts.get('#ct-panel').innerHTML,
    focus(focused) { events.emit(focused ? 'focus' : 'blur'); },
    hide(hidden) { document.hidden = hidden; events.emit('visibilitychange'); },
    async tick(ms) { t.mock.timers.tick(ms); await flush(); },
  };
}

test('switching nodes or pages starts the new read immediately and ignores the old replies', async t => {
  const delayedNode = Promise.withResolvers(), delayedPage = Promise.withResolvers();
  const calls = [];
  const ui = await renderer(t, (node, page) => {
    calls.push([node, page]);
    if (node === 'alpha') return delayedNode.promise;
    if (page === 'guests') return delayedPage.promise;
    return { node: { node }, page };
  });
  const first = ui.page('guests', 'alpha');
  const second = ui.page('guests', 'beta');
  await ui.page('tasks', 'beta');
  assert.deepEqual(calls, [['alpha', 'guests'], ['beta', 'guests'], ['beta', 'tasks']]);
  delayedNode.resolve({ node: { node: 'alpha' }, page: 'guests' });
  delayedPage.resolve({ node: { node: 'beta' }, page: 'guests' });
  await Promise.all([first, second]);
  assert.deepEqual(ui.data(), { node: { node: 'beta' }, page: 'tasks' });
});

for (const [mode, expected] of [['overview', 302], ['settings', 0], ['tray', 0], ['unfocused', 302]]) {
  test(`HTTPS requests in a settled minute on ${mode}`, async t => {
    const paths = [];
    const session = { server: { origin: 'https://example.invalid' }, ticket: 'fixture' };
    t.mock.method(https, 'request', (url, options, callback) => {
      const path = new URL(url).pathname.slice('/api2/json'.length);
      paths.push(path);
      const req = new EventEmitter();
      req.setTimeout = () => {};
      req.end = () => {
        const data = path === '/cluster/resources' ? [node] : path === '/version' ? { version: 'demo' }
          : path.endsWith('/status') ? {} : [];
        const response = Readable.from([JSON.stringify({ data })]);
        response.statusCode = 200;
        callback(response);
      };
      return req;
    });
    const ui = await renderer(t, (selected, page) => snapshot(session, selected, page));
    await ui.page(mode === 'settings' ? mode : 'overview');
    if (mode === 'tray') ui.hide(true);
    if (mode === 'unfocused') ui.focus(false);
    paths.length = 0; // Exclude the initial snapshot. Measure (0, 60s] in every state.
    for (let i = 0; i < 60; i++) await ui.tick(1000);
    const counts = {};
    for (const path of paths) counts[path] = (counts[path] || 0) + 1;
    t.diagnostic(`${paths.length} requests: ${JSON.stringify(counts)}`);
    assert.equal(paths.length, expected);
  });
}

test('showing the window refreshes the page and live dialog exactly once per cycle', async t => {
  let pages = 0;
  let dialogs = 0;
  const ui = await renderer(t, () => { pages++; return { node }; });
  await ui.page('overview');
  await ui.watch(() => { dialogs++; return 1000; });
  for (let i = 0; i < 3; i++) {
    const before = pages;
    ui.hide(true);
    await ui.tick(10000);
    assert.deepEqual([pages, dialogs], [before, before]);
    ui.hide(false);
    ui.focus(true);
    await flush();
    assert.deepEqual([pages, dialogs], [before + 1, before + 1]);
    for (let second = 1; second <= 3; second++) {
      await ui.tick(1000);
      assert.deepEqual([pages, dialogs], [before + 1 + second, before + 1 + second]);
    }
  }
});

test('responses arriving after hide and show cannot paint or arm old timers', async t => {
  const firstPage = Promise.withResolvers();
  const firstDialog = Promise.withResolvers();
  let pages = 0, dialogs = 0;
  const results = [];
  const ui = await renderer(t, () => ++pages === 1 ? firstPage.promise : { node });
  const page = ui.page('overview');
  const dialog = ui.watch(async current => {
    const sequence = ++dialogs;
    if (sequence === 1) await firstDialog.promise;
    if (current()) results.push(sequence);
    return 1000;
  });
  ui.hide(true);
  ui.hide(false);
  await flush();
  assert.deepEqual([pages, dialogs], [2, 2]);
  firstPage.resolve({ node });
  firstDialog.resolve();
  await Promise.all([page, dialog]);
  await ui.tick(1000);
  assert.deepEqual(results, [2, 3]);
  assert.deepEqual([pages, dialogs], [3, 3]);
});

test('backups keep their minute interval and settings allow an explicit or return refresh', async t => {
  const pages = [];
  const ui = await renderer(t, (_, page) => { pages.push(page); return { node }; });
  await ui.page('backups');
  await ui.tick(59999);
  assert.deepEqual(pages, ['backups']);
  await ui.tick(1);
  ui.hide(true);
  await ui.tick(180000);
  assert.deepEqual(pages, ['backups', 'backups']);
  ui.hide(false);
  await flush();
  await ui.page('settings');
  await ui.tick(120000);
  ui.hide(true);
  ui.hide(false);
  await flush();
  await ui.page('settings');
  await ui.tick(120000);
  assert.deepEqual(pages, ['backups', 'backups', 'backups', 'settings', 'settings', 'settings']);
});

test('the VM dialog retries interrupted backup reads on show, then waits one minute', async t => {
  const guest = { id: 'qemu/101', type: 'qemu', vmid: 101, node: 'demo' };
  const delayed = Promise.withResolvers();
  let attempts = 0, archives = 0;
  const ui = await renderer(t, () => ({ node, resources: [guest] }), {
    guestStatus: async () => ({ ok: true, value: {} }),
    latestVmBackup: async () => {
      archives++;
      return { ok: true, value: { latest: null } };
    },
    vmBackupAttempt: async () => {
      if (++attempts === 1) await delayed.promise;
      return { ok: true, value: null };
    },
  });
  await ui.page('guests');
  await ui.guest(guest.id);
  ui.hide(true);
  await ui.tick(10000);
  ui.hide(false);
  await flush();
  assert.deepEqual([attempts, archives], [2, 2]);
  delayed.resolve();
  await flush();
  await ui.tick(59000);
  assert.deepEqual([attempts, archives], [2, 2]);
  await ui.tick(1000);
  assert.deepEqual([attempts, archives], [3, 3]);
});

test('the LXC dialog retries interrupted configuration and network reads immediately on show', async t => {
  const guest = { id: 'lxc/101', type: 'lxc', vmid: 101, node: 'demo' };
  const delayed = Promise.withResolvers();
  let configs = 0, networks = 0;
  const ui = await renderer(t, () => ({ node, resources: [guest] }), {
    guestStatus: async () => ({ ok: true, value: { status: 'running' } }),
    containerConfig: async () => {
      if (++configs === 1) return delayed.promise;
      return { ok: true, value: { net0: 'name=eth0,bridge=vmbr0' } };
    },
    containerInterfaces: async () => {
      if (++networks === 1) return delayed.promise;
      return { ok: true, value: [{ name: 'eth0', inet: '192.0.2.10/24' }] };
    },
  });
  await ui.page('guests');
  await ui.guest(guest.id);
  await ui.section('network');
  ui.hide(true);
  await ui.tick(1000);
  assert.deepEqual([configs, networks], [1, 1]);
  ui.hide(false);
  await flush();
  assert.deepEqual([configs, networks], [2, 2]);
  delayed.resolve({ ok: true, value: undefined });
  await flush();
  assert.match(ui.panel(), /bridge=vmbr0/);
  assert.match(ui.panel(), /192\.0\.2\.10\/24/);
  await ui.tick(14000);
  assert.deepEqual([configs, networks], [2, 2]);
  await ui.tick(1000);
  assert.deepEqual([configs, networks], [3, 3]);
});

test('a late response from before an LXC restart cannot replace its current addresses', async t => {
  const guest = { id: 'lxc/101', type: 'lxc', vmid: 101, node: 'demo' };
  const first = Promise.withResolvers();
  let running = true;
  let networks = 0;
  const ui = await renderer(t, () => ({ node, resources: [guest] }), {
    guestStatus: async () => ({ ok: true, value: { status: running ? 'running' : 'stopped' } }),
    containerConfig: async () => ({ ok: true, value: {} }),
    containerInterfaces: async () => ++networks === 1 ? first.promise
      : { ok: true, value: [{ name: 'eth0', inet: '192.0.2.11/24' }] },
  });
  await ui.page('guests');
  await ui.guest(guest.id);
  await ui.section('network');
  running = false;
  await ui.tick(1000);
  running = true;
  await ui.tick(1000);
  assert.equal(networks, 2);
  first.resolve({ ok: true, value: [{ name: 'eth0', inet: '192.0.2.10/24' }] });
  await flush();
  assert.match(ui.panel(), /192\.0\.2\.11\/24/);
});
