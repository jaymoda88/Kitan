import { Store, nearest, stat, isStat, toRaw } from './store.js';
import { Output, deeper, escapeHtml, openReveal, placeKey, visibleText } from './output.js';
import { dice, hash, step } from './random.js';
import { DAY, PHASES, duration, parseTime, readClock } from './clock.js';
import { startValues } from './expr.js';
import { compileNow } from './lang.js';
import { isOpening, isWidget } from './parse.js';
import { builtins } from './builtins.js';

/** 引擎自己用的狀態，一律以底線開頭，跟著存檔走。 */
const INTERNAL = {
  _passage: null, // 目前段落
  _visits: {}, // 段落 → 進入次數
  _seen: {}, // 段落 → 最近一次進去是第幾步
  _previous: null, // 上一個段落
  _return: null, // @return 要回到哪裡；標了 [選單] 的段落不算
  _once: {}, // 用掉的一次性選項
  _turn: 0,
  _time: 0,
  _rng: 0,
  _local: {}, // 劇本裡的 _變數，換段落就清空
  _log: [], // 文字區目前顯示的內容
  _timers: [], // 這一段還在跑的計時
  _scene: null,
  _cast: {}, // 劇本臨時指定的 NPC 位置與動作
  _actor: null, // 右側顯示哪一個角色
  _look: {}, // 立繪目前的差分
  _layout: null, // 用哪一個版面；null 是 default
  _theme: null, // 用哪一組顏色；null 是 game.js 的 theme
  _audio: {}, // 持續播放的聲音
  _rest: {}, // 整數數值隨時間變化時，還沒滿 1 的零頭
};

/** 不歸素材表管的網址：有協定的、/ 開頭的、# 開頭的。 */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i;
const LOG_LIMIT = 80;
const HOP_LIMIT = 40;
/** 這些事件發生時，這一步已經定案。監聽者出錯只回報，不能拖垮遊戲。 */
const SETTLED = new Set(['start', 'turn:done', 'back', 'saved', 'settings', 'warn', 'refresh', 'effect', 'emote', 'sfx', 'layout', 'render']);

/** 場景和立繪沒寫畫布大小時用的。 */
const CANVAS = { scenes: ['場景', [240, 144]], actors: ['立繪', [128, 200]] };

function sized(kind, id, def) {
  if (!CANVAS[kind] || def.mount) return def;
  const [name, fallback] = CANVAS[kind];
  const size = def.size ?? fallback;
  if (!Array.isArray(size) || size.length !== 2 || size.some((side) => !(Number.isFinite(side) && side > 0))) {
    throw new Error(`${name}「${id}」的 size 要寫成 [寬, 高]，例如 [${fallback.join(', ')}]。`);
  }
  return { ...def, size };
}

/** 遊戲定義、外掛、模組都是同一種形狀，差別只在誰先誰後；後面的蓋掉前面的。 */
export class Engine {
  constructor(definition, { plugins = [], mods = [], dev = false } = {}) {
    this.dev = dev;
    this.config = { flow: 'page', undo: 50, strict: false, autosave: 1, clock: null, strings: {} };
    this.passages = new Map();
    /** 標了 [元件] 的段落，劇本用 @名稱 放進來。 */
    this.widgets = new Map();
    /** 標了 [初始] 的段落，開場前先跑。 */
    this.openings = new Map();
    this.actions = new Map();
    this.npcs = new Map();
    this.scenes = new Map();
    this.actors = new Map();
    this.directives = new Map();
    /** 外掛的區塊：@名稱 … @/名稱。 */
    this.blocks = new Map();
    /** 外掛的句中標記：{#名稱 …}。 */
    this.tags = new Map();
    this.panels = new Map();
    this.mounts = new Map();
    this.sceneFx = new Map();
    this.textFx = new Map();
    this.assets = new Map();
    /** 版面名稱 → HTML，來自 layouts/ 或定義裡的 layouts。 */
    this.layouts = new Map();
    /** 選單以外的操作（例如面板按鈕），給 mise check 的亂走測試用。 */
    this.probes = new Map();
    this.migrations = new Map();
    this.schema = {};
    this.defaults = structuredClone(INTERNAL);
    this.fn = {};
    this.warnings = [];
    /** 這一步裡有規則的數值變了多少，給畫面做浮動提示。 */
    this.deltas = new Map();
    this.busy = false;
    /** @restart 設的旗標：這一步結束後重新開始。 */
    this.again = false;

    this.#hooks = new Map();
    const setups = [];
    for (const part of [builtins, ...plugins, definition, ...mods]) this.#install(part, setups);
    this.#undeclared();

    this.store = new Store({ schema: this.schema, strict: this.config.strict, depth: this.config.undo });
    this.store.onStat = (id, value, old, rule) => {
      if (typeof value === 'number') this.deltas.set(id, { rule, change: (this.deltas.get(id)?.change ?? 0) + value - (old ?? 0) });
    };
    this.S = this.store.state;
    this.H = this.#helpers(() => this.roll());
    this.store.declare(this.initialState());
    for (const setup of setups) setup(this);
  }

