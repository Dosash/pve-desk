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
    throw new Error('Введите IP-адрес, имя сервера или адрес HTTPS с портом.');
  }
}

function certificateFingerprint(raw) {
  const cert = new X509Certificate(raw);
  const now = Date.now();
  if (Date.parse(cert.validFrom) > now || Date.parse(cert.validTo) < now)
    throw new Error('Срок действия сертификата сервера истёк или ещё не начался.');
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
  const timer = setTimeout(() => socket.destroy(new Error('Истекло время подключения к серверу.')), 9000);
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
      done(new Error('Сертификат узла изменился или истёк. Проверьте его отпечаток на сервере.'));
    });
    agents.set(server, agent);
  }
  return agents.get(server);
}

function request(path, session, form, method = form ? 'POST' : 'GET', server = session.server) {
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
        agent: agentFor(server),
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('error', reject);
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const messages = {
              401: 'Проверьте имя пользователя и пароль или войдите снова.',
              403: 'У учётной записи нет прав на эту операцию.',
              596: 'Узел Proxmox недоступен.',
            };
            const error = new Error(
              messages[res.statusCode] || 'Proxmox: ' + (res.statusMessage || res.statusCode),
            );
            error.status = res.statusCode;
            return reject(error);
          }
          try {
            resolve(JSON.parse(raw).data);
          } catch {
            reject(new Error('Сервер вернул неожиданный ответ.'));
          }
        });
      },
    );
    req.setTimeout(15000, () => req.destroy(new Error('Сервер не ответил вовремя.')));
    req.on('error', reject);
    req.end(body);
  });
}

async function login(server, username, password) {
  const data = await request('/access/ticket', null, { username, password }, 'POST', server);
  if (!data?.ticket || data.ticket.startsWith('PVE:tfa!') || data.NeedTFA) {
    throw new Error('Для этой учётной записи требуется второй фактор. Используйте веб-интерфейс Proxmox.');
  }
  return { server, username: data.username, ticket: data.ticket, csrf: data.CSRFPreventionToken, issued: Date.now() };
}

const nodePath = (name) => '/nodes/' + encodeURIComponent(name);
const guestPath = (guest) => nodePath(guest.node) + '/' + guest.type + '/' + guest.vmid;

const caches = new WeakMap();
async function cachedRead(session, path, ttl) {
  let cache = caches.get(session);
  if (!cache) {
    cache = new Map();
    caches.set(session, cache);
  }
  const previous = cache.get(path);
  if (previous && Date.now() < previous.expires) return previous.data;
  const data = await request(path, session);
  cache.set(path, { data, expires: Date.now() + ttl });
  return data;
}

async function snapshot(session, selectedNode, page = 'overview') {
  const [resources, version] = await Promise.all([
    request('/cluster/resources', session),
    cachedRead(session, '/version', 60000),
  ]);
  const nodes = resources.filter((r) => r.type === 'node');
  const node =
    nodes.find((r) => r.node === selectedNode) || nodes.find((r) => r.status === 'online') || nodes[0];
  if (!node) throw new Error('В списке ресурсов нет доступных узлов.');
  const base = nodePath(node.node);
  const fields = {};
  if (page === 'overview') {
    fields.status = request(base + '/status', session);
    fields.history = cachedRead(session, base + '/rrddata?timeframe=hour&cf=AVERAGE', 60000);
  }
  if (page === 'guests' || page === 'overview') {
    fields.lxc = request(base + '/lxc', session);
    fields.qemu = request(base + '/qemu', session);
  }
  if (page === 'storage' || page === 'overview') fields.storage = request(base + '/storage', session);
  if (page === 'tasks') fields.tasks = request(base + '/tasks?limit=100&source=all', session);

  const keys = Object.keys(fields);
  const results = await Promise.allSettled(Object.values(fields));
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
          status: row.active ? 'available' : 'offline',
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
    version,
    resources: inventory,
    status: values.status || null,
    history: values.history || [],
    tasks: values.tasks || [],
    unavailable,
    updated: Date.now(),
  };
}

module.exports = { normalizeOrigin, inspectServer, trustedCertificate, request, login, snapshot, nodePath, guestPath };
