/**
 * 劇本裡的程式碼。
 *   rewrite    $名稱 → S.名稱（遊戲狀態），_名稱 → T.名稱（本段落暫存），to is gt and……換成符號
 *   writesIn   找出這段程式寫了哪些 $名稱，順便猜型別，沒宣告的變數才知道起始值
 */

import { matchBrace, skipLiteral, skipRegex, skipString, splitTop } from './scan.js';

const IDENT = /[\p{ID_Start}$_][\p{ID_Continue}$]*/uy;
/** 這些字後面接的不是運算子，所以「return to」的 to 是變數名稱。 */
const KEYWORDS = new Set(
  'return typeof case in of void delete else do new instanceof const let var if for while throw await yield function class extends default switch break continue'.split(' '),
);
/** 英文運算子。只有夾在兩個值中間時才算，所以字串、屬性名、變數名裡的 is、to 都不會被換掉。 */
const BINARY = { to: '=', is: '===', eq: '==', isnot: '!==', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=', and: '&&', or: '||' };
/** 後面接的是不是一個值的開頭。 */
const VALUE_NEXT = /^[ \t]*(?![\s=.,;:?)\]}*/%&|<>^]|$)/;
const PLACE = /^\s+([$_][\p{ID_Continue}$]+(?:\.[\p{ID_Start}$_][\p{ID_Continue}$]*|\[[^[\]]*\])*)/u;

/**
 * scope：@for 的變數，它們是真的區域變數，不用加前綴。
 * english：認不認英文運算子。@js 裡是純 JavaScript，不認。
 */