  #hooks;

  // ---- 註冊 -------------------------------------------------------------

  #install(part, setups) {
    if (typeof part === 'function') part = part(this);
    if (!part) return;
    for (const plugin of part.plugins ?? []) this.#install(plugin, setups);
    for (const key of ['id', 'title', 'version', 'start', 'flow', 'undo', 'strict', 'autosave', 'clock', 'layout', 'groups', 'theme']) {
      if (part[key] !== undefined) this.config[key] = part[key];
    }
    Object.assign(this.config.strings, part.strings);

    for (const [id, def] of Object.entries(part.stats ?? {})) {
      const rule = stat({ ...this.schema[id], ...def, id, label: def.label ?? this.schema[id]?.label ?? id });
      this.schema[id] = rule;
      // 模組可能只改其中一項（例如上限），起始值要看合併後的規則。
      if (rule.computed) delete this.defaults[id];
      else this.defaults[id] = rule.start ?? rule.options?.[0] ?? (typeof rule.min === 'number' ? rule.min : 0);
    }
    if (part.shape) mergeShape(this.schema, part.shape, []);
    const state = typeof part.state === 'function' ? part.state() : part.state;
    for (const [key, value] of Object.entries(state ?? {})) {
      if (key.startsWith('_')) throw new Error(`狀態「${key}」不能用底線開頭，那是引擎保留的。`);
      const have = this.defaults[key];
      const mergeable = have && value && typeof have === 'object' && !Array.isArray(have) && !Array.isArray(value);
      this.defaults[key] = mergeable ? { ...have, ...value } : value;
    }

