'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const https = require('node:https');
const path = require('node:path');
const { Readable } = require('node:stream');
const test = require('node:test');
const { login } = require('../app/proxmox.cjs');
const { mainFixture } = require('../test-support/main.cjs');

const username = 'operator@pam';
const password = 'fixture-password';
const full = { username, ticket: 'fixture-session', CSRFPreventionToken: 'fixture-csrf' };
const challenge = 'PVE:!tfa!{"totp"%3Atrue}:01234567::fixture-signature';
const partial = { ...full, ticket: challenge, NeedTFA: 1 };
const lifetime = 2 * 60 * 60 * 1000;

function ticketServer(t, respond) {
  const forms = [];
  t.mock.method(https, 'request', (url, options, callback) => {
    assert.equal(new URL(url).pathname, '/api2/json/access/ticket');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Cookie, undefined);
    assert.equal(options.headers.CSRFPreventionToken, undefined);
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = async body => {
      const form = Object.fromEntries(new URLSearchParams(body));
      forms.push(form);
      const { data, status = 200, statusMessage } = await respond(form);
      const response = Readable.from([JSON.stringify({ data })]);
      Object.assign(response, { statusCode: status, statusMessage });
      callback(response);
    };
    return req;
  });
  return forms;
}

const signedIn = { ok: true, value: username };
const needsCode = { ok: true, value: { needsTotp: true } };
const expired = { ok: true, value: { expired: true } };
const sessionFile = profile => path.join(profile, 'session.bin');

test('password-only login persists the final ticket and exposes the username through IPC', async t => {
  const { desk, profile, origins } = await mainFixture(t);
  const forms = ticketServer(t, () => ({ data: full }));
  assert.deepEqual(await desk.login(origins[0], 'operator', password), signedIn);
  assert.deepEqual(forms, [{ username, password, 'new-format': '1' }]);
  const saved = JSON.parse(await fs.readFile(sessionFile(profile), 'utf8'));
  assert.deepEqual([saved.username, saved.ticket, saved.csrf], [username, full.ticket, full.CSRFPreventionToken]);
  assert.equal(saved.password, undefined);
});

test('the partial ticket stays in main, a rejected code can be retried, and only success is persisted', async t => {
  const { desk, profile, origins } = await mainFixture(t);
  const forms = ticketServer(t, form => {
    if (!form['tfa-challenge']) return { data: partial };
    return form.password === 'totp:001234' ? { data: full } : { status: 401 };
  });
  assert.deepEqual(await desk.login(origins[0], 'operator', password), needsCode);
  assert.equal((await desk.connection()).value.username, undefined);
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
  const rejected = await desk.completeTotp('999999');
  assert.deepEqual(rejected, { ok: false, auth: false, message: 'The one-time code was rejected. Try a new code.' });
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
  assert.deepEqual(await desk.completeTotp('001234'), signedIn);
  assert.deepEqual(forms.slice(1), ['999999', '001234'].map(code => ({
    username, password: 'totp:' + code, 'tfa-challenge': challenge,
  })));
  const raw = await fs.readFile(sessionFile(profile), 'utf8');
  assert.equal(JSON.parse(raw).ticket, full.ticket);
  for (const secret of [password, challenge, '999999', '001234']) assert.ok(!raw.includes(secret));
});

test('canceling or switching servers discards the challenge; a new password attempt replaces it', async t => {
  const { desk, profile, origins } = await mainFixture(t);
  const forms = ticketServer(t, form => form.password === 'bad-password' ? { status: 401 } : { data: partial });
  const begin = () => desk.login(origins[0], 'operator', password);
  assert.deepEqual(await begin(), needsCode);
  assert.equal((await desk.cancelLogin()).ok, true);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.deepEqual(await begin(), needsCode);
  assert.equal((await desk.login(origins[0], 'operator', 'bad-password')).ok, false);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.deepEqual(await begin(), needsCode);
  assert.equal((await desk.selectServer(origins[1])).value.origin, origins[1]);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.equal(forms.filter(form => form['tfa-challenge']).length, 0);
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
});

