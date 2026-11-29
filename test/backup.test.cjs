'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const { Readable } = require('node:stream');
const test = require('node:test');
const api = require('../app/proxmox.cjs');
const { latestVmBackup } = api;
const { latestBackupAttempt, nodeBackupSummary } = require('../app/backup-attempt.cjs');
const { mainFixture } = require('../test-support/main.cjs');

const guest = { node: 'demo', type: 'qemu', vmid: 101 };

function fixture(t, respond) {
  t.mock.method(https, 'request', (url, options, callback) => {
    assert.equal(options.method, 'GET');
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = async () => {
      let reply;
      try { reply = await respond(new URL(url)); }
      catch (error) { req.emit('error', error); return; }
      const { data, status = 200 } = reply;
      const response = Readable.from([JSON.stringify({ data })]);
      response.statusCode = status;
      callback(response);
    };
    return req;
  });
  return { server: { origin: 'https://example.invalid' }, ticket: 'fixture' };
}

test('the newest available VM archive survives an unreadable store and ignores other guests', async (t) => {
  const session = fixture(t, (url) => {
    assert.equal(url.searchParams.get('content'), 'backup');
    if (url.pathname.endsWith('/storage')) {
      return { data: ['local', 'pbs', 'restricted'].map(storage => ({ storage, active: 1 })) };
    }
    assert.equal(url.searchParams.get('vmid'), '101');
    if (url.pathname.endsWith('/restricted/content')) return { status: 403 };
    if (url.pathname.endsWith('/local/content')) {
      return { data: [{ vmid: 101, volid: 'local:backup/vzdump-qemu-101-demo.vma.zst', ctime: 100 }] };
    }
    return { data: [
      { vmid: 101, format: 'pbs-vm', ctime: 200 },
      { vmid: 101, format: 'pbs-ct', ctime: 300 },
      { vmid: 102, format: 'pbs-vm', ctime: 400 },
    ] };
  });
  assert.deepEqual(await latestVmBackup(session, guest), { latest: { ctime: 200, storage: 'pbs' }, incomplete: true });
});

test('an empty backup store and an expired login have distinct outcomes', async (t) => {
  let status = 200;
  const session = fixture(t, url => url.pathname.endsWith('/storage')
    ? { data: [{ storage: 'local', active: 1 }] }
    : { data: [], status });
  assert.deepEqual(await latestVmBackup(session, guest), { latest: null, incomplete: false });
  status = 401;
  await assert.rejects(latestVmBackup(session, guest), { status: 401 });
});

test('a batch job reports each guest separately across log pages', async (t) => {
  const lines = [
    'INFO: Starting Backup of VM 102 (qemu)', 'INFO: Finished Backup of VM 102 (00:00:43)',
    'INFO: Starting Backup of VM 103 (qemu)', 'WARN: guest agent timed out', 'INFO: Finished Backup of VM 103 (00:00:45)',
    'INFO: Starting Backup of VM 101 (qemu)', ...Array(1000).fill('INFO: copying'),
    'ERROR: Backup of VM 101 failed - No space left on device',
    'INFO: Starting Backup of VM 104 (lxc)', 'INFO: Finished Backup of VM 104 (00:00:10)',
  ];
  const task = { node: 'demo', type: 'vzdump', id: '', upid: 'batch', status: 'job errors', starttime: 100, endtime: 200 };
  const session = fixture(t, url => {
    if (url.pathname.endsWith('/tasks')) {
      assert.equal(url.searchParams.get('typefilter'), 'vzdump');
      assert.equal(url.searchParams.get('source'), 'all');
      return { data: [task] };
    }
    const start = Number(url.searchParams.get('start'));
    return { data: lines.slice(start, start + Number(url.searchParams.get('limit'))).map(t => ({ t })) };
  });
  const read = vmid => latestBackupAttempt(session, { ...guest, vmid });
  const failed = await read(101);
  assert.equal(failed.state, 'error');
  assert.equal(failed.detail, 'No space left on device');
  assert.equal((await read(102)).state, 'success');
  assert.equal((await read(103)).state, 'warning');
  assert.equal(await read(104), null);
  assert.equal(await read(999), null);
});

