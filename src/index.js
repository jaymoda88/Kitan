import { Engine } from './core/engine.js';
import { Saves } from './core/save.js';
import { stat } from './core/store.js';
import { escapeHtml } from './core/output.js';
import { packOf, translator } from './core/text.js';
import { en } from './strings/en.js';
import { hans } from './strings/zh-Hans.js';
import { mountApp } from './view/app.js';
import { Images } from './view/images.js';
import { loadingScreen, preload } from './view/preload.js';
import { Mods } from './view/mods.js';
import { make } from './view/prose.js';

export { Engine, Saves, stat, escapeHtml, make };

/** 只是為了讓編輯器知道這是什麼；原樣回傳。 */
export const defineGame = (definition) => definition;

const PACKS = { en, 'zh-Hans': hans };

/**
 * 開機。打包工具會自動呼叫；也可以自己在任何網頁裡呼叫。
 * start 是開發時用的：{ passage, run }，直接從那一段開始，run 是這次 mise dev 的代號。網址寫 ?start=廚房 也行。
 */
export async function boot(definition, { target = document.getElementById('mise') ?? document.body, dev = false, story = [], assets = {}, layouts = {}, data = {}, lang, start = null } = {}) {
  const id = definition.id ?? (typeof definition.title === 'string' ? definition.title : null) ?? 'game';
  const asked = dev ? new URLSearchParams(location.search).get('start') : null;
  if (asked) start = { passage: asked, run: 'url' };
  if (start) definition = { ...definition, start: start.passage };
  const speaks = definition.lang ?? lang ?? (document.documentElement.lang || 'zh-Hant');
  const words = PACKS[packOf(speaks)] ?? {};
  const problems = [];

  // 存檔庫只需要遊戲的名字，模組要從同一個庫裡讀，所以先開。
  const shelf = new Saves({ config: { id } });
  const mods = new Mods(shelf, translator(words, definition.strings));
  const extra = await mods.load({ stat, escapeHtml, make }, (message) => problems.push(message));

  const E = new Engine(definition, { plugins: [{ story, assets, layouts, data }], mods: extra, dev, words, lang: speaks });
  mods.t = E.t;
  const key = `mise:settings:${id}`;
  // 玩家在系統裡關掉了動態效果，就從關掉開始
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && E.settings.rules.get('motion')?.off === 'off';
  E.settings.attach({ get: () => localStorage.getItem(key), set: (text) => localStorage.setItem(key, text) }, calm ? { motion: 'off' } : {});
  const recalled = `mise:memory:${id}`;
  E.memory.attach({ get: () => localStorage.getItem(recalled), set: (text) => localStorage.setItem(recalled, text) });
  const saves = new Saves(E, { ...definition.saves, backend: await shelf.ready });
  const { resume: resumes } = definition.saves ?? {};
  const session = `mise:session:${id}${start ? `:${start.passage}:${start.run}` : ''}`;

  const restart = () => app.settle(() => E.start());
  const reload = () => {
    keep();
    location.reload();
  };
  const images = new Images(E);
  if (definition.preload) {
    const screen = loadingScreen(target, E.t);
    await preload(E, images, definition.preload, screen.step);
    screen.done();
  }
  const app = mountApp(target, { E, saves, mods, restart, reload, images });
  for (const message of problems) app.notify(message, true);

  const keep = () => {
    if (resumes === false) return;
    for (const pack of [() => saves.keep(), () => JSON.stringify(saves.pack())]) {
      try {
        sessionStorage.setItem(session, pack());
        return;
      } catch {
        // 太大就不帶前面幾步再試一次。還是不行的話，有自動存檔可以救
      }
    }
  };
  const resume = () => {
    if (resumes === false) return false;
    const kept = sessionStorage.getItem(session);
    if (!kept) return false;
    saves.resume(kept);
    return true;
  };

  // 讀檔、回上一步時 NPC 直接站定位，不要全部從門口重新走進來。
  E.on('load', () => {
    E.emit('refresh');
    app.settle();
  });
  E.on('back', () => app.settle());
  E.on('forward', () => app.settle());

  let resumed = false;
  try {
    resumed = resume();
    if (!resumed && resumes === 'auto' && !start) resumed = await saves.continue();
  } catch (error) {
    app.notify(`${E.t('接不回上次的畫面，改從頭開始。')}${error.message}`, true);
  }
  if (!resumed) {
    restart();
    if (resumes === 'ask' && !start && (await saves.newest())) app.askContinue();
  }

  let count = 0;
  E.on('turn:done', ({ input }) => {
    if (input.type === 'timer' && input.from === E.S._passage) return; // 每秒都在動的計時不用每秒存
    if (E.config.autosave && ++count % E.config.autosave === 0) saves.auto().catch((error) => app.notify(E.t('自動存檔失敗：{原因}', { 原因: error.message }), true));
  });
  document.addEventListener('visibilitychange', () => document.hidden && keep());
  addEventListener('pagehide', keep);

  // 給主控台、傳統 script 套件與測試用的入口。
  globalThis.Mise = Object.assign(globalThis.Mise ?? {}, { engine: E, saves, settings: E.settings });
  return E;
}
