/**
 * kitan check 的靜態部分裡，跟劇本語法無關的那些：檔案放錯地方、名稱打錯、資料檔裡的劇本、game.js 的欄位和行號。
 * 每個函式回傳 { errors, notes }，寫法都是「檔案:行號  說明」。
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';
import { compile } from '../src/core/lang.js';
import { legacy } from '../src/core/legacy.js';
import { FENCE } from '../src/core/markup.js';
import { distance } from '../src/core/store.js';
import { configName } from './data.js';
import { ENGINE } from './project.js';

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lineAt = (text, at) => text.slice(0, at).split('\n').length;
/** 只差一兩個字，八成是打錯。比「是不是要用」的提示嚴格，因為這裡會當成錯誤。 */
export function near(word, list) {
  const limit = word.length >= 5 ? 2 : word.length >= 2 ? 1 : 0;
  let best = null;
  let least = limit + 1;
  for (const one of list) {
    if (one === word) return null;
    const score = one.toLowerCase() === word.toLowerCase() ? 0 : distance(word.toLowerCase(), one.toLowerCase());
    if (score < least) [best, least] = [one, score];
  }
  return best;
}

// ---------------------------------------------------------------------------
// 檔案和資料夾
// ---------------------------------------------------------------------------

/** 引擎會讀的資料夾，和裡面要有什麼才算。 */
const FOLDERS = { story: /\.(?:kitan|mise|md)$/i, assets: /\.\w+$/, data: /\.(?:csv|tsv|ya?ml|json|txt|md)$/i, layouts: /\.html?$/i, lang: /\.(?:csv|tsv|json)$/i, vendor: /\.(?:js|css)$/i };
const FILES = ['game.js', 'style.css', 'kitan.json', 'shell.html'];
const SKIP = /^(?:node_modules|dist|\..*)$/;
const KITAN_KEYS = ['id', 'title', 'start', 'lang', 'layout', 'choice', 'icon', 'description', 'fonts', 'mods', 'plugins', 'inline'];

async function walk(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full, base)));
    else found.push(path.relative(base, full).split(path.sep).join('/').normalize('NFC'));
  }
  return found.sort();
}

/** 最外層名稱打錯的資料夾和檔案。沒有劇本時，openProject 也用它來提示。 */
export async function strays(root) {
  if (!existsSync(root)) return [];
  const found = [];
  const entries = (await readdir(root, { withFileTypes: true })).filter(({ name }) => !SKIP.test(name));
  const names = entries.map(({ name }) => name);
  for (const entry of entries) {
    const known = entry.isDirectory() ? Object.keys(FOLDERS) : FILES;
    if (known.includes(entry.name)) continue;
    const want = near(entry.name, known.filter((one) => !names.includes(one)));
    if (!want) continue;
    if (entry.isDirectory() && !(await walk(path.join(root, entry.name))).some((file) => FOLDERS[want].test(file))) continue;
    found.push({ name: entry.name, want, text: `${entry.name}${entry.isDirectory() ? '/' : ''}  沒有讀進來。是不是要叫「${want}」？` });
  }
  return found;
}

