'use strict';
const $ = (selector, parent = document) => parent.querySelector(selector);
const root = $('#root');
const dialog = $('#dialog');
const state = {
  connection: null,
  username: '',
  data: null,
  page: 'overview',
  query: '',
  filter: 'all',
  offline: '',
  busy: false,
};
const intervalMs = 1000;
let generation = 0;
let timer;
let wantedNode;
let refreshAgain = false;
let retryMs = intervalMs;
let liveSamples = [];
let sampleNode;

// Retain controls, keyboard focus, text selections and scroll positions between samples.
function setContent(element, html) {
  const next = element.cloneNode(false);
  next.innerHTML = html;
  window.morphdom(element, next, {
    childrenOnly: true,
    getNodeKey: (node) =>
      node.id || (node.nodeName === 'TR' && (node.dataset.task || node.dataset.guest)) || undefined,
    onBeforeElUpdated: (current, updated) => current.id !== 'operation-log' && !current.isEqualNode(updated),
  });
}
function resetMonitor() {
  generation++;
  clearTimeout(timer);
  state.busy = false;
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
  if (!d.status) return;
  const time = d.updated / 1000;
  liveSamples = liveSamples.filter((s) => s.time >= time - 180 && s.time < time);
  if (liveSamples.length && time - liveSamples.at(-1).time > 4) liveSamples.push({ time: time - 0.001 });
  liveSamples.push({
    time,
    cpu: d.status.cpu,
    memused: d.status.memory?.used,
    memtotal: d.status.memory?.total,
  });
}
const pages = {
  overview: ['Обзор узла', 'layout-dashboard'],
  guests: ['VM и контейнеры', 'layers'],
  storage: ['Хранилища', 'hard-drive'],
  tasks: ['Журнал задач', 'list-checks'],
  settings: ['Подключения', 'settings-2'],
};
const statuses = {
  running: 'Запущен',
  stopped: 'Остановлен',
  paused: 'Приостановлен',
  online: 'В сети',
  offline: 'Не в сети',
  available: 'Доступно',
  unknown: 'Неизвестно',
  suspended: 'Приостановлен',
};
const actions = {
  start: ['Запустить', 'play'],
  shutdown: ['Выключить', 'power'],
  reboot: ['Перезагрузить', 'rotate-cw'],
};
const taskNames = {
  vzstart: 'Запуск контейнера',
  vzstop: 'Остановка контейнера',
  vzshutdown: 'Выключение контейнера',
  vzreboot: 'Перезагрузка контейнера',
  qmstart: 'Запуск VM',
  qmshutdown: 'Выключение VM',
  qmstop: 'Остановка VM',
  qmreboot: 'Перезагрузка VM',
  vzdump: 'Резервное копирование',
  aptupdate: 'Обновление списка пакетов',
  vncshell: 'Консоль узла',
  vncproxy: 'Консоль VM',
  vzcreate: 'Создание контейнера',
  vzclone: 'Клонирование контейнера',
  vzmigrate: 'Миграция контейнера',
  vzmount: 'Монтирование контейнера',
  startall: 'Запуск гостей',
  stopall: 'Выключение гостей',
  spiceproxy: 'Консоль SPICE',
  termproxy: 'Терминал',
  download: 'Загрузка файла',
  imgcopy: 'Копирование образа',
};
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (name, size = 18) =>
  `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
const finite = (n) => n !== null && n !== undefined && Number.isFinite(Number(n));
const num = (n, digits = 1) =>
  finite(n) ? Number(n).toLocaleString('ru-RU', { maximumFractionDigits: digits }) : '—';
const pct = (n, total = 1) => (finite(n) && Number(total) > 0 ? (Number(n) / Number(total)) * 100 : null);
const fmtPct = (n) => (finite(n) ? num(n) + ' %' : '—');
const bytes = (n) => {
  if (!finite(n)) return '—';
  const units = ['Б', 'КиБ', 'МиБ', 'ГиБ', 'ТиБ', 'ПиБ'];
  const index = n > 0 ? Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024))) : 0;
  return `${num(n / 1024 ** index)} ${units[index]}`;
};
const uptime = (n) =>
  !finite(n)
    ? '—'
    : n >= 86400
      ? `${Math.floor(n / 86400)} д ${Math.floor(n / 3600) % 24} ч`
      : n >= 3600
        ? `${Math.floor(n / 3600)} ч ${Math.floor(n / 60) % 60} мин`
        : `${Math.floor(n / 60)} мин`;
const timeOf = (ms, seconds = false) =>
  new Date(ms).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
  });
const dateOf = (ms) => new Date(ms).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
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
  `<span class="pill ${['running', 'online', 'available'].includes(status) ? 'green' : ''}"><i></i>${esc(statuses[status] || status || '—')}</span>`;
const btn = (action, label, ico, cls = '', extra = '') =>
  `<button type="button" class="btn ${cls}" data-act="${action}" ${extra}>${ico ? icon(ico, 16) : ''}${esc(label)}</button>`;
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
    signedOut('Сеанс завершён. Войдите снова.');
  }
  throw new Error(result.message);
}
function signedOut(message = '') {
  resetMonitor();
  state.username = '';
  state.data = null;
  state.query = '';
  state.filter = 'all';
  state.offline = '';
  closeDialog();
  loginView(message);
}
function loginView(message = '', adding = !state.connection.origin) {
  const { origin, servers } = state.connection;
  const serverPicker = servers.length ? `<label class="server-picker"><span>Сервер Proxmox</span>
    <select id="server-select">${servers.map((url) =>
      `<option value="${esc(url)}" ${!adding && url === origin ? 'selected' : ''}>${esc(new URL(url).host)}</option>`).join('')}
      <option value="add" ${adding ? 'selected' : ''}>＋ Добавить сервер…</option>
      <option value="manage">Управление серверами…</option>
    </select></label>` : '';
  const serverFields = `<h2 id="signin-title">Добавить сервер</h2>
    <p class="form-intro">Укажите адрес вашего сервера Proxmox VE.</p>
    <label for="server-address">Адрес сервера</label>
    <div class="input-wrap">${icon('server', 17)}<input id="server-address" name="address" placeholder="pve.example.org:8006" autocapitalize="none" spellcheck="false" required></div>
    <p class="field-hint">Для имени или IP-адреса без порта используется 8006. Можно вставить полный HTTPS-адрес.</p>`;
  const credentials = `<h2 id="signin-title">Вход в Proxmox</h2>
    <p class="form-intro">Используйте учётную запись выбранного сервера.</p>
    <label for="username">Пользователь</label>
    <div class="input-wrap">${icon('user-round', 17)}<input id="username" name="username" autocomplete="username" placeholder="root@pam" autocapitalize="none" spellcheck="false" required></div>
    <label for="password">Пароль</label>
    <div class="input-wrap">${icon('lock-keyhole', 17)}<input id="password" name="password" type="password" autocomplete="current-password" placeholder="Введите пароль" required><button type="button" class="iconbtn" data-act="show-password" title="Показать пароль" aria-label="Показать пароль">${icon('eye', 17)}</button></div>`;
  root.innerHTML = `<section class="signin">
    <header class="signin-header">${brand()}${serverPicker}${!adding ? btn('web', 'Веб-интерфейс Proxmox', 'external-link', 'web-link') : ''}</header>
    <div class="signin-layout">
      <section class="signin-art">
        <div class="cover-heading"><div class="platform"><i aria-hidden="true"></i>Proxmox Virtual Environment</div><h1>Локальный <br>сервер</h1></div>
        ${hardware()}
        ${!adding ? `<div class="node-address"><span class="address-icon">${icon('network', 21)}</span><div><small>Адрес сервера</small><span class="endpoint">${esc(origin)}</span></div></div>` : ''}
      </section>
      <div class="signin-main"><form id="${adding ? 'server-form' : 'login-form'}" aria-labelledby="signin-title">
        ${adding ? serverFields : credentials}
        <div id="login-error" role="alert">${esc(message)}</div>
        <button class="btn primary signin-submit" type="submit"><span>${adding ? 'Продолжить' : 'Войти'}</span>${icon('arrow-right', 19)}</button>
        ${adding && origin ? btn('cancel-add', 'Отмена', '', 'plain cancel-add') : ''}
        ${adding ? '' : `<div class="trust">${icon('shield-check', 20)}<div><strong>Проверка сертификата</strong><p>Перед входом клиент сверяет отпечаток SHA-256.</p></div></div>`}
      </form></div>
    </div></section>`;
  $(adding ? '#server-address' : '#username').focus();
}
function shell() {
  const nav = (key) =>
    `<button class="nav ${state.page === key ? 'selected' : ''}" data-nav="${key}" title="${pages[key][0]}" aria-label="${pages[key][0]}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(pages[key][1], 19)}<span>${pages[key][0]}</span></button>`;
  root.innerHTML = `<div class="workspace"><aside class="sidebar">${brand()}<div class="context"><span class="context-mark">${icon('server', 19)}</span><div><strong>Локальный сервер</strong><small>${esc(new URL(state.connection.origin).hostname)}</small></div></div>
    <nav aria-label="Разделы приложения">${['overview', 'guests', 'storage', 'tasks'].map(nav).join('')}</nav><div class="side-bottom">${nav('settings')}
    <div class="account"><div class="avatar">${icon('user-round', 18)}</div><div><strong>${esc(state.username)}</strong><small>Учётная запись</small></div><button class="iconbtn" data-act="logout" aria-label="Выйти" title="Выйти">${icon('log-out', 16)}</button></div></div></aside>
    <div class="workarea"><header class="toolbar"><div class="crumb">${icon('server', 16)}<span>Proxmox VE</span>${icon('chevron-right', 13)}<b id="crumb"></b></div><div class="head-right"><span id="connection-state"></span><span class="divider"></span>${btn('web', 'Веб-интерфейс', 'external-link', 'plain')}</div></header>
    <div id="scroll"><div class="content"><div id="heading"></div><div id="alert"></div><div id="page"></div></div></div></div></div>`;
  paint();
}
function paint() {
  if (!$('#page')) return;
  $('#crumb').textContent = pages[state.page][0];
  const data = state.data;
  setContent(
    $('#connection-state'),
    `<span class="connection-dot ${state.offline ? 'bad' : !data ? 'waiting' : ''}"></span>${state.offline ? 'Нет связи' : data ? 'Подключено' : 'Подключение'}`,
  );
  setContent(
    $('#heading'),
    `<div><h1>${pages[state.page][0]}</h1><div class="subtitle">${
      {
        overview: 'Состояние и производительность сервера',
        guests: 'Виртуальные машины и контейнеры узла',
        storage: 'Доступность и заполнение хранилищ',
        tasks: 'Последние операции на узле',
        settings: 'Сохранённые серверы и текущий сеанс',
      }[state.page]
    }</div></div><div class="refresh-group">${data ? `<span class="updated">Обновлено в ${timeOf(data.updated, true)}</span>` : ''}${btn('refresh', 'Обновить', 'refresh-cw')}</div>`,
  );
  const missing = {
    status: 'состояние узла',
    history: 'история нагрузки',
    lxc: 'контейнеры',
    qemu: 'виртуальные машины',
    storage: 'хранилища',
    tasks: 'журнал задач',
  };
  const warning = state.offline
    ? state.offline + (data ? ' Показаны последние полученные данные.' : '')
    : data?.page === state.page && data.unavailable.length
      ? 'Не удалось обновить: ' + data.unavailable.map((key) => missing[key]).join(', ') + '.'
      : '';
  setContent(
    $('#alert'),
    warning ? `<div class="alert">${icon('triangle-alert', 17)} ${esc(warning)}</div>` : '',
  );
  const views = {
    overview,
    guests: guestPage,
    storage: storagePage,
    tasks: taskPage,
    settings: settingsPage,
  };
  const loading =
    state.page !== 'settings' &&
    (!data || (['tasks', 'overview'].includes(state.page) && data.page !== state.page));
  setContent(
    $('#page'),
    loading
      ? empty(state.offline ? 'Данные сервера недоступны.' : 'Получаем данные узла…')
      : views[state.page](),
  );
}
function hero() {
  const d = state.data,
    n = d.node,
    s = d.status || {};
  return `<div class="hero"><div class="hero-body"><div class="platform"><i aria-hidden="true"></i>Proxmox Virtual Environment</div>
    <div class="hero-name"><h2>${esc(n.node)}</h2>${pill(n.status)}</div>
    <div class="hero-meta"><span>${icon('network', 15)} ${esc(new URL(state.connection.origin).hostname)}</span><span>${icon('layers', 15)} PVE ${esc(d.version.version)}</span><span>${icon('clock-3', 15)} Аптайм ${uptime(s.uptime ?? n.uptime)}</span></div></div>${hardware()}</div>`;
}
function metric(title, ico, value, detail) {
  return `<div class="metric"><div class="metric-head">${icon(ico, 16)}<span>${esc(title)}</span></div><div class="metric-number">${esc(value)}</div><div class="muted metric-detail">${esc(detail)}</div></div>`;
}
function chart() {
  const d = state.data;
  const end = d.updated / 1000;
  const start = end - 3600;
  const boundary = liveSamples[0]?.time ?? end;
  const archived = d.history
    .filter((r) => r.time >= start && r.time < boundary)
    .sort((a, b) => a.time - b.time);
  const data = archived.concat(liveSamples);
  const labels = `<div class="legend"><span><i class="cpu-dot"></i>CPU</span><span><i class="ram-dot"></i>RAM</span></div>`;
  let graph = empty('История измерений недоступна.');
  if (data.length > 1 && data.some((r) => finite(r.cpu) || finite(r.memused))) {
    const xx = (r) => ((r.time - start) / Math.max(1, end - start)) * 600;
    const yy = (v) => 105 - Math.max(0, Math.min(100, v));
    function pathFor(key) {
      let previous = false;
      const parts = [];
      for (const row of data) {
        const value = key === 'cpu' ? pct(row.cpu) : pct(row.memused, row.memtotal);
        if (!finite(value)) {
          previous = false;
          continue;
        }
        parts.push(`${previous ? 'L' : 'M'}${xx(row).toFixed(2)},${yy(value).toFixed(2)}`);
        previous = true;
      }
      return `<path class="series-${key}" d="${parts.join(' ')}" fill="none" vector-effect="non-scaling-stroke" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    graph = `<div class="chart-frame"><div class="y-axis"><span>100%</span><span>50%</span><span>0%</span></div><div class="plot"><svg viewBox="0 0 600 110" preserveAspectRatio="none" role="img" aria-label="Использование CPU и RAM в процентах за последний час">${[5, 30, 55, 80, 105].map((y) => `<line x1="0" x2="600" y1="${y}" y2="${y}" vector-effect="non-scaling-stroke" class="chart-grid"/>`).join('')}${pathFor('ram')}${pathFor('cpu')}</svg>
    <div class="x-axis">${[0, 0.25, 0.5, 0.75, 1].map((p) => `<span>${timeOf((start + p * (end - start)) * 1000)}</span>`).join('')}</div></div></div>`;
  }
  return `<section class="card chart"><div class="card-head"><h2>Нагрузка узла</h2><span class="period">${icon('clock-3', 13)} Последний час</span></div>${labels}${graph}</section>`;
}
function storageSummary() {
  const list = stores();
  return `<section class="card storage-summary"><div class="card-head"><h2>Хранилища</h2><button class="iconbtn" data-nav="storage" title="Все хранилища" aria-label="Все хранилища">${icon('arrow-up-right', 17)}</button></div>
    ${
      list.length
        ? list
            .slice(0, 4)
            .map(
              (s) =>
                `<div class="store-summary-row"><div><span>${icon('hard-drive', 14)} ${esc(s.storage)}</span><b>${fmtPct(pct(s.disk, s.maxdisk))}</b></div>${bar(pct(s.disk, s.maxdisk), 'blue')}</div>`,
            )
            .join('')
        : empty('Хранилища отсутствуют.')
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
  return (
    `<section class="node-panel">${hero()}<div class="metrics">
    ${metric('Процессор', 'cpu', fmtPct(pct(s.cpu ?? n.cpu)), `${num(s.cpuinfo?.cpus ?? n.maxcpu)} логических CPU`)}
    ${metric('Память', 'memory-stick', fmtPct(pct(memory.used ?? n.mem, memory.total ?? n.maxmem)), `${bytes(memory.used ?? n.mem)} из ${bytes(memory.total ?? n.maxmem)}`)}
    ${metric('Корневой диск', 'hard-drive', fmtPct(pct(disk.used ?? n.disk, disk.total ?? n.maxdisk)), `${bytes(disk.used ?? n.disk)} из ${bytes(disk.total ?? n.maxdisk)}`)}
    ${metric('Гости узла', 'layers', num(g.length), `В работе ${running} из ${g.length}`)}</div></section>
    <div class="charts">${chart()}${storageSummary()}</div>
    <section class="card guest-card"><div class="card-head"><div class="title-count"><h2>VM и контейнеры</h2><span class="count">${g.length}</span></div><button class="linkbtn" data-nav="guests">Все ресурсы ${icon('chevron-right', 14)}</button></div>${guestRows(g.slice(0, 5))}</section>`
  );
}
function guestRows(list) {
  if (!list.length) return empty(guests().length ? 'Ничего не найдено. Измените запрос или фильтр.' : 'На узле пока нет виртуальных машин и контейнеров.');
  return `<div class="table-scroll"><table><thead><tr><th>Имя ресурса</th><th>ID</th><th>Тип</th><th>Состояние</th><th>Память</th><th></th></tr></thead><tbody>
    ${list.map((g) => `<tr data-guest="${esc(g.id)}"><td><button class="resource-name" data-guest="${esc(g.id)}"><span class="mini-tile ${g.type === 'lxc' ? 'blue' : 'violet'}">${icon(g.type === 'lxc' ? 'box' : 'monitor', 16)}</span>${esc(guestName(g))}</button></td><td class="mono">${g.vmid}</td><td><span class="tag">${g.template ? 'Шаблон · ' : ''}${guestType(g)}</span></td><td>${pill(g.status)}</td><td>${bytes(g.mem)}</td><td>${icon('chevron-right', 14)}</td></tr>`).join('')}</tbody></table></div>`;
}
function filteredGuests() {
  const term = state.query.trim().toLowerCase();
  return guests().filter(
    (g) =>
      (state.filter === 'all' || g.type === state.filter) &&
      `${guestName(g)} ${g.vmid}`.toLowerCase().includes(term),
  );
}
function guestPage() {
  const filters = [
    ['all', 'Все'],
    ['lxc', 'Контейнеры'],
    ['qemu', 'VM'],
  ];
  const create = state.filter !== 'qemu' ? btn('new-container', 'Создать контейнер', 'box', 'primary',
    state.data?.node.status === 'online' && !state.offline ? '' : 'disabled') : '';
  return `<section class="card guest-card"><div class="filters"><div class="segments" role="group" aria-label="Тип ресурса">${filters.map(([k, v]) => `<button class="${state.filter === k ? 'active' : ''}" aria-pressed="${state.filter === k}" data-filter="${k}">${v}</button>`).join('')}</div><div class="guest-tools"><label class="search">${icon('search', 16)}<input id="search" placeholder="Поиск по имени или ID" aria-label="Поиск по имени или ID" value="${esc(state.query)}"></label>${create}</div></div><div id="guest-results">${guestRows(filteredGuests())}</div></section>`;
}
function storagePage() {
  return `<div class="storage-grid">${
    stores()
      .map(
        (s) =>
          `<section class="card store-card"><div class="store-top"><div class="tile blue">${icon('database', 20)}</div>${pill(s.status)}</div><h2>${esc(s.storage)}</h2><div class="muted">${esc(s.plugintype || s.type)} · ${esc(s.node)}</div><div class="storage-use"><span>Занято ${bytes(s.disk)}</span><b>${fmtPct(pct(s.disk, s.maxdisk))}</b></div>${bar(pct(s.disk, s.maxdisk), 'blue')}<p class="muted">Всего ${bytes(s.maxdisk)}</p></section>`,
      )
      .join('') || empty('Хранилища отсутствуют.')
  }</div>`;
}
function taskPage() {
  const list = state.data.tasks;
  if (state.data.unavailable.includes('tasks')) return empty('Не удалось получить журнал задач.');
  const rows = list.map((t) => `<tr data-task="${esc(t.upid)}">
    <td><button data-task="${esc(t.upid)}" class="resource-name">${icon('terminal', 15)} ${esc(taskNames[t.type] || t.type)} ${esc(t.id || '')}</button></td>
    <td>${dateOf(t.starttime * 1000)} в ${timeOf(t.starttime * 1000)}</td><td class="mono">${esc(t.user)}</td>
    <td><span class="pill ${t.status === 'OK' ? 'green' : t.endtime ? 'error' : 'amber'}"><i></i>${t.status === 'OK' ? 'Успешно' : t.endtime ? 'Ошибка' : 'В работе'}</span></td><td>${icon('chevron-right', 14)}</td></tr>`).join('');
  return `<section class="card guest-card"><div class="card-head"><div class="title-count"><h2>Последние задачи</h2><span class="count">${list.length}</span></div></div>
    ${list.length ? `<div class="table-scroll"><table><thead><tr><th>Операция</th><th>Начало</th><th>Пользователь</th><th>Результат</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : empty('Задач пока нет.')}</section>`;
}
function settingsPage() {
  const d = state.data;
  return `${savedServersCard()}<section class="card settings-card"><div class="card-head"><h2>Параметры подключения</h2><div class="tile teal">${icon('shield-check', 19)}</div></div><dl>${[
    ['Сервер', state.connection.origin],
    ['Учётная запись', state.username],
    ['Версия Proxmox VE', d?.version.version || '—'],
    ['Отпечаток TLS-сертификата (SHA-256)', state.connection.fingerprint],
    ['Обновление данных', 'Ежесекундно, пока приложение открыто'],
  ]
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
    .join('')}</dl>
  ${d?.nodes.length > 1 ? `<label>Активный узел<select id="node-select">${d.nodes.map((n) => `<option ${n.node === d.node.node ? 'selected' : ''}>${esc(n.node)}</option>`).join('')}</select></label>` : ''}
  <label class="close-setting">При нажатии на крестик<select id="close-action">
    ${[['ask', 'Спрашивать каждый раз'], ['tray', 'Сворачивать в трей'], ['quit', 'Закрывать приложение']].map(([value, label]) =>
      `<option value="${value}" ${value === state.connection.closeAction ? 'selected' : ''}>${label}</option>`).join('')}
  </select></label>
  <div class="card-foot">${btn('logout', 'Выйти из учётной записи', 'log-out')}</div></section>`;
}
async function refresh(selected) {
  if (!state.username) return;
  if (selected) wantedNode = selected;
  clearTimeout(timer);
  if (state.busy) {
    refreshAgain = true;
    return;
  }
  const gen = generation,
    page = state.page,
    node = wantedNode;
  const started = performance.now();
  state.busy = true;
  try {
    const data = await call('snapshot', node, page);
    if (gen !== generation || page !== state.page || node !== wantedNode) return;
    wantedNode = data.node.node;
    state.data = data;
    state.offline = '';
    retryMs = intervalMs;
    recordSample(data);
  } catch (e) {
    if (gen === generation && page === state.page && node === wantedNode) {
      state.offline = e.message;
      retryMs = Math.min(10000, retryMs * 2);
    }
  } finally {
    if (gen === generation && state.username) {
      state.busy = false;
      const delay = refreshAgain ? 0 : Math.max(50, retryMs - (performance.now() - started));
      refreshAgain = false;
      timer = setTimeout(refresh, delay);
      paint();
    }
  }
}
function navigate(page) {
  if (!pages[page]) return;
  state.page = page;
  shell();
  $('#scroll').scrollTop = 0;
  refresh();
}
function closeDialog() {
  stopDialogWatch();
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
}
const closeButton = () =>
  `<button class="iconbtn" data-act="close" aria-label="Закрыть">${icon('x', 19)}</button>`;
function modal(html) {
  setContent(dialog, html);
  if (!dialog.open) dialog.showModal();
}
function details(items) {
  return `<dl>${items.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
let selection = 0;
let dialogTimer;
function stopDialogWatch() {
  selection++;
  clearTimeout(dialogTimer);
}
function watchDialog(head, read, loading = empty('Загружаем данные…')) {
  stopDialogWatch();
  const token = selection;
  const current = () => token === selection && dialog.open;
  modal(head + loading);
  let retry = intervalMs;
  async function sample() {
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
        dialog.append(message);
      }
      message.textContent = error.message;
      delay = retry;
      retry = Math.min(retry * 2, 10000);
    }
    if (current() && delay != null)
      dialogTimer = setTimeout(sample, Math.max(50, delay - (performance.now() - started)));
  }
  return sample();
}
function showGuest(id) {
  const initial = guests().find((x) => x.id === id);
  if (!initial) return;
  if (initial.type === 'lxc') return showContainer(initial);
  const heading = (g) =>
    `<div class="dialog-head"><div class="tile blue">${icon(g.type === 'lxc' ? 'box' : 'monitor', 22)}</div>${closeButton()}</div><div class="eyebrow">${guestType(g)} · ${g.vmid}</div><h2>${esc(guestName(g))}</h2>`;
  return watchDialog(heading(initial), async (current) => {
    const s = await call('guestStatus', id);
    if (!current()) return;
    const g = guests().find((x) => x.id === id) || initial;
    const seconds = Number(s.uptime);
    const elapsed = finite(s.uptime)
      ? `${Math.floor(seconds / 86400)} д ${[Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60].map((n) => String(n).padStart(2, '0')).join(':')}`
      : '—';
    modal(
      `${heading(g)}${pill(s.status)}${details([
        ['Узел', g.node],
        ['Процессор', `${num(s.cpus ?? g.maxcpu)} CPU · ${fmtPct(pct(s.cpu))}`],
        ['Память', `${bytes(s.mem)} из ${bytes(s.maxmem)}`],
        ['Время работы', elapsed],
        ['Корневой диск', bytes(s.maxdisk ?? g.maxdisk)],
      ])}<div class="modal-actions">${guestActions(g, s.status)}</div>`,
    );
    return intervalMs;
  });
}
function guestActions(g, status) {
  const commands = g.template ? [] : status === 'stopped' ? ['start'] : status === 'running' ? ['reboot', 'shutdown'] : [];
  const target = `data-id="${esc(g.id)}"`;
  return commands.map((cmd) => btn('confirm-power', ...actions[cmd], '', target + ` data-cmd="${cmd}"`)).join('')
    + btn('guest-web', 'Открыть в Proxmox', 'external-link', 'subtle', target);
}
function confirmPower(id, cmd) {
  const g = guests().find((x) => x.id === id);
  if (!g || !Object.hasOwn(actions, cmd)) return;
  stopDialogWatch();
  modal(
    `<div class="dialog-head"><div class="tile orange">${icon(actions[cmd][1], 22)}</div>${closeButton()}</div><h2>${actions[cmd][0]} ${esc(guestName(g))}?</h2><p class="muted">${guestType(g)} ${g.vmid} · ${esc(g.node)}</p><p>${cmd === 'start' ? 'Proxmox запустит гостевую систему.' : cmd === 'shutdown' ? 'Proxmox отправит гостевой системе команду штатного выключения.' : 'Во время перезагрузки сервисы гостевой системы будут недоступны.'}</p><div class="modal-actions">${btn('close', 'Отмена', '')}${btn('power', actions[cmd][0], actions[cmd][1], 'primary', `data-id="${esc(id)}" data-cmd="${cmd}"`)}</div>`,
  );
}
function taskDetail(node, upid, next) {
  const head = `<div class="dialog-head"><div class="tile blue">${icon('terminal', 20)}</div>${closeButton()}</div><h2>Журнал операции</h2>`;
  let cursor = 0;
  return watchDialog(head, async (current) => {
    const { status, log, more } = await call('task', node, upid, cursor);
    if (!current()) return;
    modal(
      head +
        details([
          ['Операция', taskNames[status.type] || status.type],
          ['Узел', node],
          ['Результат', status.exitstatus || 'В работе'],
        ]) +
        `<pre id="operation-log" aria-label="Вывод операции"></pre>` +
        (next && !more && status.status === 'stopped' ? btn('task-next', next.label, 'arrow-right') : ''),
    );
    const box = $('#operation-log');
    if (log.length) {
      const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight <= 3;
      const text = log.map((row) => row.t).join('\n');
      if (!cursor) box.textContent = text;
      else box.append(document.createTextNode('\n' + text));
      cursor += log.length;
      if (atEnd) box.scrollTop = box.scrollHeight;
    } else if (!cursor) box.textContent = 'Журнал пуст.';
    const nextButton = $('[data-act=task-next]', dialog);
    if (nextButton) nextButton.onclick = () => next.run(status.exitstatus === 'OK');
    if (more) return 0;
    return status.status === 'running' ? intervalMs : null;
  });
}
function setSigninBusy(busy) {
  for (const control of root.querySelectorAll('.signin :is(input, select, button)')) control.disabled = busy;
}
document.addEventListener('submit', async (e) => {
  if (!['server-form', 'login-form'].includes(e.target.id)) return;
  e.preventDefault();
  const form = e.target;
  const submit = form.querySelector('[type=submit]');
  if (submit.disabled) return;
  const adding = form.id === 'server-form';
  const label = submit.querySelector('span');
  const idleLabel = label.textContent;
  setSigninBusy(true);
  $('#login-error').textContent = '';
  label.textContent = adding ? 'Проверяем сервер…' : 'Входим…';
  try {
    if (adding) {
      state.connection = await call('addServer', form.address.value);
      loginView();
      return;
    }
    state.username = await call('login', state.connection.origin, form.username.value, form.password.value);
    form.password.value = '';
    state.page = 'overview';
    state.offline = '';
    shell();
    await refresh();
  } catch (err) {
    if (form.isConnected) {
      $('#login-error').textContent = err.message;
      setSigninBusy(false);
      label.textContent = idleLabel;
    }
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    state.query = e.target.value;
    $('#guest-results').innerHTML = guestRows(filteredGuests());
  }
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'node-select') refresh(e.target.value);
  if (e.target.id === 'server-select') {
    if (e.target.value === 'manage') return signedOutConnections();
    if (e.target.value === 'add') return loginView('', true);
    setSigninBusy(true);
    try {
      state.connection = await call('selectServer', e.target.value);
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
});
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-nav],[data-act],[data-guest],[data-filter],[data-task]');
  if (!el || el.disabled) return;
  try {
    if (el.dataset.nav) return navigate(el.dataset.nav);
    if (el.dataset.guest) return await showGuest(el.dataset.guest);
    if (el.dataset.filter) {
      state.filter = el.dataset.filter;
      paint();
      return;
    }
    if (el.dataset.task !== undefined) {
      const t = state.data.tasks.find((row) => row.upid === el.dataset.task);
      if (t) return await taskDetail(t.node, t.upid);
      return;
    }
    const { act, id, cmd } = el.dataset;
    if (act === 'connect-server') return await connectToSavedServer(el.dataset.origin);
    if (act === 'add-server' || act === 'edit-server') return showSavedServerForm(el.dataset.origin);
    if (act === 'remove-server') return await removeSavedServer(el.dataset.origin);
    if (act === 'back-to-login') return loginView();
    if (act === 'cancel-add') return loginView();
    if (act === 'refresh') return await refresh();
    if (act === 'new-container') return await showCreateContainer(state.data.node.node);
    if (act === 'close') return closeDialog();
    if (act === 'web' || act === 'guest-web') return await call('web', id);
    if (act === 'show-password') {
      const field = $('[name=password]');
      field.type = field.type === 'password' ? 'text' : 'password';
      el.innerHTML = icon(field.type === 'text' ? 'eye-off' : 'eye', 17);
      el.title = el.ariaLabel = field.type === 'text' ? 'Скрыть пароль' : 'Показать пароль';
      return;
    }
    if (act === 'logout') {
      el.disabled = true;
      await call('logout');
      signedOut();
      return;
    }
    if (act === 'confirm-power') return confirmPower(id, cmd);
    if (act === 'power') {
      el.disabled = true;
      const token = selection;
      const task = await call('power', id, cmd);
      toast('Proxmox принял команду.');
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
    if (el.isConnected) el.disabled = false;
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
async function init() {
  state.connection = await call('connection');
  state.username = state.connection.username || '';
  if (state.username) {
    shell();
    await refresh();
  } else loginView();
  window.addEventListener('online', () => refresh());
  window.addEventListener('focus', () => refresh());
}
init().catch((e) => {
  root.textContent = e.message;
});
