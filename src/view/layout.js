/**
 * 版面：把 layouts/ 裡的 HTML 變成畫面骨架，玩到一半也能換。
 *
 * 面板一直待在 .m-app 底下不動，骨架放在它的 Shadow DOM 裡，用 <slot> 決定每塊面板出現在哪。
 * 換版面只換骨架，所以面板裡的捲動位置、輸入到一半的字、iframe、WebGL 畫面都不受影響。
 */

import { BINDINGS, BUILTIN_ACTIONS, BUILTIN_PANELS, PRESET_NAMES, bindName, hasLayout, layoutOf } from '../core/layout.js';
import { regionOf } from '../core/presets.js';
import { isStat } from '../core/store.js';
import { hasSaves } from './dialogs.js';
import { draw } from './draw.js';
import { make } from './prose.js';

export function layoutSystem(app, api, run) {
  const { E, S, effect, cleanup } = api;
  const root = app.attachShadow({ mode: 'open' });
  const panels = []; // { el, id, region }
  const remembered = new Map(); // 版面名稱 → 骨架裡各個捲動框的位置
  let frame = make('div', 'm-frame');
  let scope = null;
  let shown = null;
  let anchor = null;
  // 沒有名字的 <slot> 收下面板以外的東西：視窗、通知、開發面板。所以它們在任何版面都看得到。
  root.append(frame, make('slot'));
  cleanup(followStyles(root, app));

  const assign = ({ el, id, region }) => {
    const has = (kind, name) => frame.querySelector(`slot[name="${CSS.escape(`${kind}:${name}`)}"]`);
    // 這個版面沒有放的面板不顯示，但還活著，換回來時和剛才一樣。
    el.slot = has('panel', id) ? `panel:${id}` : has('passage', id) ? `passage:${id}` : region && has('region', region) ? `region:${region}` : region && !(id in BUILTIN_PANELS) && has('own', region) ? `own:${region}` : 'none';
  };

  /** 這款遊戲沒有立繪、場景、數值時，內建的那塊面板是空的。 */
  const blank = (id) => !E.panels.has(id) && ((id === 'actor' && !E.actors.size) || (id === 'stage' && !E.actors.size) || (id === 'scene' && !E.scenes.size) || (id === 'vitals' && !Object.values(E.schema).some((rule) => isStat(rule) && rule.hidden !== true)));

  /** preset 的某一塊沒有東西可放時收起來，位置讓給別塊。 */
  function fold() {
    for (const zone of frame.querySelectorAll('.m-preset > [data-zone]')) {
      const filled = panels.some(({ el, id }) => !blank(id) && zone.querySelector(`slot[name="${CSS.escape(el.slot)}"]`));
      zone.hidden = !filled && !zone.querySelector(':not(slot, .m-put, .m-column, .m-scroll)');
    }
  }

  function swap(name) {
    const known = hasLayout(E, name);
    if (!known) E.warn(E.unknown('版面', name, [...E.layouts.keys(), ...PRESET_NAMES]));
    const { html } = layoutOf(E, known ? name : 'default');

    const next = make('div', 'm-frame');
    next.append(draw(E, html));
    if (!next.querySelector('[data-region="overlay"]')) {
      const overlay = make('div', 'm-region m-overlay');
      overlay.dataset.region = 'overlay';
      next.append(overlay);
    }
    for (const kind of ['panel', 'region', 'passage']) {
      for (const node of next.querySelectorAll(`[data-${kind}]`)) {
        const slot = make('slot');
        const id = node.dataset[kind].trim();
        slot.name = kind === 'region' ? `${node.dataset.own === undefined ? 'region' : 'own'}:${regionOf(id)}` : `${kind}:${id}`;
        node.append(slot);
      }
    }
    scope?.dispose();
    scope = api.child();
    wire(next, scope, E, S, run);

    // 量位置和換骨架要分開做：中間如果重新排版，暫時沒有位置的輸入框會掉焦點。
    const again = shown === null ? [] : [keepMotion(), keepPlace(name)];
    frame.replaceWith(next);
    frame = next;
    shown = name;
    panels.forEach(assign);
    fold();
    app.dataset.layout = name;
    const preset = frame.querySelector('[data-preset]')?.dataset.preset;
    if (preset) app.dataset.preset = preset;
    else delete app.dataset.preset;
    for (const resume of again) resume();
  }

  /** 換骨架時，瀏覽器會把面板裡的 CSS 動畫全部重播。播完的不要再播，播到一半的接著播。 */
  function keepMotion() {
    const key = ({ animationName, effect: { pseudoElement } }) => `${animationName}${pseudoElement ?? ''}`;
    const playing = () => app.getAnimations({ subtree: true }).filter((one) => one instanceof CSSAnimation);
    const visible = panels.filter((one) => one.el.slot !== 'none').map((one) => one.el);
    const before = new Map();
    for (const one of playing()) {
      const { target } = one.effect;
      before.set(target, { ...before.get(target), [key(one)]: one.playState === 'finished' ? 'end' : one.currentTime });
    }
    return () => {
      for (const one of playing()) {
        const { target } = one.effect;
        if (!visible.some((el) => el.contains(target))) continue; // 剛出現的面板，讓它播
        const at = before.get(target)?.[key(one)] ?? 'end';
        if (at !== 'end') one.currentTime = at;
        else if (one.effect.getComputedTiming().endTime !== Infinity) one.finish();
      }
    };
  }

  /** 記下玩家正在讀哪一行、每個捲動框捲到哪；回傳換好之後要做的事。 */
  function keepPlace(name) {
    const boxes = (from) => [...from.querySelectorAll('*')].filter((node) => node.localName !== 'slot');
    remembered.set(shown, boxes(frame).map((node) => [node.scrollTop, node.scrollLeft]));
    const log = panels.find((one) => one.id === 'log')?.el;
    const from = log && scrollerOf(log);
    // 上次換版面之後沒有再捲過，就沿用原本那一行；不然來回切幾次會越跑越遠。
    if (!(anchor?.node.isConnected && anchor.scroller === from && Math.abs(anchor.top - from.scrollTop) < 2)) {
      anchor = from?.scrollTop > 0 ? lineAt(log, viewTop(from)) : null;
    }
    return () => {
      const tops = remembered.get(name) ?? [];
      boxes(frame).forEach((node, i) => {
        if (tops[i]) [node.scrollTop, node.scrollLeft] = tops[i];
      });
      if (!anchor) return;
      if (getComputedStyle(log).writingMode.startsWith('vertical')) { // 直排沒有「第幾行在頂端」，從最新的一段看起
        document.scrollingElement.scrollTop = 0;
        log.lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'start' });
        return;
      }
      const to = scrollerOf(log);
      const { top, height } = anchor.node.getBoundingClientRect();
      to.scrollTop += top + anchor.part * height + anchor.gap - viewTop(to);
      Object.assign(anchor, { scroller: to, top: to.scrollTop });
    };
  }

  let going = false; // 正在等 layout:leave 的動畫
  const change = () => {
    const from = shown;
    const to = S._layout ?? 'default';
    if (to === from) return;
    swap(to);
    E.emit('layout', { from, to, el: app, still: isStill() });
  };
  effect(() => {
    const name = S._layout ?? 'default';
    if (going || name === shown) return;
    E.store.untracked(() => {
      const waits = shown === null ? null : waiting(E, 'layout:leave', { el: app, from: shown, to: name });
      if (!waits) return change();
      going = true;
      app.inert = true;
      return waits.then(() => {
        going = false;
        app.inert = false;
        if (app.isConnected) E.store.untracked(change);
      });
    });
  });

  // 最外層的記號，給 style.css 用：[data-tags~="夜"] { --m-bg: … }
  effect(() => {
    const marks = {
      passage: S._passage ?? '',
      tags: E.passages.get(S._passage)?.tags.join(' ') ?? '',
      scene: S._scene ?? '',
      phase: E.config.clock ? E.clock.phase : '',
    };
    Object.assign(app.dataset, marks);
    const theme = S._theme ?? E.settings.get('theme') ?? E.config.theme;
    for (const node of [app, document.documentElement]) {
      if (theme) node.dataset.theme = theme;
      else delete node.dataset.theme;
    }
    // 遊戲只改了 .m-app 的底色時，畫面邊緣（手機回彈、捲軸底下）要跟著變。
    document.documentElement.style.setProperty('--m-page', getComputedStyle(app).getPropertyValue('--m-bg'));
  });

  return {
    /** 放一塊面板進來。之後換版面都由這裡決定它出現在哪。 */
    place(el, id, region) {
      const panel = { el, id, region };
      panels.push(panel);
      el.toggleAttribute('data-empty', blank(id));
      assign(panel);
      fold();
      app.append(el);
    },
  };
}

