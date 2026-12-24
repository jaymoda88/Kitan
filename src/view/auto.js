/**
 * 視覺小說常用的自動播放（auto）與快轉已讀（skip）。
 *
 * - 自動播放：等打字機結束、依字數停留後推進；遇到分支、結局或視窗會自動停下。
 * - 快轉已讀：走過才快轉，遇到未讀段落、分支或結局會停；按住 Ctrl 也會暫時快轉。
 * - 兩種都只按「往下走」的選項：會到別段的，或用一次就沒了的。買東西這種能一直按的要玩家自己按；
 *   繞回這次已經走過的段落也會停，才不會無止盡地轉圈。
 */

import { recall } from '../core/oldname.js';
import { focused, isTyping } from './prose.js';

/** 按住 Ctrl 多久才算要快轉。Ctrl+C 這種組合鍵不算。 */
const HOLD = 300;
const goesOn = (item) => !item.locked && item.to !== '@back' && Boolean(item.to || item.once);

export function autoSystem(app, api) {
  const { E, S, on, signal, cleanup } = api;
  const key = `kitan:read:${E.config.id ?? 'game'}`;
  const read = new Set();
  try {
    for (const name of JSON.parse(recall(localStorage, key) ?? '[]')) read.add(name);
  } catch {
    // 無痕模式或停用儲存空間：只在這次遊玩期間記住
  }
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify([...read]));
    } catch {
      // 存不下就略過
    }
  };

  let active = null;
  let wasRead = false;
  const remember = (name) => {
    if (!name || read.has(name)) return;
    read.add(name);
    save();
  };
  const enter = () => {
    const name = S._passage;
    if (!name) return;
    if (name !== active) {
      if (active) remember(active);
      wasRead = read.has(name);
      active = name;
    }
    remember(name);
  };

  const state = { mode: 'off' };
  let holding = false;
  let timer = 0;
  let pending = null; // 排好要按的是哪一個
  let press = 0; // Ctrl 按下去了，還沒久到算「按住」
  let trail = new Set(); // 這次自動走過的段落
  let entered = 0; // 目前這一段是第幾次進來，用來分辨「又進來一次」和「還在原地」
  let looped = false;
  let pushed = null; // 正在替玩家按的那一個

  const visits = () => S._visits?.[S._passage] ?? 0;
  const begin = () => {
    trail = new Set([S._passage]);
    entered = visits();
    looped = false;
  };
  const step = () => {
    if (S._passage === active && visits() === entered) {
      if (pushed && nextChoice()?.id === pushed) looped = true; // 按了還在原地，同一個又在等著被按
      return;
    }
    looped = trail.has(S._passage);
    trail.add(S._passage);
    entered = visits();
  };

  const mode = () => {
    E.store.track(state, 'mode');
    return state.mode;
  };
  const setMode = (next) => {
    if (state.mode === next) return;
    if (next !== 'off') begin();
    state.mode = next;
    E.store.trigger(state, 'mode');
    schedule();
  };
  const effective = () => (holding ? 'skip' : state.mode);

  const nextChoice = () => {
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (E.busy || S._dialogs?.length || app.querySelector('dialog[open]')) return null;
    if (focused()?.closest?.('input, textarea, select, [contenteditable]')) return null;
    const list = E.menu();
    return list.length === 1 && goesOn(list[0]) ? list[0] : null;
  };

  const wait = (ms, id, run) => {
    pending = id;
    timer = setTimeout(() => {
      pending = null;
      run();
    }, ms);
  };
  const choose = (id) => {
    if (nextChoice()?.id !== id) return schedule();
    pushed = id;
    try {
      E.choose(id);
    } finally {
      pushed = null;
    }
  };

  /** keep：同一個選項已經在倒數就讓它繼續，@every 每跳一下才不會又從頭等。 */
  function schedule({ keep = false } = {}) {
    const now = effective();
    const next = now === 'off' || looped ? null : nextChoice();
    if (keep && next && pending === next.id) return;
    clearTimeout(timer);
    pending = null;
    if (now === 'off') return;
    if (!next) {
      if (state.mode !== 'off') setMode('off');
      return;
    }
    if (now === 'skip') {
      if (!wasRead) {
        if (state.mode === 'skip') setMode('off');
        return;
      }
      wait(80, next.id, () => choose(next.id));
      return;
    }
    if (app.querySelector('.fx-type:not(.is-done)')) {
      wait(200, next.id, schedule);
      return;
    }
    const chars = [...app.querySelectorAll('.m-entry:not(.is-old)')].reduce((sum, node) => sum + node.textContent.trim().length, 0);
    const delay = Math.max(1200, Math.min(6000, chars * 45 + 900));
    wait(delay, next.id, () => choose(next.id));
  }

  const release = () => {
    clearTimeout(press);
    press = 0;
    if (!holding) return;
    holding = false;
    schedule();
  };

  on('start', () => {
    active = null;
    enter();
    setMode('off');
  });
  on('turn:done', ({ input } = {}) => {
    step();
    enter();
    schedule({ keep: input?.type === 'timer' });
  });
  on('load', () => {
    active = S._passage;
    wasRead = read.has(active);
    setMode('off');
  });
  on('back', () => setMode('off'));
  on('forward', () => setMode('off'));

  app.addEventListener('click', (event) => {
    if (event.target.closest?.('.m-choice, .m-link, .m-area')) setMode('off');
  }, { signal });
  document.addEventListener('visibilitychange', () => schedule(), { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Control') return release();
    if (holding || press || isTyping(event)) return;
    press = setTimeout(() => {
      press = 0;
      holding = true;
      if (state.mode === 'off') begin();
      schedule();
    }, HOLD);
  }, { signal });
  document.addEventListener('keyup', (event) => event.key === 'Control' && release(), { signal });
  document.addEventListener('pointerdown', release, { signal });
  window.addEventListener('blur', release, { signal });

  cleanup(() => {
    clearTimeout(timer);
    clearTimeout(press);
  });

  return {
    get mode() { return mode(); },
    toggleAuto: () => setMode(state.mode === 'auto' ? 'off' : 'auto'),
    toggleSkip: () => setMode(state.mode === 'skip' ? 'off' : 'skip'),
    stop: () => setMode('off'),
    isRead: (name) => read.has(name),
  };
}
