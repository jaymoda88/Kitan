/**
 * kitan import：SugarCube 遊戲（Twine 匯出的 HTML、.twee，或一整個資料夾）→ 一般的 Kitan 專案。
 *
 * 轉不了的留下原文、寫進 import-report.txt，不假裝轉好了。遊戲自己的 JavaScript 從頭到尾都不會執行。
 */
import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { HELPERS, isDefinitions, namesIn, splitScript, stripCode, writesOf } from './twine-code.js';
import { startValues } from '../src/core/expr.js';
import { MARK, PANELS, World, convertPassage, verify } from './convert.js';
import { mergeStories, parseMarkup, readStoryFile, wrongFormat } from './twee.js';

const friendly = (text) => Object.assign(new Error(text), { friendly: true });
const PER_FILE = 80; // 一個劇本檔放幾段，太長編輯器會卡
const MEDIA = /^Twine\.(?:image|audio|video|vtt)$/;
/** 特殊段落 → Kitan 的標籤。 */
const SPECIAL = new Map([['StoryInit', '初始'], ['PassageReady', '頁首:10'], ['PassageHeader', '頁首'], ['PassageFooter', '頁尾'], ['PassageDone', '頁尾:90'], ...[...PANELS].map(([name, order]) => [name, `面板:左:${order}`])]);
/** Kitan 自己有用處的標籤。原本的遊戲剛好也用這個字，換個名稱。 */
const TAKEN_TAGS = /^(?:widget|元件|style|樣式|panel|面板|header|頁首|footer|頁尾|init|初始|patch|修補|more|接續|menu|選單|ending|結局)$/;
const STORY_VAR = /(?<![\w$.])[$_][A-Za-z]/;
const IGNORED_TAGS = /^(?:nobr|widget|init|script|stylesheet|Twine\..*)$/;

/** 讀進來，合成一個故事。base 是找圖片、聲音的地方。 */
export async function readGame(from) {
  const source = path.resolve(from);
  if (!existsSync(source)) throw friendly(`找不到 ${source}`);
  const folder = (await stat(source)).isDirectory();
  const files = folder ? (await walk(source)).filter((file) => /\.(?:twee|tw|js|css)$/i.test(file)) : [source];
  if (!files.some((file) => !/\.(?:js|css)$/i.test(file))) throw friendly(`${source} 裡沒有 .twee 檔。`);
  const stories = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    if (/\.js$/i.test(file)) stories.push({ passages: [], script: text });
    else if (/\.css$/i.test(file)) stories.push({ passages: [], style: text });
    else stories.push(readStoryFile(text, folder ? path.relative(source, file) : ''));
  }
  const story = mergeStories(stories);
  const wrong = wrongFormat(story);
  if (wrong) throw wrong;
  return { story, base: folder ? source : path.dirname(source), fallback: path.basename(source).replace(/\.\w+$/, '') };
}

async function walk(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'dist'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full)));
    else found.push(full);
  }
  return found.sort();
}

