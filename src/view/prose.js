import { dialogOf, isCurrent, renderLive } from '../core/output.js';
import { onlyInScene } from './areas.js';
import { draw } from './draw.js';
import { isStill, scrollerOf, sideScroller, stuckTop, viewTop, waiting } from './layout.js';
import { BUILTIN_DIALOGS, currentLayout } from '../core/layout.js';
import { toRaw } from '../core/store.js';
import { wireInputs } from './inputs.js';
import { Painted, within } from './patch.js';
import { TEXT_FX } from './text-fx.js';

/** 目前焦點在哪，Shadow DOM 裡的也找得到。 */
export function focused() {
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at === document.body ? null : at;
}

/** 放進頂層，開著視窗時才不會被蓋住。舊瀏覽器沒有這個功能，就只是照樣式擺著。 */
export function float(node) {
  if (!node.showPopover) return false;
  if (node.matches(':popover-open')) node.hidePopover();
  node.showPopover();
  return true;
}

/** 主要的文字區。已經離開的段落還看得到，但不能再按。 */
export function logPanel(el, api) {
  const { S } = api;
  pages(el, api, { entries: () => S._log, live: (entry) => isCurrent(S, entry), stage: null });
  // 直排時滑鼠滾輪往下＝往後讀
  el.addEventListener('wheel', (event) => {
    const mode = getComputedStyle(el).writingMode;
    if (!mode.startsWith('vertical') || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const box = sideScroller(el.lastElementChild ?? el);
    const before = box.scrollLeft;
    box.scrollLeft += mode === 'vertical-lr' ? event.deltaY : -event.deltaY;
    if (box.scrollLeft !== before) event.preventDefault();
  }, { passive: false, signal: api.signal });
}

/**
 * 一段一段往下接的文字：主要的文字區和視窗都是。印出來之後就定稿，只有 {live:} 與 @live 會跟著數值更新。
 * entries 是要顯示哪些，live 說明那一段還能不能操作，stage 是裡面的按鈕算在哪裡（見 Engine.menu）。
 */
export function pages(el, api, { entries: read, live, stage }) {
  const { E, S, effect, on } = api;
  const main = stage === null;
  el.classList.add('m-log');
  el.setAttribute('role', 'log');
  el.setAttribute('aria-live', 'polite');
  const shown = new Map(); // 紀錄本體 → { node, scope, html, painted }
  const leaving = new Set(); // 正在播離場動畫的
  let ticking = null; // 這一步是計時器在哪一段觸發的
  on('turn:before', ({ input }) => void (ticking = input.type === 'timer' ? input.from : null));
  const whole = (entry) => (entry.label ? `<p class="m-echo">${entry.label}</p>` : '') + entry.html;

  // {+ 選項}：把按鈕放進文字裡的洞。即時區塊重畫後可能多出新的洞，它會發 kitan:holes 通知。
  let holes = null;
  const watchHoles = () => {
    holes?.dispose();
    holes = api.child();
    holes.effect(() => {
      void S._turn;
      for (const entry of read()) void entry.html;
      if (!el.querySelector('.m-hole')) return;
      const placed = new Map(E.menu(stage).filter((item) => item.place).map((item) => [item.place, item]));
      for (const [entry, { node }] of shown) {
        const usable = live(entry); // 走回同一段時，上一次印的那些不能再按
        for (const hole of node.querySelectorAll('.m-hole')) if (!hole.closest('.m-reveal > [hidden]')) fillHole(E, hole, usable ? placed.get(hole.dataset.hole) : null);
      }
    });
  };
  el.addEventListener('kitan:holes', (event) => {
    event.stopPropagation();
    E.store.untracked(watchHoles);
  });

  /** 收掉一段。style.css 有寫 .m-entry.is-leaving 的動畫，或 leave 事件有交出要等的東西，就等完再收；沒有就馬上收。 */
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
    const waits = E.store.untracked(() => waiting(E, 'leave', { el: node, passage: node.dataset.from }));
    if (!last.length && !waits) return drop();
    leaving.add(drop);
    return Promise.allSettled([waits, ...last.map((one) => one.finished)]).then(() => leaving.has(drop) && drop());
  }

  let first = true;
  effect(() => {
    const entries = [...read()].map((entry) => (void entry.html, toRaw(entry))); // @replace 會改已經印出來的，所以也要看著
    const turn = S._turn;
    // 以最後一段文字為準：換衣服這種沒有文字的動作，不該讓眼前的文字變暗。
    const latest = entries.at(-1)?.turn ?? turn;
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
          hydrate(node, item.scope, () => live(entry));
          E.emit('render', { el: node, passage: entry.passage, cleanup: item.scope.cleanup });
        });
      } else if (item.html !== entry.html) {
        item.html = entry.html;
        E.store.untracked(() => repaint(item, entry));
      }
      item.node.classList.toggle('is-old', main && entry.turn < latest);
      // 已經離開的段落，裡面的連結不能再按。
      markLinks(E, item.node, live(entry));
    }
    // 開場不捲，讓人先看到場景；計時器在同一段裡印的字也不捲，玩家可能還在讀前面
    if (fresh && (main ? turn > 1 : !first) && !(ticking && fresh.dataset.from === ticking)) requestAnimationFrame(() => scrollTo(fresh));
    ticking = null;
    first = false;
  });
  watchHoles();

  /** 已經印出來的文字被改了：只換有變的地方。 */
  function repaint({ scope, painted }, entry) {
    const focus = focused();
    const changes = painted.update(draw(E, whole(entry)));
    for (const gone of changes.removed) release(gone);
    const parts = new Set();
    for (const come of changes.added) {
      hydrate(come, scope, () => live(entry));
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
    if (focus && !focus.isConnected) {
      const [next] = parts;
      if (next?.nodeType !== Node.ELEMENT_NODE) return;
      next.tabIndex = -1;
      next.focus({ preventScroll: true });
    }
  }

  listen(el, E, stage);
  on('refresh', () => {
    for (const drop of [...leaving]) drop();
    for (const { node, scope } of shown.values()) {
      scope.dispose();
      node.remove();
    }
    shown.clear();
  });
}

