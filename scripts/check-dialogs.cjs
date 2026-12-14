// Keyboard and accessibility checks in the Electron window driven by check-sign-in.cjs.
const assert = require('node:assert/strict');

function keyboard(page) {
  const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, Space: 32, Home: 36, ArrowRight: 39 };
  async function press(code, shift = false) {
    const key = { key: code === 'Space' ? ' ' : code, code, windowsVirtualKeyCode: codes[code], modifiers: shift ? 8 : 0 };
    const text = code === 'Enter' ? '\r' : code === 'Space' ? ' ' : '';
    await page.command('Input.dispatchKeyEvent', { ...key, text, type: text ? 'keyDown' : 'rawKeyDown' });
    await page.command('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
  }
  const focused = selector => page.evaluate('document.activeElement.matches(' + JSON.stringify(selector) + ')');
  async function tabTo(selector) {
    for (let n = 0; n < 40; n++) {
      if (await focused(selector)) return;
      await press('Tab');
    }
    throw new Error('Tab did not reach ' + selector);
  }
  return { press, focused, tabTo };
}

async function nodeId(page, selector) {
  const { root } = await page.command('DOM.getDocument', { depth: 0 });
  return (await page.command('DOM.querySelector', { nodeId: root.nodeId, selector })).nodeId;
}

async function accessibleName(page, selector, role, name) {
  const id = await nodeId(page, selector);
  const { nodes } = await page.command('Accessibility.getPartialAXTree', { nodeId: id, fetchRelatives: false });
  assert.equal(nodes[0]?.role.value, role, selector);
  assert.equal(nodes[0]?.name.value, name, selector);
}

async function checkLoginLabels(page, until) {
  await until("document.querySelector('#login-form')", 'login labels');
  const quoted = `The "reader's" password & hint`;
  const actual = await page.evaluate(`(() => {
    const value = ${JSON.stringify(quoted)};
    i18n.apply('en', { 'Enter password': value, 'Show password': value });
    try {
      loginView();
      return [document.querySelector('#password').placeholder, document.querySelector('[data-act=show-password]').title,
        document.querySelector('[data-act=show-password]').ariaLabel];
    } finally { i18n.apply('en', {}); loginView(); }
  })()`);
  assert.deepEqual(actual, [quoted, quoted, quoted]);
  // Saving an unchanged address still repaints the signed-out server manager.
  await page.evaluate("const picker = document.querySelector('#server-select'); picker.value = 'manage'; picker.dispatchEvent(new Event('change', { bubbles: true }))");
  const keys = keyboard(page);
  await keys.tabTo('[data-act=edit-server]');
  await keys.press('Enter');
  await until("document.activeElement.matches('#saved-server-form input')", 'the address editor');
  await keys.press('Enter');
  await until("!document.querySelector('#dialog[open]') && document.activeElement.matches('[data-act=edit-server]')", 'return to Edit address');
  await keys.tabTo('[data-act=back-to-login]');
  await keys.press('Enter');
  console.log('Verified quoted placeholder, title and accessible name, and focus after editing a saved address.');
}