export function rewrite(code, scope, vars, english = true) {
  let out = '';
  let i = 0;
  let operand = false; // 前一個東西是不是一個值；是的話，接下來的 is、and 才可能是運算子
  while (i < code.length) {
    const c = code[i];
    if (c === '"' || c === "'") {
      const end = skipString(code, i);
      out += code.slice(i, end);
      i = end;
      operand = true;
    } else if (c === '`') {
      out += c;
      i++;
      while (i < code.length && code[i] !== '`') {
        if (code[i] === '\\') {
          out += code.slice(i, i + 2);
          i += 2;
        } else if (code[i] === '$' && code[i + 1] === '{') {
          const end = matchBrace(code, i + 1);
          if (end < 0) return out + code.slice(i);
          out += '${' + rewrite(code.slice(i + 2, end), scope, vars, english) + '}';
          i = end + 1;
        } else out += code[i++];
      }
      out += code[i++] ?? '';
      operand = true;
    } else if (c === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i);
      i = end < 0 ? code.length : end;
    } else if (c === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end < 0 ? code.length : end + 2;
    } else if (c === '/' && skipRegex(code, i) > i) {
      const end = skipRegex(code, i);
      out += code.slice(i, end);
      i = end;
      operand = true;
    } else {
      IDENT.lastIndex = i;
      const word = IDENT.exec(code)?.[0];
      if (!word) {
        // 數字後面的字母（1e3、0xff）不是識別字，整段帶過。
        const number = /^\d[\w.]*/.exec(code.slice(i))?.[0];
        out += number ?? c;
        i += (number ?? c).length;
        if (number || c === ')' || c === ']') operand = true;
        else if (c === '\n' || !/\s/.test(c)) operand = false;
        continue;
      }
      i += word.length;
      const before = out.trimEnd().at(-1);
      const rest = code.slice(i);
      const isMember = before === '.' && !out.trimEnd().endsWith('...');
      const isKey = (before === '{' || before === ',') && /^\s*:(?!:)/.test(rest);
      if (english && !isMember && !isKey) {
        if (operand && Object.hasOwn(BINARY, word) && VALUE_NEXT.test(rest)) {
          const not = word === 'is' && /^\s+not(?=[\s(!])/.exec(rest);
          out += not ? '!==' : BINARY[word];
          i += not ? not[0].length : 0;
          operand = false;
          continue;
        }
        if (!operand && word === 'not' && VALUE_NEXT.test(rest) && /^[\s(!]/.test(rest)) {
          out += '!';
          i += /^\s*/.exec(rest)[0].length;
          continue;
        }
        const place = !operand && (word === 'def' || word === 'ndef') && PLACE.exec(rest);
        if (place) {
          out += `(${rewrite(place[1], scope, vars)}${word === 'def' ? '!==' : '==='}undefined)`;
          i += place[0].length;
          operand = true;
          continue;
        }
      }
      operand = isMember || !KEYWORDS.has(word);
      if (!isMember && !isKey && word.length > 1 && word[0] === '$' && word[1] !== '$') {
        vars.add(word.slice(1));
        out += `S.${word.slice(1)}`;
      } else if (!isMember && !isKey && word.length > 1 && word[0] === '_' && !scope.includes(word)) {
        vars.temp?.(word.slice(1));
        out += `T.${word.slice(1)}`;
      } else out += word;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 誰寫了什麼
// ---------------------------------------------------------------------------

const NAME = /\$([\p{ID_Start}_][\p{ID_Continue}$]*)/uy;
const ASSIGN = /^\s*(=(?![=>])|to(?=\s)|\?\?=|\|\|=|&&=|\*\*=|[-+*/%]=|\+\+|--)/;
const INSIDE = /^((?:\s*\??\.\s*[\p{ID_Start}$_][\p{ID_Continue}$]*|\[[^[\]]*\])+)\s*(=(?![=>])|to(?=\s)|\?\?=|\|\|=|&&=|\*\*=|[-+*/%]=|\+\+|--|\()/u;
const MUTATES = /\.\s*(?:push|unshift|pop|shift|splice|sort|reverse|fill)$/;

/**
 * 這段程式寫了哪些 $名稱：[{ name, kind, at }]。
 * kind 是 number string boolean array object null；'=別名' 表示跟另一個變數一樣；'?' 是看不出來。
 */
export function writesIn(code) {
  const found = [];
  for (let i = 0; i < code.length; ) {
    const skip = skipLiteral(code, i);
    if (skip > i) {
      i = skip;
      continue;
    }
    NAME.lastIndex = i;
    const name = /[\p{ID_Continue}$.]/u.test(code[i - 1] ?? '') && !code.slice(0, i).endsWith('...') ? null : NAME.exec(code)?.[1];
    if (!name) {
      i++;
      continue;
    }
    const at = i;
    i += name.length + 1;
    const rest = code.slice(i);
    const direct = ASSIGN.exec(rest);
    const inside = direct ? null : INSIDE.exec(rest);
    if (direct) {
      const value = valueAfter(code, i + direct[0].length);
      const op = direct[1];
      const kind = ['=', 'to', '??=', '||=', '&&='].includes(op) ? kindOf(value, name) : op !== '+=' ? 'number' : ['string', 'number'].includes(kindOf(value, name)) ? kindOf(value, name) : '?';
      found.push({ name, kind, at });
    } else if (/(?:\+\+|--)\s*$/.test(code.slice(0, at))) found.push({ name, kind: 'number', at });
    else if (inside && inside[2] !== '(') found.push({ name, kind: /^\s*\??\./.test(inside[1]) ? 'object' : '?', at });
    else if (inside && MUTATES.test(inside[1]) && !/\..*\./.test(inside[1])) found.push({ name, kind: 'array', at });
  }
  return found;
}

/** 等號右邊那一段：到最外層的 ; , 換行，或是包住它的括號結束為止。 */
function valueAfter(code, from) {
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const end = skipLiteral(code, i);
    if (end > i) i = end - 1;
    else if ('([{'.includes(code[i])) depth++;
    else if (')]}'.includes(code[i])) {
      if (depth-- === 0) return code.slice(from, i);
    } else if (depth === 0 && (code[i] === ';' || code[i] === ',' || (code[i] === '\n' && code.slice(from, i).trim()))) return code.slice(from, i);
  }
  return code.slice(from);
}

/** 這些函式回傳什麼。 */
const RETURNS = {
  random: 'number', randomFloat: 'number', count: 'number', clamp: 'number', visited: 'number', lastVisited: 'number', visitedTags: 'number',
  chance: 'boolean', has: 'boolean', present: 'boolean', removeOne: 'boolean', num: 'string', previous: 'string', shuffle: 'array',
};
const COMPARE = ['===', '!==', '==', '!=', '>=', '<=', '>', '<', ' is ', ' isnot ', ' eq ', ' neq ', ' gte ', ' gt ', ' lte ', ' lt '];

/** 看得出來的型別。self 是正在寫的那個變數，算式裡出現自己時不影響判斷。 */
export function kindOf(source, self) {
  const code = source.trim();
  if (!code) return '?';
  if (/^-?(?:\d[\d_]*\.?[\d_]*|\.\d+)(?:e[+-]?\d+)?$/i.test(code)) return 'number';
  if (/^(?:true|false)$/.test(code)) return 'boolean';
  if (code === 'null') return 'null';
  if (skipLiteral(code, 0) === code.length && /^["'`]/.test(code)) return 'string';
  if (wraps(code, '[', ']')) return 'array';
  if (wraps(code, '{', '}')) return 'object';
  if (wraps(code, '(', ')')) return kindOf(code.slice(1, -1), self);
  const alias = /^\$([\p{ID_Start}_][\p{ID_Continue}$]*)$/u.exec(code);
  if (alias) return alias[1] === self ? 'self' : `=${alias[1]}`;

  const [test, ...branches] = splitTop(code, '?');
  if (branches.length === 1 && !branches[0].startsWith('.')) {
    const ends = splitTop(branches[0], ':').map((part) => kindOf(part, self));
    return ends.length === 2 ? agree(ends) : '?';
  }
  for (const op of ['??', '||', ' or ', '&&', ' and ']) {
    const parts = splitTop(code, op);
    if (parts.length > 1) return agree(parts.map((part) => kindOf(part, self)));
  }
  if (/^(?:!(?!=)|not\s)/.test(test)) return 'boolean';
  if (COMPARE.some((op) => splitTop(code, op).length > 1)) return 'boolean';

  const call = /^([\p{ID_Start}_$][\p{ID_Continue}$]*)\(/u.exec(code);
  if (call && wraps(code.slice(call[1].length), '(', ')')) {
    const inner = code.slice(call[1].length + 1, -1);
    if (RETURNS[call[1]]) return RETURNS[call[1]];
    if (call[1] === 'copy') return kindOf(inner, self);
    if (call[1] === 'either') return agree(splitTop(inner, ',').map((part) => kindOf(part, self)));
    return '?';
  }
  if (/^Math\.[a-z\d]+\(/i.test(code) && wraps(code.slice(code.indexOf('(')), '(', ')')) return 'number';
  const sums = splitTop(code, '+');
  if (sums.length > 1 && sums.every((part) => part.trim())) {
    const kinds = sums.map((part) => kindOf(part, self));
    return kinds.includes('string') ? 'string' : kinds.some((kind) => kind === 'number') ? 'number' : agree(kinds);
  }
  if (['-', '*', '/', '%'].some((op) => splitTop(code, op).filter((part) => part.trim()).length > 1)) return 'number';
  return '?';
}

function wraps(code, open, close) {
  if (code[0] !== open || code.at(-1) !== close) return false;
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    const end = skipLiteral(code, i);
    if (end > i) i = end - 1;
    else if ('([{'.includes(code[i])) depth++;
    else if (')]}'.includes(code[i]) && --depth === 0) return i === code.length - 1;
  }
  return false;
}

/** 好幾種可能都一樣才算數。 */
function agree(kinds) {
  const real = new Set(kinds.filter((kind) => kind !== 'self'));
  return real.size === 1 ? [...real][0] : '?';
}

const START = { number: 0, string: '', boolean: false, null: null };
const START_BOX = { array: () => [], object: () => ({}) };

/**
 * 沒宣告的變數該從什麼值開始。
 * writes：[{ name, kind }]；known：已經有起始值的 { 名稱: 值 }。
 * 回傳 { values: { 名稱: 起始值 }, unclear: Map(名稱 → 看到的幾種型別) }。
 */
export function startValues(writes, known) {
  const kinds = new Map();
  for (const { name, kind } of writes) {
    if (Object.hasOwn(known, name)) continue;
    if (!kinds.has(name)) kinds.set(name, new Set());
    kinds.get(name).add(kind);
  }
  const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);
  const settle = (name, above = []) => {
    if (Object.hasOwn(known, name)) return new Set([typeOf(known[name])]);
    if (above.includes(name)) return new Set();
    const found = new Set();
    for (const kind of kinds.get(name) ?? ['?']) {
      if (kind[0] === '=') for (const one of settle(kind.slice(1), [...above, name])) found.add(one);
      else if (kind !== 'self') found.add(kind);
    }
    return found;
  };
  const values = {};
  const unclear = new Map();
  for (const name of kinds.keys()) {
    const found = settle(name);
    // 有人寫 null，代表作者自己定了「沒有」長什麼樣子。
    const kind = found.has('null') ? 'null' : found.size === 1 ? [...found][0] : '?';
    if (kind in START) values[name] = START[kind];
    else if (kind in START_BOX) values[name] = START_BOX[kind]();
    else unclear.set(name, [...found]);
  }
  return { values, unclear };
}
