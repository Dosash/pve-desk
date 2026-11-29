const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { normalizeOrigin } = require('./proxmox.cjs');
const { supported, tr } = require('./language.cjs');

const closeActions = ['ask', 'tray', 'quit'];
const taskNotificationModes = ['errors', 'all', 'off'];

function emptyPreferences() {
  return { servers: [], selected: null, closeAction: 'ask', taskNotifications: 'errors', language: null };
}

function parsePreferences(raw) {
  const stored = JSON.parse(raw);
  if (!Array.isArray(stored?.servers) || !stored.servers.every((s) =>
    typeof s?.origin === 'string' && normalizeOrigin(s.origin) === s.origin &&
    typeof s.fingerprint === 'string' && /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(s.fingerprint))) {
    throw new Error(tr('Invalid server list.'));
  }
  return {
    servers: stored.servers,
    selected: stored.servers.find((s) => s.origin === stored.selected)?.origin ?? stored.servers[0]?.origin ?? null,
    closeAction: closeActions.includes(stored.closeAction) ? stored.closeAction : 'ask',
    taskNotifications: taskNotificationModes.includes(stored.taskNotifications) ? stored.taskNotifications : 'errors',
    language: supported(stored.language) ? stored.language : null,
  };
}

function preparePortableProfile(profile) {
  fs.mkdirSync(profile, { recursive: true });
  const probe = path.join(profile, '.write-test-' + randomUUID());
  const fd = fs.openSync(probe, 'wx', 0o600);
  try {
    fs.writeSync(fd, '1');
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(probe);
  }
}

class Preferences {
  constructor(profile) {
    this.file = path.join(profile, 'connections.json');
    this.current = emptyPreferences();
  }

  get server() {
    return this.current.servers.find((s) => s.origin === this.current.selected);
  }

  load(confirmRecovery) {
    let raw;
    try {
      raw = fs.readFileSync(this.file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return true;
      throw new Error(tr('Could not read settings.') + ' ' + error.message, { cause: error });
    }

    try {
      this.current = parsePreferences(raw);
    } catch {
      const backup = this.file + '.' + randomUUID() + '.bak';
      if (!confirmRecovery(backup)) return false;
      fs.renameSync(this.file, backup);
      this.current = emptyPreferences();
    }
    return true;
  }

  save(changes) {
    const next = { ...this.current, ...changes };
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(this.file + '.tmp', this.file);
    this.current = next;
  }

  favoriteGuests(username) {
    const groups = this.server?.favorites;
    const ids = groups && Object.hasOwn(groups, username) ? groups[username] : [];
    return Array.isArray(ids) ? ids : [];
  }

  setGuestFavorite(username, id, pinned) {
    const ids = new Set(this.favoriteGuests(username));
    if (pinned) ids.add(id);
    else ids.delete(id);
    const favorites = [...ids];
    this.save({ servers: this.current.servers.map((server) => server.origin === this.current.selected
      ? { ...server, favorites: { ...server.favorites, [username]: favorites } } : server) });
    return favorites;
  }
}

module.exports = { Preferences, preparePortableProfile, closeActions, taskNotificationModes };
