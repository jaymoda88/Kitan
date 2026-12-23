/**
 * 排版的短寫法：# 標題、- 清單、1. 編號、> 引用、| 表格 |、---、註解。
 *
 * 做法是把這幾行換成一般的 HTML 標籤，再交給 lang.js 照原本的路處理，
 * 所以裡面照樣能放 {數值}、[[連結]]、{+ 按鈕}。行號不變，報錯才指得到原本那一行。
 */

import { tokenize } from './html-flow.js';
import { find, matchBrace, readLink, skipRaw, splitText } from './scan.js';

/** 原樣區塊的開頭和結尾。 */
export const FENCE = /^```\s*[\w-]*$/;

export const lineBreaks = (text, end = text.length) => text.slice(0, end).split('\n').length - 1;

// ---------------------------------------------------------------------------
// 註解
// ---------------------------------------------------------------------------

/**
 * 拿掉斜線星號和 <!-- --> 兩種註解，可以跨很多行。整行都是註解時換成 // 開頭，就不會被當成空行而分段。
 * @js 區塊和 ``` 原樣區塊裡面不動。沒有寫完的註解，在行首就報錯，在句子中間就當成普通的字。
 */
export function stripComments(lines, fail) {
  const kept = lines.map(({ text, line }) => ({ text, line }));
  let raw = null;
  for (let n = 0; n < kept.length; n++) {
    const trimmed = kept[n].text.trim();
    if (raw) {
      if (trimmed === raw) raw = null;
      continue;
    }
    if (trimmed === '@js') raw = '@end';
    else if (FENCE.test(trimmed)) raw = '```';
    if (raw || trimmed.startsWith('//')) continue;

    for (let i = 0; i < kept[n].text.length; ) {
      const { text } = kept[n];
      const close = opens(text, i);
      if (!close) {
        i = Math.max(i + 1, text[i] === '\\' ? i + 2 : text[i] === '{' ? matchBrace(text, i) + 1 : skipRaw(text, i));
        continue;
      }
      let last = n;
      let end = text.indexOf(close, i + 2);
      while (end < 0 && ++last < kept.length) end = kept[last].text.indexOf(close);
      if (end < 0) {
        if (!text.slice(0, i).trim()) fail(`註解一直沒有寫 ${close}。`, kept[n].line);
        break;
      }
      const tail = kept[last].text.slice(end + close.length);
      kept[n].text = text.slice(0, i) + (last === n ? tail : '');
      if (!kept[n].text.trim()) kept[n].text = '//';
      for (let k = n + 1; k <= last; k++) kept[k].text = k === last && tail.trim() ? tail : '//';
      if (last > n) break;
    }
  }
  return kept;
}

