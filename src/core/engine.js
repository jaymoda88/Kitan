import { Store, nearest, stat, isStat, toRaw } from './store.js';
import { sameWords } from './oldname.js';
import { Output, TEXT, WINDOW, brief, deeper, dialogOf, escapeHtml, lateReveal, openReveal, placeKey, visibleText, whereIs, windowOf } from './output.js';
import { dice, hash, step } from './random.js';
import { DAY, PHASES, duration, parseTime, readClock } from './clock.js';
import { startValues } from './expr.js';
import { compileNow, compileText } from './lang.js';
import { boardOf, isOpening, isWidget, readClick, tagged } from './parse.js';
import { builtins } from './builtins.js';
import { BUILTIN_DIALOGS, BUILTIN_PANELS, allLayouts, readLayout } from './layout.js';
import { regionOf } from './presets.js';
import { Settings, settingRule } from './settings.js';
import { Memory } from './memory.js';
import { Sound } from './audio.js';
import { translator } from './text.js';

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
  _dialogs: [], // 開著的視窗，最後一個在最上面
  _scene: null,
  _cast: {}, // 劇本臨時指定的 NPC 位置與動作
  _actor: null, // 右側顯示哪一個角色
  _look: {}, // 立繪目前的差分
  _stage: {}, // 舞台上的人：{ 顏: { at, look, flip, from } }，照上場的順序
  _talk: null, // 舞台上正在說話的人
  _layout: null, // 用哪一個版面；null 是 default
  _theme: null, // 用哪一組顏色；null 是 game.js 的 theme
  _audio: {}, // 持續播放的聲音
  _tuned: {}, // 沒在播的聲音先調好的音量，見 audio.js
  _foreign: null, // 讀過別人給的存檔：'risky' 表示裡面有看起來像劇本的文字，見 script()
  _rest: {}, // 整數數值隨時間變化時，還沒滿 1 的零頭
};

