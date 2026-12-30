import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, load, sanitize, save } from '../store.mjs';

const memory = (value = null) => ({ value, getItem() { return this.value; }, setItem(_, v) { this.value = v; } });

test('sin datos usa los valores iniciales', () => {
  assert.deepEqual(load(memory()), { ...DEFAULTS });
});
test('guarda y recupera', () => {
  const storage = memory();
  const state = { ...DEFAULTS, hue: 200, saved: [{ id: 77, name: 'Fuego' }] };
  save(storage, state);
  assert.deepEqual(load(storage), state);
});
test('descarta valores corruptos', () => {
  const clean = sanitize({ hue: 9999, brightness: 'x', saved: [{ id: 300, name: 'a' }, null, { id: 5, name: 'ok' }] });
  assert.equal(clean.hue, DEFAULTS.hue);
  assert.equal(clean.brightness, DEFAULTS.brightness);
  assert.deepEqual(clean.saved, [{ id: 5, name: 'ok' }]);
});
