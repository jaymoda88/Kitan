import type { Api, Engine, State } from './index.js';

/** 把 React 元件變成 mount：面板、@mount、視窗、文字特效、controls、groups 都能用。元件收到 props 和 api */
export function react(View: (props: any) => any, props?: Record<string, any>): (el: any, api: Api) => Promise<never>;
/** 讀遊戲狀態，變了就重畫。拿到的是抄出來的一份 */
export function useGame<T>(read: (S: State, E: Engine) => T): T;
/** 這個元件的 api */
export function useApi(): Api;
