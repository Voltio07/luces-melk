import * as protocol from './protocol.mjs';
import { Light } from './light.mjs';
import { load, save } from './store.mjs';

const $ = (id) => document.getElementById(id);
const STRIP_LEDS = 24;
const SWATCHES = [
  ['Rojo', 0, 100], ['Naranja', 25, 100], ['Amarillo', 55, 100], ['Verde', 120, 100],
  ['Cian', 180, 100], ['Azul', 240, 100], ['Violeta', 280, 100], ['Blanco', 0, 0],
];
const STATUS_TEXT = { connected: 'Conectada', connecting: 'Conectando…', disconnected: 'Desconectada' };

let state = load(localStorage);
let view = { mode: 'color', on: true };
const lights = new Map();
const excluded = new Set();

const update = (changes) => { state = { ...state, ...changes }; save(localStorage, state); };
const targets = () => [...lights.values()].filter((l) => l.connected && !excluded.has(l.id));
const sendAll = (kind, bytes) => targets().forEach((light) => light.send(kind, bytes));

const element = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const showNotice = (text) => { $('notice').textContent = text; $('notice').hidden = !text; };

const cssColor = (hue, saturation) => {
  const { r, g, b } = protocol.hueToRgb(hue, saturation);
  return `rgb(${r} ${g} ${b})`;
};

function render() {
  for (const key of ['hue', 'saturation', 'brightness', 'speed']) $(key).value = state[key];
  for (const key of ['saturation', 'brightness', 'speed']) $(`${key}-out`).textContent = `${state[key]} %`;
  if (document.activeElement !== $('effect-id')) $('effect-id').value = state.effectId;
  $('saturation').style.setProperty('--pure', cssColor(state.hue, 100));
  const strip = $('strip');
  strip.className = !view.on ? 'off' : view.mode === 'effect' ? 'effect' : '';
  strip.style.setProperty('--light', cssColor(state.hue, state.saturation));
  strip.style.setProperty('--level', 0.25 + (state.brightness / 100) * 0.75);
  for (const chip of document.querySelectorAll('[data-effect]')) {
    chip.setAttribute('aria-pressed', String(view.on && view.mode === 'effect' && Number(chip.dataset.effect) === state.effectId));
  }
  const usable = targets().length > 0;
  $('controls').disabled = !usable;
  $('on').disabled = !usable;
  $('off').disabled = !usable;
}

function renderLights() {
  $('lights').replaceChildren(...[...lights.values()].map((light) => {
    const box = element('input', { type: 'checkbox', checked: !excluded.has(light.id) });
    box.addEventListener('change', () => {
      if (box.checked) excluded.delete(light.id); else excluded.add(light.id);
      render();
    });
    const status = element('small', { textContent: light.error ? `${STATUS_TEXT[light.status]}: ${light.error}` : STATUS_TEXT[light.status] });
    const button = element('button', {
      type: 'button',
      textContent: light.connected ? 'Desconectar' : 'Conectar',
      disabled: light.status === 'connecting',
    });
    button.addEventListener('click', () => (light.connected ? light.disconnect() : connect(light)));
    return element('li', {}, element('label', {}, box, element('span', {}, light.name, status)), button);
  }));
  $('add').textContent = lights.size === 0 ? 'Añadir una luz' : 'Añadir otra luz';
  render();
}

function renderEffects() {
  const chip = ({ id, name }) => {
    const button = element('button', { type: 'button', textContent: name });
    button.dataset.effect = id;
    button.addEventListener('click', () => applyEffect(id));
    return button;
  };
  const savedChip = (effect, index) => {
    const remove = element('button', { type: 'button', textContent: '×' });
    remove.setAttribute('aria-label', `Borrar ${effect.name}`);
    remove.addEventListener('click', () => {
      update({ saved: state.saved.filter((_, i) => i !== index) });
      renderEffects();
    });
    return element('span', { className: 'chip-saved' }, chip(effect), remove);
  };
  $('effects').replaceChildren(...state.saved.map(savedChip), ...protocol.EFFECTS.map(chip));
  render();
}

function applyColor(changes) {
  update(changes);
  view = { mode: 'color', on: true };
  sendAll('mode', protocol.color(protocol.hueToRgb(state.hue, state.saturation)));
  render();
}

function applyEffect(id) {
  if (!Number.isInteger(id) || id < 0 || id > protocol.MAX_EFFECT) return;
  update({ effectId: id });
  view = { mode: 'effect', on: true };
  sendAll('mode', protocol.effect(id));
  sendAll('speed', protocol.speed(state.speed));
  render();
}

