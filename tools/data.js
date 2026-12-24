/**
 * data/ 底下的資料檔 → 純資料。打包時就轉好，遊戲執行時不用再解析。
 *   .csv .tsv   第一列是標題，一列一筆
 *   .yaml .yml  清單、對照表、引號、多行文字。其他寫法會報錯，不會猜
 *   .json       照原樣
 *   .txt .md    整份是一段文字
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** 專案的設定檔叫什麼。以前叫 mise.json，只有舊的就用舊的。 */
export const configName = (root) => (!existsSync(path.join(root, 'kitan.json')) && existsSync(path.join(root, 'mise.json')) ? 'mise.json' : 'kitan.json');

export class DataError extends Error {
  constructor(message, line = 1) {
    super(message);
    this.line = line;
  }
}
const fail = (message, line) => {
  throw new DataError(message, line);
};

export const DATA_EXT = /\.(csv|tsv|ya?ml|json|txt|md)$/i;

/** 一份檔案的內容 → 資料。text 是已經解好碼的字。 */
export function parseData(file, text, short = null) {
  const type = path.extname(file).toLowerCase();
  if (type === '.csv') return parseCsv(text, null, short);
  if (type === '.tsv') return parseCsv(text, '\t', short);
  if (type === '.yaml' || type === '.yml') return parseYaml(text);
  if (type === '.json') return parseJson(text);
  return text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
}

/**
 * 檔案 → 文字。Excel 存的 CSV 常常不是 UTF-8：繁中是 Big5，簡中是 GBK，「Unicode 文字」是 UTF-16。
 * 回傳 { text, encoding }，encoding 是 null 表示就是 UTF-8。
 */
export function decode(bytes, lang = 'zh-Hant') {
  const read = (encoding) => {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      return null;
    }
  };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: read('utf-16le') ?? '', encoding: 'UTF-16' };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: read('utf-16be') ?? '', encoding: 'UTF-16' };
  const plain = read('utf-8');
  if (plain !== null) return { text: plain, encoding: null };
  const order = /hans|cn|sg/i.test(lang) ? ['gb18030', 'big5'] : ['big5', 'gb18030'];
  for (const encoding of order) {
    const text = read(encoding);
    if (text !== null) return { text, encoding: encoding === 'big5' ? 'Big5' : 'GBK' };
  }
  return fail('看不出是什麼編碼。請另存成 UTF-8。');
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i;

/** 沒加引號的字：看起來是數字就變數字，TRUE、FALSE 變成 true、false。007 這種開頭有 0 的還是文字。 */
const plainValue = (text) => (NUMBER.test(text) ? Number(text) : /^true$/i.test(text) ? true : /^false$/i.test(text) ? false : text);

