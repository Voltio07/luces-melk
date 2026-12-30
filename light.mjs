import * as protocol from './protocol.mjs';

const HANDSHAKE_PAUSE_MS = 600;
const WRITE_GAP_MS = 40;
const RECONNECT_DELAYS_MS = [1000, 3000, 6000];
const SEARCH_MS = 10000;

const defaultWait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Espera a que el dispositivo se anuncie: Chrome no conecta con uno recordado que aún no ha visto.
 * Si no llega el anuncio, se sigue adelante y es la propia conexión la que decide.
 */
async function waitUntilSeen(device, searchMs) {
  const search = new AbortController();
  let timer;
  try {
    const seen = new Promise((resolve) => {
      device.addEventListener('advertisementreceived', resolve, { once: true, signal: search.signal });
      timer = setTimeout(resolve, searchMs);
    });
    await Promise.all([device.watchAdvertisements({ signal: search.signal }), seen]);
  } catch (error) {
    console.warn('No se ha podido buscar la luz; se intenta conectar igualmente.', error);
  } finally {
    clearTimeout(timer);
    search.abort();
  }
}

/**
 * Una luz conectada por Bluetooth. Las órdenes salen de una en una y, si se
 * acumulan varias del mismo tipo (al mover un control), solo se envía la última.
 */
export class Light {
  #characteristic = null;
  #pending = new Map();
  #draining = null;
  #wantConnected = false;
  #needsSearch;
  #searchMs;
  #wait;
  #onChange;

  constructor(device, { onChange = () => {}, wait = defaultWait, remembered = false, searchMs = SEARCH_MS } = {}) {
    this.device = device;
    this.status = 'disconnected';
    this.error = '';
    this.#onChange = onChange;
    this.#wait = wait;
    this.#needsSearch = remembered && typeof device.watchAdvertisements === 'function';
    this.#searchMs = searchMs;
    device.addEventListener('gattserverdisconnected', () => this.#handleDrop());
  }

  get id() { return this.device.id; }
  get name() { return (this.device.name || 'Luz').replace(/\s+/g, ' ').trim(); }
  get connected() { return this.status === 'connected'; }

  async connect() {
    if (this.status === 'connecting' || this.connected) return;
    this.#wantConnected = true;
    await this.#open();
  }

  disconnect() {
    this.#wantConnected = false;
    this.#pending.clear();
    this.device.gatt.disconnect();
    this.#characteristic = null;
    this.#setStatus('disconnected');
  }

  /** Encola una orden; `kind` identifica el control que la genera. */
  send(kind, bytes) {
    if (!this.connected) return Promise.resolve();
    this.#pending.delete(kind);
    this.#pending.set(kind, bytes);
    this.#draining ??= this.#drain().finally(() => { this.#draining = null; });
    return this.#draining;
  }

  async #open() {
    this.#setStatus('connecting');
    try {
      if (this.#needsSearch) {
        await waitUntilSeen(this.device, this.#searchMs);
      }
      const server = await this.device.gatt.connect();
      this.#needsSearch = false;
      const service = await server.getPrimaryService(protocol.SERVICE_UUID);
      const characteristic = await service.getCharacteristic(protocol.WRITE_UUID);
      // El saludo apaga la tira, por eso se enciende justo después.
      for (const bytes of protocol.handshake()) {
        await characteristic.writeValueWithoutResponse(bytes);
        await this.#wait(HANDSHAKE_PAUSE_MS);
      }
      await characteristic.writeValueWithoutResponse(protocol.power(true));
      this.#characteristic = characteristic;
      this.#setStatus('connected');
    } catch (error) {
      this.#characteristic = null;
      this.#setStatus('disconnected', error.message);
      throw error;
    }
  }

  async #drain() {
    while (this.#pending.size > 0 && this.#characteristic) {
      const [kind, bytes] = this.#pending.entries().next().value;
      this.#pending.delete(kind);
      try {
        await this.#characteristic.writeValueWithoutResponse(bytes);
      } catch (error) {
        this.error = error.message;
        this.#onChange(this);
      }
      await this.#wait(WRITE_GAP_MS);
    }
  }

  async #handleDrop() {
    if (!this.connected) return;
    this.#characteristic = null;
    this.#pending.clear();
    this.#setStatus('disconnected', 'Se ha perdido la conexión');
    for (const delay of RECONNECT_DELAYS_MS) {
      await this.#wait(delay);
      if (!this.#wantConnected || this.status !== 'disconnected') return;
      try {
        await this.#open();
        return;
      } catch {
        // #open ya ha guardado el error; queda visible si fallan todos los intentos.
      }
    }
  }

  #setStatus(status, error = '') {
    this.status = status;
    this.error = error;
    this.#onChange(this);
  }
}
