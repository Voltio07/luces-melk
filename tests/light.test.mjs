import test from 'node:test';
import assert from 'node:assert/strict';
import { Light } from '../light.mjs';
import * as p from '../protocol.mjs';

const hex = (bytes) => Buffer.from(bytes).toString('hex');
const tick = () => new Promise((resolve) => setImmediate(resolve));

const fakeDevice = ({ failures = 0 } = {}) => {
  const target = new EventTarget();
  const writes = [];
  let left = failures;
  const characteristic = { writeValueWithoutResponse: async (b) => { await tick(); writes.push(hex(b)); } };
  const gatt = {
    attempts: 0,
    async connect() {
      gatt.attempts += 1;
      if (left > 0) { left -= 1; throw new Error('sin respuesta'); }
      return { getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) };
    },
    disconnect() { target.dispatchEvent(new Event('gattserverdisconnected')); },
  };
  return Object.assign(target, { id: 'x', name: 'MELK-OA10   B1', gatt, writes, failNext: (n) => { left = n; } });
};
const wait = () => tick();

test('al conectar envía el saludo y enciende', async () => {
  const device = fakeDevice();
  const light = new Light(device, { wait });
  await light.connect();
  assert.equal(light.connected, true);
  assert.equal(light.name, 'MELK-OA10 B1');
  assert.deepEqual(device.writes, ['7e0783', '7e0404', hex(p.power(true))]);
});

test('al mover un control rápido solo llega el último valor pendiente', async () => {
  const device = fakeDevice();
  const light = new Light(device, { wait });
  await light.connect();
  device.writes.length = 0;
  let last;
  for (let i = 1; i <= 50; i += 1) last = light.send('brightness', p.brightness(i));
  await last;
  assert.ok(device.writes.length <= 2);
  assert.equal(device.writes.at(-1), hex(p.brightness(50)));
});

test('mantiene órdenes de distinto tipo', async () => {
  const device = fakeDevice();
  const light = new Light(device, { wait });
  await light.connect();
  device.writes.length = 0;
  light.send('mode', p.effect(16));
  await light.send('speed', p.speed(50));
  assert.deepEqual(device.writes, [hex(p.effect(16)), hex(p.speed(50))]);
});

test('informa del fallo al conectar', async () => {
  const light = new Light(fakeDevice({ failures: 1 }), { wait });
  await assert.rejects(light.connect(), /sin respuesta/);
  assert.equal(light.status, 'disconnected');
  assert.equal(light.error, 'sin respuesta');
});

test('si se corta, reintenta hasta reconectar', async () => {
  const device = fakeDevice();
  const light = new Light(device, { wait });
  await light.connect();
  device.failNext(1);
  device.dispatchEvent(new Event('gattserverdisconnected'));
  for (let i = 0; i < 40; i += 1) await tick();
  assert.equal(light.connected, true);
  assert.equal(device.gatt.attempts, 3);
});

test('si se desconecta a propósito, no reconecta ni envía', async () => {
  const device = fakeDevice();
  const light = new Light(device, { wait });
  await light.connect();
  light.disconnect();
  device.writes.length = 0;
  await light.send('mode', p.effect(1));
  for (let i = 0; i < 40; i += 1) await tick();
  assert.equal(light.status, 'disconnected');
  assert.equal(device.gatt.attempts, 1);
  assert.deepEqual(device.writes, []);
});
