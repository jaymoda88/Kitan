/**
 * 存檔：存在 IndexedDB，沒有 localStorage 的 5 MB 天花板，寫入也不卡畫面。
 * 存檔檔案是純資料。從檔案匯入時會清洗 HTML，不會執行檔案裡的任何程式碼；
 * 自己存進瀏覽器的不用洗，讀回來和存進去一模一樣。
 */

import { cleanHtml, cleanStrings } from './sanitize.js';
import { moveSaves } from './oldname.js';
import { WINDOW, windowOf } from './output.js';
import { missing } from './store.js';
import { said, translator } from './text.js';

const FORMAT = 1;
const SLOT = /^(slot|auto)-\d+$/;
/** 存檔順便留著最近幾步，讀回來還能往回退。整份大約最多幾個字，狀態很大時就少留幾步。 */
const KEEP_STEPS = 10;
const KEEP_SIZE = 2e6;
/** 存檔碼解開後最多多大。別人給的可能是故意做得很肥的。 */
const CODE_LIMIT = 50e6;

const kind = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);
const isLog = (log) => Array.isArray(log) && log.every((entry) => kind(entry) === 'object');
const checkSlot = (slot) => {
  if (!SLOT.test(slot)) throw new Error(`存檔格「${slot}」不對，要寫成 slot-1 或 auto-0 這種形式。`);
};

/** 三種後端介面相同：IndexedDB → localStorage → 記憶體，依序退讓。 */
async function openBackend(name, ready) {
  const backend = await pickBackend(name);
  if (backend.kind !== 'memory') await ready(backend, name);
  return backend;
}

