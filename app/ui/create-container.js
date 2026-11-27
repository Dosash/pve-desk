'use strict';

function selectOption(value, label = value, selected = false) {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
}

async function showCreateContainer(node, preferredTemplate) {
  stopDialogWatch();
  const token = selection;
  const current = () => token === selection && dialog.open;
  const heading = `<header class="ct-heading"><span class="tile blue">${icon('box', 22)}</span>
    <div><div class="eyebrow">Узел ${esc(node)} · LXC</div><h2>Создать контейнер</h2></div>${closeButton()}</header>`;
  const show = (body) => modal(`<section id="ct-create">${heading}${body}</section>`);
  const retry = () => showCreateContainer(node, preferredTemplate);
  show('<p role="status">Получаем шаблоны и ресурсы узла…</p>');
  let options;
  try {
    options = await call('containerCreateOptions', node);
  } catch (error) {
    if (current()) {
      show(`<p class="dialog-error" role="alert">${esc(error.message)}</p>${btn('retry-options', 'Повторить', 'refresh-cw')}`);
      $('[data-act=retry-options]', dialog).onclick = retry;
    }
    return;
  }
  if (!current()) return;
  const { nextId, disks, templateStores, templates, bridges, warnings } = options;
  const warning = warnings.map((message) => `<p class="dialog-error">${esc(message)}</p>`).join('');
  if (!disks.length || !templates.length) {
    const missing = !disks.length ? 'На узле нет доступного хранилища для дисков контейнеров (rootdir).'
      : !templateStores.length ? 'На узле нет доступного хранилища для шаблонов контейнеров (vztmpl).'
      : 'На доступных хранилищах не найдено шаблонов ОС. Выберите шаблон из каталога Proxmox, чтобы скачать его на узел.';
    const canDownload = disks.length && templateStores.length;
    show(warning + `<p>${esc(missing)}</p><div class="modal-actions">${canDownload ? btn('ct-catalog', 'Выбрать шаблон', 'box', 'primary') : ''}
      ${btn('retry-options', 'Обновить', 'refresh-cw')}</div>`);
    $('[data-act=retry-options]', dialog).onclick = retry;
    if (canDownload) $('[data-act=ct-catalog]', dialog).onclick = () => showTemplateCatalog(node, templateStores);
    return;
  }
  const templateList = templates.map((volume) => {
    const [store, filename] = volume.split(':vztmpl/');
    return selectOption(volume, filename + ' · ' + store, volume === preferredTemplate || templates.length === 1);
  }).join('');
  const initialDiskGiB = 8;
  const suggestedStore = disks.find((store) => Number(store.avail) >= initialDiskGiB * 1024 ** 3)?.storage;
  show(warning + `<form id="create-lxc-form">
    <fieldset class="create-fields"><legend>Контейнер</legend>
      <label>ID контейнера<input type="number" name="vmid" min="100" max="999999999" required value="${esc(nextId)}"></label>
      <label>Имя хоста<input name="hostname" required maxlength="253" placeholder="web-01" autocomplete="off"></label>
      <label class="wide">Шаблон ОС<select name="template" required>${selectOption('', 'Выберите шаблон')}${templateList}</select></label>
      <label class="wide">Пароль root <span class="muted">(необязательно)</span><input name="password" type="password" autocomplete="new-password" minlength="5" placeholder="От 5 символов"></label>
    </fieldset>
    <fieldset class="create-fields"><legend>Ресурсы</legend>
      <label>Ядра CPU<input type="number" name="cores" min="1" max="8192" required value="1"></label>
      <label>Память, МиБ<input type="number" name="memory" min="16" required value="512"></label>
      <label>Хранилище диска<select name="storage" required>${suggestedStore ? '' : selectOption('', 'Выберите хранилище')}${disks.map((d) => selectOption(d.storage, d.storage + (finite(d.avail) ? ' · свободно ' + bytes(d.avail) : ''), d.storage === suggestedStore)).join('')}</select></label>
      <label>Диск, ГиБ<input type="number" name="disk" min="1" required value="${initialDiskGiB}"></label>
    </fieldset>
    <fieldset class="create-fields"><legend>Сеть</legend>
      <label>Режим IPv4<select name="ipMode">${bridges.length ? selectOption('dhcp', 'Автоматически (DHCP)') + selectOption('static', 'Статический адрес') : ''}${selectOption('none', 'Без сетевого интерфейса')}</select></label>
      <label data-bridge>Сетевой мост<select name="bridge">${bridges.map((b) => selectOption(b, b, b === 'vmbr0')).join('')}</select></label>
      <label data-static hidden>IPv4-адрес с префиксом<input name="address" placeholder="192.0.2.50/24"></label>
      <label data-static hidden>Шлюз (необязательно)<input name="gateway" placeholder="192.0.2.1"></label>
    </fieldset>
    <label class="start-container"><input type="checkbox" name="start">Запустить после создания</label>
    <p class="create-error" role="alert"></p>
    <div class="modal-actions">${btn('close', 'Отмена', '')}<button type="submit" class="btn primary">Создать контейнер</button></div>
  </form>`);
  const form = $('#create-lxc-form');
  const fields = form.elements;
  const updateNetwork = () => {
    $('[data-bridge]', form).hidden = fields.ipMode.value === 'none';
    for (const field of form.querySelectorAll('[data-static]')) field.hidden = fields.ipMode.value !== 'static';
    fields.address.required = fields.ipMode.value === 'static';
  };
  fields.ipMode.onchange = updateNetwork;
  updateNetwork();
  fields.hostname.focus();
  form.onsubmit = async (event) => {
    event.preventDefault();
    const submit = $('[type=submit]', form);
    if (submit.disabled) return;
    const input = Object.fromEntries(new FormData(form));
    for (const key of ['vmid', 'cores', 'memory', 'disk']) input[key] = Number(input[key]);
    input.hostname = input.hostname.trim();
    input.start = fields.start.checked;
    submit.disabled = true;
    submit.textContent = 'Отправляем…';
    const message = $('.create-error', form);
    message.textContent = '';
    try {
      const task = await call('createContainer', node, input);
      fields.password.value = '';
      if (!current()) return;
      state.filter = 'lxc';
      state.query = '';
      paint();
      void refresh();
      await taskDetail(task.node, task.upid, { label: 'К контейнерам', run: closeDialog });
    } catch (error) {
      if (current()) {
        message.textContent = error.message;
        submit.disabled = false;
        submit.textContent = 'Создать контейнер';
      }
    }
  };
}

