// Run on Windows with Node.js 24 and PowerShell 7 after npm run dist.
const assert = require('node:assert/strict');
const { on, once } = require('node:events');
const { execFileSync, spawn } = require('node:child_process');
const { mkdtemp, mkdir, readFile, rm, stat, writeFile } = require('node:fs/promises');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { inspectServer } = require('../app/proxmox.cjs');

function testCertificate() {
  // Create a temporary certificate without installing it in the Windows certificate store.
  const generate = [
    "$ErrorActionPreference = 'Stop'",
    '$rsa = [Security.Cryptography.RSA]::Create(2048)',
    "$request = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost', $rsa, 'SHA256', [Security.Cryptography.RSASignaturePadding]::Pkcs1)",
    '$now = [DateTimeOffset]::UtcNow',
    '$cert = $request.CreateSelfSigned($now.AddMinutes(-1), $now.AddHours(1))',
    "[Console]::Write([Convert]::ToBase64String($cert.Export('Pfx')))",
  ];
  const encoded = execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', generate.join('\n')], { encoding: 'utf8' });
  return Buffer.from(encoded, 'base64');
}

function mockProxmox() {
  const counts = { password: 0, challenge: 0, rejected: 0, accepted: 0, resources: 0, guestStatus: 0 };
  const ticket = 'PVE:fake-session';
  const code = '012345';
  let challenge;
  const consolePermission = Promise.withResolvers();
  let guestStopped = false;
  const upid = 'UPID:test-node:fixture:1';
  const taskPath = '/api2/json/nodes/test-node/tasks/' + encodeURIComponent(upid);
  const server = https.createServer({ pfx: testCertificate() }, async (req, res) => {
    function reply(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data }));
    }
    if (req.method === 'POST' && req.url === '/api2/json/access/ticket') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const form = new URLSearchParams(body);
      const username = form.get('username');
      if (username === 'operator@pam' && form.get('password') === 'test-password') {
        if (form.get('new-format') !== '1') return reply(400);
        counts.challenge++;
        challenge = 'PVE:!tfa!{"totp"%3Atrue}:01234567::test-' + counts.challenge;
        return reply(200, { username, NeedTFA: 1, ticket: challenge });
      }
      if (username === 'operator@pam' && challenge && form.get('tfa-challenge') === challenge) {
        if (form.get('password') !== 'totp:' + code) {
          counts.rejected++;
          return reply(401);
        }
        challenge = null;
        counts.accepted++;
      } else if (username === 'reader@pam' && form.get('password') === 'test-password') {
        counts.password++;
      } else {
        return reply(401);
      }
      return reply(200, { username, ticket, CSRFPreventionToken: 'test-csrf' });
    }
    if (req.headers.cookie !== 'PVEAuthCookie=' + ticket) return reply(401);
    if (req.url === '/api2/json/cluster/resources') {
      counts.resources++;
      return reply(200, [
        { id: 'node/test-node', type: 'node', node: 'test-node', status: 'online' },
        { id: 'qemu/104', type: 'qemu', node: 'test-node', vmid: 104, name: 'demo-guest', status: 'running' },
      ]);
    }
    if (req.url === '/api2/json/cluster/nextid') return reply(200, '112');
    if (req.url === '/api2/json/nodes/test-node/network?type=any_bridge') return reply(200, [{ iface: 'vmbr0' }]);
    if (req.url === '/api2/json/nodes/test-node/storage?enabled=1')
      return reply(200, [{ storage: 'test-store', active: 1, content: 'vztmpl,rootdir', avail: 32 * 1024 ** 3 }]);
    if (req.url === '/api2/json/nodes/test-node/storage/test-store/content?content=vztmpl')
      return reply(200, [{ volid: 'test-store:vztmpl/debian-demo.tar.zst' }]);
    if (req.url === '/api2/json/nodes/test-node/tasks?limit=100&source=all')
      return reply(200, [{ upid, node: 'test-node', type: 'qmstart', id: '104', starttime: 1780000000, endtime: 1780000001, status: 'OK' }]);
    if (req.url === taskPath + '/status') return reply(200, { status: 'stopped', exitstatus: 'OK', type: 'qmstart' });
    if (req.url === taskPath + '/log?start=0&limit=1000') return reply(200, [{ t: 'Started demo-guest' }]);
    if (req.url === '/api2/json/version') return reply(200, { version: '9.0' });
    if (req.url === '/api2/json/nodes/test-node/status') return reply(200, { cpu: 0.125 });
    if (req.url.startsWith('/api2/json/nodes/test-node/rrddata?')) {
      const time = Math.floor(Date.now() / 1000);
      return reply(200, [{ time: time - 120, cpu: 0.5 }, { time: time - 60, cpu: 0.25 }]);
    }
    if (req.url === '/api2/json/nodes/test-node/qemu')
      return reply(200, [
        { vmid: 104, name: 'demo-guest', status: 'running', cpu: 0.125 },
        { vmid: 105, name: 'idle-guest', status: guestStopped ? 'stopped' : 'running', cpu: 0.5 },
      ]);
    if (req.url === '/api2/json/nodes/test-node/qemu/105/status/current') return reply(200, { status: guestStopped ? 'stopped' : 'running' });
    if (req.url === '/api2/json/access/permissions?path=%2Fvms%2F105') {
      guestStopped = true;
      await consolePermission.promise;
      return reply(200, {});
    }
    if (req.url === '/api2/json/nodes/test-node/qemu/104/status/current') {
      counts.guestStatus++;
      return reply(200, { status: 'running', uptime: 3723 });
    }
    return reply(200, []);
  });
  return { server, counts, denyConsole: consolePermission.resolve };
}

