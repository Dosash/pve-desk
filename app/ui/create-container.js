'use strict';

function selectOption(value, label = value, selected = false) {
  return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
}

async function showCreateContainer(node, preferredTemplate) {
  stopDialogWatch();
  const token = selection;
  const current = () => token === selection && dialog.open;
  const heading = `<header class="ct-heading"><span class="tile blue">${icon('box', 22)}</span>
    <div><div class="eyebrow">${tr('Node')} ${esc(node)} · LXC</div><h2 id="dialog-title" tabindex="-1">${tr('Create container')}</h2></div>${closeButton()}</header>`;
  const show = (body) => modal(`<section id="ct-create">${heading}${body}</section>`);
  const retry = () => showCreateContainer(node, preferredTemplate);
  show(`<p role="status">${tr('Loading templates and node resources…')}</p>`);
  let options;
  try {
    options = await call('containerCreateOptions', node);
  } catch (error) {
    if (current()) {
      show(`<p class="dialog-error" role="alert">${esc(error.message)}</p>${btn('retry-options', tr('Retry'), 'refresh-cw')}`);
      $('[data-act=retry-options]', dialog).onclick = retry;
    }
    return;
  }
  if (!current()) return;
  const { nextId, disks, templateStores, templates, bridges, warnings } = options;
  const warning = warnings.map((message) => `<p class="dialog-error">${esc(message)}</p>`).join('');
  if (!disks.length || !templates.length) {
    const missing = !disks.length ? tr('No storage for container disks (rootdir) is available on this node.')
      : !templateStores.length ? tr('No storage for container templates (vztmpl) is available on this node.')
      : tr('No OS templates were found. Choose one from the Proxmox catalog to download it to this node.');
    const canDownload = disks.length && templateStores.length;
    show(warning + `<p>${esc(missing)}</p><div class="modal-actions">${canDownload ? btn('ct-catalog', tr('Browse templates'), 'box', 'primary') : ''}
      ${btn('retry-options', tr('Refresh'), 'refresh-cw')}</div>`);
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
    <fieldset class="create-fields"><legend>${tr('Container')}</legend>
      <label>${tr('Container ID')}<input type="number" name="vmid" min="100" max="999999999" required value="${esc(nextId)}"></label>
      <label>${tr('Hostname')}<input name="hostname" required maxlength="253" placeholder="web-01" autocomplete="off"></label>
      <label class="wide">${tr('OS template')}<select name="template" required>${selectOption('', tr('Choose a template'))}${templateList}</select></label>
      <label class="wide">${tr('Root password')} <span class="muted">${tr('(optional)')}</span><input name="password" type="password" autocomplete="new-password" minlength="5" placeholder="${esc(tr('At least 5 characters'))}"></label>
    </fieldset>
    <fieldset class="create-fields"><legend>${tr('Resources')}</legend>
      <label>${tr('CPU cores')}<input type="number" name="cores" min="1" max="8192" required value="1"></label>
      <label>${tr('Memory (MiB)')}<input type="number" name="memory" min="16" required value="512"></label>
      <label>${tr('Disk storage')}<select name="storage" required>${suggestedStore ? '' : selectOption('', tr('Choose storage'))}${disks.map((d) => selectOption(d.storage, d.storage + (finite(d.avail) ? ' · ' + tr('Free: {size}', { size: bytes(d.avail) }) : ''), d.storage === suggestedStore)).join('')}</select></label>
      <label>${tr('Disk (GiB)')}<input type="number" name="disk" min="1" required value="${initialDiskGiB}"></label>
    </fieldset>
    <fieldset class="create-fields"><legend>${tr('Network')}</legend>
      <label>${tr('IPv4 mode')}<select name="ipMode">${bridges.length ? selectOption('dhcp', tr('Automatic (DHCP)')) + selectOption('static', tr('Static address')) : ''}${selectOption('none', tr('No network interface'))}</select></label>
      <label data-bridge>${tr('Network bridge')}<select name="bridge">${bridges.map((b) => selectOption(b, b, b === 'vmbr0')).join('')}</select></label>
      <label data-static hidden>${tr('IPv4 address with prefix')}<input name="address" placeholder="192.0.2.50/24"></label>
      <label data-static hidden>${tr('Gateway (optional)')}<input name="gateway" placeholder="192.0.2.1"></label>
    </fieldset>
    <label class="start-container"><input type="checkbox" name="start">${tr('Start after creation')}</label>
    <p class="create-error" role="alert"></p>
    <div class="modal-actions">${btn('close', tr('Cancel'), '')}<button type="submit" class="btn primary">${tr('Create container')}</button></div>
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
    setBusy(submit, true);
    submit.textContent = tr('Submitting…');
    const message = $('.create-error', form);
    message.textContent = '';
    try {
      const task = await call('createContainer', node, input);
      fields.password.value = '';
      if (!current()) return;
      delete state.lists.guests;
      listState('guests').filter = 'lxc';
      paint();
      void refresh();
      await taskDetail(task.node, task.upid, { label: tr('Back to containers'), run: closeDialog });
    } catch (error) {
      if (current()) {
        message.textContent = error.message;
        setBusy(submit, false);
        submit.textContent = tr('Create container');
      }
    }
  };
}

async function showTemplateCatalog(node, stores) {
  stopDialogWatch();
  const token = selection;
  const current = () => token === selection && dialog.open;
  const head = `<div class="dialog-head"><div class="eyebrow">${tr('Node')} ${esc(node)}</div>${closeButton()}</div><h2 id="dialog-title" tabindex="-1">${tr('Download OS template')}</h2>`;
  modal(head + `<p role="status">${tr('Loading Proxmox catalog…')}</p>`);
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
    ${available ? `<label class="wide">${tr('Catalog template')}<select name="template" required>${selectOption('', tr('Choose a template'))}${catalog.map((t) => selectOption(t)).join('')}</select></label>
    <label class="wide">${tr('Template storage')}<select name="storage">${stores.map((s) => selectOption(s)).join('')}</select></label>` : ''}
    </div><p class="create-error" role="alert">${esc(errorText || (available ? '' : tr('The template catalog on this node is empty.')))}</p>
    <div class="modal-actions">${btn('ct-back-create', tr('Back'), '')}${available ? `<button type="submit" class="btn primary">${tr('Download template')}</button>` : ''}</div></form>`);
  const form = $('#ct-download');
  $('[data-act=ct-back-create]', form).onclick = () => showCreateContainer(node);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const submit = $('[type=submit]', form);
    if (!submit || submit.disabled) return;
    setBusy(submit, true);
    const { storage, template } = Object.fromEntries(new FormData(form));
    try {
      const task = await call('downloadContainerTemplate', node, storage, template);
      if (current()) await taskDetail(node, task.upid, {
        label: tr('Return to container creation'),
        run: (ok) => showCreateContainer(node, ok ? storage + ':vztmpl/' + template : undefined),
      });
    } catch (error) {
      if (current()) {
        $('.create-error', form).textContent = error.message;
        setBusy(submit, false);
      }
    }
  };
}
