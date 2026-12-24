import { defineGame } from 'mise-engine';

/**
 * UI preset 示範：劇本只有一份，畫面有十種。
 * 五個 preset 原樣，加上五個「只換一半」的版本。劇本裡用 @layout 換。
 */
export default defineGame({
  start: '圓頂',
  clock: { start: '01:10' },
  state: { 畫面: '三欄', 改過: false, 開: false, 圍巾: false, 紀錄: [] },
  stats: {
    精神: { start: 70, min: 0, max: 100, warn: 25, color: '#e9a24f', perHour: -9, format: (v) => String(Math.round(v)) },
    星圖: { start: 0, min: 0, max: 4, int: true, color: '#7fd1b9', format: (v) => `${v}／4` },
  },

  layout: { preset: '三欄' },
  layouts: {
    // 每一個都只寫要換的幾塊，沒寫到的照 preset
    三欄改: { preset: '三欄', 上: '頭條', 左: ['scene', '儀表'], 右: ['觀測簿', 'tools'] },
    側欄改: { preset: '側欄', 左: ['名牌.html', '儀表', '觀測簿', 'tools'], 右: ['scene', 'actor'] },
    小說改: { preset: '視覺小說', 上: '頭條', 左: false, 右: '觀測簿', 下: ['log', 'choices', '換畫面', 'tools'] },
    手機改: { preset: '手機', 上: '頭條', 左: '儀表', 右: '觀測簿', 下: ['choices', '換畫面'] },
    書頁改: { preset: '書頁', 背景: 'scene', 上: '頭條', 左: 'actor', 右: ['觀測簿', '儀表'] },
  },

  actor: {
    name: '岑溪',
    size: [300, 480],
    vars: (S) => ({ 臉: S.精神 < 25 ? '累' : '平靜' }),
    looks: { 微笑: { 臉: '微笑' }, 專注: { 臉: '專注' } },
    layers: [
      { id: '身體', z: 0, src: '人-身.svg', sway: { y: 1.5, period: 4200 } },
      { id: '臉', z: 10, src: '人-臉-{臉}.svg', sway: { y: 1.5, period: 4200 } },
      { id: '頭髮', z: 20, src: '人-髮.svg', sway: { y: 1.5, period: 4200 } },
      { id: '圍巾', z: 30, src: '人-圍巾.svg', when: (S) => S.圍巾, sway: { y: 1.5, period: 4200 } },
    ],
  },

  npcs: {
    老段: {
      name: '老段', color: '#c9b48a',
      sprite: { src: '老段.svg', w: 80, h: 154, foot: [40, 147], anims: { idle: { row: 0, count: 4, fps: 3 }, walk: { row: 1, count: 4, fps: 6 }, wipe: { row: 2, count: 4, fps: 4 } } },
      idle: [{ anim: 'idle' }],
      acts: { 擦鏡片: { anim: 'wipe', label: '在擦鏡片' } },
      schedule: (S) => (S.星圖 >= 2 ? { at: '露台', spot: '欄杆' } : { at: '圓頂', spot: '鏡子旁', act: '擦鏡片' }),
    },
  },
  scenes: {
    圓頂: {
      name: '圓頂', size: [640, 360],
      layers: [{ src: (S) => `圓頂-${S.開 ? '開' : '關'}.svg` }, { fx: 'dust', count: 20 }],
      spots: { 鏡子旁: { x: 430, y: 330, face: 'left' }, 門口: { x: 570, y: 312, exit: true } },
      light: (S) => ({ ambient: S.開 ? '#b9bfe0' : '#8f93ad', lamps: [{ x: 120, y: 220, r: 170, color: '#c08a4a', flicker: 0.04 }] }),
    },
    露台: {
      name: '露台', size: [640, 360],
      layers: [{ src: '露台.svg' }, { fx: 'snow', count: 26, speed: 14 }],
      spots: { 欄杆: { x: 250, y: 326 }, 門口: { x: 500, y: 316, exit: true } },
    },
  },
});
