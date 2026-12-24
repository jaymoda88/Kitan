/**
 * 視覺小說常用的自動播放（auto）與快轉已讀（skip）。
 *
 * - 自動播放：等打字機結束、依字數停留後推進；遇到分支、結局或視窗會自動停下。
 * - 快轉已讀：走過才快轉，遇到未讀段落、分支或結局會停；按住 Ctrl 也會暫時快轉。
 */

import { focused, isTyping } from './prose.js';

export function autoSystem(app, api) {
  const { E, S, on, signal, cleanup } = api;
  const key = `mise:read:${E.config.id ?? 'game'}`;
  const read = new Set();
  try {
    for (const name of JSON.parse(localStorage.getItem(key) ?? '[]')) read.add(name);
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

  const mode = () => {
    E.store.track(state, 'mode');
    return state.mode;
  };
  const setMode = (next) => {
    if (state.mode === next) return;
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
    return list.length === 1 && !list[0].locked ? list[0] : null;
  };

  function schedule() {
    clearTimeout(timer);
    const now = effective();
    if (now === 'off') return;
    const next = nextChoice();
    if (!next) {
      if (state.mode !== 'off') setMode('off');
      return;
    }
    if (now === 'skip') {
      if (!wasRead) {
        if (state.mode === 'skip') setMode('off');
        return;
      }
      timer = setTimeout(() => {
        if (effective() === 'skip' && wasRead && nextChoice()?.id === next.id) E.choose(next.id);
      }, 80);
      return;
    }
    if (app.querySelector('.fx-type:not(.is-done)')) {
      timer = setTimeout(schedule, 200);
      return;
    }
    const chars = [...app.querySelectorAll('.m-entry:not(.is-old)')].reduce((sum, node) => sum + node.textContent.trim().length, 0);
    const delay = Math.max(1200, Math.min(6000, chars * 45 + 900));
    timer = setTimeout(() => {
      if (effective() === 'auto' && nextChoice()?.id === next.id) E.choose(next.id);
    }, delay);
  }

  on('start', () => {
    active = null;
    enter();
    setMode('off');
  });
  on('turn:done', () => {
    enter();
    schedule();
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
  document.addEventListener('visibilitychange', schedule, { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Control' || holding || isTyping(event.target)) return;
    holding = true;
    schedule();
  }, { signal });
  document.addEventListener('keyup', (event) => {
    if (event.key !== 'Control' || !holding) return;
    holding = false;
    schedule();
  }, { signal });
  window.addEventListener('blur', () => {
    if (!holding) return;
    holding = false;
    schedule();
  }, { signal });

  cleanup(() => clearTimeout(timer));

  return {
    get mode() { return mode(); },
    toggleAuto: () => setMode(state.mode === 'auto' ? 'off' : 'auto'),
    toggleSkip: () => setMode(state.mode === 'skip' ? 'off' : 'skip'),
    stop: () => setMode('off'),
    isRead: (name) => read.has(name),
  };
}
