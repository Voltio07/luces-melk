const KEY = 'luces-melk';

export const DEFAULTS = Object.freeze({
  hue: 12, saturation: 100, brightness: 80, speed: 50, effectId: 16, saved: [],
});

const inRange = (value, min, max, fallback) =>
  Number.isFinite(value) && value >= min && value <= max ? value : fallback;

const cleanSaved = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((e) => Number.isInteger(e?.id) && e.id >= 0 && e.id <= 255 && typeof e.name === 'string')
    .map(({ id, name }) => ({ id, name: name.slice(0, 24) }));

export const sanitize = (raw) => ({
  hue: inRange(raw?.hue, 0, 359, DEFAULTS.hue),
  saturation: inRange(raw?.saturation, 0, 100, DEFAULTS.saturation),
  brightness: inRange(raw?.brightness, 1, 100, DEFAULTS.brightness),
  speed: inRange(raw?.speed, 0, 100, DEFAULTS.speed),
  effectId: inRange(raw?.effectId, 0, 255, DEFAULTS.effectId),
  saved: cleanSaved(raw?.saved),
});

export const load = (storage) => {
  try {
    return sanitize(JSON.parse(storage.getItem(KEY)));
  } catch (error) {
    console.warn('Ajustes guardados ilegibles; se usan los iniciales.', error);
    return sanitize(null);
  }
};

export const save = (storage, state) => {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('No se han podido guardar los ajustes.', error);
  }
};
