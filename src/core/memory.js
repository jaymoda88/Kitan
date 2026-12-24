/**
 * 跨周目記憶：破過幾次關、看過哪個結局。跟著瀏覽器走，不跟著存檔：
 * 重新開始、讀舊檔、回上一步都不會動到它。
 */

import { toRaw } from './store.js';

const isBox = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export class Memory {
  #store;
  #seen = {}; // 給反應式系統認的物件，跟 settings.js 一樣
  #storage = null;
  #values = {};
  #pending = null; // 這一步裡改了什麼，整步成功才真的記下來

  constructor(store = null) {
    this.#store = store;
  }

  /** 接上瀏覽器的儲存空間。storage 要有 get() 和 set(文字)。 */
  attach(storage) {
    this.#storage = storage;
    this.#values = this.#read();
  }

  #read() {
    try {
      const saved = JSON.parse(this.#storage.get());
      if (isBox(saved)) return Object.fromEntries(Object.entries(saved).filter(([name]) => name !== '__proto__'));
    } catch {
      // 無痕模式、被停用、內容壞掉：當作什麼都不記得
    }
    return {};
  }

  /** 記得的東西；沒有記過就回傳 fallback。 */
  get(name, fallback) {
    this.#store?.track(this.#seen, name);
    const value = this.#pending && (this.#pending.clear || this.#pending.changes.has(name)) ? this.#pending.changes.get(name) : Object.hasOwn(this.#values, name) ? this.#values[name] : undefined;
    return value === undefined ? fallback : structuredClone(value);
  }

  set(name, value) {
    if (name === '__proto__') throw new Error('「__proto__」不能當名稱，換一個。');
    const text = JSON.stringify(toRaw(value) ?? null);
    if (text === undefined) throw new Error(`記憶「${name}」只能放純資料，不能放函式。`);
    this.#change((changes) => changes.set(name, JSON.parse(text)));
  }

  /** 這一步裡有沒有改到。 */
  get dirty() {
    return Boolean(this.#pending && (this.#pending.changes.size || this.#pending.clear));
  }

  /** 忘掉一項。 */
  delete(name) {
    this.#change((changes) => changes.set(name, undefined));
  }

  /** 全部忘掉。 */
  clear() {
    this.#change((changes, pending) => {
      changes.clear();
      pending.clear = true;
    });
  }

  /** 全部的內容，是一份複本。 */
  all() {
    const base = this.#pending?.clear ? {} : { ...this.#values };
    for (const [name, value] of this.#pending?.changes ?? []) {
      if (value === undefined) delete base[name];
      else base[name] = value;
    }
    return structuredClone(base);
  }

  /** 試跑：run 裡面記的、忘的，跑完全部不算。 */
  aside(run) {
    const [storage, values] = [this.#storage, this.#values];
    this.#storage = null;
    try {
      return run();
    } finally {
      this.#storage = storage;
      this.#values = values;
    }
  }

  /** 記了幾項。 */
  get size() {
    this.#store?.track(this.#seen, '*');
    return Object.keys(this.all()).length;
  }

  #change(run) {
    const alone = !this.#pending;
    if (alone) this.begin();
    run(this.#pending.changes, this.#pending);
    if (alone) this.commit();
  }

  begin() {
    this.#pending = { changes: new Map(), clear: false };
  }

  /** 這一步失敗了：剛剛記的都不算。 */
  abort() {
    this.#pending = null;
  }

  commit() {
    const pending = this.#pending;
    if (!pending || (!pending.changes.size && !pending.clear)) return this.abort();
    const names = new Set([...pending.changes.keys(), ...(pending.clear ? Object.keys(this.#values) : [])]);
    if (this.#storage) this.#values = this.#read(); // 別的分頁可能也記了東西
    this.#values = this.all();
    this.#pending = null;
    try {
      this.#storage?.set(JSON.stringify(this.#values));
    } catch {
      // 存不進去的話，這次開著還是記得
    }
    for (const name of [...names, '*']) this.#store?.trigger(this.#seen, name);
    return undefined;
  }
}
