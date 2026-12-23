import { actorPanel } from './actor.js';
import { apiFactory } from './api.js';
import { audioSystem } from './audio.js';
import { devPanel } from './dev.js';
import { savesDialog, settingsDialog } from './dialogs.js';
import { Images } from './images.js';
import { layoutSystem } from './layout.js';
import { attach, choicesPanel, logPanel, make } from './prose.js';
import { scenePanel } from './scene.js';
import { placePanel, vitalsPanel } from './status.js';
import { Ticker } from './ticker.js';
import { timerSystem } from './timers.js';
import { BUILTIN_PANELS } from '../core/layout.js';

/**
 * 畫面由面板組成，內建的也不例外。遊戲可以用同名面板取代任何一塊，設成 false 就是拿掉。
 * 面板只在開機時掛一次，之後不會因為換段落而被清掉，所以裡面放什麼套件都活得好好的。
 */
const MOUNTS = { place: placePanel, scene: scenePanel, vitals: vitalsPanel, tools: toolsPanel, log: logPanel, choices: choicesPanel, actor: actorPanel };

function toolsPanel(el, { E, S, effect, open }) {
  el.classList.add('m-tools');
  const button = (text, onClick) => {
    const node = make('button', 'm-button', text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    el.append(node);
    return node;
  };
  if (E.config.undo > 0) {
    const back = button('回上一步', () => E.back());
    effect(() => {
      void S._turn;
      back.disabled = !E.canBack;
    });
  }
  button('存檔', open.saves);
  button('設定', open.settings);
}

export function mountApp(root, { E, saves, settings, mods, restart, reload }) {
  const app = make('div', 'm-app');
  if (E.config.layout?.columns) app.style.setProperty('--m-columns', E.config.layout.columns);
  const notices = make('div', 'm-notices');
  notices.setAttribute('role', 'status');
  notices.popover = 'manual'; // 放進頂層，視窗開著時訊息才不會被蓋住
  app.append(notices);
  root.replaceChildren(app);

  const images = new Images(E);
  const ticker = new Ticker();
  let cut = true; // 開場與讀檔時 NPC 直接就位，不從門口走進來

  function notify(text, isError = false, detail = '') {
    const node = make('div', `m-notice${isError ? ' is-error' : ''}`, text);
    if (detail) node.append(make('pre', '', detail));
    notices.append(node);
    if (notices.matches(':popover-open')) notices.hidePopover();
    notices.showPopover();
    node.addEventListener('click', () => node.remove());
    setTimeout(() => node.remove(), isError ? 12000 : 2600);
  }

  function report({ error, where, soft }) {
    console.error(`[Mise] ${where}`, error);
    notify(soft ? '有一塊畫面更新失敗。' : '這一步出了問題，已經還原到按下之前。', true, `${where}\n${error.message}`);
  }

  const open = {
    saves: () => savesDialog({ E, saves, notify, restart }),
    settings: () => settingsDialog({ settings, mods, notify, reload }),
  };

  const makeApi = apiFactory({ E, images, ticker, settings, notify, open, isCut: () => cut });

  E.on('error', report);

  const stage = layoutSystem(app, makeApi(), { ...open, restart });

  const panels = new Map(Object.entries(BUILTIN_PANELS).map(([id, def]) => [id, { id, ...def, mount: MOUNTS[id] }]));
  for (const [id, def] of E.panels) {
    if (def === false) panels.delete(id);
    else panels.set(id, { ...panels.get(id), ...def });
  }
  for (const id of E.config.layout?.hide ?? []) panels.delete(id);
  const mount = (def) => {
    const el = make('section', 'm-panel');
    el.dataset.panel = def.id;
    if (def.title) el.append(make('h2', 'm-panel-title', def.title));
    const body = def.title || def.shadow ? make('div') : el;
    if (body !== el) el.append(body);
    const target = def.shadow ? body.attachShadow({ mode: 'open' }) : body;
    stage.place(el, def.id, def.region ?? 'right');
    const scope = makeApi();
    attach(E, scope, `面板「${def.id}」`, () => def.mount(target, scope));
  };
  [...panels.values()].sort((a, b) => (a.order ?? 50) - (b.order ?? 50)).forEach(mount);

  const api = makeApi();
  audioSystem(api);
  timerSystem(api);
  if (E.dev) devPanel(app, api);

  const applySettings = () => {
    for (const node of [app, document.documentElement]) node.dataset.motion = settings.get('motion');
    app.style.setProperty('--m-size', settings.get('size'));
    ticker.setMotion(settings.get('motion'));
  };
  settings.onChange = () => {
    applySettings();
    E.emit('settings');
  };
  applySettings();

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
