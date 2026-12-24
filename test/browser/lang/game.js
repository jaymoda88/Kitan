import { defineGame } from 'mise-engine';

export default defineGame({
  start: '門口',
  state: { 名字: '' },
  stats: { 體力: { min: 0, max: 9, start: 5, tiers: [[0, '普通']] } },
  npcs: { 顏: { name: '顏姨' } },
  settings: { 難度: { options: ['輕鬆', '普通'] } },
  strings: { 存檔: '寫日記' },
  panels: { 告示: { region: 'right', title: '告示', mount: (el, { E }) => void (el.textContent = E.t('今天不收客')) } },
});