function applyPower(on) {
  view = { ...view, on };
  sendAll('power', protocol.power(on));
  render();
}

async function connect(light) {
  showNotice('');
  try {
    await light.connect();
  } catch (error) {
    console.error('Fallo al conectar', error);
    showNotice(`No se ha podido conectar con ${light.name}. Comprueba que esté enchufada y que ninguna otra app la esté usando.`);
  }
}

function register(device, { remembered = false } = {}) {
  if (!lights.has(device.id)) lights.set(device.id, new Light(device, { onChange: renderLights, remembered }));
  renderLights();
  return lights.get(device.id);
}

async function addLight() {
  showNotice('');
  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: protocol.NAME_PREFIX }],
      optionalServices: [protocol.SERVICE_UUID],
    });
    await connect(register(device));
  } catch (error) {
    if (error.name === 'NotFoundError') return; // La persona cerró el selector.
    console.error('Fallo al buscar luces', error);
    showNotice('No se ha podido buscar. Activa el Bluetooth y da a Chrome el permiso de «Dispositivos cercanos».');
  }
}

async function start() {
  $('strip').append(...Array.from({ length: STRIP_LEDS }, (_, i) => {
    const led = document.createElement('i');
    led.style.setProperty('--i', i);
    return led;
  }));
  $('swatches').append(...SWATCHES.map(([name, hue, saturation]) => {
    const button = element('button', { type: 'button', title: name });
    button.setAttribute('aria-label', name);
    button.style.setProperty('--c', cssColor(hue, saturation));
    button.addEventListener('click', () => applyColor({ hue, saturation }));
    return button;
  }));

  $('hue').addEventListener('input', (e) => applyColor({ hue: Number(e.target.value) }));
  $('saturation').addEventListener('input', (e) => applyColor({ saturation: Number(e.target.value) }));
  $('brightness').addEventListener('input', (e) => {
    update({ brightness: Number(e.target.value) });
    sendAll('brightness', protocol.brightness(state.brightness));
    render();
  });
  $('speed').addEventListener('input', (e) => {
    update({ speed: Number(e.target.value) });
    sendAll('speed', protocol.speed(state.speed));
    render();
  });
  $('on').addEventListener('click', () => applyPower(true));
  $('off').addEventListener('click', () => applyPower(false));
  $('prev').addEventListener('click', () => applyEffect(state.effectId - 1));
  $('next').addEventListener('click', () => applyEffect(state.effectId + 1));
  $('effect-id').addEventListener('change', (e) => {
    if (e.target.value !== '') applyEffect(Number(e.target.value));
    e.target.value = state.effectId;
  });
  $('save').addEventListener('click', () => {
    $('save-id').textContent = state.effectId;
    $('save-name').value = '';
    $('save-dialog').returnValue = '';
    $('save-dialog').showModal();
  });
  // Intro en el campo debe guardar, no activar el primer botón (Cancelar).
  $('save-name').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if ($('save-name').reportValidity()) $('save-dialog').close('ok');
  });
  $('save-dialog').addEventListener('close', () => {
    const name = $('save-name').value.trim();
    if ($('save-dialog').returnValue !== 'ok' || !name) return;
    update({ saved: [...state.saved.filter((e) => e.id !== state.effectId), { id: state.effectId, name }] });
    renderEffects();
  });
  $('add').addEventListener('click', addLight);

  renderEffects();
  renderLights();

  if (!navigator.bluetooth) {
    $('add').disabled = true;
    showNotice('Este navegador no permite usar Bluetooth. Abre la página con Chrome en Android.');
    return;
  }
  await restoreLights();
}

/** Recupera las luces ya autorizadas y las conecta. Chrome solo lo permite con una opción activada. */
async function restoreLights() {
  if (!navigator.bluetooth.getDevices) {
    $('remember-help').hidden = false;
    return;
  }
  try {
    const known = await navigator.bluetooth.getDevices();
    const restored = known
      .filter((device) => device.name?.startsWith(protocol.NAME_PREFIX))
      .map((device) => register(device, { remembered: true }));
    await Promise.all(restored.map(connect));
  } catch (error) {
    console.error('Fallo al recuperar las luces', error);
    showNotice('No se han podido recuperar tus luces. Añádelas de nuevo.');
  }
}

start();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Sin modo sin conexión', error));
}
