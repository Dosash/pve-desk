'use strict';

const containerSections = /* i18n-keys */ { overview: 'Overview', network: 'Network', config: 'Configuration' };
const configLabels = /* i18n-keys */ {
  hostname: 'Hostname', ostype: 'Operating system', arch: 'Architecture', cores: 'CPU cores',
  memory: 'Memory (MiB)', swap: 'Swap (MiB)', rootfs: 'Root disk', onboot: 'Start at boot',
  startup: 'Startup order', unprivileged: 'Unprivileged container', features: 'LXC features',
  cpulimit: 'CPU limit', cpuunits: 'CPU weight', nameserver: 'DNS servers', searchdomain: 'Search domain',
  tags: 'Tags', cmode: 'Console mode', protection: 'Protection', lock: 'Lock',
};

function containerFields(object, labels = {}, omit = []) {
  const rows = Object.entries(object).filter(([key]) => !omit.includes(key));
  rows.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  return rows.length ? details(rows.map(([key, value]) => [
    Object.hasOwn(labels, key) ? tr(labels[key]) + ' (' + key + ')' : key,
    typeof value === 'object' ? JSON.stringify(value, null, 2) : value,
  ])) : `<p class="muted">${tr('No parameters.')}</p>`;
}

function interfaceDetails(interfaces) {
  if (!interfaces.length) return `<p class="muted">${tr('The node returned no network interfaces.')}</p>`;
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
  const pending = new Map();
  const nextRead = { config: 0, interfaces: 0 };
  let openingConsole = false;
  const shell = `<section id="container-sheet" aria-labelledby="dialog-title">
    <header class="ct-heading"><div class="tile blue">${icon('box', 22)}</div><div>
      <div class="eyebrow">${guest.template ? tr('LXC template') : tr('LXC container')} ${esc(guest.vmid)} · ${esc(guest.node)}</div>
      <h2 id="dialog-title" tabindex="-1">${esc(guestName(guest))}</h2></div>${closeButton()}</header>
    <div id="ct-actions" class="modal-actions"></div><div id="ct-action-error" role="alert"></div>
    <div class="ct-sections" role="group" aria-label="${esc(tr('Container details sections'))}"></div>
    <div id="ct-panel"></div></section>`;

  function errorFor(key) {
    return errors[key] ? `<p class="dialog-error" role="status">${esc(errors[key])}</p>` : '';
  }
  function render() {
    const s = data.status || {};
    const c = data.config;
    const running = s.status === 'running' && !guest.template && !errors.status;
    const displayName = s.name || c?.hostname || guestName(guest);
    $('#dialog-title').textContent = displayName;
    const consoleButton = guest.template ? '' : btn('ct-console', openingConsole ? tr('Opening…') : tr('Console'), 'terminal', 'primary',
      openingConsole ? 'disabled aria-busy="true"' : running ? '' : `disabled title="${esc(tr('The console is available when the container is running'))}"`);
    setContent($('#ct-actions'), pill(s.status || guest.status) + consoleButton + guestActions(guest, errors.status ? null : s.status));
    setContent($('.ct-sections', dialog), Object.entries(containerSections).map(([key, label]) =>
      `<button type="button" data-section="${key}" aria-pressed="${key === section}">${tr(label)}</button>`).join(''));
    const loading = `<p class="muted">${tr('Loading data…')}</p>`;
    const configMessage = errorFor('config') || (c ? '' : loading);
    let content;
    if (section === 'overview') {
      const edit = c?.digest ? btn('ct-edit', tr('Edit'), '', 'subtle') : '';
      const note = c?.description ? `<p class="ct-note">${esc(c.description)}</p>` : c ? `<p class="muted">${tr('No note has been added.')}</p>` : '';
      const usage = (used, total) => tr('{used} of {total}', { used: bytes(used), total: bytes(total) });
      content = `<section class="ct-notes"><div class="card-head"><h3>${tr('Note')}</h3>${edit}</div>${configMessage}${note}
        ${notice ? '<small role="status">' + esc(notice) + '</small>' : ''}</section>
        <div class="ct-columns"><section><h3>${tr('Resources')}</h3>${details([
          [tr('Processor'), num(s.cpus ?? c?.cores ?? guest.maxcpu) + ' CPU · ' + fmtPct(cpuPct(s.cpu))],
          [tr('Memory'), usage(s.mem, s.maxmem ?? guest.maxmem)], [tr('Swap'), usage(s.swap, s.maxswap)],
          [tr('Root disk'), usage(s.disk, s.maxdisk ?? guest.maxdisk)],
          [tr('Read / write'), bytes(s.diskread) + ' / ' + bytes(s.diskwrite)],
          [tr('Received / sent'), bytes(s.netin) + ' / ' + bytes(s.netout)],
        ])}</section><section><h3>${tr('System')}</h3>${details([
          [tr('Hostname'), c?.hostname || displayName], [tr('OS'), c?.ostype ?? '—'], [tr('Architecture'), c?.arch ?? '—'],
          [tr('Start at boot'), c ? (Number(c.onboot) ? tr('Enabled') : tr('Disabled')) : '—'],
          [tr('Time running'), uptime(s.uptime)], [tr('Tags'), c?.tags?.split(';').join(', ') || '—'],
        ])}</section></div>`;
    } else if (section === 'network') {
      const settings = Object.entries(c || {}).filter(([key]) => /^net\d+$/.test(key) || ['nameserver', 'searchdomain'].includes(key));
      const live = s.status === 'running' ? errorFor('interfaces') || (data.interfaces ? interfaceDetails(data.interfaces) : loading)
        : s.status ? `<p class="muted">${tr('Current addresses are available when the container is running.')}</p>` : '';
      content = `<h3>${tr('Interfaces and IP addresses')}</h3>${live}<h3>${tr('Network settings')}</h3>${configMessage}
        ${c ? containerFields(Object.fromEntries(settings), configLabels) : ''}`;
    } else {
      const inventory = guests().find((item) => item.id === id) || guest;
      content = `<h3>${tr('LXC settings')}</h3>${configMessage}${c ? containerFields(c, configLabels, ['description', 'digest']) : ''}
        <h3>${tr('Proxmox metrics')}</h3>${containerFields({ ...inventory, ...s }, {}, ['description', 'digest'])}`;
    }
    setContent($('#ct-panel'), errorFor('status') + content);
  }

  async function read(key, method, current) {
    const visible = visibilityGeneration;
    if (pending.get(key)?.visible === visible || Date.now() < (nextRead[key] ?? 0)) return;
    const request = { visible };
    pending.set(key, request);
    const fresh = () => pending.get(key) === request && visible === visibilityGeneration && current();
    try {
      const value = await call(method, id);
      if (value === undefined || !fresh()) return;
      data[key] = value;
      errors[key] = '';
    } catch (error) {
      if (!fresh()) return;
      errors[key] = error.message;
    } finally {
      if (pending.get(key) === request) pending.delete(key);
    }
    // A read cancelled in the tray must be retried as soon as the window returns.
    if (key !== 'status') nextRead[key] = Date.now() + 15000;
    render();
  }

  function readNetwork(current) {
    if (section === 'network' && data.status?.status === 'running') {
      void read('interfaces', 'containerInterfaces', current);
    }
  }
  const watching = watchDialog(shell, async (current) => {
    void read('config', 'containerConfig', current);
    await read('status', 'guestStatus', current);
    if (current()) {
      if (data.status?.status !== 'running') {
        pending.delete('interfaces');
        delete data.interfaces;
        delete errors.interfaces;
        nextRead.interfaces = 0;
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
    <h2 id="dialog-title" tabindex="-1"><label for="ct-draft">${tr('Note')}</label></h2>
    <textarea id="ct-draft" rows="9"></textarea><div id="ct-save-error" role="alert"></div>
    <div class="modal-actions"><button class="btn primary" type="submit">${tr('Save')}</button>
    ${btn('ct-back', tr('Cancel'), '')}</div></form>`);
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
    setBusy(submit, true);
    setBusy(back, true);
    draft.readOnly = true;
    const errorBox = $('#ct-save-error');
    errorBox.textContent = '';
    submit.textContent = tr('Saving…');
    let saveLabel = tr('Save');
    try {
      await call('saveContainerNote', guest.id, draft.value, digest);
      if (token === selection) showContainer(guest, tr('Note saved.'));
    } catch (error) {
      if (token !== selection) return;
      errorBox.textContent = error.message;
      try {
        const latest = await call('containerConfig', guest.id);
        if (token === selection && latest.digest !== digest) {
          digest = latest.digest;
          errorBox.textContent = tr('The configuration changed. Note on the server:') + '\n' + (latest.description || tr('(empty)'));
          saveLabel = tr('Save my version');
        }
      } catch { /* Keep the original save error and the draft. */ }
    } finally {
      if (token === selection) {
        setBusy(submit, false);
        setBusy(back, false);
        draft.readOnly = false;
        submit.textContent = saveLabel;
      }
    }
  };
}
