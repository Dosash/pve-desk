'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const test = require('node:test');
const api = require('../app/proxmox.cjs');
const { mainFixture } = require('../test-support/main.cjs');

// Use Node's actual request, response stream and abort handling on a loopback socket.
// Only TLS is replaced, so the fixture has no certificate or trust-store dependency.
async function loopback(t, serve) {
  const server = http.createServer((req, res) => {
    const path = req.url.slice('/api2/json'.length);
    const reply = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data }));
    };
    serve(path, reply, res, req);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  t.mock.method(https, 'request', (url, { method, headers, signal }, cb) => {
    const target = new URL(url);
    return http.request({
      host: '127.0.0.1', port: server.address().port, method, headers, signal,
      path: target.pathname + target.search,
    }, cb);
  });
}

async function signedIn(t) {
  const fixture = await mainFixture(t);
  t.mock.method(api, 'beginLogin', async (server, username) => ({
    server, username, issued: Date.now(), ticket: 'fixture', csrf: 'fixture',
  }));
  assert.ok((await fixture.desk.login(fixture.origins[0], 'operator', 'fixture')).ok);
  return fixture;
}

const nodes = ['alpha', 'beta'].map(node => ({ id: 'node/' + node, type: 'node', node, status: 'online' }));
const guest = { id: 'qemu/101', vmid: 101, type: 'qemu', node: 'alpha', status: 'stopped', name: 'cached' };

test('snapshot IPC exposes only the selected inventory, one updated guest and the unavailable fields', async t => {
  const queried = [];
  const cachedLxc = { node: 'alpha', id: 'lxc/150', vmid: 150, type: 'lxc' };
  await loopback(t, (path, reply) => {
    queried.push(path);
    if (path === '/cluster/resources') return reply([...nodes, guest, cachedLxc, { ...guest, node: 'beta', id: 'qemu/202', vmid: 202 }]);
    if (path === '/version') return reply({}, 403);
    if (path === '/nodes/alpha/lxc') return reply({}, 596);
    if (path === '/nodes/alpha/qemu') return reply([{ vmid: 101, status: 'running', cpus: 4 }]);
    if (path === '/nodes/alpha/status') return reply({ uptime: 120 });
    if (path === '/nodes/beta/qemu') return reply([{ vmid: 202, status: 'running' }]);
    reply([]);
  });
  const { desk } = await signedIn(t);
  const alpha = (await desk.snapshot('alpha', 'overview')).value;
  assert.deepEqual(alpha.nodes, nodes);
  assert.equal(alpha.node.node, 'alpha');
  assert.equal(alpha.status.uptime, 120);
  assert.ok(alpha.resources.every(row => row.node === 'alpha'));
  assert.deepEqual(alpha.resources.filter(row => row.id === guest.id),
    [{ ...guest, status: 'running', cpus: 4, maxcpu: 4 }]);
  assert.deepEqual(alpha.resources.find(row => row.type === 'lxc'), cachedLxc);
  assert.deepEqual(alpha.unavailable, ['version', 'lxc']);
  assert.ok(queried.every(path => !path.startsWith('/nodes/beta/')));

  queried.length = 0;
  const beta = (await desk.snapshot('beta', 'guests')).value;
  assert.equal(beta.node.node, 'beta');
  assert.deepEqual(beta.resources.map(row => row.id), ['node/beta', 'qemu/202']);
  assert.ok(beta.resources.every(row => row.node === 'beta'));
  assert.deepEqual(beta.unavailable, ['version']);
  assert.ok(queried.every(path => !path.startsWith('/nodes/alpha/')));
});

test('malformed node replies preserve cluster data, report unavailable fields and are not cached', async t => {
  let valid = false;
  const cachedStore = { node: 'alpha', type: 'storage', id: 'storage/alpha/store', storage: 'store' };
  await loopback(t, (path, reply) => {
    if (path === '/cluster/resources') return reply([...nodes, guest, cachedStore]);
    if (path === '/version') return reply(valid ? { version: 'demo' } : []);
    if (path === '/nodes/alpha/status') return reply(valid ? { uptime: 42 } : null);
    if (path.startsWith('/nodes/alpha/rrddata?')) return reply(valid ? [{ time: 100 }] : [null]);
    if (path === '/nodes/alpha/qemu') return reply(valid ? [{ vmid: 101, status: 'running' }] : {});
    if (path === '/nodes/alpha/lxc') return reply([{ vmid: '102', status: 'stopped' }]);
    if (path === '/nodes/alpha/storage') return reply(valid ? [] : [{ storage: null }]);
    if (path.startsWith('/nodes/alpha/tasks?')) return reply(valid ? [] : null);
    reply(null, 404);
  });
  const { desk } = await signedIn(t);
  const first = (await desk.snapshot('alpha', 'overview')).value;
  assert.deepEqual(first.unavailable, ['version', 'status', 'history', 'qemu', 'storage']);
  assert.deepEqual(first.resources.find(row => row.id === guest.id), guest);
  assert.deepEqual(first.resources.find(row => row.id === cachedStore.id), cachedStore);
  assert.equal(first.resources.find(row => row.id === 'lxc/102').status, 'stopped');
  assert.deepEqual(first.history, []);
  assert.equal(first.status, null);
  assert.deepEqual((await desk.snapshot('alpha', 'tasks')).value.unavailable, ['version', 'tasks']);

  valid = true;
  const next = (await desk.snapshot('alpha', 'overview')).value;
  assert.deepEqual(next.unavailable, []);
  assert.equal(next.version.version, 'demo');
  assert.deepEqual(next.history, [{ time: 100 }]);
  assert.equal(next.resources.find(row => row.id === guest.id).status, 'running');
  assert.ok(!next.resources.some(row => row.type === 'storage'));
  assert.deepEqual((await desk.snapshot('alpha', 'tasks')).value.unavailable, []);
});