/** 圖片開頭的幾個位元組。副檔名是圖片、內容卻不是任何一種圖的，瀏覽器畫不出來（只是副檔名標錯種類還畫得出來）。 */
const MAGIC = [[0x89, 0x50, 0x4e, 0x47], [0xff, 0xd8], [0x47, 0x49, 0x46], [0x52, 0x49, 0x46, 0x46], [0x42, 0x4d], [0, 0, 0]]; // png jpg gif webp bmp avif
const PICTURE = /^(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)$/;
const MOVIE = /^(?:mp4|m4v|webm|ogv|mov)$/;
const SOUND = /^(?:mp3|ogg|oga|opus|m4a|aac|flac|wav|weba|webm|mp4)$/;
const typeOf = (file) => /\.(\w+)(?:[?#].*)?$/.exec(file)?.[1].toLowerCase() ?? '';

/** 這個檔瀏覽器放不放得出來。沒問題回傳 null。 */
export function unplayable(file, kind) {
  const type = typeOf(file);
  if (!type || /^(?:data|blob):/.test(file)) return null;
  if (kind === 'sound') return SOUND.test(type) ? null : `「${file}」不是瀏覽器放得出來的聲音。請用 mp3、ogg、m4a 或 wav。`;
  return PICTURE.test(type) || MOVIE.test(type) || SOUND.test(type) || type === 'vtt' ? null : `「${file}」這種格式瀏覽器畫不出來。圖片請用 png、jpg、webp、gif 或 svg。`;
}

/** 專案裡的檔案：放錯地方、名稱打錯、不是 UTF-8、壞掉的圖、kitan.json 的欄位。 */
export async function checkFiles({ root, config }, { scripts }) {
  const errors = [];
  const notes = [];
  for (const { name, text } of await strays(root)) if (!scripts.includes(name)) errors.push(text); // 自己 import 的不算打錯
  for (const file of await walk(root)) {
    const [top] = file.split('/');
    if (/\.(?:kitan|mise)$/i.test(file) && file.includes('/') && top !== 'story') {
      if (top === 'mods') continue;
      if (!near(top, ['story'])) errors.push(`${file}  沒有讀進來。劇本要放在 story/ 裡面，或直接放在最外層。`);
    }
    if (/^layouts\/.+\.htm$/i.test(file)) errors.push(`${file}  沒有讀進來。副檔名要是 .html。`);
    if ((top === 'story' && /\.(?:kitan|mise|md)$/i.test(file)) || (!file.includes('/') && /\.(?:kitan|mise|js|css|html)$/i.test(file)) || /^layouts\/.+\.html$/i.test(file)) {
      const bytes = await readFile(path.join(root, file));
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        const lines = bytes.toString('latin1').split('\n');
        const bad = lines.findIndex((line) => {
          try {
            return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(line, 'latin1')) === null;
          } catch {
            return true;
          }
        });
        errors.push(`${file.replace(/^story\//, '')}:${bad + 1}  這個檔不是 UTF-8，字會變成亂碼。請在編輯器裡另存成 UTF-8。`);
      }
    }
    if (top === 'assets') {
      const bytes = await readFile(path.join(root, file));
      if (!bytes.length && (PICTURE.test(typeOf(file)) || SOUND.test(typeOf(file)))) errors.push(`${file}  是空的，裡面沒有東西。`);
      else if (/^(?:png|jpe?g|gif|webp)$/.test(typeOf(file)) && !MAGIC.some((head) => head.every((byte, i) => bytes[i] === byte))) errors.push(`${file}  副檔名是 .${typeOf(file)}，內容卻不是圖。請重新匯出。`);
    }
    if (/^vendor\/.+\.js$/i.test(file)) {
      await transform(await readFile(path.join(root, file), 'utf8'), { loader: 'js', logLevel: 'silent' }).catch((error) => {
        for (const { text, location } of error.errors ?? []) errors.push(`${file}:${location?.line ?? 1}  ${text}`);
      });
    }
  }
  if (existsSync(path.join(root, 'mods'))) notes.push('mods/ 不會讀進來：模組是玩家自己在遊戲裡安裝的。要變成遊戲的一部分，就把檔案搬進 story/、data/、assets/。');

  const name = configName(root);
  const text = existsSync(path.join(root, name)) ? await readFile(path.join(root, name), 'utf8') : '';
  const at = (key) => `${name}:${lineAt(text, Math.max(0, text.indexOf(`"${key}"`)))}  `;
  for (const key of Object.keys(config)) {
    if (KITAN_KEYS.includes(key)) continue;
    const want = near(key, KITAN_KEYS);
    if (want) errors.push(`${at(key)}沒有「${key}」這一項。是不是要用「${want}」？`);
    else notes.push(`${at(key)}沒有「${key}」這一項，寫了不會有作用。可以寫的有 ${KITAN_KEYS.join('、')}。`);
  }
  if (config.lang !== undefined) {
    const wrong = wrongLang(String(config.lang));
    if (wrong) errors.push(`${at('lang')}${wrong}`);
  }
  return { errors, notes };
}

/** 語言代號：eng 要寫 en，english 不是代號。 */
export function wrongLang(code) {
  let plain;
  try {
    [plain] = Intl.getCanonicalLocales(code);
  } catch {
    plain = null;
  }
  const known = plain && new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(plain);
  if (known && plain.split('-')[0] === code.split('-')[0].toLowerCase()) return null;
  return `「${code}」不是語言代號。${known ? `請寫「${plain}」。` : ''}英文是 en，日文是 ja，簡中是 zh-Hans。`;
}

