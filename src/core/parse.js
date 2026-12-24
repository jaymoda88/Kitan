/** 解析：.kitan 文字 → 段落 → 語法樹。不產生程式碼，那是 lang.js 的事。 */

import { regionOf } from './presets.js';
import { FENCE, stripComments } from './markup.js';
import { splitText, splitTop, matchBrace, skipString, unclosed } from './scan.js';

export class CompileError extends Error {
  constructor(message, file, line) {
    super(`${file}:${line}  ${message}`);
    this.name = 'CompileError';
    this.file = file;
    this.line = line;
    this.reason = message;
  }
}

const HEADER = /^::\s*(.+?)\s*(?:\[([^\]]*)\])?\s*$/;
const CHOICE = /^([+*])\s+(.+)$/;
const DIRECTIVE = /^@([\p{L}][\p{L}\p{N}_-]*)\s*(.*)$/u;
const CLOSER = /^@\/([\p{L}][\p{L}\p{N}_-]*)$/u;
const TIME = /^(\d+(?:\.\d+)?)(ms|s)$/;
/** 這些指令一直到 @end 為止都是它的內容。寫在選項底下時，用來分辨 @need 是不是藏在區塊裡。 */
const OPENS = /^@(?:if|for|while|switch|live|after|timer|every)\b/;

/** 有特別意思的標籤，中文英文都認。 */
const TAGS = {
  widget: ['元件', 'widget'], // 給別的段落用 @名稱 放進去
  opening: ['初始', 'init'], // 開場前先跑
  menu: ['選單', 'menu'], // @return 不會回到這裡
  more: ['接續', 'more'], // 接在同一頁後面，不清掉前面的文字
  ending: ['結局', 'ending'], // 走到這裡沒有選項是正常的
  patch: ['修補', 'patch'], // 只有模組能用：改別的段落的一小部分
};
export const tagged = (tags, kind) => tags.some((tag) => TAGS[kind].includes(tag));
export const isWidget = (tags) => tagged(tags, 'widget');
export const isOpening = (tags) => tagged(tags, 'opening');

const BOARDS = new Map([['面板', 'panel'], ['panel', 'panel'], ['頁首', 'header'], ['header', 'header'], ['頁尾', 'footer'], ['footer', 'footer']]);

/**
 * [面板:左:20]、[頁首]、[頁尾:5] → { kind, region, order }。都不是就回傳 null。
 * 面板一直顯示在旁邊；頁首、頁尾是每一段的前面和後面都會跑一次。
 */
export function boardOf(tags) {
  for (const tag of tags) {
    const [name, ...rest] = tag.split(/[:：]/);
    const kind = BOARDS.get(name);
    if (!kind) continue;
    const isOrder = (part) => /^-?\d+$/.test(part);
    const place = rest.find((part) => part && !isOrder(part)) ?? null;
    const order = rest.find(isOrder);
    return { kind, tag, place, region: kind === 'panel' ? regionOf(place ?? 'right') : null, order: order === undefined ? undefined : Number(order) };
  }
  return null;
}

const indentOf = (line) => /^[ \t\u3000]*/.exec(line)[0].replace(/\t/g, '    ').length;

/** 解析整個 .kitan 檔。 */
export const parse = (source, file) => split(source, file).map(settle);

/** 把一個 .kitan 檔切成段落，只看標題，還不解析內容。 */
export function split(source, file = 'story.kitan') {
  const passages = [];
  let current = null;
  let fenced = false; // ``` 裡面的 :: 不是段落標題
  source.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const header = fenced ? null : HEADER.exec(text);
    if (header) {
      current = { name: header[1], tags: (header[2] ?? '').split(/\s+/).filter(Boolean), file, line, lines: [] };
      passages.push(current);
    } else if (current) {
      if (FENCE.test(text.trim())) fenced = !fenced;
      current.lines.push({ text, line });
    } else if (text.trim() && !text.trim().startsWith('//')) {
      throw new CompileError('第一個段落標題（:: 名稱）之前不能有內容。', file, line);
    }
  });
  if (fenced) {
    const open = current.lines.findLast(({ text }) => FENCE.test(text.trim()));
    throw new CompileError('原樣區塊 ``` 沒有結尾，請補一行 ```。', file, open.line);
  }
  return passages;
}

