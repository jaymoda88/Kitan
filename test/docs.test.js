/**
 * 文件不能落後程式。程式認得的欄位、事件、指令、方法，docs/ 和 src/index.d.ts 都要有；
 * 少寫一個，這裡就會失敗並說出是哪一個。
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { compileNow, Engine, HELPERS, Output, Saves, memoryBackend } from '../src/core/index.js';
import { BINDINGS, BUILTIN_ACTIONS, BUILTIN_PANELS, readLayout } from '../src/core/layout.js';
import { split } from '../src/core/parse.js';
import { readPatch } from '../src/core/patching.js';
import { apiFactory } from '../src/view/api.js';
import { Images } from '../src/view/images.js';
import { SCENE_FX } from '../src/view/scene-fx.js';
import { TEXT_FX } from '../src/view/text-fx.js';
import { Ticker } from '../src/view/ticker.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const source = Object.fromEntries(['core', 'view'].flatMap((dir) => readdirSync(new URL(`../src/${dir}/`, import.meta.url)).filter((name) => name.endsWith('.js')).map((name) => [['layout.js', 'settings.js', 'audio.js'].includes(name) ? `${dir}/${name}` : name, read(`src/${dir}/${name}`)])));
const doc = Object.fromEntries(['game', 'story', 'layout', 'api', 'plugins'].map((name) => [name, read(`docs/${name}.md`)]));
const types = read('src/index.d.ts');

/** 文件裡用反引號或程式碼區塊寫出來的字。只在句子裡順口提到的不算。 */
const code = (text) => [...text.matchAll(/```[\s\S]*?```|`[^`\n]+`/g)].map((match) => match[0]).join('\n');
const mentions = (text, name) => new RegExp(`(?<![\\w$\\p{Script=Han}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$\\p{Script=Han}])`, 'u').test(code(text));

/** 型別檔裡某個 interface 的成員。照固定的排版寫，所以不用真的解析 TypeScript。 */
function members(name) {
  const body = new RegExp(`^export (?:interface|class) ${name}\\b[^{]*\\{\\n([\\s\\S]*?)^\\}`, 'm').exec(types)?.[1];
  if (body) return new Set([...body.matchAll(/^ {2}(?:readonly )?'?([\w$:]+)'?\??\s*[(:<]/gm)].map((match) => match[1]).filter((id) => id !== 'constructor'));
  const line = new RegExp(`^export interface ${name} \\{(.*)\\}$`, 'm').exec(types)?.[1];
  assert.ok(line, `型別檔裡沒有 ${name}`);
  return new Set([...line.matchAll(/(\w+)\??:/g)].map((match) => match[1]));
}

function same(actual, declared, what) {
  const [a, b] = [new Set(actual), new Set(declared)];
  assert.deepEqual([...a].filter((name) => !b.has(name)), [], `${what}：程式有、型別檔沒寫`);
  assert.deepEqual([...b].filter((name) => !a.has(name)), [], `${what}：型別檔有、程式沒有`);
}

function documented(names, pages, what) {
  const text = pages.map((page) => doc[page]).join('\n');
  assert.deepEqual([...names].filter((name) => !mentions(text, name)), [], `${what}：docs/${pages.join('.md、')}.md 沒寫到`);
}

const boot = (definition = {}) => {
  const E = new Engine({ id: 't', story: ':: a\n一', ...definition });
  E.start(1);
  return E;
};
const methods = (Class) => Object.getOwnPropertyNames(Class.prototype).filter((name) => name !== 'constructor');

test('game.js 的每個欄位都有文件和型別', () => {
  const asked = new Set(['saves', 'preload']); // 這兩個由 src/index.js 讀，不經過引擎
  new Engine(new Proxy({}, { get: (_, key) => void asked.add(String(key)) }));
  assert.match(read('src/index.js'), /definition\.saves/);
  same(asked, members('Definition'), 'game.js 欄位');
  documented(asked, ['game', 'plugins'], 'game.js 欄位');
});

test('每個事件都有文件和型別', () => {
  const found = new Set([...Object.values(source), read('src/index.js')].flatMap((text) => [...text.matchAll(/(?:\.emit\(|waiting\(E, )([^,)]*)/g)].flatMap((match) => [...match[1].matchAll(/'([a-z:]+)'/g)].map((one) => one[1]))));
  assert.ok(found.size > 10);
  same(found, members('Events'), '事件');
  documented(found, ['game'], '事件');
});

/** 程式用「變數名.欄位」讀設定，就從原始碼找出讀了哪些。ignore 是引擎自己填的，不是給作者寫的。 */
function fieldsRead(files, names, ignore = []) {
  const pattern = new RegExp(`(?<![\\w$.])(?:${names.join('|')})\\??\\.([a-zA-Z]+)`, 'g');
  const found = new Set(files.flatMap((file) => [...source[file].matchAll(pattern)].map((match) => match[1])));
  for (const name of ignore) assert.ok(found.delete(name), `「${name}」已經沒有人讀，可以從忽略清單拿掉`);
  return found;
}

test('數值、圖層、場景、NPC、行動、面板的欄位都有文件和型別', () => {
  const cut = (file, from, to) => {
    const text = source[file];
    const [start, end] = [text.indexOf(from), text.indexOf(to)];
    assert.ok(start >= 0 && end > start, `${file} 裡找不到「${from}」到「${to}」`);
    source[`${file}#${from}`] = text.slice(start, end);
    return `${file}#${from}`;
  };
  const action = cut('engine.js', '  action(def) {', 'function decode(');
  const where = cut('engine.js', '  whereabouts(id) {', '  /** 目前場景裡看得到的 NPC');

  const has = (Type, found, what, page = 'game') => {
    const known = members(Type);
    assert.deepEqual([...found].filter((name) => !known.has(name)), [], `${what}：型別檔沒寫`);
    documented(known, [page], what);
  };
  has('Stat', fieldsRead(['store.js', 'engine.js', 'status.js'], ['rule'], ['id']), '數值');
  has('ActorLayer', fieldsRead(['actor.js'], ['layer']), '立繪圖層');
  has('Actor', fieldsRead(['actor.js'], ['def']), '立繪');
  has('SceneLayer', fieldsRead(['scene.js'], ['layer']), '場景圖層');
  has('Scene', new Set([...fieldsRead(['scene.js'], ['def', 'scene'], ['id'])].filter((name) => !['color', 'idle', 'acts', 'sprite', 'js'].includes(name))), '場景');
  has('Spot', fieldsRead(['scene.js'], ['spot', 'to', 'exit', 's']), '站位');
  has('Npc', new Set([...fieldsRead([where], ['def'], []), 'color', 'idle', 'sprite']), 'NPC');
  has('Whereabouts', fieldsRead([where], ['now']), 'NPC 的作息');
  has('Action', fieldsRead([action], ['def'], ['id']), '行動');
  has('Panel', fieldsRead(['app.js'], ['def'], ['id', 'passage']), '面板');
  has('Setting', fieldsRead(['core/settings.js', 'view/settings.js'], ['rule', 'def'], ['id']), '設定');
  documented(members('Setting'), ['game'], '設定');
  documented([...members('Dialog'), ...members('WindowLook')].filter((name) => name !== 'args'), ['game', 'story'], '視窗');
});

