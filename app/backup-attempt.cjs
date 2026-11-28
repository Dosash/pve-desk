'use strict';

const { nodePath, request, latestGuestArchives } = require('./proxmox.cjs');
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
async function readGuestOutcomes(session, base, task, isCurrent) {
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
    if (!isCurrent()) return new Map();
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

function attemptResult(node, task, entry, single) {
  let state = single ? taskOutcome(task) : entry.state;
  if (entry?.state === 'error' || (state === 'success' && entry?.state === 'warning')) state = entry.state;
  let detail = entry?.detail || '';
  if (state === 'error' && entry?.state !== 'error') detail = String(task.status).slice(0, 320);
  return { state, detail, starttime: task.starttime, node, upid: task.upid };
}

async function guestAttempts(session, node, guests, partial, isCurrent = () => true) {
  const base = nodePath(node) + '/tasks';
  const recent = await request(base + '?typefilter=vzdump&source=all&limit=' + recentTaskLimit, session);
  const pending = new Map(guests.map(guest => [String(guest.vmid), guest.type]));
  const attempts = {};
  for (const task of recent.sort((a, b) => b.starttime - a.starttime)) {
    if (!isCurrent()) break;
    const single = Boolean(task.id);
    const taskId = String(task.id);
    if (task.type !== 'vzdump' || (single && !pending.has(taskId))) continue;
    let entries;
    try {
      entries = await readGuestOutcomes(session, base, task, isCurrent);
    } catch (error) {
      if (error.status === 401) throw error;
      // An unreadable batch might include any unresolved guest. An older attempt could be misleading.
      if (!single) {
        if (!partial) throw error;
        return { attempts, taskIssue: error.status === 403 ? 'forbidden' : 'unavailable' };
      }
    }
    // Single-guest tasks still have an authoritative exit status if their log has rotated.
    for (const vmid of single ? [taskId] : entries.keys()) {
      const type = pending.get(vmid);
      const entry = entries?.get(vmid);
      if (!type || (entry?.type && entry.type !== type)) continue;
      attempts[type + '/' + vmid] = attemptResult(node, task, entry, single);
      pending.delete(vmid);
    }
    if (!pending.size) break;
  }
  return { attempts, taskIssue: null };
}

async function latestBackupAttempt(session, guest) {
  if (guest.type !== 'qemu') throw new Error(tr('Guest not found. Refresh the resource list.'));
  const { attempts } = await guestAttempts(session, guest.node, [guest], false);
  return attempts['qemu/' + guest.vmid] || null;
}

async function nodeBackupSummary(session, node, resources, isCurrent) {
  const guests = resources.filter(g => g.node === node && ['qemu', 'lxc'].includes(g.type));
  if (!guests.length) return { archives: {}, storageIssues: [], attempts: {}, taskIssue: null };
  const [storage, history] = await Promise.allSettled([
    latestGuestArchives(session, node, guests),
    guestAttempts(session, node, guests, true, isCurrent),
  ]);
  for (const result of [storage, history]) {
    if (result.status === 'rejected' && result.reason.status === 401) throw result.reason;
  }
  return {
    ...(storage.status === 'fulfilled' ? storage.value : {
      archives: {}, storageIssues: [{ reason: storage.reason.status === 403 ? 'listForbidden' : 'listUnavailable' }],
    }),
    ...(history.status === 'fulfilled' ? history.value : {
      attempts: {}, taskIssue: history.reason.status === 403 ? 'forbidden' : 'unavailable',
    }),
  };
}

module.exports = { latestBackupAttempt, nodeBackupSummary };