/** 只在記憶體裡轉，不寫檔。回傳要寫的檔案和每一段的結果。 */
export function convertGame({ story, fallback = '遊戲' }) {
  const script = stripCode(story.script);
  const media = new Map();
  const binary = new Map(); // assets 裡的檔 → 內容
  const passages = [];
  for (const passage of story.passages) {
    const data = passage.tags.some((tag) => MEDIA.test(tag)) && /^\s*data:([\w+.-]+)\/([\w+.-]+)[^,]*;base64,([\s\S]+)$/.exec(passage.text);
    if (data) {
      const ext = { jpeg: 'jpg', 'svg+xml': 'svg', mpeg: 'mp3', 'x-icon': 'ico', 'x-wav': 'wav' }[data[2]] ?? data[2];
      const file = `${passage.name.replace(/[\\/:*?"<>|\s]/g, '_').replace(/\.\w{2,4}$/, '')}.${ext}`;
      media.set(passage.name, file);
      binary.set(file, Buffer.from(data[3], 'base64'));
    } else passages.push(passage);
  }
  const nobr = /Config\.passages\.nobr\s*=\s*true/.test(script);
  // 段落裡如果只是在寫函式（<<script>>、<<set setup.名稱 = function …>>），跟其他程式放在一起
  const hoisted = [story.script];
  for (const [i, passage] of passages.entries()) {
    if (!/<<script|<<(?:set|run)\s+setup\./i.test(passage.text)) continue;
    let { text } = passage;
    const first = passage.name === 'StoryInit' || passage.tags.includes('init');
    const look = (nodes) => nodes.forEach((node) => {
      if (node.t !== 'macro') return;
      const code = node.name === 'script' ? (node.body?.[0]?.s ?? '') : ['set', 'run'].includes(node.name) ? node.args.replace(/((?<![\w$.])setup(?:\.[\w$]+|\[[^\]]*\])+)\s+to\b/g, '$1 =') : '';
      if (code && isDefinitions(code) && (node.name === 'script' || (/^setup(?:\.[\w$]+|\[[^\]]*\])+\s*=\s*(?:[[{]|(?:async\s+)?(?:function\b|\(?[\w$,\s]*\)?\s*=>))/.test(code) && (/=>|\bfunction\b/.test(code) || !STORY_VAR.test(code))) || (first && !STORY_VAR.test(code)))) {
        hoisted.push(code);
        text = text.replace(node.src, () => '');
      } else {
        look(node.body ?? []);
        node.clauses.forEach((one) => look(one.body));
      }
    });
    look(parseMarkup(text).nodes);
    passages[i] = { ...passage, text };
  }
  const own = splitScript(hoisted.join('\n;\n'));
  const world = new World({ passages }, { nobr, media, globals: own.globals });
  const { code: clean, rest } = own;

  const done = []; // { name, kind, lines, todos, notes, group }
  const jobs = [];
  for (const passage of passages) {
    const { name, tags } = passage;
    if (name === 'StoryInterface') continue;
    const { nodes, problems } = world.parsed.get(name);
    const isWidgets = tags.includes('widget');
    if (isWidgets) continue;
    const role = SPECIAL.get(name) ?? (tags.includes('init') ? '初始' : null);
    const own = tags.filter((tag) => !IGNORED_TAGS.test(tag)).map((tag) => tag.replace(/[[\]:]/g, '_')).map((tag) => (tag === 'noreturn' ? '選單' : TAKEN_TAGS.test(tag) ? `${tag}_` : tag));
    jobs.push({ passage, name: world.names.get(name), tags: role ? [role] : own, nodes, problems, options: { panel: PANELS.has(name) }, group: role ? '特殊段落' : passage.file || null });
  }
  for (const widget of world.widgets.values()) jobs.push({ widget, name: widget.to, tags: ['元件'], nodes: widget.body, problems: [], options: { widget }, group: '元件' });

  const setTemps = (nodes) => new Set(nodes.flatMap((node) => (node.t === 'macro' ? [...(['set', 'run', 'for'].includes(node.name) ? (node.name === 'for' ? namesIn(node.args) : writesOf(node.args)) : []), ...setTemps(node.body ?? []), ...node.clauses.flatMap((one) => [...setTemps(one.body)])] : node.body ? [...setTemps(node.body)] : [])).filter((name) => name[0] === '_'));
  const shared = new Set(jobs.filter(({ tags }) => /^頁首/.test(tags[0] ?? '')).flatMap(({ nodes }) => [...setTemps(nodes)]));

  // SugarCube 先跑標 init 的，再跑 StoryInit
  const order = ({ passage, tags }) => (tags[0] !== '初始' ? 0 : passage?.name === 'StoryInit' ? 2 : 1);
  jobs.sort((a, b) => order(a) - order(b));

  const taken = new Set();
  const lost = new Set(); // 沒搬過來、可是劇本會叫到的函式
  for (const job of jobs) {
    let { name } = job;
    while (taken.has(name)) name += '＿';
    taken.add(name);
    const { lines, todos, notes, more, stubs } = convertPassage(world, job.nodes, job.options);
    for (const problem of job.problems) todos.push({ what: problem, why: '原本的寫法有問題', name: null });
    // 執行時才會壞的，先講
    const text = lines.join('\n');
    const mine = setTemps(job.nodes);
    if (job.widget) {
      for (const one of namesIn(text)) if (one[0] === '_' && one !== '_args' && !mine.has(one) && !shared.has(one) && !more.length && world.temps.has(one)) todos.push({ what: one, why: 'widget 讀得到外面的 _變數，Kitan 的元件讀不到。請當成參數傳進去', name: null });
    }
    for (const [, one] of text.matchAll(/\bfn\.([\p{L}_$][\p{L}\p{N}_$]*)/gu)) {
      if (Object.hasOwn(HELPERS, one) || own.moved.has('*')) continue;
      if (own.broken.has(one)) todos.push({ what: `fn.${one}`, why: `setup.${one} 搬過來了，但它會用到沒搬的 setup.${own.broken.get(one)}`, name: null });
      else if (!own.moved.has(one)) {
        if (new RegExp(`\\bfn\\.${one.replaceAll('$', '\\$')}\\(`).test(text)) lost.add(one);
        todos.push({ what: `fn.${one}`, why: own.missing.has(one) ? `setup.${one} 搬不了，在「要改寫的程式.js」裡` : `找不到 setup.${one} 是在哪裡寫的`, name: null });
      }
    }
    const unique = [...new Map(todos.map((one) => [`${one.what}\n${one.why}`, one])).values()];
    for (const extra of more) {
      if (taken.has(extra.name)) continue; // 好幾個地方開同一個視窗
      taken.add(extra.name);
      const checked = verify(extra.name, extra.tags, extra.lines, unique);
      if (checked) done.push({ name: extra.name, tags: extra.tags, lines: checked, todos: [], notes: [], group: '元件', extra: true });
    }
    const checked = verify(name, job.tags, lines, unique);
    done.push({ name, tags: job.tags, lines: checked ?? failed(job, world), todos: unique, notes, stubs, group: job.group, failed: !checked, was: job.passage?.name ?? `<<${job.widget.name}>>` });
  }

  for (const { name, to } of world.stubs.values()) {
    done.push({ name: to, tags: ['元件'], lines: [`/* 原本是遊戲用 JavaScript 加的 <<${name}>>，還沒寫。參數在 _args[0]、_args[1]…；寫好這裡，用到它的地方就全部生效。 */`, '@content'], todos: [], notes: [], stubs: new Set(), group: '要自己寫的元件', extra: true });
  }

  // SugarCube 沒寫過的變數是空的，讀了也沒事；Kitan 要有起始值
  const compiled = done.map((one) => one.lines);
  const writes = compiled.flatMap((one) => one.writes ?? []);
  const opened = new Set(done.filter(({ tags }) => tags[0] === '初始').flatMap(({ lines }) => (lines.writes ?? []).map((one) => one.name)));
  const known = new Set(writes.map((one) => one.name));
  const never = [...new Set(compiled.flatMap((one) => (one.vars ?? []).map(({ name }) => name)))].filter((name) => !known.has(name) && !name.startsWith('_')).sort();
  const empty = [...startValues(writes, {}).unclear.keys()].filter((name) => !opened.has(name) && !name.startsWith('_')).sort();
  if (never.length + empty.length) {
    const lines = [
      ...(empty.length ? ['/* 看不出一開始該是什麼的，先當作空的 */', ...empty.map((name) => `@set $${name} ??= null`)] : []),
      ...(never.length ? ['/* 劇本裡沒有寫過，多半是原本的 JavaScript 寫的，或打錯字 */', ...never.map((name) => `@set $${name} ??= null`)] : []),
    ];
    done.unshift({ name: '起始值', tags: ['初始'], lines, todos: [], notes: [], stubs: new Set(), group: '特殊段落', extra: true });
  }

  const files = new Map();
  const groups = new Map();
  for (const one of done) {
    const key = one.group ? one.group.replace(/\.\w+$/, '') : null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(one);
  }
  for (const [key, list] of groups) {
    const parts = Math.ceil(list.length / PER_FILE);
    for (let i = 0; i < parts; i++) {
      const base = key ?? '劇情';
      write(files, `story/${base}${parts > 1 ? `-${String(i + 1).padStart(String(parts).length, '0')}` : ''}.kitan`, list.slice(i * PER_FILE, (i + 1) * PER_FILE));
    }
  }

  const title = story.title || fallback;
  const start = world.names.get(/Config\.passages\.start\s*=\s*(["'])(.+?)\1/.exec(script)?.[2] ?? story.start ?? 'Start');
  files.set('kitan.json', `${JSON.stringify({ title, id: story.ifid || title, start, lang: languageOf(passages.map(({ text }) => text).join('\n')) }, null, 2)}\n`);
  const settings = readSettings(story.script, done);
  const config = gameFile(world, clean || lost.size, settings);
  if (config) files.set('game.js', config);
  if (clean || lost.size) files.set('setup.js', setupFile(own, [...lost].sort()));
  if (rest) files.set('要改寫的程式.js', `// 原本遊戲的 JavaScript。Kitan 不會載入這個檔，請看著它改寫成 game.js 的 helpers、directives 或 on。\n// 對照表在 docs/sugarcube.md。\n\n${rest}\n`);
  const css = [story.style, ...world.styles].filter((one) => one.trim()).join('\n\n');
  if (css) files.set('style.css', `/* 從原本的遊戲搬過來。#passages、#ui-bar 這些是 SugarCube 的名稱，Kitan 沒有，要換成 docs/layout.md 列的。 */\n\n${css}\n`);
  const page = passages.find(({ name }) => name === 'StoryInterface');
  if (page) files.set('layouts/default.html', layout(page.text, world));

  const macros = [...world.macros].sort((a, b) => b[1] - a[1]);
  const counted = done.filter((one) => !one.extra);
  const bad = counted.filter((one) => one.failed);
  const look = counted.filter((one) => !one.failed && one.todos.length);
  const wait = counted.filter((one) => !one.failed && !one.todos.length && one.stubs.size);
  const stats = { total: counted.length, good: counted.length - bad.length - look.length - wait.length, wait: wait.length, look: look.length, failed: bad.length, macros };
  const result = { missing: own.missing, title, files, binary, done: counted, stats, world, renamed: [...world.names].filter(([from, to]) => from.trim() !== to), rest };
  files.set('import-report.txt', report(result));
  return result;
}

/** 介面要用哪種語言，看內文是什麼字。中文是預設，不用寫。 */
function languageOf(text) {
  const plain = text.replace(/<<[\s\S]*?>>|<[^>]*>/g, '');
  const count = (pattern) => plain.match(pattern)?.length ?? 0;
  const [kana, hangul, han] = [count(/[\p{sc=Hiragana}\p{sc=Katakana}]/gu), count(/\p{sc=Hangul}/gu), count(/\p{sc=Han}/gu)];
  if (kana > han / 5 && kana > 20) return 'ja';
  if (hangul > han) return 'ko';
  return count(/[a-z]/gi) > han * 5 ? 'en' : undefined;
}

/** 怎麼樣都編不過的段落：原文放在註解裡，連結照樣給，遊戲才走得下去。 */
function failed({ nodes, passage, widget }, world) {
  const links = [];
  const look = (list) => list.forEach((node) => {
    if (node.t === 'link' && world.names.has(node.target)) links.push(`[[${(node.text ?? node.target).replace(/[[\]{}\\<>|`]/g, '')}->${world.names.get(node.target)}]]`);
    look(node.body ?? []);
    (node.clauses ?? []).forEach((one) => look(one.body));
  });
  look(nodes);
  const source = passage?.text ?? widget.body.map((one) => one.src).join('');
  return ['/*', `${MARK}這一段沒有轉成功，下面是原文`, ...source.replaceAll('*/', '*\\/').split('\n').map((line) => (line.startsWith('::') ? ` ${line}` : line)), '*/', ...(widget ? [] : [...new Set(links)])];
}

function write(files, file, list) {
  const lines = [];
  for (const one of list) {
    one.file = file;
    one.at = lines.length + 1;
    lines.push(`:: ${one.name}${one.tags.length ? ` [${one.tags.join(' ')}]` : ''}`, ...one.lines, '');
  }
  files.set(file, `${lines.join('\n')}`);
}

/** 從原本的遊戲搬過來的 setup。E 是引擎，遊戲一開就會放進來。 */
const setupFile = ({ code, uses }, lost) => `// 從原本的遊戲搬過來的。劇本裡用 fn.名稱。狀態在 E.S，內建函式在 E.H。
let E;
export const start = (engine) => void (E = engine);
const setup = {};
${[...uses].sort().map((name) => `const ${name} = ${HELPERS[name]};\n`).join('')}
${code}
${lost.length ? `
// 下面這些還沒搬過來，先放空的，遊戲才開得起來。原本的寫法在「要改寫的程式.js」。
${lost.map((name) => `setup.${name} = () => console.warn('setup.${name} 還沒搬過來');`).join('\n')}
` : ''}
export default setup;
`;

/** Setting.addToggle 這些 → game.js 的 settings。說明文字和選項寫死的才讀得出來。 */
function readSettings(script, done) {
  const found = {};
  for (const [, kind, name, rest] of stripCode(script).matchAll(/Setting\.add(Toggle|List|Range|Value|Header)\(\s*["']([^"']+)["']([\s\S]{0,800}?)\}\s*\)/g)) {
    const text = (key) => /^(["'`])([^<$]*)\1$/.exec(new RegExp(`\\b${key}\\s*:\\s*((["'\`])(?:\\\\.|(?!\\2).)*\\2)`).exec(rest)?.[1] ?? '')?.[2];
    const value = (key) => new RegExp(`\\b${key}\\s*:\\s*(-?\\d+(?:\\.\\d+)?|true|false)\\b`).exec(rest)?.[1];
    const list = /\blist\s*:\s*\[([^\]]*)\]/.exec(rest)?.[1].match(/"[^"]*"|'[^']*'/g)?.map((one) => one.slice(1, -1));
    const rule = { label: text('label'), desc: text('desc') };
    if (kind === 'Toggle') Object.assign(rule, { type: 'toggle', start: value('default') === 'true' });
    else if (kind === 'Range' && value('min') && value('max')) Object.assign(rule, { min: Number(value('min')), max: Number(value('max')), step: Number(value('step') ?? 1), start: Number(value('default') ?? value('min')) });
    else if (kind === 'List' && list?.length) Object.assign(rule, { options: list, start: text('default') ?? list[0] });
    else Object.assign(rule, { type: kind === 'Header' ? 'header' : 'value' });
    found[name] = Object.fromEntries(Object.entries(rule).filter(([, one]) => one !== undefined));
  }
  for (const { lines } of done) for (const [, name] of lines.join('\n').matchAll(/\bsetting\('([^']+)'\)/g)) found[name] ??= { type: 'value' };
  return found;
}

