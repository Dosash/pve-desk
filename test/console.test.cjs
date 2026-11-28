const { test } = require('node:test');
const assert = require('node:assert/strict');
const api = require('../app/proxmox.cjs');
const { checkConsoleAccess, consoleURL, allowsConsolePage } = require('../app/console.cjs');

const origin = 'https://pve.example.test:8006';
const vm = { type: 'qemu', node: 'node-a', name: 'Docs & mail', vmid: 103 };

test('QEMU opens the Proxmox noVNC viewer for the selected VM; LXC retains xterm.js', () => {
  const url = consoleURL(origin, vm);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    console: 'kvm', novnc: '1', resize: 'scale', node: 'node-a', vmid: '103', vmname: 'Docs & mail',
  });
  const migrated = new URL(url);
  migrated.searchParams.set('node', 'node-b');
  assert.ok(allowsConsolePage(migrated.href, url));
  const ct = consoleURL(origin, { ...vm, type: 'lxc' });
  assert.equal(ct.searchParams.get('console'), 'lxc');
  assert.equal(ct.searchParams.get('xtermjs'), '1');
  assert.ok(allowsConsolePage(ct.href, ct));
  assert.ok(!allowsConsolePage(ct.href, url));
  assert.ok(!allowsConsolePage(origin + '/', url));
  migrated.searchParams.set('vmid', '104');
  assert.ok(!allowsConsolePage(migrated.href, url));
});

test('VM consoles require a running non-template guest and a VM.Console grant', async (t) => {
  let running = false;
  let grants = {};
  const request = t.mock.method(api, 'request', async (path) => {
    if (path === '/nodes/node-a/qemu/103/status/current') return { status: running ? 'running' : 'stopped' };
    assert.equal(path, '/access/permissions?path=%2Fvms%2F103');
    return grants;
  });
  await assert.rejects(checkConsoleAccess({ ...vm, template: 1 }, {}), /unavailable/);
  assert.equal(request.mock.callCount(), 0);
  await assert.rejects(checkConsoleAccess(vm, {}), /running VM/);
  running = true;
  await assert.rejects(checkConsoleAccess(vm, {}), /VM\.Console/);
  grants = { '/vms/103': { 'VM.Console': 0 } };
  await checkConsoleAccess(vm, {});
});
