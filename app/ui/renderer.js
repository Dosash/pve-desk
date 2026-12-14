'use strict';
const $ = (selector, parent = document) => parent.querySelector(selector);
const root = $('#root');
const dialog = $('#dialog');
const state = {
  connection: null,
  username: '',
  data: null,
  page: 'overview',
  lists: {},
  offline: '',
};
const intervalMs = 1000;
let generation = 0;
let timer;
let wantedNode;
let pendingRefresh;
let refreshAgain = false;
let retryMs = intervalMs;
let liveSamples = [];
let sampleNode;
let availableVersion = null;

// Retain controls, keyboard focus, text selections and scroll positions between samples.
function setContent(element, html) {
  const next = element.cloneNode(false);
  next.innerHTML = html;
  const focusedRowButton = element.id === 'page' && document.activeElement?.closest('tbody button');
  window.morphdom(element, next, {
    childrenOnly: true,
    getNodeKey: (node) =>
      node.id || (node.nodeName === 'TR' && (node.dataset.task || node.dataset.guest || node.dataset.backup)) || undefined,
    onBeforeElUpdated: (current, updated) => current.id !== 'operation-log' && !current.isEqualNode(updated),
  });
  // Moving a keyed row on a live sort can blur the very same button.
  if (focusedRowButton?.isConnected && document.activeElement === document.body)
    focusedRowButton.focus({ preventScroll: true });
}
function resetMonitor() {
  generation++;
  clearTimeout(timer);
  pendingRefresh = null;
  refreshAgain = false;
  retryMs = intervalMs;
  wantedNode = undefined;
  liveSamples = [];
  sampleNode = undefined;
}
function recordSample(d) {
  if (sampleNode !== d.node.node) {
    sampleNode = d.node.node;
    liveSamples = [];
  }
  const time = d.updated / 1000;
  liveSamples = liveSamples.filter((s) => s.time >= time - 180 && s.time < time);
  if (!d.status) return;
  if (liveSamples.length && time - liveSamples.at(-1).time > 4) liveSamples.push({ time: time - 0.001 });
  liveSamples.push({
    time,
    cpu: d.status.cpu,
    memused: d.status.memory?.used,
    memtotal: d.status.memory?.total,
  });
}
const pages = /* i18n-keys */ {
  overview: ['Node overview', 'layout-dashboard'],
  guests: ['VMs and containers', 'layers'],
  storage: ['Storage', 'hard-drive'],
  backups: ['Backups', 'archive'],
  tasks: ['Task log', 'list-checks'],
  settings: ['Settings', 'settings-2'],
};
const statuses = /* i18n-keys */ {
  running: 'Running',
  stopped: 'Stopped',
  paused: 'Paused',
  online: 'Online',
  offline: 'Offline',
  available: 'Available',
  unknown: 'Unknown',
  suspended: 'Paused',
};
const actions = /* i18n-keys */ {
  start: ['Start', 'play'],
  shutdown: ['Shut down', 'power'],
  reboot: ['Reboot', 'rotate-cw'],
};
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (name, size = 18) =>
  `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
const finite = (n) => n !== null && n !== undefined && Number.isFinite(Number(n));
// Share formatters across rows and samples. Rebuild them when the interface language changes.
let displayFormats;
function formats() {
  const { language } = i18n;
  if (displayFormats?.language !== language) {
    const clock = { hour: '2-digit', minute: '2-digit' };
    displayFormats = {
      language,
      number: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
      time: new Intl.DateTimeFormat(language, clock),
      seconds: new Intl.DateTimeFormat(language, { ...clock, second: '2-digit' }),
      date: new Intl.DateTimeFormat(language, { day: '2-digit', month: 'short' }),
      backup: new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }),
    };
  }
  return displayFormats;
}
const num = (n) => finite(n) ? formats().number.format(Number(n)) : '—';
const pct = (n, total) => (finite(n) && finite(total) && Number(total) > 0 ? (Number(n) / Number(total)) * 100 : null);
const cpuPct = usage => pct(usage, 1);
const fmtPct = (n) => (finite(n) ? num(n) + ' %' : '—');
const bytes = (n) => {
  if (!finite(n)) return '—';
  const units = [tr('B'), tr('KiB'), tr('MiB'), tr('GiB'), tr('TiB'), tr('PiB')];
  const index = n > 0 ? Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024))) : 0;
  return `${num(n / 1024 ** index)} ${units[index]}`;
};
const uptime = (n) =>
  !finite(n)
    ? '—'
    : n >= 86400
      ? tr('{days} d {hours} h', { days: Math.floor(n / 86400), hours: Math.floor(n / 3600) % 24 })
      : n >= 3600
        ? tr('{hours} h {minutes} min', { hours: Math.floor(n / 3600), minutes: Math.floor(n / 60) % 60 })
        : tr('{minutes} min', { minutes: Math.floor(n / 60) });
const formatDate = (ms, formatter) => Number.isFinite(new Date(ms).getTime()) ? formatter.format(ms) : '—';
const timeOf = (ms, seconds = false) => formatDate(ms, seconds ? formats().seconds : formats().time);
const dateOf = (ms) => formatDate(ms, formats().date);
const guests = () =>
  (state.data?.resources || [])
    .filter((g) => ['qemu', 'lxc'].includes(g.type))
    .sort((a, b) => a.vmid - b.vmid);
const stores = () =>
  (state.data?.resources || [])
    .filter((g) => g.type === 'storage')
    .sort((a, b) => a.storage.localeCompare(b.storage));
const guestName = (g) => g.name || `${g.type === 'lxc' ? 'CT' : 'VM'} ${g.vmid}`;
const guestType = (g) => (g.type === 'lxc' ? 'LXC' : 'QEMU');
const brand = () => `<div class="brand"><span class="brand-mark"></span><span>PVE <b>Desk</b></span></div>`;
const pill = (status) =>
  `<span class="pill ${['running', 'online', 'available'].includes(status) ? 'green' : ''}"><i></i>${esc((Object.hasOwn(statuses, status) ? tr(statuses[status]) : status) || '—')}</span>`;
const btn = (action, label, ico, cls = '', extra = '') =>
  `<button type="button" class="btn ${cls}" data-act="${action}" ${extra}>${ico ? icon(ico, 16) : ''}${esc(label)}</button>`;
function setBusy(control, busy) {
  control.disabled = busy;
  if (busy) control.setAttribute('aria-busy', 'true');
  else control.removeAttribute('aria-busy');
}
const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;
const bar = (value, color = '') =>
  `<div class="bar ${color}"><i style="width:${Math.min(100, Math.max(0, Number(value) || 0))}%"></i></div>`;
function hardware() {
  return '<div class="hardware" aria-hidden="true"><img src="../assets/server-rack.webp" alt="" draggable="false"></div>';
}
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 5000);
}
async function call(method, ...args) {
  const gen = generation;
  const result = await window.desk[method](...args);
  if (result.ok) return result.value;
  if (result.auth && gen === generation) {
    signedOut(tr('Your session has ended. Sign in again.'));
  }
  throw new Error(result.message);
}
function signedOut(message = '') {
  resetMonitor();
  state.username = '';
  state.data = null;
  state.lists = {};
  state.offline = '';
  closeDialog();
  loginView(message);
}
function loginView(message = '', { adding = !state.connection.origin, totp = false, username = '' } = {}) {
  const { origin, servers } = state.connection;
  const serverPicker = servers.length ? `<label class="server-picker"><span>${tr('Proxmox server')}</span>
    <select id="server-select">${servers.map((url) =>
      `<option value="${esc(url)}" ${!adding && url === origin ? 'selected' : ''}>${esc(new URL(url).host)}</option>`).join('')}
      <option value="add" ${adding ? 'selected' : ''}>${tr('＋ Add server…')}</option>
      <option value="manage">${tr('Settings')}</option>
    </select></label>` : btn('settings', tr('Settings'), 'settings-2');
  const serverFields = `<h2 id="signin-title">${tr('Add server')}</h2>
    <p class="form-intro">${tr('Enter the address of your Proxmox VE server.')}</p>
    <label for="server-address">${tr('Server address')}</label>
    <div class="input-wrap">${icon('server', 17)}<input id="server-address" name="address" placeholder="pve.example.org:8006" autocapitalize="none" spellcheck="false" required></div>
    <p class="field-hint">${tr('Hostnames and IP addresses use port 8006 by default. You can also enter a full HTTPS URL.')}</p>`;
  const codeFields = `<h2 id="signin-title">${tr('Verify your sign-in')}</h2>
    <p class="form-intro" id="code-hint">${esc(tr('Enter the current code from your authenticator app for {user}.', { user: username }))}</p>
    <label for="totp-code">${tr('One-time code')}</label>
    <div class="input-wrap">${icon('key-round', 17)}<input id="totp-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{2,16}" maxlength="16" aria-describedby="code-hint login-error" required></div>`;
  const credentials = `<h2 id="signin-title">${tr('Sign in to Proxmox')}</h2>
    <p class="form-intro">${tr('Use an account on the selected server.')}</p>
    <label for="username">${tr('User')}</label>
    <div class="input-wrap">${icon('user-round', 17)}<input id="username" name="username" value="${esc(username)}" autocomplete="username" placeholder="root@pam" autocapitalize="none" spellcheck="false" required></div>
    <label for="password">${tr('Password')}</label>
    <div class="input-wrap">${icon('lock-keyhole', 17)}<input id="password" name="password" type="password" autocomplete="current-password" placeholder="${esc(tr('Enter password'))}" required><button type="button" class="iconbtn" data-act="show-password" title="${esc(tr('Show password'))}" aria-label="${esc(tr('Show password'))}">${icon('eye', 17)}</button></div>`;
  root.innerHTML = `<section class="signin">
    <header class="signin-header">${brand()}${serverPicker}${!adding ? btn('web', tr('Proxmox web interface'), 'external-link', 'web-link') : ''}</header>
    <div class="signin-layout">
      <section class="signin-art">
        <div class="cover-heading"><div class="platform"><i aria-hidden="true"></i>Proxmox Virtual Environment</div><h1>${tr('Local server')}</h1></div>
        ${hardware()}
        ${!adding ? `<div class="node-address"><span class="address-icon">${icon('network', 21)}</span><div><small>${tr('Server address')}</small><span class="endpoint">${esc(origin)}</span></div></div>` : ''}
      </section>
      <div class="signin-main"><form id="${adding ? 'server-form' : totp ? 'totp-form' : 'login-form'}" aria-labelledby="signin-title" data-username="${esc(username)}">
        ${adding ? serverFields : totp ? codeFields : credentials}
        <div id="login-error" role="alert">${esc(message)}</div>
        <button class="btn primary signin-submit" type="submit"><span>${adding ? tr('Continue') : tr('Sign in')}</span>${icon('arrow-right', 19)}</button>
        ${adding && origin ? btn('cancel-add', tr('Cancel'), '', 'plain cancel-add') : ''}
        ${totp ? btn('cancel-login', tr('Cancel'), '', 'plain cancel-add') : ''}
        ${adding || totp ? '' : `<div class="trust">${icon('shield-check', 20)}<div><strong>${tr('Certificate verification')}</strong><p>${tr('The client checks the SHA-256 fingerprint before signing in.')}</p></div></div>`}
      </form></div>
    </div></section>`;
  $(adding ? '#server-address' : totp ? '#totp-code' : username ? '#password' : '#username').focus();
}
function releaseFooter() {
  const repoLabel = esc(tr('Open the GitHub repository'));
  const releaseLabel = esc(tr('Open the PVE Desk {version} release', { version: availableVersion }));
  return `<div class="app-build"><button type="button" class="iconbtn" data-act="repository" aria-label="${repoLabel}" title="${repoLabel}"><img src="../assets/github-mark.svg" width="16" height="16" alt=""></button>
    <span>v${esc(state.connection.appVersion)}</span></div>${availableVersion ? `<button type="button" class="release-update" data-act="latest-release" aria-label="${releaseLabel}" title="${releaseLabel}">${icon('circle-arrow-up', 15)}<span>${tr('Update available')}</span></button>` : ''}`;
}

async function checkForUpdate() {
  let delay = 6 * 60 * 60 * 1000;
  try {
    availableVersion = await call('checkForUpdate');
    const footer = $('.release-footer');
    if (footer) setContent(footer, releaseFooter());
  } catch {
    // Keep the last known result while GitHub is unreachable.
    delay = 15 * 60 * 1000;
  }
  setTimeout(checkForUpdate, delay);
}

function shell() {
  const nav = (key) =>
    `<button class="nav ${state.page === key ? 'selected' : ''}" data-nav="${key}" title="${esc(tr(pages[key][0]))}" aria-label="${esc(tr(pages[key][0]))}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(pages[key][1], 19)}<span>${tr(pages[key][0])}</span></button>`;
  root.innerHTML = `<div class="workspace"><aside class="sidebar">${brand()}<div class="context"><span class="context-mark">${icon('server', 19)}</span><div><strong>${tr('Local server')}</strong><small>${esc(new URL(state.connection.origin).hostname)}</small></div></div>
    <nav aria-label="${esc(tr('Navigation'))}">${['overview', 'guests', 'storage', 'backups', 'tasks'].map(nav).join('')}</nav><div class="side-bottom">${nav('settings')}
    <div class="account"><div class="avatar">${icon('user-round', 18)}</div><div><strong>${esc(state.username)}</strong><small>${tr('Account')}</small></div><button class="iconbtn" data-act="logout" aria-label="${esc(tr('Sign out'))}" title="${esc(tr('Sign out'))}">${icon('log-out', 16)}</button></div>
    <div class="release-footer">${releaseFooter()}</div></div></aside>
    <div class="workarea"><header class="toolbar"><div class="crumb">${icon('server', 16)}<span id="active-node"></span>${icon('chevron-right', 13)}<b id="crumb"></b></div><div class="head-right"><span id="connection-state" role="status"></span><span class="divider"></span>${btn('web', tr('Web interface'), 'external-link', 'plain')}</div></header>
    <div id="scroll"><div class="content"><div id="heading"></div><div id="alert" role="status"></div><div id="page"></div></div></div></div></div>`;
  paint();
}
function paint() {
  if (!$('#page')) return;
  $('#crumb').textContent = tr(pages[state.page][0]);
  const data = state.data;
  const switchingNode = Boolean(wantedNode && data && data.node.node !== wantedNode);
  setContent($('#active-node'), data?.nodes.length > 1
    ? `<select id="node-select" aria-label="${esc(tr('Active node'))}">${data.nodes.map((n) =>
        `<option value="${esc(n.node)}" ${n.node === (wantedNode || data.node.node) ? 'selected' : ''}>${esc(n.node)}</option>`).join('')}</select>`
    : esc(data?.node.node ?? 'Proxmox VE'));
  setContent(
    $('#connection-state'),
    `<span class="connection-dot ${state.offline ? 'bad' : !data ? 'waiting' : ''}"></span>${state.offline ? tr('Disconnected') : data ? tr('Connected') : tr('Connecting')}`,
  );
  setContent(
    $('#heading'),
    `<div><h1 id="page-title">${tr(pages[state.page][0])}</h1><div class="subtitle">${
      {
        overview: tr('Server health and performance'),
        guests: tr('Virtual machines and containers on this node'),
        storage: tr('Storage availability and usage'),
        backups: tr('Available archives and the 50 most recent visible backup tasks on this node'),
        tasks: tr('Recent operations on this node'),
        settings: tr('Preferences, saved servers and current session'),
      }[state.page]
    }</div></div><div class="refresh-group">${data ? `<span class="updated">${tr('Updated at {time}', { time: timeOf(data.updated, true) })}</span>` : ''}${btn('refresh', tr('Refresh'), 'refresh-cw')}</div>`,
  );
  const missing = {
    version: tr('Proxmox VE version'),
    status: tr('node status'),
    history: tr('usage history'),
    lxc: tr('containers'),
    qemu: tr('virtual machines'),
    storage: tr('storage'),
    tasks: tr('task log'),
  };
  const warning = state.offline
    ? state.offline + (data && !switchingNode ? ' ' + tr('Showing the last available data.') : '')
    : data?.page === state.page && data.unavailable.length
      ? tr('Could not refresh: {items}.', { items: data.unavailable.map((key) => missing[key]).join(', ') })
      : '';
  setContent(
    $('#alert'),
    warning ? `<div class="alert">${icon('triangle-alert', 17)} ${esc(warning)}</div>` : '',
  );
  const views = {
    overview,
    guests: guestPage,
    storage: storagePage,
    backups: backupPage,
    tasks: taskPage,
    settings: settingsPage,
  };
  const loading =
    state.page !== 'settings' &&
    (!data || switchingNode || (['tasks', 'overview', 'backups'].includes(state.page) && data.page !== state.page));
  setContent(
    $('#page'),
    loading
      ? empty(state.offline ? tr('Server data is unavailable.') : tr('Loading node data…'))
      : views[state.page](),
  );
}
function hero() {
  const d = state.data,
    n = d.node,
    s = d.status || {};
  return `<div class="hero"><div class="hero-body"><div class="platform"><i aria-hidden="true"></i>Proxmox Virtual Environment</div>
    <div class="hero-name"><h2>${esc(n.node)}</h2>${pill(n.status)}</div>
    <div class="hero-meta"><span>${icon('network', 15)} ${esc(new URL(state.connection.origin).hostname)}</span><span>${icon('layers', 15)} PVE ${esc(d.version.version || '—')}</span><span>${icon('clock-3', 15)} ${tr('Uptime')} ${uptime(s.uptime ?? n.uptime)}</span></div></div>${hardware()}</div>`;
}
function metric(title, ico, value, detail) {
  return `<div class="metric"><div class="metric-head">${icon(ico, 16)}<span>${esc(title)}</span></div><div class="metric-number">${esc(value)}</div><div class="muted metric-detail">${esc(detail)}</div></div>`;
}
function chartSeries(d) {
  const end = d.updated / 1000;
  const start = end - 3600;
  const boundary = liveSamples[0]?.time ?? end;
  const archived = d.history
    .filter((r) => r.time >= start && r.time < boundary)
    .sort((a, b) => a.time - b.time);
  // Keep gaps in the paths, but only offer real measurements to the inspector.
  const data = archived.concat(liveSamples).map((r) => ({
    time: Number(r.time),
    x: (r.time - start) / 3600,
    cpu: cpuPct(r.cpu),
    ram: pct(r.memused, r.memtotal),
  }));
  return { start, data, points: data.filter((p) => finite(p.cpu) || finite(p.ram)) };
}
const chartY = (value) => 105 - Math.max(0, Math.min(100, value));
function chartCursor(points, { time, x } = {}) {
  // A stationary pointer tracks the moving time scale. Keyboard inspection stays on one sample.
  const target = x === undefined ? time : state.data.updated / 1000 - (1 - x) * 3600;
  const last = points.length - 1;
  const index = target === undefined ? last : points.reduce((best, p, i) =>
    Math.abs(p.time - target) < Math.abs(points[best].time - target) ? i : best, 0);
  const p = points[index];
  const stamp = timeOf(p.time * 1000, true), cpu = fmtPct(p.cpu), ram = fmtPct(p.ram);
  const dot = (key) => finite(p[key]) ? `<i class="${key}" style="top:${chartY(p[key]) / 110 * 100}%"></i>` : '';
  const visible = time !== undefined || (x !== undefined && Math.abs(p.time - target) <= 60);
  return `<div id="chart-cursor" role="slider" tabindex="0" aria-label="${esc(tr('CPU and RAM usage in percent over the last hour'))}"
    aria-valuemin="0" aria-valuemax="${last}" aria-valuenow="${index}" aria-valuetext="${stamp}, CPU ${cpu}, RAM ${ram}"
    ${x !== undefined ? `data-x="${Number(x)}"` : time !== undefined ? `data-time="${p.time}"` : ''}>
    ${visible ? `<div class="chart-guide" style="left:${p.x * 100}%">${dot('cpu')}${dot('ram')}
      <div class="chart-reading ${p.x > 0.5 ? 'left' : ''}"><strong>${stamp}</strong>
        <span>CPU</span><b>${cpu}</b><span>RAM</span><b>${ram}</b></div></div>` : ''}</div>`;
}
function inspectChart(event) {
  const control = event.target;
  if (control.id !== 'chart-cursor' || !state.data?.history) return;
  const { points } = chartSeries(state.data);
  if (!points.length) return;
  let choice;
  if (event.type === 'pointermove' || event.type === 'pointerdown') {
    const rect = control.getBoundingClientRect();
    choice = { x: (event.clientX - rect.left) / rect.width };
  } else if (event.type === 'focusin') {
    if (control.dataset.x !== undefined) return;
    choice = { time: points.at(-1).time };
  } else if (event.type === 'keydown') {
    const i = Number(control.getAttribute('aria-valuenow'));
    const keys = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: points.length - 1 };
    if (Object.hasOwn(keys, event.key)) {
      choice = { time: points[Math.max(0, Math.min(points.length - 1, keys[event.key]))].time };
    } else if (event.key !== 'Escape') return;
    event.preventDefault();
  } else if (event.type === 'pointerout' && control.dataset.x === undefined) return;
  setContent(control.parentElement, chartCursor(points, choice));
}
for (const event of ['pointermove', 'pointerdown', 'pointerout', 'focusin', 'focusout', 'keydown'])
  document.addEventListener(event, inspectChart);