function gameFile(world, clean, settings) {
  const { tracks, groups, lists, background } = world.audio;
  const helpers = [...world.helpers].filter((name) => HELPERS[name]).sort();
  const parts = [];
  if (clean || helpers.length) parts.push(`helpers: {\n${clean ? '  ...setup,\n' : ''}${helpers.map((name) => `  ${name}: ${HELPERS[name].replace(/\n {2}/g, '\n  ').replace(/\n(?=\S| {2})/g, '\n')},`).join('\n')}${helpers.length ? '\n' : ''}},`);
  const audio = Object.entries({ tracks, groups, lists, background }).filter(([, value]) => value === true || Object.keys(value).length);
  if (audio.length) parts.push(`audio: ${JSON.stringify(Object.fromEntries(audio), null, 2)},`);
  if (world.preload.size) parts.push(`preload: ${JSON.stringify([...world.preload])},`);
  if (Object.keys(settings).length) parts.push(`settings: ${JSON.stringify(settings, null, 2)},`);
  if (!parts.length) return null;
  if (clean) parts.unshift('setup: start,');
  return `import { defineGame } from 'kitan';\n${clean ? "import setup, { start } from './setup.js';\n" : ''}\nexport default defineGame({\n${parts.join('\n').replace(/^(?=.)/gm, '  ')}\n});\n`;
}

