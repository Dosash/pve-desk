'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

function lists(data) {
  const ui = vm.createContext({
    document: { addEventListener() {}, querySelector: () => ({ addEventListener() {} }) },
    window: { desk: { getLanguage: () => new Promise(() => {}), onTaskNotification() {} } },
    i18n: { language: 'en' },
    tr: (key, values) => key.replace(/\{(\w+)\}/g, (_, field) => values[field]),
  });
  for (const script of ['task-result', 'ui/create-container', 'ui/lists', 'ui/task-log', 'ui/renderer']) {
    vm.runInContext(readFileSync(require.resolve('../app/' + script + '.js'), 'utf8'), ui);
  }
  const render = vm.runInContext(`(data, page, options) => {
    state.page = page;
    state.data = { node: { status: 'online' }, unavailable: [], ...data };
    Object.assign(listState(), options);
    return { guests: guestPage, tasks: taskPage, backups: backupPage }[page]();
  }`, ui);
  return (page, options = {}) => {
    const html = render(data, page, options);
    const ids = Array.from(html.matchAll(/<tr data-(?:task|guest|backup)="([^"]+)"/g), match => match[1]);
    return { html, ids };
  };
}

const resources = [
  { id: 'qemu/112', vmid: 112, name: 'web-10', type: 'qemu', status: 'running', cpu: '0.5', mem: 1024, tags: 'lab;web' },
  { id: 'lxc/101', vmid: 101, name: 'web-2', type: 'lxc', status: 'running', cpu: 0.5, mem: 4096 },
  { id: 'lxc/103', vmid: 103, name: 'Cache', type: 'lxc', status: 'stopped', cpu: 0, mem: 0 },
  { id: 'qemu/104', vmid: 104, type: 'qemu', status: 'suspended', cpu: null },
];

test('guest sorting compares numbers and natural names, breaks ties by ID and puts missing samples last', () => {
  const render = lists({ resources });
  const result = values => render('guests', values).ids;
  assert.deepEqual(result({}), ['lxc/101', 'lxc/103', 'qemu/104', 'qemu/112']);
  assert.deepEqual(result({ sort: 'name' }), ['lxc/103', 'qemu/104', 'lxc/101', 'qemu/112']);
  assert.deepEqual(result({ sort: 'cpu' }), ['lxc/103', 'lxc/101', 'qemu/112', 'qemu/104']);
  const { ids, html } = render('guests', { descending: true });
  assert.deepEqual(ids, ['lxc/101', 'qemu/112', 'lxc/103', 'qemu/104']);
  assert.match(html, /aria-sort="descending"><button type="button" data-sort="cpu"/);
  assert.deepEqual(result({ sort: 'mem' }), ['lxc/101', 'qemu/112', 'lxc/103', 'qemu/104']);
  assert.equal(resources[0].vmid, 112);
});

test('a guest with no memory limit shows its usage without a misleading full bar', () => {
  const guest = { ...resources[0] };
  const render = lists({ resources: [guest] });
  const memory = () => render('guests').html.split('guest-load ram')[1].split('</td>')[0];
  assert.match(memory(), /1 KiB/);
  assert.doesNotMatch(memory(), /width:/);
  guest.maxmem = 4096;
  assert.match(memory(), /width:25%/);
});

test('guest filters combine state, type, tag and favorites, and follow new samples', () => {
  const data = { resources, favorites: ['qemu/112'] };
  const render = lists(data);
  assert.deepEqual(render('guests', { status: 'paused' }).ids, ['qemu/104']);
  const options = { query: ' LAB ', filter: 'qemu', status: 'running', pinned: true };
  assert.deepEqual(render('guests', options).ids, ['qemu/112']);
  data.favorites = [];
  assert.match(render('guests').html, /No results/);
  data.resources = [];
  assert.match(render('guests').html, /This node has no virtual machines/);
});

test('task search matches translated operation, raw type, ID and user while duration uses the last sample', () => {
  const data = { updated: 5000000, tasks: [
    { type: 'qmstart', upid: 'task-a', id: 101, user: 'reader@pve', starttime: 1, endtime: 70, status: 'OK' },
    { type: 'vzdump', upid: 'task-b', id: 102, user: 'demo@pam', starttime: 119, status: 'running' },
    { type: 'vzdump', upid: 'task-c', id: 103, user: 'reader@pve', starttime: 120, endtime: 110, status: 'failed' },
  ] };
  const render = lists(data);
  const completed = render('tasks', { query: 'start VM 101' });
  assert.deepEqual(completed.ids, ['task-a']);
  assert.match(completed.html, /00:01:09/);
  assert.deepEqual(render('tasks', { query: 'vzdump' }).ids, ['task-b', 'task-c']);
  assert.deepEqual(render('tasks', { query: 'READer', filter: 'error' }).ids, ['task-c']);
  const running = render('tasks', { query: '102', filter: 'running' });
  assert.deepEqual(running.ids, ['task-b']);
  assert.match(running.html, /01:21:21/);
  data.tasks[1].status = 'OK';
  assert.deepEqual(render('tasks').ids, []);
  data.unavailable = ['tasks'];
  assert.match(render('tasks').html, /Could not load the task log/);
});

test('backup search distinguishes an inaccessible archive from a confirmed absence and keeps searches local to each page', () => {
  const backups = {
    archives: { 'qemu/112': { ctime: 120, storage: 'demo-store' } },
    attempts: { 'qemu/112': { state: 'error', starttime: 150, node: 'alpha', upid: 'example', detail: 'A < B' } },
    storageIssues: [{ storage: 'offsite', reason: 'forbidden' }],
  };
  const render = lists({ resources, backups });
  render('guests', { query: 'Cache' });
  assert.deepEqual(render('backups', { filter: 'missing' }).ids, []);
  assert.deepEqual(render('backups', { filter: 'unavailable' }).ids, ['lxc/101', 'lxc/103', 'qemu/104']);
  const failed = render('backups', { filter: 'error', query: 'WEB' });
  assert.deepEqual(failed.ids, ['qemu/112']);
  assert.match(failed.html, /A &lt; B/);
  assert.match(failed.html, /No access to storage offsite/);
  backups.storageIssues = [];
  assert.deepEqual(render('backups', { filter: 'missing' }).ids, ['lxc/101']);
  assert.deepEqual(render('backups', { filter: 'unavailable' }).ids, []);
  assert.deepEqual(render('guests').ids, ['lxc/103']);
});
