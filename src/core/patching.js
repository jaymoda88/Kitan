/**
 * 模組只改一小段：找到這幾個字，換成別的，或在前後加東西。改的是劇本原文，改完再編譯。
 * 兩個模組改同一段的不同地方，都會生效；找不到要改的字就說出來，不會默默沒作用。
 */

import { newWords, sameWords } from './oldname.js';
import { CompileError } from './parse.js';

const HOW = {
  find: ['找', 'find'], all: ['找全部', 'find all'], replace: ['換成', 'replace'], before: ['前面加', 'before'], after: ['後面加', 'after'],
  top: ['最前面', 'top'], bottom: ['最後面', 'bottom'],
};
const MARK = /^===\s*(.+?)\s*$/;
const indentOf = (line) => /^[ \t\u3000]*/.exec(line)[0];

/** 拿掉前後的空行，和大家都有的縮排。 */
function dedent(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const shared = Math.min(...lines.filter((line) => line.trim()).map((line) => indentOf(line).length));
  return lines.map((line) => line.slice(Number.isFinite(shared) ? shared : 0).trimEnd());
}

/** 標了 [修補] 的段落 → 要做的事：[{ how, find, text, all }]。 */
export function readPatch({ lines, file, line: top }) {
  const fail = (message, line) => {
    throw new CompileError(message, file, line);
  };
  const parts = [];
  for (const { text, line } of lines) {
    const word = MARK.exec(text)?.[1];
    if (word) {
      const how = Object.keys(HOW).find((one) => HOW[one].includes(word));
      if (!how) fail(`看不懂「=== ${word}」。可以寫的有 ${Object.values(HOW).map(([name]) => name).join('、')}。`, line);
      parts.push({ how, line, lines: [] });
    } else if (parts.length) parts.at(-1).lines.push(text);
    else if (text.trim() && !text.trim().startsWith('//')) fail('[修補] 裡要先寫 === 找，或 === 最前面、=== 最後面。', line);
  }
  const steps = [];
  let find = null;
  for (const { how, line, lines: body } of parts) {
    const text = dedent(body.join('\n')).join('\n');
    if (how === 'find' || how === 'all') {
      if (find) fail('=== 找 後面要接 === 換成、=== 前面加 或 === 後面加。', find.line);
      if (!text) fail('=== 找 底下要有字。', line);
      find = { find: text, all: how === 'all', line };
    } else if (how === 'top' || how === 'bottom') steps.push({ how, text });
    else {
      if (!find) fail(`=== ${HOW[how][0]} 前面要先寫 === 找。`, line);
      steps.push({ how, find: find.find, all: find.all, text });
      find = null;
    }
  }
  if (find) fail('=== 找 後面要接 === 換成、=== 前面加 或 === 後面加。', find.line);
  if (!steps.length) fail('[修補] 裡什麼都沒寫。', top);
  return steps;
}

/** Kitan.mod({ patch: { 段落: [...] } }) 的寫法 → 同樣的東西。 */
export function stepsOf(list) {
  return [list].flat().map((one) => {
    const { all = false } = one;
    if (one.find !== undefined && one.replace !== undefined) return { how: 'replace', find: one.find, all, text: one.replace };
    if (one.before !== undefined && one.insert !== undefined) return { how: 'before', find: one.before, all, text: one.insert };
    if (one.after !== undefined && one.insert !== undefined) return { how: 'after', find: one.after, all, text: one.insert };
    if (one.top !== undefined) return { how: 'top', text: one.top };
    if (one.bottom !== undefined) return { how: 'bottom', text: one.bottom };
    throw new Error('patch 的寫法是 { find, replace }、{ before, insert }、{ after, insert }、{ top } 或 { bottom }。');
  });
}

/** 要找的字在哪裡：[[從, 到], …]。一字不差找不到時，再一行一行比，不管縮排。 */
function places(text, find) {
  const found = [];
  if (find instanceof RegExp) {
    const every = new RegExp(find.source, find.flags.replace(/[gy]/g, '') + 'g');
    for (const match of text.matchAll(every)) if (match[0]) found.push([match.index, match.index + match[0].length]);
    return found;
  }
  const wanted = dedent(find).join('\n');
  if (!wanted) return [];
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + wanted.length)) found.push([at, at + wanted.length]);
  if (found.length) return found;
  const want = wanted.split('\n').map((line) => line.trim());
  const lines = text.split('\n');
  const starts = [];
  for (let i = 0, at = 0; i < lines.length; at += lines[i++].length + 1) starts.push(at);
  for (let i = 0; i + want.length <= lines.length; i++) {
    if (!want.every((line, k) => lines[i + k].trim() === line)) continue;
    const last = i + want.length - 1;
    found.push([starts[i] + indentOf(lines[i]).length, starts[last] + lines[last].trimEnd().length]);
    i = last;
  }
  return found;
}

/** 套用一件事，回傳改好的原文。做不到就丟出 { lost: true } 或說明原因的錯誤。 */
export function applyStep(text, { how, find, all, text: added }) {
  const fresh = dedent(added);
  if (how === 'top') return [...fresh, text].join('\n');
  if (how === 'bottom') return [text.trimEnd(), ...fresh].join('\n');
  if (find instanceof RegExp) find = new RegExp(find.source.replace(/(?<!\w)(?:kitan|mise):/g, '(?:kitan|mise):'), find.flags);
  // 舊模組找的是 {mise: …}，劇本可能已經改成 {kitan: …}，反過來也是
  const ways = find instanceof RegExp ? [find] : [find, newWords(find), sameWords(find)];
  const spots = ways.reduce((found, way) => (found.length ? found : places(text, way)), []);
  if (!spots.length) throw Object.assign(new Error('找不到'), { lost: true });
  if (spots.length > 1 && !all) throw Object.assign(new Error('不只一個'), { many: spots.length });
  for (const [from, to] of spots.reverse()) {
    const head = text.lastIndexOf('\n', from - 1) + 1;
    const pad = indentOf(text.slice(head));
    const shift = (lines) => lines.map((line) => (line ? pad + line : line)).join('\n');
    if (how === 'replace') {
      const alone = head + pad.length === from; // 從這一行的開頭換起，後面幾行跟著縮排
      text = text.slice(0, from) + (find instanceof RegExp && typeof added === 'string' ? text.slice(from, to).replace(new RegExp(find.source, find.flags.replace(/[gy]/g, '')), added) : alone ? shift(fresh).slice(fresh[0] ? pad.length : 0) : fresh.join('\n')) + text.slice(to);
    } else if (how === 'before') text = `${text.slice(0, head)}${shift(fresh)}\n${text.slice(head)}`;
    else {
      let end = text.indexOf('\n', to);
      if (end < 0) end = text.length;
      const line = text.slice(text.lastIndexOf('\n', to - 1) + 1, end);
      if (/^\s*[+*]\s/.test(line)) end = below(text, end, indentOf(line).length); // 選項底下縮排的內容是同一個選項
      text = `${text.slice(0, end)}\n${shift(fresh)}${text.slice(end)}`;
    }
  }
  return text;
}

/** 從 end（某一行的結尾）往下，縮排比較深的都跳過。 */
function below(text, end, depth) {
  let at = end;
  while (at < text.length) {
    const next = text.indexOf('\n', at + 1);
    const line = text.slice(at + 1, next < 0 ? text.length : next);
    at = next < 0 ? text.length : next;
    if (!line.trim()) continue;
    if (indentOf(line).length <= depth) break;
    end = at;
  }
  return end;
}
