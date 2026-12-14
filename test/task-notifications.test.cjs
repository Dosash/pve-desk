const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { setImmediate: flush } = require('node:timers/promises');
const { createTaskMonitor, createTaskBalloons, taskNotification } = require('../app/task-notifications.cjs');
const ru = require('../app/i18n/ru.json');

const task = { node: 'demo', upid: 'UPID:demo:test:1' };

// Run the actual journal with a fake IPC response and a dialog that records its HTML.
function openJournal(read) {
  const log = { textContent: '', append(text) { this.textContent += text; } };
  const dialog = {
    addEventListener() {}, querySelector: () => null, cloneNode: () => ({}),
    showModal() { this.open = true; },
  };
  const context = vm.createContext({
    window: {
      desk: {
        onTaskNotification() {}, getLanguage: () => new Promise(() => {}),
        task: async (node, upid, cursor) => ({ ok: true, value: read(cursor) }),
      },
      morphdom: (element, next) => { element.innerHTML = next.innerHTML; },
    },
    document: {
      addEventListener() {}, createTextNode: text => text,
      querySelector: selector => selector === '#operation-log' ? log : dialog,
    },
    i18n: { language: 'ru' }, tr: key => ru[key] || key,
    performance: { now: () => 0 }, setTimeout, clearTimeout,
  });
  for (const script of ['../app/task-result.js', '../app/ui/lists.js', '../app/ui/task-log.js', '../app/ui/renderer.js']) {
    vm.runInContext(readFileSync(require.resolve(script), 'utf8'), context);
  }
  const list = vm.runInContext(`(row) => {
    state.data = { tasks: [row], unavailable: [] };
    return taskPage();
  }`, context);
  return { dialog, log, list, open: () => context.taskDetail(task.node, task.upid) };
}

for (const [exitstatus, state, journalText, title, iconType] of [
  ['OK', 'success', 'Успешно', 'Операция завершена', 'info'],
  ['WARNINGS: 1', 'warning', 'С предупреждениями', 'Операция завершена с предупреждениями', 'warning'],
  ['disk full', 'error', 'Ошибка', 'Операция завершилась ошибкой', 'error'],
  [undefined, 'unknown', 'Результат неизвестен', 'Результат неизвестен', 'info'],
]) {
  test(`journal and notifications agree on ${state} and stop polling`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const status = exitstatus ? { status: 'stopped', exitstatus } : { status: 'stopped' };
    let monitorReads = 0;
    let journalReads = 0;
    const results = [];
    const monitor = createTaskMonitor(async () => {
      monitorReads++;
      return status;
    }, (_, result) => results.push(result));
    const journal = openJournal(() => {
      journalReads++;
      return { status, log: [], more: false };
    });
    const table = journal.list({ ...task, status: exitstatus, starttime: 1, endtime: 2 }).split('<tbody>')[1];
    assert.ok(table.includes(journalText));
    await journal.open();
    assert.ok(journal.dialog.innerHTML.includes(journalText));
    if (exitstatus && state !== 'success') assert.ok(journal.dialog.innerHTML.includes(exitstatus));
    monitor.track(task);
    for (let tick = 0; tick < 30; tick++) {
      t.mock.timers.tick(2000);
      await flush();
    }
    assert.equal(monitorReads, exitstatus ? 1 : 4);
    assert.equal(journalReads, exitstatus ? 1 : 4);
    assert.deepEqual(results, [state]);
    const notification = taskNotification(results[0], 'all');
    assert.deepEqual([ru[notification.title], notification.iconType], [title, iconType]);
    assert.equal(taskNotification(state, 'errors'), state === 'error' ? notification : null);
    assert.equal(taskNotification(state, 'off'), null);
  });
}

test('a delayed warning updates the open log after pagination and notifies once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const missing = { status: 'stopped' };
  const warning = { status: 'stopped', exitstatus: 'WARNINGS: 1' };
  const cursors = [];
  const journal = openJournal(cursor => {
    cursors.push(cursor);
    if (cursor === 0) return { status: missing, log: [{ t: 'Page one' }], more: true };
    if (cursor === 1) return { status: missing, log: [{ t: 'Page two' }], more: false };
    return { status: warning, log: [], more: false };
  });
  let reads = 0;
  const results = [];
  const monitor = createTaskMonitor(async () => ++reads === 1 ? missing : warning, (_, result) => results.push(result));
  monitor.track(task);
  await journal.open();
  t.mock.timers.tick(50); // Read the next log page before waiting for the exit status.
  await flush();
  assert.deepEqual(cursors, [0, 1]);
  assert.equal(journal.log.textContent, 'Page one\nPage two');
  assert.ok(journal.dialog.innerHTML.includes('Результат неизвестен'));
  t.mock.timers.tick(2000);
  await flush();
  assert.deepEqual(results, []);
  assert.ok(journal.dialog.innerHTML.includes('С предупреждениями · WARNINGS: 1'));
  for (let tick = 0; tick < 30; tick++) {
    t.mock.timers.tick(2000);
    await flush();
  }
  assert.deepEqual(cursors, [0, 1, 2]);
  assert.equal(reads, 2);
  assert.deepEqual(results, ['warning']);
});

test('watches a submitted task once, retries a network failure and reports its final result', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const results = [];
  const failures = [];
  let reads = 0;
  const monitor = createTaskMonitor(async () => {
    ++reads;
    if (reads === 1) throw new Error('Disconnected');
    return reads === 2 ? { status: 'running' } : { status: 'stopped', exitstatus: 'error' };
  }, (...result) => results.push(result), error => failures.push(error.message));
  monitor.track(task);
  monitor.track(task);
  for (const delay of [2000, 4000, 2000, 30000]) {
    t.mock.timers.tick(delay);
    await flush();
  }
  assert.equal(reads, 3);
  assert.deepEqual(results, [[task, 'error']]);
  assert.deepEqual(failures, ['Disconnected']);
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
  assert.deepEqual(results, [[newTask, 'success']]);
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