/** 文字裡的按鈕和連結按下去。stage 說明這些字在哪裡，同名的選項才不會按到別處的。 */
function listen(el, E, stage) {
  const follow = (event) => {
    const button = event.target.closest('.m-reveal > button, .m-hole > button');
    if (button && !button.disabled) {
      if (button.dataset.id) E.choose(button.dataset.id, stage);
      else E.reveal(button.parentElement.dataset.reveal);
      return;
    }
    const link = event.target.closest('[data-goto]');
    if (!link || link.disabled || link.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    if (link.dataset.act) E.choose(link.dataset.act, stage);
    else E.go(link.dataset.goto);
  };
  el.addEventListener('click', follow);
  // <button> 自己會把 Enter 變成點擊，其他標籤要幫忙。
  el.addEventListener('keydown', (event) => event.key === 'Enter' && event.target.matches('[data-goto]:not(button, a[href])') && follow(event));
  // 作者把輸入框包在 <form> 裡時，按 Enter 不能讓整頁重新載入
  el.addEventListener('submit', (event) => event.preventDefault());
}

/**
 * 把一段劇本畫在 el 裡，數值一變就更新。側欄的面板、自己寫的元件都用這個。
 * given 是段落的名稱，或 { name, args, named }。只換有變的地方，所以打字打到一半不會斷。
 */
/** {#log}：之前印過的文字。按鈕、輸入框都只剩樣子，打字機和特效也不用再跑一次。 */
export function pastLog(el, { E, S, effect }) {
  el.classList.add('m-past');
  el.inert = true;
  effect(() => {
    const entries = [...S._log].map(({ passage, label, html }) => {
      const node = make('section');
      node.dataset.from = passage;
      node.append(draw(E, (label ? `<p class="m-echo">${label}</p>` : '') + html));
      for (const hidden of node.querySelectorAll('.m-reveal > [hidden], .m-hole:empty')) hidden.remove();
      for (const one of node.querySelectorAll('[id]')) one.removeAttribute('id');
      return node;
    });
    el.replaceChildren(...entries);
    // 視窗打開時停在最新的那一段
    queueMicrotask(() => el.lastElementChild?.scrollIntoView({ block: 'end' }));
  });
}

export function passageView(el, api, given, { choices = true } = {}) {
  const { E, effect } = api;
  const target = typeof given === 'string' ? { name: given } : given;
  const text = make('div', 'm-passage');
  const list = make('div');
  el.append(text);
  if (choices) el.append(list);
  let painted = null;
  let shown = null;
  let drawn = null; // 這一次畫的，下次重畫就收掉
  effect(() => {
    if (!api.S._passage) return; // 還沒開場，[初始] 還沒跑過
    const { html, items } = E.view(target);
    E.store.untracked(() => {
      const buttons = () => [...el.querySelectorAll('.m-hole > button, .m-choice')];
      const at = buttons().indexOf(focused());
      if (html !== shown) {
        shown = html;
        const next = draw(E, html);
        let changes = { added: [...next.childNodes], removed: [] };
        if (painted) changes = painted.update(next);
        else painted = new Painted(text, next);
        for (const gone of changes.removed) release(gone);
        for (const come of changes.added) hydrate(come, api);
        drawn?.dispose();
        drawn = api.child();
        E.emit('render', { el: text, passage: target.name ?? target.piece?.name ?? null, cleanup: drawn.cleanup });
      }
      markLinks(E, text, true);
      const placed = new Map(items.filter((item) => item.place).map((item) => [item.place, item]));
      for (const hole of within(text, '.m-hole')) fillHole(E, hole, placed.get(hole.dataset.hole));
      if (choices) drawChoices(list, api, items.filter((item) => !item.placed && !item.link), { stage: target });
      // 剛按的按鈕不見了（例如東西丟掉了）：焦點給原來那個位置的下一個
      if (at >= 0 && !el.contains(focused())) buttons()[Math.min(at, buttons().length - 1)]?.focus({ preventScroll: true });
    });
  });
  listen(el, E, target);
  list.addEventListener('click', (event) => pickFrom(event, E, target));
}

/** 捲到新文字的開頭，而不是最底：玩家要從第一行讀起。 */
function scrollTo(node) {
  if (!node.isConnected) return;
  const behavior = document.documentElement.dataset.motion === 'full' ? 'smooth' : 'auto';
  const mode = getComputedStyle(node).writingMode;
  if (mode.startsWith('vertical')) { // 直排是左右捲：新的一段從第一行開始讀
    const box = sideScroller(node);
    const frame = box === document.scrollingElement ? { left: 0, right: innerWidth } : box.getBoundingClientRect();
    const at = node.getBoundingClientRect();
    box.scrollBy({ left: mode === 'vertical-lr' ? at.left - frame.left - 24 : at.right - frame.right + 24, behavior });
    return;
  }
  const scroller = scrollerOf(node);
  const top = node.getBoundingClientRect().top - viewTop(scroller) + scroller.scrollTop;
  scroller.scrollTo({ top: Math.max(0, top - 24 - (parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0) - stuckTop(scroller)), behavior });
}

/** 連結的狀態，給 style.css 用：去過的、指到不存在段落的、已經離開不能按的。 */
function markLinks(E, root, active) {
  for (const button of within(root, '.m-reveal > button')) button.disabled = !active;
  for (const link of within(root, '[data-goto]')) {
    const { goto: target } = link.dataset;
    const works = active && (target !== '@back' || E.canBack);
    if (link.localName === 'button') link.disabled = !works;
    else {
      link.setAttribute('role', 'link');
      link.setAttribute('aria-disabled', String(!works));
      if (works) link.setAttribute('tabindex', '0');
      else link.removeAttribute('tabindex');
    }
    link.classList.toggle('is-visited', Boolean(E.S._visits[target]));
    link.classList.toggle('is-broken', !leads(E, target));
  }
}

/** 連結有沒有地方去。 */
function leads(E, target) {
  if (['@return', '@back', '@close'].includes(target)) return true;
  const dialog = dialogOf(target);
  return dialog === null ? E.passages.has(target) : Boolean(E.piece(dialog)) || E.dialogs.has(dialog) || BUILTIN_DIALOGS.includes(dialog);
}

/** 開發版才有：在出錯的地方放一個記號，點下去看劇本原文（見 dev.js）。 */
function flag(E, node, error) {
  node.querySelector(':scope > .m-flag')?.remove();
  if (!E.dev || !error) return;
  const mark = make('span', 'm-flag', '!');
  mark.dataset.at = error.where ?? '';
  mark.title = `${error.where ?? ''} ${error.message}`.trim();
  node.append(mark);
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
        flag(E, node, null);
      } catch (error) {
        // 讀檔後補畫舊段落時，它的 _變數 已經不在了，算不出來不用管
        if (active) {
          flag(E, node, error);
          throw error;
        }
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
        if (html.includes(' data-hole="')) node.dispatchEvent(new CustomEvent('kitan:holes', { bubbles: true }));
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
  const held = hole.contains(focused());
  hole.classList.toggle('is-locked', Boolean(item?.locked));
  hole.classList.toggle('is-empty', !item);
  if (!item) return void (hole.innerHTML = label);
  const button = make('button', 'm-inline');
  button.type = 'button';
  button.dataset.id = item.id;
  button.disabled = Boolean(item.locked);
  button.append(draw(E, item.label));
  const about = [...item.costs, item.hint].filter(Boolean).map((html) => draw(E, html).textContent).join(E.t('　'));
  if (about) button.title = about;
  hole.replaceChildren(button);
  if (item.locked) {
    const why = make('span', 'm-locked-why');
    why.append(draw(E, item.locked.join(E.t('；'))));
    hole.append(' ', why);
  }
  if (held) button.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------

/** 選項區。數字鍵可以直接選。 */
export function choicesPanel(el, api) {
  const { E, S, effect } = api;
  let keyed = [];
  effect(() => {
    void S._turn;
    const placed = new Set(currentLayout(E).action.map(({ name }) => `action:${name}`));
    // 已經在文字裡、做成版面按鈕，或在場景上點得到了，就不用再列一次
    keyed = drawChoices(el, api, E.menu().filter((item) => !item.placed && !placed.has(item.id) && !onlyInScene(E, item)), { numbered: true });
  });
  el.addEventListener('click', (event) => pickFrom(event, E, null));
  digitKeys(api, () => keyed, null, () => document.querySelector('dialog[open]') === null);
}

/** 按 1 到 9 直接選。ready 說明現在輪不輪得到這一區。 */
export function digitKeys({ E, signal }, ids, stage, ready) {
  document.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !/^[1-9]$/.test(event.key) || !ready() || isTyping(event)) return;
    const id = ids()[Number(event.key) - 1];
    if (id) E.choose(id, stage);
  }, { signal });
}

