const { tr } = require('./language.cjs');
const https = require('node:https');
const tls = require('node:tls');
const { isIP } = require('node:net');
const { X509Certificate } = require('node:crypto');

function normalizeOrigin(input) {
  try {
    const address = input.trim();
    const fullURL = /^https:\/\//i.test(address);
    const host = isIP(address) === 6 ? '[' + address + ']' : address;
    const authority = fullURL ? address.slice(8) : host;
    if (!/^(?:\[[\da-f:.]+\]|[\p{L}\p{N}._-]+)(?::\d+)?\/?$/iu.test(authority)) throw new Error();
    const url = new URL('https://' + authority);
    if (!fullURL && !/:\d+\/?$/.test(authority)) url.port = '8006';
    if (url.port === '0') throw new Error();
    return url.origin;
  } catch {
    throw new Error(tr('Enter an IP address, hostname or HTTPS URL with a port.'));
  }
}

function certificateFingerprint(raw) {
  const cert = new X509Certificate(raw);
  const now = Date.now();
  if (Date.parse(cert.validFrom) > now || Date.parse(cert.validTo) < now)
    throw new Error(tr('The server certificate has expired or is not yet valid.'));
  return cert.fingerprint256;
}

function trustedCertificate(raw, fingerprint) {
  try {
    return certificateFingerprint(raw) === fingerprint;
  } catch {
    return false;
  }
}

// This callback receives the socket before HTTP can write headers or credentials.
function connectTLS(options, done) {
  const socket = tls.connect({ ...options, rejectUnauthorized: false });
  const timer = setTimeout(() => socket.destroy(new Error(tr('The connection to the server timed out.'))), 9000);
  function failed(error) {
    clearTimeout(timer);
    done(error);
  }
  socket.once('error', failed);
  socket.once('secureConnect', () => {
    clearTimeout(timer);
    socket.off('error', failed);
    done(null, socket);
  });
}

function inspectServer(origin) {
  const url = new URL(origin);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return new Promise((resolve, reject) => {
    connectTLS({ host, port: Number(url.port || 443), servername: isIP(host) ? undefined : host }, (error, socket) => {
      if (error) return reject(error);
      try {
        resolve({ fingerprint: certificateFingerprint(socket.getPeerCertificate().raw), authorized: socket.authorized });
      } catch (err) {
        reject(err);
      } finally {
        socket.destroy();
      }
    });
  });
}

const agents = new WeakMap();
function agentFor(server) {
  if (!agents.has(server)) {
    const agent = new https.Agent({ keepAlive: true, maxSockets: 8 });
    agent.createConnection = (options, done) => connectTLS(options, (error, socket) => {
      if (error) return done(error);
      if (trustedCertificate(socket.getPeerCertificate().raw, server.fingerprint)) return done(null, socket);
      socket.destroy();
      done(new Error(tr('The node certificate has changed or expired. Verify its fingerprint on the server.')));
    });
    agents.set(server, agent);
  }
  return agents.get(server);
}

const mib = 1024 * 1024;
// Storage content is unpaginated. 32 MiB fits roughly 65,000 archive records of 512 bytes each.
// Keep ordinary inventory, status and paginated log replies within 8 MiB per request.
function request(path, session, form, method = form ? 'POST' : 'GET', server = session.server, signal) {
  const limitMiB = path.includes('/content?content=backup') ? 32 : 8;
  const body = form ? new URLSearchParams(form).toString() : undefined;
  const headers = { Accept: 'application/json' };
  if (session) headers.Cookie = 'PVEAuthCookie=' + session.ticket;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    headers['Content-Length'] = Buffer.byteLength(body);
    if (session) headers.CSRFPreventionToken = session.csrf;
  }
  return new Promise((resolve, reject) => {
    const req = https.request(
      server.origin + '/api2/json' + path,
      {
        method,
        headers,
        signal,
        agent: agentFor(server),
      },
      (res) => {
        const chunks = [];
        let bytes = 0;
        res.on('data', (chunk) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += buffer.length;
          if (bytes > limitMiB * mib) {
            res.destroy(new Error(tr('The server response exceeds the {size} MiB limit.', { size: limitMiB })));
            return;
          }
          chunks.push(buffer);
        });
        res.on('error', reject);
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const messages = {
              401: tr('Check your username and password or sign in again.'),
              403: tr('Your account does not have permission for this operation.'),
              596: tr('The Proxmox node is unreachable.'),
            };
            const reason = path === '/access/ticket' ? res.statusCode : res.statusMessage || res.statusCode;
            const error = new Error(messages[res.statusCode] || 'Proxmox: ' + reason);
            error.status = res.statusCode;
            return reject(error);
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks, bytes).toString('utf8')).data);
          } catch {
            reject(new Error(tr('The server returned an unexpected response.')));
          }
        });
      },
    );
    req.setTimeout(15000, () => req.destroy(new Error(tr('The server did not respond in time.'))));
    req.on('error', reject);
    req.end(body);
  });
}