/**
 * 骨架在 Shadow DOM 裡，外面的樣式進不來，所以整份複製一份進去。作者不用管這件事。
 * 之後才加、改、拿掉的也跟著換：套件常常等到用的時候才放樣式，開發時改 style.css 也是。
 * 用 insertRule 一條一條加的看不到，那種的要自己處理。
 */
function followStyles(root, app) {
  const copies = new Map();
  const copyOf = (source) => {
    const copy = source.cloneNode(true);
    copy.addEventListener('load', () => translate(copy.sheet), { once: true });
    return copy;
  };
  const sync = (stale = new Set()) => {
    const sources = [...document.querySelectorAll('style, link[rel~="stylesheet"]')].filter((node) => !app.contains(node));
    const old = [...copies].filter(([source]) => stale.has(source) || !sources.includes(source));
    for (const [source] of old) copies.delete(source);
    let next = root.firstChild;
    for (const source of sources) {
      if (!copies.has(source)) copies.set(source, copyOf(source));
      const copy = copies.get(source);
      while (old.some(([, gone]) => gone === next)) next = next.nextSibling;
      if (copy === next) next = next.nextSibling;
      else root.insertBefore(copy, next);
      translate(copy.sheet);
    }
    for (const [, copy] of old) copy.remove(); // 新的放好才拿掉舊的
  };
  sync();
  const watcher = new MutationObserver((records) => {
    const near = ({ target }) => (target.nodeType === 1 ? target : target.parentElement)?.closest('style, link');
    const stale = new Set(records.map(near).filter(Boolean));
    if (stale.size || records.some(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes].some((node) => /^(?:style|link)$/.test(node.localName)))) sync(stale);
  });
  watcher.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['media', 'href', 'rel', 'disabled'] });
  return () => watcher.disconnect();
}

