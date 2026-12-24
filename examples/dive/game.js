import { defineGame } from 'mise-engine';
import { react } from 'mise-engine/react';
import { animate, stagger } from 'animejs';
import '@fontsource-variable/noto-serif-tc';
import '@fontsource-variable/noto-sans-tc';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/dm-sans';
import { 壓載艙, 手冊, 拖曳, 按住, 收訊, 照片, 聲納, 裝備, 開關 } from './ui/元件.jsx';

const 零件 = {
  燈: { 重: 1, 說明: '兩盞探照燈' },
  手臂: { 重: 2, 說明: '夾得起一顆雞蛋，也剪得斷鋼索' },
  電池: { 重: 2, 說明: '多撐一倍時間' },
  裝甲: { 重: 3, 說明: '觀景窗外再加一圈鋼' },
};
const 漂 = { y: 5, period: 5200 };

export default defineGame({
  start: '維修井',
  clock: { start: '05:40' },
  state: { 裝: [], 拍過: false, 看過: false },
  stats: {
    深度: { start: 0, min: 0, max: 2000, order: 1, format: (v) => String(Math.round(v)), tiers: [[0, '公尺']] },
    電力: { start: 100, min: 0, max: 100, warn: 25, order: 2, format: (v) => String(Math.round(v)), tiers: [[0, '%']] },
    外殼: { start: 100, min: 0, max: 100, warn: 40, order: 3, format: (v) => String(Math.round(v)), tiers: [[0, '%']] },
    載重: { start: 0, min: 0, max: 5, int: true, order: 4, format: (v) => `${v}/5`, tiers: [[0, '單位']] },
  },
  data: { 零件 },

  // 選項的長相：海報那一套用自己的 HTML，其他照預設
  choice: (item, E) => (E.S._layout === '海報' ? '<b data-part="label"></b><small data-part="hint"></small><small data-part="cost"></small>' : null),

  // React 元件接在哪裡。元件寫在 ui/，動畫來自 React Bits
  mounts: { 聲納: react(聲納), 壓載艙: react(壓載艙), 照片: react(照片) },
  textFx: { 收訊: react(收訊) },
  groups: { 零件: { mount: react(裝備), quiet: true }, 出發: { mount: react(按住) } },
  controls: { toggle: react(開關), range: react(拖曳) },
  dialogs: { 手冊: { title: '手冊', mount: react(手冊) } },

  panels: {
    // 海報的大字：幾個字就分成幾份，剛好撐滿寬度。換地方時一個一個掉下來
    大字: {
      region: '海報',
      mount(el, { E, S, effect }) {
        const 列 = el.appendChild(document.createElement('div'));
        effect(() => {
          const 字 = [...(E.scenes.get(S._scene ?? '')?.name ?? '')].map((c) => Object.assign(document.createElement('span'), { textContent: c }));
          列.style.setProperty('--n', String(字.length));
          列.replaceChildren(...字);
          if (document.documentElement.dataset.motion === 'full') animate(字, { y: ['-110%', '0%'], duration: 700, delay: stagger(90), ease: 'outExpo' });
        });
      },
    },
  },

  // npm 套件接在引擎的時機上。wait() 裡的動畫播完，引擎才繼續
  on: {
    leave({ el, wait, still }, E) {
      if (still || E.S._layout !== '海報') return;
      wait(animate(el, { x: '-60vw', rotate: -7, duration: 420, ease: 'inExpo' }));
    },
    render({ el }, E) {
      if (document.documentElement.dataset.motion !== 'full') return;
      if (E.S._layout === '直排') animate(el, { clipPath: ['inset(0 0 0 100%)', 'inset(0 0 0 0%)'], duration: 900, ease: 'outQuad', onComplete: () => el.style.removeProperty('clip-path') });
    },
    'layout:leave'({ el, wait, still }) {
      if (still) return;
      const 幕 = Object.assign(document.createElement('div'), { className: '幕' });
      el.append(幕);
      wait(animate(幕, { scaleY: [0, 1], duration: 380, ease: 'inOutExpo' }));
    },
    layout({ el }) {
      const 幕 = el.querySelector('.幕');
      if (幕) animate(幕, { y: ['0%', '-100%'], duration: 480, ease: 'inOutExpo', onComplete: () => 幕.remove() });
    },
  },

  actor: {
    name: '十一號艇',
    size: [420, 640],
    layers: [
      { id: '艇', z: 0, src: '艇.svg' },
      ...Object.keys(零件).map((名, i) => ({ id: 名, z: 10 + i, src: `${名}.svg`, when: (S) => S.裝.includes(名) })),
    ],
  },

  scenes: {
    井: { name: '維修井', size: [960, 600], layers: [{ src: '井.svg' }, { src: '艇-吊.svg', x: 350, y: 116, sway: { y: 3, period: 4600 } }] },
    海面: { name: '海面', size: [960, 600], layers: [{ src: '海面.svg' }, { src: '艇-潛.svg', x: 250, y: 250, sway: { y: 12, period: 3600 } }] },
    海溝: { name: '海溝', size: [960, 600], layers: [{ src: '海溝.svg' }, { src: '艇-潛.svg', x: 350, y: 110, sway: 漂 }] },
    石陣: { name: '石陣', size: [960, 600], layers: [{ src: '石陣.svg' }, { src: '艇-潛.svg', x: 350, y: 20, sway: 漂 }] },
  },
});
