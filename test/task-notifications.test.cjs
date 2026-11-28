const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setImmediate: flush } = require('node:timers/promises');
const { createTaskMonitor, createTaskBalloons } = require('../app/task-notifications.cjs');

const task = { node: 'demo', upid: 'UPID:demo:test:1' };

test('watches a submitted task once, retries a network failure and reports its final result', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const results = [];
  let reads = 0;
  const monitor = createTaskMonitor(async () => {
    ++reads;
    if (reads === 1) throw new Error('Disconnected');
    return reads === 2 ? { status: 'running' } : { status: 'stopped', exitstatus: 'error' };
  }, (...result) => results.push(result));
  monitor.track(task);
  monitor.track(task);
  for (const delay of [2000, 4000, 2000, 30000]) {
    t.mock.timers.tick(delay);
    await flush();
  }
  assert.equal(reads, 3);
  assert.deepEqual(results, [[task, false]]);
});

test('an old response cannot notify or cancel a watch in a new session', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish;
  const results = [];
  const monitor = createTaskMonitor(() => new Promise((resolve) => { finish = resolve; }),
    (...result) => results.push(result));
  monitor.track(task);
  t.mock.timers.tick(2000);
  monitor.clear();
  const newTask = { ...task, generation: 2 };
  monitor.track(newTask);
  finish({ status: 'stopped', exitstatus: 'error' });
  await flush();
  t.mock.timers.tick(2000);
  finish({ status: 'stopped', exitstatus: 'OK' });
  await flush();
  assert.deepEqual(results, [[newTask, true]]);
});

test('concurrent Windows balloons open their own UPIDs and expire with the session', () => {
  const trays = [];
  const selected = [];
  const balloons = createTaskBalloons(() => {
    const tray = Object.assign(new EventEmitter(), {
      setToolTip() {}, displayBalloon(options) { this.options = options; }, destroy() { this.closed = true; },
    });
    trays.push(tray);
    return tray;
  }, (item) => selected.push(item.upid));
  const other = { node: 'demo', upid: 'UPID:demo:test:2' };
  for (const item of [task, other, task]) balloons.show(item, { title: 'Operation failed', content: item.upid });
  trays[1].emit('balloon-click');
  trays[0].emit('balloon-click');
  trays[1].emit('click');
  balloons.clear();
  trays[2].emit('balloon-click');
  assert.deepEqual(selected, [other.upid, task.upid]);
  assert.ok(trays.every((tray) => tray.closed && tray.options.respectQuietTime));
});