/**
 * 在 Shadow DOM 裡，最外層的 .m-app 要叫做 :host。
 * 把「[data-tags~="夜"] .fight」改成「:host([data-tags~="夜"]) .fight」，作者就能照平常的寫法寫。
 * 包在 :is()、:where()、:not() 裡的，和前面寫了 html、body、:root 的也認得。
 */
const MARK = String.raw`\[data-(?:passage|tags|scene|phase|layout|preset|theme|motion)(?:[~|^$*]?=(?:"(?:[^"\\]|\\.)*"|[^\]"]*))?\]`;
const ONE = String.raw`(?:\.m-app|${MARK})`;
const GROUP = String.raw`:(?:is|where|not)\(\s*${ONE}+(?:\s*,\s*${ONE}+)*\s*\)`;
const OUTER = new RegExp(String.raw`(^|,\s*)((?:html|body|:root)?)((?:${ONE}|${GROUP})*)(?=$|[\s>,:])`, 'g');

export const toHost = (selector) =>
  selector.replace(OUTER, (all, before, page, marks, at) => {
    if (!page && !marks) return all;
    // 只寫 :root { … } 的是在設整頁的變數，不是在選版面
    if (page && !/^\s*[>\s]\s*[^\s,]/.test(selector.slice(at + all.length))) return all;
    return `${before}:host${marks ? `(${marks})` : ''}`;
  });

const translated = new WeakSet();
function translate(sheet) {
  if (!sheet || translated.has(sheet)) return;
  translated.add(sheet);
  const visit = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText && /\.m-app|\[data-|html|body|:root/.test(rule.selectorText)) {
        const text = toHost(rule.selectorText);
        if (text !== rule.selectorText) rule.selectorText = text;
      }
      if (rule.cssRules) visit(rule.cssRules);
    }
  };
  try {
    visit(sheet.cssRules);
  } catch {
    // 別的網域來的樣式表不能讀，照原樣用。
  }
}