    const maps = {
      npcs: this.npcs, scenes: this.scenes, actors: this.actors, directives: this.directives, blocks: this.blocks, tags: this.tags, panels: this.panels,
      mounts: this.mounts, sceneFx: this.sceneFx, textFx: this.textFx, assets: this.assets, layouts: this.layouts, actions: this.actions, probes: this.probes,
    };
    for (const [key, map] of Object.entries(maps)) {
      for (const [id, value] of Object.entries(part[key] ?? {})) {
        // 內建面板由畫面層提供，這裡沒有東西可刪，要留下「不要這塊」的記號。
        if (value === false && key === 'panels') map.set(id, false);
        else if (value === false) map.delete(id);
        else map.set(id, typeof value === 'object' ? sized(key, id, { id, ...value }) : value);
      }
    }
    if (part.actor) this.actors.set('hero', sized('actors', 'hero', { id: 'hero', ...part.actor }));
    Object.assign(this.fn, part.helpers);
    for (const [version, migrate] of Object.entries(part.migrations ?? {})) this.migrations.set(Number(version), migrate);
    for (const [name, listener] of Object.entries(part.on ?? {})) this.on(name, listener);
    for (const passage of storyOf(part.story)) {
      const kinds = [this.passages, this.widgets, this.openings];
      for (const map of kinds) map.delete(passage.name);
      kinds[isWidget(passage.tags) ? 1 : isOpening(passage.tags) ? 2 : 0].set(passage.name, passage);
    }
    if (part.setup) setups.push(part.setup);
  }

  /** 沒有宣告、但劇本裡寫過的變數：看得出型別的就給起始值。strict 時不做，照樣報錯。 */
  #undeclared() {
    this.guessed = [];
    if (this.config.strict) return;
    const writes = [this.passages, this.widgets, this.openings].flatMap((map) => [...map.values()]).flatMap((passage) => passage.writes ?? []);
    const known = { ...this.defaults };
    for (const [id, rule] of Object.entries(this.schema)) if (isStat(rule)) known[id] ??= 0;
    const { values } = startValues(writes.map(([name, kind]) => ({ name, kind })), known);
    Object.assign(this.defaults, values);
    this.guessed = Object.keys(values);
  }

  on(name, listener) {
    const list = this.#hooks.get(name) ?? [];
    this.#hooks.set(name, [...list, listener]);
    return () => this.#hooks.set(name, this.#hooks.get(name).filter((item) => item !== listener));
  }

  emit(name, payload = {}) {
    for (const listener of this.#hooks.get(name) ?? []) {
      if (!SETTLED.has(name)) {
        listener(payload, this);
        continue;
      }
      try {
        listener(payload, this);
      } catch (error) {
        this.fault(error, `「${name}」的監聽程式`);
      }
    }
  }

  /** 回報一個不影響進度的錯誤。沒有人接就印在主控台。 */
  fault(error, where) {
    if (this.#hooks.get('error')?.length) this.emit('error', { error, where, soft: true });
    else console.error(`[Mise] ${where}`, error);
  }

  // ---- 開局 -------------------------------------------------------------

  initialState() {
    const state = structuredClone(this.defaults);
    if (this.config.clock) state._time = ((this.config.clock.day ?? 1) - 1) * DAY + parseTime(this.config.clock.start ?? '08:00');
    state._actor = this.actors.keys().next().value ?? null;
    return state;
  }

  start(seed = Math.floor(Math.random() * 2 ** 31)) {
    if (this.busy) throw new Error('這一步還沒結束，不能直接重新開始。劇本裡請用 @restart。');
    this.store.replace(this.initialState());
    this.S._rng = seed;
    this.deltas.clear();
    this.emit('start');
    const ok = this.turn({ type: 'start' }, (o) => {
      for (const passage of this.openings.values()) {
        o.passage = passage;
        passage.body(this, this.S, this.S._local, this.H, o);
        o.html = ''; // 只拿來設變數，印出來的字不算
        this.S._local = {};
      }
      o.goto(this.config.start ?? this.passages.keys().next().value);
    });
    this.store.forget(); // 開場就是起點，不能再往前退。
    return ok;
  }

  // ---- 回合 -------------------------------------------------------------

  /**
   * 遊戲裡每一次推進都走這裡。整步要嘛全部成功，要嘛完全沒發生：
   * 中途出錯會還原狀態，不會留下改到一半的存檔。
   */
  turn(input, run) {
    if (this.busy) throw new Error('上一步還沒結束，不能在回合裡再開一個回合。請改用 o.goto()。');
    this.busy = true;
    this.deltas.clear();
    this.posed = false;
    this.again = false;
    this.store.begin();
    const o = new Output(this);
    const S = this.S;
    try {
      S._turn += 1;
      o.passage = S._passage ? this.passages.get(S._passage) : null;
      this.emit('turn:before', { input, o });
      run(o);
      this.#write(o, input.label);
      let first = true;
      for (let hops = 0; ; hops++) {
        if (hops > HOP_LIMIT) throw new Error(`連續跳轉超過 ${HOP_LIMIT} 次，段落之間可能互相跳來跳去。`);
        if (o.dest === null) {
          // 規則檢查的時機：時間到了、體力歸零之類的，可以在這裡 o.goto() 改道。
          // 改道之後會再檢查一次；first 只有第一次是 true，每步只該算一次的事要看它。
          this.emit('turn:after', { input, o, first });
          first = false;
          this.#write(o);
          if (o.dest === null) break;
        }
        this.#enter(o);
      }
      if (this.again && input.type === 'start') throw new Error('開場段落一進來就 @restart，會永遠重來。');
    } catch (error) {
      this.store.abort();
      this.deltas.clear();
      const report = { error, where: o.where(), input };
      this.emit('error', report);
      if (!this.#hooks.get('error')?.length) throw Object.assign(error, { where: report.where });
      return false;
    } finally {
      this.busy = false;
    }
    if (input.type === 'timer' && S._passage === input.from) this.store.merge();
    this.emit('turn:done', { input });
    if (this.again) {
      this.again = false;
      return this.start();
    }
    return true;
  }

  #enter(o) {
    const S = this.S;
    const passage = this.passage(o.dest);
    const from = S._passage;
    const before = { passage: o.passage, visits: S._visits[passage.name], local: S._local, log: S._log, look: S._look, seen: S._seen[passage.name], previous: S._previous, back: S._return, timers: S._timers };
    o.dest = null;
    o.passage = passage;
    o.path = [];
    S._local = {};
    S._passage = passage.name;
    S._visits[passage.name] = (before.visits ?? 0) + 1;
    S._seen[passage.name] = S._turn;
    S._timers = [];
    if (from !== null && from !== passage.name) {
      S._previous = from;
      if (!this.passages.get(from)?.tags.includes('選單')) S._return = from;
    }
    // page 模式翻頁時只留這一步的文字，所以選項的結果會接在新段落前面，不會消失。
    if (this.config.flow === 'page' && !passage.tags.includes('接續')) S._log = S._log.filter((entry) => entry.turn === S._turn);
    // 表情只撐到離開這一段；這一步剛設的要留著。
    if (!this.posed && passage.name !== from && !passage.tags.includes('接續') && Object.keys(S._look).length) S._look = {};
    this.emit('enter', { passage, from, o });
    if (o.dest === null) passage.body(this, S, S._local, this.H, o);
    else {
      // 監聽的人改道了：原本要去的段落一個字都不跑，也不算來過。
      if (before.visits === undefined) delete S._visits[passage.name];
      else S._visits[passage.name] = before.visits;
      if (before.seen === undefined) delete S._seen[passage.name];
      else S._seen[passage.name] = before.seen;
      S._previous = before.previous;
      S._return = before.back;
      S._timers = before.timers;
      S._passage = from;
      S._local = before.local;
      S._log = before.log;
      if (!Object.keys(S._look).length) S._look = before.look;
      o.passage = before.passage;
    }
    this.#write(o);
  }

  /**
   * 目前段落的 _變數。path 是一路 @include 進來的記號：每次引入各有一份，
   * 同一段引入兩次，選項才會記得各自的值。找不到那一份（例如舊存檔）就用外面的。
   */
  local(path = []) {
    return path.reduce((scope, key) => scope[key] ?? scope, this.S._local);
  }

  #write(o, label) {
    const html = o.finish();
    o.html = '';
    if (!html && !label) return;
    const S = this.S;
    const entry = { id: (S._log.at(-1)?.id ?? 0) + 1, turn: S._turn, passage: o.passage?.name ?? null, html };
    if (label) entry.label = label;
    S._log.push(entry);
    if (S._log.length > LOG_LIMIT) S._log.splice(0, S._log.length - LOG_LIMIT);
  }

  /** 直接前往某個段落（給面板、外掛用；劇本裡用 ->）。'@return' 是回到上一個段落。 */
  go(name) {
    const target = name === '@return' ? this.returning() : name;
    this.passage(target);
    return this.turn({ type: 'go', name: target }, (o) => o.goto(target));
  }

  /** @return 要去哪裡。 */
  returning() {
    const { _return: name } = this.S;
    if (name === null || !this.passages.has(name)) throw new Error('@return：前面沒有段落可以回去。');
    return name;
  }

  /** 讓面板用程式做一件「算一步」的事，例如換衣服。 */
  act(run, label) {
    return this.turn({ type: 'act', label }, run);
  }

  // ---- 不算一步的改動 ---------------------------------------------------

  /** 輸入框的位置讀寫。to 是 ["S","人物","名字"]；"T" 開頭的是 _變數。 */
  read([root, ...keys]) {
    if (keys.some(unsafe)) return undefined;
    return keys.reduce((node, key) => node?.[key], root === 'T' ? this.S._local : this.S);
  }

  write([root, ...keys], value) {
    if (!keys.length || keys.some(unsafe)) throw new Error(`輸入框不能綁「${keys.join('.')}」。`);
    const last = keys.pop();
    let node = root === 'T' ? this.S._local : this.S;
    for (const key of keys) node = node[key] ??= {};
    node[last] = value;
  }

  /** 把輸入的值收進規則裡：min、max、step、選項，加上這個數值自己的規則。不能用就回傳 undefined。 */
  fit({ to, kind, min, max, step: by, list }, value) {
    const rule = to[0] === 'S' ? this.store.rule(to.slice(1).join('.')) : null;
    if (list && !list.some(([, one]) => Object.is(one, value))) return undefined;
    if (rule?.options && !rule.options.includes(value)) return undefined;
    if (kind !== 'number' && kind !== 'range' && !(rule && !rule.options)) return value;
    value = Number(value);
    if (!Number.isFinite(value)) return undefined;
    const limit = (bound) => (typeof bound === 'function' ? bound(this.S) : bound);
    const low = Math.max(min ?? -Infinity, limit(rule?.min) ?? -Infinity);
    const high = Math.min(max ?? Infinity, limit(rule?.max) ?? Infinity);
    if (by > 0) value = Number(((min ?? 0) + Math.round((value - (min ?? 0)) / by) * by).toFixed(10));
    else if (rule?.int) value = Math.round(value);
    if (by > 0 && value > high) value = Number((value - by).toFixed(10));
    return Math.max(low, Math.min(high, value));
  }

  /** 玩家改了輸入框。不算一步，時間不動；回上一步時跟著上一步一起退。 */
  put(spec, value) {
    if (this.busy) throw new Error('這一步還沒結束，不能在裡面改輸入框。');
    const fit = this.fit(spec, value);
    if (fit === undefined) return false;
    this.write(spec.to, fit);
    this.deltas.clear();
    return true;
  }

  /** 玩家點開 {reveal}。不算一步；改的是文字紀錄，重新整理後還是開著的。 */
  reveal(id) {
    if (this.busy) return false;
    return this.retouch((html) => openReveal(html, id));
  }

  /** 從最新的文字往回找，改第一段改得動的。change 回傳 null 表示這一段沒有要改的東西。 */
  retouch(change) {
    const { _log: log } = this.S;
    for (let i = log.length - 1; i >= 0; i--) {
      const html = change(log[i].html);
      if (html === null) continue;
      log[i].html = html;
      return true;
    }
    return false;
  }

  /** 計時到了。畫面層呼叫；算一步，但「回上一步」時跟玩家的上一步一起退，除非它換了段落。 */
  tick(id) {
    const timer = this.S._timers.find((one) => one.id === id);
    if (!timer || this.busy) return false;
    const { at, index, path, every, label } = structuredClone(toRaw(timer));
    return this.turn({ type: 'timer', name: label, from: this.S._passage }, (o) => {
      if (!every) this.S._timers = this.S._timers.filter((one) => one.id !== id);
      const here = o.passage;
      o.passage = this.piece(at);
      o.path = path;
      o.passage?.timers?.[index]?.(this, this.S, this.local(path), this.H, o);
      o.passage = here;
      o.path = [];
    });
  }

  back() {
    if (this.busy) throw new Error('這一步還沒結束，不能在裡面回上一步。');
    if (!this.canBack) return false;
    this.store.undo();
    this.deltas.clear();
    this.emit('back');
    return true;
  }

  get canBack() {
    return this.config.undo > 0 && this.store.steps > 0;
  }

  // ---- 選項 -------------------------------------------------------------

  /**
   * 現在可以做的事。純函式：不改狀態、亂數也固定，所以畫面可以隨時重算。
   * placed 表示它的按鈕放在文字裡的 {+ …}，選項區不用再列一次。
   */
  menu() {
    const items = this.#items().filter((item) => !item.link);
    if (items.some((item) => item.place)) {
      const { html } = visibleText(this);
      for (const item of items) if (item.place) item.placed = html.includes(`data-hole="${escapeHtml(item.place)}"`);
    }
    return items;
  }

  /** 選項，加上內文裡 [[文字->段落][程式]] 的連結。 */
  #items() {
    const S = this.S;
    if (!S._passage) return [];
    let seed = hash(`${S._turn}|${S._passage}|${S._rng}`);
    const H = this.#helpers(() => {
      const [next, value] = step(seed);
      seed = next;
      return value;
    });
    const m = new Menu(this, H);
    return this.store.readonly(() => {
      try {
        m.include(S._passage);
        for (const action of this.actions.values()) m.action(action);
      } catch (error) {
        error.where ??= `${m.passage?.file}:${m.line}（${m.passage?.name}）`;
        throw error;
      }
      return m.items;
    });
  }

  choose(id) {
    const choice = this.#items().find((item) => item.id === id || item.place === id);
    if (!choice && id.startsWith('[')) this.warn('這個連結點了沒有反應：它的程式現在算不出來，多半是用到的 _變數 已經不在了。');
    if (!choice || choice.locked) return false;
    const input = choice.link ? { type: 'go', name: choice.to } : { type: 'choice', id: choice.id, label: choice.label };
    return this.turn(input, (o) => {
      o.line = choice.line ?? 0;
      if (choice.once) this.S._once[choice.id] = this.S._turn;
      this.pay(choice.cost);
      // 選項可能是 @include 或 actions 帶進來的，出錯時要指到它自己的位置。
      const here = o.passage;
      o.passage = choice.from ?? here;
      o.path = choice.scope ?? [];
      choice.run?.(this, this.S, this.local(o.path), this.H, o);
      o.passage = here;
      o.path = [];
    });
  }

  pay(cost) {
    for (const [key, amount] of Object.entries(cost ?? {})) {
      if (key === 'time') this.advance(amount);
      else this.store.set(key, this.store.get(key) + amount);
    }
  }

  /** 付不起的原因；付得起回傳空陣列。 */
  shortfalls(cost) {
    const reasons = [];
    for (const [key, amount] of Object.entries(cost ?? {})) {
      const rule = key === 'time' ? null : this.store.rule(key);
      if (!rule || amount >= 0) continue;
      const min = typeof rule.min === 'function' ? rule.min(this.S) : rule.min;
      const have = this.store.get(key);
      if (min !== undefined && have + amount < min) reasons.push(`${rule.label}不夠，需要 ${this.format(rule, min - amount)}，現在 ${this.format(rule, have)}`);
    }
    return reasons;
  }

  describeCost(cost) {
    return Object.entries(cost ?? {}).filter(([, amount]) => amount).map(([key, amount]) => {
      if (key === 'time') return duration(amount);
      const rule = this.store.rule(key);
      return `${rule?.label ?? key} ${amount < 0 ? '−' : '+'}${this.format(rule, Math.abs(amount))}`;
    });
  }

  // ---- 時間 -------------------------------------------------------------

  get clock() {
    return readClock(this.S._time, this.config.clock?.phases ?? PHASES);
  }

  /** 時間前進。宣告了 perHour 的數值會跟著變。 */
  advance(minutes) {
    if (!(minutes >= 0)) throw new Error(`時間不能前進 ${minutes} 分鐘。`);
    const from = this.S._time;
    this.S._time += minutes;
    for (const [id, rule] of Object.entries(this.schema)) {
      if (!isStat(rule) || !rule.perHour) continue;
      const rate = typeof rule.perHour === 'function' ? rule.perHour(this.S, this) : rule.perHour;
      if (!rate) continue;
      let change = (rate * minutes) / 60;
      if (rule.int) {
        // 整數數值先把零頭存著，滿 1 才動；否則五分鐘一步時永遠不會變。
        const total = change + (this.S._rest[id] ?? 0);
        change = Math.trunc(total + Math.sign(total) * 1e-6);
        this.S._rest[id] = total - change;
      }
      if (change) this.S[id] += change;
    }
    this.emit('time', { from, to: this.S._time, minutes });
  }

  // ---- NPC --------------------------------------------------------------

  /** 某個 NPC 現在在哪、在做什麼。劇本的 @cast 優先，其次才是作息表。 */
  whereabouts(id) {
    const def = this.npcs.get(id);
    if (!def) throw new Error(this.unknown('NPC', id, this.npcs.keys()));
    const cast = this.S._cast[id];
    if (cast?.out) return null;
    const planned = def.schedule?.(this.S, this.clock, this) ?? null;
    const now = cast ? { at: this.S._scene, ...cast } : planned;
    if (!now) return null;
    const act = def.acts?.[now.act] ?? {};
    return { id, name: def.name ?? id, def, at: now.at, spot: now.spot, act: now.act ?? 'idle', mark: now.mark ?? act.mark ?? null, label: now.label ?? act.label ?? null };
  }

  /** 目前場景裡看得到的 NPC。 */
  present() {
    const found = [];
    for (const id of this.npcs.keys()) {
      const who = this.whereabouts(id);
      if (who && who.at === this.S._scene) found.push(who);
    }
    return found;
  }

  // ---- 工具 -------------------------------------------------------------

  /**
   * 素材的網址。path 照 assets/ 底下的寫法，前面多寫 assets/ 也認得。
   * 外部網址或找不到就回傳 null。
   */
  asset(path) {
    const [, name, tail] = /^\s*(.*?)([?#].*)?$/s.exec(String(path));
    if (!name || EXTERNAL.test(name)) return null;
    const plain = name.normalize('NFC').replace(/^(?:\.\/)+/, '');
    const tries = [plain, plain.replace(/^assets\//, '')];
    if (plain.includes('%')) tries.push(...tries.map(decode));
    const found = tries.find((key) => this.assets.has(key));
    if (found === undefined) return null;
    const url = this.assets.get(found);
    return tail && !(url.startsWith('data:') && tail.startsWith('?')) ? url + tail : url;
  }

  /** 內文裡的路徑看起來是素材，卻找不到：回傳說明；沒問題回傳 null。 */
  lost(path) {
    if (!path.trim() || EXTERNAL.test(path.trim()) || this.asset(path) !== null) return null;
    return this.unknown('素材', path.trim(), this.assets.keys());
  }

  roll() {
    const [seed, value] = step(this.S._rng);
    this.S._rng = seed;
    return value;
  }

  #helpers(next) {
    const engine = this;
    // 段落執行到一半時間可能會前進，所以 clock 每次都現讀。
    const clock = new Proxy({}, { get: (_, key) => engine.clock[key] });
    return {
      ...dice(next),
      clock,
      visited: (...names) => Math.min(...(names.length ? names : [engine.S._passage]).map((name) => engine.S._visits[name] ?? 0)),
      previous: () => engine.S._previous ?? '',
      lastVisited: (...names) =>
        Math.min(...(names.length ? names : [engine.S._passage]).map((name) => (name === engine.S._passage ? 0 : name in engine.S._seen ? engine.S._turn - engine.S._seen[name] : -1))),
      visitedTags: (...tags) =>
        Object.entries(engine.S._visits).reduce((sum, [name, times]) => sum + (tags.every((tag) => engine.passages.get(name)?.tags.includes(tag)) ? times : 0), 0),
      npc: (id) => engine.whereabouts(id),
      present: (id) => (id === undefined ? engine.present() : engine.present().some((who) => who.id === id)),
      has: (list, item) => (Array.isArray(list) ? list.includes(item) : Boolean(list?.[item])),
      count: (list, item) => [...(list ?? [])].filter((one) => (typeof item === 'function' ? item(one) : Object.is(one, item))).length,
      removeOne: (list, item) => {
        const at = list.findIndex((one) => (typeof item === 'function' ? item(one) : Object.is(one, item)));
        if (at >= 0) list.splice(at, 1);
        return at >= 0;
      },
      clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
      copy: (value) => structuredClone(toRaw(value)),
      num: (value, digits = 0) => Number(value).toFixed(digits),
      fn: engine.fn,
    };
  }

  iterate(list) {
    if (list && typeof list === 'object' && !Array.isArray(list) && typeof list[Symbol.iterator] !== 'function') return Object.keys(list);
    return typeof list === 'number' ? Array.from({ length: list }, (_, i) => i) : (list ?? []);
  }

  format(rule, value) {
    if (value === undefined) return '';
    if (rule?.format) return rule.format(value, this.S);
    return typeof value === 'number' ? String(Math.round(value * 10) / 10) : String(value);
  }

  /** 數值落在哪一級，例如 [[0,'力竭'],[30,'疲倦'],[70,'有精神']]。 */
  tier(id) {
    const rule = this.store.rule(id);
    const value = this.store.get(id);
    let label = null;
    for (const [from, name] of rule?.tiers ?? []) if (value >= from) label = name;
    return label;
  }

  passage(name) {
    const passage = this.passages.get(name);
    if (passage) return passage;
    if (this.widgets.has(name)) throw new Error(`「${name}」是元件，不能跳過去。要用 @${name} 放進段落裡。`);
    if (this.openings.has(name)) throw new Error(`「${name}」標了 [初始]，只在開場前跑一次，不能跳過去。`);
    throw new Error(this.unknown('段落', name, this.passages.keys()));
  }

  /** 段落、元件都算，找不到回傳 undefined。 */
  piece(name) {
    return this.passages.get(name) ?? this.widgets.get(name) ?? this.openings.get(name);
  }

  unknown(kind, name, candidates) {
    const hint = nearest(String(name), candidates);
    return `找不到${kind}「${name}」。${hint ? `是不是要用「${hint}」？` : ''}`;
  }

  unknownTag(name) {
    const known = [...this.tags.keys(), ...this.widgets.keys()].map((id) => `{#${id}}`);
    return `${this.unknown('標記', `{#${name}}`, known)}${known.length ? '' : '可能是少裝了外掛，或是還沒寫這個 [元件] 段落。'}`;
  }

  warn(message) {
    if (this.warnings.includes(message)) return;
    this.warnings.push(message);
    this.emit('warn', { message });
    if (this.dev) console.warn(`[Mise] ${message}`);
  }
}

/** 收集選項；每個選項的條件不成立時，保留原因給玩家看。 */
class Menu {
  constructor(engine, helpers) {
    this.E = engine;
    this.H = helpers;
    this.items = [];
    this.line = 0;
    this.groupName = null;
    this.passage = null;
    this.path = [];
    this.depth = 0;
    this.frames = [];
    this.mark = ''; // 在元件裡時，是「給了哪些參數」
    this.ids = new Map();
  }

  group(name) {
    this.groupName = name || null;
  }

  html(write) {
    const o = new Output(this.E);
    o.passage = this.passage;
    write(o);
    return o.html;
  }

  include(name, key) {
    const { passage, path } = this;
    this.passage = this.E.passage(name);
    if (key) this.path = [...path, key];
    deeper(this, name);
    this.passage.menu(this.E, this.E.S, this.E.local(this.path), this.H, this);
    this.depth--;
    this.path = path;
    this.passage = passage ?? this.passage;
  }

  /** 選項結果、計時、@while 裡的元件和 @include：真的印出來過的才列。 */
  printed(...keys) {
    const scope = this.E.local(this.path);
    for (const [id, own] of Object.entries(scope)) {
      if (!keys.some((key) => id === key || id.startsWith(`${key}:`))) continue;
      if (this.E.widgets.has(own['?of'])) this.call(own['?of'], id);
      else this.include(own['?of'], id);
    }
  }

  /** 這幾個 @名稱 裡，有沒有哪一個真的用到了元件。 */
  ran(...keys) {
    const scope = this.E.local(this.path);
    return Object.keys(scope).some((id) => keys.some((key) => id === key || id === `?${key}` || id.startsWith(`${key}:`) || id.startsWith(`?${key}:`)));
  }

  /** 元件：列出它裡面的選項。外掛的區塊：內容印出來過，裡面的選項就算數。 */
  call(name, key, content, live = false) {
    const { E, passage, path, mark } = this;
    const scope = E.local(path);
    const widget = E.widgets.get(name);
    if (!widget || E.blocks.has(name) || (E.directives.has(name) && !content)) {
      if (content && (live || scope[`?${key}`])) content();
      return;
    }
    if (!(key in scope)) return;
    this.frames.push({ content, passage, path, mark });
    this.path = [...path, key];
    this.passage = widget;
    this.mark = mark + scope[key]['?id'];
    deeper(this, name);
    widget.menu(E, E.S, scope[key], this.H, this);
    this.depth--;
    this.frames.pop();
    Object.assign(this, { passage, path, mark });
  }

  content() {
    const frame = this.frames.pop();
    if (frame?.content) {
      const { passage, path, mark } = this;
      Object.assign(this, { passage: frame.passage, path: frame.path, mark: frame.mark });
      frame.content();
      Object.assign(this, { passage, path, mark });
    }
    if (frame) this.frames.push(frame);
  }

  /** 裡面的連結可能用到還沒設的變數，算不出來就當作沒有。 */
  quietly(run) {
    const { passage, path, mark, depth, frames } = this;
    try {
      run();
    } catch {
      Object.assign(this, { passage, path, mark, depth, frames });
    }
  }

  /** [[文字->段落][程式]]：不會列在選項區，畫面上的連結靠 place 找到它。 */
  act(id, to, run) {
    this.items.push({ link: true, place: placeKey(this.path, id), to, line: this.line, from: this.passage, scope: this.path, locked: null, run });
  }

  /** 同一個元件或 @include 用了兩次，代號才不會一樣。 */
  #unique(id) {
    const nth = (this.ids.get(id) ?? 0) + 1;
    this.ids.set(id, nth);
    return nth > 1 ? `${id}~~${nth}` : id;
  }

  add({ needs = [], hole = false, ...choice }) {
    if (hole) choice.place = placeKey(this.path, choice.id);
    choice.id = this.#unique(choice.id + this.mark);
    if (choice.once && this.E.S._once[choice.id]) return;
    const reasons = needs.filter((need) => !need.ok).map((need) => need.reason);
    if (!reasons.length) reasons.push(...this.E.shortfalls(choice.cost).map(escapeHtml));
    this.items.push({ group: this.groupName, from: this.passage, scope: this.path, ...choice, costs: this.E.describeCost(choice.cost), locked: reasons.length ? reasons : null });
  }

  /** 用資料定義的行動：條件符合就自動出現，不必寫進每個段落。 */
  action(def) {
    const { E, H } = this;
    const S = E.S;
    if (def.where) {
      const here = [this.passage.name, S._scene, ...this.passage.tags];
      if (![def.where].flat().some((place) => here.includes(place))) return;
    }
    if (def.when && !def.when(S, H, E)) return;
    const read = (value) => (typeof value === 'function' ? value(S, H, E) : value);
    const label = escapeHtml(read(def.label) ?? def.id);
    this.add({
      id: `action:${def.id}`,
      from: { name: `行動 ${def.id}` },
      group: def.group ?? null,
      once: Boolean(def.once),
      label,
      hint: def.hint ? escapeHtml(read(def.hint)) : null,
      cost: read(def.cost) ?? null,
      needs: (def.needs ?? []).map(([test, reason]) => ({ ok: Boolean(test(S, H, E)), reason: escapeHtml(read(reason)) })),
      run: (engine, state, local, helpers, o) => {
        def.run?.(o, state, helpers, engine);
        if (def.goto && o.dest === null) o.goto(typeof def.goto === 'function' ? def.goto(state, helpers, engine) : def.goto);
      },
    });
  }
}

/** 匯入的存檔裡什麼都可能有，不能讓輸入框改到物件的原型。 */
const unsafe = (key) => key === '__proto__' || key === 'constructor' || key === 'prototype';

function decode(path) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function storyOf(story) {
  if (!story) return [];
  if (typeof story === 'string') return compileNow(story, '模組.mise');
  return story.flat();
}

/** 把巢狀的 { npc: { '*': { 信任: {min,max} } } } 併進規則樹。含 min/max 等鍵的就是葉子。 */
const LEAF = ['min', 'max', 'label', 'int', 'options', 'computed', 'tiers', 'format'];
function mergeShape(target, shape, path) {
  for (const [key, node] of Object.entries(shape)) {
    const here = [...path, key];
    const leaf = isStat(node) || LEAF.some((name) => name in node && (typeof node[name] !== 'object' || Array.isArray(node[name])));
    if (leaf) target[key] = stat({ label: key, ...node, id: here.join('.') });
    else target[key] = mergeShape(target[key] ?? {}, node, here);
  }
  return target;
}