/** StoryInterface：#passages 換成放文字的地方，data-passage 兩邊寫法一樣。 */
function layout(html, world) {
  const text = html
    .replace(/<([a-z]+)((?:\s[^<>]*)?\sid\s*=\s*["']?passages["']?[^<>]*)>\s*<\/\1>/i, '<$1$2 data-panel="log"></$1>\n<div data-panel="choices"></div>')
    .replace(/\bdata-(?:init-)?passage\s*=\s*(["'])(.*?)\1/g, (_, quote, name) => `data-passage=${quote}${world.names.get(name) ?? name}${quote}`)
    .replace(/<script\b[\s\S]*?<\/script>/gi, '');
  return `${text.trim()}\n`;
}

// ---------------------------------------------------------------------------
// 報告
// ---------------------------------------------------------------------------

const number = (value) => value.toLocaleString('en-US');
export const summary = ({ stats }) =>
  [
    `${number(stats.total)} 段：轉好 ${number(stats.good)} 段，要自己看 ${number(stats.look)} 段，沒轉成功 ${number(stats.failed)} 段。`,
    stats.wait ? `另外 ${number(stats.wait)} 段轉好了，但用到遊戲自己加的 macro。那 ${number(stats.macros.length)} 種各留了一個空元件，寫好就會動。` : null,
  ].filter(Boolean).join('\n');

/** 原因 → 幾處，多的在前面。 */
export function reasons({ done }) {
  const count = new Map();
  for (const { todos } of done) for (const { why } of todos) count.set(why, (count.get(why) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]);
}

/** --report 印的：只有數字和 macro 的名稱，沒有內文。 */
export function outline(result, limit = 15) {
  const { stats } = result;
  const lines = [summary(result)];
  const found = reasons(result);
  if (found.length) lines.push('', '要自己看的原因：', ...found.slice(0, limit).map(([why, times]) => `${String(number(times)).padStart(7)} 處　${why}`));
  if (found.length > limit) lines.push(`        還有 ${found.length - limit} 種`);
  if (stats.macros.length) lines.push('', '要自己寫的元件，用得多的在前面：', `  ${stats.macros.slice(0, limit).map(([name, times]) => `${name} ${number(times)}`).join('、')}${stats.macros.length > limit ? `…還有 ${stats.macros.length - limit} 種` : ''}`);
  return lines.join('\n');
}

function report(result) {
  const { title, done, stats, renamed, rest, world } = result;
  const lines = [`${title}：從 SugarCube 轉過來的結果`, '', outline(result, 40)];
  if (rest) lines.push('', '原本的 JavaScript', '  能直接用的 setup 已經搬到 setup.js。其他的在「要改寫的程式.js」，要自己改寫，Kitan 不會載入它。');
  if (result.missing.size) lines.push('  沒搬的函式和原因：', ...[...result.missing].map(([name, why]) => `    ${name}　${why}`));
  const notes = new Map();
  for (const one of done) for (const note of one.notes) notes.set(note, [...(notes.get(note) ?? []), one.name]);
  if (notes.size) lines.push('', '轉好了，但跟原本不完全一樣', ...[...notes].map(([note, names]) => `  ${note}（${number(names.length)} 段：${names.slice(0, 5).join('、')}${names.length > 5 ? '…' : ''}）`));
  if (renamed.length) lines.push('', '名稱裡有 Kitan 認得的符號，換掉了', ...renamed.map(([from, to]) => `  ${from} → ${to}`));
  if (world.files.size) lines.push('', `用到 ${number(world.files.size)} 個圖片、聲音檔。路徑是算出來的看不到，請把整個素材資料夾放進 assets/。`);
  const marked = done.filter((one) => one.failed || one.todos.length);
  if (marked.length) lines.push('', '一段一段看');
  for (const one of marked) {
    lines.push('', `${one.file}:${one.at}　${one.was}${one.failed ? '　沒轉成功，留著原文' : ''}`);
    for (const { what, why } of one.todos) {
      const key = what.replace(/…$/, '').replaceAll('*/', '*\\/').slice(0, 60);
      const at = one.failed ? -1 : one.lines.findIndex((line) => line.includes(key));
      lines.push(`  第 ${one.at + (at < 0 ? 0 : at + 1)} 行　${what}`, `      ${why}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/** 寫成專案。回傳找不到的素材。 */
export async function writeGame(result, base, target) {
  for (const [file, text] of result.files) {
    const full = inside(target, file);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, text);
  }
  await mkdir(path.join(target, 'assets'), { recursive: true });
  for (const [file, data] of result.binary) await writeFile(inside(target, `assets/${file}`), data);
  const missing = [];
  let copied = 0;
  for (const file of result.world.files) {
    if (/^(?:[a-z]+:|\/\/|\{)/i.test(file) || [...result.binary.keys()].includes(file)) continue;
    const plain = decode(file.split(/[?#]/)[0]);
    const [from, to] = [path.resolve(base, plain), path.resolve(target, 'assets', plain)];
    // 只拿遊戲資料夾裡的，不跟著 ../ 走出去
    if (!from.startsWith(path.resolve(base) + path.sep) || !to.startsWith(path.resolve(target, 'assets') + path.sep) || !existsSync(from) || !(await stat(from)).isFile()) {
      missing.push(file);
      continue;
    }
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(from, to);
    copied++;
  }
  if (missing.length) {
    const file = path.join(target, 'import-report.txt');
    await writeFile(file, `${await readFile(file, 'utf8')}\n找不到這些素材，要自己放進 assets/\n${missing.map((one) => `  ${one}`).join('\n')}\n`);
  }
  return { copied: copied + result.binary.size, missing };
}

function inside(target, file) {
  const full = path.resolve(target, file);
  if (!full.startsWith(path.resolve(target) + path.sep)) throw friendly(`檔名不對：${file}`);
  return full;
}
const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