/** short 會收到少了幾格的那幾列：{ line, have, want }。少的當成空的。 */
export function parseCsv(text, separator = null, short = null) {
  text = text.replace(/^\uFEFF/, '');
  separator ??= guess(text);
  const rows = [];
  let row = [];
  let line = 1;
  let start = 1;
  for (let i = 0; i <= text.length; ) {
    // 一格
    let value;
    if (text[i] === '"') {
      const from = line;
      let out = '';
      for (i++; ; i++) {
        if (i >= text.length) fail('這一格的引號 " 一直沒有關。', from);
        if (text[i] === '"') {
          if (text[i + 1] !== '"') break;
          i++;
        }
        if (text[i] === '\n') line++;
        if (text[i] !== '\r') out += text[i];
      }
      i++;
      while (text[i] === ' ') i++;
      if (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') fail('引號 " 後面還有字。裡面要放引號的話，請寫兩個 ""。', line);
      value = out;
    } else {
      const from = i;
      while (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') i++;
      value = plainValue(text.slice(from, i).trim());
    }
    row.push(value);
    if (text[i] === separator) {
      i++;
      continue;
    }
    if (row.some((one) => one !== '')) rows.push({ row, line: start });
    row = [];
    if (text[i] === '\r') i++;
    if (text[i] === '\n' || text[i - 1] === '\r') line++;
    if (text[i] === '\n') i++;
    else if (i >= text.length) break;
    start = line;
  }
  if (!rows.length) return [];
  const [{ row: head, line: top }, ...body] = rows;
  const names = head.map((one) => String(one).trim());
  names.forEach((name, i) => {
    if (name && names.indexOf(name) !== i) fail(`有兩欄都叫「${name}」。`, top);
    if (name === '__proto__') fail('「__proto__」不能當欄位名稱。', top);
  });
  if (short) for (const { row: cells, line: at } of body) if (cells.length < names.length && names.slice(cells.length).some(Boolean)) short({ line: at, have: cells.length, want: names.length });
  return body.map(({ row: cells, line: at }) => {
    const extra = cells.findIndex((one, i) => one !== '' && !names[i]);
    if (extra >= 0) fail(`第 ${extra + 1} 欄有「${cells[extra]}」，但第一列沒有這一欄的標題。字裡面有逗號的話，整格要用引號包起來。`, at);
    return Object.fromEntries(names.flatMap((name, i) => (name ? [[name, cells[i] ?? '']] : [])));
  });
}

/** 歐洲的 Excel 用分號，「Unicode 文字」用 tab。看第一列有什麼。 */
function guess(text) {
  const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  return first.includes(',') ? ',' : first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

export function parseJson(text) {
  text = text.replace(/^\uFEFF/, '');
  try {
    return JSON.parse(text);
  } catch (error) {
    return fail(`JSON 寫錯了：${error.message.replace(/ in JSON at position.*$|, (?:\.{3})?".*$/s, '')}。最後一項後面不能有逗號，名稱和文字都要用雙引號。`, wrongLine(text));
  }
}

/** 錯在第幾行。訊息不一定有寫位置，所以從頭一行一行加，加到不只是「還沒寫完」為止。 */
function wrongLine(text) {
  const lines = text.split('\n');
  const broken = (count) => {
    const part = lines.slice(0, count).join('\n');
    try {
      JSON.parse(part);
      return false;
    } catch ({ message }) {
      const at = Number(/position (\d+)/.exec(message)?.[1] ?? -1);
      return !/end of JSON|Unterminated/.test(message) && at < part.trimEnd().length;
    }
  };
  // 多出來的逗號：錯在寫逗號的那一行，不是後面的括號
  const extra = /,(?=\s*[}\]])/.exec(text.replace(/"(?:[^"\\\n]|\\.)*"/g, (part) => ' '.repeat(part.length)));
  let [low, high] = [1, lines.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (broken(middle)) high = middle;
    else low = middle + 1;
  }
  const comma = extra ? text.slice(0, extra.index).split('\n').length : Infinity;
  return Math.min(low, comma);
}

// ---------------------------------------------------------------------------
// YAML：常用的那一部分
// ---------------------------------------------------------------------------

const QUOTE_IT = '這個符號開頭在 YAML 裡有別的意思。要當成文字，請整段用引號包起來，或用 | 換行寫。';

export function parseYaml(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let at = 0;
  let top = Infinity; // 開頭那個 --- 在哪裡
  const indentOf = (line) => /^ */.exec(line)[0].length;
  const isBlank = (line) => /^\s*(?:#.*)?$/.test(line);
  /** 跳過空行和註解，回傳下一行；沒有了就是 null。 */
  const peek = () => {
    while (at < lines.length && isBlank(lines[at])) at++;
    if (at >= lines.length) return null;
    const line = lines[at];
    if (at > top && /^---(?:\s|$)/.test(line)) fail('一個檔案只能放一份資料，請把 --- 後面的分到另一個檔案。', at + 1);
    if (/^ *\t/.test(line)) fail('YAML 的縮排只能用空白，不能用 tab。', at + 1);
    return { indent: indentOf(line), text: line.trim() };
  };

  /** 一整塊：清單、對照表，或單獨一個值。 */
  function block(indent) {
    const { text: first } = peek();
    if (/^-(?:\s|$)/.test(first)) return list(indent);
    if (keyOf(first, at + 1)) return map(indent);
    const line = at++;
    const value = scalar(first, line + 1);
    const next = peek();
    if (next && next.indent >= indent) fail('這一行接在一個值後面，看不出是什麼。很多行的文字請用 |。', at + 1);
    return value;
  }

  function list(indent) {
    const found = [];
    for (let next = peek(); next && next.indent === indent && /^-(?:\s|$)/.test(next.text); next = peek()) {
      const rest = stripComment(next.text.slice(1).trimStart(), at + 1);
      const inner = indent + next.text.length - next.text.slice(1).trimStart().length;
      if (rest === '') {
        at++;
        found.push(child(indent + 1));
      } else if (/^-(?:\s|$)/.test(rest) || keyOf(rest, at + 1)) {
        // - 名: 繩子：把「- 」換成空白，後面就是一塊縮得更深的對照表
        lines[at] = ' '.repeat(inner) + lines[at].trim().slice(1).trimStart();
        found.push(block(inner));
      } else found.push(value(rest, indent));
    }
    stray(indent);
    return found;
  }

  function map(indent) {
    const found = {};
    for (let next = peek(); next && next.indent === indent; next = peek()) {
      const line = at + 1;
      const key = keyOf(next.text, line);
      if (!key) {
        if (/^-(?:\s|$)/.test(next.text)) fail('對照表裡面不能直接接清單，縮排是不是少了？', line);
        fail(`「${next.text.slice(0, 20)}」看不懂。對照表要寫成「名稱: 值」，冒號後面要有空白。`, line);
      }
      const { name, rest } = key;
      if (name === '__proto__') fail('「__proto__」不能當名稱。', line);
      if (Object.hasOwn(found, name)) fail(`「${name}」寫了兩次。`, line);
      const text = stripComment(rest, line);
      if (text !== '') {
        found[name] = value(text, indent);
        continue;
      }
      at++;
      const below = peek();
      // 清單可以跟名稱對齊，不一定要縮進去
      found[name] = below && below.indent === indent && /^-(?:\s|$)/.test(below.text) ? list(indent) : child(indent + 1);
    }
    stray(indent);
    return found;
  }

  /** 沒有寫值，內容在下面、縮得更深。什麼都沒有就是 null。 */
  function child(least) {
    const next = peek();
    return next && next.indent >= least ? block(next.indent) : null;
  }

  /** 縮排跟誰都對不起來。 */
  function stray(indent) {
    const next = peek();
    if (next && next.indent > indent) fail('這一行縮得比上面深，看不出屬於誰。', at + 1);
  }

  /** 寫在同一行的值，或 | 開頭的多行文字。 */
  function value(text, indent) {
    const line = at++;
    const long = /^([|>])([+-]?)(\d?)([+-]?)$/.exec(text);
    if (long) return paragraph(long[1], long[2] || long[4], Number(long[3]), indent);
    // 括號或引號還沒關，就接下一行
    let whole = text;
    while (/^[[{"']/.test(whole) && open(whole) && at < lines.length) whole += `${/^["']/.test(whole) ? ' ' : '\n'}${lines[at++].trim()}`;
    const result = scalar(whole, line + 1);
    const next = peek();
    if (next && next.indent > indent) fail('上一行已經有值了，這一行又縮得更深。很多行的文字請用 |。', at + 1);
    return result;
  }

  function paragraph(mark, chomp, given, indent) {
    const kept = [];
    let depth = given ? indent + given : null;
    for (; at < lines.length; at++) {
      const line = lines[at];
      if (!line.trim()) {
        kept.push('');
        continue;
      }
      if (indentOf(line) <= indent) break;
      depth ??= indentOf(line);
      if (indentOf(line) < depth) fail('這一行縮得比第一行淺。多行文字要一樣深。', at + 1);
      kept.push(line.slice(depth));
    }
    let text = '';
    if (mark === '|') text = kept.join('\n');
    else kept.forEach((line, i) => (text += i === 0 ? line : line === '' ? '\n' : kept[i - 1] === '' || /^\s/.test(line) ? line : ` ${line}`));
    text = text.replace(/\n+$/, '');
    return chomp === '-' || !text ? text : `${text}\n`;
  }

  // 開頭的 ---
  if (peek()?.text === '---') at++;
  top = at - 1;
  const first = peek();
  if (!first) return null;
  const result = block(first.indent);
  if (peek()) fail('縮排對不起來，看不出這一行屬於誰。', at + 1);
  return result;
}

/** 「名稱: 值」→ { name, rest }；不是就回傳 null。 */
function keyOf(text, line) {
  const quoted = /^(["'])((?:\\.|(?!\1).)*)\1\s*:(?:\s+(.*))?$/s.exec(text);
  if (quoted) return { name: scalar(`${quoted[1]}${quoted[2]}${quoted[1]}`, line), rest: quoted[3] ?? '' };
  if (/^["'[{|>#]/.test(text)) return null;
  const plain = /^(.+?)\s*:(?:\s+(.*))?$/s.exec(text);
  if (!plain) return null;
  if (/^[&*!%@`?]/.test(plain[1])) return null;
  return { name: plain[1], rest: plain[2] ?? '' };
}

/** 拿掉後面的「 # 註解」；引號裡的不算。 */
function stripComment(text, line) {
  for (let i = 0; i < text.length; i++) {
    if (i === 0 && (text[0] === '"' || text[0] === "'")) {
      const end = endQuote(text, 0);
      if (end < 0) return text; // 可能接到下一行
      i = end;
    } else if (text[i] === '#' && (i === 0 || /\s/.test(text[i - 1]))) return text.slice(0, i).trimEnd();
  }
  void line;
  return text.trimEnd();
}

function endQuote(text, from) {
  const mark = text[from];
  for (let i = from + 1; i < text.length; i++) {
    if (mark === '"' && text[i] === '\\') i++;
    else if (text[i] === mark) {
      if (mark === "'" && text[i + 1] === "'") i++;
      else return i;
    }
  }
  return -1;
}

/** 引號或 [ { 還沒關。 */
function open(text) {
  if (text[0] === '"' || text[0] === "'") return endQuote(text, 0) < 0;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if ((text[i] === '"' || text[i] === "'") && /[[{,:\s]/.test(text[i - 1] ?? ' ')) {
      const end = endQuote(text, i);
      if (end < 0) return true;
      i = end;
    } else if ('[{'.includes(text[i])) depth++;
    else if (']}'.includes(text[i])) depth--;
  }
  return depth > 0;
}

const ESCAPES = { n: '\n', t: '\t', r: '\r', 0: '\0', '"': '"', '\\': '\\', '/': '/', ' ': ' ' };

/** 一個值：引號、[清單]、{對照表}、數字、true、false、null，其他是文字。 */
function scalar(text, line) {
  let i = 0;
  const skip = () => {
    while (/\s/.test(text[i] ?? '')) i++;
  };
  function quoted() {
    const end = endQuote(text, i);
    if (end < 0) fail('引號一直沒有關。', line);
    const inner = text.slice(i + 1, end);
    const mark = text[i];
    i = end + 1;
    if (mark === "'") return inner.replaceAll("''", "'");
    return inner.replace(/\\(?:u([\da-f]{4})|(.))/gis, (whole, code, c) => {
      if (code) return String.fromCharCode(Number.parseInt(code, 16));
      return ESCAPES[c] ?? fail(`看不懂「${whole}」。要印反斜線請寫兩個 \\\\。`, line);
    });
  }
  function flow() {
    skip();
    const c = text[i];
    if (c === '"' || c === "'") return quoted();
    if (c === '[') {
      const found = [];
      for (i++; ; ) {
        skip();
        if (text[i] === ']') break;
        if (i >= text.length) fail('[ 一直沒有關。', line);
        found.push(flow());
        skip();
        if (text[i] === ',') i++;
        else if (text[i] !== ']') fail('[ ] 裡面的東西要用逗號隔開。整段是文字的話，請用引號包起來。', line);
      }
      i++;
      return found;
    }
    if (c === '{') {
      const found = {};
      for (i++; ; ) {
        skip();
        if (text[i] === '}') break;
        if (i >= text.length) fail('{ 一直沒有關。', line);
        const name = text[i] === '"' || text[i] === "'" ? quoted() : word(/[:,{}]/);
        skip();
        if (text[i] !== ':') fail('{ } 裡面要寫成「名稱: 值」。整段是文字的話，請用引號包起來。', line);
        i++;
        if (name === '__proto__' || Object.hasOwn(found, name)) fail(`「${name}」${name === '__proto__' ? '不能當名稱' : '寫了兩次'}。`, line);
        found[name] = flow();
        skip();
        if (text[i] === ',') i++;
        else if (text[i] !== '}') fail('{ } 裡面的東西要用逗號隔開。整段是文字的話，請用引號包起來。', line);
      }
      i++;
      return found;
    }
    return known(word(/[,[\]{}]/));
  }
  const word = (stop) => {
    const from = i;
    while (i < text.length && !stop.test(text[i])) i++;
    return text.slice(from, i).trim();
  };
  const known = (one) => {
    if (/^[&*!%@`]/.test(one)) fail(QUOTE_IT, line);
    if (one === '' || one === '~' || one === 'null') return null;
    return plainValue(one);
  };
  if (!/^["'[{]/.test(text)) return known(text);
  const result = flow();
  skip();
  if (i < text.length) fail(/^["']/.test(text) ? '引號後面還有字。整段都要包在引號裡。' : QUOTE_IT, line);
  return result;
}

// ---------------------------------------------------------------------------
// 整個 data/
// ---------------------------------------------------------------------------

/**
 * files 是 data/ 底下的路徑。資料夾會變成一層：data/商店/魚.csv → data.商店.魚。
 * 一次收齊所有錯誤：{ data, errors, notes }。
 */
export async function readDataFiles(dir, files, lang) {
  const data = {};
  const errors = [];
  const notes = [];
  const from = new Map();
  const texts = {};
  const skipped = files.filter((file) => !DATA_EXT.test(file));
  if (skipped.length) notes.push(`data/ 裡只讀 csv、tsv、yaml、json、txt、md，這些沒有讀進來：${skipped.join('、')}`);
  for (const file of files.filter((one) => DATA_EXT.test(one))) {
    const keys = file.replace(DATA_EXT, '').split('/');
    const name = keys.join('.');
    try {
      if (keys.includes('__proto__')) fail('「__proto__」不能當名稱。');
      const twin = [...from].find(([other]) => other === name || other.startsWith(`${name}.`) || name.startsWith(`${other}.`));
      if (twin) fail(`跟 data/${twin[1]} 的名稱撞在一起了，請改一個名字。`);
      const { text, encoding } = decode(await readFile(path.join(dir, file)), lang);
      if (encoding && encoding !== 'UTF-16') notes.push(`data/${file} 不是 UTF-8，當成 ${encoding} 讀。字不對的話，請另存成 UTF-8。`);
      texts[file] = text;
      const value = parseData(file, text, ({ line, have, want }) => notes.push(`data/${file}:${line}  這一列只有 ${have} 格，第一列有 ${want} 欄。少的當成空的；如果是中間漏了一格，後面的會全部往前擠。`));
      const last = keys.pop();
      let node = data;
      for (const key of keys) node = node[key] ??= {};
      node[last] = value;
      from.set(name, file);
    } catch (error) {
      if (!(error instanceof DataError)) throw error;
      errors.push(`data/${file}:${error.line}  ${error.message}`);
    }
  }
  return { data, errors, notes, files: Object.fromEntries(from), texts };
}