/** JSON 裡同一層寫了兩次的名稱：後面的會蓋掉前面的，看不出來。 */
export function doubleKeys(text) {
  const found = [];
  const stack = [];
  for (const { 0: token, index } of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (stack.at(-1) && /^\s*:/.test(text.slice(index + token.length, index + token.length + 80))) {
      const key = JSON.parse(token);
      if (stack.at(-1).has(key)) found.push({ key, line: lineAt(text, index) });
      stack.at(-1).add(key);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// 劇本裡看起來像指令、其實會原樣印出來的字
// ---------------------------------------------------------------------------

/** 引擎認得的標籤。 */
const SPECIAL = ['元件', '初始', '選單', '接續', '結局', '修補', '面板', '頁首', '頁尾', 'widget', 'init', 'menu', 'more', 'ending', 'patch', 'panel', 'header', 'footer'];
const LINE_ENDS = /(?:→|－＞|—>|＝＞|=>)\s*([^\s→＞>].*?)\s*$/;

/** names 是有的段落；wanted 是有人連過去、卻不存在的。 */
export function slips(source, names, wanted = new Set(), scripts = '') {
  const errors = [];
  const notes = [];
  let raw = false;
  let code = false;
  let bold = null; // 還沒關的 **
  const close = () => {
    if (bold !== null) notes.push([bold, '這裡的 ** 沒有關，會原樣印出來。要印星號請寫 \\*。']);
    bold = null;
  };
  /** 標籤可以自己取，所以只有跟引擎認得的差一個字的才提醒。[面版:左] 這種有帶位置的，一定是打錯。 */
  const tags = (line, text) => {
    for (const tag of text.split(/[\s,，、]+/).filter(Boolean)) {
      const [name, place] = tag.split(/[:：]/);
      const want = SPECIAL.includes(name) || scripts.includes(tag) ? null : near(name, SPECIAL.filter((one) => one.length === name.length));
      if (want) (place ? errors : notes).push([line, `標籤「${tag}」是不是要用 [${want}${place ? `:${place}` : ''}]？`]);
    }
  };
  for (const [i, text] of source.replace(/\r\n?/g, '\n').split('\n').entries()) {
    const line = i + 1;
    const plain = text.trim();
    if (FENCE.test(plain)) raw = !raw;
    if (plain === '@js') code = true;
    if (code && plain === '@end') code = false;
    if (raw || code || plain.startsWith('//')) continue;
    if (!plain || /^(?:::|@|[+*]\s)/.test(plain)) close();
    const bare = plain.replace(/`[^`]*`|\\./g, '  ');
    if (/^(?:：：|:：|：:)/.test(plain)) errors.push([line, '段落標題的冒號要用半形：:: 名稱']);
    else if (/^[:：]\s+\S/.test(plain) && wanted.has(plain.slice(1).trim().replace(/\s*\[[^\]]*\]$/, ''))) errors.push([line, `段落標題要兩個冒號：:: ${plain.slice(1).trim()}`]);
    else if (/^::.*【.*】\s*$/.test(plain)) errors.push([line, '標籤的括號要用半形：[結局]']);
    else if (/^::\s/.test(plain)) tags(line, /\[([^\]]*)\]\s*$/.exec(plain)?.[1] ?? '');
    else if (/^＠\p{L}/u.test(plain)) errors.push([line, `「＠」要用半形：@${plain.slice(1).split(/\s/)[0]}`]);
    else if (/^＋\s*\S/.test(plain)) (/->|→|－＞/.test(plain) ? errors : notes).push([line, '選項開頭的「＋」要用半形：+ 文字 -> 段落']);
    else if (/^\+[^\s+\d].*->/.test(plain)) errors.push([line, '+ 後面要空一格，才會是選項。']);
    else if (/^[+*]\s/.test(plain) && !bare.includes('->')) {
      const to = LINE_ENDS.exec(bare)?.[1];
      if (to && names.has(to)) errors.push([line, `箭頭要寫成 ->，不然整行會變成選項的文字：… -> ${to}`]);
    }
    if (/!\[[^\]]*\]\([^)\s]+$/.test(bare)) errors.push([line, '圖片少了右括號：![說明](檔名.png)']);
    if (!/^[@]/.test(plain) && ((bare.match(/\*\*/g) ?? []).length % 2)) bold = bold === null ? line : null;
  }
  close();
  return { errors, notes };
}

// ---------------------------------------------------------------------------
// data/ 裡當劇本印的文字
// ---------------------------------------------------------------------------

/**
 * 劇本用 {kitan: data.事件[0].內文} 印的文字，跟 .kitan 一樣要檢查。看運算式最後是哪一欄，那一欄的每一筆都算。
 * files 是 { 資料名稱: 檔案 }，texts 是 { 檔案: 原文 }。回傳的 passages 跟編譯出來的段落同形狀，行號已經換成資料檔的。
 */
export function scriptsInData({ passages, sources, data, files, texts }) {
  const fields = new Set();
  const lastOf = (code) => /(?:^|[.\s])([\p{ID_Start}_][\p{ID_Continue}]*)\s*(?:\[[^\]]*\]\s*)*$/u.exec(code.trim())?.[1];
  for (const { prints } of passages) {
    for (const { code } of prints) {
      const name = lastOf(code);
      if (!name || /\($|\)$/.test(code.trim())) continue;
      if (!name.startsWith('_')) fields.add(name);
      // @for _文 of data.旁白 … {kitan: _文}
      else for (const [, text] of sources) for (const [, list] of text.matchAll(new RegExp(`${escaped(name)}\\b[^\\n]*?\\sof\\s+([^\\n}]+)`, 'gu'))) if (lastOf(list)) fields.add(lastOf(list));
    }
  }
  const found = [];
  const errors = [];
  if (!fields.size) return { passages: found, errors };
  const from = new Map(); // 檔案 → 找到第幾行了
  const add = (text, keys) => {
    const name = keys.join('.').replace(/\.(\d+)(?=\.|$)/g, '[$1]');
    const top = Object.keys(files).find((one) => name === one || name.startsWith(`${one}.`) || name.startsWith(`${one}[`));
    const file = top ? `data/${files[top]}` : null;
    const rows = top ? texts[files[top]].split(/\r?\n/) : [];
    const seek = (line, start) => {
      const inJson = JSON.stringify(line).slice(1, -1);
      return line ? rows.findIndex((row, i) => i >= start && (row.includes(line) || row.includes(inJson) || row.includes(line.replaceAll('"', '""')))) : -1;
    };
    const lines = text.split('\n').map((line) => line.trim());
    const head = lines.findIndex(Boolean);
    const start = Math.max(0, seek(lines[head] ?? '', from.get(file) ?? 0));
    from.set(file, start + 1);
    /** 這段文字的第幾行 → 資料檔的第幾行。 */
    const at = (line) => {
      const row = seek(lines[line - 1] ?? '', start);
      return (row < 0 ? start : row) + 1;
    };
    const where = file ?? 'game.js 的 data';
    for (const { line, text: wrong, sure } of legacy(text)) if (sure) errors.push(`${where}:${at(line)}  ${wrong}`);
    let made;
    try {
      [made] = compile(`:: ${name}\n${text}`, where).passages;
    } catch (error) {
      if (error.name !== 'CompileError') throw error;
      errors.push(`${where}:${at(error.line - 1)}  ${error.reason}`);
      return;
    }
    const moved = Object.fromEntries(Object.entries(made).map(([key, list]) => [key, Array.isArray(list) ? list.map((one) => (one && typeof one === 'object' && typeof one.line === 'number' ? { ...one, line: at(one.line - 1) } : one)) : list]));
    found.push({ ...moved, file: where, line: at(1), text, at, data: true });
  };
  const seen = new Set();
  const visit = (value, keys, wanted) => {
    if (typeof value === 'string') return void (wanted && add(value, keys));
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    for (const [key, inner] of Object.entries(value)) visit(inner, [...keys, key], Array.isArray(value) ? wanted : fields.has(key));
  };
  visit(data, [], false);
  return { passages: found, errors };
}

// ---------------------------------------------------------------------------
// game.js
// ---------------------------------------------------------------------------

/** 註解換成空白，長度不變。 */
export function noComments(code) {
  return code.replace(/(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (whole, quote) => (quote ? whole : whole.replace(/[^\n]/g, ' ')));
}

/** 在作者的程式裡找東西在哪一行。scripts 是 [[檔名, 原文], …]，game.js 排第一。 */
export class Places {
  constructor(scripts, config = '', place = 'kitan.json') {
    this.place = place;
    this.scripts = scripts.map(([file, text]) => [file, noComments(text)]);
    this.config = config;
  }

  /** 一層一層的欄位，例如 ['stats', '體力']。找不到第一個就回傳 null。 */
  of(keys) {
    for (const [file, text] of [...this.scripts, ...(this.config ? [[this.place, this.config]] : [])]) {
      let at = -1;
      for (const key of keys) {
        const next = new RegExp(`(?<![\\p{ID_Continue}$.])(["'\`]?)${escaped(key)}\\1\\s*(?=[:(,}=]|$)`, 'gmu');
        next.lastIndex = Math.max(at, 0);
        const hit = next.exec(text);
        if (!hit) break;
        at = hit.index;
      }
      if (at >= 0) return `${file}:${lineAt(text, at)}`;
    }
    return null;
  }

  /** 寫成字串的，例如 'hero/body.png'。 */
  text(value) {
    for (const [file, text] of [...this.scripts, [this.place, this.config]]) {
      const at = [`'${value}'`, `"${value}"`, `\`${value}\``].map((one) => text.indexOf(one)).filter((one) => one >= 0);
      if (at.length) return `${file}:${lineAt(text, Math.min(...at))}`;
    }
    return null;
  }

  /** 「game.js 的 audio.tracks「海浪」：…」→「game.js:5  audio.tracks「海浪」：…」 */
  pin(message) {
    const match = /^(?:game\.js|(?:kitan|mise)\.json) 的 ([\w.]+)(?:「([^」]+)」)?(?:：|\s)?/.exec(message);
    if (!match) return message;
    const [whole, keys, name] = match;
    const place = this.of([...keys.split('.'), ...(name ? [name] : [])]);
    return place ? `${place}  ${keys}${name ? `「${name}」` : ''}：${message.slice(whole.length)}` : message;
  }

  /** 引擎開不起來的錯誤：從訊息裡的名字猜是哪一行。 */
  blame(message) {
    const names = [...message.matchAll(/「([^」]+)」|"([^"]+)"/g)].map((match) => match[1] ?? match[2]);
    const place = names.map((name) => this.of([name])).find(Boolean) ?? names.map((name) => this.text(name)).find(Boolean);
    return `${place ?? 'game.js'}  ${message}`;
  }
}

/** 型別檔裡某一種東西有哪些欄位。 */
const types = await readFile(path.join(ENGINE, 'src/index.d.ts'), 'utf8');
export function fieldsOf(name) {
  const body = new RegExp(`^export interface ${name}\\b[^{]*\\{\\n([\\s\\S]*?)^\\}`, 'm').exec(types)[1];
  return [...body.matchAll(/^ {2}(?:readonly )?'?([\w$:]+)'?\??\s*[(:<]/gm)].map((match) => match[1]);
}

/** game.js 的欄位：打錯的名字、不存在的圖、找不到的段落。 */
export function checkDefinition(definition, E, places) {
  const errors = [];
  const notes = [];
  const put = (keys, text) => errors.push(`${places.of(keys) ?? 'game.js'}  ${text}`);
  const look = (def, kind, keys, strict = false) => {
    if (def === null || typeof def !== 'object' || Array.isArray(def)) return;
    const known = fieldsOf(kind);
    for (const key of Object.keys(def)) {
      if (known.includes(key)) continue;
      const want = near(key, known.filter((one) => !(one in def)));
      if (want) put([...keys, key], `沒有「${key}」這個欄位。是不是要用「${want}」？`);
      else if (strict) notes.push(`${places.of([...keys, key]) ?? 'game.js'}  沒有「${key}」這個欄位，引擎不會用到它。`);
    }
  };
  look(definition, 'Definition', [], true);
  for (const [id, def] of Object.entries(definition.stats ?? {})) look(def, 'Stat', ['stats', id]);
  for (const [id, def] of Object.entries(definition.npcs ?? {})) look(def, 'Npc', ['npcs', id]);
  for (const [id, def] of Object.entries(definition.actions ?? {})) look(def, 'Action', ['actions', id]);
  for (const [id, def] of Object.entries(definition.scenes ?? {})) look(def, 'Scene', ['scenes', id]);
  for (const [id, def] of Object.entries(definition.panels ?? {})) look(def, 'Panel', ['panels', id]);
  for (const [id, def] of Object.entries(definition.settings ?? {})) look(def, 'Setting', ['settings', id]);

  // 立繪、場景寫的圖
  const seen = new Set();
  const pictures = (value, keys) => {
    if (typeof value === 'string') {
      if (!/\.(?:png|jpe?g|webp|gif|avif|svg|bmp|webm|mp4)$/i.test(value) || /^(?:https?:|data:|\/\/)/.test(value)) return;
      const shape = new RegExp(`^${value.replace(/^assets\//, '').split(/\{[^}]*\}/).map(escaped).join('.*')}$`);
      if (value.includes('{') ? [...E.assets.keys()].some((file) => shape.test(file)) : E.asset(value)) return;
      errors.push(`${places.text(value) ?? places.of(keys) ?? 'game.js'}  ${E.unknown('素材', value, E.assets.keys())}`);
      return;
    }
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    for (const [key, inner] of Object.entries(value)) pictures(inner, [...keys, key]);
  };
  for (const key of ['actor', 'actors', 'scenes', 'npcs']) pictures(definition[key], [key]);

  const spots = new Set([...E.passages.keys(), ...E.scenes.keys(), ...[...E.passages.values()].flatMap((one) => one.tags)]);
  for (const [id, def] of Object.entries(definition.actions ?? {})) {
    if (!def) continue;
    for (const where of [def.where ?? []].flat()) if (!spots.has(where)) put(['actions', id, 'where'], `actions「${id}」的 where：${E.unknown('段落、場景或標籤', where, spots)}`);
    if (typeof def.goto === 'string' && !def.goto.startsWith('@') && !E.passages.has(def.goto)) put(['actions', id, 'goto'], `actions「${id}」的 goto：${E.unknown('段落', def.goto, E.passages.keys())}`);
  }

  // 程式裡讀的 S.名稱
  const own = Object.keys(E.store.snapshot()).filter((name) => !name.startsWith('_'));
  for (const [file, text] of places.scripts) {
    if (!/\.(?:m?jsx?|tsx?)$/.test(file)) continue;
    for (const { index, 1: name } of text.matchAll(/(?<![\p{ID_Continue}$.])(?:E\.)?S\.([\p{ID_Start}$][\p{ID_Continue}$]*)/gu)) {
      if (E.store.has(name) || new RegExp(`S\\.${escaped(name)}\\s*(?:=(?!=)|\\?\\?=|[-+*/]=|\\+\\+|--)`).test(text)) continue;
      const want = near(name, own);
      if (want) errors.push(`${file}:${lineAt(text, index)}  找不到狀態「${name}」。是不是要用「${want}」？`);
    }
  }
  return { errors, notes };
}

// ---------------------------------------------------------------------------
// 版面和樣式
// ---------------------------------------------------------------------------

const LAYOUT_DATA = ['panel', 'region', 'passage', 'bind', 'action', 'goto', 'toggle', 'zone', 'own', 'open', 'part', 'group', 'id', 'theme', 'tags', 'who', 'from', 'text', 'hint', 'key', 'cost'];
const VOID = /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const LOOSE = /^(?:p|li|dt|dd|option|tr|td|th|tbody|thead|tfoot|colgroup)$/; // 不寫收尾也合法的

/** layouts/ 的 HTML：data- 打錯、標籤沒關。回傳 [[行號, 說明], …]。 */
export function checkHtml(html) {
  const found = [];
  const text = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, (part) => part.replace(/[^\n]/g, ' '));
  const open = [];
  for (const { 0: whole, 1: close, 2: name, 3: attrs, index } of text.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    const tag = name.toLowerCase();
    for (const { 1: key } of attrs.matchAll(/\sdata-([\w-]+)/g)) {
      const want = LAYOUT_DATA.includes(key) ? null : near(key, LAYOUT_DATA);
      if (want) found.push([lineAt(text, index + whole.indexOf(`data-${key}`)), `沒有 data-${key}。是不是要用 data-${want}？`]);
    }
    if (VOID.test(tag) || LOOSE.test(tag) || /\/\s*$/.test(attrs)) continue;
    if (!close) open.push({ tag, line: lineAt(text, index) });
    else if (open.at(-1)?.tag === tag) open.pop();
    else {
      const at = open.findLastIndex((one) => one.tag === tag);
      if (at < 0) found.push([lineAt(text, index), `</${tag}> 前面沒有對應的 <${tag}>。`]);
      else for (const one of open.splice(at).slice(1)) found.push([one.line, `<${one.tag}> 沒有關，少了 </${one.tag}>。`]);
    }
  }
  for (const { tag, line } of open) found.push([line, `<${tag}> 沒有關，少了 </${tag}>。`]);
  return found;
}

/** 樣式裡的 --m-… 有沒有打錯。files 是 [[檔名, 原文], …]。 */
/** 面板裡才有的，跟 docs/layout.md 的表一樣。 */
const INSIDE = new Set('log entry echo choice choices group locked cost hint link inline locked-why input ask list table quote raw revealed part say who line mood vital bar delta button tools dialog dialog-body field note tip passage header footer notice slot slot-note panel panel-title'.split(' ').map((name) => `.m-${name}`));
const ZONES = ['.m-top', '.m-left', '.m-center', '.m-right', '.m-bottom', '.m-back'];

/** 版面的骨架和面板是兩層，選擇器跨不過去：.外框 .m-log 永遠選不到東西。回傳 [外框, 面板裡的]。 */
function crossing(selector, frame) {
  const steps = selector.match(/(?:\[[^\]]*\]|\([^)]*\)|[^\s>+~])+/g) ?? [];
  const names = (step) => step.replace(/\([^)]*\)|\[[^\]]*\]/g, '').match(/[.#][\p{L}\p{N}_-]+/gu) ?? [];
  for (const [i, step] of steps.entries()) {
    const outer = names(step).find((name) => frame.has(name));
    const inner = outer && steps.slice(i + 1).flatMap(names).find((name) => INSIDE.has(name));
    if (inner) return [outer, inner];
  }
  return null;
}

/** told 是劇本和資料：那裡也用到的 class，面板裡就有，不能算骨架的。 */
export async function checkCss(files, scripts, layouts = new Map(), told = '') {
  const frame = new Set(ZONES);
  // 整個名稱比對，不能只看有沒有這幾個字：中文的 class 很短，內文裡到處都是
  const used = new Set([...told.matchAll(/(["'`])([^"'`\n]*)\1|\bclass=([^\s"'`>]+)/g)].flatMap(([, , quoted, bare]) => (quoted ?? bare).split(/[\s.#<>=]+/)));
  for (const html of layouts.values()) {
    if (typeof html !== 'string') continue;
    for (const { 1: kind, 2: value } of html.matchAll(/\s(class|id)\s*=\s*["']([^"']*)["']/g)) for (const name of value.split(/\s+/).filter(Boolean)) if (!used.has(name)) frame.add((kind === 'id' ? '#' : '.') + name);
  }
  const engine = (await Promise.all(['kitan.css', 'presets.css'].map((file) => readFile(path.join(ENGINE, 'src/style', file), 'utf8')))).join('\n');
  const known = new Set([...engine.matchAll(/--m-[\w-]+/g)].map(([name]) => name));
  const errors = [];
  const all = files.map(([, text]) => text).join('\n') + scripts;
  for (const [file, source] of files) {
    const text = source.replace(/\/\*[\s\S]*?\*\//g, (part) => part.replace(/[^\n]/g, ' '));
    for (const { 0: name, index } of text.matchAll(/--m-[\w-]+/g)) {
      if (known.has(name)) continue;
      const times = all.split(name).length - 1;
      const want = near(name, known);
      if (want && times === 1) errors.push(`${file}:${lineAt(text, index)}  引擎沒有「${name}」這個樣式變數。是不是要用「${want}」？`);
    }
    for (const { 0: whole, 1: selectors, index } of text.matchAll(/([^{}@;]+)\{/g)) {
      const found = selectors.split(/,(?![^(]*\))/).map((one) => crossing(one, frame)).find(Boolean);
      if (found) errors.push(`${file}:${lineAt(text, index + whole.search(/\S/))}  「${found[0]}」在版面的骨架裡，「${found[1]}」在面板裡，這樣選不到。只有一種版面才要的，寫 [data-layout="版面名稱"] ${found[1]}；都要的直接寫 ${found[1]}。`);
    }
  }
  return errors;
}

/** @effect 可以用的名稱：引擎的，加上作者自己在樣式裡寫的 .do-名稱。 */
export async function effectNames(files) {
  const engine = await readFile(path.join(ENGINE, 'src/style/kitan.css'), 'utf8');
  return new Set([engine, ...files.map(([, text]) => text)].flatMap((text) => [...text.matchAll(/\.do-([\p{L}\p{N}_-]+)/gu)].map((match) => match[1])));
}
