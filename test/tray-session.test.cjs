'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const fs = require('node:fs/promises');
const https = require('node:https');
const { Readable } = require('node:stream');
const test = require('node:test');
const { setImmediate: flush } = require('node:timers/promises');
const { mainFixture } = require('../test-support/main.cjs');

const hour = 3600000;
const username = 'demo@pam';
const upid = 'UPID:demo:fixture:vmstart:101:';
const guest = { vmid: 101, node: 'demo', type: 'qemu', id: 'qemu/101', status: 'stopped' };
const challenge = 'PVE:!tfa!' + encodeURIComponent(JSON.stringify({ totp: true })) + ':fixture';

function fakeProxmox(t, { totp = false, renewal = () => 200 } = {}) {
  let ticket = '', issued = 0;
  const renewals = [], checks = [];
  const events = new EventEmitter();
  t.mock.method(https, 'request', (url, options, callback) => {
    const path = new URL(url).pathname.slice('/api2/json'.length);
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = body => {
      let data;
      let status = 200;
      if (path === '/access/ticket') {
        const form = new URLSearchParams(body);
        const password = form.get('password');
        if (password === 'fixture-password' && totp) {
          data = { username, NeedTFA: 1, ticket: challenge };
        } else {
          if (ticket && password === ticket) {
            renewals.push(Date.now());
            status = Date.now() - issued >= 2 * hour ? 401 : renewal();
          } else if (totp) {
            assert.equal(password, 'totp:123456');
            assert.equal(form.get('tfa-challenge'), challenge);
          } else assert.equal(password, 'fixture-password');
          if (status === 200) {
            issued = Date.now();
            ticket = 'PVE:demo@pam:fixture-' + issued;
            data = { username, ticket, CSRFPreventionToken: 'fixture' };
          }
        }
      } else {
        assert.equal(options.headers.Cookie, 'PVEAuthCookie=' + ticket);
        if (path === '/cluster/resources') data = [{ node: 'demo', type: 'node', status: 'online' }, guest];
        else if (path.endsWith('/status/current')) data = { status: 'stopped' };
        else if (path.endsWith('/status/start')) data = upid;
        else if (path.endsWith('/tasks/' + encodeURIComponent(upid) + '/status')) {
          checks.push(Date.now());
          events.emit('status');
          data = Date.now() < 2 * hour + 4000 ? { status: 'running' } : { status: 'stopped', exitstatus: 'OK' };
        } else if (path.endsWith('/tasks/' + encodeURIComponent(upid) + '/log')) data = [{ t: 'Fixture task completed' }];
        else if (path === '/version') data = { version: 'demo' };
        else assert.fail('Unexpected test request ' + path);
      }
      const response = Readable.from([JSON.stringify({ data })]);
      response.statusCode = status;
      callback(response);
    };
    return req;
  });
  return { renewals, checks, events };
}

test('a TOTP session tracks a submitted task across two renewals in the tray and opens its journal once', { timeout: 10000 }, async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { renewals, checks, events } = fakeProxmox(t, { totp: true });
  const { desk, window, trays, origins } = await mainFixture(t);
  assert.deepEqual(await desk.login(origins[0], username, 'fixture-password'), { ok: true, value: { needsTotp: true } });
  assert.deepEqual(await desk.completeTotp('123456'), { ok: true, value: username });
  assert.ok((await desk.snapshot('demo', 'settings')).ok); // Populate the inventory for the power command.
  assert.deepEqual(await desk.power(guest.id, 'start'), { ok: true, value: { upid, node: 'demo' } });
  window.emit('close', { preventDefault() {} });
  assert.equal(window.isVisible(), false);

  // Warm up, reach each renewal together with a status read, then complete beyond the old ticket lifetime.
  for (const delay of [2000, hour - 2000, 2000, hour - 2000, 4000]) {
    const checked = once(events, 'status');
    t.mock.timers.tick(delay);
    await checked;
    await flush();
  }
  assert.deepEqual(renewals, [hour, 2 * hour]);
  assert.deepEqual(checks, [2000, hour, hour + 2000, 2 * hour, 2 * hour + 4000]);
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(checks.length, 5);
  assert.equal(trays.length, 2); // App icon and one Windows notification icon.
  assert.equal(trays[1].balloon.title, 'Operation completed');
  assert.equal(window.isVisible(), false);
  const opened = [];
  desk.onTaskNotification((node, id) => opened.push(desk.task(node, id)));
  trays[1].emit('balloon-click');
  trays[1].emit('click');
  assert.equal(window.isVisible(), true);
  assert.equal(opened.length, 1);
  assert.deepEqual((await opened[0]).value.log, [{ t: 'Fixture task completed' }]);
});

test('an idle session retries a transient failure, signs out on 401, and stops renewing', { timeout: 10000 }, async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const results = [596, 200, 401];
  const { renewals } = fakeProxmox(t, { renewal: () => results.shift() });
  const { desk, window, origins, clipboard } = await mainFixture(t);
  assert.deepEqual(await desk.login(origins[0], username, 'fixture-password'), { ok: true, value: username });
  window.emit('close', { preventDefault() {} });
  const events = new EventEmitter();
  let ended = 0;
  desk.onSessionEnded(() => { ended++; });
  const rename = fs.rename;
  t.mock.method(fs, 'rename', async (...args) => { await rename(...args); events.emit('saved'); });
  t.mock.timers.tick(hour);
  await flush();
  const saved = once(events, 'saved');
  t.mock.timers.tick(60000);
  await saved;
  await flush();
  t.mock.timers.tick(hour);
  await flush();
  t.mock.timers.tick(2 * hour);
  await flush();
  assert.deepEqual(renewals, [hour, hour + 60000, 2 * hour + 60000]);
  assert.equal(ended, 1);
  assert.equal((await desk.connection()).value.username, undefined);
  assert.ok((await desk.copyDiagnostics()).ok);
  assert.match(clipboard.text, /\trenew-session\tHTTP 596\b/);
  assert.match(clipboard.text, /\trenew-session\tHTTP 401\b/);
});

test('moving the system clock back reschedules an early renewal timer in the tray', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const monotonic = Date.now;
  let offset = 0;
  t.mock.method(Date, 'now', () => monotonic() - offset);
  const { renewals } = fakeProxmox(t);
  const { desk, window, origins } = await mainFixture(t);
  assert.ok((await desk.login(origins[0], username, 'fixture-password')).ok);
  window.hide();
  offset = 300000;
  t.mock.timers.tick(hour);
  await flush();
  assert.deepEqual(renewals, []);
  t.mock.timers.tick(offset);
  await flush();
  assert.deepEqual(renewals, [hour]);
  assert.ok((await desk.logout()).ok);
});