async function waitFor(read, label) {
  const end = Date.now() + 20000;
  do {
    const result = await read();
    if (result) return result;
    await delay(50);
  } while (Date.now() < end);
  throw new Error('Timed out waiting for ' + label);
}

async function connectToRenderer(profile) {
  const endpoint = await waitFor(async () => {
    try {
      const active = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
      const targets = await (await fetch('http://127.0.0.1:' + Number.parseInt(active, 10) + '/json/list')).json();
      return targets.find(target => target.type === 'page' && target.url.endsWith('/app/ui/index.html'))?.webSocketDebuggerUrl;
    } catch {
      return null; // Chromium creates the debugging socket and the page during startup.
    }
  }, 'the packaged sign-in window');
  const socket = new WebSocket(endpoint);
  await once(socket, 'open');
  let id = 0;
  async function command(method, params = {}) {
    const requestId = ++id;
    const responses = on(socket, 'message', { signal: AbortSignal.timeout(10000) });
    socket.send(JSON.stringify({ id: requestId, method, params }));
    for await (const [event] of responses) {
      const response = JSON.parse(event.data);
      if (response.id !== requestId) continue;
      if (response.error) throw new Error(method + ': ' + response.error.message);
      return response.result;
    }
  }
  async function evaluate(expression) {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Packaged renderer: ' + result.exceptionDetails.exception?.description);
    return result.result.value;
  }
  return { command, evaluate, close: () => socket.close() };
}

