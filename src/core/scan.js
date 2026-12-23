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
  const before = code.slice(0, i).trimEnd();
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
function skipLiteral(code, i) {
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

/** text[open] 是 '{'，回傳對應 '}' 的位置；會略過字串。找不到回傳 -1。 */
export function matchBrace(text, open) {
  const closing = /^\{\/[a-z]+\s*\}/.exec(text.slice(open, open + 12)); // {/if} 的斜線不是正規表示式
  if (closing) return open + closing[0].length - 1;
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

/** 從 i 開始往後找 mark（字元或正規表示式），略過 {表達式} 和 \\ 跳脫。找不到回傳文字長度。 */
export function find(text, i, mark) {
  for (; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i));
    else if (typeof mark === 'string' ? text[i] === mark : mark.test(text[i])) return i;
  }
  return text.length;
}

/** 切開給人看的文字：引號、括號都只是普通字元，只有 {表達式} 和 \\ 跳脫要略過。 */
export function splitText(text, separator) {
  const parts = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i));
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
