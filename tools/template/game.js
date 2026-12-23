import { defineGame } from 'mise-engine';

export default defineGame({
  id: 'my-game', // 存檔用的識別，上線後不要改
  version: 1,
  title: '我的遊戲',
  start: '房間',
  clock: { start: '08:00' },

  stats: {
    體力: { min: 0, max: 100, start: 80, perHour: -4, tiers: [[0, '力竭'], [30, '疲倦'], [70, '有精神']] },
    金錢: { min: 0, start: 40 },
  },
  state: { 包包: [] },

  scenes: { 房間: { name: '房間', size: [240, 144] }, 街上: { name: '街上', size: [240, 144] } },
});