/** 不歸素材表管的網址：有協定的、/ 開頭的、# 開頭的。 */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i;
const LOG_LIMIT = 80;
const HOP_LIMIT = 40;
const WINDOW_LIMIT = 8;
/** 頁首、頁尾的 _變數 放在 _local 的哪一格。 */
const edgeKey = (name) => `@頁:${name}`;
/** 這些事件發生時，這一步已經定案。監聽者出錯只回報，不能拖垮遊戲。 */
const SETTLED = new Set(['start', 'turn:done', 'back', 'forward', 'saved', 'settings', 'warn', 'refresh', 'effect', 'emote', 'sfx', 'audio', 'layout', 'layout:leave', 'leave', 'choices', 'render', 'dialog', 'dialog:open', 'dialog:close']);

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
  /**
   * words 是介面的語言包，見 text.js；繁中不用給。table 是遊戲自己的翻譯，見 words.js；玩原文時不用給。
   * langs 是這個遊戲有哪些語言。
   */
  constructor(definition, { plugins = [], mods = [], dev = false, words = {}, lang = 'zh-Hant', table = null, langs = [] } = {}) {
    this.dev = dev;
    this.table = table;
    this.langs = langs;
    /** 哪一個模組裝到一半壞掉：[{ mod, error }]。 */
    this.broken = [];
    this.config = { flow: 'page', undo: 50, strict: false, autosave: 1, clock: null, strings: {}, lang };
    this.passages = new Map();
    /** 標了 [元件] 的段落，劇本用 @名稱 放進來。 */
    this.widgets = new Map();
    /** 標了 [初始] 的段落，開場前先跑。 */
    this.openings = new Map();
    /** 標了 [面板] 的段落，一直顯示在旁邊。 */
    this.boards = new Map();
    /** 標了 [頁首]、[頁尾] 的段落，每一段都會跑。 */
    this.edges = new Map();
    /** 用程式畫的視窗：{ 名稱: { title, mount } }。 */
    this.dialogs = new Map();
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
    /** 版面名稱 → HTML，或 { preset, 上, 左… }。來自 layouts/ 或定義裡的 layouts。 */
    this.layouts = new Map();
    /** 選單以外的操作（例如面板按鈕），給 kitan check 的亂走測試用。 */
    this.probes = new Map();
    this.migrations = new Map();
    /** 聲音：@audio、@bgm、@playlist 都走這裡。 */
    this.audio = new Sound(this);
    /** 資料表，來自 data/ 或定義裡的 data。 */
    this.data = {};
    this.schema = {};
    this.defaults = structuredClone(INTERNAL);
    this.fn = {};
    this.warnings = [];
    /** 收掉最上面用程式畫的視窗（true 是全部），有收到就回傳 true。由畫面層接手。 */
    this.curtain = () => false;
    /** 這一步要開的內建視窗，換完段落才通知畫面層。 */
    this.popups = [];
    /** 這一步裡有規則的數值變了多少，給畫面做浮動提示。 */
    this.deltas = new Map();
    this.busy = false;
    /** @restart 設的旗標：這一步結束後重新開始。 */
    this.again = false;

    this.#hooks = new Map();
    this.#options = new Map();
    const setups = [];
    for (const part of [builtins, ...plugins, definition]) this.#install(part, setups);
    if (langs.length > 1) this.config.lang = lang; // 玩家選的語言，蓋過遊戲原本的
    this.#modding = true;
    for (const mod of mods) {
      const undo = this.#snapshot();
      if (!mod?.parts) {
        this.#install(mod, setups);
        continue;
      }
      const own = [];
      try {
        for (const part of mod.parts) this.#install(part, own);
        this.#sound();
        setups.push(...own.map((setup) => (E) => {
          try {
            setup(E);
          } catch (error) {
            this.broken.push({ mod, error });
          }
        }));
      } catch (error) {
        undo(); // 裝到一半的也要拿掉
        this.broken.push({ mod, error });
      }
    }
    this.#modding = false;
    this.#undeclared();

    this.store = new Store({ schema: this.schema, strict: this.config.strict, depth: this.config.undo });
    this.store.onStat = (id, value, old, rule) => {
      if (typeof value === 'number') this.deltas.set(id, { rule, change: (this.deltas.get(id)?.change ?? 0) + value - (old ?? 0) });
    };
    this.S = this.store.state;
    /** 跨周目記憶：劇本用 @remember 寫、recall() 讀。 */
    this.memory = new Memory(this.store);
    /** 劇本裡的 data：唯讀，名稱打錯會說。 */
    this.data = shelf(this.data, (name) => this.unknown('資料', `data.${name}`, Object.keys(this.data).map((one) => `data.${one}`)));
    /** 介面上的字：E.t('存檔')。 */
    this.t = translator(words, this.config.strings, table && ((text) => table.look(text)), lang);
    this.#relabel(words);
    this.settings = new Settings(new Map([...this.#options].map(([id, def]) => [id, settingRule(id, def)])), {
      store: this.store,
      emit: (key, value, setting) => {
        setting?.onChange?.(value, this);
        this.emit('settings', { key, value });
      },
    });
    this.H = this.#helpers(() => this.roll());
    this.store.declare(this.initialState());
    for (const setup of setups) setup(this);
  }

  #hooks;
  #options;
  #modding = false; // 正在裝模組，遊戲的身分不給改
  #scripts = new Map(); // 當劇本印過的文字 → 編好的段落
  #ours = null;

  // ---- 註冊 -------------------------------------------------------------

  /** 記下現在裝了哪些東西，回傳「變回這樣」的函式。 */
  #snapshot() {
    const plain = (value) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
    const branch = (node) => (plain(node) && !isStat(node) ? Object.fromEntries(Object.entries(node).map(([key, value]) => [key, branch(value)])) : node);
    const { audio } = this;
    const maps = [this.npcs, this.scenes, this.actors, this.directives, this.blocks, this.tags, this.panels, this.mounts, this.sceneFx, this.textFx, this.assets, this.layouts, this.actions, this.probes, this.dialogs, this.migrations, ...this.#shelves(), this.#hooks, this.#options, audio.tracks, audio.groups, audio.lists].map((map) => [map, [...map]]);
    const objects = [this.config, this.config.strings, this.defaults, this.fn, this.data].map((one) => [one, { ...one }]);
    const schema = branch(this.schema);
    const { fade, background } = audio;
    return () => {
      for (const [map, entries] of maps) {
        map.clear();
        for (const [key, value] of entries) map.set(key, value);
      }
      for (const [one, old] of objects) {
        for (const key of Object.keys(one)) delete one[key];
        Object.assign(one, old);
      }
      this.schema = schema;
      Object.assign(audio, { fade, background });
    };
  }

  /** 設定、時鐘、數值的寫法要到開局才會用到，先試一遍，有問題就現在說。 */
  #sound() {
    for (const [id, def] of this.#options) settingRule(id, def);
    for (const [from] of this.config.clock?.phases ?? []) parseTime(from);
    new Store({ schema: this.schema, strict: false, depth: 1 }).replace(this.initialState());
  }

  #install(part, setups) {
    if (typeof part === 'function') part = part(this);
    if (!part) return;
    for (const plugin of part.plugins ?? []) this.#install(plugin, setups);
    for (const key of this.#modding ? MOD_CONFIG : ['id', 'title', 'version', 'start', 'flow', 'undo', 'strict', 'autosave', 'clock', 'layout', 'choice', 'groups', 'controls', 'theme', 'lang']) {
      if (part[key] !== undefined) this.config[key] = part[key];
    }
    Object.assign(this.config.strings, part.strings);
    if (part.audio) this.audio.install(part.audio);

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
      mounts: this.mounts, sceneFx: this.sceneFx, textFx: this.textFx, assets: this.assets, layouts: this.layouts, actions: this.actions, probes: this.probes, dialogs: this.dialogs,
    };
    for (const [key, map] of Object.entries(maps)) {
      for (const [id, value] of Object.entries(part[key] ?? {})) {
        // 內建面板由畫面層提供，這裡沒有東西可刪，要留下「不要這塊」的記號。
        if (value === false && key === 'panels') map.set(id, false);
        else if (value === false) map.delete(id);
        else map.set(id, typeof value === 'object' && key !== 'layouts' ? sized(key, id, { id, ...value }) : value);
      }
    }
    // 改內建的設定時，只要寫不一樣的地方
    for (const [id, def] of Object.entries(part.settings ?? {})) {
      if (def === false) this.#options.delete(id);
      else this.#options.set(id, { ...this.#options.get(id), ...def });
    }
    // 只改一小段：拿到原本的，回傳改好的
    for (const [key, list] of Object.entries(part.change ?? {})) {
      const map = key === 'helpers' ? { has: (id) => Object.hasOwn(this.fn, id), get: (id) => this.fn[id], set: (id, value) => void (this.fn[id] = value), keys: () => Object.keys(this.fn) } : maps[key];
      if (!map) throw new Error(this.unknown('可以改的東西', `change.${key}`, [...Object.keys(maps), 'helpers'].map((one) => `change.${one}`)));
      for (const [id, run] of Object.entries(list)) {
        if (!map.has(id)) throw new Error(this.unknown(`${key} 裡的`, id, map.keys()));
        const value = run(map.get(id));
        map.set(id, value !== null && typeof value === 'object' && key !== 'layouts' ? sized(key, id, value) : value);
      }
    }
    if (part.actor) this.actors.set('hero', sized('actors', 'hero', { id: 'hero', ...part.actor }));
    Object.assign(this.fn, part.helpers);
    for (const [name, value] of Object.entries(part.data ?? {})) {
      const old = this.data[name];
      if (value === false) delete this.data[name];
      else this.data[name] = typeof value === 'function' ? value(old) : merged(old, value);
    }
    for (const [version, migrate] of Object.entries(part.migrations ?? {})) this.migrations.set(Number(version), migrate);
    for (const [name, listener] of Object.entries(part.on ?? {})) this.on(name, listener);
    for (const passage of storyOf(part.story, this.table)) {
      const board = boardOf(passage.tags);
      const shelf = isWidget(passage.tags) ? this.widgets : isOpening(passage.tags) ? this.openings : board?.kind === 'panel' ? this.boards : board ? this.edges : this.passages;
      for (const map of this.#shelves()) if (map !== shelf) map.delete(passage.name); // 蓋掉同名的，位置不變：第一段還是第一段
      shelf.set(passage.name, passage);
    }
    if (part.setup) setups.push(part.setup);
  }

  /** 換成別的語言：數值、人物、場景這些東西的名字。代號不動。 */
  #relabel(words) {
    if (!this.table) return;
    const rules = (node) => {
      for (const [id, rule] of Object.entries(node)) {
        if (!isStat(rule)) rules(rule);
        else for (const key of ['label', 'unit']) if (typeof rule[key] === 'string') node[id] = { ...node[id], [key]: this.tr(rule[key]) };
      }
    };
    rules(this.schema);
    for (const [map, key] of [[this.npcs, 'name'], [this.scenes, 'name'], [this.actors, 'name'], [this.dialogs, 'title'], [this.panels, 'title']]) {
      for (const [id, def] of map) {
        const text = def?.[key] ?? (map === this.npcs ? id : undefined);
        if (typeof text === 'string' && typeof def === 'object') map.set(id, { ...def, [key]: this.tr(text) });
      }
    }
    for (const [name, html] of this.layouts) if (typeof html === 'string') this.layouts.set(name, spokenHtml(html, (text) => this.table.look(text) ?? (typeof words[text] === 'string' ? words[text] : undefined)));
  }

  /** 要印出來的值換成現在的語言。狀態裡存的一直是原文，所以條件不用改。 */
  tr(value) {
    return typeof value === 'string' && this.table ? (this.table.look(value) ?? value) : value;
  }

  /** 段落依用途分開放。 */
  #shelves() {
    return [this.passages, this.widgets, this.openings, this.boards, this.edges];
  }

  /** 沒有宣告、但劇本裡寫過的變數：看得出型別的就給起始值。strict 時不做，照樣報錯。 */
  #undeclared() {
    this.guessed = [];
    if (this.config.strict) return;
    const writes = this.#shelves().flatMap((map) => [...map.values()]).flatMap((passage) => passage.writes ?? []);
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
    else console.error(`[Kitan] ${where}`, error);
  }

  // ---- 開局 -------------------------------------------------------------

  initialState() {
    const state = structuredClone(this.defaults);
    if (this.config.clock) state._time = ((this.config.clock.day ?? 1) - 1) * DAY + parseTime(this.config.clock.start ?? '08:00');
    // 劇本用 @show 排舞台的，右邊那一格只留給主角（actor），不要自己冒出第一個人
    state._actor = this.actors.has('hero') ? 'hero' : this.#staged ? null : (this.actors.keys().next().value ?? null);
    return state;
  }

  /** 劇本有沒有用 @show。有的話才需要舞台。 */
  get #staged() {
    return this.#shelves().some((shelf) => [...shelf.values()].some(({ shows }) => shows));
  }

  start(seed = Math.floor(Math.random() * 2 ** 31)) {
    if (this.busy) throw new Error('這一步還沒結束，不能直接重新開始。劇本裡請用 @restart。');
    this.popups = [];
    this.store.replace(this.initialState());
    this.S._rng = seed;
    this.deltas.clear();
    this.emit('start');
    const ok = this.turn({ type: 'start', how: ['start', seed] }, (o) => {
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
    this.memory.begin();
    const o = new Output(this);
    const S = this.S;
    this.popups = [];
    try {
      S._turn += 1;
      o.passage = S._passage ? this.passages.get(S._passage) : null;
      this.emit('turn:before', { input, o });
      run(o);
      this.#write(o, input);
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
      this.#windows(o);
      this.#supply();
      if (this.again && input.type === 'start') throw new Error('開場段落一進來就 @restart，會永遠重來。');
    } catch (error) {
      this.store.abort();
      this.memory.abort();
      this.deltas.clear();
      const report = { error, where: error.where ?? o.where(), input };
      this.emit('error', report);
      if (!this.#hooks.get('error')?.length) throw Object.assign(error, { where: report.where });
      return false;
    } finally {
      this.busy = false;
    }
    // 選項只打開了存檔、設定這種不算一步的視窗，別的什麼都沒動：當作沒按過
    if (this.popups.length && input.type === 'choice' && !this.memory.dirty && this.#idle()) {
      this.store.abort();
      this.memory.abort();
      for (const popup of this.popups) this.emit('dialog', popup);
      return true;
    }
    this.memory.commit();
    if (input.type === 'timer') {
      if (S._passage === input.from) this.store.merge(input.how?.[1] ?? '');
      else {
        // 退回來時計時從頭走，所以換語言重算時也要把前面那幾下補上
        const ticks = this.store.absorb();
        if (ticks.length && input.how) input.how = ['ticks', [...ticks, [input.how[1], 1]]];
      }
    }
    this.store.note({ turn: S._turn, ...(S._dialogs.length ? { opened: true } : {}), type: input.type, label: input.label ?? input.name ?? null, passage: S._passage, ...(input.how ? { how: input.how } : {}) });
    this.emit('turn:done', { input });
    for (const popup of this.popups) this.emit('dialog', popup);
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
    const before = { passage: o.passage, visits: S._visits[passage.name], local: S._local, log: S._log, look: S._look, seen: S._seen[passage.name], previous: S._previous, back: S._return, timers: S._timers, dialogs: S._dialogs };
    o.dest = null;
    o.passage = passage;
    o.path = [];
    S._local = {};
    S._passage = passage.name;
    S._visits[passage.name] = (before.visits ?? 0) + 1;
    S._seen[passage.name] = S._turn;
    S._timers = [];
    if (S._dialogs.length) S._dialogs = []; // 換段落，視窗就關掉
    if (from !== null && from !== passage.name) {
      S._previous = from;
      if (!tagged(this.passages.get(from)?.tags ?? [], 'menu')) S._return = from;
    }
    const more = tagged(passage.tags, 'more');
    // page 模式翻頁時只留這一步的文字，所以選項的結果會接在新段落前面，不會消失。
    if (this.config.flow === 'page' && !more) S._log = S._log.filter((entry) => entry.turn === S._turn);
    // 表情只撐到離開這一段；這一步剛設的要留著。
    if (!this.posed && passage.name !== from && !more && Object.keys(S._look).length) S._look = {};
    this.emit('enter', { passage, from, o });
    if (o.dest === null) this.#page(o, passage, more);
    else {
      // 監聽的人改道了：原本要去的段落一個字都不跑，也不算來過。
      if (before.visits === undefined) delete S._visits[passage.name];
      else S._visits[passage.name] = before.visits;
      if (before.seen === undefined) delete S._seen[passage.name];
      else S._seen[passage.name] = before.seen;
      S._previous = before.previous;
      S._return = before.back;
      S._timers = before.timers;
      if (before.dialogs.length) S._dialogs = before.dialogs;
      S._passage = from;
      S._local = before.local;
      S._log = before.log;
      if (!Object.keys(S._look).length) S._look = before.look;
      o.passage = before.passage;
    }
    this.#write(o);
  }

  /** 一段的內容：頁首、段落本身、頁尾。接在同一頁後面的段落（[接續]）不再印一次頁首頁尾。 */
  #page(o, passage, more) {
    const edge = (kind) => {
      if (more) return;
      const { html: before } = o;
      o.html = '';
      for (const one of this.edgesOf(kind)) {
        o.insert(one, edgeKey(one.name), {}, kind === 'header'); // 頁尾改的 _變數 不帶出來，正文的選項還要用
        if (o.dest !== null) break;
      }
      const html = o.finish();
      o.html = before + (html ? `<div class="m-${kind}">${html}</div>` : '');
    };
    const { html: before } = o;
    edge('header');
    if (o.dest !== null) return;
    const { html: head } = o;
    passage.body(this, this.S, this.S._local, this.H, o);
    if (o.dest === null) edge('footer');
    else if (o.html === head) o.html = before; // 這一段只是轉去別段，不用留下它的頁首
  }

  /** 標了 [頁首] 或 [頁尾] 的段落，照順序。 */
  edgesOf(kind) {
    const order = (one) => boardOf(one.tags).order ?? 50;
    return [...this.edges.values()].filter((one) => boardOf(one.tags).kind === kind).sort((a, b) => order(a) - order(b));
  }

  /**
   * 目前段落的 _變數。path 是一路 @include 進來的記號：每次引入各有一份，
   * 同一段引入兩次，選項才會記得各自的值。找不到那一份（例如舊存檔）就用外面的。
   */
  local(path = [], base = this.S._local) {
    return path.reduce((scope, key) => scope[key] ?? scope, base);
  }

  #write(o, { label = null, quiet = false } = {}) {
    const html = o.finish();
    const { stage } = o;
    o.html = '';
    o.stage = null;
    if (html) this.#talk(o);
    if (!html && (!label || quiet)) return;
    const S = this.S;
    // 在視窗裡做的事，結果寫在視窗裡；視窗關掉了或要換段落，就寫在主要的文字區。
    const log = (stage && o.dest === null && S._dialogs.find((one) => one.key === stage)?.log) || S._log;
    const entry = { id: (log.at(-1)?.id ?? 0) + 1, turn: S._turn, passage: o.passage?.name ?? null, html };
    if (label) entry.label = label;
    log.push(entry);
    if (log.length > LOG_LIMIT) log.splice(0, log.length - LOG_LIMIT);
  }

  /** 剛印出來的台詞：舞台上最後說話的人變亮，寫了 [顏 生氣] 的換表情。只有旁白就大家一樣亮。 */
  #talk(o) {
    const { S } = this;
    for (const [id, mood] of o.moods) if (S._stage[id]) S._stage[id].look = { ...this.actors.get(id).looks[mood] };
    const talk = o.talk !== null && S._stage[o.talk] ? o.talk : null;
    if (S._talk !== talk) S._talk = talk;
    o.talk = null;
    o.moods.clear();
  }

  // ---- 視窗 -------------------------------------------------------------

  /**
   * 這個名字的視窗是哪一段；null 是用程式畫的。
   * 自己寫的 saves、settings 也算後者：玩家只是調個字級，不該算一步，也不該進存檔。
   */
  window(name) {
    if (BUILTIN_DIALOGS.includes(name)) return null;
    const piece = this.piece(name);
    if (piece) return piece;
    if (this.dialogs.has(name)) return null;
    throw new Error(this.unknown('視窗或段落', name, [...this.#shelves().flatMap((map) => [...map.keys()]), ...this.dialogs.keys(), ...BUILTIN_DIALOGS]));
  }

  /**
   * 打開這一步要開的視窗。等段落換完才開，不然換段落時又會被關掉。
   * 視窗跟段落一樣，打開時跑一次；_變數 放在 _local 裡自己的一格，所以存檔、回上一步都跟著走。
   */
  #windows(o) {
    const { S } = this;
    for (let n = 0; o.dialogs.length; n++) {
      if (n >= WINDOW_LIMIT) throw new Error(`一步裡開了超過 ${WINDOW_LIMIT} 個視窗，可能是兩個視窗互相打開對方。`);
      const { name, args, named, ...look } = o.dialogs.shift();
      const piece = this.window(name);
      if (!piece) {
        this.popups.push({ name, args, named, ...look });
        continue;
      }
      // 同一個視窗再開一次，就是重畫它，不會疊兩層。
      // 元件自己也有叫 title、class 的參數：兩邊都給
      for (const id of ['title', 'class']) if (look[id] !== null && piece.params?.some(([own]) => own === id)) named[id] ??= look[id];
      const key = S._dialogs.find((one) => one.name === name)?.key ?? `${WINDOW}${S._turn}-${n}`;
      S._timers = S._timers.filter((one) => windowOf(one.path) !== key);
      S._local[key] = plain(o.params(piece, args, named));
      S._dialogs = [...S._dialogs.filter((one) => one.key !== key), { key, name, ...look, log: [] }];
      const here = o.passage;
      Object.assign(o, { passage: piece, path: [key], stage: key });
      piece.body(this, S, this.local([key]), this.H, o);
      if (o.dest !== null) throw new Error(`視窗「${name}」一打開就要換段落。視窗裡的 -> 要放在選項底下。`);
      this.#write(o);
      Object.assign(o, { passage: here, path: [], line: 0 });
    }
  }

  /** 關掉最上面的視窗；true 是全部。不算一步：玩家只是看完了。回上一步時跟著上一步一起還原。 */
  close(which = false) {
    if (this.busy) throw new Error('這一步還沒結束，請用 o.close()。');
    const { S } = this;
    const opened = S._dialogs.length > 0;
    const done = this.shut(which);
    // 打開來看看又關掉，跟打開之前一模一樣：這一步不留，不然要多按一次「回上一步」
    const last = this.store.notes.past.at(-1);
    if (opened && !S._dialogs.length && last?.opened && ['choice', 'go', 'dialog'].includes(last.type) && this.#idle()) this.store.abort();
    return done;
  }

  /** 最近一步除了第幾步、開關視窗、留下「› 選了什麼」，什麼都沒改。 */
  #idle() {
    return this.store.changes.every(({ path, old, now }) => {
      const [top, index, ...rest] = path.split('.');
      if (top === '_turn') return true;
      if (top === '_log' && index !== undefined && !rest.length && old === undefined && now?.html === '') return true;
      return JSON.stringify(old) === JSON.stringify(now); // 換成內容一樣的，不算改
    });
  }

  shut(which = false) {
    const { S } = this;
    const drawn = typeof which === 'string' ? false : this.curtain(which === true);
    if (drawn && which !== true) return true;
    const going = which === true ? [...S._dialogs] : S._dialogs.filter((one) => one.key === (which || S._dialogs.at(-1).key));
    if (!going.length) return drawn;
    const keys = going.map((one) => one.key);
    S._dialogs = S._dialogs.filter((one) => !keys.includes(one.key));
    if (S._timers.some((one) => keys.includes(windowOf(one.path)))) S._timers = S._timers.filter((one) => !keys.includes(windowOf(one.path)));
    for (const key of keys) delete S._local[key];
    return true;
  }

  // ---- 面板 -------------------------------------------------------------

  /**
   * 畫面上有哪些面板，照順序：內建的、標了 [面板] 的段落、game.js 的 panels，
   * 還有版面用 data-passage 指名的。同名時後面的蓋掉前面的。passage 表示內容是那一段。
   */
  panelList() {
    const list = new Map(Object.entries(BUILTIN_PANELS).map(([id, def]) => [id, { id, ...def }]));
    for (const [id, { tags }] of this.boards) {
      const { region, order } = boardOf(tags);
      list.set(id, { id, region, order, passage: id });
    }
    for (const [id, def] of this.panels) {
      if (def === false) list.delete(id);
      else list.set(id, { id, region: 'right', ...list.get(id), ...def, ...(def.mount ? { passage: undefined } : {}) });
    }
    for (const id of this.config.layout?.hide ?? []) list.delete(id);
    for (const html of allLayouts(this).values()) {
      for (const { name } of readLayout(html).passage) if (!list.has(name)) list.set(name, { id: name, region: null, passage: name });
    }
    return [...list.values()].map((def) => (def.region ? { ...def, region: regionOf(def.region) } : def)).sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }

  /**
   * 把一段當成面板算一次：現在該顯示什麼、有哪些選項。只讀狀態，所以隨時能重算。
   * given 是段落的名稱，或 { name, args, named }；也可以給一段文字（text），或編譯好的段落（piece）。
   */
  view(given) {
    const { name, text, piece = text === undefined ? this.piece(name) : this.script(text), args = [], named = {} } = typeof given === 'string' ? { name: given } : given;
    if (!piece) throw new Error(this.unknown('段落', name, this.#shelves().flatMap((map) => [...map.keys()])));
    const H = this.steady(piece.name);
    const T = {};
    const o = new Output(this, { base: T, H });
    o.passage = piece;
    return this.store.readonly(() => {
      try {
        Object.assign(T, o.params(piece, args, named));
        piece.body(this, this.S, T, H, o);
        if (o.dest !== null) throw new Error('面板不能自己換段落。-> 要放在選項底下。');
      } catch (error) {
        error.where ??= o.where();
        throw error;
      }
      const html = o.finish();
      const items = this.#collect(new Menu(this, H, T), (m) => {
        m.mark = T['?id'] ?? '';
        m.list(piece, T);
      });
      for (const item of items) if (item.place) item.placed = html.includes(`data-hole="${escapeHtml(item.place)}"`);
      return { html, items, T, wants: o.wants };
    });
  }

  /** 面板裡的輸入框綁的數值還沒有值，或不在選項裡：在這一步結束前補上，畫面和狀態才會一致。 */
  #supply() {
    for (const passage of [...this.panelList().map((one) => one.passage), ...BUILTIN_DIALOGS]) {
      if (!this.piece(passage)?.asks) continue;
      for (const [to, value] of this.view(passage).wants) this.write(to, value);
    }
  }

  /** 直接前往某個段落（給面板、外掛用；劇本裡用 ->）。'@return' 是回到上一個段落。 */
  go(name) {
    if (name === '@back') return this.back();
    if (name === '@close') return this.close();
    const dialog = dialogOf(name);
    if (dialog !== null) return this.open(dialog);
    const target = name === '@return' ? this.returning() : name;
    this.passage(target);
    return this.turn({ type: 'go', name: target, how: ['go', name] }, (o) => o.goto(target));
  }

  /**
   * 開一個視窗：段落、game.js 的 dialogs，或內建的 saves、settings。
   * 段落做的視窗算一步，因為它會執行；用程式畫的只是打開來看，不算。
   */
  open(name, look = {}) {
    if (this.window(name)) return this.turn({ type: 'dialog', name, how: ['open', name, look] }, (o) => o.dialog(name, look));
    this.emit('dialog', { name, args: [], named: {}, ...look });
    return true;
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

  /**
   * 玩家點開 {reveal}。內容這時候才算，用的是現在的數值。
   * 不算一步，回上一步時跟著上一步一起退；改的是文字紀錄，重新整理後還是開著的。
   */
  reveal(id) {
    if (this.busy) return false;
    const { S } = this;
    let late = null;
    this.store.untracked(() => {
      for (const { html } of [...S._dialogs.flatMap((one) => one.log), ...S._log]) late ??= lateReveal(html, id);
    });
    if (!late) return this.retouch((html) => openReveal(html, id));
    const [name, index, path] = late;
    const piece = this.piece(name);
    const run = piece?.reveals?.[index];
    if (!run) return false;
    const o = new Output(this);
    Object.assign(o, { passage: piece, path, nest: id });
    this.busy = true;
    this.store.begin();
    try {
      const scope = this.local(path);
      const held = scope[`@開:${id}`] ?? {};
      run(this, S, held && Object.keys(held).length ? this.kept(scope, `@開:${id}`) : scope, { ...this.H, $held: held }, o);
      if (o.dest !== null) throw new Error('點開的文字裡不能換段落。-> 要放在選項底下。');
      const fresh = o.finish();
      this.retouch((html) => openReveal(html, id, fresh));
    } catch (error) {
      this.store.abort();
      this.busy = false;
      this.fault(error, error.where ?? o.where());
      return false;
    }
    this.busy = false;
    this.store.merge();
    return true;
  }

  /** 印的時候留下來的 _變數（見 Output.keep）蓋在現在的上面。改它的時候，外面的那個也一起改。 */
  kept(scope, key) {
    const values = scope[key];
    if (!values) return scope;
    const own = { ...values };
    return new Proxy(scope, {
      get: (target, name) => (Object.hasOwn(own, name) ? own[name] : target[name]),
      has: (target, name) => Object.hasOwn(own, name) || name in target,
      set: (target, name, value) => {
        if (Object.hasOwn(own, name)) own[name] = value;
        target[name] = value;
        return true;
      },
    });
  }

  /** 迴圈裡的東西用什麼認：文字、數字就是它自己；物件看 id、名稱，再看第一個文字欄位。都沒有就用第幾個。 */
  mark(item, index) {
    if (item === null || typeof item !== 'object') return String(item);
    const name = item.id ?? item.key ?? item.name ?? item.名稱 ?? item.名字 ?? item.名 ?? Object.values(item).find((value) => typeof value === 'string');
    return typeof name === 'string' || typeof name === 'number' ? String(name) : `#${index}`;
  }

  /** 從最新的文字往回找，改第一段改得動的。change 回傳 null 表示這一段沒有要改的東西。 */
  retouch(change) {
    const { _log, _dialogs } = this.S;
    for (const log of [...[..._dialogs].reverse().map((one) => one.log), _log]) {
      for (let i = log.length - 1; i >= 0; i--) {
        const html = change(log[i].html);
        if (html === null) continue;
        log[i].html = html;
        return true;
      }
    }
    return false;
  }

  /** 計時到了。畫面層呼叫；算一步，但「回上一步」時跟玩家的上一步一起退，除非它換了段落。 */
  tick(id) {
    const timer = this.S._timers.find((one) => one.id === id);
    if (!timer || this.busy) return false;
    const { at, index, path, every, label } = structuredClone(toRaw(timer));
    return this.turn({ type: 'timer', name: label, from: this.S._passage, how: ['tick', id] }, (o) => {
      if (!every) this.S._timers = this.S._timers.filter((one) => one.id !== id);
      const here = o.passage;
      o.passage = this.piece(at);
      o.path = path;
      o.passage?.timers?.[index]?.(this, this.S, this.local(path), this.H, o);
      o.passage = here;
      o.path = [];
      o.stage = windowOf(path);
    });
  }

  back() {
    return this.jump(-1);
  }

  /** 回上一步之後，再往前走回來。中間做過別的事就不能走了。 */
  forward() {
    return this.jump(1);
  }

  /** 一次退好幾步（負的）或往前好幾步（正的）。不夠就走到底。 */
  jump(count) {
    if (this.busy) throw new Error('這一步還沒結束，不能在裡面回上一步。');
    let moved = 0;
    while (moved < Math.abs(count) && (count < 0 ? this.canBack && this.store.undo() : this.store.redo())) moved++;
    if (!moved) return false;
    this.deltas.clear();
    this.emit(count < 0 ? 'back' : 'forward');
    return true;
  }

  get canBack() {
    return this.config.undo > 0 && this.store.steps > 0;
  }

  get canForward() {
    return this.store.ahead > 0;
  }

  /** 走過的每一步：[{ at, turn, label, passage }]。at 是 0 表示現在，-1 是上一步，1 是退回來之前的下一步。 */
  history() {
    const { base, past, ahead } = this.store.notes;
    return [{ at: -past.length, ...base }, ...past.map((note, i) => ({ at: i - past.length + 1, ...note })), ...ahead.map((note, i) => ({ at: i + 1, ...note }))];
  }

  // ---- 選項 -------------------------------------------------------------

  /**
   * 現在可以做的事。純函式：不改狀態、亂數也固定，所以畫面可以隨時重算。
   * placed 表示它的按鈕放在文字裡的 {+ …}，選項區不用再列一次。
   * stage 是在哪裡：不給就是主要的選項區，視窗給它的 key，面板給 view() 收的那種東西。
   */
  menu(stage = null) {
    const items = this.#items(stage).filter((item) => !item.link);
    if ((stage === null || typeof stage === 'string') && items.some((item) => item.place)) {
      const { html } = visibleText(this, stage);
      for (const item of items) if (item.place) item.placed = html.includes(`data-hole="${escapeHtml(item.place)}"`);
    }
    return items;
  }

  /** 選項，加上內文裡 [[文字->段落][程式]] 的連結。 */
  #items(stage = null) {
    const S = this.S;
    if (stage !== null && typeof stage === 'object') return this.view(stage).items;
    if (!S._passage) return [];
    const dialog = stage && S._dialogs.find((one) => one.key === stage);
    if (stage && !dialog) return [];
    return this.#collect(new Menu(this, this.steady(stage ?? S._passage)), (m) => {
      if (dialog) {
        m.path = [stage];
        m.mark = this.local([stage])['?id'] ?? '';
        m.list(this.piece(dialog.name), this.local([stage]));
        return;
      }
      const edge = (kind) => {
        for (const one of this.edgesOf(kind)) if (edgeKey(one.name) in S._local) m.insert(one, edgeKey(one.name));
        m.group(null);
      };
      m.passage = this.passage(S._passage); // 行動的 where 看的是這一段，不是頁首
      edge('header');
      m.include(S._passage);
      m.group(null);
      edge('footer');
      for (const action of this.actions.values()) m.action(action);
    });
  }

  #collect(m, run) {
    return this.store.readonly(() => {
      try {
        run(m);
      } catch (error) {
        error.where ??= whereIs(m.passage, m.line);
        throw error;
      }
      return m.items;
    });
  }

  /** 結果固定的函式：畫面隨時會重算，同一步裡擲幾次骰子都要一樣。name 用來錯開不同地方的結果。 */
  steady(name) {
    const { S } = this;
    let seed = hash(`${S._turn}|${name}|${S._rng}`);
    return this.#helpers(() => {
      const [next, value] = step(seed);
      seed = next;
      return value;
    });
  }

  /** 做一個選項。stage 是它在哪裡，見 menu()；不給就從主要的選項區找起，再找視窗和面板。 */
  choose(id, stage) {
    const stages = stage !== undefined ? [stage] : [null, ...[...this.S._dialogs].reverse().map((one) => one.key), ...this.panelList().filter((one) => one.passage).map(({ passage: name }) => ({ name }))];
    let choice = null;
    let base = null;
    let where = null;
    for (const one of stages) {
      const view = one !== null && typeof one === 'object' ? this.view(one) : null;
      choice = (view?.items ?? this.#items(one)).find((item) => item.id === id || item.place === id);
      if (!choice) continue;
      base = view?.T ?? null;
      where = one;
      break;
    }
    if (!choice && id.startsWith('[')) this.warn('這個連結點了沒有反應：它的程式現在算不出來，多半是用到的 _變數 已經不在了。');
    if (!choice || choice.locked) return false;
    if (choice.jump) return this.go(choice.jump);
    // 面板上的按鈕、寫了 @quiet 的、groups 標 quiet 的，沒有印字的話，文字區就不用留下「› 丟掉」。
    const quiet = base || choice.quiet || this.config.groups?.[choice.group]?.quiet;
    const input = choice.link ? { type: 'go', name: choice.to } : { type: 'choice', id: choice.id, label: choice.label, ...(quiet ? { quiet: true } : {}) };
    input.how = ['choose', id, where];
    return this.turn(input, (o) => {
      o.line = choice.line ?? 0;
      if (choice.once) this.S._once[choice.once] = this.S._turn;
      this.pay(choice.cost);
      // 選項可能是 @include 或 actions 帶進來的，出錯時要指到它自己的位置。
      const here = o.passage;
      o.passage = choice.from ?? here;
      o.path = choice.scope ?? [];
      o.base = base;
      choice.run?.(this, this.S, this.local(o.path, base ?? undefined), this.H, o);
      Object.assign(o, { passage: here, path: [], base: null, stage: typeof where === 'string' ? where : null });
    });
  }

  /**
   * 在輸入框裡按 Enter。有選項或連結也通往那一段，就等於按了它：@need 不成立一樣走不了，代價一樣要付。
   * stage 是輸入框在哪個視窗。
   */
  submit(name, stage = null) {
    const ways = this.#items(stage).filter((item) => item.to === name);
    const open = ways.find((item) => !item.locked);
    if (open) return this.choose(open.id ?? open.place, stage);
    if (!ways.length) return this.go(name);
    this.emit('refused', { reasons: ways[0].locked });
    return false;
  }

  pay(cost) {
    for (const [key, amount] of Object.entries(cost ?? {})) {
      if (key === 'time') this.advance(amount);
      else this.store.set(key, (this.store.get(key) ?? 0) + amount);
    }
  }

  /** 付不起的原因；付得起回傳空陣列。 */
  shortfalls(cost) {
    const reasons = [];
    for (const [key, amount] of Object.entries(cost ?? {})) {
      if (key === 'time' || amount >= 0) continue;
      const rule = this.store.rule(key);
      // 沒有替它寫規則的，不能扣到變負的。要讓它欠債，就在 stats 寫一條沒有 min 的。
      const min = !rule ? 0 : typeof rule.min === 'function' ? rule.min(this.S) : rule.min;
      const have = this.store.get(key) ?? 0;
      if (min !== undefined && have + amount < min) reasons.push(this.t('{名}不夠，需要 {要}，現在 {有}', { 名: rule?.label ?? this.tr(key), 要: this.format(rule, min - amount), 有: this.format(rule, have) }));
    }
    return reasons;
  }

  describeCost(cost) {
    return Object.entries(cost ?? {}).filter(([, amount]) => amount).map(([key, amount]) => {
      if (key === 'time') return duration(amount, this.t);
      const rule = this.store.rule(key);
      return `${rule?.label ?? key} ${amount < 0 ? '−' : '+'}${this.format(rule, Math.abs(amount))}`;
    });
  }

  // ---- 時間 -------------------------------------------------------------

  get clock() {
    return readClock(this.S._time, (this.config.clock?.phases ?? PHASES).map(([at, name]) => [at, this.t(name)]));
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
    return { id, name: def.name ?? id, def, at: now.at, spot: now.spot, act: now.act ?? 'idle', mark: now.mark ?? act.mark ?? null, label: this.tr(now.label ?? act.label ?? null) };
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
      passage: () => engine.S._passage,
      tags: (name = engine.S._passage) => [...(engine.piece(name)?.tags ?? [])],
      setting: (id) => {
        if (!engine.settings.rules.has(id)) throw new Error(engine.unknown('設定', id, engine.settings.rules.keys()));
        return engine.settings.get(id);
      },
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
      get data() {
        return engine.data;
      },
      lang: () => engine.config.lang,
      recall: (name, fallback) => engine.memory.get(name, fallback),
      lookup: (table, value, column, by) => lookup(table, value, column, by, engine),
      fn: engine.fn,
    };
  }

  iterate(list) {
    if (list && typeof list === 'object' && !Array.isArray(list) && typeof list[Symbol.iterator] !== 'function') return Object.keys(list);
    return typeof list === 'number' ? Array.from({ length: list }, (_, i) => i) : (list ?? []);
  }

  format(rule, value) {
    if (value === undefined) return '';
    if (rule?.format) return this.tr(rule.format(value, this.S));
    return typeof value === 'number' ? String(Math.round(value * 10) / 10) : String(this.tr(value));
  }

  /** 數值落在哪一級，例如 [[0,'力竭'],[30,'疲倦'],[70,'有精神']]。 */
  tier(id) {
    const rule = this.store.rule(id);
    const value = this.store.get(id);
    let label = null;
    for (const [from, name] of rule?.tiers ?? []) if (value >= from) label = name;
    return this.tr(label);
  }

  passage(name) {
    const passage = this.passages.get(name);
    if (passage) return passage;
    if (this.widgets.has(name)) throw new Error(`「${name}」是元件，不能跳過去。要用 @${name} 放進段落裡。`);
    if (this.openings.has(name)) throw new Error(`「${name}」標了 [初始]，只在開場前跑一次，不能跳過去。`);
    const board = boardOf(this.piece(name)?.tags ?? []);
    if (board) throw new Error(`「${name}」標了 [${board.tag}]，會自己出現，不能跳過去。要開成視窗請用 @dialog ${name}。`);
    throw new Error(this.unknown('段落', name, this.passages.keys()));
  }

  /** 段落、元件都算，找不到回傳 undefined。 */
  piece(name) {
    for (const map of this.#shelves()) if (map.has(name)) return map.get(name);
    return name?.startsWith?.(TEXT) ? this.script(name.slice(TEXT.length), null) : undefined;
  }

  /**
   * 把一段文字當成段落的內容編譯。編過的會記著。
   * 這等於執行文字裡的程式，所以讀過別人給的存檔之後，只認得遊戲自己的文字，其他照原樣印。
   * where 是誰要印的；null 表示名稱是從存檔裡找回來的（選項、計時、即時區塊），查得更嚴。
   */
  script(source, where = '') {
    const text = String(source);
    const known = this.#scripts.get(text);
    const { _foreign } = this.S;
    if (_foreign && !this.ours(text) && (where === null ? !known : _foreign === 'risky' && CODE.test(text))) return plainText(text);
    if (known) return known;
    let piece;
    try {
      piece = compileText(text, TEXT + text, textId(text), this.table);
    } catch (error) {
      if (error.name !== 'CompileError') throw error;
      throw new Error(`要當劇本印的文字「${brief(text)}」第 ${error.line} 行看不懂：${error.reason}`);
    }
    piece.id = textId(text);
    if (this.#scripts.size >= SCRIPT_LIMIT) this.#scripts.delete(this.#scripts.keys().next().value);
    this.#scripts.set(text, piece);
    return piece;
  }

  /** 當劇本印過哪些文字，給檢查工具看。 */
  get scripts() {
    return [...this.#scripts.keys()];
  }

  /** 這段文字是不是遊戲自己附的：資料表、狀態的起始值、NPC 的資料。 */
  ours(text) {
    if (!this.#ours) {
      this.#ours = new Set();
      const seen = new Set();
      const collect = (value) => {
        if (typeof value === 'string') this.#ours.add(value);
        else if (value !== null && typeof value === 'object' && !seen.has(value)) {
          seen.add(value);
          Object.values(value).forEach(collect);
        }
      };
      [{ ...this.data }, this.defaults, [...this.npcs.values()]].forEach(collect);
    }
    return this.#ours.has(text);
  }

  /** 別人給的存檔裡，有沒有看起來像劇本、又不是遊戲附的文字。文字紀錄和名稱另外查，不算在內。 */
  suspect(state) {
    const odd = (value) => {
      if (typeof value === 'string') return CODE.test(value) && !this.ours(value);
      if (value === null || typeof value !== 'object') return false;
      return Object.entries(value).some(([key, one]) => key !== '?of' && (odd(one) || (!/^[?@]/.test(key) && !Array.isArray(value) && odd(key))));
    };
    const { _log, _dialogs, _timers, _once, _visits, _seen, _passage, _previous, _return, ...rest } = state;
    return odd(rest) ? 'risky' : 'clean';
  }

  /** 遊戲的名字。title 可以是函式，跟著劇情變。 */
  get title() {
    const { title } = this.config;
    return String(this.tr((typeof title === 'function' ? title(this.S, this) : title) ?? ''));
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
    if (this.dev) console.warn(`[Kitan] ${message}`);
  }
}

/** 收集選項；每個選項的條件不成立時，保留原因給玩家看。 */
class Menu {
  constructor(engine, helpers, base = null) {
    this.E = engine;
    this.H = helpers;
    this.base = base; // 見 Output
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

  get scope() {
    return this.E.local(this.path, this.base ?? undefined);
  }

  html(write) {
    const o = new Output(this.E, { base: this.base, H: this.H });
    o.passage = this.passage;
    write(o);
    return o.html;
  }

  include(name, key) {
    this.insert(this.E.passage(name), key);
  }

  /** 列出一段的選項，加上程式直接用 o.kitan() 印出來的文字裡的。 */
  list(piece, scope) {
    const { E } = this;
    this.passage = piece;
    piece.menu(E, E.S, scope, this.H, this);
    for (const id of Object.keys(scope)) if (id.startsWith(TEXT)) this.insert(E.piece(scope[id]['?of']), id);
  }

  insert(piece, key) {
    const { passage, path } = this;
    if (key) this.path = [...path, key];
    deeper(this, piece.name);
    this.list(piece, this.scope);
    this.depth--;
    this.path = path;
    this.passage = passage;
  }

  /** 選項結果、計時、@while 裡的元件和 @include：真的印出來過的才列。 */
  printed(...keys) {
    const { scope } = this;
    for (const [id, own] of Object.entries(scope)) {
      if (!keys.some((key) => id === key || id.startsWith(`${key}:`))) continue;
      if (this.E.widgets.has(own['?of'])) this.call(own['?of'], id);
      else if (own['?of']?.startsWith(TEXT)) this.insert(this.E.piece(own['?of']), id);
      else this.include(own['?of'], id);
    }
  }

  /** 這幾個 @名稱 裡，有沒有哪一個真的用到了元件。 */
  ran(...keys) {
    const { scope } = this;
    return Object.keys(scope).some((id) => keys.some((key) => id === key || id === `?${key}` || id.startsWith(`${key}:`) || id.startsWith(`?${key}:`)));
  }

  /** 元件：列出它裡面的選項。外掛的區塊：內容印出來過，裡面的選項就算數。 */
  call(name, key, content, live = false) {
    const { E, passage, path, mark, scope } = this;
    const widget = E.widgets.get(name);
    if (!widget || E.blocks.has(name) || (E.directives.has(name) && !content)) {
      if (content && (live || scope[`?${key}`])) content();
      this.printed(key);
      return;
    }
    if (!(key in scope)) return;
    this.frames.push({ content, passage, path, mark });
    this.path = [...path, key];
    this.mark = mark + scope[key]['?id'];
    deeper(this, name);
    this.list(widget, scope[key]);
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
  #unique(id, kind = '') {
    const nth = (this.ids.get(kind + id) ?? 0) + 1;
    this.ids.set(kind + id, nth);
    return nth > 1 ? `${id}~~${nth}` : id;
  }

  add({ needs = [], hole = false, ...choice }) {
    if (hole) choice.place = placeKey(this.path, choice.id);
    choice.id = this.#unique(choice.id + this.mark);
    if (choice.once) {
      // 迴圈裡的用「哪一樣東西」記，其他的就是自己的代號
      choice.once = choice.once === true ? choice.id : this.#unique(choice.once + this.mark, '一次');
      if (this.E.S._once[choice.once]) return;
    }
    if (choice.jump === '@back') needs = [...needs, { ok: (void this.E.S._turn, this.E.canBack), reason: this.E.t('前面沒有可以退的') }];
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
    const read = (value) => E.tr(typeof value === 'function' ? value(S, H, E) : value);
    const label = escapeHtml(read(def.label) ?? def.id);
    this.add({
      id: `action:${def.id}`,
      from: { name: `行動 ${def.id}` },
      group: def.group ?? null,
      ...(typeof def.goto === 'string' ? { to: def.goto } : {}),
      once: Boolean(def.once),
      ...(def.click ? { click: readClick(def.click) } : {}),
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

/** 有這些字的文字可能會執行東西。 */
const CODE = /[{}<>@[\]()`=\\]/;
/** 編過的文字最多記幾段。 */
const SCRIPT_LIMIT = 2000;
/** 選項代號用的短名字。原文一樣就一樣，所以改版後一次性選項還認得。 */
const textId = (text) => `文${(hash(sameWords(text)) >>> 0).toString(36)}`;

/** 不能當劇本的文字：原樣印，沒有選項。 */
const plainText = (text) => ({
  name: TEXT + text, id: textId(text), tags: [], file: null, line: 1, lives: [],
  body: (E, S, T, H, o) => o.w(`<p>${escapeHtml(text)}</p>`),
  menu() {},
});

const isTable = (value) => value !== null && typeof value === 'object' && (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype);

/** 同名的資料：對照表只換寫到的那幾項，清單和其他的整個換掉。 */
const merged = (old, value) => (isTable(old) && isTable(value) && !Array.isArray(old) && !Array.isArray(value) ? { ...old, ...value } : value);

/** 資料表不能改：改了不會進存檔，下次開就不見了。要改的先放進狀態，那時會自動抄一份。 */
function freeze(value) {
  if (!isTable(value) || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const one of Object.values(value)) freeze(one);
  return value;
}

function shelf(data, lost) {
  return new Proxy(freeze(data), {
    get(target, key) {
      if (typeof key === 'string' && !Object.hasOwn(target, key) && !['toJSON', 'then', 'constructor', 'valueOf', 'toString', 'hasOwnProperty'].includes(key)) throw new Error(lost(key));
      return target[key];
    },
  });
}

/** 在表裡找一列：by 那一欄是 value 的，不寫就看第一欄。寫了 column 就只拿那一欄。 */
function lookup(table, value, column, by, engine) {
  if (table === null || typeof table !== 'object') throw new Error('lookup() 的第一個要是資料表，例如 lookup(data.商品, \'繩子\')。');
  const isList = Array.isArray(table);
  const pick = (row) => {
    if (column === undefined) return row;
    if (row === null || typeof row !== 'object' || !Object.hasOwn(row, column)) throw new Error(engine.unknown('欄位', column, Object.keys(row ?? {})));
    return row[column];
  };
  if (!isList && by === undefined) {
    if (Object.hasOwn(table, value)) return pick(table[value]);
    throw new Error(engine.unknown('項目', value, Object.keys(table)));
  }
  const rows = isList ? table : Object.values(table);
  by ??= Object.keys(rows[0] ?? {})[0];
  if (rows.length && !rows.some((row) => row && Object.hasOwn(row, by))) throw new Error(engine.unknown('欄位', by, Object.keys(rows[0] ?? {})));
  const found = rows.find((row) => Object.is(row?.[by], value));
  if (found === undefined) throw new Error(`「${by}」這一欄${engine.unknown('', value, rows.map((row) => String(row?.[by])))}`);
  return pick(found);
}

/** 給視窗的參數要抄一份：同一個物件不能同時放在狀態的兩個地方。 */
function plain(value) {
  if (value === null || typeof value !== 'object') return value;
  const raw = toRaw(value);
  return Array.isArray(raw) ? raw.map(plain) : Object.fromEntries(Object.entries(raw).map(([key, one]) => [key, plain(one)]));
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

/** 模組不能改的：遊戲的身分。改了存檔會認不得。 */
const MOD_CONFIG = ['title', 'start', 'flow', 'undo', 'strict', 'autosave', 'clock', 'layout', 'choice', 'groups', 'controls', 'theme'];

/** 版面裡直接寫的字和提示。標籤和其他屬性不動。 */
function spokenHtml(html, look) {
  return html
    .replace(/>([^<>]*\p{L}[^<>]*)(?=<)/gu, (whole, text) => (look(text) === undefined ? whole : `>${text.replace(text.trim(), () => look(text))}`))
    .replace(/(\s(?:title|aria-label|alt|placeholder)\s*=\s*")([^"]+)(")/gi, (whole, head, text, tail) => (look(text) === undefined ? whole : head + escapeHtml(look(text)) + tail));
}

function storyOf(story, words) {
  if (!story) return [];
  if (typeof story === 'string') return compileNow(story, '模組.kitan', words);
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
