/** 讀原始碼用的小工具：略過字串、樣板、正規表示式，找配對的括號，切開清單。 */

/** 從 code[i] 的引號開始，回傳字串結束後的位置。樣板字串裡的 ${…} 會整段跳過。 */
export function skipString(code, i) {
  const quote = code[i++];
  while (i < code.length && code[i] !== quote) {
    if (code[i] === '\\') i += 2;
    else if (quote === '`' && code[i] === '$' && code[i + 1] === '{') {
      const end = matchBrace(code, i + 1);
      if (end < 0) return code.length + 1;
      i = end + 1;
    } else i++;
  }
  return i + 1;
}

const BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'in', 'of', 'void', 'delete', 'else', 'do', 'new', 'instanceof']);

/** 斜線可能是除號，也可能是正規表示式的開頭，要看前面是什麼。是的話回傳它結束後的位置，不是就回傳 i。 */
export function skipRegex(code, i) {
  let end = i;
  while (end > 0 && /\s/.test(code[end - 1])) end--;
  const before = code.slice(Math.max(0, end - 24), end); // 只要看前面那一個字，不用整份都看
  const word = /[\p{ID_Continue}$]+$/u.exec(before)?.[0];
  if (word ? !BEFORE_REGEX.has(word) : /[)\]}"'`]$/.test(before)) return i;
  let inClass = false;
  for (let k = i + 1; k < code.length && code[k] !== '\n'; k++) {
    if (code[k] === '\\') k++;
    else if (code[k] === '[') inClass = true;
    else if (code[k] === ']') inClass = false;
    else if (code[k] === '/' && !inClass) return k + 1 + /^[a-z]*/.exec(code.slice(k + 1))[0].length;
  }
  return i;
}

/** code[i] 如果是字串、樣板或正規表示式的開頭，回傳結束後的位置；不是就回傳 i。 */
export function skipLiteral(code, i) {
  const c = code[i];
  if (c === '"' || c === "'" || c === '`') return skipString(code, i);
  if (c === '/' && !'/*'.includes(code[i + 1] ?? '*')) return skipRegex(code, i);
  return i;
}

/** 把字串和正規表示式挖空，只看剩下的程式長什麼樣子。 */
export function blank(code) {
  let out = '';
  for (let i = 0; i < code.length; ) {
    const end = skipLiteral(code, i);
    out += end > i ? '""' : code[i];
    i = end > i ? end : i + 1;
  }
  return out;
}

/** 括號或樣板字串還沒關：程式寫到下一行去了。 */
export function unclosed(code) {
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const end = skipLiteral(code, i);
    if (end > code.length) return code[i] === '`';
    if (end > i) i = end - 1;
    else if ('([{'.includes(code[i])) depth++;
    else if (')]}'.includes(code[i])) depth--;
  }
  return depth > 0;
}

const PROSE = /^\{(?:reveal\s|\+\s)/; // 裡面是給人看的字，不是程式：Don't 的撇號不是字串開頭

/** text[open] 是 '{'，回傳對應 '}' 的位置；會略過字串。找不到回傳 -1。 */
export function matchBrace(text, open) {
  const closing = /^\{\/[a-z]+\s*\}/.exec(text.slice(open, open + 14)); // {/if} 的斜線不是正規表示式
  if (closing) return open + closing[0].length - 1;
  if (PROSE.test(text.slice(open, open + 9))) {
    for (let i = open + 1; i < text.length; i = Math.max(i + 1, skipInline(text, i))) if (text[i] === '}') return i;
    return -1;
  }
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    const end = skipLiteral(text, i);
    if (end > i) i = end - 1;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

/** text[i] 是 `，後面又找得到另一個：回傳那一段結束後的位置。不成對就回傳 i，當成普通的字。 */
export function skipRaw(text, i) {
  const end = text[i] === '`' ? text.indexOf('`', i + 1) : -1;
  return end > i + 1 ? end + 1 : i;
}

/** 給人看的文字裡，不能從中間切開的一小段：跳脫、{…}、`原樣`。回傳結束後的位置；不是就回傳 i。 */
function skipInline(text, i) {
  if (text[i] === '\\') return i + 2;
  if (text[i] === '{') return Math.max(i, matchBrace(text, i) + 1);
  return skipRaw(text, i);
}

/**
 * 從 text[i] 的 [[ 開始讀連結：[[文字->段落]]、[[文字->段落][點下去做的事]]。
 * 回傳 { body, code, end }，code 沒有就是 null。沒寫完回傳 null。
 */
export function readLink(text, i) {
  const start = i + 2;
  let at = start;
  while (at < text.length && !text.startsWith(']]', at) && !text.startsWith('][', at)) at = Math.max(at + 1, skipInline(text, at));
  if (at >= text.length) return null;
  const body = text.slice(start, at);
  if (text.startsWith(']]', at)) return { body, code: null, end: at + 2 };
  let depth = 0;
  for (let k = at + 2; k < text.length; k++) {
    const end = skipLiteral(text, k);
    if (end > k) k = end - 1;
    else if (text[k] === '[') depth++;
    else if (text[k] === ']' && depth-- === 0) return text[k + 1] === ']' ? { body, code: text.slice(at + 2, k).trim(), end: k + 2 } : null;
  }
  return null;
}

/** 從 i 開始往後找 mark（字元或正規表示式），略過 {表達式} 和 \\ 跳脫。找不到回傳文字長度。 */
export function find(text, i, mark) {
  for (; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i));
    else if (typeof mark === 'string' ? text[i] === mark : mark.test(text[i])) return i;
  }
  return text.length;
}

/** 切開給人看的文字：引號、括號都只是普通字元，只有 {表達式}、`原樣` 和 \\ 跳脫要略過。 */
export function splitText(text, separator) {
  const parts = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const end = skipInline(text, i);
    if (end > i) i = end - 1;
    else if (text.startsWith(separator, i)) {
      parts.push(text.slice(start, i));
      i += separator.length - 1;
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** 切開程式碼：只認最外層的分隔字元，略過括號、字串與正規表示式裡的。 */
export function splitTop(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const end = skipLiteral(text, i);
    if (end > i) i = end - 1;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && text.startsWith(separator, i)) {
      parts.push(text.slice(start, i));
      i += separator.length - 1;
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