test('內建的特效、面板、版面用法都有文件', () => {
  documented(Object.keys(SCENE_FX), ['game'], '場景特效');
  for (const [name, make] of Object.entries(SCENE_FX)) {
    const options = /\(\{([^}]*)\}/.exec(String(make))[1].split(',').map((part) => part.split('=')[0].trim()).filter((part) => /^[a-z]+$/.test(part));
    documented(options, ['game'], `特效 ${name} 的設定`);
  }
  documented(Object.keys(TEXT_FX), ['story'], '文字特效');
  documented(Object.keys(BUILTIN_PANELS), ['layout'], '內建面板');
  documented([...BUILTIN_ACTIONS, ...Object.keys(BINDINGS)], ['layout'], '版面');
  documented(Object.keys(readLayout('')).map((kind) => `data-${kind}`), ['layout'], '版面');
  documented([...source['view/layout.js'].matchAll(/data-\(\?:([a-z|]+)\)/g)].flatMap((match) => match[1].split('|')).map((name) => `data-${name}`), ['layout'], '最外層的記號');
});

test('CSS 變數都有文件', () => {
  const root = /:root \{([\s\S]*?)\}/.exec(read('src/style/kitan.css'))[1];
  documented([...root.matchAll(/(--m-[\w-]+):/g)].map((match) => match[1]), ['layout'], 'CSS 變數');
});