/** 讓版面裡的 data-bind、data-action、data-goto 動起來。 */
function wire(root, scope, E, S, run) {
  for (const node of root.querySelectorAll('[data-bind]')) {
    const name = bindName(node.dataset.bind.trim());
    if (!(name in BINDINGS) && !E.store.has(name.split('.')[0])) {
      E.warn(`版面的 data-bind：${E.unknown('狀態', name, Object.keys(E.S).filter((key) => !key.startsWith('_')))}`);
      continue;
    }
    scope.effect(() => {
      if (name in BINDINGS) {
        node.textContent = BINDINGS[name](E);
        return;
      }
      const value = E.store.get(name);
      const rule = E.store.rule(name);
      if (node.localName === 'progress' || node.localName === 'meter') {
        const bound = (key) => (typeof rule?.[key] === 'function' ? rule[key](S) : rule?.[key]);
        if (node.localName === 'meter' && !node.hasAttribute('min')) node.min = bound('min') ?? 0;
        if (!node.hasAttribute('max') || node.dataset.max) Object.assign(node, { max: bound('max') ?? 100 }).dataset.max = 'auto';
        node.value = Number(value) || 0;
        return;
      }
      node.textContent = Array.isArray(value) ? value.join(E.t('、')) : value === null ? '' : E.format(rule, value);
    });
  }

  for (const node of root.querySelectorAll('[data-action]')) {
    const id = node.dataset.action.trim();
    if (id === 'back') {
      press(node, () => E.back());
      scope.effect(() => {
        void S._turn;
        able(node, E.canBack);
      });
    } else if (id === 'forward') {
      press(node, () => E.forward());
      scope.effect(() => able(node, E.canForward));
    } else if (id === 'fullscreen') {
      press(node, () => E.settings.set('fullscreen', !E.settings.get('fullscreen')));
      node.hidden = !document.fullscreenEnabled;
    } else if (id === 'mute') {
      press(node, () => E.settings.set('volume.mute', !E.settings.get('volume.mute')));
      scope.effect(() => node.setAttribute('aria-pressed', String(Boolean(E.settings.get('volume.mute')))));
    } else if (id === 'continue') {
      press(node, () => run.saves.continue().catch((error) => E.fault(error, 'data-action="continue"')));
      hasSaves({ E, on: (name, listener) => scope.on(name, listener), signal: scope.signal }, run.saves, (yes) => able(node, yes));
    } else if (id === 'restart') press(node, twice(node, E.t('確定重新開始'), run.restart));
    else if (id === 'auto' && run.auto) {
      if (!node.textContent.trim() && !node.children.length) node.textContent = E.t('自動播放');
      press(node, () => run.auto.toggleAuto());
      scope.effect(() => node.setAttribute('aria-pressed', String(run.auto.mode === 'auto')));
    } else if (id === 'skip' && run.auto) {
      if (!node.textContent.trim() && !node.children.length) node.textContent = E.t('快轉已讀');
      press(node, () => run.auto.toggleSkip());
      scope.effect(() => node.setAttribute('aria-pressed', String(run.auto.mode === 'skip')));
    } else if (typeof run[id === 'saves' ? 'openSaves' : id] === 'function') press(node, run[id === 'saves' ? 'openSaves' : id]);
    else if (E.actions.has(id)) {
      press(node, () => E.choose(`action:${id}`));
      const empty = !node.textContent.trim() && !node.children.length;
      scope.effect(() => {
        void S._turn;
        const item = E.menu().find((one) => one.id === `action:${id}`);
        able(node, Boolean(item && !item.locked));
        node.title = item?.locked ? plain(item.locked.join(E.t('；'))) : '';
        if (empty && item) node.textContent = plain(item.label);
      });
    } else E.warn(`版面的 data-action：${E.unknown('按鈕功能', id, [...BUILTIN_ACTIONS, ...E.actions.keys()])}`);
  }

  for (const node of root.querySelectorAll('[data-toggle]')) drawer(root, node, scope, E, S);

  for (const node of root.querySelectorAll('[data-goto]')) {
    const name = node.dataset.goto.trim();
    press(node, () => E.go(name));
    scope.effect(() => {
      void S._turn;
      able(node, S._passage !== name && (name !== '@back' || E.canBack));
    });
  }
}

/** data-toggle：收起或打開一塊。窄螢幕上那一塊是蓋在上面的抽屜，按外面、按 Esc、換段落都會收起來。 */
function drawer(root, node, scope, E, S) {
  const name = regionOf(node.dataset.toggle.trim());
  const zone = [...root.querySelectorAll('[data-zone]')].find((one) => regionOf(one.dataset.zone.trim()) === name);
  if (!zone) return void E.warn(`版面的 data-toggle：這一頁沒有 data-zone="${node.dataset.toggle}"。`);
  // 按鈕上已經有字，或作者自己寫了說明，就不用再加
  if (!node.hasAttribute('aria-label') && !node.title && !/\p{L}/u.test(node.textContent)) {
    const label = E.t('收起或打開側欄');
    Object.assign(node, { ariaLabel: label, title: label });
  }
  // 藏起來的方法由作者決定：display、visibility、寬度變 0、移到畫面外都算。
  // 有動畫的話位置還在變，所以按過之後看 data-open，不量位置
  const isOpen = () => {
    const { display, visibility } = getComputedStyle(zone);
    if (display === 'none' || zone.dataset.open === 'no') return false;
    if (zone.dataset.open === 'yes') return true;
    const { width, height, left, right } = zone.getBoundingClientRect();
    return visibility !== 'hidden' && width > 0 && height > 0 && right > 0 && left < innerWidth;
  };
  const floats = () => getComputedStyle(zone).position === 'fixed';
  const set = (open) => {
    zone.dataset.open = open ? 'yes' : 'no';
    node.setAttribute('aria-expanded', String(open));
  };
  const watch = new ResizeObserver(() => node.setAttribute('aria-expanded', String(isOpen())));
  watch.observe(zone);
  scope.cleanup(() => watch.disconnect());
  press(node, () => set(!isOpen()));
  const away = (event) => {
    if (event.type === 'keydown' && event.key !== 'Escape') return;
    // 面板是從外面放進來的，要看整條路徑才知道按的是不是抽屜裡面
    if (event.type === 'pointerdown' && [zone, node].some((one) => event.composedPath().includes(one))) return;
    if (isOpen() && floats()) set(false);
  };
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, away, { signal: scope.signal });
  let from = S._passage;
  scope.effect(() => {
    const now = S._passage;
    if (now !== from && isOpen() && floats()) set(false);
    from = now;
  });
}

