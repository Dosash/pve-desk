const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { normalizeOrigin } = require('./proxmox.cjs');
const { supported, tr } = require('./language.cjs');

const file = path.join(app.getPath('userData'), 'connections.json');
const closeActions = ['ask', 'tray', 'quit'];
let prefs = { servers: [], selected: null, closeAction: 'ask', language: null };

function load() {
  try {
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(stored.servers) || !stored.servers.every((s) =>
      normalizeOrigin(s.origin) === s.origin && /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(s.fingerprint)))
      throw new Error(tr('Invalid server list.'));
    prefs = {
      servers: stored.servers,
      selected: stored.servers.find((s) => s.origin === stored.selected)?.origin ?? stored.servers[0]?.origin ?? null,
      closeAction: closeActions.includes(stored.closeAction) ? stored.closeAction : 'ask',
      language: supported(stored.language) ? stored.language : null,
    };
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(tr('Could not read settings.') + ' ' + error.message);
  }
}

function save(changes) {
  const next = { ...prefs, ...changes };
  fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  prefs = next;
}

module.exports = {
  load, save, closeActions,
  get current() { return prefs; },
  get server() { return prefs.servers.find((s) => s.origin === prefs.selected); },
};
