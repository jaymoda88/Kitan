/**
 * 視窗和提示框。
 *
 * 用段落做的視窗住在狀態裡（S._dialogs），所以存檔、回上一步都跟著走，這裡只負責畫。
 * 用程式畫的視窗（內建的存檔、設定，和 game.js 的 dialogs）只是打開來看，不進存檔。
 */

import { computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { attach, digitKeys, drawChoices, float, focused, make, pages, passageView, pickFrom } from './prose.js';

/** 記住焦點現在在哪；回傳「放回去」。按鈕重畫過的話，找回同一個選項的新按鈕。 */
function keepFocus() {
  const from = focused();
  const home = from?.closest('[data-panel], dialog');
  const id = from?.dataset.id;
  return () => {
    const same = from?.isConnected ? from : id && home?.isConnected ? home.querySelector(`[data-id="${CSS.escape(id)}"]`) : null;
    same?.focus({ preventScroll: true });
  };
}

/** 一個空的視窗。onClose 是玩家要關它；真的收掉要呼叫回傳的 close()。 */
export function makeWindow(app, t, { name = '', title = '', className = '', closable = true, onClose }) {
  const dialog = make('dialog', `m-dialog${className ? ` ${className}` : ''}`);
  dialog.tabIndex = -1;
  if (name) dialog.dataset.dialog = name;
  if (title || closable) {
    const head = make('header');
    const heading = make('h2', '', title);
    if (title) {
      heading.id = `m-title-${(count += 1)}`;
      dialog.setAttribute('aria-labelledby', heading.id);
    }
    head.append(heading);
    if (closable) {
      const button = make('button', 'm-button', t('關閉'));
      button.type = 'button';
      button.addEventListener('click', onClose);
      head.append(button);
    }
    dialog.append(head);
  }
  const body = make('div', 'm-dialog-body');
  dialog.append(body);

  let gone = false;
  let pressed = false; // 要在視窗外面按下、也在外面放開才算。拖曳選字拖到外面不算。
  dialog.addEventListener('pointerdown', (event) => void (pressed = event.target === dialog));
  dialog.addEventListener('click', (event) => pressed && event.target === dialog && closable && onClose());
  dialog.addEventListener('cancel', (event) => {
    if (event.target !== dialog) return; // 選檔案的視窗按取消，也會冒泡到這裡
    event.preventDefault();
    if (closable) onClose();
  });
  // 有的瀏覽器連按兩次 Esc 會硬關
  dialog.addEventListener('close', () => {
    if (gone || !dialog.isConnected) return;
    if (closable) onClose();
    else dialog.showModal();
  });
  const back = keepFocus();
  return {
    dialog,
    body,
    show() {
      app.append(dialog);
      dialog.showModal();
      // 瀏覽器會把焦點給第一個按鈕或輸入框：手機會彈出鍵盤，提示框會自己跳出來。所以放在視窗上
      dialog.focus({ preventScroll: true });
    },
    close() {
      if (gone) return;
      gone = true;
      dialog.close();
      dialog.remove();
      back();
    },
  };
}
let count = 0;

/** builtin 是內建視窗的內容：{ saves: { title, mount }, settings: … }。 */
export function windowSystem(app, api, builtin) {
  const { E, S, effect, on } = api;
  const stack = []; // 用段落做的，照開的順序
  const popups = []; // 用程式畫的

  const sign = ({ key, title, class: className, close }) => JSON.stringify([key, title, className, close]);

  function openPassage({ key, name, title, class: className, close }) {
    const scope = api.child();
    const box = makeWindow(app, E.t, { name, title: E.tr(title ?? name), className: className ?? '', closable: close !== false, onClose: () => E.close(key) });
    const log = make('div');
    const list = make('div');
    box.body.append(log, list);
    box.dialog.dataset.key = key;
    const mine = () => S._dialogs.find((one) => one.key === key);
    pages(log, scope, { entries: () => mine()?.log ?? [], live: () => Boolean(mine()), stage: key });
    let keyed = [];
    scope.effect(() => {
      void S._turn;
      keyed = drawChoices(list, scope, E.menu(key).filter((item) => !item.placed), { stage: key, numbered: true });
    });
    list.addEventListener('click', (event) => pickFrom(event, E, key));
    digitKeys(scope, () => keyed, key, () => [...document.querySelectorAll('dialog[open]')].at(-1) === box.dialog);
    box.show();
    E.emit('dialog:open', { name, el: box.body });
    return () => {
      scope.dispose();
      box.close();
      E.emit('dialog:close', { name });
    };
  }

  /** 開著的跟狀態裡的對起來：前面一樣的不動，後面不一樣的收掉重開。 */
  function sync(want) {
    let same = 0;
    while (same < stack.length && same < want.length && stack[same].sign === sign(want[same])) same++;
    while (stack.length > same) stack.pop().shut();
    for (const one of want.slice(same)) stack.push({ sign: sign(one), shut: openPassage(one) });
  }
  effect(() => {
    const want = [...S._dialogs].map(({ key, name, title, class: className, close }) => ({ key, name, title, class: className, close }));
    E.store.untracked(() => sync(want));
  });

  /** 開一個用程式畫的視窗。回傳關掉它的函式。 */
  function open(def, { name = '', title, class: className, close = true, props = {} } = {}) {
    const { mount, ...own } = typeof def === 'function' ? { mount: def } : def;
    popups.find((one) => name && one.name === name)?.shut();
    const scope = api.child();
    const shut = () => {
      const at = popups.indexOf(popup);
      if (at < 0) return;
      popups.splice(at, 1);
      scope.dispose();
      box.close();
      E.emit('dialog:close', { name });
    };
    const box = makeWindow(app, E.t, { name, title: E.tr(title ?? own.title ?? name), className: className ?? own.class ?? '', closable: close && own.close !== false, onClose: shut });
    const popup = { name, shut, passage: S._passage, dialog: box.dialog };
    popups.push(popup);
    scope.cleanup(shut);
    attach(E, scope, `視窗「${name || own.title || '沒有名字'}」`, () => mount(box.body, { ...scope, props, close: shut }));
    if (popups.includes(popup)) box.show(); // 內容一開始就出錯的話已經收掉了
    E.emit('dialog:open', { name, el: box.body });
    return shut;
  }

  // -> @close、E.close()：最上面那個是用程式畫的，就收掉它
  E.curtain = (all) => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1);
    const going = popups.filter((one) => all || one.dialog === top);
    for (const one of going) one.shut();
    return going.length > 0;
  };

  on('dialog', ({ name, args, named, title, class: className, close }) => {
    const own = builtin[name] && E.piece(name); // 自己寫了一段叫 settings 或 saves 的，就換成它
    const mount = own ? (el, api) => passageView(el, api, { name, args, named }) : builtin[name]?.mount;
    const def = (!own && E.dialogs.get(name)) || { mount, title: E.t(builtin[name].title) };
    open(def, { name, title: title ?? undefined, class: className ?? undefined, close: close !== false, props: { ...named, args } });
  });
  // 換段落、重新開始、讀檔，視窗就關掉
  for (const name of ['start', 'load']) on(name, () => [...popups].forEach((one) => one.shut()));
  effect(() => {
    const now = S._passage;
    for (const one of [...popups]) if (one.passage !== now) one.shut();
  });
  return { open };
}

