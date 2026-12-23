/**
 * 存檔：存在 IndexedDB，沒有 localStorage 的 5 MB 天花板，寫入也不卡畫面。
 * 存檔檔案是純資料。從檔案匯入時會清洗 HTML，不會執行檔案裡的任何程式碼；
 * 自己存進瀏覽器的不用洗，讀回來和存進去一模一樣。
 */

import { cleanHtml, cleanStrings } from './sanitize.js';
import { WINDOW, windowOf } from './output.js';
import { missing } from './store.js';
import { translator } from './text.js';

const FORMAT = 1;
const SLOT = /^(slot|auto)-\d+$/;

const kind = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);
const isLog = (log) => Array.isArray(log) && log.every((entry) => kind(entry) === 'object');
const checkSlot = (slot) => {
  if (!SLOT.test(slot)) throw new Error(`存檔格「${slot}」不對，要寫成 slot-1 或 auto-0 這種形式。`);
};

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
    this.t = engine.t ?? translator();
    this.slots = slots;
    this.autos = autos;
    this.ready = backend ? Promise.resolve(backend) : openBackend(`mise:${engine.config.id ?? engine.config.title ?? 'game'}`);
  }

  #autoIndex = null;
  #autoQueue = Promise.resolve();
  #lastWhen = 0;

  pack(extra = {}) {
    const { S, config } = this.E;
    const state = this.E.store.snapshot();
    // 同一毫秒內存兩次時也要分得出先後，「接著玩」才會接到最新的。
    this.#lastWhen = Math.max(Date.now(), this.#lastWhen + 1);
    return {
      format: FORMAT,
      game: config.id ?? null,
      version: config.version ?? 0,
      when: this.#lastWhen,
      place: this.E.scenes.get(S._scene)?.name ?? S._passage,
      clock: config.clock ? `${this.t('第 {n} 天', { n: this.E.clock.day })} ${this.E.clock.text}` : null,
      turn: S._turn,
      ...extra,
      state,
      gone: missing(state, this.E.initialState()),
    };
  }

  /**
   * 套用一份存檔。任何一步失敗，目前的遊戲都不會被動到。
   * trusted：這份是遊戲自己存的，內文不用清洗。來路不明的一律不要傳。
   */
  apply(save, { trusted = false } = {}) {
    const { t } = this;
    if (kind(save) !== 'object' || save.format !== FORMAT || kind(save.state) !== 'object') {
      throw new Error(t('這不是這個引擎的存檔。'));
    }
    const { config, migrations } = this.E;
    if ((save.game ?? null) !== (config.id ?? null)) throw new Error(t('這是另一款遊戲的存檔。'));
    const current = config.version ?? 0;
    if (typeof save.version !== typeof current) throw new Error(t('存檔沒有寫版本，沒辦法判斷要不要轉換。'));
    if (save.version > current) throw new Error(t('存檔來自較新的版本（{新}），目前遊戲是 {舊}。', { 新: save.version, 舊: current }));

    const state = structuredClone(save.state);
    if (!trusted) cleanStrings(state);
    for (const [version, migrate] of [...migrations].sort((a, b) => a[0] - b[0])) {
      if (version > save.version && version <= current) migrate(state, this.E);
    }
    if (!this.E.passages.has(state._passage)) throw new Error(t('存檔停在「{段落}」，但這個版本沒有這個段落。', { 段落: state._passage }));
    const fresh = this.E.initialState();
    for (const [key, want] of Object.entries(fresh)) {
      if (!key.startsWith('_') || !(key in state) || want === null) continue;
      if (kind(state[key]) !== kind(want)) throw new Error(t('存檔內容壞了：「{欄位}」的格式不對。', { 欄位: key }));
    }
    state._log ??= [];
    state._dialogs ??= [];
    if (state._timers?.some((one) => !Array.isArray(one?.path))) throw new Error(t('存檔內容壞了：「{欄位}」的格式不對。', { 欄位: '_timers' }));
    if (!isLog(state._log) || !state._dialogs.every((one) => kind(one) === 'object' && isLog(one.log))) throw new Error(t('存檔內容壞了：文字紀錄讀不出來。'));
    const text = (html) => (trusted ? String(html) : cleanHtml(String(html)));
    const tidy = (log) => log.map((entry) => ({ ...entry, html: text(entry.html ?? ''), ...(entry.label ? { label: text(entry.label) } : {}) }));
    state._log = tidy(state._log);
    // 改版後拿掉的視窗就不開了
    state._dialogs = state._dialogs.filter(({ name }) => this.E.piece(name)).map((one) => ({ ...one, log: tidy(one.log) }));
    // 它們的計時和 _變數 也一起收掉，不然會在背後繼續跑
    const open = new Set(state._dialogs.map(({ key }) => key));
    const lost = (key) => key?.startsWith(WINDOW) && !open.has(key);
    if (state._timers) state._timers = state._timers.filter(({ path }) => !lost(windowOf(path)));
    for (const key of Object.keys(state._local ?? {})) if (lost(key)) delete state._local[key];

    // 玩家用掉的東西不補回來；引擎自己的欄位一定要補
    const gone = Array.isArray(save.gone) ? save.gone.filter((path) => Array.isArray(path) && !String(path[0]).startsWith('_')) : [];
    const restore = this.E.store.replace(state, fresh, gone);
    this.E.deltas.clear();
    try {
      this.E.emit('load', { save });
    } catch (error) {
      restore();
      throw error;
    }
    this.E.store.note({ turn: state._turn, type: 'load', label: null, passage: state._passage });
  }

  /** 先打包再等資料庫：存到的是呼叫當下的狀態，不是幾毫秒後的。 */
  async write(slot, extra) {
    checkSlot(slot);
    return this.#put(slot, this.pack(extra));
  }

  async #put(slot, save) {
    await (await this.ready).set(slot, save);
    this.E.emit('saved', { slot });
    return save;
  }

  /** 自動存檔輪流寫，最近幾份都留著，不會一次蓋掉。 */
  auto(extra) {
    const save = this.pack(extra);
    const run = async () => {
      if (this.#autoIndex === null) {
        const newest = (await this.list()).filter((s) => s.slot.startsWith('auto-')).sort((a, b) => b.when - a.when)[0];
        this.#autoIndex = newest ? Number(newest.slot.slice(5)) + 1 : 0;
      }
      return this.#put(`auto-${this.#autoIndex++ % this.autos}`, save);
    };
    // 排隊寫，連續兩步才不會搶到同一格。
    const done = this.#autoQueue.then(run);
    this.#autoQueue = done.catch(() => {});
    return done;
  }

  async read(slot) {
    const save = await (await this.ready).get(slot);
    if (!save) throw new Error(this.t('這一格是空的。'));
    this.apply(save, { trusted: true });
  }

  async remove(slot) {
    await (await this.ready).delete(slot);
  }

  /** 列出摘要，不含完整狀態。 */
  async list() {
    const backend = await this.ready;
    const keys = (await backend.keys()).filter((key) => SLOT.test(key));
    const saves = await Promise.all(keys.map(async (slot) => ({ slot, save: await backend.get(slot) })));
    return saves.filter(({ save }) => save?.format === FORMAT).map(({ slot, save: { state, gone, ...info } }) => ({ slot, ...info }));
  }

  export() {
    return JSON.stringify(this.pack());
  }

  /** 匯入別人給的存檔。trusted 只給自己剛匯出的用，例如重新整理前先留著的那一份。 */
  import(text, { trusted = false } = {}) {
    let save;
    try {
      // __proto__ 之類的鍵一律丟掉，避免存檔汙染物件原型。
      save = JSON.parse(text, (key, value) => (key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value));
    } catch {
      throw new Error(this.t('檔案讀不出來，可能不是存檔或已經損壞。'));
    }
    this.apply(save, { trusted });
  }
}
