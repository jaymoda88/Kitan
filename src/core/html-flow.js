/**
 * 內文裡的 HTML：記住哪些標籤還沒關，決定哪裡該自動加 <p>。
 *
 *   根層、<div>、<li>……     文字自動分段，加 <p>
 *   <table>、<ul>、<select>、<svg>……  裡面不加，加了瀏覽器會把它丟到外面
 *   <div>文字</div>          寫在同一行就是不要分段，不加
 *
 * 只在編譯時用。這裡不產生程式碼，只回答問題；產生的部分在 lang.js。
 */

import { matchBrace, readLink, skipRaw } from './scan.js';

const set = (names) => new Set(names.split(' '));

/** 句子裡成對的寫法：{if …}…{/if}。裡面可以藏一整塊的標籤。 */
export const PAIRED = /^(?:if|fx|reveal|slot)\s/;
export const PAIR_END = /^\/(?:if|fx|reveal|slot)$/;

/** 裡面的文字要自動分段的標籤。 */
const FLOW = set('div section article aside main header footer nav blockquote li td th dd details fieldset figure form dialog center search hgroup');
/** 本身是一塊、但裡面不能放 <p> 的標籤。 */
const SOLID = set('table thead tbody tfoot tr colgroup col ul ol dl menu pre p h1 h2 h3 h4 h5 h6 summary dt figcaption caption legend address hr');
/** 夾在文字裡，但裡面不能放 <p> 的標籤。 */
const SEALED = set('select optgroup option datalist svg math textarea object button label');
/** 自成一行時，不必包 <p>。 */
const MEDIA = set('img video audio picture canvas iframe');
const VOID = set('area base br col embed hr img input link meta param source track wbr');
/** 裡面換行可以變成 <br> 的標籤。其他像 <table>、<select> 不行。 */
const BREAKS = set('p h1 h2 h3 h4 h5 h6 summary dt figcaption caption legend address button label');
/** HTML 允許不寫結尾的標籤。 */
const OPTIONAL = set('li option optgroup dt dd tr td th thead tbody tfoot colgroup p');
/** 這個標籤一開始，就代表前面這些結束了。 */
const ENDS = {
  li: set('li'), dt: set('dt dd'), dd: set('dt dd'), option: set('option'), optgroup: set('option optgroup'),
  td: set('td th'), th: set('td th'), tr: set('td th tr'),
  thead: set('td th tr thead tbody tfoot'), tbody: set('td th tr thead tbody tfoot'), tfoot: set('td th tr thead tbody tfoot'),
};

const isBlock = (name) => FLOW.has(name) || SOLID.has(name);

/**
 * 把一行切成一塊一塊：HTML 標籤、{…}、[[連結]]、`原樣`、文字。
 * 標籤到行尾還沒寫完時，回傳陣列的 unfinished 是那個標籤的名字。
 */
export function tokenize(text) {
  const found = [];
  for (let i = 0; i < text.length; ) {
    const from = i;
    const skipTo = (mark) => {
      const end = text.indexOf(mark, i);
      i = end < 0 ? text.length : end + mark.length;
    };
    const tag = text[i] === '<' ? /^<(\/?)([a-z][\w:-]*)/i.exec(text.slice(i, i + 80)) : null;
    let token = { type: 'text' };
    if (text[i] === '\\') i += 2;
    else if (text[i] === '{') {
      const end = matchBrace(text, i);
      i = end < 0 ? text.length : end + 1;
      token = { type: 'code', source: text.slice(from + 1, i - 1).trim() };
    } else if (text.startsWith('[[', i)) i = readLink(text, i)?.end ?? text.length;
    else if (skipRaw(text, i) > i) i = skipRaw(text, i);
    else if (text.startsWith('<!--', i)) {
      skipTo('-->');
      token = { type: 'comment' };
    } else if (tag) {
      i = tagEnd(text, i + tag[0].length);
      token = { type: tag[1] ? 'close' : 'open', name: tag[2].toLowerCase(), empty: text[i - 2] === '/' };
      if (i < 0) {
        found.unfinished = tag[0];
        i = text.length;
      }
    } else {
      if (/\s/.test(text[i])) token = { type: 'space' };
      i++;
    }
    found.push({ ...token, from, to: Math.min(i, text.length) });
  }
  return found;
}

/** 從標籤名稱後面開始，找到標籤結束後的位置。引號和 {…} 裡的 > 不算。找不到回傳 -1。 */
function tagEnd(text, i) {
  let quote = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '{') i = Math.max(i, matchBrace(text, i));
    else if (quote) quote = c === quote ? null : quote;
    else if ((c === '"' || c === "'") && /=\s*$/.test(text.slice(0, i))) quote = c;
    else if (c === '>') return i + 1;
  }
  return -1;
}

