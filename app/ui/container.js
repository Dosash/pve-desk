'use strict';

const containerSections = { overview: 'Обзор', network: 'Сеть', config: 'Конфигурация' };
const configLabels = {
  hostname: 'Имя хоста', ostype: 'Операционная система', arch: 'Архитектура', cores: 'Ядра CPU',
  memory: 'Память, МиБ', swap: 'Подкачка, МиБ', rootfs: 'Корневой диск', onboot: 'Автозапуск',
  startup: 'Порядок запуска', unprivileged: 'Непривилегированный контейнер', features: 'Возможности LXC',
  cpulimit: 'Лимит CPU', cpuunits: 'Вес CPU', nameserver: 'DNS-серверы', searchdomain: 'Поисковый домен',
  tags: 'Метки', cmode: 'Режим консоли', protection: 'Защита', lock: 'Блокировка',
};

function containerFields(object, labels = {}, omit = []) {
  const rows = Object.entries(object).filter(([key]) => !omit.includes(key));
  rows.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  return rows.length ? details(rows.map(([key, value]) => [
    Object.hasOwn(labels, key) ? labels[key] + ' (' + key + ')' : key,
    typeof value === 'object' ? JSON.stringify(value, null, 2) : value,
  ])) : '<p class="muted">Нет параметров.</p>';
}

function interfaceDetails(interfaces) {
  if (!interfaces.length) return '<p class="muted">Узел не вернул сетевых интерфейсов.</p>';
  return interfaces.map((net) => {
    const addresses = (net['ip-addresses'] || []).map((ip) => [
      ip['ip-address-type'] === 'inet6' || ip['ip-address-type'] === 'ipv6' ? 'IPv6' : 'IPv4',
      ip['ip-address'] + (ip.prefix == null ? '' : '/' + ip.prefix),
    ]);
    if (!addresses.length) {
      if (net.inet) addresses.push(['IPv4', net.inet]);
      if (net.inet6) addresses.push(['IPv6', net.inet6]);
    }
    return '<h4>' + esc(net.name) + '</h4>' + details([
      ['MAC', net['hardware-address'] || net.hwaddr || '—'], ...addresses,
    ]);
  }).join('');
}

