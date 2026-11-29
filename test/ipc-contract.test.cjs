'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const { mainFixture } = require('../test-support/main.cjs');

function checkChannels(preload, main, kind) {
  const errors = [];
  for (const name of preload) if (!main.has(name)) errors.push(`${kind} "${name}" missing in main`);
  for (const name of main) if (!preload.has(name)) errors.push(`${kind} "${name}" missing in preload`);
  if (errors.length) assert.fail(errors.join('\n'));
}

test('every preload invoke has a main handler and every push event has a listener', async t => {
  const { desk, ipcRenderer, handlers } = await mainFixture(t);
  const invokes = new Set();
  t.mock.method(ipcRenderer, 'invoke', name => invokes.add(name));
  // Exercise the actual bridge. Event subscriptions register listeners on a different channel set.
  for (const method of Object.values(desk)) await method(() => {});
  checkChannels(invokes, new Set(handlers.keys()), 'invoke/handle');
  const mainSource = fs.readFileSync(require.resolve('../app/main.cjs'), 'utf8');
  const sends = new Set(Array.from(mainSource.matchAll(/\.webContents\.send\(\s*['"]([^'"]+)['"]/g), m => m[1]));
  checkChannels(new Set(ipcRenderer.eventNames()), sends, 'send/on');
  t.diagnostic(`${invokes.size} invoke/handle pairs, ${sends.size} push events`);
});

test('a channel mismatch names both missing sides', () => {
  assert.throws(() => checkChannels(new Set(['alpha']), new Set(['beta']), 'invoke/handle'), error =>
    error.message.includes('"alpha" missing in main') && error.message.includes('"beta" missing in preload'));
});
