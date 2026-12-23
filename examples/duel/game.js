import { defineGame } from 'mise-engine';

/** 標題畫面與戰鬥：同一個遊戲裡有兩個完全不同的版面，還有跨周目的記憶。 */
export default defineGame({
  start: '標題',
  undo: 1, // 戰鬥只能反悔一次
  state: { 層: 0, 招: 0, 守: false, 藥: 2 },
  stats: {
    血: { start: 30, min: 0, max: 30, int: true },
    敵血: { start: 0, min: 0, max: 40, int: true },
    蓄: { start: 0, min: 0, max: 2, int: true },
  },
  saves: {
    allow: (S) => (S._passage === '標題' ? '還沒開始' : S._passage !== '交手' || '交手的時候不能存檔'),
    note: (S) => `第 ${S.層 + 1} 層，血 ${S.血}`,
  },
});
