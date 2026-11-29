const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Preferences, preparePortableProfile } = require('../app/preferences.cjs');

const origin = 'https://pve.example.test:8006';
const fingerprint = Array(32).fill('AB').join(':');
const server = { origin, fingerprint };
const defaults = { servers: [], selected: null, closeAction: 'ask', taskNotifications: 'errors', language: null };

function temporaryDirectory(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pve-desk-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('first launch opens with an empty list and leaves the profile settings absent', (t) => {
  const profile = temporaryDirectory(t);
  const prefs = new Preferences(profile);
  assert.equal(prefs.load(assert.fail), true);
  assert.deepEqual(prefs.current, defaults);
  assert.deepEqual(fs.readdirSync(profile), []);
});

test('a valid profile preserves server trust, selected language and tray settings', (t) => {
  const profile = temporaryDirectory(t);
  const stored = { servers: [server], selected: origin, language: 'ru', closeAction: 'tray', taskNotifications: 'all' };
  const raw = JSON.stringify(stored, null, 2);
  const file = path.join(profile, 'connections.json');
  fs.writeFileSync(file, raw);
  const prefs = new Preferences(profile);
  assert.equal(prefs.load(assert.fail), true);
  assert.deepEqual(prefs.current, stored);
  assert.deepEqual(prefs.server, server);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
});

for (const [label, raw] of [
  ['invalid JSON', '{"servers":'],
  ['invalid server entry', JSON.stringify({ servers: [server, { origin, fingerprint: [fingerprint] }] })],
]) {
  test('recovering ' + label + ' keeps its original bytes and drops all server trust', (t) => {
    const profile = temporaryDirectory(t);
    const file = path.join(profile, 'connections.json');
    fs.writeFileSync(file, raw);
    const prefs = new Preferences(profile);
    let backup;
    assert.equal(prefs.load((destination) => {
      backup = destination;
      return true;
    }), true);
    assert.equal(fs.readFileSync(backup, 'utf8'), raw);
    assert.deepEqual(prefs.current, defaults);
    assert.equal(prefs.server, undefined);

    // Re-adding the server persists its newly verified fingerprint in the active file.
    const verifiedServer = { origin, fingerprint: Array(32).fill('CD').join(':') };
    prefs.save({ servers: [verifiedServer], selected: origin });
    const reopened = new Preferences(profile);
    assert.equal(reopened.load(assert.fail), true);
    assert.deepEqual(reopened.server, verifiedServer);
    assert.equal(fs.readFileSync(backup, 'utf8'), raw);
  });
}

test('declining recovery leaves the damaged settings in place', (t) => {
  const profile = temporaryDirectory(t);
  const raw = '{"servers": [null]}';
  const file = path.join(profile, 'connections.json');
  fs.writeFileSync(file, raw);
  assert.equal(new Preferences(profile).load(() => false), false);
  assert.deepEqual(fs.readdirSync(profile), ['connections.json']);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
});

test('read access denied does not trigger recovery', (t) => {
  const profile = temporaryDirectory(t);
  const file = path.join(profile, 'connections.json');
  fs.writeFileSync(file, JSON.stringify({ servers: [server] }));
  const read = t.mock.method(fs, 'readFileSync', (filename) => {
    assert.equal(filename, file);
    throw Object.assign(new Error('access denied'), { code: 'EACCES' });
  });
  assert.throws(() => new Preferences(profile).load(assert.fail), (error) => error.cause?.code === 'EACCES');
  read.mock.restore();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { servers: [server] });
});

test('recovery stops if the original settings cannot be moved to the backup', (t) => {
  const profile = temporaryDirectory(t);
  const file = path.join(profile, 'connections.json');
  fs.writeFileSync(file, '{');
  t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('access denied'), { code: 'EACCES' }); });
  assert.throws(() => new Preferences(profile).load(() => true), { code: 'EACCES' });
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
});

test('portable startup creates and probes data without changing existing profile files', (t) => {
  const profile = path.join(temporaryDirectory(t), 'data');
  preparePortableProfile(profile);
  assert.deepEqual(fs.readdirSync(profile), []);
  const file = path.join(profile, 'connections.json');
  fs.writeFileSync(file, 'existing settings');
  preparePortableProfile(profile);
  assert.deepEqual(fs.readdirSync(profile), ['connections.json']);
  assert.equal(fs.readFileSync(file, 'utf8'), 'existing settings');
});

for (const operation of ['mkdirSync', 'openSync']) {
  test('portable startup detects a denied ' + operation + ' in the profile location', (t) => {
    const profile = path.join(temporaryDirectory(t), 'data');
    if (operation === 'openSync') fs.mkdirSync(profile);
    t.mock.method(fs, operation, (filename) => {
      assert.equal(operation === 'mkdirSync' ? filename : path.dirname(filename), profile);
      throw Object.assign(new Error('access denied'), { code: 'EACCES' });
    });
    assert.throws(() => preparePortableProfile(profile), { code: 'EACCES' });
  });
}
