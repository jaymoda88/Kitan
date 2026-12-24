/**
 * 多語系：把劇本裡給人看的字換成另一種語言。
 *
 * 劇本只有一份，翻譯是一張「原文 → 譯文」的表，一行對一行。換掉的只有印出來的字：
 * 選項的代號、段落的名稱、狀態裡存的值都還是原文，所以存檔不分語言，玩到一半也能切換。
 * 沒翻到的就用原文。
 */

import { sameWords } from './oldname.js';
import { walk } from './parse.js';
import { matchBrace, readLink, skipRaw } from './scan.js';

/** [老闆 笑] 歡迎光臨。 */
export const SAY = /^\[(?!\[)(\{[^}]*\}|[^\]\s]+)(?:\s+(\{[^}]*\}|[^\]]+))?\]\s*(.+)$/s;

const tidy = (text) => sameWords(text).normalize('NFC').trim();

/** 一種語言的翻譯。rows 是 [原文, 譯文] 或 [原文, 譯文, 只用在哪一段]；同一句寫了兩次，後面的算數。 */
export class Words {
  #all = new Map();
  #only = new Map();

  constructor(rows = []) {
    this.add(rows);
  }

  add(rows) {
    for (const [from, to, passage] of rows) {
      const text = String(to ?? '').trim();
      if (!text) continue;
      if (passage) this.#only.set(`${tidy(passage)}\n${tidy(from)}`, text);
      else this.#all.set(tidy(from), text);
    }
    return this;
  }

  get size() {
    return this.#all.size + this.#only.size;
  }

  /** 沒有翻譯就回傳 undefined。 */
  look(text, passage = null) {
    const key = tidy(text);
    return (passage !== null ? this.#only.get(`${tidy(passage)}\n${key}`) : undefined) ?? this.#all.get(key);
  }
}

/**
 * 一段裡給人看的每一句：{ text, line, kind, who, put }。put(譯文) 會把它換掉。
 * 抽出來翻譯、換成譯文走的是同一條路，才不會抽得到卻換不掉。
 */
export function* unitsOf(nodes) {
  for (const { node } of walk(nodes)) {
    if (node.type === 'text') {
      for (const at of node.lines) {
        const say = SAY.exec(at.text);
        const speech = say?.[3];
        yield {
          text: speech ?? at.text, line: at.line, kind: say ? '台詞' : '內文', who: say?.[1] ?? null, all: at.text,
          put: (next, whole) => {
            at.text = whole || !say ? next : at.text.slice(0, at.text.length - speech.length) + next;
          },
        };
      }
    } else if (node.type === 'raw') {
      const lines = node.text.split('\n');
      for (const [i, text] of lines.entries()) {
        yield { text, line: node.line + 1 + i, kind: '內文', who: null, put: (next) => {
          lines[i] = next;
          node.text = lines.join('\n');
        } };
      }
    } else if (node.type === 'choice') {
      yield { text: node.label, line: node.line, kind: '選項', who: null, put: (next) => {
        node.was = node.label;
        node.label = next;
      } };
      if (node.hint) yield { text: node.hint.text, line: node.hint.line, kind: '選項', who: null, put: (next) => void (node.hint.text = next) };
      for (const need of node.needs) yield { text: need.reason, line: need.line, kind: '選項', who: null, put: (next) => void (need.reason = next) };
    }
  }
}

/** 一句話裡的 [[連結]]：[{ body, code }]。 */
export function linksIn(text) {
  const found = [];
  for (let i = 0; i < text.length; ) {
    const link = text.startsWith('[[', i) ? readLink(text, i) : null;
    if (link) found.push(link);
    if (link) i = link.end;
    else if (text[i] === '\\') i += 2;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i)) + 1;
    else i = Math.max(skipRaw(text, i), i + 1);
  }
  return found;
}

/** 把一段解析好的內容換成另一種語言。 */
export function translate(passage, words) {
  passage.links = new Map(); // 譯文裡的連結 → 原文裡的，代號要用原文算
  for (const { text, all = text, put } of unitsOf(passage.nodes)) {
    const whole = all === text ? undefined : words.look(all, passage.name);
    const next = whole ?? words.look(text, passage.name);
    if (next === undefined) continue;
    const from = linksIn(text).filter(({ code }) => code);
    if (from.length) {
      for (const { body, code } of linksIn(next)) {
        const at = from.findIndex((one) => one.code === code);
        if (at >= 0) passage.links.set(body, from.splice(at, 1)[0].body);
      }
    }
    put(next, whole !== undefined);
  }
  // 譯文自己分了行的，照樣算好幾行
  for (const { node } of walk(passage.nodes)) if (node.type === 'text') node.lines = node.lines.flatMap((at) => (at.text.includes('\n') ? at.text.split('\n').map((text) => ({ ...at, text })) : [at]));
}

// ---------------------------------------------------------------------------
// 翻譯檔
// ---------------------------------------------------------------------------

/** 翻譯檔的欄位，中文英文都認。 */
const COLUMNS = { from: ['原文', 'source'], to: ['譯文', 'target', 'translation'], passage: ['段落', 'passage'] };
export const WORD_FILES = /\.(?:csv|tsv|json)$/i;

/** CSV 或 TSV → [[一格, 一格, …], …]，全部當成文字。 */
export function readCells(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const separator = first.includes(',') ? ',' : first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const rows = [];
  let row = [];
  for (let i = 0; i <= text.length; ) {
    let cell = '';
    if (text[i] === '"') {
      const from = i;
      for (i++; text[i] !== '"' || text[i + 1] === '"'; i++) {
        if (i >= text.length) {
          const line = text.slice(0, from).split('\n').length;
          throw Object.assign(new Error(`第 ${line} 行的引號 " 一直沒有關。`), { line });
        }
        if (text[i] === '"') i++;
        cell += text[i];
      }
      i++;
    }
    while (i < text.length && text[i] !== separator && text[i] !== '\n') cell += text[i++];
    row.push(cell.replace(/\r/g, ''));
    if (text[i] === separator && i < text.length) {
      i++;
      if (i < text.length) continue;
      row.push('');
    }
    if (row.some(Boolean)) rows.push(row);
    row = [];
    i++;
  }
  return rows;
}

/** 一個翻譯檔 → [[原文, 譯文, 段落], …]。JSON 就是 { "原文": "譯文" }。 */
export function readWords(file, text) {
  if (/\.json$/i.test(file)) {
    const table = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (table === null || typeof table !== 'object' || Array.isArray(table)) throw new Error('要寫成 { "原文": "譯文" }。');
    return Object.entries(table);
  }
  const [head = [], ...rows] = readCells(text);
  const column = (names) => head.findIndex((one) => names.includes(one.trim().toLowerCase()));
  const [from, to, passage] = [COLUMNS.from, COLUMNS.to, COLUMNS.passage].map(column);
  if (from < 0 || to < 0) throw Object.assign(new Error('第一列要有「原文」和「譯文」兩欄。'), { line: 1 });
  const shifted = rows.find((row) => row.length > head.length && row.slice(head.length).some(Boolean));
  if (shifted) throw Object.assign(new Error(`「${shifted[0].slice(0, 20)}」這一列多了一格。字裡面有逗號的話，整格要用引號包起來。`), { line: text.slice(0, Math.max(0, text.indexOf(shifted[0]))).split('\n').length });
  return rows.map((row) => [row[from] ?? '', row[to] ?? '', passage < 0 ? '' : (row[passage] ?? '').trim()]);
}
