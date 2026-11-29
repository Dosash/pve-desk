const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeOrigin } = require('../app/proxmox.cjs');

for (const [input, origin] of [
  ['node.example.test', 'https://node.example.test:8006'],
  ['node.example.test:8443', 'https://node.example.test:8443'],
  ['https://NODE.example.test/', 'https://node.example.test'],
  ['https://node.example.test:8443/', 'https://node.example.test:8443'],
  ['2001:db8::1', 'https://[2001:db8::1]:8006'],
  ['[2001:db8::1]:8443', 'https://[2001:db8::1]:8443'],
  ['bücher.example', 'https://xn--bcher-kva.example:8006'],
]) {
  test(`normalizeOrigin maps ${input} to ${origin}`, () => {
    assert.equal(normalizeOrigin(input), origin);
  });
}

for (const input of ['http://node.example.test', 'https://user@node.example.test', 'node.example.test:0']) {
  test(`normalizeOrigin rejects ${input}`, () => {
    assert.throws(() => normalizeOrigin(input), /hostname or HTTPS URL/);
  });
}
