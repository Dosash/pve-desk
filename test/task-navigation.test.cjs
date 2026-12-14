'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

function navigation() {
  const opened = [];
  const dialog = Object.assign(new EventTarget(), {
    open: false,
    querySelector(selector) { return selector === 'form' && this.form; },
    close() { this.open = false; this.form = null; this.dispatchEvent(new Event('close')); },
  });
  let click;
  const ui = vm.createContext({
    dialog, state: { username: 'operator@pve' }, generation: 1,
    window: { desk: { onTaskNotification(callback) { click = callback; } } },
  });
  vm.runInContext(readFileSync(require.resolve('../app/ui/task-log.js'), 'utf8'), ui);
  ui.taskDetail = (node, upid) => {
    opened.push([node, upid]);
    dialog.open = true;
    dialog.form = null;
  };
  return { ui, dialog, opened, click };
}

test('notification opens immediately outside forms and ignores signed-out clicks', () => {
  const { ui, dialog, opened, click } = navigation();
  click('alpha', 'UPID:alpha:1');
  assert.equal(dialog.open, true);
  click('beta', 'UPID:beta:2');
  ui.state.username = '';
  click('beta', 'UPID:beta:3');
  assert.deepEqual(opened, [['alpha', 'UPID:alpha:1'], ['beta', 'UPID:beta:2']]);
});

test('clicks preserve the draft and open distinct logs in order after the form workflow closes', () => {
  const { dialog, opened, click } = navigation();
  dialog.open = true;
  const draft = dialog.form = { hostname: 'demo' };
  click('alpha', 'UPID:alpha:1');
  click('alpha', 'UPID:alpha:1');
  assert.equal(dialog.form, draft);
  dialog.form = null; // Container creation now shows its own operation log.
  click('beta', 'UPID:beta:2');
  assert.deepEqual(opened, []);
  dialog.close();
  assert.deepEqual(opened, [['alpha', 'UPID:alpha:1']]);
  dialog.close();
  dialog.close();
  assert.deepEqual(opened, [['alpha', 'UPID:alpha:1'], ['beta', 'UPID:beta:2']]);
});

test('an old close event cannot interrupt a new form or reopen logs across sessions', () => {
  const { ui, dialog, opened, click } = navigation();
  dialog.open = true;
  dialog.form = { note: 'draft' };
  click('alpha', 'UPID:alpha:1');
  ui.generation++; // The same account has signed back in before the queued close event.
  dialog.form = { address: 'demo.example.org' };
  click('beta', 'UPID:beta:2');
  dialog.dispatchEvent(new Event('close'));
  assert.deepEqual(opened, []);
  dialog.close();
  assert.deepEqual(opened, [['beta', 'UPID:beta:2']]);
});
