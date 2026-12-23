import { defineGame } from 'mise-engine';
import 說明 from './說明.md';
import 著色 from './色.glsl';

/** 0.0.6「檔案、存檔、記憶」的檢查用小遊戲。檢查寫在 ../checks-files.js。 */
export default defineGame({
  id: 'mise-file-checks',
  version: 1,
  start: '標題',
  state: { 錢: 10, 戰: false, 包: [], 說明: '一般的字' },
  helpers: { 說明, 著色 },
  async preload(E) {
    const bar = () => ({ 進度: document.querySelector('#mise progress')?.value, 字: document.querySelector('[data-percent]')?.textContent });
    globalThis.loading = { 封面: Boolean(document.querySelector('#封面')?.src.startsWith('data:')), 開始: bar() };
    new MutationObserver(() => (globalThis.loading.最後 = bar())).observe(document.querySelector('[data-percent]'), { childList: true });
    void E;
    return ['紅.png', '*.wav', '沒有.png'];
  },
  saves: { slots: 3, autos: 2, resume: 'ask', allow: (S) => (S._passage === '標題' ? '還沒開始' : !S.戰 || '戰鬥中不能存檔'), note: (S) => `有 ${S.錢} 元` },
  layout: { hide: ['scene', 'actor'] },
});
