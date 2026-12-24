import { defineGame } from 'mise-engine';
import '@fontsource-variable/noto-sans-tc';
import { 星座 } from './ui/星座.js';

const 滿 = 40;

export default defineGame({
  start: '開場',
  flow: 'log', // 舊的留著給「紀錄」看，畫面上用 style.css 藏起來
  clock: { start: '02:20' },
  state: {
    圖: '話筒',
    // 聽到什麼：每一項都是粒子拼出來的一塊
    聽: { 牆: false, 總機: false, 引擎: false, 燈塔: false, 兒子: false, 車: false, 桅: false, 淹: false },
    舊港: false, 派車: '', 燈: false,
    霞走: false, 霞斷: false, 說過斷線: false,
    船: '漂', // 漂、回港、衝（看不到堤防還是去了）、接人
    回來: [],
  },
  stats: { 電: { start: 滿, min: 0, max: 滿, int: true, warn: 10, format: (v) => `${v} 分` } },

  // 選項只有字，三條線前面多一個亮著的燈。哪一組是紫色的按鈕，寫在 style.css
  choice: ({ group, label }) => `${group === '線' ? `<i class="燈號" data-線="${label}"></i>` : ''}<b data-part="label"></b><small data-part="hint"></small><small data-part="cost"></small>`,

  panels: {
    // 粒子。S.圖 決定是哪一張，S.聽 決定拼出幾塊
    星: {
      mount(el, { S, effect, on, cleanup }) {
        const 布 = el.appendChild(document.createElement('canvas'));
        布.setAttribute('aria-hidden', 'true');
        const 場 = 星座(布, { still: () => document.documentElement.dataset.motion !== 'full' });
        effect(() => 場.換(S.圖, S));
        effect(() => 場.電(S.電 / 滿));
        on('render', () => 場.跳());
        cleanup(() => 場.收());
      },
    },
    // 一分鐘一個三角形
    電池: {
      mount(el, { S, effect }) {
        el.setAttribute('role', 'img');
        const 格 = Array.from({ length: 滿 }, () => el.appendChild(document.createElement('i')));
        effect(() => {
          el.setAttribute('aria-label', `電池剩 ${S.電} 分鐘`);
          el.dataset.low = S.電 <= 10 ? 'yes' : 'no';
          格.forEach((一, i) => 一.classList.toggle('滅', i >= S.電));
        });
      },
    },
  },

  on: {
    // 標題長短差很多：一口氣超過八個字的縮小一級，開頭是引號的往左掛出去
    render({ el }) {
      for (const 題 of el.querySelectorAll('h1')) {
        const 字 = 題.textContent;
        const 最長 = Math.max(...字.split(/(?<=[，！？、])/).map((句) => [...句].length));
        題.classList.toggle('長', 最長 > 8);
        題.classList.toggle('斷', 最長 > 10); // 平常只在標點換行，太長的才准斷在句子中間
        題.classList.toggle('引', 字.startsWith('「'));
        if (document.documentElement.dataset.motion === 'full') 題.animate([{ opacity: 0, transform: 'translateY(.18em)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      }
    },
    // 山腳那面牆不等人。只有你還在跟她講話的時候，線不會斷
    'turn:after'(_, { S }) {
      if (S.電 <= 12 && S.圖 !== '霞' && !S.霞走 && S.派車 !== '山腳') S.霞斷 = true;
    },
  },
});
