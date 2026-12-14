'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

function chartUI() {
  const overlay = { cloneNode: () => ({}) };
  const control = {
    id: 'chart-cursor', parentElement: overlay, dataset: {},
    getAttribute: name => overlay.innerHTML.match(new RegExp(name + '="(.*?)"'))?.[1],
    getBoundingClientRect: () => ({ left: 20, width: 600 }),
  };
  const events = {};
  const context = vm.createContext({
    document: {
      querySelector: key => key === '#chart-cursor' ? control : { addEventListener() {} },
      addEventListener(name, fn) { (events[name] ??= []).push(fn); },
    },
    window: {
      desk: { getLanguage: () => new Promise(() => {}) },
      morphdom(element, next) { element.innerHTML = next.innerHTML; },
    },
    tr: key => key, i18n: { language: 'en' },
  });
  vm.runInContext(readFileSync(require.resolve('../app/ui/renderer.js'), 'utf8'), context);
  const render = vm.runInContext('d => { state.data = d; recordSample(d); return chart(); }', context);
  function result() {
    control.dataset = Object.fromEntries([...overlay.innerHTML.matchAll(/data-(time|x)="([^"]+)"/g)]
      .map(([, key, value]) => [key, value]));
    return overlay.innerHTML;
  }
  return {
    update(time, history, status, node = 'demo') {
      overlay.innerHTML = render({ updated: time * 1000, node: { node }, history, status });
      return result();
    },
    send(type, props) {
      for (const fn of events[type]) fn({ type, target: control, preventDefault() {}, ...props });
      return result();
    },
  };
}

test('the chart keeps gaps in the paths and reports only measured values', () => {
  const ui = chartUI();
  const history = [{ time: 1800, cpu: 0, memused: 32 }, { time: 1860 }, { time: 1920, memused: 3, memtotal: 4 }];
  const chart = ui.update(3600, history, { cpu: 0.125 });
  assert.match(chart, /class="series-cpu" d="M300.00,105.00 M600.00,92.50"/);
  assert.match(chart, /aria-valuemax="2"/);
  assert.match(ui.send('pointermove', { clientX: 321 }), /CPU 0 %, RAM —/);
  assert.match(ui.send('pointermove', { clientX: 340 }), /CPU —, RAM 75 %/);
  assert.doesNotMatch(ui.send('pointermove', { clientX: 500 }), /chart-reading/);
  assert.match(ui.send('pointermove', { clientX: 620 }), /CPU 12.5 %, RAM —/);
  assert.match(ui.update(3601, history, { cpu: 0.2 }), /CPU 20 %, RAM —/);
  assert.doesNotMatch(ui.send('pointerout'), /chart-reading/);
});

test('keyboard inspection stays on a sample through refresh and clamps at both ends', () => {
  const ui = chartUI();
  const history = [{ time: 3200, cpu: 0.5 }, { time: 3260, cpu: 0.25 }];
  ui.update(3600, history, { cpu: 0.1 });
  assert.match(ui.send('focusin'), /data-time="3600"/);
  const key = name => ui.send('keydown', { key: name });
  assert.match(key('ArrowLeft'), /data-time="3260"/);
  assert.match(ui.update(3601, history, { cpu: 0.2 }), /data-time="3260"/);
  assert.match(key('Home'), /data-time="3200"/);
  assert.match(key('ArrowDown'), /data-time="3200"/);
  assert.match(key('ArrowRight'), /data-time="3260"/);
  assert.match(key('End'), /data-time="3601"/);
  assert.match(key('ArrowUp'), /data-time="3601"/);
  assert.doesNotMatch(key('Escape'), /chart-reading/);
});

test('expired or missing measurements do not create a selectable series', () => {
  const ui = chartUI();
  ui.update(3600, [], { cpu: 0.1 });
  ui.update(3601, [], { cpu: 0.2 });
  const empty = ui.update(3900, [{ time: 3500, memused: 5 }, { time: 3560, memtotal: 0, memused: 2 }]);
  assert.match(empty, /Usage history is unavailable/);
  assert.doesNotMatch(empty, /chart-cursor/);
});