/** text[i] 是不是註解的開頭；是的話回傳它的結尾記號。image/* 這種夾在字中間的不算。 */
function opens(text, i) {
  if (text.startsWith('<!--', i)) return '-->';
  return text.startsWith('/*', i) && !/[\w.:/*"'=]/.test(text[i - 1] ?? ' ') ? '*/' : null;
}

// ---------------------------------------------------------------------------
// 一塊一塊的排版
// ---------------------------------------------------------------------------

const HEADING = /^(#{1,6})\s+(.+)$/;
const ITEM = /^(?:([-])|(\d{1,3})[.)])\s+(.+)$/s;
const QUOTE = /^>(?:\s+(.*))?$/s;
const RULE = /^-{3,}$/;
const ROW = /^\|.*\|$/s;

/** 把同一段裡連續幾行的短寫法換成 HTML。其他行原樣留著。 */
export function blocks(lines) {
  const out = [];
  let raw = null; // 在 <pre>、<textarea> 裡，照原樣
  for (let i = 0; i < lines.length; ) {
    const { text, line } = lines[i];
    if (raw) {
      if (text.toLowerCase().includes(`</${raw}`)) raw = null;
      out.push(lines[i++]);
      continue;
    }
    const take = (fits) => {
      const from = i;
      while (i < lines.length && fits(lines[i], i > from)) i++;
      return lines.slice(from, i);
    };
    const heading = HEADING.exec(text);
    if (heading) {
      const tag = `h${heading[1].length}`;
      out.push({ text: `<${tag}>${heading[2]}</${tag}>`, line });
      i++;
    } else if (RULE.test(text)) {
      out.push({ text: '<hr>', line });
      i++;
    } else if (ITEM.test(text)) {
      const base = lines[i].indent ?? 0;
      out.push(...list(take((one, inside) => ITEM.test(one.text) || (inside && (one.indent ?? 0) > base))));
    } else if (QUOTE.test(text)) out.push(...quote(take((one) => QUOTE.test(one.text))));
    else if (ROW.test(text)) out.push(...table(take((one) => ROW.test(one.text))));
    else {
      raw = /<(pre|textarea)\b(?![\s\S]*<\/\1)/i.exec(text)?.[1].toLowerCase() ?? null;
      out.push(lines[i++]);
    }
  }
  return out;
}

/** 縮排比上一項深，就是它的下一層。沒有記號、但有縮排的行，接在上一項後面。 */
function list(lines) {
  const out = [];
  const open = []; // 還沒關的清單：{ indent, tag }
  const shut = (line) => out.push({ text: `</li>`, line }, { text: `</${open.pop().tag}>`, line });
  for (const { text, line, indent = 0 } of lines) {
    const item = ITEM.exec(text);
    if (!item) {
      out.push({ text, line });
      continue;
    }
    const tag = item[1] ? 'ul' : 'ol';
    while (open.length > 1 && indent < open.at(-1).indent) shut(line);
    if (open.length && indent <= open.at(-1).indent && open.at(-1).tag !== tag) shut(line);
    else if (open.length && indent <= open.at(-1).indent) out.push({ text: '</li>', line });
    if (!open.length || indent > open.at(-1).indent) {
      const start = tag === 'ol' && item[2] !== '1' ? ` start="${Number(item[2])}"` : '';
      out.push({ text: `<${tag} class="m-list"${start}>`, line });
      open.push({ indent, tag });
    }
    out.push({ text: `<li>${item[3]}`, line });
  }
  while (open.length) shut(lines.at(-1).line);
  return out;
}

/** 只有一個 > 的行是分段。裡面還能再放清單、表格、另一層引用。 */
function quote(lines) {
  const out = [{ text: '<blockquote class="m-quote">', line: lines[0].line }];
  let part = [];
  const flush = () => {
    out.push(...blocks(part));
    part = [];
  };
  for (const { text, line } of lines) {
    const inner = QUOTE.exec(text)[1] ?? '';
    if (inner) part.push({ text: inner.trim(), line, indent: /^\s*/.exec(inner)[0].length });
    else {
      flush();
      // finish() 會把緊鄰的兩塊引用接成一塊，留下分段。
      out.push({ text: '</blockquote>', line }, { text: '<blockquote class="m-quote">', line });
    }
  }
  flush();
  out.push({ text: '</blockquote>', line: lines.at(-1).line });
  return out;
}

/** 第二行寫 |---|:-:| 時，第一行就是標題列，冒號決定靠哪一邊。 */
function table(lines) {
  const rows = lines.map(({ text, line }) => ({ line, cells: cells(text) }));
  const marks = rows[1]?.cells.every((cell) => /^:?-+:?$/.test(cell)) ? rows.splice(1, 1)[0].cells : null;
  const align = (marks ?? []).map((mark) => (mark.endsWith(':') ? (mark.startsWith(':') ? 'center' : 'right') : null));
  const row = (list, tag) => `<tr>${list.map((cell, i) => `<${tag}${align[i] ? ` style="text-align:${align[i]}"` : ''}>${cell}</${tag}>`).join('')}</tr>`;
  const head = marks ? `<thead>${row(rows[0].cells, 'th')}</thead>` : '';
  return [
    { text: `<table class="m-table">${head}<tbody>`, line: lines[0].line },
    ...rows.slice(marks ? 1 : 0).map((one) => ({ text: row(one.cells, 'td'), line: one.line })),
    { text: '</tbody></table>', line: lines.at(-1).line },
  ];
}

function cells(text) {
  const found = [];
  let start = 1;
  for (let i = 1; i < text.length; ) {
    if (text[i] === '|') {
      found.push(text.slice(start, i).trim());
      start = ++i;
    } else if (text[i] === '\\') i += 2;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i)) + 1;
    else if (text.startsWith('[[', i)) i = readLink(text, i)?.end ?? i + 2;
    else i = Math.max(i + 1, skipRaw(text, i));
  }
  return found;
}

/** 緊鄰的清單、表格、引用接成一個。@for 每一圈各印一項時，才會是同一張清單，編號也才會往下數。 */
export const joinBlocks = (html) =>
  html.includes('class="m-')
    ? html
        .replace(/<\/(ul|ol)>\s*<\1 class="m-list">/g, '')
        .replace(/<\/tbody><\/table>\s*<table class="m-table"><tbody>/g, '')
        .replace(/<\/blockquote>\s*<blockquote class="m-quote">/g, '')
    : html;

// ---------------------------------------------------------------------------
// 行與行的接法、圖片
// ---------------------------------------------------------------------------

/** 行尾是單獨一個 \：下一行直接接上來，不換行。 */
const CONTINUES = /(?<!\\)(?:\\\\)*\\$/;

/** HTML 標籤可以跨行寫：把還沒寫完的行跟下一行接起來。行數不變，報錯時行號才對。 */
export function wholeLines(lines) {
  const whole = [];
  for (const { text: source, line, indent } of lines) {
    const last = whole.at(-1);
    const text = pictures(source);
    if (last && CONTINUES.test(last.text)) last.text = last.text.slice(0, -1) + text;
    else if (last && tokenize(last.text).unfinished) last.text += '\n'.repeat(line - last.line - lineBreaks(last.text)) + text;
    else whole.push({ text, line, indent });
  }
  return whole;
}

/** ![說明](圖片) → <img>。說明和路徑裡都可以用 {表達式}。 */
export function pictures(text) {
  if (!text.includes('![')) return text;
  let out = '';
  for (let i = 0; i < text.length; ) {
    const raw = skipRaw(text, i);
    if (raw > i) {
      out += text.slice(i, raw);
      i = raw;
      continue;
    }
    const middle = text.startsWith('![', i) && text[i + 2] !== '[' ? find(text, i + 2, ']') : text.length;
    const end = text[middle + 1] === '(' ? find(text, middle + 2, ')') : text.length;
    if (end < text.length) {
      const quoted = (part) => splitText(part, '"').join('&quot;');
      out += `<img src="${quoted(text.slice(middle + 2, end).trim())}" alt="${quoted(text.slice(i + 2, middle))}">`;
      i = end + 1;
    } else if (text[i] === '\\') {
      out += text.slice(i, i + 2);
      i += 2;
    } else out += text[i++];
  }
  return out;
}
