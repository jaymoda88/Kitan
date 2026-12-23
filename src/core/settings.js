/**
 * 玩家的設定。跟著瀏覽器走，不跟著存檔：換一個存檔不會改掉字體大小。
 * 有哪些設定由 builtins 和 game.js 的 settings 一起決定，寫法相同；這裡只管值，不碰畫面。
 */

const TYPES = new Set(['toggle', 'list', 'range', 'header', 'value']);

/** 選項可以寫成 ['輕鬆', '普通']，或 { easy: '輕鬆' }。一律整理成 [[值, 顯示的字], …]。 */
const pairs = (options) => (Array.isArray(options) ? options.map((value) => [value, String(value)]) : Object.entries(options));

/** 檢查一條設定的寫法，補上沒寫的。type 看得出來就可以不寫。 */
export function settingRule(id, def) {
  const fail = (message) => {
    throw new Error(`設定「${id}」${message}`);
  };
  const type = (def.options && def.type === 'value' ? 'list' : def.type) ?? (def.options ? 'list' : def.min !== undefined || def.max !== undefined ? 'range' : typeof def.start === 'boolean' || def.on !== undefined || def.off !== undefined ? 'toggle' : 'value');
  if (!TYPES.has(type)) fail(`的 type 是「${type}」，只能是 ${[...TYPES].join('、')}。`);
  const rule = { label: id, ...def, id, type };
  if (type === 'list') {
    if (!def.options || !pairs(def.options).length) fail('是 list，要有 options，例如 options: [\'輕鬆\', \'普通\']。');
    rule.options = pairs(def.options);
    rule.start = def.start ?? rule.options[0][0];
    if (!rule.options.some(([value]) => value === rule.start)) fail(`的 start 是「${rule.start}」，但 options 裡沒有這個。`);
  } else if (type === 'range') {
    for (const key of ['min', 'max']) if (!Number.isFinite(rule[key])) fail(`是 range，要有 min 和 max。`);
    if (rule.min >= rule.max) fail('的 min 要比 max 小。');
    rule.step ??= rule.max - rule.min > 2 ? 1 : 0.05;
    rule.start ??= rule.max;
  } else if (type === 'toggle') {
    rule.on ??= true;
    rule.off ??= false;
    rule.start ??= rule.off;
  }
  return rule;
}

export class Settings {
  #store;
  #emit;
  #seen = {}; // 給反應式系統認的物件：讀過哪一條，那一條改了就重畫
  #storage = null;

  /** store 用來追蹤誰讀了哪一條；emit 用來通知「設定變了」。單獨使用時都可以不給。 */
  constructor(rules = new Map(), { store = null, emit = () => {} } = {}) {
    this.rules = rules;
    this.values = {};
    this.#store = store;
    this.#emit = emit;
    for (const [id, { type, start }] of rules) if (type !== 'header') this.values[id] = start;
  }

  /**
   * 接上瀏覽器的儲存空間，把上次的設定讀回來。storage 要有 get() 和 set(文字)。
   * starts 是這台裝置該用的預設值，例如玩家在系統裡關掉了動態效果。
   */
  attach(storage, starts = {}) {
    this.#storage = storage;
    for (const [id, value] of Object.entries(starts)) {
      const rule = this.rules.get(id);
      if (rule) rule.start = this.values[id] = value;
    }
    let saved = null;
    try {
      saved = JSON.parse(storage.get());
    } catch {
      // 無痕模式、被停用、內容壞掉：用預設值。
    }
    if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return;
    for (const [id, value] of Object.entries(saved)) if (id !== '__proto__' && this.#kept(id) && this.#fits(id, value)) this.values[id] = value;
  }

  /** 全螢幕這種每次開都要重來的，寫 keep: false 就不會記下來。 */
  #kept(id) {
    return this.rules.get(id)?.keep !== false;
  }

  /** 舊版存下來的、別的版本的值，不合規則就不用。 */
  #fits(id, value) {
    const rule = this.rules.get(id);
    if (!rule) return true;
    if (rule.type === 'header') return false;
    if (rule.type === 'list') return rule.options.some(([one]) => one === value);
    if (rule.type === 'toggle') return value === rule.on || value === rule.off;
    if (rule.type === 'range') return typeof value === 'number' && value >= rule.min && value <= rule.max;
    return true;
  }

  get(id) {
    this.#store?.track(this.#seen, id);
    return this.values[id];
  }

  set(id, value) {
    if (!this.#fits(id, value)) throw new Error(`設定「${id}」不能是 ${JSON.stringify(value)}。`);
    if (Object.is(this.values[id], value)) return;
    this.values[id] = value;
    this.#keep();
    this.#store?.trigger(this.#seen, id);
    this.#emit(id, value, this.rules.get(id));
  }

  /** 回到預設值。不給名稱就是全部。 */
  reset(id) {
    for (const [key, { type, start }] of this.rules) if ((id === undefined || key === id) && type !== 'header') this.set(key, start);
  }

  #keep() {
    try {
      // 只記跟預設不一樣的：以後作者改了預設值，沒動過設定的玩家才會跟著變。
      const own = Object.entries(this.values).filter(([id, value]) => this.#kept(id) && !Object.is(this.rules.get(id)?.start, value));
      this.#storage?.set(JSON.stringify(Object.fromEntries(own)));
    } catch {
      // 存不進去也照樣生效，只是下次要重設。
    }
  }
}