test('an expired challenge restarts login before sending a code, including expiry during a server rejection', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { desk, origins } = await mainFixture(t);
  const forms = ticketServer(t, form => {
    if (!form['tfa-challenge']) return { data: partial };
    t.mock.timers.tick(lifetime);
    return { status: 401 };
  });
  const begin = () => desk.login(origins[0], 'operator', password);
  assert.deepEqual(await begin(), needsCode);
  t.mock.timers.tick(lifetime);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.equal(forms.length, 1);
  assert.deepEqual(await begin(), needsCode);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.equal(forms.length, 3);
});

test('late password and verification responses cannot revive a canceled attempt', async t => {
  const { desk, origins, profile } = await mainFixture(t);
  let response = Promise.withResolvers();
  ticketServer(t, () => response.promise);
  const begin = () => desk.login(origins[0], 'operator', password);
  const oldPassword = begin();
  await desk.cancelLogin();
  response.resolve({ data: partial });
  assert.equal((await oldPassword).ok, false);
  assert.deepEqual(await desk.completeTotp('123456'), expired);
  assert.deepEqual(await begin(), needsCode);
  response = Promise.withResolvers();
  const oldCode = desk.completeTotp('123456');
  await desk.selectServer(origins[1]);
  response.resolve({ data: full });
  assert.equal((await oldCode).ok, false);
  assert.equal((await desk.connection()).value.username, undefined);
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
});

test('canceling during an encrypted write leaves the profile ready for the next login', async t => {
  const { desk, origins, profile, safeStorage } = await mainFixture(t);
  const writing = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const rename = t.mock.method(fs, 'rename');
  const encrypt = t.mock.method(safeStorage, 'encryptStringAsync', async value => {
    writing.resolve();
    await resume.promise;
    return Buffer.from(value);
  });
  ticketServer(t, () => ({ data: full }));
  const begin = () => desk.login(origins[0], 'operator', password);
  const first = begin();
  await writing.promise;
  await desk.cancelLogin();
  resume.resolve();
  assert.equal((await first).ok, false);
  assert.equal(rename.mock.callCount(), 0);
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
  encrypt.mock.restore();
  assert.deepEqual(await begin(), signedIn);
  assert.equal(JSON.parse(await fs.readFile(sessionFile(profile), 'utf8')).ticket, full.ticket);
});

test('canceling while the temporary ticket is written removes it without publishing a session file', async t => {
  const { desk, origins, profile } = await mainFixture(t);
  ticketServer(t, () => ({ data: full }));
  const written = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const writeFile = fs.writeFile;
  t.mock.method(fs, 'writeFile', async (...args) => {
    await writeFile(...args);
    written.resolve();
    await resume.promise;
  });
  const rename = t.mock.method(fs, 'rename');
  const signIn = desk.login(origins[0], 'operator', password);
  await written.promise;
  await desk.cancelLogin();
  resume.resolve();
  assert.equal((await signIn).ok, false);
  assert.equal(rename.mock.callCount(), 0);
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
  await assert.rejects(fs.access(sessionFile(profile) + '.tmp'), { code: 'ENOENT' });
});

test('malformed and unsupported challenges fail closed and ticket errors exclude server-supplied secrets', async t => {
  const { desk, origins, profile } = await mainFixture(t);
  let reply;
  ticketServer(t, () => reply);
  const begin = () => desk.login(origins[0], 'operator', password);
  for (const ticket of ['PVE:!tfa!bad%:0::sig', 'PVE:tfa!legacy', 'PVE:!tfa!%7B%7D:0::sig']) {
    reply = { data: { ...full, ticket } };
    assert.equal((await begin()).ok, false);
    assert.deepEqual(await desk.completeTotp('123456'), expired);
  }
  reply = { data: { ...full, CSRFPreventionToken: '' } };
  assert.equal((await begin()).ok, false);
  reply = { status: 500, statusMessage: password + challenge + full.ticket };
  assert.deepEqual(await begin(), { ok: false, auth: false, message: 'Proxmox: 500' });
  reply = { data: partial };
  await assert.rejects(login({ origin: origins[0] }, username, full.ticket), { status: 401 });
  await assert.rejects(fs.access(sessionFile(profile)), { code: 'ENOENT' });
});

test('a full ticket whose username shares the challenge prefix still signs in normally', async t => {
  const { desk, origins } = await mainFixture(t);
  const user = '!tfa!operator@pam';
  ticketServer(t, () => ({ data: { ...full, username: user, ticket: 'PVE:' + user + ':01234567::fixture' } }));
  assert.deepEqual(await desk.login(origins[0], user, password), { ok: true, value: user });
});
