'use strict';

const { nodePath, request } = require('./proxmox.cjs');
const { tr } = require('./language.cjs');

const finishedLogs = new WeakMap();
const recentTaskLimit = 50;

function taskOutcome(task) {
  if (task.status === 'OK') return 'success';
  if (/^WARNINGS:\s*\d+/i.test(task.status)) return 'warning';
  if (!task.endtime && (!task.status || task.status === 'RUNNING')) return 'running';
  if (!task.status || /^(?:unknown|unexpected status|running)$/i.test(task.status)) return 'unknown';
  return 'error';
}

// A batch task has no VMID in its UPID. Its overall exit status can belong to another guest.
async function readGuestOutcomes(session, base, task) {
  let cache = finishedLogs.get(session);
  if (!cache) {
    cache = new Map();
    finishedLogs.set(session, cache);
  }
  if (cache.has(task.upid)) return cache.get(task.upid);

  const guests = new Map();
  const initialState = taskOutcome(task) === 'running' ? 'running' : 'unknown';
  let current;
  const path = base + '/' + encodeURIComponent(task.upid) + '/log?limit=1000&start=';
  for (let start = 0; ; start += 1000) {
    const rows = await request(path + start, session);
    for (const { t } of rows) {
      const begin = /^INFO: Starting Backup of VM (\d+) \((\w+)\)/.exec(t);
      if (begin) {
        current = { type: begin[2], state: initialState, detail: '' };
        guests.set(begin[1], current);
        continue;
      }
      const failed = /^ERROR: Backup of VM (\d+) failed(?: - (.*))?$/.exec(t);
      if (failed) {
        const entry = guests.get(failed[1]) || {};
        guests.set(failed[1], { ...entry, state: 'error', detail: (failed[2] || '').slice(0, 320) });
        current = null;
        continue;
      }
      const finished = /^INFO: Finished Backup of VM (\d+)\b/.exec(t);
      if (finished) {
        const entry = guests.get(finished[1]);
        if (entry) entry.state = entry.detail ? 'warning' : 'success';
        current = null;
        continue;
      }
      if (current && t.startsWith('WARN: ')) current.detail ||= t.slice(6, 326);
    }
    if (rows.length < 1000) break;
  }
  if (task.endtime) {
    if (cache.size >= recentTaskLimit) cache.delete(cache.keys().next().value);
    cache.set(task.upid, guests);
  }
  return guests;
}

async function latestBackupAttempt(session, guest) {
  if (guest.type !== 'qemu') throw new Error(tr('Guest not found. Refresh the resource list.'));
  const base = nodePath(guest.node) + '/tasks';
  const recent = await request(base + '?typefilter=vzdump&source=all&limit=' + recentTaskLimit, session);
  const vmid = String(guest.vmid);
  for (const task of recent.sort((a, b) => b.starttime - a.starttime)) {
    const single = String(task.id) === vmid;
    if (task.type !== 'vzdump' || (task.id && !single)) continue;
    let entry;
    try {
      entry = (await readGuestOutcomes(session, base, task)).get(vmid);
    } catch (error) {
      // Single-guest tasks still have an authoritative exit status if their log has rotated.
      if (!single || error.status === 401) throw error;
    }
    if ((entry?.type && entry.type !== 'qemu') || (!single && !entry)) continue;
    let state = single ? taskOutcome(task) : entry.state;
    if (entry?.state === 'error' || (state === 'success' && entry?.state === 'warning')) state = entry.state;
    let detail = entry?.detail || '';
    if (state === 'error' && entry?.state !== 'error') detail = String(task.status).slice(0, 320);
    return { state, detail, starttime: task.starttime, node: guest.node, upid: task.upid };
  }
  return null;
}

module.exports = { latestBackupAttempt };