function read(path, session, signal) {
  signal?.throwIfAborted();
  return request(path, session, undefined, 'GET', session.server, signal);
}

function isChallengeTicket({ ticket, username }) {
  if (typeof ticket !== 'string' || !/^PVE:!?tfa!/.test(ticket)) return false;
  // A full ticket can also carry a username beginning with "!tfa!".
  const userData = username.replaceAll('%', '%25').replaceAll(':', '%3A');
  return !ticket.startsWith('PVE:' + userData + ':');
}

async function ticketRequest(server, form) {
  const data = await request('/access/ticket', null, form, 'POST', server);
  if (typeof data?.ticket !== 'string' || !data.ticket || typeof data.username !== 'string' || !data.username)
    throw new Error(tr('The server returned an unexpected response.'));
  return data;
}

function fullSession(server, data) {
  if (data.NeedTFA || isChallengeTicket(data))
    throw Object.assign(new Error(tr('Sign in to Proxmox.')), { status: 401 });
  if (typeof data.CSRFPreventionToken !== 'string' || !data.CSRFPreventionToken)
    throw new Error(tr('The server returned an unexpected response.'));
  return { server, username: data.username, ticket: data.ticket, csrf: data.CSRFPreventionToken, issued: Date.now() };
}

async function beginLogin(server, username, password) {
  const data = await ticketRequest(server, { username, password, 'new-format': 1 });
  if (!data.NeedTFA && !isChallengeTicket(data)) return fullSession(server, data);
  if (data.ticket.startsWith('PVE:!tfa!')) {
    let factors;
    try {
      factors = JSON.parse(decodeURIComponent(data.ticket.split(':')[1].slice('!tfa!'.length)));
    } catch {
      throw new Error(tr('The server returned an unexpected response.'));
    }
    if (factors?.totp) return { username: data.username, challenge: data.ticket };
  }
  // Older challenges and accounts with only hardware or recovery keys need the web interface.
  throw new Error(tr('This account requires a second factor. Use the Proxmox web interface.'));
}

async function completeTotp(server, username, challenge, code) {
  const data = await ticketRequest(server, { username, password: 'totp:' + code, 'tfa-challenge': challenge });
  return fullSession(server, data);
}

async function login(server, username, ticket) {
  const data = await ticketRequest(server, { username, password: ticket });
  return fullSession(server, data);
}

const nodePath = (name) => '/nodes/' + encodeURIComponent(name);
const guestPath = (guest) => nodePath(guest.node) + '/' + guest.type + '/' + guest.vmid;

function archiveGuestType(archive) {
  if (archive.subtype === 'qemu' || archive.subtype === 'lxc') return archive.subtype;
  if (archive.format === 'pbs-vm') return 'qemu';
  if (archive.format === 'pbs-ct') return 'lxc';
  return /:backup\/vzdump-(qemu|lxc)-/.exec(archive.volid)?.[1];
}

async function latestGuestArchives(session, node, guests, vmid, signal) {
  const base = nodePath(node) + '/storage';
  const stores = await read(base + '?content=backup&enabled=1', session, signal);
  signal?.throwIfAborted();
  const online = stores.filter((store) => Number(store.active) === 1);
  const query = vmid === undefined ? '' : '&vmid=' + encodeURIComponent(vmid);
  const results = await Promise.allSettled(online.map(({ storage }) =>
    read(base + '/' + encodeURIComponent(storage) + '/content?content=backup' + query, session, signal),
  ));
  signal?.throwIfAborted();

  const visible = new Set(guests.map(g => g.type + '/' + g.vmid));
  const archives = {};
  const storageIssues = stores.filter(store => Number(store.active) !== 1)
    .map(({ storage }) => ({ storage, reason: 'offline' }));
  if (!stores.length) storageIssues.push({ reason: 'noStores' });
  for (const [index, result] of results.entries()) {
    const storage = online[index].storage;
    if (result.status === 'rejected') {
      if (result.reason.status === 401) throw result.reason;
      storageIssues.push({ storage, reason: result.reason.status === 403 ? 'forbidden' : 'unavailable' });
      continue;
    }
    let invalidDate = false;
    for (const archive of result.value) {
      const id = archiveGuestType(archive) + '/' + archive.vmid;
      if (!visible.has(id)) continue;
      const ctime = Number(archive.ctime);
      if (!Number.isSafeInteger(ctime) || ctime <= 0) {
        invalidDate = true;
        continue;
      }
      if (!archives[id] || ctime > archives[id].ctime) archives[id] = { ctime, storage };
    }
    if (invalidDate) storageIssues.push({ storage, reason: 'invalidDate' });
  }
  return { archives, storageIssues };
}

