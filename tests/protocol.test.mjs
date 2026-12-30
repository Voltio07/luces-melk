import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../protocol.mjs';

const hex = (bytes) => Buffer.from(bytes).toString('hex');

test('las tramas coinciden con las publicadas para MELK-OA10', () => {
  assert.deepEqual(p.handshake().map(hex), ['7e0783', '7e0404']);
  assert.equal(hex(p.power(true)), '7e0404f00001ff00ef');
  assert.equal(hex(p.power(false)), '7e0404000000ff00ef');
  assert.equal(hex(p.color({ r: 255, g: 16, b: 0 })), '7e000503ff100000ef');
  assert.equal(hex(p.brightness(100)), '7e04016401ffff00ef');
  assert.equal(hex(p.effect(207)), '7e0503cf06ffff00ef');
  assert.equal(hex(p.speed(100)), '7e0402ffffffff00ef');
});

test('limita los valores fuera de rango', () => {
  assert.equal(p.brightness(0)[3], 1);
  assert.equal(p.brightness(500)[3], 100);
  assert.equal(p.speed(-5)[3], 0);
  assert.equal(p.effect(999)[3], 255);
});

test('rechaza valores no numéricos', () => {
  assert.throws(() => p.brightness('hola'), TypeError);
  assert.throws(() => p.color({ r: 1, g: 2 }), TypeError);
});

test('convierte tono e intensidad a RGB', () => {
  assert.deepEqual(p.hueToRgb(0, 100), { r: 255, g: 0, b: 0 });
  assert.deepEqual(p.hueToRgb(120, 100), { r: 0, g: 255, b: 0 });
  assert.deepEqual(p.hueToRgb(240, 100), { r: 0, g: 0, b: 255 });
  assert.deepEqual(p.hueToRgb(360, 100), { r: 255, g: 0, b: 0 });
  assert.deepEqual(p.hueToRgb(200, 0), { r: 255, g: 255, b: 255 });
});

test('no hay efectos repetidos', () => {
  assert.equal(new Set(p.EFFECTS.map((e) => e.id)).size, p.EFFECTS.length);
});
