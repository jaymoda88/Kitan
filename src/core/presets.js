/**
 * UI preset：現成的版面。每一個都切成同樣的六塊，作者可以只換其中幾塊，其他照用。
 *
 *   layout: { preset: '視覺小說', 上: false, 左: '背包', 下: ['對話框.html', 'choices'] }
 *
 * 這裡只把設定組成 HTML 文字，跟 layouts/ 裡自己寫的版面走同一條路，所以檢查工具看得懂。
 * 長相在 style/presets.css。
 */

/** 內建面板放哪一區、排第幾。怎麼畫在 view/app.js。 */
export const BUILTIN_PANELS = {
  place: { region: 'left', order: 10 },
  scene: { region: 'left', order: 20 },
  vitals: { region: 'left', order: 30 },
  tools: { region: 'left', order: 90 },
  stage: { region: 'center', order: 5 },
  log: { region: 'center', order: 10 },
  choices: { region: 'center', order: 20 },
  actor: { region: 'right', order: 10 },
};

/** 是不是面板：內建的、game.js 的 panels，或標了 [面板] 的段落。 */
const panelNames = (E) => [...Object.keys(BUILTIN_PANELS), ...E.panels.keys(), ...E.boards.keys()];

/** 六塊的名稱。劇本的 [面板:左]、版面的 data-region="左" 也認得這些字。 */
const ZONES = new Map([['背景', 'back'], ['上', 'top'], ['左', 'left'], ['中', 'center'], ['右', 'right'], ['下', 'bottom']]);
const REGIONS = new Map([...ZONES, ['中間', 'center'], ['上層', 'overlay']]);
export const ZONE_NAMES = [...ZONES.keys()];
/** 左 → left。自己取的名字照原樣。 */
export const regionOf = (name) => REGIONS.get(name) ?? name;
/** layout 裡不是區塊的欄位。 */
export const LAYOUT_OPTIONS = ['preset', 'columns', 'hide'];

const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const put = (kind, name, more = '') => `<div class="m-put" data-${kind}="${escape(name)}"${more}></div>`;
const panels = (...ids) => ids.map((id) => put('panel', id)).join('');
const region = (id) => put('region', id);
/** 只收作者自己加的面板。內建的在這個 preset 裡另外安排，或是不放。 */
const own = (id) => put('region', id, ' data-own');
const title = '<b class="m-brand" data-bind="@title"></b>';

/** main 是放文字的那一塊；order 是讀的順序；button 是有開關可以收起來的那一塊。 */
export const PRESETS = new Map(
  Object.entries({
    簡潔: {
      id: 'plain',
      main: 'center',
      order: ['back', 'top', 'left', 'center', 'right', 'bottom'],
      zones: { top: own('top'), left: `${title}${panels('place', 'scene', 'vitals')}${own('left')}${panels('tools')}`, center: region('center'), right: `${own('right')}${panels('actor')}`, bottom: own('bottom') },
    },
    三欄: {
      id: 'columns',
      main: 'center',
      order: ['back', 'top', 'left', 'center', 'right', 'bottom'],
      zones: { top: own('top'), left: region('left'), center: region('center'), right: region('right'), bottom: own('bottom') },
    },
    側欄: {
      id: 'sidebar',
      main: 'center',
      order: ['back', 'left', 'top', 'center', 'right', 'bottom'],
      button: 'left',
      zones: { top: own('top'), left: `${title}${panels('place', 'scene', 'vitals')}${own('left')}${panels('actor', 'tools')}`, center: region('center'), right: own('right'), bottom: own('bottom') },
    },
    視覺小說: {
      id: 'novel',
      main: 'bottom',
      scroll: true, // 文字自己捲，選項一直看得到
      order: ['back', 'top', 'left', 'center', 'right', 'bottom'],
      zones: { back: panels('scene'), top: `${panels('place')}${own('top')}${panels('tools')}`, left: `${panels('vitals')}${own('left')}`, center: panels('actor', 'stage'), right: own('right'), bottom: `${panels('log')}${own('center')}${panels('choices')}${own('bottom')}` },
    },
    手機: {
      id: 'phone',
      main: 'center',
      order: ['back', 'top', 'left', 'right', 'center', 'bottom'],
      zones: { top: `${panels('place', 'vitals')}${own('top')}`, left: `${panels('scene')}${own('left')}`, right: `${panels('actor')}${own('right')}`, center: `${panels('stage', 'log')}${own('center')}`, bottom: `${panels('choices')}${own('bottom')}${panels('tools')}` },
    },
    書頁: {
      id: 'book',
      main: 'center',
      order: ['back', 'top', 'left', 'center', 'right', 'bottom'],
      zones: { top: `${title}${own('top')}${panels('tools')}`, left: own('left'), center: region('center'), right: own('right'), bottom: own('bottom') },
    },
  }),
);
/** 沒寫 preset 時用哪一個。只寫了 columns 的，要的是三欄。 */
export const defaultPreset = (given) => (given?.columns ? '三欄' : '簡潔');