async function checkGuestDialogs(page, until, denyConsole) {
  const { press, focused, tabTo } = keyboard(page);
  await until("document.getElementById('chart-cursor')", 'the CPU history');
  await tabTo('#chart-cursor');
  await press('Home');
  await until("document.querySelector('.chart-reading')?.textContent.includes('50 %')", 'the first CPU measurement');
  await press('ArrowRight');
  await until("document.querySelector('.chart-reading')?.textContent.includes('25 %')", 'the next CPU measurement');
  await press('Escape');
  assert.ok(await focused('#chart-cursor'));
  await tabTo('.nav[data-nav=guests]');
  await press('Enter');
  const guest = 'button[data-guest="qemu/104"]';
  await until("document.querySelector('" + guest + "')", 'the guests table');
  await accessibleName(page, '#guest-results table', 'table', 'VMs and containers');
  assert.equal(await page.evaluate("[...document.querySelectorAll('#guest-results th')].every(th => th.scope === 'col' && th.textContent)"), true);
  await tabTo('[data-sort=cpu]');
  await press('Enter');
  assert.equal(await page.evaluate("document.querySelector('#guest-results tbody tr').dataset.guest"), 'qemu/105');
  // Simulate a change in the live order while navigating the table by keyboard.
  assert.ok(await page.evaluate(`(() => {
    const button = document.querySelector('button[data-guest="qemu/104"]');
    button.focus();
    const guest = state.data.resources.find(row => row.id === 'qemu/104');
    guest.cpu = 0.75;
    paint();
    return button === document.activeElement && document.querySelector('tbody tr').contains(button);
  })()`), 'An updated CPU sort should keep focus on the same guest');
  for (const type of ['rawKeyDown', 'keyUp']) {
    await page.command('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: 2 });
  }
  assert.ok(await focused('#search'));
  await page.command('Input.insertText', { text: 'DEMO' });
  await until("document.querySelectorAll('#guest-results tbody tr').length === 1", 'guest search');
  await page.evaluate("document.activeElement.setSelectionRange(1, 3); document.querySelector('[data-act=refresh]').click()");
  await until("state.data.page === 'guests' && !pendingRefresh", 'refresh while searching');
  assert.deepEqual(await page.evaluate('[document.activeElement.id, document.activeElement.selectionStart, document.activeElement.selectionEnd]'),
    ['search', 1, 3]);
  await press('Escape');
  await until("!document.getElementById('search').value && document.querySelectorAll('#guest-results tbody tr').length === 2", 'clear search');
  await tabTo('[data-sort=vmid]');
  await press('Enter');
  console.log('Verified chart inspection, sorting, Ctrl+F, selection across refresh and Escape in the packaged window.');
  await tabTo(guest);
  await press('Enter');
  await until("document.querySelector('#dialog [data-cmd=reboot]')", 'the guest card');
  await accessibleName(page, 'dialog', 'dialog', 'demo-guest');
  assert.ok(await focused('#dialog-title'), 'Guest name should receive initial focus');
  await tabTo('[data-cmd=reboot]');
  await press('Enter');
  await until("document.querySelector('[data-act=power]')", 'the reboot confirmation');
  await accessibleName(page, 'dialog', 'dialog', 'Reboot demo-guest?');
  assert.ok(await focused('.modal-actions [data-act=close]'), 'Focus Cancel before the power command');
  await press('Escape');
  assert.ok(await focused(guest), 'Return focus to the guest');

  const stoppedGuest = 'button[data-guest="qemu/105"]';
  await tabTo(stoppedGuest);
  await press('Enter');
  await tabTo('[data-act=vm-console]');
  await press('Enter');
  await until("document.querySelector('#dialog [data-act=vm-console][aria-busy=true]')", 'a pending console request');
  await until("document.querySelector('#dialog [data-cmd=start]')", 'the VM stopping during the request');
  denyConsole();
  await until("document.querySelector('#vm-console-error:not([hidden])')", 'late console access result');
  assert.deepEqual(await page.evaluate(`(() => {
    const button = document.querySelector('#dialog [data-act=vm-console]');
    return [button.disabled, button.ariaBusy, getComputedStyle(button).cursor, button.textContent, button.title];
  })()`), [true, null, 'not-allowed', 'Console', 'The console is available only for a running VM.']);
  await press('Escape');
  assert.ok(await focused(stoppedGuest));

  await tabTo('[data-act=new-container]');
  await press('Enter');
  await until("document.activeElement.matches('[name=hostname]')", 'the LXC hostname field');
  await accessibleName(page, 'dialog', 'dialog', 'Create container');
  await accessibleName(page, '[name=hostname]', 'textbox', 'Hostname');
  await press('Tab', true);
  assert.ok(await focused('[name=vmid]'));
  await press('Tab');
  await page.command('Input.insertText', { text: 'web-demo' });
  for (const field of ['template', 'password', 'cores', 'memory', 'storage', 'disk', 'ipMode']) {
    await press('Tab');
    assert.ok(await focused('[name=' + field + ']'), field);
  }
  await press('ArrowDown');
  await until("document.querySelector('[name=address]').required", 'the static IPv4 fields');
  for (const field of ['bridge', 'address', 'gateway', 'start']) {
    await press('Tab');
    assert.ok(await focused('[name=' + field + ']'), field);
  }
  await press('Space');
  assert.ok(await page.evaluate("document.querySelector('[name=start]').checked"));
  await press('Tab');
  assert.ok(await focused('.modal-actions [data-act=close]'));
  await press('Enter');
  assert.ok(await focused('[data-act=new-container]'), 'Return focus to Create container');

  await tabTo('.nav[data-nav=backups]');
  await press('Enter');
  await until("document.querySelector('[data-backup]')", 'backup coverage');
  await tabTo('[data-filter=missing]');
  await press('Enter');
  assert.equal(await page.evaluate("document.querySelectorAll('[data-backup]').length"), 0,
    'No visible storage cannot establish that an archive is missing');
  await tabTo('[data-filter=unavailable]');
  await press('Enter');
  assert.equal(await page.evaluate("document.querySelector('[data-backup]')?.dataset.backup"), 'qemu/104');

  await tabTo('.nav[data-nav=tasks]');
  await press('Enter');
  await until("document.querySelector('button[data-task]')", 'a task in the log');
  await accessibleName(page, '#page table', 'table', 'Recent tasks');
  await tabTo('[data-filter=error]');
  await press('Enter');
  assert.ok(await page.evaluate("document.querySelector('#page .empty')?.textContent.includes('No results')"));
  await tabTo('[data-act=reset-list]');
  await press('Enter');
  assert.ok(await focused('#search'), 'Reset returns focus to the search field');
  assert.ok(await page.evaluate("document.querySelector('.task-list tbody')?.textContent.includes('00:00:01')"));
  console.log('Verified incomplete backup coverage, task result filters, reset and duration.');
  await tabTo('button[data-task]');
  await press('Enter');
  await until("document.querySelector('#operation-log')?.textContent === 'Started demo-guest'", 'packaged task log and its HTTPS output');
  await accessibleName(page, 'dialog', 'dialog', 'Operation log');
  assert.ok(await focused('#dialog-title'));
  await press('Escape');
  assert.ok(await focused('button[data-task]'));
  console.log('Verified keyboard navigation through the guest card, reboot confirmation, static IPv4 LXC form and task log.');

  await tabTo('.nav[data-nav=settings]');
  await press('Enter');
  const setLanguage = lang => page.evaluate(`(() => {
    const field = document.querySelector('#language-select');
    field.value = ${JSON.stringify(lang)};
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await setLanguage('zh-CN');
  await until("document.documentElement.lang === 'zh-CN' && document.activeElement.id === 'language-select'", 'Chinese settings');
  await page.command('DOM.enable');
  await page.command('CSS.enable');
  const { fonts } = await page.command('CSS.getPlatformFontsForNode', { nodeId: await nodeId(page, '#page-title') });
  assert.ok(fonts.some(font => font.glyphCount > 0), 'Chinese heading must render');
  console.log('Windows Chinese settings heading fonts:', fonts.map(font => font.familyName + ' (' + font.glyphCount + ')').join(', '));
  await setLanguage('en');
  await until("document.documentElement.lang === 'en'", 'English settings');
  await tabTo('.nav[data-nav=overview]');
  await press('Enter');
  await until("document.querySelector('.hero-name h2')", 'overview for the tray check');
}

module.exports = { checkGuestDialogs, checkLoginLabels };
