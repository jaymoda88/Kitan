import { defineGame } from 'mise-engine';

const 上限 = 12;

/** 山與港：貨物和路上的事件都在 data/，改表格就能改遊戲。 */
export default defineGame({
  start: '出發',
  theme: 'light',
  state: { 地點: '山上', 天: 1, 天氣: '晴', 行情: 0, 包: {}, 名聲: 0, 排: '名' },
  stats: { 錢: { start: 120, min: 0, int: true } },
  saves: { slots: 6, note: (S) => `${S.地點}，${S.錢} 元` },
  helpers: {
    上限,
    /** 今天的價錢：表上的數字，加上今天的行情和天氣。 */
    價(貨, 地, 行情, 天氣) {
      const 濕 = 天氣 === '雨' && 貨.名 === '乾香菇' ? 0.8 : 1;
      return Math.max(1, Math.round(貨[地] * (1 + 行情 * 0.07) * 濕));
    },
    重: (包, 表) => 表.reduce((sum, 貨) => sum + (包[貨.名] ?? 0) * 貨.重, 0),
    排好: (表, 排, 地) => [...表].sort((a, b) => (排 === '名' ? 0 : 排 === '便宜的在前' ? a[地] - b[地] : a.重 - b.重)),
  },
});