async function check() {
  const root = path.resolve(__dirname, '..');
  const zip = process.argv[2] || path.join(root, 'dist', 'PVE-Desk-Portable-' + require('../package.json').version + '-x64.zip');
  // Exercise URL encoding even when Windows TEMP does not contain an 8.3 alias.
  const unpacked = await mkdtemp(path.join(os.tmpdir(), 'pve-desk~sign-in-'));
  const profile = path.join(unpacked, 'data');
  const exe = path.join(unpacked, 'PVE Desk.exe');
  const { server, counts, denyConsole } = mockProxmox();
  let child;
  let childExit;
  let page;
  try {
    execFileSync('tar.exe', ['-xf', zip, '-C', unpacked]);
    await mkdir(profile);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'https://127.0.0.1:' + server.address().port;
    const { fingerprint } = await inspectServer(origin);
    await writeFile(path.join(profile, 'connections.json'), JSON.stringify({
      language: 'en', servers: [{ origin, fingerprint }], selected: origin, closeAction: 'tray',
    }));
    child = spawn(exe, ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1'], { stdio: 'ignore' });
    childExit = once(child, 'exit');
    page = await connectToRenderer(profile);
    const { evaluate } = page;
    const until = (condition, label) => waitFor(() => evaluate('Boolean(' + condition + ')'), label);
    await until("document.readyState === 'complete' && document.getElementById('root')", 'the packaged renderer to load');
    assert.equal(await evaluate("typeof window.desk?.guestStatus === 'function' && typeof require === 'undefined'"), true);
    // A normal script element is subject to the document's CSP, including when
    // created by automation. Wait for Chromium's enforcement event as evidence.
    await evaluate(`
      document.addEventListener('securitypolicyviolation', event => {
        if (event.blockedURI === 'inline' && event.effectiveDirective === 'script-src-elem')
          document.body.dataset.inlineBlocked = 'yes';
      }, { once: true });
      const probe = document.createElement('script');
      probe.textContent = "document.body.dataset.inlineExecuted = 'yes'";
      document.head.append(probe);
      probe.remove();
    `);
    await until("document.body.dataset.inlineBlocked === 'yes' && !document.body.dataset.inlineExecuted", 'enforced script CSP');
    async function password(user, stage) {
      await until("document.querySelector('#login-form #password')", 'the password form ' + stage);
      const waiting = await evaluate("document.querySelector('#username').value = " + JSON.stringify(user)
        + "; document.querySelector('#password').value = 'test-password'; document.querySelector('#login-form').requestSubmit();"
        + "document.querySelector('#login-form [type=submit]').matches(':disabled[aria-busy=true]')"
        + " && getComputedStyle(document.querySelector('#login-form [type=submit]')).cursor === 'wait'");
      assert.ok(waiting, 'An in-flight sign-in should indicate that it is busy');
    }
    async function code(value) {
      await evaluate("document.querySelector('#totp-code').value = " + JSON.stringify(value)
        + "; document.querySelector('#totp-form').requestSubmit()");
    }
    const codeFocused = "document.activeElement?.id === 'totp-code'";
    const connected = "document.querySelector('.hero-name h2')?.textContent === 'test-node'";
    const sessionFile = path.join(profile, 'session.bin');

    await require('./check-dialogs.cjs').checkLoginLabels(page, until);
    await password('operator', 'at startup');
    await until(codeFocused, 'the focused one-time code field');
    await assert.rejects(stat(sessionFile), { code: 'ENOENT' });
    await evaluate("document.querySelector('[data-act=cancel-login]').click()");
    await until("document.activeElement?.id === 'password' && document.querySelector('#username').value === 'operator'", 'cancellation');

    await password('reader', 'after cancelling TOTP');
    await until(connected, 'the password-only overview');
    await evaluate("document.querySelector('[data-act=logout]').click()");
    await password('operator', 'after signing out');
    await until(codeFocused, 'a new code request');
    await code('999999');
    await until(codeFocused + " && !document.activeElement.value && document.querySelector('#login-error').textContent.includes('Try a new code')", 'the code retry prompt');
    await assert.rejects(stat(sessionFile), { code: 'ENOENT' });
    await code('012345');
    await until(connected, 'the TOTP-authenticated overview');
    assert.ok((await stat(sessionFile)).size > 0);
    assert.deepEqual([counts.challenge, counts.rejected, counts.accepted, counts.password], [2, 1, 1, 1]);
    console.log('Verified password sign-in, TOTP cancellation, rejected code and successful retry through the packaged UI.');

    await require('./check-dialogs.cjs').checkGuestDialogs(page, until, denyConsole);
    assert.ok(counts.guestStatus > 0, 'Guest status must traverse preload, main and HTTPS');

    execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command',
      "if (!(Get-Process -Id " + child.pid + ").CloseMainWindow()) { throw 'Could not close the test window.' }"]);
    await until("document.visibilityState === 'hidden'", 'the hidden tray window');
    await delay(250);
    const hiddenCount = counts.resources;
    await delay(2200);
    assert.equal(counts.resources, hiddenCount, 'Resource polling continued in the tray.');
    const reopen = spawn(exe, [], { stdio: 'ignore' });
    await once(reopen, 'exit', { signal: AbortSignal.timeout(10000) });
    await until("document.visibilityState === 'visible'", 'the restored window');
    await waitFor(() => counts.resources > hiddenCount, 'a fresh overview after restoring');
    console.log('Verified the real window pauses resource requests in the tray and refreshes on return.');
  } catch (error) {
    if (page) {
      const screen = await page.evaluate(`({
        form: document.querySelector('form')?.id || 'none',
        focus: document.activeElement?.name || document.activeElement?.dataset.act || document.activeElement?.id,
        dialog: document.querySelector('dialog[open] h2')?.textContent,
        languageChooser: !!document.querySelector('.language-options'),
        ipcSourceRejected: document.querySelector('#root')?.textContent.includes('Invalid request source.')
      })`).catch(() => null);
      console.error('Sign-in screen state:', screen);
    }
    throw error;
  } finally {
    page?.close();
    if (child && child.exitCode === null) child.kill();
    if (childExit) await childExit;
    server.closeAllConnections();
    server.close();
    await rm(unpacked, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

check().catch(error => { console.error(error.message); process.exitCode = 1; });
