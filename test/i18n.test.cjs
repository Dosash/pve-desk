const assert = require('node:assert/strict');
const test = require('node:test');
const { checkCatalog, sourceKeys } = require('../scripts/check-i18n.cjs');

test('English keys include conditional calls and late translations of table labels', () => {
  const keys = sourceKeys(`
    const pages = /* i18n-keys */ { overview: ['Overview', 'dashboard'] };
    const labels = /* i18n-keys */ { stale: 'Stale {item}' };
    const notifications = /* i18n-keys */ { ok: { title: 'Done', iconType: 'info' } };
    tr(pages[page][0]); tr(labels[state]); tr(notifications[result].title);
    tr(pinned ? 'Unpin' : 'Pin'); i18n.tr('Details');
    // tr('Old key')
  `, 'example.js');
  assert.deepEqual(keys, new Set(['Overview', 'Stale {item}', 'Done', 'Unpin', 'Pin', 'Details']));
});

test('catalog errors name the locale and English key, allowing reordered placeholders', () => {
  const keys = new Set(['Pin', 'At {time} on {node}']);
  const reordered = { Pin: 'Anheften', 'At {time} on {node}': 'Auf {node} um {time}' };
  assert.deepEqual(checkCatalog('de', reordered, keys), []);
  assert.deepEqual(checkCatalog('de', { 'At {time} on {node}': 'Um {date}', Old: 'Alt' }, keys), [
    'de: missing translation for "Pin"',
    'de: "At {time} on {node}" expects {node, time}, found {date}',
    'de: unused key "Old"',
  ]);
});