/** 還沒關的標籤。每一項：name、line，以及裡面怎麼處理文字。 */
export class HtmlFlow {
  constructor(fail, holder) {
    this.fail = fail;
    this.root = { name: null, flow: true };
    /** holder：@live、@after 自己產生的外框，或外掛區塊外面的標籤。不是在這裡面開的，不用檢查有沒有關。 */
    const name = holder === 'g' ? 'svg' : holder;
    this.stack = name && (SOLID.has(name) || SEALED.has(name)) ? [{ name, solid: true, given: true }] : [];
  }

  /** 決定文字怎麼處理的那一層。夾在文字裡的 <b>、<span> 不算。 */
  get container() {
    return this.stack.findLast((item) => item.auto || item.flow || item.solid) ?? this.root;
  }

  /** 目前有沒有一個引擎自動加的 <p>。 */
  get paragraph() {
    return this.stack.find((item) => item.auto) ?? null;
  }

  get breaks() {
    const { container } = this;
    return container.auto || container.flow || BREAKS.has(container.name);
  }

  /** 標籤 token 會不會自成一塊，把前後的文字隔開。 */
  isBlock(token) {
    if (token.type === 'open') return isBlock(token.name);
    return token.type === 'close' && Boolean(this.find(token.name)?.block ?? isBlock(token.name));
  }

  find(name) {
    return this.stack.findLast((item) => item.name === name && !item.given && !item.auto);
  }

  open(token, line, source, alone = false) {
    const { name } = token;
    const inSvg = this.stack.some((item) => item.name === 'svg' || item.name === 'math');
    if (VOID.has(name) || (token.empty && (inSvg || name === 'svg'))) return null;
    if (!inSvg) this.#imply(name);
    const flow = FLOW.has(name) || (alone && !MEDIA.has(name));
    const solid = !flow && !inSvg && (SOLID.has(name) || SEALED.has(name) || MEDIA.has(name));
    const item = { name, line, source, flow, solid, block: isBlock(name) || alone };
    this.stack.push(item);
    return item;
  }

  /** 前一個 <li> 沒寫結尾，遇到下一個 <li> 就算結束。<p> 遇到任何一塊也算結束。 */
  #imply(name) {
    for (let top = this.stack.at(-1); top && !top.auto && !top.given; top = this.stack.at(-1)) {
      if (!(top.name === 'p' ? isBlock(name) : ENDS[name]?.has(top.name))) return;
      this.stack.pop();
    }
  }

  close(token) {
    const item = this.find(token.name);
    if (!item) return null; // 多出來的結尾標籤，瀏覽器會略過
    const at = this.stack.indexOf(item);
    this.stack = this.stack.filter((other, i) => i < at || (i > at && !OPTIONAL.has(other.name)));
    return item;
  }

  /** 條件的每一條路都走完之後，把結果併起來。各路不一樣時，多出來的標籤先記著，但不拿來報錯。 */
  merge(base, ends) {
    const added = ends.map((stack) => stack.filter((item) => !base.includes(item)));
    const longest = added.reduce((a, b) => (b.length > a.length ? b : a), []);
    const names = (list) => list.map((item) => item.name).join();
    const same = added.every((list) => names(list) === names(longest));
    this.stack = [...base.filter((item) => ends.every((stack) => stack.includes(item))), ...(same ? longest : longest.map((item) => ({ ...item, maybe: true })))];
  }

  /** 檢查 base 之後打開的標籤都關了。 */
  settle(where, base = []) {
    const left = this.stack.find((item) => !base.includes(item) && !item.auto && !item.given && !item.maybe && !OPTIONAL.has(item.name));
    if (left) this.fail(`<${left.name}> 到${where}都沒有關。請補上 </${left.name}>。`, left.line);
  }
}

/** 這一行除了圖片、影片之外沒有別的內容。 */
export function onlyMedia(tokens) {
  let inside = 0;
  let any = false;
  for (const token of tokens) {
    if (token.type === 'open' && MEDIA.has(token.name)) {
      any = true;
      if (!VOID.has(token.name) && !token.empty) inside++;
    } else if (token.type === 'close' && MEDIA.has(token.name)) inside--;
    else if (inside <= 0 && token.type !== 'space' && token.type !== 'comment') return false;
  }
  return any;
}

/** 這一行只有一個開頭標籤，例如自成一行的 <span class="信">。拿來包後面好幾段用的。 */
export function onlyOpening(tokens) {
  const [first, ...rest] = tokens.filter((token) => token.type !== 'space');
  return first?.type === 'open' && !rest.length && !VOID.has(first.name) && !SEALED.has(first.name) && !isBlock(first.name) && !MEDIA.has(first.name);
}

/** 從第 k 塊開始，到下一個自成一塊的標籤之前，{if} 裡面有沒有藏著 <div> 之類的標籤。 */
export function hidesBlock(tokens, k) {
  let depth = 0;
  for (const { type, name, source } of tokens.slice(k)) {
    if (type === 'code') depth += PAIRED.test(source) ? 1 : PAIR_END.test(source) ? -1 : 0;
    else if ((type === 'open' || type === 'close') && isBlock(name)) return depth > 0;
  }
  return false;
}