test('storage status reflects numeric and string activity flags', async t => {
  await loopback(t, (path, reply) => {
    if (path === '/cluster/resources') return reply(nodes);
    if (path === '/version') return reply({ version: 'demo' });
    if (path === '/nodes/alpha/storage') return reply([0, '0', 1, '1'].map((active, i) => ({ storage: 'store-' + i, active })));
    reply(null, 404);
  });
  const { desk } = await signedIn(t);
  const result = (await desk.snapshot('alpha', 'storage')).value;
  assert.deepEqual(result.unavailable, []);
  assert.deepEqual(result.resources.filter(row => row.type === 'storage').map(row => row.status),
    ['offline', 'offline', 'available', 'available']);
});

test('chunked replies are bounded by actual bytes and backup storage accepts larger lists', { timeout: 10000 }, async t => {
  const mib = 1024 * 1024;
  const chunk = Buffer.alloc(mib, ' ');
  const archive = { vmid: 101, format: 'pbs-vm', ctime: 120, notes: 'é'.repeat(210) };
  const list = Array(20000).fill(archive);
  assert.ok(Buffer.byteLength(JSON.stringify(list)) > 8 * mib);
  const closed = [];
  await loopback(t, (path, reply, res) => {
    if (path === '/nodes/alpha/storage/pbs/content?content=backup&vmid=101') return reply(list);
    const limit = path.endsWith('content=backup') ? 32 : 8;
    const disconnected = Promise.withResolvers();
    closed.push(disconnected.promise);
    res.once('close', disconnected.resolve);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    for (let i = 0; i < limit; i++) res.write(chunk);
    res.write(' '); // One extra byte. No Content-Length and no end-of-response.
  });
  const session = { server: { origin: 'https://example.invalid' }, ticket: 'fixture' };
  const storage = '/nodes/alpha/storage/pbs/content?content=backup';
  const archives = await api.read(storage + '&vmid=101', session);
  assert.equal(archives.length, list.length);
  assert.deepEqual(archives.at(-1), archive);
  await assert.rejects(api.read('/cluster/resources', session), /8 MiB/);
  await assert.rejects(api.read(storage, session), /32 MiB/);
  assert.equal(closed.length, 2);
  await Promise.all(closed);
});

test('dismissing a guest dialog closes its active read independently of page polling', { timeout: 10000 }, async t => {
  const started = Promise.withResolvers(), closed = Promise.withResolvers();
  await loopback(t, (path, reply, res) => {
    if (path === '/cluster/resources') return reply([...nodes, guest]);
    if (path === '/version') return reply({ version: '9.0' });
    if (path === '/nodes/alpha/qemu/101/status/current') {
      res.once('close', closed.resolve);
      res.writeHead(200);
      res.write('{"data":');
      started.resolve();
      return;
    }
    reply(null, 404);
  });
  const { desk } = await signedIn(t);
  assert.ok((await desk.snapshot('alpha', 'settings')).ok);
  const pending = desk.guestStatus(guest.id);
  await started.promise;
  assert.ok((await desk.snapshot('alpha', 'settings')).ok);
  assert.ok((await desk.cancelDialogReads()).ok);
  assert.deepEqual(await pending, { ok: true, value: undefined });
  await closed.promise;
});

test('switching nodes closes the pending page socket while the submitted task completes on its original node',
  { timeout: 10000 }, async t => {
    const pending = Promise.withResolvers(), closed = Promise.withResolvers();
    const monitor = Promise.withResolvers(), notified = Promise.withResolvers();
    const upid = 'UPID:alpha:fixture:vmstart:101:';
    let statusReads = 0;
    await loopback(t, (path, reply, res, req) => {
      if (path === '/cluster/resources') return reply([...nodes, guest]);
      if (path === '/version') return reply({ version: '9.0' });
      if (path === '/nodes/alpha/qemu/101/status/current') return reply({ status: 'stopped' });
      if (path === '/nodes/alpha/qemu/101/status/start' && req.method === 'POST') return reply(upid);
      if (path === '/nodes/alpha/tasks/' + encodeURIComponent(upid) + '/status') {
        statusReads++;
        monitor.resolve(() => reply({ status: 'stopped', exitstatus: 'OK' }));
        return;
      }
      if (path === '/nodes/alpha/tasks?limit=100&source=all') {
        res.once('close', closed.resolve);
        res.writeHead(200);
        res.write('{"data":[');
        pending.resolve();
        return;
      }
      if (path === '/nodes/beta/tasks?limit=100&source=all') return reply([]);
      reply(null, 404);
    });
    const { desk, window, trays } = await signedIn(t);
    t.mock.method(trays[0].constructor.prototype, 'displayBalloon', notified.resolve);
    assert.ok((await desk.snapshot('alpha', 'settings')).ok);
    assert.deepEqual((await desk.power(guest.id, 'start')).value, { node: 'alpha', upid });
    const old = desk.snapshot('alpha', 'tasks');
    await pending.promise;
    const finishTask = await monitor.promise;
    const current = await desk.snapshot('beta', 'tasks');
    assert.equal(current.value.node.node, 'beta');
    await closed.promise;
    assert.equal((await old).ok, false);
    assert.equal((await desk.setGuestFavorite(guest.id, true)).ok, false);
    window.hide();
    finishTask();
    assert.equal((await notified.promise).title, 'Operation completed');
    assert.equal(statusReads, 1);
  });