function showContainer(guest, notice = '') {
  const id = guest.id;
  let section = 'overview';
  const data = {};
  const errors = {};
  const pending = new Set();
  let nextConfig = 0;
  let nextNetwork = 0;
  let openingConsole = false;
  const shell = `<section id="container-sheet" aria-labelledby="ct-name">
    <header class="ct-heading"><div class="tile blue">${icon('box', 22)}</div><div>
      <div class="eyebrow">${guest.template ? 'Шаблон LXC' : 'Контейнер LXC'} ${esc(guest.vmid)} · ${esc(guest.node)}</div>
      <h2 id="ct-name">${esc(guestName(guest))}</h2></div>${closeButton()}</header>
    <div id="ct-actions" class="modal-actions"></div><div id="ct-action-error" role="alert"></div>
    <div class="ct-sections" role="group" aria-label="Разделы карточки"></div>
    <div id="ct-panel"></div></section>`;

  function errorFor(key) {
    return errors[key] ? `<p class="dialog-error" role="status">${esc(errors[key])}</p>` : '';
  }
  function render() {
    const s = data.status || {};
    const c = data.config;
    const running = s.status === 'running' && !guest.template && !errors.status;
    const displayName = s.name || c?.hostname || guestName(guest);
    $('#ct-name').textContent = displayName;
    const consoleButton = guest.template ? '' : btn('ct-console', openingConsole ? 'Открываем…' : 'Консоль', 'terminal', 'primary',
      running && !openingConsole ? '' : 'disabled title="Консоль доступна у запущенного контейнера"');
    setContent($('#ct-actions'), pill(s.status || guest.status) + consoleButton + guestActions(guest, errors.status ? null : s.status));
    setContent($('.ct-sections', dialog), Object.entries(containerSections).map(([key, label]) =>
      `<button type="button" data-section="${key}" aria-pressed="${key === section}">${label}</button>`).join(''));
    const loading = '<p class="muted">Загружаем данные…</p>';
    const configMessage = errorFor('config') || (c ? '' : loading);
    let content;
    if (section === 'overview') {
      const edit = c?.digest ? btn('ct-edit', 'Редактировать', '', 'subtle') : '';
      const note = c?.description ? `<p class="ct-note">${esc(c.description)}</p>` : c ? '<p class="muted">Примечание не добавлено.</p>' : '';
      const usage = (used, total) => `${bytes(used)} из ${bytes(total)}`;
      content = `<section class="ct-notes"><div class="card-head"><h3>Примечание</h3>${edit}</div>${configMessage}${note}
        ${notice ? '<small role="status">' + esc(notice) + '</small>' : ''}</section>
        <div class="ct-columns"><section><h3>Ресурсы</h3>${details([
          ['Процессор', num(s.cpus ?? c?.cores ?? guest.maxcpu) + ' CPU · ' + fmtPct(pct(s.cpu))],
          ['Память', usage(s.mem, s.maxmem ?? guest.maxmem)], ['Подкачка', usage(s.swap, s.maxswap)],
          ['Корневой диск', usage(s.disk, s.maxdisk ?? guest.maxdisk)],
          ['Чтение / запись', bytes(s.diskread) + ' / ' + bytes(s.diskwrite)],
          ['Приём / передача', bytes(s.netin) + ' / ' + bytes(s.netout)],
        ])}</section><section><h3>Система</h3>${details([
          ['Имя хоста', c?.hostname || displayName], ['ОС', c?.ostype ?? '—'], ['Архитектура', c?.arch ?? '—'],
          ['Автозапуск', c ? (Number(c.onboot) ? 'Включён' : 'Выключен') : '—'],
          ['Время работы', uptime(s.uptime)], ['Метки', c?.tags?.split(';').join(', ') || '—'],
        ])}</section></div>`;
    } else if (section === 'network') {
      const settings = Object.entries(c || {}).filter(([key]) => /^net\d+$/.test(key) || ['nameserver', 'searchdomain'].includes(key));
      const live = s.status === 'running' ? errorFor('interfaces') || (data.interfaces ? interfaceDetails(data.interfaces) : loading)
        : s.status ? '<p class="muted">Текущие адреса доступны у запущенного контейнера.</p>' : '';
      content = `<h3>Интерфейсы и IP-адреса</h3>${live}<h3>Настройки сети</h3>${configMessage}
        ${c ? containerFields(Object.fromEntries(settings), configLabels) : ''}`;
    } else {
      const inventory = guests().find((item) => item.id === id) || guest;
      content = `<h3>Настройки LXC</h3>${configMessage}${c ? containerFields(c, configLabels, ['description', 'digest']) : ''}
        <h3>Показатели Proxmox</h3>${containerFields({ ...inventory, ...s }, {}, ['description', 'digest'])}`;
    }
    setContent($('#ct-panel'), errorFor('status') + content);
  }

  async function read(key, method, current) {
    if (pending.has(key)) return;
    pending.add(key);
    try {
      const value = await call(method, id);
      if (current()) {
        data[key] = value;
        errors[key] = '';
      }
    } catch (error) {
      if (current()) errors[key] = error.message;
    } finally {
      pending.delete(key);
      if (current()) render();
    }
  }

  function readNetwork(current) {
    if (section === 'network' && data.status?.status === 'running' && Date.now() >= nextNetwork) {
      nextNetwork = Date.now() + 15000;
      void read('interfaces', 'containerInterfaces', current);
    }
  }
  const watching = watchDialog(shell, async (current) => {
    if (Date.now() >= nextConfig) {
      nextConfig = Date.now() + 15000;
      void read('config', 'containerConfig', current);
    }
    await read('status', 'guestStatus', current);
    if (current()) {
      if (data.status?.status !== 'running') {
        delete data.interfaces;
        nextNetwork = 0;
      }
      readNetwork(current);
    }
    return errors.status ? 3000 : intervalMs;
  }, '');
  const token = selection;
  const current = () => dialog.open && selection === token;
  render();
  $('#container-sheet').onclick = async (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.section) {
      section = button.dataset.section;
      render();
      readNetwork(current);
    } else if (button.dataset.act === 'ct-edit' && data.config) {
      editContainerNote(guest, data.config);
    } else if (button.dataset.act === 'ct-console') {
      openingConsole = true;
      $('#ct-action-error').textContent = '';
      render();
      try {
        await call('containerConsole', id);
      } catch (error) {
        if (current()) $('#ct-action-error').textContent = error.message;
      } finally {
        openingConsole = false;
        if (current()) render();
      }
    }
  };
  return watching;
}

function editContainerNote(guest, config) {
  stopDialogWatch();
  const token = selection;
  modal(`<form id="ct-editor"><div class="dialog-head"><div class="eyebrow">LXC ${esc(guest.vmid)} · ${esc(guestName(guest))}</div>${closeButton()}</div>
    <h2><label for="ct-draft">Примечание</label></h2>
    <textarea id="ct-draft" rows="9"></textarea><div id="ct-save-error" role="alert"></div>
    <div class="modal-actions"><button class="btn primary" type="submit">Сохранить</button>
    ${btn('ct-back', 'Отмена', '')}</div></form>`);
  const form = $('#ct-editor');
  const draft = $('#ct-draft');
  const submit = $('button[type=submit]', form);
  const back = $('[data-act=ct-back]', form);
  draft.value = config.description || '';
  draft.focus();
  back.onclick = () => showContainer(guest);
  let digest = config.digest;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = back.disabled = draft.readOnly = true;
    const errorBox = $('#ct-save-error');
    errorBox.textContent = '';
    submit.textContent = 'Сохраняем…';
    let saveLabel = 'Сохранить';
    try {
      await call('saveContainerNote', guest.id, draft.value, digest);
      if (token === selection) showContainer(guest, 'Примечание сохранено.');
    } catch (error) {
      if (token !== selection) return;
      errorBox.textContent = error.message;
      try {
        const latest = await call('containerConfig', guest.id);
        if (token === selection && latest.digest !== digest) {
          digest = latest.digest;
          errorBox.textContent = 'Конфигурация изменилась. Примечание на сервере:\n' + (latest.description || '(пусто)');
          saveLabel = 'Сохранить мой вариант';
        }
      } catch { /* Keep the original save error and the draft. */ }
    } finally {
      if (token === selection) {
        submit.disabled = back.disabled = draft.readOnly = false;
        submit.textContent = saveLabel;
      }
    }
  };
}
