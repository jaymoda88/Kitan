/**
 * 狀態庫：整個遊戲只有一棵純資料樹，所有讀寫都經過 Proxy。
 *
 * 做三件事：
 *  1. 反應式：effect 讀過哪個欄位，那個欄位一變就重跑，畫面不必手動刷新。
 *  2. 記帳：每次寫入都留下反向補丁，回上一步只還原「變過的」，不複製整棵樹。
 *  3. 把關：數值可以宣告上下限、整數、選項、衍生公式，不管從哪裡寫都會套用。
 */

const RAW = Symbol('kitan.raw');
const KEYS = Symbol('kitan.keys');
const STAT = Symbol('kitan.stat');

export class StateError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StateError';
  }
}

/** 標記一個欄位是「有規則的數值」。引擎的 stats 區塊會自動套用。 */
export function stat(def = {}) {
  return { ...def, [STAT]: true };
}
export const isStat = (node) => Boolean(node && node[STAT]);

export const toRaw = (value) =>
  value !== null && typeof value === 'object' && value[RAW] ? value[RAW] : value;

const isPlain = (value) => {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null || Array.isArray(value);
};

const isBox = (value) => value !== null && typeof value === 'object';

const forbid = (key) => {
  if (key === '__proto__') throw new StateError('「__proto__」不能當名稱，換一個。');
};

/**
 * 把要寫進狀態的值收成純資料。
 * 已經在狀態裡的東西（Proxy）直接沿用，搬動陣列元素才不必重抄；
 * 外面來的物件一律抄一份，之後改狀態才不會改到 game.js 裡的定義。
 */
function clean(value, where, host = null, above = []) {
  const type = typeof value;
  if (value === null || type === 'undefined' || type === 'string' || type === 'boolean') return value;
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new StateError(`「${where}」被寫入 ${value}，數值必須是有限數字。`);
    return value;
  }
  if (type !== 'object') {
    throw new StateError(`「${where}」不能放 ${type}。狀態只收純資料，函式請放進 helpers 或外掛。`);
  }
  const raw = toRaw(value);
  if (raw !== value) {
    if (host && contains(raw, host)) throw circular(where);
    return raw;
  }
  if (!isPlain(value)) {
    const name = value.constructor?.name ?? '物件';
    throw new StateError(`「${where}」不能放 ${name} 的實體。請改存純物件或陣列，存檔才讀得回來。`);
  }
  if (above.includes(value)) throw circular(where);
  above.push(value);
  const copy = Array.isArray(value) ? new Array(value.length) : {};
  for (const key of Object.keys(value)) {
    forbid(key);
    copy[key] = clean(value[key], `${where}.${key}`, host, above);
  }
  above.pop();
  return copy;
}

const circular = (where) => new StateError(`「${where}」繞一圈又放回自己裡面。狀態只收純資料，這樣存不了檔。`);

/** node 底下（含自己）有沒有 target。 */
function contains(node, target, seen = new Set()) {
  if (node === target) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return Object.values(node).some((value) => isBox(value) && contains(value, target, seen));
}

/** 找最像的名字，用在「你是不是要打……」。 */
export function nearest(word, candidates) {
  let best = null;
  let bestScore = Infinity;
  const han = (text) => /\p{Script=Han}/u.test(text);
  for (const candidate of candidates) {
    if (word.length === 1 && han(word) !== han(candidate)) continue; // 只有一個字的，至少要同是中文或同是英數才猜
    const score = distance(word, candidate);
    if (score < bestScore) [best, bestScore] = [candidate, score];
  }
  return bestScore <= Math.max(1, Math.floor(word.length / 2)) ? best : null;
}

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

const PASS_THROUGH = new Set(['toJSON', 'then', 'constructor', 'valueOf', 'toString', 'hasOwnProperty']);

