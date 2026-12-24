/**
 * 把 React 元件接進遊戲。引擎本身不帶 React：用到這個檔案的遊戲，自己在資料夾裡 npm install react react-dom。
 *
 *   import { react, useGame } from 'mise-engine/react';
 *   mounts: { 聲納: react(聲納) }        // 劇本裡 @mount 聲納 範圍=3，元件就收到 { 範圍: 3, api }
 *
 * 面板、視窗、文字特效、controls、groups 的 mount 也都能這樣寫。
 */
import { createContext, createElement, useContext, useLayoutEffect, useReducer, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

const Game = createContext(null);

/** 元件 → mount。more 是固定要給它的 props。元件出錯只會收掉它自己，跟其他面板一樣。 */
export function react(View, more = {}) {
  return (el, api) =>
    new Promise((_, reject) => {
      const text = el.textContent; // 文字特效：原本包在裡面的字
      const root = createRoot(el, { onUncaughtError: reject });
      api.cleanup(() => queueMicrotask(() => root.unmount())); // 可能正在畫，等它畫完再收
      // 馬上畫好：引擎接著就要量高度、捲到新的一段
      api.E.store.untracked(() => flushSync(() => root.render(createElement(Game.Provider, { value: api }, createElement(View, { ...(text ? { text } : {}), ...more, ...api.props, api })))));
    });
}

/** 元件在哪裡都拿得到 api，不用一層一層傳下去。 */
export function useApi() {
  const api = useContext(Game);
  if (!api) throw new Error('useGame()、useApi() 只能用在 react() 接進來的元件裡。');
  return api;
}

/**
 * 讀遊戲狀態，變了就重畫：const 深度 = useGame((S) => S.深度)。
 * 拿到的是抄出來的一份，改它不會改到遊戲。要改就用 api.E.act() 或 api.E.choose()。
 */
export function useGame(read) {
  const { E, S } = useApi();
  const [, redraw] = useReducer((n) => n + 1, 0);
  const take = () => copy(read(S, E));
  const now = E.store.untracked(take);
  const shown = useRef(now);
  // 每次畫完都重新登記：read 可能用到元件自己的 props，看的欄位會跟著變
  useLayoutEffect(() => {
    shown.current = now;
    return E.store.effect(() => {
      const next = take();
      if (same(next, shown.current)) return;
      shown.current = next;
      redraw();
    });
  });
  return now;
}

const plain = (value) => value !== null && typeof value === 'object' && (Array.isArray(value) || [Object.prototype, null].includes(Object.getPrototypeOf(value)));

/** 一路讀到底，裡面哪一格變了才看得到。 */
function copy(value) {
  if (!plain(value)) return value;
  return Array.isArray(value) ? value.map(copy) : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, copy(one)]));
}

function same(a, b) {
  if (Object.is(a, b)) return true;
  if (!plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
}
