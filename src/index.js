import { Engine } from './core/engine.js';
import { Saves } from './core/save.js';
import { stat } from './core/store.js';
import { escapeHtml } from './core/output.js';
import { compileNow } from './core/lang.js';
import { mix, spokenAssets } from './core/mix.js';
import { split } from './core/parse.js';
import { nameOfLang, packOf, pickLang, tell, translator } from './core/text.js';
import { Words } from './core/words.js';
import { unpack } from './core/zip.js';
import { retell } from './core/retell.js';
import { en } from './strings/en.js';
import { hans } from './strings/zh-Hans.js';
import { recall } from './core/oldname.js';
import { mountApp } from './view/app.js';
import { Images } from './view/images.js';
import { loadingScreen, preload } from './view/preload.js';
import { Mods, applyStyles, matchesGameVersion } from './view/mods.js';
import { make } from './view/prose.js';

export { Engine, Saves, stat, escapeHtml, make };

/** 只是為了讓編輯器知道這是什麼；原樣回傳。 */
export const defineGame = (definition) => definition;

/** 玩家上次在設定裡選的語言。引擎還沒開，所以直接讀。 */
function chosenLang(key, codes) {
  try {
    const { language } = JSON.parse(recall(localStorage, key)) ?? {};
    return codes.includes(language) ? language : null;
  } catch {
    return null;
  }
}

/**
 * 開機。打包工具會自動呼叫；也可以自己在任何網頁裡呼叫。
 * source 是壓縮過的劇本原文，langs 是壓縮過的翻譯：{ en: … }。模組和換語言時才會打開。packs 是英文、簡中以外的介面文字：{ ja: … }。
 * start 是開發時用的：{ passage, run }，直接從那一段開始，run 是這次 kitan dev 的代號。網址寫 ?start=廚房 也行。
 */