export class Store {
  #root = {};
  #proxies = new WeakMap();
  #deps = new WeakMap();
  #queue = new Set();
  #flushing = false;
  #scheduled = false;
  #active = null;
  #frames = [];
  #evicted = null;
  #loose = []; // 一步都還沒走之前，計時改了什麼
  #ahead = []; // 退回來的步，還可以再往前走
  #aside = [];
  #base = null; // 最早能退到的那個狀態的註記
  #oldBase = null; // 擠掉一步之前的 #base，那一步放回來時要跟著還原
  #locks = 0;
  #quiet = false; // tail() 來回走一遍時不通知任何人
  #declared = new Set();

  /**
   * @param {object} options
   * @param {object} [options.schema] 形狀與資料樹相同，葉子是 stat()；'*' 代表任何鍵。
   * @param {boolean} [options.strict] 讀寫沒宣告過的頂層欄位時直接報錯。
   * @param {number} [options.depth] 最多能回幾步。
   */
  constructor({ schema = {}, strict = true, depth = 50 } = {}) {
    this.schema = schema;
    this.strict = strict;
    this.depth = depth;
    /** 每次寫入有規則的數值時呼叫 (id, 新值, 舊值, 規則)。 */
    this.onStat = null;
    this.state = this.#wrap(this.#root, schema);
  }

  // ---- 讀寫 -------------------------------------------------------------

  #wrap(target, schema) {
    const known = this.#proxies.get(target);
    if (known) return known;
    const isRoot = target === this.#root;

    const proxy = new Proxy(target, {
      get: (t, key, receiver) => {
        if (key === RAW) return t;
        if (typeof key === 'symbol') return Reflect.get(t, key, receiver);
        forbid(key);
        const rule = ruleFor(schema, key, t);
        if (isStat(rule) && rule.computed) return rule.computed(this.state, receiver);
        if (isRoot && this.strict && !this.#knows(t, key) && !PASS_THROUGH.has(key)) throw this.#unknown(key);
        this.#track(t, key);
        const value = t[key];
        return value !== null && typeof value === 'object' ? this.#wrap(value, isStat(rule) ? null : rule) : value;
      },

      set: (t, key, value) => {
        this.#assertWritable(key);
        forbid(key);
        const rule = ruleFor(schema, key, t);
        const name = rule?.id ?? String(key);
        if (isStat(rule) && rule.computed) throw computedError(name);
        if (isRoot && this.strict && !this.#knows(t, key)) throw this.#unknown(key);
        value = clean(value, name, t);
        if (isStat(rule)) value = this.#coerce(rule, name, value);
        else this.#fit(value, rule, name);
        this.#write(t, key, value, isStat(rule) ? rule : null);
        return true;
      },

      deleteProperty: (t, key) => {
        this.#assertWritable(key);
        if (!Object.hasOwn(t, key)) return true;
        // 記下後面有哪些鍵，還原時才能放回原來的順序。
        const keys = Array.isArray(t) ? [] : Object.keys(t);
        this.#record({ t, key, had: true, old: t[key], after: keys.slice(keys.indexOf(key) + 1) });
        delete t[key];
        this.#trigger(t, key);
        this.#trigger(t, KEYS);
        return true;
      },

      has: (t, key) => {
        if (key === RAW) return true;
        this.#track(t, key);
        return key in t;
      },

      ownKeys: (t) => {
        this.#track(t, KEYS);
        return Reflect.ownKeys(t);
      },

      preventExtensions: () => {
        throw new StateError('狀態不能凍結，凍結後就沒辦法還原了。');
      },
    });

    this.#proxies.set(target, proxy);
    return proxy;
  }

  #write(t, key, value, rule) {
    const had = Object.hasOwn(t, key);
    const old = t[key];
    if (had && Object.is(old, value)) return;

    if (Array.isArray(t)) {
      const length = t.length;
      if (key === 'length' && value < length) {
        // 截斷會丟掉尾巴的元素：先記長度、再記元素，還原時順序剛好相反。
        this.#record({ t, key, had: true, old: length });
        for (let i = value; i < length; i++) this.#record({ t, key: String(i), had: i in t, old: t[i] });
        t.length = value;
        for (let i = value; i < length; i++) this.#trigger(t, String(i));
        this.#trigger(t, 'length');
        this.#trigger(t, KEYS);
        return;
      }
      if (!had && /^\d+$/.test(key) && Number(key) >= length) {
        this.#record({ t, key: 'length', had: true, old: length });
      }
    }

    this.#record({ t, key, had, old });
    t[key] = value;
    this.#trigger(t, key);
    if (!had) {
      this.#trigger(t, KEYS);
      if (Array.isArray(t)) this.#trigger(t, 'length');
    }
    if (rule && this.onStat) this.onStat(rule.id ?? key, value, old, rule);
  }