async function pickBackend(name) {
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

/**
 * 文字紀錄每一步幾乎一樣，只留一份：現在的紀錄裡有的寫第幾個，沒有的放進 more。
 * 十步的歷史就跟一步差不多大。
 */
function thin(past, log) {
  const seen = new Map(log.map((entry, i) => [JSON.stringify(entry), i]));
  const more = [];
  const steps = past.steps.map((step) => {
    if (!step.put._log) return step;
    const { _log, ...put } = step.put;
    const lines = _log.map((entry) => {
      const text = JSON.stringify(entry);
      if (!seen.has(text)) {
        seen.set(text, log.length + more.length);
        more.push(entry);
      }
      return seen.get(text);
    });
    return { ...step, put, lines };
  });
  return { ...past, steps, more };
}

const fatten = ({ steps, more = [], base }, log) => ({
  base,
  steps: steps.map(({ lines, ...step }) => (lines ? { ...step, put: { ...step.put, _log: structuredClone(lines.map((i) => (i < log.length ? log[i] : more[i - log.length]))) } } : step)),
});

/** 狀態有哪些欄位、各是哪一種。改版後多了欄位，以前那幾步裡沒有，退回去會壞，所以對不上就不要。 */
function shapeOf(value) {
  if (kind(value) !== 'object') return kind(value)[0];
  return `{${Object.keys(value).sort().map((key) => `${key}:${shapeOf(value[key])}`).join()}}`;
}
/** 只用來比對是不是同一份，不用防人猜。 */
const digest = (text) => {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
};

export class Saves {
  /** allow(S, E) 回傳 true 才准存，不然回傳原因。note(S, E) 是寫在存檔格上的說明。history 是順便留幾步。 */
  constructor(engine, { slots = 12, autos = 5, allow = null, note = null, history = KEEP_STEPS, backend } = {}) {
    this.E = engine;
    this.t = engine.t ?? translator();
    this.slots = slots;
    this.autos = autos;
    this.history = history;
    this.rules = { allow, note };
    this.ready = backend ? Promise.resolve(backend) : openBackend(`kitan:${engine.config.id ?? engine.config.title ?? 'game'}`, moveSaves);
  }

  #autoIndex = null;
  #autoQueue = Promise.resolve();
  #lastWhen = 0;

  /** 現在為什麼不能存檔；可以存就是 null。 */
  get blocked() {
    const answer = this.rules.allow?.(this.E.S, this.E) ?? true;
    return answer === true ? null : typeof answer === 'string' && answer ? answer : answer ? null : this.t('現在不能存檔。');
  }

  #permit() {
    const { blocked } = this;
    if (blocked !== null) throw said(blocked);
  }

  /** 目前進度變成一個物件。不管 allow，因為重新整理網頁時也要用。 */
  pack(extra = {}) {
    const { S, config } = this.E;
    const note = this.rules.note?.(S, this.E);
    const state = this.E.store.snapshot();
    // 同一毫秒內存兩次時也要分得出先後，「接著玩」才會接到最新的。
    this.#lastWhen = Math.max(Date.now(), this.#lastWhen + 1);
    return {
      format: FORMAT,
      game: config.id ?? null,
      version: config.version ?? 0,
      when: this.#lastWhen,
      place: this.E.scenes.get(S._scene)?.name ?? this.E.tr(S._passage),
      clock: config.clock ? `${this.t('第 {n} 天', { n: this.E.clock.day })} ${this.E.clock.text}` : null,
      turn: S._turn,
      ...(note ? { note: String(note) } : {}),
      ...extra,
      state,
      gone: missing(state, this.E.initialState()),
    };
  }

  /** 最近幾步，跟著 pack() 一起存。 */
  #past(state, count) {
    if (!(count > 0)) return {};
    const { steps, base } = this.E.store.tail(count, KEEP_SIZE);
    const past = { base, steps: steps.map((step) => ({ ...step, note: JSON.parse(JSON.stringify(step.note)) })) };
    return { past: { shape: this.#shape(), ...thin(past, state._log ?? []) } };
  }

  #shape() {
    return digest(shapeOf(this.E.initialState()));
  }

  /** 接回最近幾步。改過版的不接：以前的樣子這個版本不一定認得。 */
  #recall(save) {
    const { past } = save;
    if (!past || save.version !== (this.E.config.version ?? 0) || past.shape !== this.#shape()) return;
    const { steps, base } = fatten(past, save.state._log ?? []);
    // 可能剛好把某一段刪掉或改名了，那一步之前的就不要了
    const lost = steps.findIndex(({ put }) => '_passage' in put && !this.E.passages.has(put._passage));
    this.E.store.recover(lost < 0 ? { steps, base } : { steps: steps.slice(0, lost), base: steps[lost].note });
  }

  /**
   * 套用一份存檔。任何一步失敗，目前的遊戲都不會被動到。
   * trusted：這份是遊戲自己存的，內文不用清洗。來路不明的一律不要傳。
   */
  apply(save, { trusted = false } = {}) {
    const { t } = this;
    this.#valid(save);
    const { migrations } = this.E;
    const current = this.E.config.version ?? 0;
    const state = structuredClone(save.state);
    if (!trusted) {
      cleanStrings(state);
      state._foreign = this.E.suspect(state);
    }
    for (const [version, migrate] of [...migrations].sort((a, b) => a[0] - b[0])) {
      if (version > save.version && version <= current) migrate(state, this.E);
    }
    if (!this.E.passages.has(state._passage)) throw said(t('存檔停在「{段落}」，但這個版本沒有這個段落。', { 段落: state._passage }));
    const fresh = this.E.initialState();
    for (const [key, want] of Object.entries(fresh)) {
      if (!key.startsWith('_') || !(key in state) || want === null) continue;
      if (kind(state[key]) !== kind(want)) throw said(t('存檔內容壞了：「{欄位}」的格式不對。', { 欄位: key }));
    }
    state._log ??= [];
    state._dialogs ??= [];
    if (state._timers?.some((one) => !Array.isArray(one?.path))) throw said(t('存檔內容壞了：「{欄位}」的格式不對。', { 欄位: '_timers' }));
    if (!isLog(state._log) || !state._dialogs.every((one) => kind(one) === 'object' && isLog(one.log))) throw said(t('存檔內容壞了：文字紀錄讀不出來。'));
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
    if (trusted) this.#recall(save); // 別人給的存檔就算帶著歷史也不收
  }

  /** 是不是這款遊戲、這個版本讀得懂的存檔。 */
  #valid(save) {
    const { t } = this;
    if (kind(save) !== 'object' || save.format !== FORMAT || kind(save.state) !== 'object') {
      throw said(t('這不是這個引擎的存檔。'));
    }
    const { config } = this.E;
    if ((save.game ?? null) !== (config.id ?? null)) throw said(t('這是另一款遊戲的存檔。'));
    const current = config.version ?? 0;
    if (typeof save.version !== typeof current) throw said(t('存檔沒有寫版本，沒辦法判斷要不要轉換。'));
    if (save.version > current) throw said(t('存檔來自較新的版本（{新}），目前遊戲是 {舊}。', { 新: save.version, 舊: current }));
  }

  /** 先打包再等資料庫：存到的是呼叫當下的狀態，不是幾毫秒後的。 */
  async write(slot, extra) {
    checkSlot(slot);
    this.#permit();
    return this.#put(slot, this.#full(extra));
  }

  /** 存進格子的那一份：現在的狀態，加上最近幾步。 */
  #full(extra, count = this.history) {
    const save = this.pack(extra);
    return { ...save, ...this.#past(save.state, count) };
  }

  async #put(slot, save) {
    const backend = await this.ready;
    const { past, ...now } = save;
    // localStorage 只有 5 MB，歷史放不下就只存現在
    await backend.set(slot, backend.kind === 'localstorage' ? now : save);
    this.E.emit('saved', { slot });
    return now;
  }

  /** 自動存檔輪流寫，最近幾份都留著，不會一次蓋掉。現在不准存就跳過，回傳 null。 */
  async auto(extra) {
    if (this.blocked !== null) return null;
    const save = this.#full(extra);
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
    const save = await this.get(slot);
    if (!save) throw said(this.t('這一格是空的。'));
    this.apply(save, { trusted: !save.foreign }); // 整包匯入進來的，不算自己存的
  }

  /** 一格的完整內容；空的就是 null。 */
  async get(slot) {
    return (await (await this.ready).get(slot)) ?? null;
  }

  async remove(slot) {
    await (await this.ready).delete(slot);
    this.E.emit('saved', { slot, removed: true });
  }

  /** 全部的格子都清掉，自動存檔也是。 */
  async clear() {
    const backend = await this.ready;
    for (const slot of (await backend.keys()).filter((key) => SLOT.test(key))) await this.remove(slot);
  }

  /** 最近存的那一格的摘要；沒有存檔就是 null。 */
  async newest() {
    return (await this.list()).sort((a, b) => b.when - a.when)[0] ?? null;
  }

  /** 讀最近的那一格。沒有存檔就回傳 false。 */
  async continue() {
    const one = await this.newest();
    if (!one) return false;
    await this.read(one.slot);
    return true;
  }

  /** 列出摘要，不含完整狀態。 */
  async list() {
    const backend = await this.ready;
    const keys = (await backend.keys()).filter((key) => SLOT.test(key));
    const saves = await Promise.all(keys.map(async (slot) => ({ slot, save: await backend.get(slot) })));
    return saves.filter(({ save }) => save?.format === FORMAT).map(({ slot, save: { state, gone, past, ...info } }) => ({ slot, ...info }));
  }

  export() {
    this.#permit();
    return JSON.stringify(this.pack());
  }

  /** 重新整理網頁之前留著的那一份：加上最近幾步，回來之後還能往回退。換語言重印文字也靠它，所以一定留。 */
  keep() {
    return JSON.stringify({ ...this.#full({}, Math.max(KEEP_STEPS, this.history)), lang: this.E.config.lang });
  }

  /** 接回 keep() 留的那一份。只能給自己剛留的。 */
  resume(text) {
    this.apply(JSON.parse(text), { trusted: true });
  }

  /** 全部的存檔格和跨周目記憶包成一段文字，換電腦時用。 */
  async exportAll() {
    const backend = await this.ready;
    const keys = (await backend.keys()).filter((key) => SLOT.test(key));
    const slots = Object.fromEntries(await Promise.all(keys.map(async (slot) => {
      const { past, ...save } = await backend.get(slot); // 匯出的檔案不帶歷史：匯入時反正不收
      return [slot, save];
    })));
    return JSON.stringify({ format: FORMAT, kind: 'all', game: this.E.config.id ?? null, slots, memory: this.E.memory.all() });
  }

  /**
   * 讀進整包。check 是 true 時只看不寫。回傳 { slots: 會寫進哪幾格, taken: 其中哪幾格本來就有東西 }。
   * 這是別人可以改的檔案，所以每一格都標成 foreign，讀取時照樣清洗。
   */
  async importAll(text, { check = false } = {}) {
    const pack = parseSave(text, this.t);
    if (kind(pack) !== 'object' || pack.kind !== 'all' || pack.format !== FORMAT || kind(pack.slots) !== 'object') throw said(this.t('這不是這個引擎的存檔。'));
    if ((pack.game ?? null) !== (this.E.config.id ?? null)) throw said(this.t('這是另一款遊戲的存檔。'));
    const entries = Object.entries(pack.slots).filter(([slot]) => SLOT.test(slot) && Number(slot.slice(5)) <= (slot.startsWith('slot') ? this.slots : this.autos - 1));
    for (const [, save] of entries) this.#valid(save);
    if (!entries.length && !Object.keys(pack.memory ?? {}).length) throw said(this.t('檔案裡沒有可以匯入的存檔。'));
    const backend = await this.ready;
    const have = new Set(await backend.keys());
    const slots = entries.map(([slot]) => slot);
    const result = { slots, taken: slots.filter((slot) => have.has(slot)) };
    if (check) return result;
    for (const [slot, save] of entries) await backend.set(slot, { ...save, foreign: true });
    this.#autoIndex = null;
    // 記憶會直接印出來，看起來像劇本或 HTML 的一律不收
    if (kind(pack.memory) === 'object') for (const [name, value] of Object.entries(pack.memory)) if (this.E.suspect({ one: [name, value] }) === 'clean') this.E.memory.set(name, value);
    this.E.emit('saved', { slot: null });
    return result;
  }

  /** 目前進度變成一串可以貼在聊天室的字。 */
  async code() {
    this.#permit();
    const bytes = new TextEncoder().encode(JSON.stringify(this.pack()));
    if (typeof CompressionStream === 'undefined') return `M0:${toBase64(bytes)}`;
    return `M1:${toBase64(await pour(bytes, new CompressionStream('deflate-raw')))}`;
  }

  /** 讀一串存檔碼。跟匯入檔案一樣，當成別人給的。 */
  async readCode(text) {
    const match = /^\s*M([01]):([\w\s-]+)$/.exec(text);
    let json;
    try {
      const bytes = fromBase64(match[2].replace(/\s+/g, ''));
      json = new TextDecoder().decode(match[1] === '0' ? bytes : await pour(bytes, new DecompressionStream('deflate-raw')));
    } catch {
      throw said(this.t('存檔碼讀不出來，可能沒有複製完整。'));
    }
    this.import(json);
  }

  /** 匯入別人給的存檔。trusted 只給自己剛匯出的用，例如重新整理前先留著的那一份。 */
  import(text, { trusted = false } = {}) {
    this.apply(parseSave(text, this.t), { trusted });
  }
}

function parseSave(text, t) {
  try {
    // __proto__ 之類的鍵一律丟掉，避免存檔汙染物件原型。
    return JSON.parse(text, (key, value) => (key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value));
  } catch {
    throw said(t('檔案讀不出來，可能不是存檔或已經損壞。'));
  }
}

/** 是不是整包匯出的檔案。 */
export const isBundle = (text) => /^\s*\{\s*"format"\s*:\s*\d+\s*,\s*"kind"\s*:\s*"all"/.test(text);

/** 壓縮或解壓縮。太大就停下來。 */
async function pour(bytes, stream) {
  const writer = stream.writable.getWriter();
  const sent = writer.write(bytes).then(() => writer.close());
  sent.catch(() => {}); // 錯誤會從讀的那一邊丟出來
  const parts = [];
  let size = 0;
  for (const reader = stream.readable.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > CODE_LIMIT) {
      await reader.cancel();
      throw new Error('too big');
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

const toBase64 = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const fromBase64 = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
