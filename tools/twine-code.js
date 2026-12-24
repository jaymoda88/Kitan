/**
 * SugarCube 的程式碼 → Kitan 的。$名稱、_名稱、to、gt 這些兩邊一樣，不用動；
 * 要換的是 State.variables、settings.x、清單的 .random() 這類 SugarCube 自己加的東西。
 */
import { blank, skipLiteral, skipString, splitTop } from '../src/core/scan.js';
import { unquote } from './twee.js';

/** 這個東西轉不了。reason 是給作者看的。 */
export class Todo extends Error {}

/** 換過去要靠的小函式。用到哪個，才把哪個寫進新遊戲的 game.js。 */
export const HELPERS = {
  range: '(from, to, step = 1) => {\n    const list = [];\n    for (let i = from; step > 0 ? i < to : i > to; i += step) list.push(i);\n    return list;\n  }',
  pushUnique: '(list, ...items) => {\n    for (const one of items) if (!list.includes(one)) list.push(one);\n    return list.length;\n  }',
  unshiftUnique: '(list, ...items) => {\n    for (const one of items) if (!list.includes(one)) list.unshift(one);\n    return list.length;\n  }',
  deleteAll: '(list, ...items) => {\n    const gone = list.filter((one) => items.flat().includes(one));\n    for (let i = list.length - 1; i >= 0; i--) if (items.flat().includes(list[i])) list.splice(i, 1);\n    return gone;\n  }',
  deleteAt: '(list, ...places) => {\n    const at = places.flat().map((i) => (i < 0 ? list.length + i : i));\n    const gone = at.map((i) => list[i]);\n    for (const i of [...at].sort((a, b) => b - a)) list.splice(i, 1);\n    return gone;\n  }',
  deleteWith: '(list, test) => {\n    const gone = list.filter(test);\n    for (let i = list.length - 1; i >= 0; i--) if (test(list[i], i)) list.splice(i, 1);\n    return gone;\n  }',
  includesAll: '(list, ...items) => items.flat().every((one) => list.includes(one))',
  includesAny: '(list, ...items) => items.flat().some((one) => list.includes(one))',
  concatUnique: '(list, ...items) => [...new Set([...list, ...items.flat()])]',
  upperFirst: '(text) => text.charAt(0).toUpperCase() + text.slice(1)',
};

/** 清單、文字、數字後面接的方法：(前面那個, 參數) → Kitan 的寫法。 */
const METHODS = {
  random: (it, args) => (args ? null : `pick(${it})`),
  randomMany: (it, args) => `pick(${it}, ${args})`,
  pluck: (it) => `pluck(${it})`,
  pluckMany: (it, args) => `pluck(${it}, ${args})`,
  toShuffled: (it) => `shuffle(${it})`,
  shuffle: (it) => `shuffle(${it})`,
  first: (it, args) => (args ? null : `${it}[0]`),
  last: (it, args) => (args ? null : `${it}.at(-1)`),
  count: (it, args) => (args && splitTop(args, ',').length === 1 ? `count(${it}, ${args})` : null),
  countWith: (it, args) => `count(${it}, ${args})`,
  contains: (it, args) => `${it}.includes(${args})`,
  clamp: (it, args) => `clamp(${it}, ${args})`,
  ...Object.fromEntries([
    ['pushUnique'], ['unshiftUnique'], ['delete', 'deleteAll'], ['deleteAll'], ['deleteAt'], ['deleteWith'], ['includesAll'], ['includesAny'], ['containsAll', 'includesAll'], ['containsAny', 'includesAny'], ['concatUnique'], ['toUnique', 'concatUnique'], ['toUpperFirst', 'upperFirst'],
  ].map(([name, to = name]) => [name, (it, args, use) => `${use(to)}(${[it, args].filter(Boolean).join(', ')})`])),
};