  #coerce(rule, name, value) {
    if (rule.options) {
      if (!rule.options.includes(value)) {
        throw new StateError(`「${name}」只能是 ${rule.options.join('、')}，收到的是 ${JSON.stringify(value)}。`);
      }
      return value;
    }
    if (typeof value !== 'number') {
      throw new StateError(`「${name}」必須是數字，收到的是 ${JSON.stringify(value) ?? value}。`);
    }
    const limit = (bound) => (typeof bound === 'function' ? bound(this.state) : bound);
    const min = limit(rule.min);
    const max = limit(rule.max);
    if (rule.int) value = Math.round(value);
    if (max !== undefined && value > max) value = max;
    if (min !== undefined && value < min) value = min;
    return value;
  }

  /**
   * 一次寫入一整個物件時，裡面有規則的數值也要照規則走。
   * 讀檔時多給一份 defaults：舊存檔或別人改過的檔案可能有不合規則的值，那一格改用預設值。
   */
  #fit(value, schema, where, defaults = null) {
    if (!schema || !isBox(value)) return;
    for (const key of Object.keys(value)) {
      const rule = ruleFor(schema, key, value);
      if (!rule) continue;
      const name = isStat(rule) ? (rule.id ?? key) : where ? `${where}.${key}` : key;
      if (!isStat(rule)) {
        this.#fit(value[key], rule, name, defaults && (isBox(defaults[key]) ? defaults[key] : {}));
      } else if (rule.computed) {
        if (!defaults) throw computedError(name);
        delete value[key];
      } else {
        try {
          this.#write(value, key, this.#coerce(rule, name, value[key]), null);
        } catch (error) {
          if (!defaults || defaults[key] === undefined) throw error;
          value[key] = this.#coerce(rule, name, defaults[key]);
        }
      }
    }
  }

  /** 宣告過的欄位就算被刪掉，也還是認得。 */
  #knows(t, key) {
    return key in t || this.#declared.has(key);
  }

  #unknown(key) {
    const hint = nearest(String(key), new Set([...Object.keys(this.#root), ...this.#declared]));
    return new StateError(`沒有宣告過「${String(key)}」這個狀態。${hint ? `是不是要用「${hint}」？` : '請先寫進 state 或 stats。'}`);
  }

  #assertWritable(key) {
    if (this.#locks) throw new StateError(`這裡只能讀不能寫，卻有程式要改「${String(key)}」。選項的條件和文字不可以改狀態。`);
  }

  /** 執行期間禁止寫入。用來保證選單可以隨時重算而沒有副作用。 */
  readonly(fn) {
    this.#locks++;
    try {
      return fn();
    } finally {
      this.#locks--;
    }
  }

  /** 現在是不是只准讀。 */
  get locked() {
    return this.#locks > 0;
  }

  /** 宣告頂層欄位（已存在就不動）。 */
  declare(defaults) {
    for (const key of Object.keys(defaults)) this.#declared.add(key);
    fill(this.#root, clean(defaults, 'state'));
    this.#trigger(this.#root, KEYS);
  }

  has(key) {
    return this.#knows(this.#root, key) || isStat(this.schema[key]);
  }

  /** 用 'npc.yen.trust' 這種路徑讀寫。 */
  get(path) {
    return path.split('.').reduce((node, key) => node?.[key], this.state);
  }

  set(path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const parent = keys.length ? this.get(keys.join('.')) : this.state;
    if (parent === null || typeof parent !== 'object') throw new StateError(`找不到「${path}」的上層，無法寫入。`);
    parent[last] = value;
  }

  /** 找出某條路徑的數值規則，例如 'npc.yen.trust'。 */
  rule(path) {
    let node = this.schema;
    for (const key of path.split('.')) node = ruleFor(node, key);
    return isStat(node) ? node : null;
  }

  // ---- 反應式 -----------------------------------------------------------

  /** 讓狀態以外的東西（例如設定）也能被 effect 追蹤。target 是任何一個固定的物件。 */
  track(target, key) {
    this.#track(target, key);
  }

  trigger(target, key) {
    this.#trigger(target, key);
  }

  #track(target, key) {
    if (!this.#active) return;
    let keys = this.#deps.get(target);
    if (!keys) this.#deps.set(target, (keys = new Map()));
    let watchers = keys.get(key);
    if (!watchers) keys.set(key, (watchers = new Set()));
    watchers.add(this.#active);
    this.#active.sources.add(watchers);
  }

  #trigger(target, key) {
    if (this.#quiet) return;
    const watchers = this.#deps.get(target)?.get(key);
    if (!watchers) return;
    for (const watcher of watchers) this.#queue.add(watcher);
    if (this.#flushing || this.#scheduled || !this.#queue.size) return;
    this.#scheduled = true;
    queueMicrotask(() => this.flush());
  }

  /** 立刻跑一次 fn，之後它讀過的欄位一變就重跑。回傳停止函式。 */
  effect(fn) {
    const watcher = { sources: new Set(), dead: false, run: null };
    watcher.run = () => {
      if (watcher.dead) return;
      for (const source of watcher.sources) source.delete(watcher);
      watcher.sources.clear();
      const outer = this.#active;
      this.#active = watcher;
      try {
        fn();
      } finally {
        this.#active = outer;
      }
    };
    watcher.run();
    return () => {
      watcher.dead = true;
      for (const source of watcher.sources) source.delete(watcher);
      this.#queue.delete(watcher);
    };
  }

  /** 讀取但不建立依賴。 */
  untracked(fn) {
    const outer = this.#active;
    this.#active = null;
    try {
      return fn();
    } finally {
      this.#active = outer;
    }
  }

  /** 把排隊中的 effect 一次跑完。 */
  flush() {
    this.#scheduled = false;
    if (this.#flushing) return;
    this.#flushing = true;
    const failures = [];
    try {
      for (let round = 0; this.#queue.size; round++) {
        if (round > 100) {
          this.#queue.clear();
          throw new StateError('畫面更新互相觸發，停不下來。請檢查 effect 裡有沒有改到自己讀的狀態。');
        }
        const batch = [...this.#queue];
        this.#queue.clear();
        for (const watcher of batch) {
          try {
            watcher.run();
          } catch (error) {
            failures.push(error); // 一塊面板壞掉，不拖垮其他面板。
          }
        }
      }
    } finally {
      this.#flushing = false;
    }
    if (failures.length) throw failures[0];
  }

  // ---- 時間旅行 ---------------------------------------------------------

  #record(patch) {
    this.#future([]); // 退回去之後又改了東西，原本的未來就不算數了
    this.#frames.at(-1)?.push(patch);
  }

  #future(list) {
    if (!this.#ahead.length && !list.length) return;
    this.#ahead = list;
    this.#trigger(this, 'ahead');
  }

  /** 開始新的一步。之後的寫入都算在這一步。 */
  begin() {
    if (this.#frames.length >= Math.max(1, this.depth)) this.#loose = []; // 最早的那一步要丟了，起點就不是原來的起點
    this.#aside = [...this.#ahead]; // 要抄一份：還原時 undo() 會把壞掉的那一步放進 #ahead
    this.#future([]);
    this.#frames.push([]);
    // 至少留一步：就算關掉「回上一步」，出錯時還是要能整步還原。
    this.#evicted = this.#frames.length > Math.max(1, this.depth) ? this.#frames.shift() : null;
    this.#oldBase = this.#base;
    if (this.#evicted) this.#base = this.#evicted.note ?? null;
    this.#trigger(this, 'steps');
  }

  /** 這一步失敗了：整步還原，連開始時擠掉的那一步歷史也放回來。 */
  abort() {
    this.undo();
    this.#future(this.#aside);
    this.#restore();
  }

  /** 把開始這一步時擠掉的歷史放回來。 */
  #restore() {
    if (!this.#evicted) return;
    this.#frames.unshift(this.#evicted);
    this.#base = this.#oldBase;
    this.#evicted = null;
    this.#trigger(this, 'steps');
  }

  /**
   * 把最近一步併進前一步：按「回上一步」時一起退。計時器每秒動一次，才不會把玩家的步數擠掉。
   * how 是計時做的事：另外記著從哪裡開始是計時改的，見 absorb()。
   */
  merge(how = null) {
    const last = this.#frames.pop();
    if (!last) return;
    this.#restore();
    const step = this.#frames.at(-1) ?? this.#loose;
    if (how) {
      step.split ??= step.length;
      const ticks = (step.ticks ??= []);
      if (ticks.at(-1)?.[0] === how) ticks.at(-1)[1] += 1;
      else ticks.push([how, 1]);
    }
    step.push(...last);
    this.#trigger(this, 'steps');
  }

  /**
   * 計時換了段落，這一下自己算一步。之前在原段落一秒一秒改的，都搬進這一步：
   * 退一步就回到計時還沒開始走的樣子，不是「剩 0 秒」。回傳搬了哪些：[[計時的代號, 幾下], …]。
   */
  absorb() {
    const last = this.#frames.at(-1);
    const step = (this.#frames.length > 1 ? this.#frames.at(-2) : this.#evicted) ?? this.#loose;
    const { split, ticks = [] } = step;
    if (split === undefined) return [];
    last.unshift(...step.splice(split));
    delete step.split;
    delete step.ticks;
    return ticks;
  }

  /** 忘掉過去，把現在當成起點。 */
  forget() {
    this.#base = this.#frames.at(-1)?.note ?? null;
    this.#frames = [];
    this.#loose = [];
    this.#future([]);
    this.#evicted = null;
    this.#trigger(this, 'steps');
  }

  /** 替最近一步寫個註記，開發面板列出每一步時用。 */
  note(info) {
    const frame = this.#frames.at(-1);
    if (frame) frame.note ??= info;
    else this.#base = info;
  }

  /** 每一步的註記，照順序。base 是最早能退到的狀態，past 是可以退的，ahead 是退回來之後可以再往前的。 */
  get notes() {
    const first = this.#frames.length - this.steps;
    return { base: (first ? this.#frames[first - 1].note : this.#base) ?? {}, past: this.#frames.slice(first).map(({ note }) => note ?? {}), ahead: this.#ahead.map(({ note }) => note ?? {}).reverse() };
  }

  /** 還原最近一步，沒有可還原的就回傳 false。 */
  undo() {
    return this.#shift(this.#frames, this.#ahead);
  }

  /** 退回來之後再往前走一步。中間改過任何東西就不能走了。 */
  redo() {
    return this.#shift(this.#ahead, this.#frames);
  }

  #shift(from, to) {
    const frame = from.pop();
    if (!frame) return false;
    to.push(Object.assign(this.#apply(frame), { note: frame.note }));
    this.#trigger(this, 'ahead');
    this.#trigger(this, 'steps');
    return true;
  }

  /**
   * 照著補丁倒著還原，回傳「再還原回來」的補丁。
   * 回傳的每個欄位只有一筆，另外用 shape 記整個物件的鍵順序或陣列的長度，所以來回走幾次都不會變多。
   */
  #apply(frame) {
    const touched = new Map();
    for (const { t, key } of frame) {
      if (!touched.has(t)) touched.set(t, new Set());
      if (key !== undefined && !(Array.isArray(t) && key === 'length')) touched.get(t).add(key);
    }
    const inverse = [];
    for (const [t, keys] of touched) {
      inverse.push({ t, shape: Array.isArray(t) ? t.length : Object.keys(t) }); // 還原是倒著來的，所以形狀最後才套用
      for (const key of keys) inverse.push({ t, key, had: Object.hasOwn(t, key), old: t[key] });
    }
    const last = (t, keys) => {
      for (const key of keys) {
        const value = t[key];
        delete t[key];
        t[key] = value;
      }
    };
    for (let i = frame.length - 1; i >= 0; i--) {
      const { t, key, had, old, after = [], shape } = frame[i];
      if (shape === undefined) {
        if (had) t[key] = old;
        else delete t[key];
        last(t, after);
        this.#trigger(t, key);
      } else if (Array.isArray(t)) t.length = shape;
      else if (Object.keys(t).some((one, at) => one !== shape[at])) last(t, shape);
      this.#trigger(t, KEYS);
      if (Array.isArray(t)) this.#trigger(t, 'length');
    }
    return inverse;
  }

  /** 可以往前走幾步。 */
  get ahead() {
    this.#track(this, 'ahead');
    return this.#ahead.length;
  }

  /** 最近一步改了哪些欄位：[{ path, old, now }]。同一個欄位改好幾次只算一次。 */
  get changes() {
    const frame = this.#frames.at(-1) ?? [];
    const paths = new Map();
    const walk = (node, path) => {
      paths.set(node, path);
      for (const [key, value] of Object.entries(node)) if (isBox(value) && !paths.has(value)) walk(value, [...path, key]);
    };
    walk(this.#root, []);
    const found = new Map();
    for (const { t, key, had, old, shape } of frame) {
      const path = paths.get(t);
      if (!path || shape !== undefined || (Array.isArray(t) && key === 'length')) continue;
      const name = [...path, key].join('.');
      if (!found.has(name)) found.set(name, { path: name, old: had ? old : undefined, now: t[key] });
    }
    return [...found.values()].filter(({ old, now }) => !Object.is(old, now));
  }

  /** 可以退幾步。關掉「回上一步」時，留著備用的那一步不算。 */
  get steps() {
    this.#track(this, 'steps');
    return Math.min(this.#frames.length, this.depth);
  }

  /** 最近一步改了多少個欄位（除錯與測試用）。 */
  get lastStepSize() {
    return this.#frames.at(-1)?.length ?? 0;
  }

  /**
   * 最近幾步的精簡紀錄，從最新的排起：[{ note, put, gone }]，記的是「退一步之後，頂層哪些欄位是什麼」。
   * 存檔和重新整理網頁時留著用。做法是真的退回去看一遍，再走回來；走的時候不通知畫面。
   * limit 是大約幾個字：狀態很大時少留幾步，不要每存一次就卡一下。
   */
  tail(count, limit = Infinity) {
    const found = [];
    const frames = [...this.#frames];
    count = Math.min(count, this.steps);
    // 每個物件在哪些頂層欄位底下（搬過家的不只一個）。只看有動到的那幾欄，狀態再大也不用整份抄
    const owners = new Map();
    const claim = (node, top) => {
      if (!isBox(node) || owners.get(node)?.has(top)) return;
      if (!owners.has(node)) owners.set(node, new Set());
      owners.get(node).add(top);
      for (const value of Object.values(node)) claim(value, top);
    };
    for (const [key, value] of Object.entries(this.#root)) claim(value, key);
    let walked = 0;
    let size = 0;
    this.#quiet = true;
    try {
      for (let i = 0; i < count; i++) {
        const frame = this.#frames.at(-1);
        const { note = null } = frame;
        const touched = new Set();
        // 從最後改的看起：先看到它被拿掉，才知道拿掉之前改的是誰底下的東西
        for (const { t, key, old } of [...frame].reverse()) {
          for (const top of t === this.#root ? (key === undefined ? [] : [key]) : [...(owners.get(t) ?? [])]) {
            touched.add(top);
            claim(old, top);
          }
        }
        this.undo();
        walked += 1;
        const [put, gone] = [{}, []];
        for (const key of touched) {
          const text = Object.hasOwn(this.#root, key) ? JSON.stringify(this.#root[key]) : undefined;
          if (text === undefined) {
            gone.push(key);
            continue;
          }
          size += text.length;
          put[key] = JSON.parse(text);
        }
        if (size > limit) break;
        found.push({ note, put, gone });
      }
    } finally {
      for (let i = 0; i < walked; i++) this.redo();
      this.#frames = frames; // 內容一樣，但原本的還記得哪些是計時改的
      this.#quiet = false;
    }
    return { steps: found, base: frames[frames.length - found.length - 1]?.note ?? this.#base ?? {} };
  }

  /** 把 tail() 留下的步數接回來。現在的狀態不變，只是又可以往回退了。 */
  recover({ steps, base }) {
    this.#frames = [...steps].reverse().map(({ note, put, gone }) => {
      const patches = [...Object.entries(put).map(([key, old]) => ({ t: this.#root, key, had: true, old })), ...gone.map((key) => ({ t: this.#root, key, had: false, old: undefined }))];
      return Object.assign(patches, { note: note ?? undefined });
    });
    this.#base = base;
    this.#loose = [];
    this.#trigger(this, 'ahead');
    this.#trigger(this, 'steps');
  }

  // ---- 存讀 -------------------------------------------------------------

  /** 整棵樹的獨立副本。 */
  snapshot() {
    return structuredClone(this.#root);
  }

  /**
   * 換上另一份資料；裡面沒有的新欄位用 defaults 補齊，gone 列出的除外（那是玩家用掉的）。
   * 失敗就維持原樣；成功則回傳一個「反悔」函式，連回上一步的歷史一起換回來。
   */
  replace(data, defaults = {}, gone = []) {
    const next = clean(data, 'state');
    const extra = clean(defaults, 'state');
    const swap = (content, frames, ahead, base) => {
      const keys = new Set([...Object.keys(this.#root), ...Object.keys(content)]);
      for (const key of Object.keys(this.#root)) delete this.#root[key];
      Object.assign(this.#root, content);
      this.#frames = frames;
      this.#future(ahead);
      this.#base = base;
      this.#loose = [];
      this.#evicted = null;
      this.#trigger(this, 'steps');
      for (const key of keys) this.#trigger(this.#root, key);
      this.#trigger(this.#root, KEYS);
    };
    const before = { ...this.#root };
    const old = [this.#frames, this.#ahead, this.#base];
    for (const key of Object.keys(extra)) this.#declared.add(key);
    fill(next, extra, new Set(gone.map((path) => JSON.stringify(path))));
    swap(next, [], [], null);
    try {
      this.#fit(this.#root, this.schema, '', clean(defaults, 'state'));
    } catch (error) {
      swap(before, ...old);
      throw error;
    }
    return () => swap(before, ...old);
  }
}

const computedError = (name) => new StateError(`「${name}」是算出來的數值，不能直接寫入。`);

function ruleFor(schema, key, target) {
  if (!schema || isStat(schema) || typeof key === 'symbol') return null;
  if (key === 'length' && Array.isArray(target)) return null; // '*' 管的是元素，不是長度
  return (Object.hasOwn(schema, key) ? schema[key] : schema['*']) ?? null;
}

/** 只補缺的鍵，不覆蓋既有的值。陣列視為整體，不逐項補。 */
export function fill(target, defaults, gone = new Set(), path = []) {
  for (const key of Object.keys(defaults)) {
    const here = [...path, key];
    if (gone.size && gone.has(JSON.stringify(here))) continue;
    const have = target[key];
    const want = defaults[key];
    if (!Object.hasOwn(target, key)) target[key] = want;
    else if (isBox(have) && isBox(want) && !Array.isArray(have) && !Array.isArray(want)) fill(have, want, gone, here);
  }
  return target;
}

/** fill 會補回來、但其實是玩家用掉或清空的鍵。存檔時記下來，讀檔才不會復活。 */
export function missing(target, defaults, path = []) {
  const found = [];
  for (const key of Object.keys(defaults)) {
    const have = target[key];
    const want = defaults[key];
    if (!Object.hasOwn(target, key) || have === undefined) found.push([...path, key]);
    else if (isBox(have) && isBox(want) && !Array.isArray(have) && !Array.isArray(want)) found.push(...missing(have, want, [...path, key]));
  }
  return found;
}