async function latestVmBackup(session, guest, signal) {
  if (guest.type !== 'qemu') throw new Error(tr('Guest not found. Refresh the resource list.'));
  const { archives, storageIssues } = await latestGuestArchives(session, guest.node, [guest], guest.vmid, signal);
  return { latest: archives['qemu/' + guest.vmid] || null, incomplete: storageIssues.length > 0 };
}

const caches = new WeakMap();
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isList = value => Array.isArray(value) && value.every(isRecord);
const isGuestList = value => isList(value) && value.every(({ vmid }) =>
  Number.isSafeInteger(vmid) || (typeof vmid === 'string' && /^\d+$/.test(vmid)));
const isStorageList = value => isList(value) && value.every(row => typeof row.storage === 'string' && row.storage);

async function snapshot(session, selectedNode, page = 'overview', signal) {
  if (!caches.has(session)) caches.set(session, new Map());
  const cache = caches.get(session);
  // Validate before caching so the next poll can repair an incomplete response.
  async function field(path, valid, ttl = 0) {
    const previous = cache.get(path);
    if (previous && Date.now() < previous.expires) return previous.data;
    const data = await read(path, session, signal);
    signal?.throwIfAborted();
    if (!valid(data)) throw new Error(tr('The server returned an unexpected response.'));
    if (ttl) cache.set(path, { data, expires: Date.now() + ttl });
    return data;
  }

  const resources = await field('/cluster/resources', isList);
  const nodes = resources.filter((r) => r.type === 'node');
  const node =
    nodes.find((r) => r.node === selectedNode) || nodes.find((r) => r.status === 'online') || nodes[0];
  if (!node) throw new Error(tr('No nodes are available in the resource list.'));
  const base = nodePath(node.node);
  const fields = { version: field('/version', isRecord, 60000) };
  if (page === 'overview') {
    fields.status = field(base + '/status', isRecord);
    fields.history = field(base + '/rrddata?timeframe=hour&cf=AVERAGE', isList, 60000);
  }
  if (page === 'guests' || page === 'overview') {
    fields.lxc = field(base + '/lxc', isGuestList);
    fields.qemu = field(base + '/qemu', isGuestList);
  }
  if (page === 'storage' || page === 'overview') fields.storage = field(base + '/storage', isStorageList);
  if (page === 'tasks') fields.tasks = field(base + '/tasks?limit=100&source=all', isList);

  const keys = Object.keys(fields);
  const results = await Promise.allSettled(Object.values(fields));
  signal?.throwIfAborted();
  const values = {};
  const unavailable = [];
  for (const [i, result] of results.entries()) {
    if (result.status === 'fulfilled') values[keys[i]] = result.value;
    else if (result.reason.status === 401) throw result.reason;
    else unavailable.push(keys[i]);
  }

  // The node endpoints reflect local changes between cluster inventory updates.
  let inventory = resources.filter((r) => r.node === node.node);
  const byId = new Map(inventory.map((row) => [row.id, row]));
  for (const type of ['lxc', 'qemu', 'storage']) {
    if (!values[type]) continue;
    const rows = values[type].map((row) => {
      if (type === 'storage') {
        const id = 'storage/' + node.node + '/' + row.storage;
        return {
          ...byId.get(id),
          id,
          node: node.node,
          type,
          storage: row.storage,
          plugintype: row.type,
          status: Number(row.active) === 1 ? 'available' : 'offline',
          disk: row.used,
          maxdisk: row.total,
        };
      }
      const id = type + '/' + row.vmid;
      return { ...byId.get(id), ...row, id, type, node: node.node, maxcpu: row.cpus ?? byId.get(id)?.maxcpu };
    });
    inventory = inventory.filter((row) => row.type !== type).concat(rows);
  }
  return {
    page,
    nodes,
    node,
    version: values.version || {},
    resources: inventory,
    status: values.status || null,
    history: values.history || [],
    tasks: values.tasks || [],
    unavailable,
    updated: Date.now(),
  };
}

module.exports = { normalizeOrigin, inspectServer, trustedCertificate, request, read, login, beginLogin, completeTotp, isChallengeTicket, snapshot, nodePath, guestPath, latestVmBackup, latestGuestArchives };
