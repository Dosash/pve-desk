const { tr } = require('./language.cjs');
const { isIPv4 } = require('node:net');
const api = require('./proxmox.cjs');

async function createOptions(auth, node, signal) {
  const base = api.nodePath(node);
  const warnings = [];
  const [nextId, stores, networks] = await Promise.all([
    api.read('/cluster/nextid', auth, signal),
    api.read(base + '/storage?enabled=1', auth, signal),
    api.read(base + '/network?type=any_bridge', auth, signal).catch((error) => {
      signal?.throwIfAborted();
      if (error.status === 401) throw error;
      warnings.push(tr('Could not load network bridges.') + ' ' + error.message);
      return [];
    }),
  ]);
  const activeStores = stores.filter((store) => Number(store.active));
  const supporting = (type) => activeStores.filter((store) => (store.content || '').split(',').includes(type));
  const templateStores = supporting('vztmpl').map((store) => store.storage).sort();
  const volumes = await Promise.all(templateStores.map(async (store) => {
    try {
      const rows = await api.read(base + '/storage/' + encodeURIComponent(store) + '/content?content=vztmpl', auth, signal);
      return rows.filter((r) => r.volid?.startsWith(store + ':vztmpl/')).map((r) => r.volid);
    } catch (error) {
      signal?.throwIfAborted();
      if (error.status === 401) throw error;
      warnings.push(tr('Templates on {store} are unavailable. {error}', { store, error: error.message }));
      return [];
    }
  }));
  return {
    nextId, templateStores, templates: volumes.flat().sort(),
    disks: supporting('rootdir').map(({ storage, avail }) => ({ storage, avail })),
    bridges: networks.map((net) => net.iface).filter(Boolean).sort(),
    warnings,
  };
}

const storageId = /^[A-Za-z][A-Za-z0-9._-]*$/;
const archiveName = /^[A-Za-z0-9][A-Za-z0-9._+~-]*$/;

function numberField(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(tr('Check the {field} field.', { field: label }));
  return value;
}

function createParams(input) {
  const { vmid, hostname, template, storage, cores, memory, disk, password, start, bridge, ipMode, address, gateway } = input;
  if (typeof hostname !== 'string' || hostname.length > 253 || !hostname.split('.').every(
    (part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)
  )) throw new Error(tr('Use letters A–Z, digits and hyphens for the hostname. You can include a domain.'));
  const parts = typeof template === 'string' ? template.split(':vztmpl/') : [];
  if (parts.length !== 2 || !storageId.test(parts[0]) || !archiveName.test(parts[1])) throw new Error(tr('Choose an OS template.'));
  if (typeof storage !== 'string' || !storageId.test(storage)) throw new Error(tr('Choose storage for the disk.'));
  if (typeof password !== 'string' || (password && password.length < 5)) throw new Error(tr('The root password must contain at least 5 characters.'));
  const params = {
    vmid: numberField(vmid, 100, 999999999, 'ID'), hostname, ostemplate: template, storage,
    rootfs: storage + ':' + numberField(disk, 1, Number.MAX_SAFE_INTEGER, tr('Disk')),
    cores: numberField(cores, 1, 8192, tr('CPU cores')), memory: numberField(memory, 16, Number.MAX_SAFE_INTEGER, tr('Memory')),
    unprivileged: 1, start: start === true ? 1 : 0,
  };
  if (password) params.password = password;
  if (ipMode !== 'none') {
    if (typeof bridge !== 'string' || !/^[a-z0-9][a-z0-9_.-]*$/i.test(bridge)) throw new Error(tr('Choose a network bridge.'));
    let ip = 'dhcp';
    if (ipMode === 'static') {
      const [addr, prefix, ...extra] = typeof address === 'string' ? address.split('/') : [];
      if (!isIPv4(addr || '') || !/^\d{1,2}$/.test(prefix) || Number(prefix) > 32 || extra.length) {
        throw new Error(tr('Enter an IPv4 address with a prefix length, for example 192.0.2.50/24.'));
      }
      if (typeof gateway !== 'string' || (gateway && !isIPv4(gateway))) throw new Error(tr('Check the IPv4 gateway address.'));
      ip = address;
    } else if (ipMode !== 'dhcp') throw new Error(tr('Choose an IPv4 mode.'));
    params.net0 = 'name=eth0,type=veth,bridge=' + bridge + ',ip=' + ip;
    if (ipMode === 'static' && gateway) params.net0 += ',gw=' + gateway;
  }
  return params;
}

async function downloadTemplate(auth, node, storage, template) {
  if (typeof storage !== 'string' || !storageId.test(storage) || typeof template !== 'string' || !archiveName.test(template)) {
    throw new Error(tr('Choose storage and a template from the catalog.'));
  }
  const upid = await api.request(api.nodePath(node) + '/aplinfo', auth, { storage, template });
  return { node, upid };
}

module.exports = { createOptions, createParams, downloadTemplate };
