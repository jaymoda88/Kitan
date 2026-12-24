import { defineGame } from 'mise-engine';
import { scenes } from './scenes.js';
import { npcs } from './npcs.js';
import { actors } from './actors.js';
import { ledger, wardrobe } from './widgets.js';

const LAST_CALL = 22 * 60; // 末班渡輪 22:00 進港
const JOBS = ['沙包', '湯', '纜繩', '燈'];

export default defineGame({
  id: 'harbor-inn',
  version: 1,
  start: '開場',
  title: '雨港旅店',
  clock: { start: '19:00', phases: [['05:00', '清晨'], ['08:00', '白天'], ['17:00', '黃昏'], ['19:00', '夜晚']] },

  // ---- 數值：宣告一次，左側面板、上下限、代價檢查、存檔都會自動處理 ----
  stats: {
    體力: { min: 0, max: 100, start: 74, format: (v) => String(Math.round(v)), perHour: -5, warn: 25, tiers: [[0, '快站不住'], [25, '疲倦'], [55, '還行'], [80, '精神好']] },
    體溫: {
      min: 33, max: 37, start: 36.6, warn: 35, color: '#ee8148',
      format: (v) => `${v.toFixed(1)}°C`,
      // 衣服濕著就一路失溫；乾了會慢慢回暖，在廚房回得更快。
      perHour: (S) => (S.濕 > 15 ? -S.濕 / 32 : S._scene === '廚房' ? 2.4 : 0.8),
      tiers: [[33, '發抖'], [35, '手腳冰'], [36, '正常']],
    },
    濕: { label: '淋濕', format: (v) => String(Math.round(v)), min: 0, max: 100, start: 0, color: '#6fa3bd', perHour: (S) => (S._scene === '廚房' ? -70 : S._scene === '碼頭' ? 0 : -18), tiers: [[0, '乾的'], [15, '微濕'], [45, '濕透'], [80, '在滴水']] },
    準備: { label: '準備', computed: (S) => JOBS.filter((job) => S.完成[job]).length, min: 0, max: JOBS.length, format: (v) => `${v}／${JOBS.length}` },
  },
  // 巢狀的數值也能有規則：每個人的交情都是 0~5。
  shape: { 人: { '*': { 交情: { min: 0, max: 5, int: true } } } },
  state: {
    人: { 顏: { 交情: 2 }, 老陳: { 交情: 1 }, 郁生: { 交情: 0 } },
    穿: { 雨衣: false, 圍裙: true, 圍巾: false, 提燈: false },
    完成: { 沙包: false, 湯: false, 纜繩: false, 燈: false },
    燈油: false,
    鏡片: false,
    料備好: false,
    渡輪: false,
  },

  // ---- 主角立繪：圖層由下往上疊 ----
  actor: {
    name: '岑',
    size: [128, 200],
    pixelated: true,
    vars: (S) => ({
      eyes: S.體力 < 25 ? 'half' : 'open',
      brow: S.體溫 < 35 ? 'worry' : 'calm',
      mouth: S.體溫 < 35 ? 'frown' : 'flat',
      hair: S.濕 >= 45 ? 'wet' : 'dry',
    }),
    looks: {
      平靜: {},
      微笑: { mouth: 'smile', eyes: 'half' },
      擔心: { brow: 'worry', mouth: 'flat' },
      專心: { brow: 'firm', mouth: 'flat' },
      吃驚: { brow: 'up', mouth: 'open', eyes: 'open' },
      斜看: { eyes: 'side', brow: 'up', mouth: 'smile' },
    },
    layers: [
      { id: '後髮', z: 0, src: 'hero/hair-back.png', sway: { y: 0.6, period: 3800 } },
      { id: '身體', z: 10, src: 'hero/body.png' },
      { id: '圍裙', z: 20, src: 'hero/apron.png', when: (S) => S.穿.圍裙 && !S.穿.雨衣 },
      { id: '雨衣', z: 30, src: 'hero/coat.png', when: (S) => S.穿.雨衣, tint: '#e0b03a' }, // 灰階圖＋染色
      { id: '提燈', z: 35, src: 'hero/lantern.png', when: (S) => S.穿.提燈, frames: { count: 4, fps: 7 } },
      { id: '圍巾', z: 40, src: 'hero/scarf.png', when: (S) => S.穿.圍巾, tint: '#b3473a' },
      { id: '眼睛', z: 50, src: 'hero/eyes-{eyes}.png', blink: { src: 'hero/eyes-closed.png' } },
      { id: '嘴', z: 51, src: 'hero/mouth-{mouth}.png' },
      { id: '頭髮', z: 60, src: 'hero/hair-{hair}.png' },
      { id: '眉', z: 61, src: 'hero/brow-{brow}.png' },
      { id: '水滴', z: 90, draw: drips },
    ],
    describe: (S) => {
      const on = Object.keys(S.穿).filter((item) => S.穿[item]);
      return [`${on.length ? `${on.join('、')}，` : ''}底下是灰色長袖和工作褲。`, S.濕 >= 80 ? '頭髮貼在臉上，水一直往下滴。' : S.濕 >= 45 ? '衣服濕了一大片。' : null];
    },
  },

  actors, // 其他人的立繪，劇本用 @show 請上台
  npcs,
  scenes,
  mounts: { 登記簿: ledger },
  panels: { 穿著: { region: 'right', order: 20, title: '穿著', mount: wardrobe } },
  probes: { 換穿著: (E, pick) => E.act(() => { const item = Object.keys(E.S.穿)[pick(4)]; E.S.穿[item] = !E.S.穿[item]; }) },
  groups: { 移動: { compact: true, order: 9 } },
  layout: { columns: 'minmax(280px, 360px) minmax(0, 1fr) minmax(240px, 300px)' },

  // ---- 自動出現的行動：不用寫進每個段落 ----
  actions: {
    歇一下: {
      label: '坐下來歇一會',
      group: '當下',
      where: ['大廳', '廚房'],
      when: (S) => S.體力 < 60 && S._passage !== '登記簿',
      cost: { time: 20 },
      run: (o, S) => {
        S.體力 += 14;
        o.w('<p>你坐了一會，聽窗框在風裡一下一下地響。</p>');
      },
    },
  },

  helpers: {
    剩下: (S) => Math.max(0, LAST_CALL - S._time),
    /** 去外面一趟會淋多濕。 */
    淋雨(E, 分鐘) {
      E.S.濕 += (E.S.穿.雨衣 ? 0.45 : 2.6) * 分鐘;
    },
  },

  on: {
    // 每一步結束後檢查：時間到、或是冷到撐不住，就改道。
    'turn:after'({ o }, E) {
      const { S } = E;
      if (o.passage?.tags.includes('結局') || S._passage === '開場') return;
      if (S._time >= LAST_CALL) o.goto('渡輪');
      else if (S.體溫 <= 34 && S._passage !== '發冷') o.goto('發冷');
    },
  },
});

/** 自己畫的圖層：越濕，水滴越多。 */
function drips(ctx, { t, S, w, h }) {
  const count = Math.floor(S.濕 / 14);
  ctx.fillStyle = '#a9cfdc';
  for (let i = 0; i < count; i++) {
    const p = (t / (1500 + i * 130) + i * 0.37) % 1;
    const x = 34 + ((i * 47) % (w - 68));
    const y = 70 + ((i * 31) % 40) + p * p * (h - 90);
    ctx.globalAlpha = 0.85 * (1 - p * 0.6);
    ctx.fillRect(Math.round(x), Math.round(y), 1, p > 0.3 ? 3 : 2);
  }
  ctx.globalAlpha = 1;
}