function chart() {
  const { start, data, points } = chartSeries(state.data);
  const available = data.length > 1 && points.length > 0;
  const labels = `<div class="legend"><span><i class="cpu-dot"></i>CPU</span><span><i class="ram-dot"></i>RAM</span>${available ? `<span class="chart-hint">${tr('Hover or use the arrow keys')}</span>` : ''}</div>`;
  let graph = empty(tr('Usage history is unavailable.'));
  if (available) {
    function pathFor(key) {
      let previous = false;
      const parts = [];
      for (const row of data) {
        const value = row[key];
        if (!finite(value)) {
          previous = false;
          continue;
        }
        parts.push(`${previous ? 'L' : 'M'}${(row.x * 600).toFixed(2)},${chartY(value).toFixed(2)}`);
        previous = true;
      }
      return `<path class="series-${key}" d="${parts.join(' ')}" fill="none" vector-effect="non-scaling-stroke" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    graph = `<div class="chart-frame"><div class="y-axis"><span>100%</span><span>50%</span><span>0%</span></div><div class="plot"><svg viewBox="0 0 600 110" preserveAspectRatio="none" aria-hidden="true">${[5, 30, 55, 80, 105].map((y) => `<line x1="0" x2="600" y1="${y}" y2="${y}" vector-effect="non-scaling-stroke" class="chart-grid"/>`).join('')}${pathFor('ram')}${pathFor('cpu')}</svg>
    <div class="chart-overlay">${chartCursor(points, $('#chart-cursor')?.dataset)}</div>
    <div class="x-axis">${[0, 0.25, 0.5, 0.75, 1].map((p) => `<span>${timeOf((start + p * 3600) * 1000)}</span>`).join('')}</div></div></div>`;
  }
  return `<section class="card chart"><div class="card-head"><h2>${tr('Node load')}</h2><span class="period">${icon('clock-3', 13)} ${tr('Last hour')}</span></div>${labels}${graph}</section>`;
}
function storageSummary() {
  const list = stores();
  return `<section class="card storage-summary"><div class="card-head"><h2>${tr('Storage')}</h2><button class="iconbtn" data-nav="storage" title="${esc(tr('All storage'))}" aria-label="${esc(tr('All storage'))}">${icon('arrow-up-right', 17)}</button></div>
    ${
      list.length
        ? list
            .slice(0, 4)
            .map(
              (s) =>
                `<div class="store-summary-row"><div><span>${icon('hard-drive', 14)} ${esc(s.storage)}</span><b>${fmtPct(pct(s.disk, s.maxdisk))}</b></div>${bar(pct(s.disk, s.maxdisk), 'blue')}</div>`,
            )
            .join('')
        : empty(tr('No storage available.'))
    }</section>`;
}
function overview() {
  const d = state.data,
    n = d.node,
    s = d.status || {},
    g = guests(),
    running = g.filter((r) => r.status === 'running').length;
  const memory = s.memory || {},
    disk = s.rootfs || {};
  const pinned = g.filter((guest) => d.favorites?.includes(guest.id));
  return (
    `<section class="node-panel">${hero()}<div class="metrics">
    ${metric(tr('Processor'), 'cpu', fmtPct(cpuPct(s.cpu ?? n.cpu)), tr('Logical CPUs: {count}', { count: num(s.cpuinfo?.cpus ?? n.maxcpu) }))}
    ${metric(tr('Memory'), 'memory-stick', fmtPct(pct(memory.used ?? n.mem, memory.total ?? n.maxmem)), tr('{used} of {total}', { used: bytes(memory.used ?? n.mem), total: bytes(memory.total ?? n.maxmem) }))}
    ${metric(tr('Root disk'), 'hard-drive', fmtPct(pct(disk.used ?? n.disk, disk.total ?? n.maxdisk)), tr('{used} of {total}', { used: bytes(disk.used ?? n.disk), total: bytes(disk.total ?? n.maxdisk) }))}
    ${metric(tr('Node guests'), 'layers', num(g.length), tr('{running} of {total} running', { running, total: g.length }))}</div></section>
    <div class="charts">${chart()}${storageSummary()}</div>
    <section class="card guest-card"><div class="card-head"><div class="title-count"><h2 id="overview-guests">${pinned.length ? tr('Pinned guests') : tr('VMs and containers')}</h2><span class="count">${pinned.length || g.length}</span></div><button class="linkbtn" data-nav="guests">${tr('All resources')} ${icon('chevron-right', 14)}</button></div>${guestRows(pinned.length ? pinned : g.slice(0, 5), 'overview-guests')}</section>`
  );
}
function favoriteButton(g) {
  const pinned = !!state.data.favorites?.includes(g.id);
  const label = esc(tr(pinned ? 'Unpin {name} from overview' : 'Pin {name} to overview', { name: guestName(g) }));
  return `<button type="button" class="iconbtn guest-pin" data-act="pin-guest" data-id="${esc(g.id)}" aria-pressed="${pinned}" aria-label="${label}" title="${label}">${icon('star', 16)}</button>`;
}
function storagePage() {
  return `<div class="storage-grid">${
    stores()
      .map(
        (s) =>
          `<section class="card store-card"><div class="store-top"><div class="tile blue">${icon('database', 20)}</div>${pill(s.status)}</div><h2>${esc(s.storage)}</h2><div class="muted">${esc(s.plugintype || s.type)} · ${esc(s.node)}</div><div class="storage-use"><span>${tr('Used: {size}', { size: bytes(s.disk) })}</span><b>${fmtPct(pct(s.disk, s.maxdisk))}</b></div>${bar(pct(s.disk, s.maxdisk), 'blue')}<p class="muted">${tr('Total: {size}', { size: bytes(s.maxdisk) })}</p></section>`,
      )
      .join('') || empty(tr('No storage available.'))
  }</div>`;
}
function settingsPage() {
  const d = state.data;
  return `${languageSettings()}${savedServersCard()}<section class="card settings-card"><div class="card-head"><h2>${tr('Connection settings')}</h2><div class="tile teal">${icon('shield-check', 19)}</div></div><dl>${[
    [tr('Server'), state.connection.origin],
    [tr('Account'), state.username],
    [tr('Proxmox VE version'), d?.version.version || '—'],
    [tr('TLS certificate fingerprint (SHA-256)'), state.connection.fingerprint],
    [tr('Data refresh'), tr('Every second, backup summary every minute')],
  ]
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
    .join('')}</dl>
  <label class="close-setting">${tr('When closing the window')}<select id="close-action">
    ${[['ask', tr('Ask every time')], ['tray', tr('Minimize to the system tray')], ['quit', tr('Quit the application')]].map(([value, label]) =>
      `<option value="${value}" ${value === state.connection.closeAction ? 'selected' : ''}>${label}</option>`).join('')}
  </select></label>
  <label class="close-setting">${tr('Task notifications when minimized')}<select id="task-notifications">
    ${[['errors', tr('Errors only')], ['all', tr('All results')], ['off', tr('Off')]].map(([value, label]) =>
      `<option value="${value}" ${value === (state.connection.taskNotifications || 'errors') ? 'selected' : ''}>${esc(label)}</option>`).join('')}
  </select></label>
  <div class="card-foot">${btn('logout', tr('Sign out of account'), 'log-out')}</div></section>
  <section class="card settings-card"><div class="card-head"><h2><span aria-hidden="true">💖</span> ${tr('Support the developer')}</h2></div>
    <p class="subtitle">${tr('If PVE Desk has been useful to you, you can send me a tip as a thank-you.')}</p>
    <div class="card-foot">${btn('cloudtips', tr('CloudTips (card)'), 'external-link')}</div></section>`;
}
async function refresh(selected) {
  if (!state.username || document.hidden) return;
  if (selected) wantedNode = selected;
  clearTimeout(timer);
  const gen = generation,
    page = state.page,
    node = wantedNode;
  if (pendingRefresh && pendingRefresh.page === page && pendingRefresh.node === node) {
    refreshAgain = true;
    return;
  }
  const current = { page, node };
  pendingRefresh = current;
  refreshAgain = false;
  const started = performance.now();
  try {
    const data = await call('snapshot', node, page);
    if (gen !== generation || current !== pendingRefresh || page !== state.page || node !== wantedNode) return;
    wantedNode = data.node.node;
    state.data = data;
    state.offline = '';
    retryMs = intervalMs;
    recordSample(data);
  } catch (e) {
    if (gen === generation && current === pendingRefresh && page === state.page && node === wantedNode) {
      state.offline = e.message;
      retryMs = Math.min(10000, retryMs * 2);
    }
  } finally {
    if (gen === generation && current === pendingRefresh && state.username) {
      pendingRefresh = null;
      const period = page === 'backups' && !state.offline ? 60000 : retryMs;
      if (refreshAgain || page !== 'settings') {
        const delay = refreshAgain ? 0 : Math.max(50, period - (performance.now() - started));
        timer = setTimeout(refresh, delay);
      }
      refreshAgain = false;
      paint();
    }
  }
}
function navigate(page) {
  if (!pages[page]) return;
  if (page !== state.page && dialog.open) closeDialog();
  state.page = page;
  shell();
  $('.nav[aria-current=page]').focus();
  $('#scroll').scrollTop = 0;
  refresh();
}
let dialogOpener;
let focusedSelection;
function closeDialog() {
  stopDialogWatch();
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  if (dialogOpener?.isConnected) dialogOpener.focus();
  dialogOpener = undefined;
}
const closeButton = () =>
  `<button class="iconbtn" data-act="close" aria-label="${esc(tr('Close'))}">${icon('x', 19)}</button>`;
function modal(html, initialFocus = '#dialog-title') {
  const opening = !dialog.open;
  if (opening) dialogOpener = document.activeElement;
  setContent(dialog, html);
  if (opening) dialog.showModal();
  if (opening || focusedSelection !== selection) {
    $(initialFocus, dialog)?.focus();
    focusedSelection = selection;
  }
}
function details(items) {
  return `<dl>${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
let selection = 0;
let dialogTimer;
let resumeDialog;
let visibilityGeneration = 0;
document.addEventListener('visibilitychange', () => {
  visibilityGeneration++;
  clearTimeout(timer);
  clearTimeout(dialogTimer);
  pendingRefresh = null;
  if (!document.hidden) {
    void refresh();
    void resumeDialog?.();
  }
});
function stopDialogWatch() {
  if (dialog.open) void window.desk.cancelDialogReads();
  selection++;
  clearTimeout(dialogTimer);
  resumeDialog = undefined;
}
function watchDialog(head, read, loading = empty(tr('Loading data…'))) {
  stopDialogWatch();
  const token = selection;
  modal(head + loading);
  let retry = intervalMs;
  async function sample() {
    const visible = visibilityGeneration;
    const current = () => token === selection && dialog.open && !document.hidden && visible === visibilityGeneration;
    if (!current()) return;
    const started = performance.now();
    let delay;
    try {
      delay = await read(current);
      retry = intervalMs;
    } catch (error) {
      if (!current()) return;
      if (dialog.querySelector('.empty')) modal(head);
      let message = dialog.querySelector('.watch-error');
      if (!message) {
        message = document.createElement('p');
        message.className = 'watch-error dialog-error';
        message.setAttribute('role', 'status');
        dialog.append(message);
      }
      if (message.textContent !== error.message) message.textContent = error.message;
      delay = retry;
      retry = Math.min(retry * 2, 10000);
    }
    if (current() && delay != null)
      dialogTimer = setTimeout(sample, Math.max(50, delay - (performance.now() - started)));
  }
  resumeDialog = sample;
  return sample();
}
const backupDate = (seconds) => formatDate(seconds * 1000, formats().backup);
function renderBackupAttempt(attempt) {
  if (!attempt) return esc(tr('No entry for this VM in recent backup tasks'));
  const started = tr('Job started {date}', { date: backupDate(attempt.starttime) });
  return `${taskResultPill(attempt.state)}
    <small>${esc(started)}</small>
    ${attempt.detail ? `<span class="backup-detail">${esc(attempt.detail)}</span>` : ''}
    <button type="button" class="linkbtn" data-task="${esc(attempt.upid)}" data-node="${esc(attempt.node)}">${esc(tr('Open task log'))} ${icon('chevron-right', 13)}</button>`;
}
function backupPage() {
  const { archives, storageIssues, attempts, taskIssue } = state.data.backups;
  const messages = /* i18n-keys */ {
    noStores: 'No backup storage is visible to this account.',
    listForbidden: 'Access to the backup storage list was denied.',
    listUnavailable: 'The backup storage list is unavailable.',
    forbidden: 'No access to storage {storage}.',
    unavailable: 'Could not read storage {storage}.',
    offline: 'Storage {storage} is offline.',
    invalidDate: 'Some archives on {storage} have no valid date.',
  };
  const warnings = storageIssues.map(({ reason, storage }) => tr(messages[reason], { storage }));
  if (taskIssue) warnings.push(taskIssue === 'forbidden'
    ? tr('Access to some backup history was denied.') : tr('Some backup history is unavailable.'));
  const items = guests();
  const { rows, controls } = listControls({
    items, title: tr('VMs and containers'), placeholder: tr('Search by name or ID'), searchText: guestSearchText,
    group: tr('Backups'),
    filters: [
      ['error', tr('Error'), g => attempts[g.id]?.state === 'error'],
      ['warning', tr('With warnings'), g => attempts[g.id]?.state === 'warning'],
      ['running', tr('In progress'), g => attempts[g.id]?.state === 'running'],
      ['missing', tr('No archive found'), g => !archives[g.id] && !storageIssues.length],
      ['unavailable', tr('Incomplete data'), g => (!archives[g.id] && storageIssues.length) ||
        (!attempts[g.id] && taskIssue) || attempts[g.id]?.state === 'unknown'],
    ],
  });
  const body = rows.map(g => {
    const archive = archives[g.id];
    const attempt = attempts[g.id];
    const noCopy = storageIssues.length ? tr('Backup data unavailable') : tr('No backups found in accessible storage');
    const noAttempt = taskIssue ? tr('Backup history unavailable') : tr('No entry in recent backup tasks');
    return `<tr data-backup="${esc(g.id)}"><td><button class="resource-name" data-guest="${esc(g.id)}"><span class="mini-tile ${g.type === 'lxc' ? 'blue' : 'violet'}">${icon(g.type === 'lxc' ? 'box' : 'monitor', 16)}</span><span>${esc(guestName(g))}<small>${guestType(g)} · ${esc(g.vmid)}</small></span></button></td>
      <td><span class="compact-label" aria-hidden="true">${tr('Last available backup')}</span>${archive ? `${esc(backupDate(archive.ctime))}<small>${esc(archive.storage)}</small>` : esc(noCopy)}</td>
      <td><span class="compact-label" aria-hidden="true">${tr('Latest backup attempt')}</span>${attempt ? `<div class="backup-attempt">${renderBackupAttempt(attempt)}</div>` : esc(noAttempt)}</td></tr>`;
  }).join('');
  return `${warnings.length ? `<div class="alert">${icon('triangle-alert', 17)}<div>${warnings.map(w => `<div>${esc(w)}</div>`).join('')}</div></div>` : ''}
    <section class="card guest-card backup-table">${controls}
    ${rows.length ? `<div class="table-scroll"><table aria-labelledby="page-title"><thead><tr><th scope="col">${tr('Resource name')}</th><th scope="col">${tr('Last available backup')}</th><th scope="col">${tr('Latest backup attempt')}</th></tr></thead><tbody>${body}</tbody></table></div>`
    : items.length ? noMatches() : empty(tr('This node has no virtual machines or containers yet.'))}</section>`;
}
function showGuest(id) {
  const initial = guests().find((x) => x.id === id);
  if (!initial) return;
  if (initial.type === 'lxc') return showContainer(initial);
  let backup = tr('Loading data…');
  let attempt = esc(backup);
  let consoleError = '';
  let openingConsole = false;
  let nextBackupRead = 0;
  let backupGeneration;
  async function readBackup(current) {
    backupGeneration = visibilityGeneration;
    let interrupted = false;
    await Promise.all([
      call('latestVmBackup', id).then((result) => {
        if (result === undefined) { interrupted = true; return; }
        if (!current()) return;
        const { latest, incomplete } = result;
        if (latest) {
          backup = backupDate(latest.ctime) + ' · ' + latest.storage;
          if (incomplete) backup = tr('{backup} (partial data)', { backup });
        } else {
          backup = incomplete ? tr('Backup data unavailable') : tr('No backups found in accessible storage');
        }
      }).catch((error) => { if (current()) backup = error.message; }),
      call('vmBackupAttempt', id).then((result) => {
        if (result === undefined) interrupted = true;
        else if (current()) attempt = renderBackupAttempt(result);
      }).catch((error) => { if (current()) attempt = esc(error.message); }),
    ]);
    if (current()) {
      backupGeneration = undefined;
      if (!interrupted) nextBackupRead = Date.now() + 60000;
    }
  }
  const heading = (g) =>
    `<div class="dialog-head"><div class="tile blue">${icon(g.type === 'lxc' ? 'box' : 'monitor', 22)}</div>${closeButton()}</div><div class="eyebrow">${guestType(g)} · ${g.vmid}</div><h2 id="dialog-title" tabindex="-1">${esc(guestName(g))}</h2>`;
  return watchDialog(heading(initial), async (current) => {
    if (Date.now() >= nextBackupRead && backupGeneration !== visibilityGeneration) void readBackup(current);
    const s = await call('guestStatus', id);
    if (!current()) return;
    const g = guests().find((x) => x.id === id) || initial;
    const seconds = Number(s.uptime);
    const canOpenConsole = s.status === 'running' && !g.template;
    const consoleWaiting = canOpenConsole && openingConsole;
    const consoleButton = g.template ? '' : btn('vm-console', consoleWaiting ? tr('Opening…') : tr('Console'),
      'monitor', 'primary', canOpenConsole ? (openingConsole ? 'disabled aria-busy="true"' : '') : `disabled title="${esc(tr('The console is available only for a running VM.'))}"`);
    const elapsed = finite(s.uptime)
      ? tr('{days} d {time}', { days: Math.floor(seconds / 86400), time: [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60].map((n) => String(n).padStart(2, '0')).join(':') })
      : '—';
    modal(
      `${heading(g)}${pill(s.status)}${details([
        [tr('Node'), g.node],
        [tr('Processor'), `${num(s.cpus ?? g.maxcpu)} CPU · ${fmtPct(cpuPct(s.cpu))}`],
        [tr('Memory'), tr('{used} of {total}', { used: bytes(s.mem), total: bytes(s.maxmem) })],
        [tr('Time running'), elapsed],
        [tr('Root disk'), bytes(s.maxdisk ?? g.maxdisk)],
      ])}<section class="vm-backups"><h3>${tr('Backup')}</h3><dl>
        <div><dt>${tr('Last backup')}</dt><dd>${esc(backup)}</dd></div>
        <div><dt>${tr('Latest backup attempt')}</dt><dd class="backup-attempt">${attempt}</dd></div>
      </dl></section><div class="modal-actions">${consoleButton}${guestActions(g, s.status)}</div>
      <p id="vm-console-error" class="dialog-error" role="alert" ${consoleError ? '' : 'hidden'}>${esc(consoleError)}</p>`,
    );
    const button = $('[data-act=vm-console]', dialog);
    if (button) button.onclick = async () => {
      if (openingConsole || !canOpenConsole) return;
      openingConsole = true;
      setBusy(button, true);
      button.lastChild.textContent = tr('Opening…');
      consoleError = '';
      $('#vm-console-error', dialog).hidden = true;
      try {
        await call('vmConsole', id);
      } catch (error) {
        consoleError = error.message;
        if (current()) {
          const message = $('#vm-console-error', dialog);
          message.textContent = consoleError;
          message.hidden = false;
        }
      } finally {
        openingConsole = false;
        // A status poll may already have disabled the console for a stopped VM.
        if (current() && button.isConnected && button.ariaBusy === 'true') {
          setBusy(button, false);
          button.lastChild.textContent = tr('Console');
        }
      }
    };
    return intervalMs;
  });
}
function guestActions(g, status) {
  const commands = g.template ? [] : status === 'stopped' ? ['start'] : status === 'running' ? ['reboot', 'shutdown'] : [];
  const target = `data-id="${esc(g.id)}"`;
  return commands.map((cmd) => btn('confirm-power', tr(actions[cmd][0]), actions[cmd][1], '', target + ` data-cmd="${cmd}"`)).join('')
    + btn('guest-web', tr('Open in Proxmox'), 'external-link', 'subtle', target);
}
function confirmPower(id, cmd) {
  const g = guests().find((x) => x.id === id);
  if (!g || !Object.hasOwn(actions, cmd)) return;
  stopDialogWatch();
  modal(
    `<div class="dialog-head"><div class="tile orange">${icon(actions[cmd][1], 22)}</div>${closeButton()}</div><h2 id="dialog-title" tabindex="-1">${tr(actions[cmd][0])} ${esc(guestName(g))}?</h2><p class="muted">${guestType(g)} ${g.vmid} · ${esc(g.node)}</p><p>${cmd === 'start' ? tr('Proxmox will start the guest.') : cmd === 'shutdown' ? tr('Proxmox will ask the guest to shut down gracefully.') : tr('Guest services will be unavailable during the reboot.')}</p><div class="modal-actions">${btn('close', tr('Cancel'), '')}${btn('power', tr(actions[cmd][0]), actions[cmd][1], 'primary', `data-id="${esc(id)}" data-cmd="${cmd}"`)}</div>`,
    '.modal-actions [data-act=close]',
  );
}
function setSigninBusy(busy) {
  for (const control of root.querySelectorAll('.signin :is(input, select, button)')) setBusy(control, busy);
}
document.addEventListener('submit', async (e) => {
  if (!['server-form', 'login-form', 'totp-form'].includes(e.target.id)) return;
  e.preventDefault();
  const form = e.target;
  const submit = form.querySelector('[type=submit]');
  if (submit.disabled) return;
  const adding = form.id === 'server-form';
  const verifying = form.id === 'totp-form';
  const label = submit.querySelector('span');
  const idleLabel = label.textContent;
  setSigninBusy(true);
  $('#login-error').textContent = '';
  label.textContent = adding ? tr('Checking server…') : tr('Signing in…');
  try {
    if (adding) {
      state.connection = await call('addServer', form.address.value);
      loginView();
      return;
    }
    const username = verifying ? form.dataset.username : form.username.value.trim();
    let result;
    if (verifying) {
      const verification = call('completeTotp', form.code.value);
      form.code.value = '';
      result = await verification;
    } else {
      result = await call('login', state.connection.origin, username, form.password.value);
      form.password.value = '';
    }
    if (!form.isConnected) return;
    if (result.needsTotp) return loginView('', { username, totp: true });
    if (result.expired) return loginView(tr('The sign-in request expired. Enter your password again.'), { username });
    state.username = result;
    state.page = 'overview';
    state.offline = '';
    shell();
    await refresh();
  } catch (err) {
    if (form.isConnected) {
      $('#login-error').textContent = err.message;
      setSigninBusy(false);
      label.textContent = idleLabel;
      if (verifying) form.code.focus();
    }
  }
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'language-select') {
    const select = e.target;
    setBusy(select, true);
    try {
      applyLanguage(await call('setLanguage', select.value));
      if (state.username) shell();
      else signedOutConnections();
      $('#language-select').focus();
    } catch (error) {
      setBusy(select, false);
      select.value = i18n.language;
      toast(error.message);
    }
    return;
  }
  if (e.target.id === 'node-select') {
    if (dialog.open) closeDialog();
    refresh(e.target.value);
    paint();
  }
  if (e.target.id === 'server-select') {
    const target = e.target.value;
    setSigninBusy(true);
    try {
      if ($('#totp-form')) await call('cancelLogin');
      if (target === 'manage') return signedOutConnections();
      if (target === 'add') return loginView('', { adding: true });
      state.connection = await call('selectServer', target);
      loginView();
    } catch (error) {
      loginView(error.message);
    }
  }
  if (e.target.id === 'close-action') {
    const previous = state.connection.closeAction;
    state.connection.closeAction = e.target.value;
    try {
      await call('setCloseAction', e.target.value);
    } catch (error) {
      state.connection.closeAction = previous;
      paint();
      toast(error.message);
    }
  }
  if (e.target.id === 'task-notifications') {
    try {
      state.connection.taskNotifications = await call('setTaskNotifications', e.target.value);
    } catch (error) {
      paint();
      toast(error.message);
    }
  }
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-nav],[data-act],[data-guest],[data-task]');
  if (!el || el.disabled) return;
  try {
    if (el.matches('tr')) el.querySelector('.resource-name').focus();
    if (el.dataset.nav) return navigate(el.dataset.nav);
    if (el.dataset.guest) return await showGuest(el.dataset.guest);
    if (el.dataset.task !== undefined) return await openTaskFromList(el);
    const { act, id, cmd } = el.dataset;
    if (act === 'pin-guest') {
      const gen = generation;
      setBusy(el, true);
      const favorites = await call('setGuestFavorite', id, el.getAttribute('aria-pressed') !== 'true');
      if (gen === generation && state.data) {
        state.data.favorites = favorites;
        paint();
      }
      return;
    }
    if (act === 'repository') return await call('openRepository');
    if (act === 'latest-release') return await call('openLatestRelease');
    if (act === 'cloudtips') return await call('openCloudTips');
    if (act === 'copy-diagnostics') {
      await call('copyDiagnostics');
      return toast(tr('Diagnostics copied.'));
    }
    if (act === 'settings') return signedOutConnections();
    if (act === 'connect-server') return await connectToSavedServer(el.dataset.origin);
    if (act === 'add-server' || act === 'edit-server') return showSavedServerForm(el.dataset.origin);
    if (act === 'remove-server') return await removeSavedServer(el.dataset.origin);
    if (act === 'back-to-login') return loginView();
    if (act === 'cancel-add') return loginView();
    if (act === 'cancel-login') {
      const { username } = $('#totp-form').dataset;
      setSigninBusy(true);
      try {
        await call('cancelLogin');
      } finally {
        setSigninBusy(false);
      }
      return loginView('', { username });
    }
    if (act === 'refresh') return await refresh();
    if (act === 'new-container') return await showCreateContainer(state.data.node.node);
    if (act === 'close') return closeDialog();
    if (act === 'web' || act === 'guest-web') return await call('web', id);
    if (act === 'show-password') {
      const field = $('[name=password]');
      field.type = field.type === 'password' ? 'text' : 'password';
      el.innerHTML = icon(field.type === 'text' ? 'eye-off' : 'eye', 17);
      el.title = el.ariaLabel = field.type === 'text' ? tr('Hide password') : tr('Show password');
      return;
    }
    if (act === 'logout') {
      setBusy(el, true);
      await call('logout');
      signedOut();
      return;
    }
    if (act === 'confirm-power') return confirmPower(id, cmd);
    if (act === 'power') {
      setBusy(el, true);
      const token = selection;
      const task = await call('power', id, cmd);
      toast(tr('Proxmox accepted the command.'));
      if (token === selection && dialog.open) await taskDetail(task.node, task.upid);
      await refresh();
    }
  } catch (err) {
    if (dialog.open) {
      let error = dialog.querySelector('.dialog-error');
      if (!error) {
        error = document.createElement('p');
        error.className = 'dialog-error';
        error.setAttribute('role', 'alert');
        dialog.append(error);
      }
      error.textContent = err.message;
    } else toast(err.message);
    if (el.isConnected) setBusy(el, false);
  }
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  if ($('#saved-server-form[aria-busy=true]')) return;
  closeDialog();
});
dialog.addEventListener('click', (e) => {
  if ($('#saved-server-form[aria-busy=true]')) return;
  if (e.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      closeDialog();
  }
});
async function startSession() {
  state.connection = await call('connection');
  state.username = state.connection.username || '';
  if (state.username) {
    shell();
    await refresh();
  } else loginView();
}
async function init() {
  const locale = await call('getLanguage');
  applyLanguage(locale);
  window.desk.onSessionEnded(() => {
    if (state.username) signedOut(tr('Your session has ended. Sign in again.'));
  });
  void checkForUpdate();
  if (locale.choose) firstRunLanguage();
  else await startSession();
  window.addEventListener('online', () => refresh());
}
init().catch((e) => {
  root.textContent = e.message;
});
