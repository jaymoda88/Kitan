import { defineGame } from 'mise-engine';

export const heard = [];
globalThis.heard = heard;

/** 0.0.5「介面全部能自訂」的檢查用小遊戲。檢查寫在 ../checks-ui.js。 */
export default defineGame({
  id: 'mise-ui-checks',
  on: { error: ({ where }) => void (globalThis.uiFaults ??= []).push(where) },
  version: 1,
  title: (S) => `港口・${S.章}`,
  start: '碼頭',
  state: { 包包: ['繩', '燈', '刀'], 章: '一', 錢: 10, 數: 1 },
  stats: { 力氣: { min: 0, max: 20, start: 3 } },
  settings: {
    難度: { type: 'list', options: ['輕鬆', '普通', '困難'], start: '普通', desc: '影響價錢', onInit: (value) => heard.push(`一開始${value}`), onChange: (value) => heard.push(`改成${value}`) },
    血腥: { type: 'toggle', label: '血腥描寫' },
    字速: { min: 10, max: 90, step: 10, start: 40 },
    隱藏: { type: 'toggle', when: (S) => S.錢 > 100 },
    theme: { options: { dark: '夜', light: '紙' } },
  },
  dialogs: {
    地圖集: {
      title: '地圖集',
      class: '圖',
      mount(el, { props, close }) {
        el.innerHTML = `<p id="圖">${props.哪裡 ?? '全部'}</p><button id="收">收起來</button>`;
        el.querySelector('#收').addEventListener('click', close);
      },
    },
  },
  strings: { 存檔: '寫日記', 回上一步: '反悔' },
  panels: {
    影子: { region: 'right', shadow: true, mount: (el, api) => api.passage(el, '影子') },
    卡片: {
      region: 'right',
      title: '卡片',
      mount(el, api) {
        globalThis.panelApi = api;
        api.passage(el, '數字卡', { 名: '金' });
      },
    },
  },
});