/** 解析一段：語法樹放在 passage.nodes，順便檢查標籤有沒有標對。 */
export function settle(passage) {
  const fail = parseBody(passage);
  const board = boardOf(passage.tags);
  if (board && (isWidget(passage.tags) || isOpening(passage.tags))) fail(`[${board.tag}] 不能跟 [元件]、[初始] 標在同一段。`, passage.line);
  if (board?.place && board.kind !== 'panel') fail(`[${board.tag}] 不用寫位置，後面只能接順序，例如 [${board.tag.split(/[:：]/)[0]}:10]。`, passage.line);
  if (isWidget(passage.tags)) {
    if (!/^[\p{L}][\p{L}\p{N}_-]*$/u.test(passage.name)) fail(`元件的名稱「${passage.name}」只能用文字、數字、底線和 -，不能有空白，因為要寫成 @名稱。`, passage.line);
    if (RESERVED.has(passage.name)) fail(`元件不能叫「${passage.name}」，@${passage.name} 已經是內建指令。`, passage.line);
  }
  return passage;
}

/** 段落的內容 → 語法樹。回傳報錯用的函式。 */
export function parseBody(passage) {
  const fail = (message, line) => {
    throw new CompileError(message, passage.file, line);
  };
  passage.lines = stripComments(passage.lines, fail);
  passage.nodes = parseBlock(new Cursor(passage.lines, passage.file, pairUp(passage.lines, fail)), () => false);
  return fail;
}

/** 引擎自己的關鍵字，元件不能同名。 */
export const RESERVED = new Set(
  `if else elseif end for while break continue switch case default live after timer every stop js set do goto include kitan mise remember forget group hint need cost id click args content slot replace append prepend remove
  scene cast look show hide actor layout theme advance restart mount dialog emote effect bgm ambient sfx audio playlist`.split(/\s+/),
);

/**
 * @box … @/box：先看過一遍，把每個 @/box 配給前面最近、還沒配過的 @box。
 * 沒配到的就是不包內容的寫法。這樣編譯器不必認得外掛有哪些區塊。
 */
function pairUp(lines, fail) {
  const pairs = new Map(); // 開頭的行號 → 結尾的行號
  const open = [];
  let raw = null;
  for (const { text, line } of lines) {
    const trimmed = text.trim();
    if (raw) {
      if (trimmed === raw) raw = null;
      continue;
    }
    if (trimmed === '@js') raw = '@end';
    else if (FENCE.test(trimmed)) raw = '```';
    const close = CLOSER.exec(trimmed);
    const start = DIRECTIVE.exec(trimmed);
    if (close) {
      const at = open.findLastIndex((one) => one.name === close[1]);
      if (at < 0) fail(`@/${close[1]} 前面沒有可以配對的 @${close[1]}。`, line);
      pairs.set(open[at].line, line);
      open.length = at; // 夾在中間、沒有收尾的，都是不包內容的寫法
    } else if (start && !RESERVED.has(start[1])) open.push({ name: start[1], line });
  }
  return pairs;
}

class Cursor {
  constructor(lines, file, pairs) {
    this.lines = lines;
    this.file = file;
    this.pairs = pairs;
    this.i = 0;
  }
  get done() {
    return this.i >= this.lines.length;
  }
  peek() {
    return this.lines[this.i];
  }
  next() {
    return this.lines[this.i++];
  }
  fail(message, line) {
    throw new CompileError(message, this.file, line);
  }
}

/**
 * <style> 裡面是 CSS，{ } * # 都不是劇本的寫法：先換成不會被認出來的字，產生程式時由 unshield() 換回來。
 */
