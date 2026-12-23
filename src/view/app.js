import { actorPanel } from './actor.js';
import { audioSystem } from './audio.js';
import { devPanel } from './dev.js';
import { savesDialog, settingsDialog } from './dialogs.js';
import { Images } from './images.js';
import { attach, choicesPanel, logPanel, make } from './prose.js';
import { scenePanel } from './scene.js';
import { placePanel, vitalsPanel } from './status.js';
import { Ticker } from './ticker.js';

/**
 * 畫面由面板組成，內建的也不例外。遊戲可以用同名面板取代任何一塊，設成 false 就是拿掉。
 * 面板只在開機時掛一次，之後不會因為換段落而被清掉，所以裡面放什麼套件都活得好好的。
 */
export const PANELS = {
  place: { region: 'left', order: 10, mount: placePanel },
  scene: { region: 'left', order: 20, mount: scenePanel },
  vitals: { region: 'left', order: 30, mount: vitalsPanel },
  tools: { region: 'left', order: 90, mount: toolsPanel },
  log: { region: 'center', order: 10, mount: logPanel },
  choices: { region: 'center', order: 20, mount: choicesPanel },
  actor: { region: 'right', order: 10, mount: actorPanel },
};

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
  const { S, store } = E;
  const app = make('div', 'm-app');
  if (E.config.layout?.columns) app.style.setProperty('--m-columns', E.config.layout.columns);
  const regions = {
    left: make('aside', 'm-region m-left'),
    center: make('main', 'm-region m-center'),
    right: make('aside', 'm-region m-right'),
    overlay: make('div', 'm-region m-overlay'),
  };
  regions.center.dataset.scroll = '';
  const notices = make('div', 'm-notices');
  notices.setAttribute('role', 'status');
  notices.popover = 'manual'; // 放進頂層，視窗開著時訊息才不會被蓋住
  app.append(...Object.values(regions), notices);
  root.replaceChildren(app);
  // 三欄本身是固定的，只有欄內捲動；要讓鍵盤也捲得動。
  regions.center.tabIndex = -1;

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

  /**
   * 每塊面板、每個元件拿到自己的一份工具；收掉時，它開的 effect 與監聽也一起收。
   * 非同步初始化的套件可能在收掉之後才跑到這裡：那時登記的不算數，清理的工作馬上做。
   */
  function makeApi() {
    const undo = new Set();
    const leaving = new AbortController();
    const gone = () => leaving.signal.aborted;
    const api = {
      E, S, H: E.H, images, ticker, settings, notify, open,
      props: {},
      /** 收掉時會觸發，可以交給 fetch、addEventListener 或 await 之後檢查 signal.aborted。 */
      signal: leaving.signal,
      asset: (path) => images.url(path),
      isCut: () => cut,
      cleanup: (fn) => void (gone() ? fn() : undo.add(fn)),
      effect(fn) {
        if (gone()) return;
        undo.add(
          store.effect(() => {
            try {
              fn();
            } catch (error) {
              E.fault(error, error.where ?? '畫面更新');
            }
          }),
        );
      },
      on: (name, listener) => void (gone() || undo.add(E.on(name, listener))),
      child() {
        const child = makeApi();
        if (gone()) child.dispose();
        const off = () => child.dispose();
        undo.add(off);
        child.cleanup(() => undo.delete(off));
        return child;
      },
      dispose() {
        if (gone()) return;
        leaving.abort();
        const all = [...undo].reverse();
        undo.clear();
        for (const fn of all) {
          try {
            fn();
          } catch (error) {
            E.fault(error, '收掉元件');
          }
        }
      },
    };
    return api;
  }

  function report({ error, where, soft }) {
    console.error(`[Mise] ${where}`, error);
    notify(soft ? '有一塊畫面更新失敗。' : '這一步出了問題，已經還原到按下之前。', true, `${where}\n${error.message}`);
  }

  const open = {
    saves: () => savesDialog({ E, saves, notify, restart }),
    settings: () => settingsDialog({ settings, mods, notify, reload }),
  };

  E.on('error', report);

  const panels = new Map(Object.entries(PANELS).map(([id, def]) => [id, { id, ...def }]));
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
    regions[def.region ?? 'right'].append(el);
    const scope = makeApi();
    attach(E, scope, `面板「${def.id}」`, () => def.mount(target, scope));
  };
  [...panels.values()].sort((a, b) => (a.order ?? 50) - (b.order ?? 50)).forEach(mount);

  const api = makeApi();
  audioSystem(api);
  if (E.dev) devPanel(app, api);

  const applySettings = () => {
    document.documentElement.dataset.motion = settings.get('motion');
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
        store.flush();
      } finally {
        cut = false;
      }
    },
  };
}
