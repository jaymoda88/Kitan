import { Output } from '../core/output.js';
import { toRaw } from '../core/store.js';
import { TEXT_FX } from './text-fx.js';

/** 文字區。每段文字印出來之後就定稿；只有 {live:} 與 @live 會跟著數值更新。 */
export function logPanel(el, api) {
  const { E, S, effect, on } = api;
  el.classList.add('m-log');
  el.setAttribute('role', 'log');
  el.setAttribute('aria-live', 'polite');
  const shown = new Map(); // 紀錄本體 → { node, scope }

  effect(() => {
    const entries = [...S._log].map(toRaw);
    const turn = S._turn;
    // 以最後一段文字為準：換衣服這種沒有文字的動作，不該讓眼前的文字變暗。
    const latest = S._log.at(-1)?.turn ?? turn;
    for (const [entry, { node, scope }] of shown) {
      if (entries.includes(entry)) continue;
      scope.dispose();
      node.remove();
      shown.delete(entry);
    }
    let fresh = null;
    for (const entry of entries) {
      let item = shown.get(entry);
      if (!item) {
        const node = document.createElement('section');
        node.className = 'm-entry';
        node.innerHTML = (entry.label ? `<p class="m-echo">${entry.label}</p>` : '') + entry.html;
        item = { node, scope: api.child() };
        shown.set(entry, item);
        el.append(node);
        fresh ??= node;
        E.store.untracked(() => hydrate(node, item.scope, () => entry.passage === S._passage));
      }
      item.node.classList.toggle('is-old', entry.turn < latest);
      // 已經離開的段落，裡面的連結不能再按。
      const active = entry.passage === S._passage;
      for (const link of item.node.querySelectorAll('.m-link')) link.disabled = !active;
    }
    if (fresh && turn > 1) requestAnimationFrame(() => reveal(fresh)); // 開場不捲，讓人先看到場景
  });

  el.addEventListener('click', (event) => {
    const link = event.target.closest('.m-link');
    if (link && !link.disabled) E.go(link.dataset.goto);
  });
  on('refresh', () => {
    for (const { node, scope } of shown.values()) {
      scope.dispose();
      node.remove();
    }
    shown.clear();
  });
}

/** 捲到新文字的開頭，而不是最底：玩家要從第一行讀起。 */
function reveal(node) {
  const region = node.closest('[data-scroll]');
  if (!region || !node.isConnected) return;
  // 窄螢幕改成整頁一起捲，這時要捲的是整份文件。
  const inner = getComputedStyle(region).overflowY !== 'visible';
  const scroller = inner ? region : document.scrollingElement;
  const offset = inner ? region.getBoundingClientRect().top : 0;
  const top = node.getBoundingClientRect().top - offset + scroller.scrollTop;
  scroller.scrollTo({ top: Math.max(0, top - 24), behavior: document.documentElement.dataset.motion === 'full' ? 'smooth' : 'auto' });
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
  const { E, S, effect } = api;

  for (const node of root.querySelectorAll('.m-live')) {
    const [name, index] = split(node.dataset.live);
    const passage = E.passages.get(name);
    const render = passage?.lives[index];
    if (!render) continue;
    let scope = null;
    // 記住自己上次寫了什麼。不能拿 node.innerHTML 來比：元件會改它，瀏覽器也會改寫跳脫字元。
    let shown = null;
    effect(() => {
      const active = current();
      if (!active && shown !== null) return;
      const o = new Output(E);
      o.passage = passage;
      try {
        E.store.readonly(() => render(E, S, S._local, E.H, o));
      } catch (error) {
        if (active) throw error;
        return; // 讀檔後補畫舊段落，它的 _變數 已經不在了
      }
      const html = o.finish();
      if (html === shown) return;
      shown = html;
      scope?.dispose();
      scope = api.child();
      node.innerHTML = html;
      E.store.untracked(() => hydrate(node, scope, current));
    });
  }

  for (const node of root.querySelectorAll('.m-mount')) {
    const { mount: name } = node.dataset;
    const mount = E.mounts.get(name);
    if (!mount || node.dataset.ready) continue;
    node.dataset.ready = '1';
    const scope = api.child();
    attach(E, scope, `元件「${name}」`, () => mount(node, { ...scope, props: JSON.parse(node.dataset.props || '{}') }));
  }

  for (const node of root.querySelectorAll('.m-fx')) {
    const { fx: name } = node.dataset;
    const fx = E.textFx.get(name) ?? TEXT_FX[name];
    if (!fx) E.warn(E.unknown('文字特效', name, [...E.textFx.keys(), ...Object.keys(TEXT_FX)]));
    else if (!node.dataset.ready) {
      node.dataset.ready = '1';
      const scope = api.child();
      attach(E, scope, `文字特效「${name}」`, () => fx(node, scope));
    }
  }
}

const split = (ref) => {
  const at = ref.lastIndexOf('|');
  return [ref.slice(0, at), Number(ref.slice(at + 1))];
};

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
    for (const item of E.menu()) {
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
          names.innerHTML = same.map((item) => `<span>${item.label}</span>`).join('');
          const why = make('span', 'm-locked-why');
          why.innerHTML = reason;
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
    node.innerHTML = `${key}<span class="m-label">${item.label}</span>${costs}${hint}`;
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