/** 中文名或英文代號都行，回傳中文名；沒有就是 null。 */
export const presetName = (name) => (PRESETS.has(name) ? name : ([...PRESETS].find(([, { id }]) => id === name)?.[0] ?? null));

const TAGS = { back: 'div', top: 'header', left: 'aside', center: 'section', right: 'aside', bottom: 'footer' };

/**
 * 把 layout 的設定組成一整頁 HTML。
 * 回傳 { html, parts }，parts 是用到的 layouts/ 檔案：它們是零件，不是一整頁的版面。
 */
export function compose(E, given, fail) {
  const name = presetName(given.preset ?? defaultPreset(given));
  if (!name) fail(`${E.unknown('UI preset', given.preset, PRESETS.keys())}可以用的有 ${[...PRESETS.keys()].join('、')}。`);
  const { id, main, order, button, scroll, zones } = PRESETS.get(name ?? '簡潔');
  const parts = new Set();
  const placed = new Set();

  /** 一塊裡面的一樣東西：面板、段落、layouts/ 裡的檔案，或直接寫 HTML。 */
  const piece = (one, zone) => {
    if (typeof one !== 'string') {
      fail(`版面的「${zone}」要寫面板、段落、.html 檔的名稱，或它們的清單。不要這一塊就寫 false。`);
      return '';
    }
    if (one.includes('<')) return one;
    if (one.endsWith('.html')) {
      const file = one.slice(0, -5);
      const html = E.layouts.get(file);
      if (typeof html === 'string') {
        parts.add(file);
        return html;
      }
      fail(`版面的「${zone}」：${E.unknown('檔案', `layouts/${one}`, [...E.layouts.keys()].map((key) => `layouts/${key}.html`))}`);
      return '';
    }
    if (panelNames(E).includes(one)) return put('panel', one);
    if (E.piece(one)) return put('passage', one);
    fail(`版面的「${zone}」：${E.unknown('面板或段落', one, [...panelNames(E), ...E.passages.keys()])}`);
    return '';
  };

  const custom = {};
  for (const [key, value] of Object.entries(given)) {
    if (LAYOUT_OPTIONS.includes(key)) continue;
    const zone = regionOf(key);
    if (!(zone in TAGS)) fail(`${E.unknown('版面的區塊', key, [...ZONE_NAMES, ...LAYOUT_OPTIONS])}可以用的有 ${ZONE_NAMES.join('、')}。`);
    else if (value === false) custom[zone] = null;
    else if (value !== true) custom[zone] = [value].flat().map((one) => piece(one, key)).join('');
  }
  for (const html of Object.values(custom)) for (const [, one] of (html ?? '').matchAll(/\sdata-panel\s*=\s*["']?([^"'\s>]+)/g)) placed.add(one);

  const body = order.map((zone) => {
    if (custom[zone] === null) return '';
    let html = custom[zone] ?? zones[zone];
    if (html === undefined) return '';
    // 作者把內建面板搬到別塊了，原本的位置就空出來
    if (custom[zone] === undefined) for (const one of placed) html = html.replace(panels(one), '');
    if (scroll) html = html.replace(panels('log'), `<div class="m-scroll">${panels('log')}</div>`);
    const tag = zone === main ? 'main' : TAGS[zone];
    const inner = zone === main ? `<div class="m-column">${html}</div>` : html;
    const toggle = zone === button ? `<button class="m-button m-toggle" data-toggle="${zone}">☰</button>\n` : '';
    return `${toggle}<${tag} class="m-region m-${zone}" data-zone="${zone}"${zone === main ? ' tabindex="-1"' : ''}>${inner}</${tag}>\n`;
  });
  return { html: `<div class="m-preset m-${id}" data-preset="${name ?? '簡潔'}">\n${body.join('')}</div>\n`, parts };
}
