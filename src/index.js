import { Engine } from './core/engine.js';
import { Saves } from './core/save.js';
import { stat } from './core/store.js';
import { escapeHtml } from './core/output.js';
import { mountApp } from './view/app.js';
import { Mods } from './view/mods.js';
import { Settings } from './view/settings.js';
import { make } from './view/prose.js';

export { Engine, Saves, stat, escapeHtml, make };

/** 只是為了讓編輯器知道這是什麼；原樣回傳。 */
export const defineGame = (definition) => definition;

/** 開機。打包工具會自動呼叫；也可以自己在任何網頁裡呼叫。 */
export async function boot(definition, { target = document.body, dev = false, story = [], assets = {}, layouts = {} } = {}) {
  const id = definition.id ?? definition.title ?? 'game';
  const settings = new Settings(id);
  const problems = [];

  // 存檔庫只需要遊戲的名字，模組要從同一個庫裡讀，所以先開。
  const shelf = new Saves({ config: { id } });
  const mods = new Mods(shelf);
  const extra = await mods.load({ stat, escapeHtml, make }, (message) => problems.push(message));

  const E = new Engine(definition, { plugins: [{ story, assets, layouts }], mods: extra, dev });
  const saves = new Saves(E, { ...definition.saves, backend: await shelf.ready });
  const session = `mise:session:${id}`;

  const restart = () => app.settle(() => E.start());
  const reload = () => {
    keep();
    location.reload();
  };
  const app = mountApp(target, { E, saves, settings, mods, restart, reload });
  for (const message of problems) app.notify(message, true);

  const keep = () => {
    try {
      sessionStorage.setItem(session, saves.export());
    } catch {
      // 太大或被停用；還有自動存檔可以救。
    }
  };
  const resume = () => {
    const kept = sessionStorage.getItem(session);
    if (!kept) return false;
    saves.import(kept, { trusted: true }); // 這是自己剛留下的，不是別人給的檔案
    return true;
  };

  // 讀檔、回上一步時 NPC 直接站定位，不要全部從門口重新走進來。
  E.on('load', () => {
    E.emit('refresh');
    app.settle();
  });
  E.on('back', () => app.settle());

  let resumed = false;
  try {
    resumed = resume();
  } catch (error) {
    app.notify(`接不回上次的畫面，改從頭開始。${error.message}`, true);
  }
  if (!resumed) restart();

  let count = 0;
  E.on('turn:done', ({ input }) => {
    if (input.type === 'timer' && input.from === E.S._passage) return; // 每秒都在動的計時不用每秒存
    if (E.config.autosave && ++count % E.config.autosave === 0) saves.auto().catch((error) => app.notify(`自動存檔失敗：${error.message}`, true));
  });
  document.addEventListener('visibilitychange', () => document.hidden && keep());
  addEventListener('pagehide', keep);

  // 給主控台、傳統 script 套件與測試用的入口。
  globalThis.Mise = Object.assign(globalThis.Mise ?? {}, { engine: E, saves, settings });
  if (definition.title) document.title = dev ? `${definition.title}（開發）` : definition.title;
  return E;
}
