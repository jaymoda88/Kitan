import { actorPanel } from './actor.js';
import { apiFactory } from './api.js';
import { autoSystem } from './auto.js';
import { answerMotion } from './calm.js';
import { audioSystem } from './audio.js';
import { devPanel } from './dev.js';
import { draw } from './draw.js';
import { continueButton, modsList, savesList, slotText } from './dialogs.js';
import { Images } from './images.js';
import { layoutSystem } from './layout.js';
import { attach, button, choicesPanel, float, logPanel, make, passageView, pastLog } from './prose.js';
import { scenePanel } from './scene.js';
import { stagePanel } from './stage.js';
import { applySettings, settingControl, settingsForm } from './settings.js';
import { placePanel, vitalsPanel } from './status.js';
import { Ticker } from './ticker.js';
import { timerSystem } from './timers.js';
import { tipSystem, windowSystem } from './windows.js';

/**
 * 畫面由面板組成，內建的也不例外。遊戲可以用同名面板取代任何一塊，設成 false 就是拿掉。
 * 面板只在開機時掛一次，之後不會因為換段落而被清掉，所以裡面放什麼套件都活得好好的。
 */
const MOUNTS = { place: placePanel, scene: scenePanel, vitals: vitalsPanel, tools: toolsPanel, stage: stagePanel, log: logPanel, choices: choicesPanel, actor: actorPanel };

function toolsPanel(el, { E, S, effect, open }) {
  el.classList.add('m-tools');
  if (E.config.undo > 0) {
    const back = button(E.t('回上一步'), () => E.back());
    const forward = button(E.t('往前一步'), () => E.forward());
    el.append(back, forward);
    effect(() => {
      void S._turn;
      back.disabled = !E.canBack;
    });
    effect(() => void (forward.hidden = !E.canForward)); // 退回來之後才會出現
  }
  el.append(button(E.t('存檔'), open.saves), button(E.t('設定'), open.settings));
}

export function mountApp(root, { E, saves, mods, restart, reload, images = new Images(E) }) {
  const { t } = E;
  const app = make('div', 'm-app');
  if (E.config.layout?.columns) app.style.setProperty('--m-columns', E.config.layout.columns);
  const notices = make('div', 'm-notices');
  notices.setAttribute('role', 'status');
  notices.popover = 'manual'; // 放進頂層，視窗開著時訊息才不會被蓋住
  app.append(notices);
  root.replaceChildren(app);

  const ticker = new Ticker();
  let cut = true; // 開場與讀檔時 NPC 直接就位，不從門口走進來

  function notify(text, isError = false, detail = '', at = '') {
    const node = make('div', `m-notice${isError ? ' is-error' : ''}`, text);
    if (detail) node.append(make('pre', '', detail));
    if (at) node.dataset.at = at; // 開發版點下去看劇本原文，見 dev.js
    notices.append(node);
    // 舊瀏覽器沒有頂層可以放，就搬進最上面的視窗裡
    if (!float(notices)) ([...document.querySelectorAll('dialog[open]')].at(-1) ?? app).append(notices);
    node.addEventListener('click', () => node.remove());
    setTimeout(() => node.remove(), isError ? 12000 : 2600);
  }

  function report({ error, where, soft }) {
    console.error(`[Kitan] ${where}`, error);
    // 詳細的說明是寫給作者的。玩家只看得到檔名和行號，回報時有用
    const place = /^[^\s（：]+:\d+/.exec(where)?.[0] ?? '';
    notify(soft ? t('有一塊畫面更新失敗。') : t('這一步出了問題，已經還原到按下之前。'), true, E.dev ? `${where}\n${error.message}` : place, where);
  }

  E.on('refused', ({ reasons }) => notify(reasons.map((why) => draw(E, why).textContent).join(t('；')), true));

  const open = { saves: () => E.open('saves'), settings: () => E.open('settings') };
  const makeApi = apiFactory({ E, images, ticker, notify, open, popup: (...args) => windows.open(...args), isCut: () => cut });

  E.on('error', report);

  const api = makeApi();
  answerMotion(api);
  const windows = windowSystem(app, api, {
    saves: { title: '存檔', mount: (el, own) => savesList(el, own, { saves, restart, done: own.close }) },
    settings: {
      title: '設定',
      mount(el, own) {
        settingsForm(el, own);
        return modsList(el, own, { mods, reload });
      },
    },
  });
  const tips = tipSystem(app, api);
  // 自己做視窗時，可以把內建的東西放進文字裡：{#setting 難度}、{#saves}、{#mods}
  E.mounts.set('@setting', (el, own) => (own.props.id === null ? settingsForm(el, own) : settingControl(el, own, own.props.id)));
  E.mounts.set('@saves', (el, own) => savesList(el, own, { saves, restart }));
  E.mounts.set('@continue', (el, own) => continueButton(el, own, saves, own.props.label));
  E.mounts.set('@log', (el, own) => pastLog(el, own));
  E.mounts.set('@mods', (el, own) => modsList(el, own, { mods, reload }));

  const auto = autoSystem(app, makeApi());
  const stage = layoutSystem(app, makeApi(), { settings: open.settings, openSaves: open.saves, restart, saves, auto });

  for (const def of E.panelList()) {
    const el = make('section', 'm-panel');
    el.dataset.panel = def.id;
    if (def.title) el.append(make('h2', 'm-panel-title', def.title));
    const body = def.title || def.shadow ? make('div') : el;
    if (body !== el) el.append(body);
    const target = def.shadow ? body.attachShadow({ mode: 'open' }) : body;
    if (def.shadow) tips.watch(target);
    stage.place(el, def.id, def.region);
    const scope = makeApi();
    const mount = def.passage ? (box, own) => passageView(box, own, def.passage) : (def.mount ?? MOUNTS[def.id]);
    attach(E, scope, `面板「${def.id}」`, () => mount(target, scope));
  }

  audioSystem(api);
  timerSystem(api);
  if (E.dev) devPanel(app, api);

  applySettings(app, api);
  // 遊戲名稱可以跟著劇情變
  api.effect(() => {
    if (E.title) document.title = E.dev ? `${E.title}（開發）` : E.title;
  });

  // 瞬間效果：給目標加上 class，動畫播完就拿掉。
  E.on('effect', ({ name, target }) => {
    const node = target === 'app' ? app : (app.querySelector(`[data-panel="${CSS.escape(target)}"]`) ?? app);
    const className = `do-${name}`;
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
    // 子元素的動畫播完也會冒泡到這裡，要等到自己的才算數。
    const done = (event) => {
      if (event.target !== node) return;
      node.classList.remove(className);
      node.removeEventListener('animationend', done);
    };
    node.addEventListener('animationend', done);
  });

  return {
    notify,
    /** 開場時問要不要接著上次玩。 */
    async askContinue() {
      const newest = await saves.newest();
      const close = windows.open({
        title: t('接著上次玩？'),
        mount(el, own) {
          const row = make('div', 'm-row');
          const go = make('span');
          continueButton(go, own, saves);
          row.append(go, button(t('從頭開始'), () => close()));
          el.append(slotText(E, newest), row);
        },
      });
    },
    /** 把「直接就位」的畫面更新做完，之後 NPC 才開始用走的。 */
    settle(work) {
      cut = true;
      try {
        work?.();
        E.store.flush();
      } finally {
        cut = false;
      }
    },
  };
}