test('a running single-VM attempt can finish with an error even when its log is unavailable', async (t) => {
  const task = { node: 'demo', type: 'vzdump', id: '101', upid: 'single', starttime: 100, status: 'RUNNING' };
  const session = fixture(t, url => url.pathname.endsWith('/tasks') ? { data: [task] } : { status: 403 });
  assert.equal((await latestBackupAttempt(session, guest)).state, 'running');
  task.endtime = 110;
  task.status = 'storage unavailable';
  const failed = await latestBackupAttempt(session, guest);
  assert.equal(failed.state, 'error');
  assert.equal(failed.detail, 'storage unavailable');
});

test('the node summary reads each store and batch log once for both guest types', async (t) => {
  const seen = new Set();
  const session = fixture(t, url => {
    assert.equal(seen.has(url.href), false);
    seen.add(url.href);
    if (url.pathname.endsWith('/storage')) return { data: [
      { storage: 'local', active: 1 }, { storage: 'pbs', active: 1 },
      { storage: 'restricted', active: 1 }, { storage: 'offline', active: 0 },
    ] };
    if (url.pathname.endsWith('/content')) assert.equal(url.searchParams.has('vmid'), false);
    if (url.pathname.endsWith('/restricted/content')) return { status: 403 };
    if (url.pathname.endsWith('/local/content')) return { data: [
      { vmid: 102, volid: 'local:backup/vzdump-lxc-102-demo.tar.zst', ctime: 120 },
      { vmid: 102, format: 'pbs-vm', ctime: 200 },
    ] };
    if (url.pathname.endsWith('/pbs/content')) return { data: [
      { vmid: 101, format: 'pbs-vm', ctime: 100 }, { vmid: 102, format: 'pbs-ct', ctime: 110 },
    ] };
    if (url.pathname.endsWith('/tasks')) return { data: [
      { type: 'vzdump', id: '', upid: 'group', status: 'job errors', starttime: 300, endtime: 310 },
    ] };
    assert.ok(url.pathname.endsWith('/group/log'));
    return { data: [
      'INFO: Starting Backup of VM 101 (qemu)', 'ERROR: Backup of VM 101 failed - Disk full',
      'INFO: Starting Backup of VM 102 (lxc)', 'INFO: Finished Backup of VM 102 (00:00:05)',
    ].map(t => ({ t })) };
  });
  const summary = await nodeBackupSummary(session, 'demo', [guest,
    { node: 'demo', type: 'lxc', vmid: 102 }, { node: 'other', type: 'qemu', vmid: 400 }]);
  assert.deepEqual(summary.archives, {
    'lxc/102': { ctime: 120, storage: 'local' }, 'qemu/101': { ctime: 100, storage: 'pbs' },
  });
  assert.deepEqual(summary.storageIssues, [{ storage: 'offline', reason: 'offline' }, { storage: 'restricted', reason: 'forbidden' }]);
  assert.equal(summary.attempts['qemu/101'].state, 'error');
  assert.equal(summary.attempts['qemu/101'].detail, 'Disk full');
  assert.equal(summary.attempts['lxc/102'].state, 'success');
  assert.equal(summary.attempts['lxc/102'].upid, 'group');
  assert.equal(summary.taskIssue, null);
});

test('partial history preserves known newer attempts without assigning an older one to another guest', async (t) => {
  const session = fixture(t, url => {
    if (url.pathname.endsWith('/storage')) return { status: 403 };
    if (url.pathname.endsWith('/tasks')) return { data: [
      { type: 'vzdump', id: '101', upid: 'single', status: 'OK', starttime: 300, endtime: 330 },
      { type: 'vzdump', id: '', upid: 'hidden-batch', starttime: 200, endtime: 220 },
      { type: 'vzdump', id: '102', upid: 'old', status: 'OK', starttime: 100, endtime: 105 },
    ] };
    if (url.pathname.endsWith('/single/log')) return { data: [] };
    assert.ok(url.pathname.endsWith('/hidden-batch/log'));
    return { status: 403 };
  });
  const data = await nodeBackupSummary(session, 'demo', [guest, { ...guest, vmid: 102 }]);
  assert.equal(data.taskIssue, 'forbidden');
  assert.deepEqual(data.storageIssues, [{ reason: 'listForbidden' }]);
  assert.deepEqual(Object.keys(data.attempts), ['qemu/101']);
  assert.equal(data.attempts['qemu/101'].state, 'success');
});

test('a summary with no visible storage, no guests, or expired credentials has distinct outcomes', async (t) => {
  let code = 200;
  const session = fixture(t, url => url.pathname.endsWith('/storage') ? { data: [], status: code } : { data: [] });
  assert.deepEqual((await nodeBackupSummary(session, 'demo', [guest])).storageIssues, [{ reason: 'noStores' }]);
  code = 401;
  await assert.rejects(nodeBackupSummary(session, 'demo', [guest]), { status: 401 });
  assert.deepEqual(await nodeBackupSummary(session, 'elsewhere', [guest]), {
    archives: {}, storageIssues: [], attempts: {}, taskIssue: null,
  });
});

