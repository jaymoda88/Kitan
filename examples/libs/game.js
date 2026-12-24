import { defineGame } from 'kitan';
import 'animate.css'; // 純 CSS 套件：打包時自動放進 vendor 圖層
import { blocks } from './widgets/blocks.js';
import { notes } from './widgets/notes.js';
import { tank } from './widgets/tank.js';
import { trend } from './widgets/trend.js';

const AREAS = ['入口', '動畫區', '圖表區', '水族區', '舊工具區'];
const KEEP = 24; // 走勢圖只留最近幾步

export default defineGame({
  id: 'mise-libs', // 存檔靠這個代號找，引擎改名後也不要換
  version: 1,
  title: '套件展示間',
  start: '入口',

  stats: {
    亮度: { min: 0, max: 100, start: 60, color: '#d9703a' },
    人潮: { min: 0, max: 100, start: 20, color: '#2f9ec4' },
    魚: { min: 0, max: 8, start: 3, int: true, bar: false, format: (v) => `${v} 條` },
  },
  // 圖表的資料放在狀態裡，所以存檔、讀檔、回上一步時，圖都會跟著對。
  state: { 走勢: [], 便條: ['小心輕放。'] },

  // 面板：開機掛一次，換段落不會重建。
  panels: {
    水族箱: { region: 'left', order: 20, title: '水族箱（pixi.js）', mount: tank },
    走勢: { region: 'right', order: 10, title: '走勢（chart.js）', mount: trend },
  },
  // 文字內元件：@mount 名稱。離開段落時引擎會收掉，元件在 cleanup 裡把套件關乾淨。
  mounts: { 方塊: blocks, 魚缸: tank, 便條: notes },
  layout: { hide: ['scene', 'actor'], columns: 'minmax(260px, 320px) minmax(0, 1fr) minmax(280px, 360px)' },
  groups: { 展區: { compact: true, order: 9 } },

  actions: Object.fromEntries(
    AREAS.map((name) => [`去${name}`, { label: name, group: '展區', when: (S) => S._passage !== name, goto: name }]),
  ),

  on: {
    'turn:after'({ first }, E) {
      const { S } = E;
      const now = { 步: S._turn, 亮度: S.亮度, 人潮: S.人潮 };
      if (first) S.走勢.push(now);
      else S.走勢[S.走勢.length - 1] = now; // 中途改道時，同一步會來第二次
      if (S.走勢.length > KEEP) S.走勢.shift();
    },
  },

  probes: { 貼便條: (E) => E.act(() => E.fn.貼便條(E, '測試')) },
  helpers: {
    貼便條(E, text) {
      E.S.便條.push(text);
      if (E.S.便條.length > 6) E.S.便條.shift();
    },
  },
});
