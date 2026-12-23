import { defineGame } from 'mise-engine';

/** 手機聊天：整頁換成一支手機，訊息用計時器一則一則冒出來。 */
export default defineGame({
  start: '一',
  flow: 'log', // 訊息一直往下接，不翻頁
  theme: 'light',
  clock: { start: '01:07' },
  state: { 狀態: '上線中', 貓名: '', 答應: false },
  npcs: { 小樹: { name: '小樹' } },
});
