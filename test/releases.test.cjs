const assert = require('node:assert/strict');
const test = require('node:test');
const { availableUpdate } = require('../app/releases.cjs');
const { mainFixture } = require('../test-support/main.cjs');

function check(tag, installed = '1.3.0', flags = {}) {
  return availableUpdate(installed, async () => Response.json({ tag_name: tag, ...flags }));
}

test('compares the installed app and latest stable release using semantic versions', async () => {
  assert.equal(await check('v1.10.0'), '1.10.0');
  assert.equal(await check('2.0.0'), '2.0.0');
  assert.equal(await check('v1.3.0', '1.3.0-beta.1'), '1.3.0');
  assert.equal(await check('v1.3.0'), null);
  assert.equal(await check('v1.3.0+build.42'), null);
  assert.equal(await check('v1.2.99'), null);
});

test('ignores drafts, previews and unrecognized tags', async () => {
  assert.equal(await check('v2.0.0', '1.3.0', { draft: true }), null);
  assert.equal(await check('v2.0.0', '1.3.0', { prerelease: true }), null);
  assert.equal(await check('v2.0.0-beta.1'), null);
  assert.equal(await check('preview'), null);
  assert.equal(await check(null), null);
});

test('failed release checks can be retried separately from Proxmox requests', async () => {
  await assert.rejects(availableUpdate('1.3.0', async () => new Response(null, { status: 403 })), /403/);
  await assert.rejects(availableUpdate('1.3.0', async () => { throw new Error('offline'); }), /offline/);
  assert.equal(await check('v1.3.1'), '1.3.1');
});

test('the desktop update action opens the official release page', async t => {
  const opened = [];
  const { desk } = await mainFixture(t, electron => {
    electron.net = { fetch: async url => {
      assert.equal(url, 'https://api.github.com/repos/Dosash/pve-desk/releases/latest');
      return Response.json({ tag_name: 'v1.7.0' });
    } };
    electron.shell = { openExternal: async url => { opened.push(url); } };
  });
  assert.deepEqual(await desk.checkForUpdate(), { ok: true, value: '1.7.0' });
  assert.deepEqual(opened, []);
  assert.equal((await desk.openLatestRelease()).ok, true);
  assert.deepEqual(opened, ['https://github.com/Dosash/pve-desk/releases/latest']);
});