export function pickFrom(event, E, stage) {
  const node = event.target.closest('.m-choice');
  if (node) E.choose(node.dataset.id, stage);
}

/** 把選項畫成清單：依群組排列，鎖住的說明原因。回傳可以選的，照順序。stage 是選項在哪裡，見 E.menu()。 */
export function drawChoices(el, api, items, { stage = null, numbered = false } = {}) {
  const { E } = api;
  el.classList.add('m-choices');
  const ids = items.map((item) => item.id).join('\n');
  const fresh = ids !== el.dataset.ids; // 跟剛才不是同一批，進場動畫才播
  el.dataset.ids = ids;
  el.classList.toggle('is-new', fresh);
  let nth = 0;
  const at = focused();
  const held = el.contains(at) ? at.dataset.id : null;
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  const looks = E.config.groups ?? {};
  const order = [...groups].sort((a, b) => (looks[a[0]]?.order ?? 0) - (looks[b[0]]?.order ?? 0));

  const keyed = [];
  const next = order.map(([name, items]) => {
    const mount = looks[name]?.mount;
    if (mount && !broken.has(mount)) return ownGroup(el, api, name, mount, items, { stage, keyed: numbered ? keyed : null, redraw: () => drawChoices(el, api, last.get(el), { stage, numbered }) });
    const group = make('section', `m-group${looks[name]?.compact ? ' is-compact' : ''}`);
    if (name) group.append(make('h2', 'm-group-name', name));
    const list = make('div', 'm-group-list');
    const locked = new Map();
    for (const item of items) {
      if (!item.locked) {
        const node = choiceButton(E, item, numbered ? keyed.push(item.id) : null);
        node.style.setProperty('--i', nth++);
        list.append(node);
        continue;
      }
      const reason = item.locked.join(E.t('；'));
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
  });
  last.set(el, items);
  for (const [name, one] of ownGroups.get(el) ?? []) {
    if (next.includes(one.node)) continue;
    ownGroups.get(el).delete(name);
    one.scope.dispose();
  }
  // 作者自己畫的那幾組留在原地不動：拿下來再放回去，焦點和播到一半的動畫就斷了
  for (const node of [...el.childNodes]) if (!next.includes(node)) node.remove();
  next.forEach((node, i) => el.childNodes[i] !== node && el.insertBefore(node, el.childNodes[i] ?? null));
  if (held) (el.querySelector(`[data-id="${CSS.escape(held)}"]`) ?? el.querySelector('button'))?.focus({ preventScroll: true });
  E.store.untracked(() => E.emit('choices', { el, fresh, still: isStill() }));
  return keyed;
}

const ownGroups = new WeakMap(); // 選項區 → 作者自己畫的那幾組
const last = new WeakMap(); // 選項區 → 上次畫的選項
const broken = new WeakSet(); // 出過錯的 mount：改用一般的選項，玩家才不會卡住

/** groups.名稱.mount：整組選項交給作者的元件畫。選項變了元件不會重掛，items() 會通知它。 */
function ownGroup(el, api, name, mount, items, { stage, keyed, redraw }) {
  const { E } = api;
  if (!ownGroups.has(el)) ownGroups.set(el, new Map());
  const mine = ownGroups.get(el);
  const list = items.map((item) => ({
    id: item.id, label: draw(E, item.label).textContent, html: item.label, hint: item.hint ?? '', costs: item.costs,
    locked: item.locked ? item.locked.map((why) => draw(E, why).textContent).join(E.t('；')) : '',
    key: keyed && !item.locked ? keyed.push(item.id) : null,
  }));
  if (mine.has(name)) {
    const one = mine.get(name);
    one.list = list;
    E.store.trigger(one, 'list');
    return one.node;
  }
  const node = make('section', 'm-group is-own');
  node.dataset.group = name;
  const one = { node, list, scope: api.child() };
  mine.set(name, one);
  const props = {
    name,
    items: () => (E.store.track(one, 'list'), one.list),
    choose: (id) => E.choose(id, stage),
  };
  attach(E, one.scope, `選項群組「${name}」`, () => mount(node, { ...one.scope, props }));
  const failed = () => {
    if (mine.get(name) !== one || api.signal.aborted) return; // 正常收掉的
    broken.add(mount);
    mine.delete(name);
    queueMicrotask(() => api.signal.aborted || E.store.untracked(redraw));
  };
  if (one.scope.signal.aborted) failed();
  else one.scope.signal.addEventListener('abort', failed);
  return node;
}

/** 作者自己的選項長相：game.js 的 choice，一段 HTML、layouts/ 裡的檔案，或函式。沒寫就是 null。 */
function ownChoice(E, item) {
  const { choice } = E.config;
  const html = typeof choice === 'function' ? choice(item, E) : choice;
  if (html === undefined || html === null || html === false) return null;
  return html.endsWith('.html') ? (E.layouts.get(html.slice(0, -5)) ?? null) : html;
}

function choiceButton(E, item, number) {
  const node = make('button', `m-choice${number === null ? ' is-plain' : ''}`);
  node.type = 'button';
  node.dataset.id = item.id;
  if (item.group) node.dataset.group = item.group;
  const own = ownChoice(E, item);
  if (own !== null) {
    node.classList.add('is-own');
    node.append(draw(E, own));
    const parts = { key: number !== null && number <= 9 ? String(number) : '', label: item.label, cost: item.costs.join(E.t('　')), hint: item.hint ?? '' };
    for (const part of node.querySelectorAll('[data-part]')) {
      const html = parts[part.dataset.part.trim()];
      if (html) part.replaceChildren(draw(E, html));
      else part.remove();
    }
    return node;
  }
  const key = number === null ? '' : `<kbd aria-hidden="true">${number <= 9 ? number : ''}</kbd>`;
  const costs = item.costs.length ? `<span class="m-cost">${item.costs.join(E.t('　'))}</span>` : '';
  const hint = item.hint ? `<span class="m-hint">${item.hint}</span>` : '';
  node.append(draw(E, `${key}<span class="m-label">${item.label}</span>${costs}${hint}`));
  return node;
}

/** 玩家是不是正在打字。Shadow DOM 裡的輸入框要從 composedPath 才看得到。 */
export const isTyping = (event) => Boolean(event.composedPath()[0]?.closest?.('input, textarea, select, [contenteditable]'));

export const button = (text, onClick, className = 'm-button') => {
  const node = make('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
};

/** 需要按兩下的按鈕：第一下變成確認，不另外跳視窗。 */
export function confirmButton(text, ask, onConfirm) {
  let armed = 0;
  const disarm = () => {
    clearTimeout(armed);
    armed = 0;
    node.textContent = text;
    node.classList.remove('is-armed');
  };
  const node = button(text, () => {
    if (!armed) {
      node.textContent = ask;
      node.classList.add('is-armed');
      armed = setTimeout(disarm, 3500);
      return;
    }
    disarm();
    onConfirm();
  });
  return node;
}

export function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
