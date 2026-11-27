'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const { Readable } = require('node:stream');
const test = require('node:test');
const { latestVmBackup } = require('../app/proxmox.cjs');
const { latestBackupAttempt } = require('../app/backup-attempt.cjs');

const guest = { node: 'demo', type: 'qemu', vmid: 101 };

function fixture(t, respond) {
  t.mock.method(https, 'request', (url, options, callback) => {
    assert.equal(options.method, 'GET');
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = () => {
      const { data, status = 200 } = respond(new URL(url));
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