/** 函式：(參數) → Kitan 的寫法。 */
const CALLS = {
  random: (args) => (splitTop(args, ',').length === 1 ? `random(0, ${args})` : `random(${args})`),
  randomFloat: (args) => (splitTop(args, ',').length === 1 ? `randomFloat(0, ${args})` : `randomFloat(${args})`),
  hasVisited: (args) => `(visited(${args}) > 0)`,
  turns: () => '$_turn',
  clone: (args) => `copy(${args})`,
  'Math.clamp': (args) => `clamp(${args})`,
  'Number.clamp': (args) => `clamp(${args})`,
  'State.random': () => 'randomFloat(0, 1)',
  'State.getVar': (args) => /^(["'])([$_][\w$.[\]]+)\1$/.exec(args)?.[2] ?? null,
  'Story.has': null,
};

/** 沒有參數的東西。 */
const NAMES = [
  [/^(?:SugarCube\.)?State(?:\.active)?\.variables\.(?=[A-Za-z_$])/, '$'],
  [/^(?:SugarCube\.)?State\.temporary\.(?=[A-Za-z_$])/, '_'],
  [/^variables\(\)\.(?=[A-Za-z_$])/, '$'],
  [/^temporary\(\)\.(?=[A-Za-z_$])/, '_'],
  [/^(?:SugarCube\.)?State(?:\.active)?\.variables\[(["'])([A-Za-z_$][\w$]*)\1\]/, (m) => `$${m[2]}`],
  [/^(?:SugarCube\.)?State(?:\.active)?\.variables\b/, 'S'],
  [/^(?:SugarCube\.)?State\.temporary\b/, 'T'],
  [/^variables\(\)/, 'S'],
  [/^temporary\(\)/, 'T'],
  [/^State\.(?:passage|active\.title)\b/, 'passage()'],
  [/^State\.turns\b/, '$_turn'],
  [/^(?:SugarCube\.)?settings\.([A-Za-z_$][\w$]*)/, (m) => `setting('${m[1]}')`],
  [/^(?:SugarCube\.)?settings\[(["'])([^"']+)\1\]/, (m) => `setting('${m[2]}')`],
  [/^(?:SugarCube\.)?setup\b/, 'fn'],
  [/^\$args\b/, '_args'],
];
/** 寫在 .js 檔裡時：沒有 $名稱，狀態在 E.S，函式在 E.H。 */
const MODULE_NAMES = [
  [/^(?:SugarCube\.)?State(?:\.active)?\.variables\b/, 'E.S'],
  [/^variables\(\)/, 'E.S'],
  [/^State\.(?:passage|active\.title)\b/, 'E.H.passage()'],
  [/^State\.turns\b/, 'E.S._turn'],
  [/^(?:SugarCube\.)?settings\.([A-Za-z_$][\w$]*)/, (m) => `E.settings.get('${m[1]}')`],
  [/^(?:window|SugarCube)\.setup\b/, 'setup'],
  [/^setup\b/, 'setup'],
];
const FOREIGN = /^(?:State|Engine|Story|Dialog|UI|UIBar|Save|Macro|Config|SugarCube|Setting|settings|setup|jQuery|output|Wikifier|SimpleAudio|Template|Scripting|Browser|Has|L10n|Fullscreen|LoadScreen|Passage|Util|prehistory|postdisplay|variables|temporary|time|importScripts|importStyles|triggerEvent|\$contents|_contents)$/;
const WORD = /[A-Za-z_$][\w$]*/y;
/** 字串裡像 SugarCube 語法的東西。 */
export const MARKUP = /<<\/?[a-z=-]|\[\[[^\]]+\]\]|\[img\[/i;
const BUILTIN = 'random randomFloat chance either pick pluck shuffle visited previous lastVisited visitedTags clock npc present has count removeOne clamp copy fn num setting passage tags data lookup recall lang'.split(' ');
/** 直接叫得到的：JavaScript 自己的，和 Kitan 給劇本用的。其他的都是遊戲自己加在 window 上的。 */
const CALLABLE = new Set([
  ...Object.getOwnPropertyNames(globalThis), ...'if for while switch catch return typeof function new in of and or not is isnot eq neq gt gte lt lte to def ndef void delete do else await yield super window alert confirm prompt document true false null this arguments const let var class extends static get set async break continue case default throw try finally instanceof debugger localStorage sessionStorage requestAnimationFrame navigator location history Image Audio S T E H'.split(' '),
  ...BUILTIN,
]);

/** 程式自己宣告的名稱：const、參數、catch 的錯誤。 */
export function localsOf(code) {
  const bare = blank(code);
  const found = new Set([...bare.matchAll(/(?<![\w$.])(?:function\*?|class|catch\s*\()\s*([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*=>/g)].map(([, a, b]) => a ?? b));
  for (const [, list] of bare.matchAll(/(?<![\w$.])(?:const|let|var)\s+([^;]{1,2000}?)(?=;|\n|$|\sof\s|\sin\s)/g)) for (const part of splitTop(list, ',')) for (const [word] of part.split(/=(?!=)/)[0].matchAll(/[A-Za-z_$][\w$]*/g)) found.add(word);
  for (const [, list] of bare.matchAll(/(?<![\w$.])function\*?\s*[\w$]*\s*\(([^)]*)\)/g)) for (const [word] of list.matchAll(/[A-Za-z_$][\w$]*/g)) found.add(word);
  for (const [, list] of bare.matchAll(/\(([^()]{0,300})\)\s*(?:=>|\{)/g)) if (!/["=<>!&|+]/.test(list.replace(/=[^,]*/g, ''))) for (const [word] of list.replace(/=[^,]*/g, '').matchAll(/[A-Za-z_$][\w$]*/g)) found.add(word);
  for (const word of ['if', 'for', 'while', 'const', 'let', 'var', 'of', 'in']) found.delete(word);
  return found;
}

/** 拿掉註解，字串裡的不動。 */
export function stripCode(code) {
  let out = '';
  for (let i = 0; i < code.length; ) {
    if (code.startsWith('/*', i)) {
      const end = code.indexOf('*/', i + 2);
      i = end < 0 ? code.length : end + 2;
      continue;
    }
    if (code.startsWith('//', i)) {
      const end = code.indexOf('\n', i);
      i = end < 0 ? code.length : end;
      continue;
    }
    const end = Math.min(skipLiteral(code, i), code.length);
    out += end > i ? code.slice(i, end) : code[i];
    i = Math.max(end, i + 1);
  }
  return out;
}

/**
 * 換寫法。換不了就丟出 Todo。
 *   use(名稱)  記下用到哪個小函式，回傳要怎麼叫它
 *   globals   遊戲放在 window 上、已經搬到 setup 的函式
 *   markup    字串裡有 SugarCube 語法時怎麼轉
 *   every     這個變數印出來時會當成劇本，所以每個字串都要轉
 *   module    寫在 .js 檔裡，不是劇本裡。known 是檔案裡看得到的名稱
 */
export function convertCode(source, use = (name) => `fn.${name}`, { globals = new Set(), module = false, known = new Set(), markup = null, every = false } = {}) {
  const again = (code) => convertCode(code, use, { globals, module, markup, every, known: new Set([...known, ...own]) });
  const kitan = (code) => (module ? code.replace(/^\(?(?=[A-Za-z]+\()/, (open) => `${open}E.H.`).replace('$_turn', 'E.S._turn') : code);
  const names = module ? MODULE_NAMES : NAMES;
  const code = stripCode(source).trim();
  const own = localsOf(code);
  let out = '';
  for (let i = 0; i < code.length; ) {
    const c = code[i];
    if (c === '`') {
      const end = Math.min(skipString(code, i), code.length);
      const text = code.slice(i, end);
      if (markup && MARKUP.test(text)) throw new Todo('樣板字串裡有 SugarCube 的語法');
      out += text.replace(/\$\{((?:[^{}]|\{[^{}]*\})*)\}|([{*])/g, (_, inner, special) => (special ? (every ? `\\\\${special}` : special) : `\${${again(inner)}}`));
      i = end;
      continue;
    }
    const literal = Math.min(skipLiteral(code, i), code.length);
    if (literal > i) {
      const text = code.slice(i, literal);
      out += markup && (c === '"' || c === "'") && (every ? /[\\{}`*<>~[$]/ : MARKUP).test(text) ? JSON.stringify(markup(unquote(text.slice(1, -1)))) : text;
      i = literal;
      continue;
    }
    WORD.lastIndex = i;
    const word = WORD.exec(code)?.[0];
    if (!word || /[\w$]/.test(code[i - 1] ?? '')) {
      out += c;
      i++;
      continue;
    }
    const rest = code.slice(i, i + 300);
    const last = out.slice(-40);
    const isMember = /\.\s*$/.test(last) && !/\.\.\.\s*$/.test(last);
    if (!isMember) {
      if (/[{,]\s*$/.test(last) && /^[\w$]+\s*:(?!:)/.test(rest)) { // { 名稱: 值 }
        out += word;
        i += word.length;
        continue;
      }
      const named = /^(?:SugarCube|State|variables|temporary|settings|setup|window|\$args)$/.test(word) && names.map(([pattern, to]) => [pattern.exec(rest), to]).find(([found]) => found);
      if (named) {
        const [found, to] = named;
        out += typeof to === 'string' ? to : to(found);
        i += found[0].length;
        if (to === '$' || to === '_') { // 後面那個字是變數的名稱
          WORD.lastIndex = i;
          const name = WORD.exec(code)[0];
          out += name;
          i += name.length;
        }
        continue;
      }
      const call = /^([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?)\s*\(/.exec(rest);
      if (call && Object.hasOwn(CALLS, call[1]) && !own.has(call[1]) && !known.has(call[1])) {
        const args = inside(code, i + call[0].length - 1);
        const to = args && CALLS[call[1]]?.(again(args.text));
        if (!to) throw new Todo(`${call[1]}() 沒有直接對應的寫法`);
        out += kitan(to);
        i = args.end;
        continue;
      }
      if (FOREIGN.test(word)) throw new Todo(`用到 SugarCube 的 ${/^[\w$]+(?:\.[\w$]+)*/.exec(rest)[0]}`);
      const called = /^[\w$]+\s*\(/.test(rest);
      if (word === 'window' && /^window\.[\w$]+/.test(rest)) {
        const name = /^window\.([\w$]+)/.exec(rest)[1];
        if (module && known.has(name)) {
          out += name;
          i += 7 + name.length;
          continue;
        }
        if (!CALLABLE.has(name)) throw new Todo(`用到 window.${name}`);
      }
      if (module && /^[$_][A-Za-z]/.test(word) && !known.has(word) && !own.has(word)) throw new Todo(`用到劇本裡的 ${word}`);
      if (globals.has(word) && !own.has(word)) {
        out += `fn.${word}`;
        i += word.length;
        continue;
      }
      if (module && called && BUILTIN.includes(word) && !own.has(word) && !known.has(word)) {
        out += `E.H.${word}`;
        i += word.length;
        continue;
      }
      if (!known.has(word) && !/^[$_]/.test(word) && !CALLABLE.has(word) && !own.has(word)) throw new Todo(`用到遊戲自己寫的 ${word}${called ? '()' : ''}`);
      if (word === '$' && /^\$\s*[(.]/.test(rest)) throw new Todo('用到 jQuery');
    } else {
      const call = /^([A-Za-z_$][\w$]*)\s*\(/.exec(rest);
      if (call && Object.hasOwn(METHODS, call[1])) {
        const args = inside(code, i + call[0].length - 1);
        const before = out.replace(/\s*\.\s*$/, '');
        const from = receiver(before);
        if (args && from < before.length) {
          const to = METHODS[call[1]](before.slice(from), again(args.text), use);
          if (to) {
            out = before.slice(0, from) + (to.startsWith('fn.') || !/^[a-z]+\(/i.test(to) || Object.hasOwn(HELPERS, /^\w+/.exec(to)[0]) ? to : kitan(to));
            i = args.end;
            continue;
          }
        }
      }
    }
    out += word;
    i += word.length;
  }
  return emptyTests(out);
}

/** SugarCube 沒設過的變數是 undefined，Kitan 是 null。拿來比較的地方兩個都要認。 */
function emptyTests(code) {
  if (!code.includes('undefined')) return code;
  const loose = (word) => (/^(?:!==?|isnot|neq)$/.test(word) ? '!= null' : '== null');
  return code
    .replace(/\btypeof\s*\(?\s*([\w$]+(?:\.[\w$]+|\[[^[\]]*\])*)\s*\)?\s*(!==?|===?|isnot|neq|is|eq)\s*(["'`])undefined\3/g, (_, name, word) => `${name} ${loose(word)}`)
    .replace(/(!==?|===?|\bisnot\b|\bneq\b|\bis\b|\beq\b)\s*undefined\b/g, (_, word) => loose(word));
}

/** 從 ( 開始，回傳括號裡面的字和結束的位置。 */
function inside(code, open) {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    const end = skipLiteral(code, i);
    if (end > i) i = end - 1;
    else if ('([{'.includes(code[i])) depth++;
    else if (')]}'.includes(code[i]) && --depth === 0) return { text: code.slice(open + 1, i), end: i + 1 };
  }
  return null;
}

/** 「.方法()」前面那一個值，從哪裡開始。 */
function receiver(code) {
  let i = code.length;
  for (;;) {
    const c = code[i - 1];
    if (c === ')' || c === ']') {
      let depth = 0;
      let k = i - 1;
      for (; k >= 0; k--) {
        if (')]'.includes(code[k])) depth++;
        else if ('(['.includes(code[k]) && --depth === 0) break;
        else if ('"\'`'.includes(code[k])) k = code.lastIndexOf(code[k], k - 1);
        if (k < 0) return code.length;
      }
      i = k;
      if (/[\w$)\].]/.test(code[i - 1] ?? '')) continue;
      return i;
    }
    if (c === '"' || c === "'" || c === '`') return Math.max(0, code.lastIndexOf(c, i - 2));
    const word = /[\w$]+$/.exec(code.slice(0, i))?.[0];
    if (!word) return i;
    i -= word.length;
    const dot = /\??\.\s*$/.exec(code.slice(0, i))?.[0];
    if (!dot) return i;
    i -= dot.length;
  }
}

const NAME = /(?<![\w$.])([$_][A-Za-z_$][\w$]*)/g;
/** 用到哪些 $名稱、_名稱。 */
export const namesIn = (code) => new Set([...blankText(code).matchAll(NAME)].map(([, name]) => name));
/** 寫了哪些。只看得出直接寫的和 .push() 這種。 */
export const writesOf = (code) =>
  new Set([
    ...[...blank(code).matchAll(/(?<![\w$.])([$_][A-Za-z_$][\w$]*)(?:\.[\w$]+|\[[^[\]]*\])*\s*(?:=(?![=>])|\bto\b|[-+*/%]=|\+\+|--)/g)].map(([, name]) => name),
    ...[...blank(code).matchAll(/(?:\+\+|--)\s*([$_][A-Za-z_$][\w$]*)/g)].map(([, name]) => name),
    ...[...blank(code).matchAll(/(?<![\w$.])([$_][A-Za-z_$][\w$]*)(?:\.[\w$]+|\[[^[\]]*\])*\.(?:push|pop|shift|unshift|splice|sort|reverse|delete\w*|pushUnique|pluck\w*|shuffle)\(/g)].map(([, name]) => name),
  ]);
/** 樣板字串裡的變數也算用到。 */
const blankText = (code) => code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');

const NAMED = "[\\p{L}_$][\\p{L}\\p{N}_$]*"; // 變數只認英文，但 setup.價格 是一般的 JavaScript
const SETUP = new RegExp(`^\\s*(?:window\\.|SugarCube\\.)?setup\\s*(?:\\.\\s*(${NAMED})|\\[\\s*["']([^"']+)["']\\s*\\])?`, 'u');
const GLOBAL = new RegExp(`^\\s*window\\s*(?:\\.\\s*(${NAMED})|\\[\\s*["'](${NAMED})["']\\s*\\])\\s*=(?!=)`, 'u');
const DECLARED = new RegExp(`^\\s*(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+(${NAMED})`, 'u');

/**
 * 遊戲自己的 JavaScript 分成兩份：
 *   code     換好寫法、能直接用的，放進 setup.js
 *   rest     其他的（用到 jQuery、Macro.add、Dialog…），原文留著給作者改寫
 *   moved    搬過去的名稱：setup.名稱 和 window.名稱
 *   missing  沒搬的 setup.名稱 → 為什麼
 *   broken   搬過去了，但裡面會叫到沒搬的：名稱 → 那個沒搬的
 *   globals  本來放在 window 上的
 *   uses     用到哪些小函式
 */
export function splitScript(script) {
  const pieces = statements(script).flatMap((code) => unwrap(code)).map((code) => {
    const bare = stripCode(code).trim();
    const global = GLOBAL.exec(bare);
    const setup = SETUP.exec(bare);
    const assigns = setup && /^\s*(?:\.[\w$]+|\[[^\]]*\])*\s*=(?!=)/.test(bare.slice(setup[0].length));
    const known = DECLARED.exec(bare)?.[1] ?? null;
    return { code: code.trim(), bare, window: global && !CALLABLE.has(global[1] ?? global[2]) ? (global[1] ?? global[2]) : null, setup: assigns ? (setup[1] ?? setup[2] ?? '*') : /^Object\.(?:assign|freeze)\(\s*setup\b/.test(bare) ? '*' : null, declares: known, good: false };
  }).filter(({ bare }) => bare && !/^(?:(?:window|SugarCube)\.)?(?:var\s+|let\s+|const\s+)?setup\s*=\s*(?:(?:window\.)?setup\s*\|\|\s*)?\{\s*\};?$/.test(bare) && !/^["']use strict["'];?$/.test(bare));
  const known = new Set(pieces.flatMap(({ declares, window: global }) => [declares, global].filter(Boolean)));
  const uses = new Set();
  for (const piece of pieces) {
    if (!piece.window && !piece.setup && !piece.declares) continue;
    try {
      const used = new Set();
      const text = piece.window ? piece.bare.replace(GLOBAL, `var ${piece.window} = setup.${piece.window} =`) : piece.bare;
      piece.out = convertCode(text, (name) => (used.add(name), name), { module: true, known });
      piece.used = used;
      new Function(piece.out); // 只看文法，不執行
      piece.good = !/(?<![\w$.])(?:document|window|localStorage|sessionStorage)(?![\w$])/.test(blank(piece.out));
    } catch (error) {
      if (!(error instanceof Todo) && !(error instanceof SyntaxError)) throw error;
      piece.why = error instanceof Todo ? error.message : '文法看不懂';
    }
    if (!piece.good) piece.why ??= '直接改網頁或瀏覽器的東西';
  }
  // 檔案一載入就要用到遊戲狀態的不能搬：那時候遊戲還沒開始
  const early = (code) => topLevel(code.replace(/=>\s*(?!\s*\{)[^;]*/g, '=> {}'));
  const asks = new Set();
  for (let changed = true; changed; ) {
    changed = false;
    for (const one of pieces) {
      if (!one.good) continue;
      const now = /\}\s*\)?\s*\(\s*\)/.test(blank(one.out)) ? blank(one.out) : early(one.out);
      if (/(?<![\w$.])E\./.test(now) || [...now.matchAll(/(?<![\w$.])((?:setup\.)?[A-Za-z_$][\w$]*)\s*\(/g)].some(([, name]) => asks.has(name))) {
        one.good = false;
        one.why = '檔案一載入就要讀遊戲狀態，那時候還沒開始';
        changed = true;
      } else if (/(?<![\w$.])E\./.test(blank(one.out))) {
        for (const name of [one.window, one.declares, one.setup && `setup.${one.setup}`]) {
          if (!name || asks.has(name)) continue;
          asks.add(name);
          changed = true;
        }
      }
    }
  }
  const words = pieces.map((one) => {
    const inner = localsOf(one.bare);
    if (one.declares) inner.delete(one.declares);
    return new Set([...blank(one.bare).matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)(?![\w$]|\s*:(?!:))/g)].map(([, name]) => name).filter((name) => !inner.has(name)));
  });
  for (let changed = true; changed; ) { // 用到搬不了的函式，自己也不能算
    changed = false;
    const lost = new Set(pieces.filter(({ good }) => !good).flatMap(({ declares, window: global }) => [declares, global].filter(Boolean)));
    for (const one of pieces) if (one.good) for (const name of [one.declares, one.window]) lost.delete(name);
    for (const [i, one] of pieces.entries()) {
      const bad = one.good && [...words[i]].find((name) => lost.has(name));
      if (bad) {
        one.good = false;
        one.why = `用到搬不了的 ${bad}`;
        changed = true;
      }
    }
  }
  // 宣告了但搬過去的東西都沒用到，就不用帶
  const kept = new Set(pieces.filter((one) => one.good && (one.setup || one.window)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const one of pieces) {
      if (!one.good || kept.has(one) || ![...kept].some((other) => words[pieces.indexOf(other)].has(one.declares))) continue;
      kept.add(one);
      changed = true;
    }
  }
  const nameOf = (one) => one.window ?? one.setup;
  const moved = new Set([...kept].map(nameOf).filter(Boolean));
  const missing = new Map(pieces.filter((one) => !kept.has(one)).map((one) => [nameOf(one), one.why ?? '沒有用到']).filter(([name]) => name && !moved.has(name)));
  const broken = new Map();
  const calls = new Map([...kept].map((one) => [one, new Set([...blank(one.bare).matchAll(/(?<![\w$.])(?:window\.)?setup\.([\p{L}_$][\p{L}\p{N}_$]*)/gu)].map(([, name]) => name))]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const one of kept) {
      const name = nameOf(one);
      if (!name || broken.has(name)) continue;
      const bad = [...calls.get(one)].find((used) => used !== name && (missing.has(used) || broken.has(used)));
      if (!bad) continue;
      broken.set(name, broken.get(bad) ?? bad);
      changed = true;
    }
  }
  for (const one of kept) for (const name of one.used) uses.add(name);
  return {
    code: pieces.filter((one) => kept.has(one)).map(({ out }) => out).join('\n\n'), rest: pieces.filter((one) => !kept.has(one)).map(({ code }) => code).join('\n\n'),
    moved, missing, broken, globals: new Set([...kept].map((one) => one.window).filter(Boolean)), uses,
  };
}

/** (function () { … })() 只是包著，拆開看裡面。 */
function unwrap(code) {
  const bare = stripCode(code).trim();
  const found = /^[!;(]*\s*(?:function\s*[\w$]*\s*\(\s*\)|\(\s*\)\s*=>)\s*\{/.exec(bare);
  if (!found || !/\}\s*\)?\s*(?:\(\s*\)|\.call\(\w+\))\s*\)?\s*;?$/.test(bare)) return [code];
  const body = inside(bare, found[0].length - 1);
  return body && !/(?<![\w$.])return(?![\w$])/.test(topLevel(body.text)) ? statements(body.text) : [code];
}

/** 只留最外層，{ } 裡面的拿掉。 */
function topLevel(code) {
  let out = '';
  let depth = 0;
  for (const c of blank(code)) {
    if (c === '{') depth++;
    if (!depth) out += c;
    if (c === '}') depth--;
  }
  return out;
}

/** 切成最外層的一句一句。切不準時寧可少切。 */
function statements(script) {
  const found = [];
  let from = 0;
  let depth = 0;
  const whole = (code) => {
    try {
      new Function(code);
      return true;
    } catch {
      return false;
    }
  };
  for (let i = 0; i < script.length; i++) {
    if (script.startsWith('//', i)) {
      i = script.indexOf('\n', i);
      if (i < 0) break;
    } else if (script.startsWith('/*', i)) {
      i = script.indexOf('*/', i + 2) + 1;
      if (i < 1) break;
      continue;
    } else {
      const end = skipLiteral(script, i);
      if (end > i) {
        i = end - 1;
        continue;
      }
    }
    if ('([{'.includes(script[i])) depth++;
    else if (')]}'.includes(script[i])) depth--;
    const closed = depth === 0 && script[i] === '}' && /^\s*(?:async\s+)?(?:function|class)\b/.test(script.slice(from, from + 40)); // 壓縮過的程式，函式之間沒有換行
    if (depth === 0 && (closed || script[i] === ';' || (script[i] === '\n' && /^\s*(?:$|[A-Za-z_$/])/.test(script.slice(i + 1, i + 40)))) && script.slice(from, i + 1).trim() && whole(script.slice(from, i + 1))) {
      found.push(script.slice(from, i + 1));
      from = i + 1;
    }
  }
  if (script.slice(from).trim()) found.push(script.slice(from));
  return found;
}

/** <<script>> 裡只是在定義 setup.名稱、window.名稱 的，跟其他程式放在一起處理。 */
export const isDefinitions = (code) => {
  const parts = statements(code).map((one) => stripCode(one).trim()).filter(Boolean);
  return parts.length > 0 && parts.some((one) => SETUP.test(one) || GLOBAL.test(one)) && parts.every((one) => DECLARED.test(one) || GLOBAL.test(one) || /^(?:(?:window|SugarCube)\.)?setup\s*(?:\.[\w$]+|\[[^\]]*\])*\s*=(?!=)/.test(one) || /^if\s*\(\s*!\s*setup\.[\w$]+\s*\)/.test(one));
};
