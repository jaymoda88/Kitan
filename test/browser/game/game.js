import { defineGame } from 'mise-engine';

export const seen = { mounts: 0, frames: 0, renders: [], cleanups: 0 };
globalThis.seen = seen;

/** 有輸入框、iframe、畫布、自己會捲的清單。換版面時這些都不能重來。 */
function machine(el, api) {
  const { cleanup } = api;
  seen.api = api;
  seen.mounts++;
  el.innerHTML = '<input id="打字"><iframe id="內頁" width="60" height="30" srcdoc="<p>內頁</p>"></iframe><canvas width="8" height="8"></canvas><div id="清單" style="height:40px;overflow:auto"><div style="height:400px">長</div></div>';
  el.querySelector('iframe').addEventListener('load', () => seen.frames++);
  el.querySelector('canvas').getContext('2d').fillRect(0, 0, 8, 8);
  cleanup(() => el.replaceChildren());
}

/** 給瀏覽器檢查用的小遊戲。檢查寫在 ../checks.js。 */
export default defineGame({
  id: 'mise-browser-checks',
  version: 1,
  title: '瀏覽器檢查',
  start: '影音',
  clock: { start: '08:00' },
  state: { 衣: '雨衣', 簡介: '<b>好</b>', 數: 1, 網址: 'java\tscript:window.pwn=1' },
  stats: { 體力: { min: 0, max: 20, start: 12, warn: 5 } },
  npcs: { 明: { name: '阿明', color: '#8fc0ae' }, 暗: { name: '阿暗', color: '#5a1020' } },
  scenes: { 屋: { name: '小屋' } },
  panels: { 機器: { region: 'right', order: 1, title: '機器', mount: machine } },
  actions: { 喝水: { label: '喝水', when: (S) => S.體力 < 20, run: (o, S) => { S.體力 += 1; } } },
  on: {
    render({ el, passage, cleanup }) {
      seen.renders.push(passage);
      el.dataset.done = Number(el.dataset.done ?? 0) + 1;
      cleanup(() => seen.cleanups++);
    },
  },
});
