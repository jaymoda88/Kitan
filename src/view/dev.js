/**
 * 開發工具，只有 kitan dev 會載入。
 * 按 ` 開關面板：找變數、釘住變數、改數值、前後走、跳段落、看警告。
 * 畫面上標了 ! 或 ? 的地方、錯誤訊息，點下去看劇本原文是哪一行。
 */

import { button, isTyping, make } from './prose.js';
import { makeWindow } from './windows.js';

const PLACE = /^(.+\.(?:kitan|mise|md)):(\d+)/;

export function devPanel(app, api) {
  const { E, S, effect, notify, signal } = api;
  const box = make('aside', 'm-dev');
  box.hidden = true;
  const toggle = () => {
    box.hidden = !box.hidden;
    E.store.trigger(box, 'open');
  };
  /** 面板關著的時候不用算。 */
  const shown = () => {
    E.store.track(box, 'open');
    return !box.hidden;
  };

  const jump = make('select');
  jump.append(new Option('跳到段落…', ''), ...[...E.passages.keys()].map((name) => new Option(name)));
  jump.addEventListener('change', () => {
    if (jump.value) E.go(jump.value);
    jump.value = '';
  });
  const map = make('a', 'm-button', '段落地圖');
  Object.assign(map, { href: '/map', target: 'kitan-map' });
  const back = button('← 上一步', () => E.back());
  const forward = button('下一步 →', () => E.forward());
  const bar = make('div', 'm-row');
  bar.append(back, forward, jump, map);

  const info = make('p', 'm-note');
  const steps = make('div', 'm-dev-steps');
  const changes = make('ul', 'm-dev-changes');
  const warnings = make('ul', 'm-dev-warnings');
  const search = make('input');
  Object.assign(search, { type: 'search', placeholder: '找變數：名稱或內容' });
  const list = make('div', 'm-dev-state');
  const watch = make('div', 'm-dev-watch');
  const fold = (title, inside, open) => {
    const node = make('details');
    node.open = open;
    node.append(make('summary', '', title), inside);
    return node;
  };
  box.append(bar, info, warnings, fold('每一步', steps, false), fold('這一步改了什麼', changes, false), search, list);
  app.append(box, watch);

  effect(() => {
    void S._turn;
    back.disabled = !E.canBack;
    forward.disabled = !E.canForward;
  });
  effect(() => {
    if (!shown()) return;
    info.textContent = `第 ${S._turn} 步・段落 ${S._passage}・可退 ${E.store.steps}・可往前 ${E.store.ahead}`;
    warnings.replaceChildren(...E.warnings.map((text) => mark(make('li', '', text), text)));
    steps.replaceChildren(
      ...E.history().map(({ at, turn, label, passage }) => {
        const node = button(`${turn}　${label ? `${plain(label)} → ` : ''}${passage}`, () => at && E.jump(at), at > 0 ? 'is-ahead' : '');
        if (!at) node.setAttribute('aria-current', 'step');
        return node;
      }),
    );
    steps.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    changes.replaceChildren(...E.store.changes.filter(({ path }) => !path.startsWith('_')).map(({ path, old, now }) => make('li', '', `${path}：${brief(old)} → ${brief(now)}`)));
  });

  // 變數一個一列。釘住的排在最前面，面板關著時也會浮在角落。
  const key = `kitan:dev:pins:${E.config.id}`;
  const pins = new Set(JSON.parse(localStorage.getItem(key) ?? '[]'));
  const rows = new Map();
  const pin = (name) => {
    if (!pins.delete(name)) pins.add(name);
    localStorage.setItem(key, JSON.stringify([...pins]));
    E.store.trigger(pins, 'all');
  };
  effect(() => {
    for (const name of Object.keys(S)) if (!rows.has(name)) E.store.untracked(() => addRow(name)); // 變數不用宣告，玩到一半也會多出新的
  });
  function addRow(name) {
    const input = make('textarea');
    input.rows = 1;
    input.spellcheck = false;
    input.setAttribute('aria-label', name);
    const row = make('div', `m-dev-row${name.startsWith('_') ? ' is-inner' : ''}`); // 引擎自己的排在後面
    const star = button('★', () => pin(name), 'm-dev-pin');
    star.title = '釘住：面板關著也看得到';
    row.append(star, make('span', '', name), input);
    list.append(row);
    rows.set(name, { row, input });
    effect(() => {
      if (!shown()) return;
      const text = JSON.stringify(S[name]) ?? '';
      if (document.activeElement !== input) input.value = text;
      if (!CSS.supports('field-sizing', 'content')) input.rows = Math.min(6, Math.ceil(text.length / 36) || 1); // Firefox 的輸入框不會自己長高
      sift();
    });
    effect(() => {
      E.store.track(pins, 'all');
      row.classList.toggle('is-pinned', pins.has(name));
      star.setAttribute('aria-pressed', String(pins.has(name)));
    });
    input.addEventListener('change', () => {
      try {
        S[name] = JSON.parse(input.value);
      } catch (error) {
        notify(error.message, true);
      }
    });
  }
  /** 名稱或內容有這幾個字的才留著。 */
  function sift() {
    const word = search.value.trim().toLowerCase();
    for (const [name, { row, input }] of rows) row.hidden = Boolean(word) && !`${name}\n${input.value}`.toLowerCase().includes(word);
  }
  search.addEventListener('input', sift);
  effect(() => {
    E.store.track(pins, 'all');
    const lines = [...pins].filter((name) => name in S).map((name) => `${name}　${brief(S[name])}`);
    watch.hidden = shown() || !lines.length;
    watch.replaceChildren(...lines.map((line) => make('div', '', line)));
  });

  // 出錯的地方 → 劇本原文
  function mark(node, text) {
    if (PLACE.test(text)) node.dataset.at = text;
    return node;
  }
  app.addEventListener('click', (event) => {
    const node = event.target.closest('.m-flag, [data-at]');
    const [, file, line] = PLACE.exec(node?.dataset.at ?? '') ?? [];
    if (file) showSource(file, Number(line), node.title);
  });
  async function showSource(file, line, why) {
    const reply = await fetch(`/source/${encodeURIComponent(file)}`).catch(() => null);
    if (!reply?.ok) return notify(`打不開 ${file}。`, true);
    const text = await reply.text();
    const win = makeWindow(app, E.t, { title: `${file}:${line}`, onClose: () => win.close() });
    if (why) win.body.append(make('p', 'm-warning', why));
    const lines = make('ol', 'm-source');
    lines.append(...text.split('\n').map((one, i) => make('li', i + 1 === line ? 'is-here' : '', one || ' ')));
    win.body.append(lines);
    win.show();
    lines.querySelector('.is-here')?.scrollIntoView({ block: 'center' });
    return undefined;
  }

  // 段落地圖點了哪一段，就跳過去（見 tools/map.js）
  const channel = new BroadcastChannel('kitan-dev');
  channel.addEventListener('message', ({ data }) => {
    if (!data.go || !E.passages.has(data.go)) return;
    E.go(data.go);
    channel.postMessage({ went: data.go });
  }, { signal });
  document.addEventListener('keydown', (event) => event.key === '`' && !isTyping(event) && toggle(), { signal });
}

const plain = (html) => html.replace(/<[^>]*>/g, '');
const brief = (value) => {
  const text = JSON.stringify(value) ?? '沒有';
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
};
