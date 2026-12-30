// Órdenes de los controladores MELK-OA10.
// Fuente: https://github.com/dave-code-ruiz/elkbledom (licencia MIT).
export const NAME_PREFIX = 'MELK';
export const SERVICE_UUID = '0000fff0-0000-1000-8000-00805f9b34fb';
export const WRITE_UUID = '0000fff3-0000-1000-8000-00805f9b34fb';

export const MAX_EFFECT = 255;

export const EFFECTS = Object.freeze([
  { id: 0, name: 'Automático' },
  { id: 1, name: 'Magia' },
  { id: 16, name: 'Arcoíris' },
  { id: 32, name: 'Ola de color' },
  { id: 48, name: 'Respiración' },
  { id: 64, name: 'Destellos' },
  { id: 128, name: 'Salto RGB' },
  { id: 144, name: 'Fundido RGB' },
  { id: 207, name: 'Barrido azul' },
  { id: 2, name: 'Efecto 2' },
  { id: 3, name: 'Efecto 3' },
  { id: 4, name: 'Efecto 4' },
  { id: 5, name: 'Efecto 5' },
]);

const toInt = (value, min, max) => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new TypeError(`Valor no numérico: ${value}`);
  return Math.min(max, Math.max(min, Math.round(number)));
};

const frame = (...bytes) => Uint8Array.from(bytes);

export const handshake = () => [frame(0x7e, 0x07, 0x83), frame(0x7e, 0x04, 0x04)];

export const power = (on) =>
  on
    ? frame(0x7e, 0x04, 0x04, 0xf0, 0x00, 0x01, 0xff, 0x00, 0xef)
    : frame(0x7e, 0x04, 0x04, 0x00, 0x00, 0x00, 0xff, 0x00, 0xef);

export const color = ({ r, g, b }) =>
  frame(0x7e, 0x00, 0x05, 0x03, toInt(r, 0, 255), toInt(g, 0, 255), toInt(b, 0, 255), 0x00, 0xef);

export const brightness = (percent) =>
  frame(0x7e, 0x04, 0x01, toInt(percent, 1, 100), 0x01, 0xff, 0xff, 0x00, 0xef);

export const effect = (id) =>
  frame(0x7e, 0x05, 0x03, toInt(id, 0, MAX_EFFECT), 0x06, 0xff, 0xff, 0x00, 0xef);

// elkbledom documenta 0-255, pero en las luces reales el efecto se para al pasar de ~107.
export const speed = (percent) =>
  frame(0x7e, 0x04, 0x02, toInt(percent, 0, 100), 0xff, 0xff, 0xff, 0x00, 0xef);

/** Tono 0-360 e intensidad 0-100 (0 = blanco) a RGB, siempre a valor máximo. */
export const hueToRgb = (hue, saturation) => {
  const h = ((Number(hue) % 360) + 360) % 360;
  const s = toInt(saturation, 0, 100) / 100;
  const channel = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return { r: channel(5), g: channel(3), b: channel(1) };
};