export async function boot(definition, { target = document.getElementById('kitan') ?? document.getElementById('mise') ?? document.body, dev = false, story = [], assets = {}, layouts = {}, data = {}, lang, start = null, source = null, langs = {}, packs = {} } = {}) {
  packs = { en, 'zh-Hans': hans, ...packs };
  const id = definition.id ?? (typeof definition.title === 'string' ? definition.title : null) ?? 'game';
  const asked = dev ? new URLSearchParams(location.search).get('start') : null;
  if (asked) start = { passage: asked, run: 'url' };
  if (start) definition = { ...definition, start: start.passage };
  const key = `kitan:settings:${id}`;
  const first = definition.lang ?? lang ?? (document.documentElement.lang || 'zh-Hant'); // 劇本原文的語言

  // 存檔庫只需要遊戲的名字，模組要從同一個庫裡讀，所以先開。
  const shelf = new Saves({ config: { id } });
  const mods = new Mods(shelf, translator(packs[packOf(first)], definition.strings, null, first));
  const extra = await mods.load({ stat, escapeHtml, make });

  // 有哪些語言：遊戲附的，加上模組帶來的。玩家選過就用他選的，不然看瀏覽器的設定。
  const codes = [...new Set([first, ...Object.keys(langs), ...extra.flatMap((mod) => Object.keys(mod.langs))])];
  const speaks = codes.length > 1 ? (chosenLang(key, codes) ?? pickLang(navigator.languages ?? [navigator.language], codes) ?? first) : first;
  const foreign = speaks !== first;
  const table = foreign ? new Words(langs[speaks] ? await unpack(langs[speaks]) : []) : null;
  if (table) for (const mod of extra) table.add(mod.langs[speaks] ?? []);
  // 沒有附這種語言的按鈕：翻譯檔裡有就用，沒有就用英文
  const pack = packOf(speaks);
  const words = pack === null ? {} : (packs[pack] ?? Object.fromEntries(Object.entries(en).map(([one, text]) => [one, table?.look(one) ?? text])));
  document.documentElement.lang = speaks;
  const t = translator(words, definition.strings, table && ((text) => table.look(text)), speaks);
  mods.t = t;
  for (const mod of extra) {
    if (mod.gameVersion !== null && !matchesGameVersion(mod.gameVersion, definition.version ?? 0)) {
      mods.note(mod.id, t('模組「{名}」是給遊戲版本 {要} 做的，目前是 {有}，可能不相容。', { 名: mod.name, 要: String(mod.gameVersion), 有: String(definition.version ?? 0) }));
    }
  }

  // 沒有要改的，就不用打開原文
  const files = source && (foreign || extra.some((mod) => mod.patches.length)) ? await unpack(source) : null;
  if (typeof definition.story === 'string') {
    files?.push(['game.js', definition.story]);
    story = [...story, ...compileNow(definition.story, 'game.js')];
    definition = { ...definition, story: undefined };
  }
  const late = [];
  let fault = ({ message }) => void late.push(message);
  const mixed = mix({ story: story.flat(), files, mods: extra, words: table, t, fault: (error) => fault(error) });
  for (const [mod, list] of mixed.notes) for (const { text, bad } of list) mods.note(mod, text, bad);

  const choice = codes.length > 1 ? { settings: { language: { label: t('語言'), options: Object.fromEntries(codes.map((code) => [code, nameOfLang(code)])), start: speaks } } } : null;
  const launch = (list) => new Engine(definition, { plugins: [{ story: mixed.story, assets, layouts, data }, choice], mods: list, dev, words, lang: speaks, table, langs: codes });
  let E;
  try {
    E = launch(mixed.mods);
  } catch (error) {
    if (!mixed.mods.length) throw error;
    E = launch([]); // 寧可一個模組都不裝，也不能整頁空白
    for (const mod of mixed.mods) mods.note(mod.id, t('模組「{名}」載入失敗，已跳過：{原因}', { 名: mod.name, 原因: tell(error, t) }), true);
  }
  if (codes.length > 1) Object.entries(spokenAssets(Object.fromEntries(E.assets), speaks)).forEach(([path, url]) => E.assets.set(path, url));
  for (const { mod, error } of E.broken) mods.note(mod.id, t('模組「{名}」載入失敗，已跳過：{原因}', { 名: mod.name, 原因: tell(error, t) }), true);
  // 玩家在系統裡關掉了動態效果，就從關掉開始
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && E.settings.rules.get('motion')?.off === 'off';
  E.settings.attach({ get: () => recall(localStorage, key), set: (text) => localStorage.setItem(key, text) }, calm ? { motion: 'off' } : {});
  const recalled = `kitan:memory:${id}`;
  E.memory.attach({ get: () => recall(localStorage, recalled), set: (text) => localStorage.setItem(recalled, text) });
  const saves = new Saves(E, { ...definition.saves, backend: await shelf.ready });
  const { resume: resumes } = definition.saves ?? {};
  const session = `kitan:session:${id}${start ? `:${start.passage}:${start.run}` : ''}`;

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
  if (codes.length > 1) retell(E, saves, session);
  const app = mountApp(target, { E, saves, mods, restart, reload, images });
  applyStyles(extra, E);
  for (const message of mods.problems) app.notify(message, true);
  fault = ({ message }) => E.warn(message);
  for (const message of late) E.warn(message);
  E.on('settings', ({ key: changed }) => changed === 'language' && reload());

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
    app.notify(`${E.t('接不回上次的畫面，改從頭開始。')}${tell(error, E.t)}`, true);
  }
  if (!resumed) {
    restart();
    if (resumes === 'ask' && !start && (await saves.newest())) app.askContinue();
  }

  let count = 0;
  E.on('turn:done', ({ input }) => {
    if (input.type === 'timer' && input.from === E.S._passage) return; // 每秒都在動的計時不用每秒存
    if (E.config.autosave && ++count % E.config.autosave === 0) saves.auto().catch((error) => app.notify(E.t('自動存檔失敗：{原因}', { 原因: tell(error, E.t) }), true));
  });
  document.addEventListener('visibilitychange', () => document.hidden && keep());
  addEventListener('pagehide', keep);

  // 給主控台、傳統 script 套件與測試用的入口。
  // Mise 是舊名字，以前寫的 vendor/ 和主控台指令還在用。
  globalThis.Kitan = globalThis.Mise = Object.assign(globalThis.Kitan ?? globalThis.Mise ?? {}, {
    engine: E, saves, settings: E.settings, mods,
    /** 做模組的人要看原文：await Kitan.source('廚房')；不給名稱就是全部。沒有附原文就是 null。 */
    source: async (name) => {
      if (!source) return null;
      const all = await unpack(source);
      if (name === undefined) return all.map(([file, text]) => `// ${file}\n${text}`).join('\n\n');
      const piece = all.flatMap(([file, text]) => split(text, file)).find((one) => one.name === name);
      return piece ? piece.lines.map((one) => one.text).join('\n').trim() : null;
    },
  });
  return E;
}
