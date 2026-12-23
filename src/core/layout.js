/**
 * 版面：layouts/ 裡的 HTML。這裡只讀文字、不碰畫面，所以檢查工具也能用。
 *
 *   data-panel="log"      這裡放哪一塊面板
 *   data-region="left"    這裡放指定要在 left 的所有面板
 *   data-passage="背包"    這裡放劇本裡的這一段，跟著數值更新
 *   data-bind="體力"       印出狀態，數值一變就更新
 *   data-action="saves"   按下去開存檔、設定、回上一步、接著玩、重新開始，或做一件 actions 裡的事
 *   data-goto="背包"       按下去到某個段落
 */

/** 內建面板放哪一區、排第幾。怎麼畫在 view/app.js。 */
export const BUILTIN_PANELS = {
  place: { region: 'left', order: 10 },
  scene: { region: 'left', order: 20 },
  vitals: { region: 'left', order: 30 },
  tools: { region: 'left', order: 90 },
  log: { region: 'center', order: 10 },
  choices: { region: 'center', order: 20 },
  actor: { region: 'right', order: 10 },
};

export const BUILTIN_ACTIONS = ['saves', 'settings', 'back', 'forward', 'fullscreen', 'continue', 'restart'];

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

/** 沒有寫 layouts/default.html 時用的三欄。 */
export const DEFAULT_LAYOUT = `<div class="m-columns">
<aside class="m-region m-left" data-region="left"></aside>
<main class="m-region m-center" tabindex="-1"><div class="m-column" data-region="center"></div></main>
<aside class="m-region m-right" data-region="right"></aside>
</div>`;

/** 不管哪個版面都有的區：蓋在整個畫面上。 */
export const OVERLAY = 'overlay';

/** 現在用的版面裡有哪些 data-…。 */
export function currentLayout(E) {
  const html = E.layouts.get(E.S._layout ?? 'default') ?? E.layouts.get('default') ?? DEFAULT_LAYOUT;
  if (!parsed.has(html)) parsed.set(html, readLayout(html));
  return parsed.get(html);
}
const parsed = new Map();

/** 找出版面裡用到的 data-…，附上行號。 */
export function readLayout(html) {
  const found = { panel: [], region: [], passage: [], bind: [], action: [], goto: [] };
  const text = html.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const { 0: whole, 1: attrs, index } of text.matchAll(/<[a-z][\w-]*((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    for (const match of attrs.matchAll(/\sdata-(panel|region|passage|bind|action|goto)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const at = index + whole.indexOf(attrs) + match.index + 1;
      found[match[1]].push({ name: (match[2] ?? match[3] ?? match[4]).trim(), line: text.slice(0, at).split('\n').length });
    }
  }
  return found;
}

/** 這個版面裡，某塊面板有沒有地方放。 */
export const holds = (layout, id, region) => region === OVERLAY || [...layout.panel, ...layout.passage].some((one) => one.name === id) || layout.region.some((one) => one.name === region);

/** data-bind 指的是不是真的有的東西。寫 $體力 或 體力 都行。 */
export const bindName = (name) => name.replace(/^\$/, '');