const plain = (html) => draw({ asset: () => null, lost: () => null }, html).textContent;

/** 現在能不能按。不是 <button> 的標籤沒有 disabled，要另外講給樣式和報讀軟體聽。 */
function able(node, yes) {
  node.disabled = !yes;
  if (node.localName !== 'button') node.setAttribute('aria-disabled', String(!yes));
}

/** 按鈕以外的標籤也能按，鍵盤一樣能操作。 */
function press(node, action) {
  const go = () => {
    if (!node.disabled) action();
  };
  node.addEventListener('click', go);
  if (node.localName === 'button') {
    node.type = 'button';
    return;
  }
  node.setAttribute('role', 'button');
  node.tabIndex = 0;
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    go();
  });
}

/** 按兩下才會做。第一下先把字換成確認。 */
function twice(node, ask, action) {
  let timer = 0;
  let before = null;
  const calm = () => {
    clearTimeout(timer);
    node.classList.remove('is-armed');
    if (before) node.replaceChildren(...before);
    before = null;
  };
  return () => {
    if (before) {
      calm();
      action();
      return;
    }
    before = [...node.childNodes];
    node.replaceChildren(ask);
    node.classList.add('is-armed');
    timer = setTimeout(calm, 3500);
  };
}

/**
 * 畫面頂端那條線落在哪個元素上：part 是線切在它的幾成高，gap 是它離線還有多遠。
 * 要找到最小的那個元素。只記整段文字的話，欄寬一變、折行不同，位置就跑掉了。
 */
function lineAt(root, line) {
  let node = root;
  for (let next = root; next; next = [...node.children].find((child) => child.getBoundingClientRect().bottom > line)) node = next;
  if (node === root) return null;
  const { top, height } = node.getBoundingClientRect();
  return top < line ? { node, part: (line - top) / height, gap: 0 } : { node, part: 0, gap: line - top };
}

/** 實際在捲的是哪一層。骨架在 Shadow DOM 裡，要沿著 <slot> 往上找。 */
export function scrollerOf(node) {
  for (let at = parentOf(node); at; at = parentOf(at)) {
    if (at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return document.scrollingElement;
}
/** 直排時左右捲的是哪一層。 */
export function sideScroller(node) {
  for (let at = parentOf(node); at; at = parentOf(at)) {
    if (at.scrollWidth > at.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(at).overflowX)) return at;
  }
  return document.scrollingElement;
}
/** 玩家把動態關小了，動畫就不要播。 */
export const isStill = () => document.documentElement.dataset.motion !== 'full';

/** 發一個可以等的事件：監聽的人呼叫 wait(動畫或 Promise)，引擎就等它做完。沒有人要等就回傳 null。最多等 5 秒，忘了結束也不會卡住。 */
export function waiting(E, name, payload) {
  const list = [];
  const still = isStill();
  E.emit(name, { ...payload, still, wait: (work) => void list.push(work?.finished ?? work) });
  if (!list.length || still) return null;
  return Promise.race([Promise.allSettled(list), new Promise((done) => setTimeout(done, 5000))]);
}
const parentOf = (node) => node.assignedSlot ?? node.parentElement ?? node.getRootNode().host ?? null;
/** 舞台黏在這一層的上緣時，它擋掉多高。 */
export function stuckTop(scroller) {
  const stage = document.querySelector('.m-app > [data-panel="stage"]:not([hidden])');
  return stage && getComputedStyle(stage).position === 'sticky' && scrollerOf(stage) === scroller ? stage.offsetHeight : 0;
}
export const viewTop = (scroller) => (scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top);