async function showTemplateCatalog(node, stores) {
  stopDialogWatch();
  const token = selection;
  const current = () => token === selection && dialog.open;
  const head = `<div class="dialog-head"><div class="eyebrow">Узел ${esc(node)}</div>${closeButton()}</div><h2>Скачать шаблон ОС</h2>`;
  modal(head + '<p role="status">Загружаем каталог Proxmox…</p>');
  let catalog;
  let errorText;
  try {
    catalog = await call('containerTemplateCatalog', node);
  } catch (error) {
    errorText = error.message;
  }
  if (!current()) return;
  const available = catalog?.length;
  modal(head + `<form id="ct-download"><div class="create-fields">
    ${available ? `<label class="wide">Шаблон из каталога<select name="template" required>${selectOption('', 'Выберите шаблон')}${catalog.map((t) => selectOption(t)).join('')}</select></label>
    <label class="wide">Хранилище шаблонов<select name="storage">${stores.map((s) => selectOption(s)).join('')}</select></label>` : ''}
    </div><p class="create-error" role="alert">${esc(errorText || (available ? '' : 'Каталог шаблонов на узле пуст.'))}</p>
    <div class="modal-actions">${btn('ct-back-create', 'Назад', '')}${available ? '<button type="submit" class="btn primary">Скачать шаблон</button>' : ''}</div></form>`);
  const form = $('#ct-download');
  $('[data-act=ct-back-create]', form).onclick = () => showCreateContainer(node);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const submit = $('[type=submit]', form);
    if (!submit || submit.disabled) return;
    submit.disabled = true;
    const { storage, template } = Object.fromEntries(new FormData(form));
    try {
      const task = await call('downloadContainerTemplate', node, storage, template);
      if (current()) await taskDetail(node, task.upid, {
        label: 'Вернуться к созданию',
        run: (ok) => showCreateContainer(node, ok ? storage + ':vztmpl/' + template : undefined),
      });
    } catch (error) {
      if (current()) {
        $('.create-error', form).textContent = error.message;
        submit.disabled = false;
      }
    }
  };
}