test('leaving the backup summary stops paging a large log without caching an incomplete result', async (t) => {
  const controller = new AbortController();
  let interrupt = true;
  const starts = [];
  const session = fixture(t, url => {
    if (url.pathname.endsWith('/storage')) return { data: [] };
    if (url.pathname.endsWith('/tasks')) return { data: [
      { type: 'vzdump', id: '', upid: 'batch', starttime: 100, endtime: 110 },
    ] };
    const start = Number(url.searchParams.get('start'));
    starts.push(start);
    if (start === 0) {
      if (interrupt) controller.abort();
      return { data: Array(1000).fill({ t: 'INFO: copying' }) };
    }
    return { data: ['INFO: Starting Backup of VM 101 (qemu)', 'INFO: Finished Backup of VM 101 (00:00:05)'].map(t => ({ t })) };
  });
  await assert.rejects(nodeBackupSummary(session, 'demo', [guest], controller.signal), { name: 'AbortError' });
  assert.deepEqual(starts, [0]);
  interrupt = false;
  const summary = await nodeBackupSummary(session, 'demo', [guest]);
  assert.deepEqual(starts, [0, 0, 1000]);
  assert.equal(summary.attempts['qemu/101'].state, 'success');
});

test('hiding the VM dialog stops its pending log and archive reads until the window returns', { timeout: 10000 }, async t => {
  const firstPage = Promise.withResolvers(), firstStores = Promise.withResolvers();
  const logStarted = Promise.withResolvers(), storesStarted = Promise.withResolvers();
  const pages = [], contents = [];
  let stores = 0;
  const task = { type: 'vzdump', id: '', upid: 'group', status: 'OK', starttime: 100, endtime: 110 };
  const page = Array(1000).fill({ t: 'INFO: copying' });
  page[0] = { t: 'INFO: Starting Backup of VM 101 (qemu)' };
  const storage = [{ storage: 'demo', active: 1 }];
  fixture(t, async url => {
    if (url.pathname.endsWith('/storage')) {
      if (++stores === 1) { storesStarted.resolve(); await firstStores.promise; }
      return { data: storage };
    }
    if (url.pathname.endsWith('/content')) { contents.push(url.pathname); return { data: [] }; }
    if (url.pathname.endsWith('/tasks')) return { data: [task, { ...task, upid: 'older', starttime: 80 }] };
    const start = Number(url.searchParams.get('start'));
    pages.push([url.pathname.split('/').at(-2), start]);
    if (pages.length === 1) { logStarted.resolve(); await firstPage.promise; }
    return { data: start ? [{ t: 'INFO: Finished Backup of VM 101 (qemu)' }] : page };
  });
  const { desk, window, origins } = await mainFixture(t);
  t.mock.method(api, 'beginLogin', async (server, username) => ({ server, username, ticket: 'fixture', csrf: 'fixture', issued: Date.now() }));
  t.mock.method(api, 'snapshot', async () => ({ resources: [{ ...guest, id: 'qemu/101' }] }));
  assert.ok((await desk.login(origins[0], 'operator', 'fixture')).ok);
  assert.ok((await desk.snapshot('demo', 'guests')).ok);
  const pending = Promise.all([desk.vmBackupAttempt('qemu/101'), desk.latestVmBackup('qemu/101')]);
  await Promise.all([logStarted.promise, storesStarted.promise]);
  window.hide();
  window.show(); // Invalidate the old requests even if both responses arrive after the window returns.
  firstPage.resolve();
  firstStores.resolve();
  for (const reply of await pending) assert.deepEqual(reply, { ok: true, value: undefined });
  assert.deepEqual(pages, [['group', 0]]);
  assert.deepEqual(contents, []);

  // A regular page snapshot while the dialog is visible must allow the VM history to keep paging.
  const retry = desk.vmBackupAttempt('qemu/101');
  await desk.snapshot('demo', 'guests');
  assert.equal((await retry).value.state, 'success');
  assert.ok((await desk.latestVmBackup('qemu/101')).ok);
  assert.deepEqual(pages, [['group', 0], ['group', 0], ['group', 1000]]);
  assert.equal(contents.length, 1);
});
