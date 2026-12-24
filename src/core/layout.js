/**
 * 版面：layouts/ 裡的 HTML。這裡只讀文字、不碰畫面，所以檢查工具也能用。
 *
 *   data-panel="log"      這裡放哪一塊面板
 *   data-region="left"    這裡放指定要在 left 的所有面板
 *   data-passage="背包"    這裡放劇本裡的這一段，跟著數值更新
 *   data-bind="體力"       印出狀態，數值一變就更新
 *   data-action="saves"   按下去開存檔、設定、回上一步、接著玩、重新開始，或做一件 actions 裡的事
 *   data-goto="背包"       按下去到某個段落
 *   data-toggle="左"      按下去收起或打開 data-zone="左" 那一塊
 */

import { BUILTIN_PANELS, PRESETS, compose, presetName, regionOf } from './presets.js';

export { BUILTIN_PANELS };

export const BUILTIN_ACTIONS = ['saves', 'settings', 'back', 'forward', 'fullscreen', 'mute', 'continue', 'restart', 'auto', 'skip'];

/** 內建的視窗。寫一段同名的段落，或 game.js 的 dialogs，就能換掉。 */
export const BUILTIN_DIALOGS = ['saves', 'settings'];

/** data-bind 除了狀態，還可以印這些。 */
export const BINDINGS = {
  '@title': (E) => E.title,
  '@place': (E) => E.scenes.get(E.S._scene)?.name ?? '',
  '@passage': (E) => E.S._passage ?? '',
  '@clock': (E) => (E.config.clock ? E.clock.text : ''),
  '@day': (E) => (E.config.clock ? E.clock.day : ''),
};

/** 不管哪個版面都有的區：蓋在整個畫面上。 */
export const OVERLAY = 'overlay';

const made = new WeakMap(); // 引擎 → 組好的版面

/** 有沒有這個版面：layouts/ 裡的檔案、game.js 的 layouts，或 preset 的名稱。 */
export const hasLayout = (E, name) => name === 'default' || E.layouts.has(name) || presetName(name) !== null;

/**
 * 一個版面的 HTML。layouts/ 裡的檔案照原樣；用 preset 的當場組出來。
 * @layout 手機 這樣直接寫 preset 的名稱時，game.js 的 layout 換掉的那幾塊照樣有效。
 */
export function layoutOf(E, name = 'default', fail = null) {
  const given = E.layouts.get(name);
  if (typeof given === 'string') return { html: given, parts: new Set() };
  const base = E.config.layout ?? {};
  const def = given ?? (name !== 'default' && presetName(name) ? { ...base, preset: name } : base);
  if (fail) return compose(E, def, fail);
  if (!made.has(E)) made.set(E, new Map());
  const known = made.get(E).get(name);
  if (known && known.def === given) return known;
  const one = { def: given, ...compose(E, def, (text) => E.warn(text)) };
  made.get(E).set(name, one);
  return one;
}

/** 全部的版面：名稱 → HTML。被別人拿去當零件的檔案不算。 */
export function allLayouts(E) {
  const list = ['default', ...[...E.layouts.keys()].filter((name) => name !== 'default')].map((name) => [name, layoutOf(E, name)]);
  const parts = new Set(list.flatMap(([, one]) => [...one.parts]));
  if (typeof E.config.choice === 'string' && E.config.choice.endsWith('.html')) parts.add(E.config.choice.slice(0, -5));
  return new Map(list.filter(([name]) => !parts.has(name)).map(([name, { html }]) => [name, html]));
}

/** 現在用的版面裡有哪些 data-…。 */
export function currentLayout(E) {
  const name = E.S._layout ?? 'default';
  const { html } = layoutOf(E, hasLayout(E, name) ? name : 'default');
  if (!parsed.has(html)) parsed.set(html, readLayout(html));
  return parsed.get(html);
}
const parsed = new Map();

export const PRESET_NAMES = [...PRESETS.keys()];

/** 找出版面裡用到的 data-…，附上行號。 */
export function readLayout(html) {
  const found = { panel: [], region: [], passage: [], bind: [], action: [], goto: [], toggle: [] };
  const text = html.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const { 0: whole, 1: attrs, index } of text.matchAll(/<[a-z][\w-]*((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    for (const match of attrs.matchAll(/\sdata-(panel|region|passage|bind|action|goto|toggle)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const at = index + whole.indexOf(attrs) + match.index + 1;
      const name = (match[2] ?? match[3] ?? match[4]).trim();
      found[match[1]].push({ name: match[1] === 'region' ? regionOf(name) : name, own: / data-own\b/.test(attrs), line: text.slice(0, at).split('\n').length });
    }
  }
  return found;
}

/** 這個版面裡，某塊面板有沒有地方放。 */
export const holds = (layout, id, region) => region === OVERLAY || [...layout.panel, ...layout.passage].some((one) => one.name === id) || layout.region.some((one) => one.name === region && !(one.own && id in BUILTIN_PANELS));

/** data-bind 指的是不是真的有的東西。寫 $體力 或 體力 都行。 */
export const bindName = (name) => name.replace(/^\$/, '');
