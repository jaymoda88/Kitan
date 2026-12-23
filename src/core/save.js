/**
 * 存檔：存在 IndexedDB，沒有 localStorage 的 5 MB 天花板，寫入也不卡畫面。
 * 存檔檔案是純資料。匯入時會清洗 HTML，不會執行檔案裡的任何程式碼。
 */

import { cleanHtml } from './sanitize.js';

const FORMAT = 1;
const SLOT = /^(slot|auto)-\d+$/;

/** 三種後端介面相同：IndexedDB → localStorage → 記憶體，依序退讓。 */
async function openBackend(name) {
  try {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('kv');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    });
    const run = (mode, work) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('kv', mode);
        const request = work(tx.objectStore('kv'));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    return {
      kind: 'indexeddb',
      get: (key) => run('readonly', (s) => s.get(key)),
      set: (key, value) => run('readwrite', (s) => s.put(value, key)),
      delete: (key) => run('readwrite', (s) => s.delete(key)),
      keys: () => run('readonly', (s) => s.getAllKeys()),
    };
  } catch {
    try {
      const prefix = `${name}:`;
      localStorage.setItem(`${prefix}?`, '1');
      localStorage.removeItem(`${prefix}?`);
      return {
        kind: 'localstorage',
        get: async (key) => JSON.parse(localStorage.getItem(prefix + key) ?? 'null') ?? undefined,
        set: async (key, value) => localStorage.setItem(prefix + key, JSON.stringify(value)),
        delete: async (key) => localStorage.removeItem(prefix + key),
        keys: async () => Object.keys(localStorage).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
      };
    } catch {
      return memoryBackend();
    }
  }
}

export function memoryBackend() {
  const map = new Map();
  return {
    kind: 'memory',
    get: async (key) => structuredClone(map.get(key)),
    set: async (key, value) => void map.set(key, structuredClone(value)),
    delete: async (key) => void map.delete(key),
    keys: async () => [...map.keys()],
  };
}

export class Saves {
  constructor(engine, { slots = 12, autos = 5, backend } = {}) {
    this.E = engine;
    this.slots = slots;
    this.autos = autos;
    this.ready = backend ? Promise.resolve(backend) : openBackend(`mise:${engine.config.id ?? engine.config.title ?? 'game'}`);
    this.#autoIndex = null;
  }

  #autoIndex;

  pack(extra = {}) {
    const { S, config } = this.E;
    return {
      format: FORMAT,
      game: config.id ?? null,
      version: config.version ?? 0,
      when: Date.now(),
      place: this.E.scenes.get(S._scene)?.name ?? S._passage,
      clock: config.clock ? `第 ${this.E.clock.day} 天 ${this.E.clock.text}` : null,
      turn: S._turn,
      ...extra,
      state: this.E.store.snapshot(),
    };
  }

  /** 套用一份存檔。任何一步失敗，目前的遊戲都不會被動到。 */
  apply(save) {
    if (!save || typeof save !== 'object' || save.format !== FORMAT || typeof save.state !== 'object') {
      throw new Error('這不是這個引擎的存檔。');
    }
    const { config, migrations } = this.E;
    if ((save.game ?? null) !== (config.id ?? null)) throw new Error('這是另一款遊戲的存檔。');
    const current = config.version ?? 0;
    if (save.version > current) throw new Error(`存檔來自較新的版本（${save.version}），目前遊戲是 ${current}。`);

    const state = structuredClone(save.state);
    for (const [version, migrate] of [...migrations].sort((a, b) => a[0] - b[0])) {
      if (version > save.version && version <= current) migrate(state, this.E);
    }
    if (!this.E.passages.has(state._passage)) throw new Error(`存檔停在「${state._passage}」，但這個版本沒有這個段落。`);
    state._log = (Array.isArray(state._log) ? state._log : []).map((entry) => ({
      ...entry,
      html: cleanHtml(String(entry.html ?? '')),
      ...(entry.label ? { label: cleanHtml(String(entry.label)) } : {}),
    }));

    this.E.store.replace(state, this.E.initialState());
    this.E.deltas.clear();
    this.E.emit('load', { save });
  }

  async write(slot, extra) {
    if (!SLOT.test(slot)) throw new Error(`存檔格「${slot}」不對，要寫成 slot-1 或 auto-0 這種形式。`);
    const backend = await this.ready;
    const save = this.pack(extra);
    await backend.set(slot, save);
    this.E.emit('saved', { slot });
    return save;
  }

  /** 自動存檔輪流寫，最近幾份都留著，不會一次蓋掉。 */
  async auto(extra) {
    if (this.#autoIndex === null) {
      const newest = (await this.list()).filter((s) => s.slot.startsWith('auto-')).sort((a, b) => b.when - a.when)[0];
      this.#autoIndex = newest ? Number(newest.slot.slice(5)) + 1 : 0;
    }
    const slot = `auto-${this.#autoIndex++ % this.autos}`;
    return this.write(slot, extra);
  }

  async read(slot) {
    const save = await (await this.ready).get(slot);
    if (!save) throw new Error('這一格是空的。');
    this.apply(save);
  }

  async remove(slot) {
    await (await this.ready).delete(slot);
  }

  /** 列出摘要，不含完整狀態。 */
  async list() {
    const backend = await this.ready;
    const keys = (await backend.keys()).filter((key) => SLOT.test(key));
    const saves = await Promise.all(keys.map(async (slot) => ({ slot, save: await backend.get(slot) })));
    return saves.filter(({ save }) => save?.format === FORMAT).map(({ slot, save: { state, ...info } }) => ({ slot, ...info }));
  }

  export() {
    return JSON.stringify(this.pack());
  }

  import(text) {
    let save;
    try {
      // __proto__ 之類的鍵一律丟掉，避免存檔汙染物件原型。
      save = JSON.parse(text, (key, value) => (key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value));
    } catch {
      throw new Error('檔案讀不出來，可能不是存檔或已經損壞。');
    }
    this.apply(save);
  }
}
