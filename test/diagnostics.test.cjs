'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { setImmediate: flush } = require('node:timers/promises');
const { createDiagnostics, maxLogBytes } = require('../app/diagnostics.cjs');
const { mainFixture } = require('../test-support/main.cjs');

function temporaryProfile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pve-desk-diagnostic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('startup records the underlying filesystem error before exiting', async t => {
  let app, profile;
  await assert.rejects(mainFixture(t, (electron, dir) => {
    app = electron.app;
    profile = dir;
    app.getLocale = () => {
      throw new Error('synthetic startup failure', { cause: Object.assign(new Error(), { code: 'EACCES' }) });
    };
  }), /synthetic startup failure/);
  assert.equal(app.exitCode, 1);
  assert.match(fs.readFileSync(path.join(profile, 'diagnostics.log'), 'utf8'), /\tstartup\tEACCES\b/);
});

test('window failures and the clipboard report contain cause codes but omit connection and profile data', async t => {
  const { desk, window, profile, clipboard, origins } = await mainFixture(t);
  const secrets = [
    'demo-passphrase', 'PVE:demo@pam:fixture-ticket', 'CSRF-fixture-token', '238615',
    ...origins, 'pve.example.invalid', 'demo@pam', 'C:\\Users\\fixture-user\\AppData', profile,
  ];
  const error = new Error(secrets.join('\n'), { cause: Object.assign(new Error(secrets.join(' ')), { code: 'ENOSPC' }) });
  Object.assign(error, { code: secrets[0], name: secrets[2], path: profile, password: secrets[0] });
  t.mock.method(window, 'hide', () => { throw error; });
  window.emit('close', { preventDefault() {} });
  window.webContents.emit('render-process-gone', {}, { reason: 'oom' });
  window.webContents.emit('render-process-gone', {}, { reason: 'clean-exit' });
  await flush();

  const file = path.join(profile, 'diagnostics.log');
  const written = fs.readFileSync(file, 'utf8');
  assert.ok((await desk.copyDiagnostics()).ok);
  for (const output of [written, clipboard.text]) {
    assert.match(output, /\twindow-close\tENOSPC\b/);
    assert.match(output, /\trenderer-gone\toom\b/);
    assert.ok(!output.includes('clean-exit'));
    for (const secret of secrets) assert.ok(!output.includes(secret));
  }
  assert.match(clipboard.text, /PVE Desk 1\.0\.0/);
  // A damaged or foreign line in a previous generation must not be copied verbatim.
  fs.writeFileSync(file + '.1', secrets.join('\n') + '\n');
  const originalReport = clipboard.text;
  assert.ok((await desk.copyDiagnostics()).ok);
  assert.equal(clipboard.text, originalReport);
});

test('rotation retains two bounded generations and copies the previous one first', t => {
  const dir = temporaryProfile(t);
  const file = path.join(dir, 'diagnostics.log');
  const log = createDiagnostics(() => dir);
  const line = () => fs.readFileSync(file, 'utf8').trim();
  log.record('task-poll', { status: 403 });
  assert.match(line(), /task-poll\tHTTP 403/);
  const capacity = Math.floor(maxLogBytes / fs.statSync(file).size);
  for (let i = 1; i < capacity; i++) log.record('task-poll', { status: 403 });
  log.record('task-poll', { status: 404 });
  assert.ok(fs.existsSync(file + '.1'));
  for (let i = 1; i < capacity; i++) log.record('task-poll', { status: 404 });
  log.record('renew-session', { code: 'ECONNREFUSED' });
  assert.deepEqual(fs.readdirSync(dir).sort(), ['diagnostics.log', 'diagnostics.log.1']);
  for (const part of [file, file + '.1']) assert.ok(fs.statSync(part).size <= maxLogBytes);
  const report = log.report('1.0.0');
  assert.ok(!report.includes('HTTP 403'));
  assert.ok(report.includes('HTTP 404'));
  assert.ok(report.endsWith(line()));
});

for (const [event, trigger] of [
  ['uncaught-exception', 'throw failure'],
  ['unhandled-rejection', 'Promise.reject(failure)'],
]) {
  test(`${event} writes its cause synchronously and exits the process with code 1`, t => {
    const profile = temporaryProfile(t);
    const child = spawnSync(process.execPath, ['-e', `
      const { EventEmitter } = require('node:events');
      const Module = require('node:module');
      const app = Object.assign(new EventEmitter(), {
        setName() {}, setAppUserModelId() {}, requestSingleInstanceLock: () => true,
        whenReady: () => new Promise(() => {}), getPath: () => process.argv[2], exit: code => process.exit(code),
      });
      const electron = { app, ipcMain: { handle() {} } };
      const load = Module._load;
      Module._load = function(name, ...args) {
        return name === 'electron' ? electron : load.call(this, name, ...args);
      };
      require(process.argv[1]);
      const failure = Object.assign(new Error('fixture-secret'), { code: 'EIO' });
      setInterval(() => {}, 60000);
      ${trigger};
    `, require.resolve('../app/main.cjs'), profile], { timeout: 5000, windowsHide: true });
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    const text = fs.readFileSync(path.join(profile, 'diagnostics.log'), 'utf8');
    assert.ok(text.includes(`\t${event}\tEIO\n`));
    assert.ok(!text.includes('fixture-secret'));
  });
}