test('劇本的每個指令和函式都有文件', () => {
  const words = [...source['lang.js'].matchAll(/^ {6}case '([a-z]+)':/gm)].map((match) => match[1]);
  const block = source['parse.js'].slice(source['parse.js'].indexOf("    case 'if': {"));
  const keywords = new Set([...block.slice(0, block.indexOf('    default: {')).matchAll(/^ {4}case '([a-z]+)':/gm)].map((match) => match[1]));
  assert.ok(keywords.size > 25 && words.length > 5, `${keywords.size} ${words.length}`);
  const directives = [...boot().directives.keys()];
  documented([...keywords, ...directives].map((name) => `@${name}`), ['story'], '指令');
  documented(HELPERS, ['story'], '函式');
  same(HELPERS, members('Helpers'), '函式');
  const field = /^const FIELD = \/\^\(([a-z|]+)\)/m.exec(source['lang.js'])[1].split('|');
  for (const kind of field) assert.ok(code(doc.story).includes(`{${kind} `), `輸入框 {${kind} …} 沒寫到`);
});

test('劇本文件裡的每一段範例都編得過', () => {
  const samples = [doc.story, doc.plugins].flatMap((text) => [...text.matchAll(/^(`{3,})(\w*)\n([\s\S]*?)\n\1$/gm)]).filter((match) => !match[2]).map((match) => match[3]);
  assert.ok(samples.length > 15);
  for (const sample of samples) {
    const text = sample.startsWith('::') ? sample : `:: 範例\n${sample}`;
    // [修補] 只有模組能用，所以用模組的讀法驗
    const run = () => (/^:: .*\[修補\]/.test(text) ? split(text, '文件.kitan').forEach(readPatch) : compileNow(text, '文件.kitan'));
    assert.doesNotThrow(run, `這一段範例編不過：\n${sample}`);
  }
});

test('狀態裡引擎自己的欄位：給作者讀的都有文件', () => {
  const inside = ['_once', '_local', '_log', '_cast', '_look', '_audio', '_tuned', '_rest', '_seen', '_return', '_timers']; // 引擎記帳用
  const all = Object.keys(boot().S).filter((name) => name.startsWith('_'));
  same(all.filter((name) => !inside.includes(name)), [...members('State')].filter((name) => name.startsWith('_')), '狀態');
  documented(all.filter((name) => !inside.includes(name)), ['api'], '狀態');
});

test('E、E.store、o 的公開成員都有文件和型別', () => {
  let o;
  const E = boot({ on: { enter: (payload) => void (o = payload.o) } });
  const inside = {
    Engine: ['initialState', 'turn', 'local', 'iterate', 'passage', 'unknown', 'lost', 'describeCost', 'schema', 'defaults', 'again', 'posed', 'returning', 'read', 'write', 'fit', 'put', 'reveal', 'kept', 'mark', 'submit', 'retouch', 'tick', 'piece', 'openings', 'guessed', 'unknownTag', 'edgesOf', 'window', 'shut', 'curtain', 'panelList', 'steady', 'popups', 'script', 'scripts', 'ours', 'suspect'],
    Store: ['readonly', 'tail', 'recover', 'locked', 'declare', 'effect', 'untracked', 'flush', 'begin', 'abort', 'forget', 'undo', 'lastStepSize', 'replace', 'merge', 'absorb', 'track', 'trigger', 'note', 'notes', 'redo'],
    Output: ['mise', 'url', 'live', 'include', 'where', 'finish', 'E', 'html', 'line', 'from', 'path', 'depth', 'act', 'hole', 'fx', 'reveal', 'slot', 'swap', 'field', 'bind', 'timer', 'stop', 'keep', 'endless', 'scope', 'content', 'given', 'frames', 'nth', 'quiet', 'fixed', 'tip', 'insert', 'params', 'at', 'base', 'H', 'dialogs', 'stage', 'wants', 'spot', 'host', 'talk', 'moods'],
  };
  const check = (Type, all, page) => {
    for (const name of inside[Type]) assert.ok(all.includes(name), `${Type}.${name} 已經不在了，可以從內部清單拿掉`);
    const open = all.filter((name) => !inside[Type].includes(name));
    same(open, members(Type), Type);
    documented(open, [page], Type);
  };
  check('Engine', [...methods(Engine), ...Object.keys(E)], 'api');
  check('Store', methods(Object.getPrototypeOf(E.store).constructor), 'api');
  check('Output', [...methods(Output), ...Object.keys(o)], 'api');
});

test('面板的 api、圖片、動畫迴圈、設定、時鐘、存檔都有文件和型別', () => {
  const E = boot();
  const { settings } = E;
  const images = new Images(E);
  const api = apiFactory({ E, images, ticker: new Ticker(), settings, notify() {}, open: {}, isCut: () => false })();
  same(Object.keys(api), members('Api'), '面板 api');
  documented(Object.keys(api), ['api'], '面板 api');
  same(methods(Images), members('Images'), '圖片');
  documented(methods(Images), ['api'], '圖片');
  documented(Object.keys(settings.values), ['api'], '設定');
  for (const key of Object.keys(settings.values)) assert.ok(types.includes(`'${key}'`), `型別檔沒寫設定「${key}」`);
  same(Object.keys(E.clock), members('Clock'), '時鐘');
  documented(Object.keys(E.clock), ['api'], '時鐘');
  const saves = new Saves(E, { backend: memoryBackend() });
  const open = [...methods(Saves), ...Object.keys(saves)].filter((name) => !['E', 't'].includes(name));
  same(open, members('Saves'), '存檔');
  documented(open, ['api'], '存檔');
});

test('kitan 匯出的每個名字都有文件和型別', () => {
  const text = read('src/index.js');
  const names = [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap((match) => match[1].split(',').map((name) => name.trim())).concat([...text.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((match) => match[1]));
  assert.ok(names.includes('defineGame') && names.includes('boot') && names.includes('Engine'));
  documented(names, ['api'], '匯出');
  for (const name of names) assert.match(types, new RegExp(`^export (?:class|function) ${name}\\b`, 'm'), `型別檔沒寫 ${name}`);
});

test('文件之間的連結都連得到', () => {
  const readmes = ['zh-TW', 'zh-CN', 'ja', 'ko', 'fr', 'es', 'it', 'de', 'pt-BR'].map((code) => [`docs/i18n/README.${code}.md`, read(`docs/i18n/README.${code}.md`)]);
  const pages = { 'README.md': read('README.md'), ...Object.fromEntries(readmes), ...Object.fromEntries(['game', 'story', 'recipes', 'layout', 'api', 'plugins', 'sugarcube'].map((name) => [`docs/${name}.md`, read(`docs/${name}.md`)])) };
  const slug = (title) => title.replace(/`/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
  for (const [page, text] of Object.entries(pages)) {
    for (const [, target] of text.replace(/```[\s\S]*?```|`[^`\n]+`/g, '').matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
      const [file, anchor] = target.split('#');
      const path = file ? new URL(file, `file:///${page}`).pathname.slice(1) : page;
      const there = readFileSync(new URL(`../${decodeURI(path)}`, import.meta.url), 'utf8');
      if (anchor) assert.ok([...there.matchAll(/^#+ (.+)$/gm)].some((match) => slug(match[1]) === decodeURI(anchor)), `${page} 連到 ${target}，但那一頁沒有這個標題`);
    }
  }
});
