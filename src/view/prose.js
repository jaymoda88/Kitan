import { renderLive } from '../core/output.js';
import { draw } from './draw.js';
import { scrollerOf, viewTop } from './layout.js';
import { currentLayout } from '../core/layout.js';
import { toRaw } from '../core/store.js';
import { wireInputs } from './inputs.js';
import { Painted, within } from './patch.js';
import { TEXT_FX } from './text-fx.js';

/** 文字區。每段文字印出來之後就定稿；只有 {live:} 與 @live 會跟著數值更新。 */
export function logPanel(el, api) {
  const { E, S, effect, on } = api;
  el.classList.add('m-log');
  el.setAttribute('role', 'log');
  el.setAttribute('aria-live', 'polite');
  const shown = new Map(); // 紀錄本體 → { node, scope, html, painted }
  const leaving = new Set(); // 正在播離場動畫的
  let ticking = null; // 這一步是計時器在哪一段觸發的
  on('turn:before', ({ input }) => void (ticking = input.type === 'timer' ? input.from : null));
  const whole = (entry) => (entry.label ? `<p class="m-echo">${entry.label}</p>` : '') + entry.html;

  // {+ 選項}：把按鈕放進文字裡的洞。即時區塊重畫後可能多出新的洞，它會發 mise:holes 通知。
  let holes = null;
  const watchHoles = () => {
    holes?.dispose();
    holes = api.child();
    holes.effect(() => {
      void S._turn;
      for (const entry of S._log) void entry.html;
      if (!el.querySelector('.m-hole')) return;
      const placed = new Map(E.menu().filter((item) => item.place).map((item) => [item.place, item]));
      for (const hole of el.querySelectorAll('.m-hole')) if (!hole.closest('.m-reveal > [hidden]')) fillHole(E, hole, placed.get(hole.dataset.hole));
    });
  };
  el.addEventListener('mise:holes', (event) => {
    event.stopPropagation();
    E.store.untracked(watchHoles);
  });

  /** 收掉一段。style.css 有寫 .m-entry.is-leaving 的動畫就播完再收，沒有就馬上收。 */
  function leave({ node, scope }) {
    const before = new Set(node.getAnimations());
    node.classList.add('is-leaving');
    node.inert = true;
    const last = node.getAnimations().filter((one) => !before.has(one));
    const drop = () => {
      leaving.delete(drop);
      scope.dispose();
      node.remove();
    };
    if (!last.length) return drop();
    leaving.add(drop);
    return Promise.allSettled(last.map((one) => one.finished)).then(() => leaving.has(drop) && drop());
  }

  effect(() => {
    const entries = [...S._log].map((entry) => (void entry.html, toRaw(entry))); // @replace 會改已經印出來的，所以也要看著
    const turn = S._turn;
    // 以最後一段文字為準：換衣服這種沒有文字的動作，不該讓眼前的文字變暗。
    const latest = S._log.at(-1)?.turn ?? turn;
    for (const [entry, item] of shown) {
      if (entries.includes(entry)) continue;
      shown.delete(entry);
      leave(item);
    }
    let fresh = null;
    for (const entry of entries) {
      let item = shown.get(entry);
      if (!item) {
        const node = document.createElement('section');
        node.className = 'm-entry';
        node.dataset.from = entry.passage; // 離場動畫、個別段落的樣式要認得它是哪一段
        item = { node, scope: api.child(), html: entry.html, painted: new Painted(node, draw(E, whole(entry))) };
        shown.set(entry, item);
        el.append(node);
        fresh ??= node;
        E.store.untracked(() => {
          hydrate(node, item.scope, () => entry.passage === S._passage);
          E.emit('render', { el: node, passage: entry.passage, cleanup: item.scope.cleanup });
        });
      } else if (item.html !== entry.html) {
        item.html = entry.html;
        E.store.untracked(() => repaint(item, entry));
      }
      item.node.classList.toggle('is-old', entry.turn < latest);
      // 已經離開的段落，裡面的連結不能再按。
      markLinks(E, item.node, entry.passage === S._passage);
    }
    // 開場不捲，讓人先看到場景；計時器在同一段裡印的字也不捲，玩家可能還在讀前面
    if (fresh && turn > 1 && !(ticking && fresh.dataset.from === ticking)) requestAnimationFrame(() => scrollTo(fresh));
    ticking = null;
  });
  watchHoles();

  /** 已經印出來的文字被改了：只換有變的地方。 */
  function repaint({ scope, painted }, entry) {
    const focus = document.activeElement;
    const changes = painted.update(draw(E, whole(entry)));
    for (const gone of changes.removed) release(gone);
    const parts = new Set();
    for (const come of changes.added) {
      hydrate(come, scope, () => entry.passage === S._passage);
      parts.add((come.nodeType === Node.ELEMENT_NODE ? come : come.parentElement).closest('.m-part, .m-revealed') ?? come);
    }
    for (const part of parts) {
      if (part.nodeType !== Node.ELEMENT_NODE) continue;
      part.classList.remove('is-fresh');
      void part.offsetWidth;
      part.classList.add('is-fresh');
      E.emit('render', { el: part, passage: entry.passage, cleanup: scope.cleanup });
    }
    // 剛按的按鈕被換掉了：焦點留在原地，用鍵盤的人才不會被丟回最上面
    if (focus && focus !== document.body && !focus.isConnected) {
      const [next] = parts;
      if (next?.nodeType !== Node.ELEMENT_NODE) return;
      next.tabIndex = -1;
      next.focus({ preventScroll: true });
    }
  }

  const follow = (event) => {
    const button = event.target.closest('.m-reveal > button, .m-hole > button');
    if (button && !button.disabled) {
      if (button.dataset.id) E.choose(button.dataset.id);
      else E.reveal(button.parentElement.dataset.reveal);
      return;
    }
    const link = event.target.closest('[data-goto]');
    if (!link || link.disabled || link.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    if (link.dataset.act) E.choose(link.dataset.act);
    else E.go(link.dataset.goto);
  };
  el.addEventListener('click', follow);
  // <button> 自己會把 Enter 變成點擊，其他標籤要幫忙。
  el.addEventListener('keydown', (event) => event.key === 'Enter' && event.target.matches('[data-goto]:not(button, a[href])') && follow(event));
  // 作者把輸入框包在 <form> 裡時，按 Enter 不能讓整頁重新載入
  el.addEventListener('submit', (event) => event.preventDefault());
  on('refresh', () => {
    for (const drop of [...leaving]) drop();
    for (const { node, scope } of shown.values()) {
      scope.dispose();
      node.remove();
    }
    shown.clear();
  });
}

/** 捲到新文字的開頭，而不是最底：玩家要從第一行讀起。 */
function scrollTo(node) {
  if (!node.isConnected) return;
  const scroller = scrollerOf(node);
  const top = node.getBoundingClientRect().top - viewTop(scroller) + scroller.scrollTop;
  scroller.scrollTo({ top: Math.max(0, top - 24), behavior: document.documentElement.dataset.motion === 'full' ? 'smooth' : 'auto' });
}

/** 連結的狀態，給 style.css 用：去過的、指到不存在段落的、已經離開不能按的。 */
function markLinks(E, root, active) {
  for (const button of within(root, '.m-reveal > button')) button.disabled = !active;
  for (const link of within(root, '[data-goto]')) {
    const { goto: target } = link.dataset;
    if (link.localName === 'button') link.disabled = !active;
    else {
      link.setAttribute('role', 'link');
      link.setAttribute('aria-disabled', String(!active));
      if (active) link.setAttribute('tabindex', '0');
      else link.removeAttribute('tabindex');
    }
    link.classList.toggle('is-visited', Boolean(E.S._visits[target]));
    link.classList.toggle('is-broken', target !== '@return' && !E.passages.has(target));
  }
}

/** 掛一個面板或元件。同步或非同步出錯都只影響它自己，並讓玩家看到通知。 */
export function attach(E, scope, where, run) {
  const fail = (error) => {
    if (scope.signal.aborted) return; // 已經收掉的元件，遲來的錯誤不用管
    scope.dispose();
    E.fault(error, where);
  };
  try {
    Promise.resolve(run()).catch(fail);
  } catch (error) {
    fail(error);
  }
}

/**
 * 讓靜態 HTML 裡的佔位復活：即時區塊、掛載元件、文字特效。讀檔後也走同一條路。
 * current 說明這段文字是不是還在目前的段落；離開之後，即時區塊就停在最後的樣子。
 */
export function hydrate(root, api, current = () => true) {
  const { E } = api;
  markLinks(E, root, current());
  /** 每個元件一份自己的 scope，換掉那一塊時才收得乾淨。 */
  const own = (node) => {
    const scope = api.child();
    owners.set(node, scope);
    return scope;
  };
  const hidden = (node) => node.closest('.m-reveal > [hidden]') !== null; // 還沒點開的，點開時才接

  for (const node of within(root, '.m-live')) {
    if (hidden(node)) continue;
    const scope = own(node);
    // 記住自己上次寫了什麼。不能拿畫面上的 HTML 來比：元件會改它，瀏覽器也會改寫跳脫字元。
    let shown = null;
    let painted = null;
    scope.effect(() => {
      const active = current();
      if (!active && shown !== null) return;
      let html = null;
      try {
        html = renderLive(E, node.dataset);
      } catch (error) {
        if (active) throw error; // 讀檔後補畫舊段落時，它的 _變數 已經不在了，算不出來不用管
      }
      if (html === null || html === shown) return;
      shown = html;
      const next = draw(E, html, node);
      let changes = { added: [...next.childNodes], removed: [] };
      if (painted) changes = painted.update(next);
      else painted = new Painted(node, next);
      E.store.untracked(() => {
        for (const gone of changes.removed) release(gone);
        for (const come of changes.added) hydrate(come, scope, current);
        if (html.includes(' data-hole="')) node.dispatchEvent(new CustomEvent('mise:holes', { bubbles: true }));
      });
    });
  }

  wireInputs(root, own, current);

  for (const node of within(root, '.m-mount')) {
    const { mount: name } = node.dataset;
    const mount = E.mounts.get(name);
    if (!mount || node.dataset.ready || hidden(node)) continue;
    node.dataset.ready = '1';
    const scope = own(node);
    attach(E, scope, `元件「${name}」`, () => mount(node, { ...scope, props: JSON.parse(node.dataset.props || '{}') }));
  }

  for (const node of within(root, '.m-fx')) {
    const { fx: name } = node.dataset;
    const fx = E.textFx.get(name) ?? TEXT_FX[name];
    if (!fx) E.warn(E.unknown('文字特效', name, [...E.textFx.keys(), ...Object.keys(TEXT_FX)]));
    else if (!node.dataset.ready && !hidden(node)) {
      node.dataset.ready = '1';
      const scope = own(node);
      attach(E, scope, `文字特效「${name}」`, () => fx(node, { ...scope, props: JSON.parse(node.dataset.props || '{}') }));
    }
  }
}

const owners = new WeakMap(); // 畫面上的元件 → 它的 scope

/** 這一塊要拿掉了：裡面的元件一起收。 */
function release(root) {
  for (const node of within(root, '.m-live, .m-mount, .m-fx, [data-input]')) owners.get(node)?.dispose();
}

const holeText = new WeakMap(); // 洞 → 原本的字、現在畫的是什麼

/** 把選項畫進文字裡的洞。沒有這個選項時（條件不符、用過了），留著原本的字。 */
function fillHole(E, hole, item) {
  if (!holeText.has(hole)) holeText.set(hole, { label: hole.innerHTML });
  const { label, sign: before } = holeText.get(hole);
  const sign = item ? JSON.stringify([item.id, item.label, item.locked, item.costs, item.hint]) : '';
  if (before === sign) return; // 沒變就不動，焦點和動畫才不會斷
  holeText.set(hole, { label, sign });
  const focused = hole.contains(document.activeElement);
  hole.classList.toggle('is-locked', Boolean(item?.locked));
  hole.classList.toggle('is-empty', !item);
  if (!item) return void (hole.innerHTML = label);
  const button = make('button', 'm-inline');
  button.type = 'button';
  button.dataset.id = item.id;
  button.disabled = Boolean(item.locked);
  button.append(draw(E, item.label));
  const about = [...item.costs, item.hint].filter(Boolean).map((html) => draw(E, html).textContent).join('　');
  if (about) button.title = about;
  hole.replaceChildren(button);
  if (item.locked) {
    const why = make('span', 'm-locked-why');
    why.append(draw(E, item.locked.join('；')));
    hole.append(' ', why);
  }
  if (focused) button.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------

/** 選項區：依群組排列，鎖住的說明原因，數字鍵可以直接選。 */
export function choicesPanel(el, api) {
  const { E, S, effect, cleanup } = api;
  el.classList.add('m-choices');
  let keyed = [];

  effect(() => {
    void S._turn;
    const focused = el.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const groups = new Map();
    const placed = new Set(currentLayout(E).action.map(({ name }) => `action:${name}`));
    for (const item of E.menu()) {
      if (item.placed || placed.has(item.id)) continue; // 已經在文字裡，或做成版面按鈕了
      if (!groups.has(item.group)) groups.set(item.group, []);
      groups.get(item.group).push(item);
    }
    const settings = E.config.groups ?? {};
    const order = [...groups].sort((a, b) => (settings[a[0]]?.order ?? 0) - (settings[b[0]]?.order ?? 0));

    keyed = [];
    el.replaceChildren(
      ...order.map(([name, items]) => {
        const group = make('section', `m-group${settings[name]?.compact ? ' is-compact' : ''}`);
        if (name) group.append(make('h2', 'm-group-name', name));
        const list = make('div', 'm-group-list');
        const locked = new Map();
        for (const item of items) {
          if (!item.locked) {
            list.append(button(item, keyed.push(item.id)));
            continue;
          }
          const reason = item.locked.join('；');
          if (!locked.has(reason)) locked.set(reason, []);
          locked.get(reason).push(item);
        }
        group.append(list);
        // 原因相同的合成一行，不會同一句話洗版。
        for (const [reason, same] of locked) {
          const row = make('div', 'm-locked');
          const names = make('span', 'm-locked-names');
          names.append(draw(E, same.map((item) => `<span>${item.label}</span>`).join('')));
          const why = make('span', 'm-locked-why');
          why.append(draw(E, reason));
          row.append(names, why);
          group.append(row);
        }
        return group;
      }),
    );
    if (focused) (el.querySelector(`[data-id="${CSS.escape(focused)}"]`) ?? el.querySelector('button'))?.focus({ preventScroll: true });
  });

  function button(item, number) {
    const node = make('button', 'm-choice');
    node.type = 'button';
    node.dataset.id = item.id;
    const key = number <= 9 ? `<kbd aria-hidden="true">${number}</kbd>` : '<kbd aria-hidden="true"></kbd>';
    const costs = item.costs.length ? `<span class="m-cost">${item.costs.join('　')}</span>` : '';
    const hint = item.hint ? `<span class="m-hint">${item.hint}</span>` : '';
    node.append(draw(E, `${key}<span class="m-label">${item.label}</span>${costs}${hint}`));
    return node;
  }

  el.addEventListener('click', (event) => {
    const node = event.target.closest('.m-choice');
    if (node) E.choose(node.dataset.id);
  });
  const onKey = (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (isTyping(event)) return;
    const id = keyed[Number(event.key) - 1];
    if (id && /^[1-9]$/.test(event.key)) E.choose(id);
  };
  document.addEventListener('keydown', onKey);
  cleanup(() => document.removeEventListener('keydown', onKey));
}

/** 玩家是不是正在打字。Shadow DOM 裡的輸入框要從 composedPath 才看得到。 */
export const isTyping = (event) => Boolean(event.composedPath()[0]?.closest?.('input, textarea, select, [contenteditable]'));

export function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