const SHIELD = 0xe000;
const shield = (text) => text.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, open, css, close) => open + css.replace(/[^\p{L}\p{N}\s]/gu, (char) => (char.charCodeAt(0) < 128 ? String.fromCharCode(SHIELD + char.charCodeAt(0)) : char)) + close);
export const unshield = (text) => text.replace(/[\ue000-\ue07f]/g, (char) => String.fromCharCode(char.charCodeAt(0) - SHIELD));

function parseBlock(cursor, isEnd, inChoice = false) {
  const nodes = [];
  let text = null;
  const flush = () => {
    if (text) nodes.push(text);
    text = null;
  };

  while (!cursor.done) {
    const { text: raw, line } = cursor.peek();
    const trimmed = raw.trim();
    if (isEnd(trimmed)) break;
    cursor.next();

    if (!trimmed) {
      flush();
      continue;
    }
    if (trimmed.startsWith('//')) continue;

    if (/<style\b/i.test(trimmed)) {
      const css = [raw];
      while (!/<\/style\s*>/i.test(css.at(-1))) {
        if (cursor.done) cursor.fail('<style> 沒有 </style>。', line);
        css.push(cursor.next().text);
      }
      text ??= { type: 'text', lines: [], line };
      text.lines.push({ text: shield(css.map((one) => one.trim()).join(' ')), line, indent: indentOf(raw) });
      continue;
    }

    const directive = DIRECTIVE.exec(trimmed);
    const closer = CLOSER.exec(trimmed);
    const choice = CHOICE.exec(trimmed);
    const jump = /^->\s*(.+)$/.exec(trimmed);

    if (closer) cursor.fail(`@/${closer[1]} 和它的 @${closer[1]} 不在同一層。中間的 @if、@for 要先用 @end 收尾，選項裡外也不能跨著寫。`, line);
    else if (directive) {
      flush();
      const node = parseDirective(cursor, directive[1], directive[2], line, inChoice);
      if (node) nodes.push(node);
    } else if (FENCE.test(trimmed)) {
      flush();
      const kept = [];
      while (cursor.peek().text.trim() !== '```') kept.push(cursor.next().text);
      cursor.next();
      nodes.push({ type: 'raw', text: kept.join('\n'), line });
    } else if (choice) {
      flush();
      if (inChoice) cursor.fail('選項裡面不能再放選項。請用 -> 跳到另一個段落。', line);
      nodes.push(parseChoice(cursor, choice, raw, line));
    } else if (/^\{(?:kitan|mise):/.test(trimmed) && matchBrace(trimmed, 0) === trimmed.length - 1) {
      flush();
      nodes.push({ type: 'kitan', code: trimmed.slice(trimmed.indexOf(':') + 1, -1).trim(), line });
    } else if (jump) {
      flush();
      nodes.push({ type: 'goto', target: jump[1], line });
    } else {
      text ??= { type: 'text', lines: [], line };
      text.lines.push({ text: trimmed, line, indent: indentOf(raw) });
    }
  }
  flush();
  return nodes;
}

function parseDirective(cursor, name, rest, line, inChoice) {
  const body = (...stops) => {
    const nodes = parseBlock(cursor, (t) => stops.some((s) => t === s || t.startsWith(`${s} `)), inChoice);
    if (cursor.done) cursor.fail(`@${name} 沒有對應的 @end。`, line);
    return nodes;
  };
  const whole = () => {
    const nodes = body('@end');
    cursor.next();
    return nodes;
  };
  /** 3s 倒數 → [3000, '倒數'] */
  const timed = () => {
    const [first = '', ...label] = rest.split(/\s+/);
    const time = TIME.exec(first);
    if (!time) cursor.fail(`寫法是 @${name} 800ms 或 @${name} 1.5s。`, line);
    return [Number(time[1]) * (time[2] === 's' ? 1000 : 1), label.join(' ') || null];
  };

  switch (name) {
    case 'if': {
      if (!rest) cursor.fail('@if 後面要有條件。', line);
      const branches = [{ test: rest, line, nodes: body('@elseif', '@else', '@end') }];
      for (;;) {
        const { text, line: at } = cursor.next();
        const stop = /^@(elseif|else|end)\s*(.*)$/.exec(text.trim().replace(/^@else\s+if\b/, '@elseif'));
        if (stop[1] === 'end') break;
        const isElse = stop[1] === 'else';
        if (isElse && stop[2]) cursor.fail(`@else 後面不能接東西。要再加條件請寫 @elseif ${stop[2]}`, at);
        if (!isElse && !stop[2]) cursor.fail('@elseif 後面要有條件。', at);
        branches.push({ test: isElse ? null : stop[2], line: at, nodes: isElse ? body('@end') : body('@elseif', '@else', '@end') });
      }
      return { type: 'if', branches, line };
    }
    case 'switch': {
      if (!rest) cursor.fail('@switch 後面要有一個值，例如 @switch $髮色。', line);
      const extra = body('@case', '@default', '@end').find((node) => node.type !== 'text' || node.lines.length);
      if (extra) cursor.fail('@switch 和第一個 @case 中間不能放東西。', extra.line);
      const branches = [];
      for (;;) {
        const { text, line: at } = cursor.next();
        const stop = /^@(case|default|end)\s*(.*)$/s.exec(text.trim());
        if (stop[1] === 'end') break;
        if (branches.at(-1)?.test === null) cursor.fail('@default 要寫在最後面，而且只能有一個。', at);
        const isDefault = stop[1] === 'default';
        if (isDefault && stop[2]) cursor.fail('@default 後面不能接東西。', at);
        if (!isDefault && !stop[2]) cursor.fail("@case 後面要有值，可以寫好幾個：@case '紅' '赭'", at);
        branches.push({ test: isDefault ? null : stop[2], line: at, nodes: body('@case', '@default', '@end') });
      }
      if (!branches.length) cursor.fail('@switch 裡面一個 @case 都沒有。', line);
      return { type: 'if', on: rest, branches, line };
    }
    case 'for': {
      const match = /^(_[\p{ID_Continue}]+)(?:\s*,\s*(_[\p{ID_Continue}]+))?\s+of\s+(.+)$/u.exec(rest);
      if (!match) cursor.fail('寫法是 @for _項目 of 清單，或 @for _項目, _序號 of 清單。', line);
      return { type: 'for', item: match[1], index: match[2], list: match[3], nodes: whole(), line };
    }
    case 'while':
      if (!rest) cursor.fail('@while 後面要有條件。', line);
      return { type: 'while', test: rest, nodes: whole(), line };
    case 'break':
    case 'continue':
      if (rest) cursor.fail(`@${name} 後面不能接東西。`, line);
      return { type: name, line };
    case 'live':
      return { type: 'live', nodes: whole(), line };
    case 'after': {
      const [ms] = timed();
      return { type: 'after', ms, nodes: whole(), line };
    }
    case 'timer':
    case 'every': {
      const [ms, label] = timed();
      if (name === 'every' && ms < 100) cursor.fail('@every 最短是 100ms，每一次都算一步，再短會拖慢畫面。', line);
      return { type: 'timer', ms, every: name === 'every', label, nodes: whole(), line };
    }
    case 'stop':
      return { type: 'stop', label: rest || null, line };
    case 'slot':
      if (!rest) cursor.fail('@slot 後面要有名稱。', line);
      return { type: 'slot', name: rest, nodes: whole(), line };
    case 'replace':
    case 'append':
    case 'prepend':
    case 'remove': {
      const [target, ...words] = tokens(rest);
      if (!target) cursor.fail(`@${name} 後面要有 {slot} 的名稱。`, line);
      const inline = rest.slice(target.length).trim();
      if (name === 'remove' && words.length) cursor.fail('@remove 只要寫名稱。', line);
      const nodes = name === 'remove' ? [] : inline ? [{ type: 'text', lines: [{ text: inline, line, indent: 0 }], line }] : whole();
      return { type: 'swap', how: name, name: target, nodes, line };
    }
    case 'js': {
      if (rest) return { type: 'js', code: rest, plain: true, line };
      const code = [];
      while (!cursor.done && cursor.peek().text.trim() !== '@end') code.push(cursor.next().text);
      if (cursor.done) cursor.fail('@js 沒有對應的 @end。', line);
      cursor.next();
      return { type: 'js', code: code.join('\n'), plain: true, line };
    }
    case 'set':
    case 'do':
      if (!rest) cursor.fail(`@${name} 後面要有內容。`, line);
      while (unclosed(rest)) {
        if (cursor.done) cursor.fail(`@${name} 的括號一直沒有關。`, line);
        rest += `\n${cursor.next().text}`;
      }
      return { type: 'js', code: rest, line };
    case 'goto':
      if (!rest) cursor.fail('@goto 後面要有段落名稱。', line);
      return { type: 'goto', target: rest, line };
    case 'include':
      if (!rest) cursor.fail('@include 後面要有段落名稱。', line);
      return { type: 'include', target: rest, line };
    case 'kitan':
    case 'mise': // 舊名字
      if (!rest) cursor.fail('@kitan 後面要有一段文字，例如 @kitan data.事件[0].內文。', line);
      return { type: 'kitan', code: rest, line };
    case 'remember': {
      const match = /^([\p{L}_][\p{L}\p{N}_-]*)\s*(=(?!=)|to(?=\s)|\+=|-=)\s*(.+)$/su.exec(rest);
      if (!match) cursor.fail('寫法是 @remember 名稱 = 值，或 @remember 次數 += 1。名稱前面不用加 $。', line);
      return { type: 'remember', name: match[1], op: match[2] === 'to' ? '=' : match[2], code: match[3], line };
    }
    case 'forget':
      if (!/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(rest)) cursor.fail('寫法是 @forget 名稱，或 @forget all（全部忘掉）。', line);
      return { type: 'forget', name: rest, line };
    case 'group':
      return { type: 'group', name: rest, line };
    case 'args': {
      const params = splitTop(rest, ',').map((part) => {
        const match = /^\s*_([\p{ID_Start}][\p{ID_Continue}]*)\s*(?:=\s*(.+?))?\s*$/su.exec(part);
        if (!match) cursor.fail('寫法是 @args _名, _價 = 10', line);
        return { name: match[1], value: match[2] ?? null };
      });
      return { type: 'args', params, line };
    }
    case 'content':
      if (rest) cursor.fail('@content 後面不能接東西。', line);
      return { type: 'content', line };
    case 'elseif':
    case 'else':
    case 'case':
    case 'default':
    case 'end':
      return cursor.fail(`多出來的 @${name}，前面沒有可以配對的區塊。`, line);
    case 'hint':
    case 'need':
    case 'cost':
    case 'id':
    case 'click':
    case 'quiet':
      return cursor.fail(`@${name} 只能寫在選項底下，而且要縮排。`, line);
    default: {
      const end = cursor.pairs.get(line);
      if (end === undefined) return { type: 'call', name, rest, line };
      const nodes = parseBlock(cursor, (t) => t === `@/${name}` && cursor.peek().line === end, inChoice);
      if (cursor.done) cursor.fail(`@${name} 和它的 @/${name} 不在同一層。`, line);
      cursor.next();
      return { type: 'call', name, rest, nodes, line };
    }
  }
}

const isBlank = (text) => !text.trim() || text.trim().startsWith('//');

/** 這一行算不算選項底下的內容。 */
function isInner(cursor, { text, line }, head) {
  const [mine, base] = [indentOf(text), indentOf(head)];
  if (mine !== base) return mine > base;
  const space = (raw) => /^\s*/.exec(raw)[0];
  if (space(text) !== space(head) && !/^\s*(?:[+*]\s|@(?:end|else|elseif|case|default)\b|@\/)/.test(text)) {
    cursor.fail('這一行和上面的選項混用了 tab 和空白，看不出是不是選項的內容。縮排請統一用一種。', line);
  }
  return false;
}

function parseChoice(cursor, [, mark, head], raw, line) {
  const arrow = splitText(head, '->');
  const target = arrow.length > 1 ? arrow.pop().trim() : null;
  const node = { type: 'choice', once: mark === '*', label: arrow.join('->').trim(), name: null, hint: null, needs: [], costs: [], line, nodes: [] };

  // 收集縮排比選項更深的行；中間的空行和註解，只有後面還有縮排內容時才算進來。
  const inner = [];
  while (!cursor.done) {
    let ahead = cursor.i;
    while (ahead < cursor.lines.length && isBlank(cursor.lines[ahead].text)) ahead++;
    if (ahead >= cursor.lines.length || !isInner(cursor, cursor.lines[ahead], raw)) break;
    while (cursor.i <= ahead) inner.push(cursor.next());
  }

  const body = [];
  let depth = 0;
  for (const entry of inner) {
    const text = entry.text.trim();
    const meta = /^@(hint|need|cost|id|click)\s+(.+)$/.exec(text) ?? /^@(quiet)$/.exec(text);
    if (!meta) {
      const swaps = /^@(?:replace|append|prepend)\s+(.+)$/.exec(text);
      if (OPENS.test(text) || text === '@js' || /^@slot\b/.test(text) || (swaps && tokens(swaps[1]).length === 1) || cursor.pairs.has(entry.line)) depth++;
      else if (/^@end\b/.test(text) || CLOSER.test(text)) depth--;
      body.push(entry);
      continue;
    }
    if (depth > 0) cursor.fail(`@${meta[1]} 要直接寫在選項底下，不能放進 @if 之類的區塊。條件不同時，請用 @if 包兩個選項。`, entry.line);
    if (meta[1] === 'hint') node.hint = { text: node.hint ? `${node.hint.text} ${meta[2]}` : meta[2], line: entry.line };
    else if (meta[1] === 'quiet') node.quiet = true;
    else if (meta[1] === 'cost') node.costs.push({ text: meta[2], line: entry.line });
    else if (meta[1] === 'id') node.name = meta[2].trim();
    else if (meta[1] === 'click') node.click = { ...readClick(meta[2]), line: entry.line };
    else {
      const [test, ...rest] = splitTop(meta[2], '::');
      const reason = rest.join('::').trim();
      if (!reason) cursor.fail('寫法是 @need 條件 :: 不符合時給玩家看的原因', entry.line);
      node.needs.push({ test: test.trim(), reason, line: entry.line });
    }
  }
  node.nodes = parseBlock(new Cursor(body, cursor.file, cursor.pairs), () => false, true);
  if (target) node.nodes.push({ type: 'goto', target, line });
  return node;
}

/** 「窗 only」→ { at: '窗', only: true }。only 是只能點場景，選項區不再列一次。 */
export function readClick(text) {
  const [, at, only] = /^\s*(.*?)(\s+only)?\s*$/s.exec(text);
  return { at, only: Boolean(only) };
}

/** 指令參數：以空白分隔，但 {…}、[…] 和引號內的空白保留。 */
export function tokens(text) {
  const found = [];
  let current = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (/\s/.test(c)) {
      if (current) found.push(current);
      current = '';
      i++;
    } else if (c === '{' || c === '"' || c === "'") {
      const end = c === '{' ? matchBrace(text, i) + 1 : skipString(text, i);
      const stop = end > i ? end : text.length;
      current += text.slice(i, stop);
      i = stop;
    } else {
      current += c;
      i++;
    }
  }
  if (current) found.push(current);
  return found;
}

/** 走過語法樹的每一個節點，順序和寫的一樣。loops 是它外面有哪幾層迴圈。 */
export function* walk(nodes, loops = []) {
  for (const node of nodes) {
    yield { node, loops };
    const inside = node.type === 'for' || node.type === 'while' ? [...loops, node] : loops;
    if (node.nodes) yield* walk(node.nodes, inside);
    for (const branch of node.branches ?? []) yield* walk(branch.nodes, inside);
  }
}
