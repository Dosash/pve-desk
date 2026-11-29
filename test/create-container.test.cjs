const assert = require('node:assert/strict');
const test = require('node:test');
const { createParams } = require('../app/create-container.cjs');

const input = {
  vmid: 123, hostname: 'guest.example.test', template: 'templates:vztmpl/example.tar.zst',
  storage: 'disks', disk: 8, cores: 2, memory: 512, password: '', start: false,
  ipMode: 'dhcp', bridge: 'vmbr0',
};
const commonParams = {
  vmid: 123, hostname: 'guest.example.test', ostemplate: 'templates:vztmpl/example.tar.zst',
  storage: 'disks', rootfs: 'disks:8', cores: 2, memory: 512, unprivileged: 1, start: 0,
};

test('createParams builds a DHCP interface and omits the empty password', () => {
  assert.deepEqual(createParams(input), {
    ...commonParams, net0: 'name=eth0,type=veth,bridge=vmbr0,ip=dhcp',
  });
});

test('createParams sends the static address, gateway and selected start option', () => {
  assert.deepEqual(createParams({
    ...input, ipMode: 'static', address: '192.0.2.50/24', gateway: '192.0.2.1', start: true,
  }), { ...commonParams, net0: 'name=eth0,type=veth,bridge=vmbr0,ip=192.0.2.50/24,gw=192.0.2.1', start: 1 });
});

test('createParams omits the interface when networking is disabled', () => {
  assert.deepEqual(createParams({ ...input, ipMode: 'none', bridge: '' }), commonParams);
});

for (const [field, changes, message] of [
  ['ID', { vmid: 99 }, /ID field/],
  ['hostname', { hostname: 'guest-.example.test' }, /hostname/],
  ['template', { template: 'templates:iso/example.iso' }, /OS template/],
  ['disk', { disk: 0 }, /Disk field/],
  ['cores', { cores: 1.5 }, /CPU cores field/],
  ['memory', { memory: 15 }, /Memory field/],
  ['gateway', { ipMode: 'static', address: '192.0.2.50/24', gateway: '192.0.2.300' }, /IPv4 gateway/],
]) {
  test(`createParams rejects an invalid ${field}`, () => {
    assert.throws(() => createParams({ ...input, ...changes }), message);
  });
}