// ---------------------------------------------------------------------------

/** [[文字??說明]]：滑過、用 Tab 停在上面、或用手指點一下，就跳出小框。 */
export function tipSystem(app, api) {
  const { E, signal } = api;
  let now = null; // { anchor, node, scope }
  let leaving = 0; // 滑鼠離開後等一下才收，才來得及移到小框上
  let again = false; // 手指再點一次同一個，就收起來

  function hide() {
    clearTimeout(leaving);
    if (!now) return;
    const { anchor, node, scope, watch } = now;
    now = null;
    watch.disconnect();
    scope.dispose();
    node.remove();
    anchor.removeAttribute('aria-describedby');
    anchor.removeAttribute('aria-description');
  }

  function place() {
    if (!now) return;
    const { anchor, node } = now;
    if (!anchor.isConnected) return hide();
    // 折行時貼著第一行；上面放不下就翻到下面，左右不出畫面，太長就自己捲
    return computePosition({ getBoundingClientRect: () => anchor.getClientRects()[0] ?? anchor.getBoundingClientRect(), contextElement: anchor }, node, {
      placement: 'top',
      strategy: 'fixed',
      middleware: [
        offset(6), flip({ padding: 8 }), shift({ padding: 8 }),
        size({ padding: 8, apply: ({ availableHeight }) => node.style.setProperty('--m-room', `${Math.floor(availableHeight)}px`) }),
      ],
    }).then(({ x, y, placement }) => {
      if (now?.node !== node) return;
      Object.assign(node.style, { left: `${x}px`, top: `${y}px` });
      node.dataset.side = placement;
    });
  }

  function show(anchor) {
    if (now?.anchor === anchor) return;
    hide();
    const scope = api.child();
    const node = make('div', 'm-tooltip');
    node.id = 'm-tooltip';
    node.setAttribute('role', 'tooltip');
    node.popover = 'manual'; // 放進頂層，才不會被視窗或捲動框切掉
    if (anchor.dataset.tip) passageView(node, scope, anchor.dataset.tip, { choices: false });
    else node.append(...(anchor.querySelector('.m-tip-text')?.cloneNode(true).childNodes ?? []));
    const { host } = anchor.getRootNode(); // 在 shadow: true 的面板裡
    ((host ?? anchor).closest('dialog') ?? app).append(node);
    float(node);
    if (host) anchor.setAttribute('aria-description', node.textContent); // 裡外的 id 互相看不到
    else anchor.setAttribute('aria-describedby', node.id);
    const watch = new ResizeObserver(place);
    now = { anchor, node, scope, watch };
    watch.observe(node);
    place();
  }

  // 事件傳到 document 時，Shadow DOM 裡的來源會被藏起來，所以要看它走過的路
  const tipOf = (event) => event.composedPath().find((node) => node.matches?.('.m-tip')) ?? null;
  const inside = (event) => Boolean(now) && event.composedPath().includes(now.node);
  const listen = (name, run, options = {}, at = document) => at.addEventListener(name, run, { signal, ...options });
  const over = (event) => {
    if (event.pointerType !== 'mouse') return;
    const anchor = tipOf(event);
    if (inside(event) || (now && anchor === now.anchor)) clearTimeout(leaving);
    else if (anchor) show(anchor);
  };
  const out = (event) => {
    if (!now || event.pointerType !== 'mouse' || (tipOf(event) !== now.anchor && !inside(event)) || focused() === now.anchor) return;
    clearTimeout(leaving);
    leaving = setTimeout(hide, 150);
  };
  const focus = (event) => {
    const anchor = tipOf(event);
    if (anchor && !inside(event)) show(anchor);
  };
  const blur = (event) => {
    if (now && tipOf(event) === now.anchor && !now.node.contains(event.relatedTarget)) hide();
  };
  /** 在 Shadow DOM 裡面移來移去，外面收不到，所以每一個都要自己聽。 */
  const watch = (at) => {
    listen('pointerover', over, {}, at);
    listen('pointerout', out, {}, at);
    listen('focusin', focus, {}, at);
    listen('focusout', blur, {}, at);
  };
  watch(document);
  listen('pointerdown', (event) => {
    const same = Boolean(now) && tipOf(event) === now.anchor;
    again = same && event.pointerType !== 'mouse';
    if (!same && !inside(event)) hide();
  });
  // 手機點非按鈕的地方不一定有焦點，所以點擊也要管
  listen('click', (event) => {
    const anchor = tipOf(event);
    if (anchor && !inside(event)) (again ? hide : show)(anchor);
    again = false;
  });
  listen('scroll', place, { capture: true, passive: true });
  listen('resize', place, {}, window);
  listen('keydown', (event) => {
    if (event.key !== 'Escape' || !now) return;
    event.preventDefault(); // 先收小框，不要連視窗一起關
    hide();
  }, { capture: true });
  E.on('refresh', hide);
  api.cleanup(hide);
  return { watch };
}
