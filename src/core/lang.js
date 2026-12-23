/**
 * .mise 劇本編譯器：文字 → JS 原始碼。
 * 打包時跑一次；遊戲執行時不解析、不 eval。只有玩家載入的模組才會在瀏覽器裡編譯。
 *
 * 每個段落編成兩個函式：
 *   body  進場時跑一次，輸出文字、改變狀態。
 *   menu  純函式，只列出目前有哪些選項；狀態一變就能安全重算。
 */

export class CompileError extends Error {
  constructor(message, file, line) {
    super(`${file}:${line}  ${message}`);
    this.name = 'CompileError';
    this.file = file;
    this.line = line;
    this.reason = message;
  }
}

/** 劇本裡可以直接呼叫、不必加前綴的工具。 */
export const HELPERS = ['random', 'chance', 'either', 'visited', 'clock', 'npc', 'present', 'has', 'fn', 'num'];

const HEADER = /^::\s*(.+?)\s*(?:\[([^\]]*)\])?\s*$/;
const CHOICE = /^([+*])\s+(.+)$/;
const IDENT = /[\p{ID_Start}$_][\p{ID_Continue}$]*/uy;
const BLOCK_HTML = /^<(?:div|figure|img|table|ul|ol|section|aside|hr|h[1-6]|blockquote|video|canvas|details|pre|p)\b/i;
const str = JSON.stringify;

// ---------------------------------------------------------------------------
// 表達式：$名稱 → S.名稱（遊戲狀態），_名稱 → T.名稱（本段落暫存）
// ---------------------------------------------------------------------------

/** 從 code[i] 的引號開始，回傳字串結束後的位置。 */
function skipString(code, i) {
  const quote = code[i++];
  while (i < code.length && code[i] !== quote) i += code[i] === '\\' ? 2 : 1;
  return i + 1;
}

function rewrite(code, scope, vars) {
  let out = '';
  let i = 0;
  const previous = () => out.trimEnd().at(-1);
  while (i < code.length) {
    const c = code[i];
    if (c === '"' || c === "'") {
      const end = skipString(code, i);
      out += code.slice(i, end);
      i = end;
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
          out += '${' + rewrite(code.slice(i + 2, end), scope, vars) + '}';
          i = end + 1;
        } else out += code[i++];
      }
      out += code[i++] ?? '';
    } else if (c === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i);
      i = end < 0 ? code.length : end;
    } else if (c === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end < 0 ? code.length : end + 2;
    } else {
      IDENT.lastIndex = i;
      const word = IDENT.exec(code)?.[0];
      if (!word) {
        // 數字後面的字母（1e3、0xff）不是識別字，整段帶過。
        const number = /^\d[\w.]*/.exec(code.slice(i))?.[0];
        out += number ?? c;
        i += (number ?? c).length;
        continue;
      }
      i += word.length;
      const before = previous();
      const isMember = before === '.' && !out.trimEnd().endsWith('...');
      const isKey = (before === '{' || before === ',') && /^\s*:(?!:)/.test(code.slice(i));
      if (!isMember && !isKey && word.length > 1 && word[0] === '$' && word[1] !== '$') {
        vars.add(word.slice(1));
        out += `S.${word.slice(1)}`;
      } else if (!isMember && !isKey && word.length > 1 && word[0] === '_' && !scope.includes(word)) {
        out += `T.${word.slice(1)}`;
      } else out += word;
    }
  }
  return out;
}

/** text[open] 是 '{'，回傳對應 '}' 的位置；會略過字串。找不到回傳 -1。 */
function matchBrace(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') i = skipString(text, i) - 1;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

/** 在最外層用分隔字元切開，略過括號與字串裡的。 */
function splitTop(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') i = skipString(text, i) - 1;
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

// ---------------------------------------------------------------------------
// 解析：行 → 語法樹
// ---------------------------------------------------------------------------

const indentOf = (line) => /^[ \t\u3000]*/.exec(line)[0].replace(/\t/g, '    ').length;

/** 把一個 .mise 檔切成段落。 */
export function parse(source, file = 'story.mise') {
  const passages = [];
  let current = null;
  source.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const header = HEADER.exec(text);
    if (header) {
      current = { name: header[1], tags: (header[2] ?? '').split(/\s+/).filter(Boolean), file, line, lines: [] };
      passages.push(current);
    } else if (current) current.lines.push({ text, line });
    else if (text.trim() && !text.trim().startsWith('//')) {
      throw new CompileError('第一個段落標題（:: 名稱）之前不能有內容。', file, line);
    }
  });
  for (const passage of passages) passage.nodes = parseBlock(new Cursor(passage.lines, file), () => false);
  return passages;
}

class Cursor {
  constructor(lines, file) {
    this.lines = lines;
    this.file = file;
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

    const directive = /^@([\p{L}][\p{L}\p{N}_-]*)\s*(.*)$/u.exec(trimmed);
    const choice = CHOICE.exec(trimmed);
    const jump = /^->\s*(.+)$/.exec(trimmed);

    if (directive) {
      flush();
      const node = parseDirective(cursor, directive[1], directive[2], line, inChoice);
      if (node) nodes.push(node);
    } else if (choice) {
      flush();
      if (inChoice) cursor.fail('選項裡面不能再放選項。請用 -> 跳到另一個段落。', line);
      nodes.push(parseChoice(cursor, choice, indentOf(raw), line));
    } else if (jump) {
      flush();
      nodes.push({ type: 'goto', target: jump[1], line });
    } else {
      text ??= { type: 'text', lines: [], line };
      text.lines.push({ text: trimmed, line });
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

  switch (name) {
    case 'if': {
      if (!rest) cursor.fail('@if 後面要有條件。', line);
      const branches = [{ test: rest, line, nodes: body('@elseif', '@else', '@end') }];
      for (;;) {
        const { text, line: at } = cursor.next();
        const stop = /^@(elseif|else|end)\s*(.*)$/.exec(text.trim());
        if (stop[1] === 'end') break;
        const isElse = stop[1] === 'else';
        if (!isElse && !stop[2]) cursor.fail('@elseif 後面要有條件。', at);
        branches.push({ test: isElse ? null : stop[2], line: at, nodes: isElse ? body('@end') : body('@elseif', '@else', '@end') });
      }
      return { type: 'if', branches, line };
    }
    case 'for': {
      const match = /^(_[\p{ID_Continue}]+)(?:\s*,\s*(_[\p{ID_Continue}]+))?\s+of\s+(.+)$/u.exec(rest);
      if (!match) cursor.fail('寫法是 @for _項目 of 清單，或 @for _項目, _序號 of 清單。', line);
      const nodes = body('@end');
      cursor.next();
      return { type: 'for', item: match[1], index: match[2], list: match[3], nodes, line };
    }
    case 'live': {
      const nodes = body('@end');
      cursor.next();
      return { type: 'live', nodes, line };
    }
    case 'after': {
      const time = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(rest);
      if (!time) cursor.fail('寫法是 @after 800ms 或 @after 1.5s。', line);
      const nodes = body('@end');
      cursor.next();
      return { type: 'after', ms: Number(time[1]) * (time[2] === 's' ? 1000 : 1), nodes, line };
    }
    case 'js': {
      if (rest) return { type: 'js', code: rest, line };
      const code = [];
      while (!cursor.done && cursor.peek().text.trim() !== '@end') code.push(cursor.next().text);
      if (cursor.done) cursor.fail('@js 沒有對應的 @end。', line);
      cursor.next();
      return { type: 'js', code: code.join('\n'), line };
    }
    case 'set':
    case 'do':
      if (!rest) cursor.fail(`@${name} 後面要有內容。`, line);
      return { type: 'js', code: rest, line };
    case 'goto':
      if (!rest) cursor.fail('@goto 後面要有段落名稱。', line);
      return { type: 'goto', target: rest, line };
    case 'include':
      if (!rest) cursor.fail('@include 後面要有段落名稱。', line);
      return { type: 'include', target: rest, line };
    case 'group':
      return { type: 'group', name: rest, line };
    case 'elseif':
    case 'else':
    case 'end':
      return cursor.fail(`多出來的 @${name}，前面沒有可以配對的區塊。`, line);
    case 'hint':
    case 'need':
    case 'cost':
      return cursor.fail(`@${name} 只能寫在選項底下，而且要縮排。`, line);
    default:
      return { type: 'call', name, rest, line };
  }
}

function parseChoice(cursor, [, mark, head], indent, line) {
  const arrow = splitTop(head, '->');
  const target = arrow.length > 1 ? arrow.pop().trim() : null;
  const node = { type: 'choice', once: mark === '*', label: arrow.join('->').trim(), hint: null, needs: [], cost: null, line, nodes: [] };

  // 收集縮排比選項更深的行；中間的空行只有在後面還有縮排內容時才算進來。
  const inner = [];
  while (!cursor.done) {
    let ahead = cursor.i;
    while (ahead < cursor.lines.length && !cursor.lines[ahead].text.trim()) ahead++;
    if (ahead >= cursor.lines.length || indentOf(cursor.lines[ahead].text) <= indent) break;
    while (cursor.i <= ahead) inner.push(cursor.next());
  }

  const body = [];
  for (const entry of inner) {
    const meta = /^@(hint|need|cost)\s+(.+)$/.exec(entry.text.trim());
    if (!meta) body.push(entry);
    else if (meta[1] === 'hint') node.hint = { text: meta[2], line: entry.line };
    else if (meta[1] === 'cost') node.cost = { text: meta[2], line: entry.line };
    else {
      const [test, reason] = splitTop(meta[2], '::').map((part) => part.trim());
      if (!reason) cursor.fail('寫法是 @need 條件 :: 不符合時給玩家看的原因', entry.line);
      node.needs.push({ test, reason, line: entry.line });
    }
  }
  node.nodes = parseBlock(new Cursor(body, cursor.file), () => false, true);
  if (target) node.nodes.push({ type: 'goto', target, line });
  return node;
}

// ---------------------------------------------------------------------------
// 產生程式碼
// ---------------------------------------------------------------------------

class Generator {
  constructor(passage) {
    this.passage = passage;
    this.vars = new Map(); // 用到的狀態 → 第一次出現的行號
    this.links = [];
    this.lives = [];
    this.calls = [];
    this.choices = 0;
    this.loops = 0;
  }

  fail(message, line) {
    throw new CompileError(message, this.passage.file, line);
  }

  noting(line) {
    return { add: (name) => this.vars.has(name) || this.vars.set(name, line) };
  }

  expr(code, line, scope, what = '表達式') {
    const out = rewrite(code, scope, this.noting(line)).trim();
    if (!out) this.fail(`${what}是空的。`, line);
    this.syntax(`return (${out}\n)`, code, line);
    return `(${out})`;
  }

  condition(code, line, scope) {
    if (/(?<![=!<>])=(?![=>])/.test(code.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""'))) {
      this.fail(`條件「${code}」裡的 = 是「寫入」。要比較請用 ==。`, line);
    }
    return this.expr(code, line, scope, '條件');
  }

  syntax(code, original, line) {
    try {
      new Function(code);
    } catch (error) {
      if (error instanceof SyntaxError) this.fail(`看不懂「${original.trim()}」：${error.message}`, line);
      // 其他錯誤代表環境禁止動態編譯（CSP），跳過預先檢查。
    }
  }

  /** 跳轉目標：一般文字就是段落名稱；{…} 則當成表達式。 */
  target(text, line, scope, kind = 'go') {
    const dynamic = /^\{(.+)\}$/s.exec(text);
    if (dynamic) return this.expr(dynamic[1], line, scope);
    this.links.push({ target: text, line, kind });
    return str(text);
  }

  // ---- body ---------------------------------------------------------------

  body(nodes, scope) {
    return nodes.map((node) => this.bodyNode(node, scope)).join('');
  }

  bodyNode(node, scope) {
    const at = `o.line=${node.line};`;
    switch (node.type) {
      case 'text':
        return this.paragraph(node, scope);
      case 'js': {
        const code = rewrite(node.code, scope, this.noting(node.line));
        this.syntax(code, node.code, node.line);
        return `${at}${code}\n;`;
      }
      case 'if':
        return at + this.branches(node, scope, (nodes) => this.body(nodes, scope));
      case 'for':
        return at + this.loop(node, scope, (inner) => this.body(node.nodes, inner));
      case 'goto':
        return `${at}return o.goto(${this.target(node.target, node.line, scope)});`;
      case 'include':
        return `${at}o.include(${this.target(node.target, node.line, scope, 'include')});if(o.dest)return;`;
      case 'after':
        return `${at}o.w('<div class="m-after" style="--m-delay:${node.ms}ms">');${this.body(node.nodes, scope)}o.w('</div>');`;
      case 'live':
        return `${at}o.live(${this.live(this.body(node.nodes, []), scope, node.line)});`;
      case 'call':
        return at + this.call(node, scope);
      default:
        return ''; // choice、group 只屬於 menu
    }
  }

  live(code, scope, line, inline = false) {
    if (scope.length) this.fail('即時區塊不能放在 @for 裡面；請把 @for 搬進 @live。', line);
    this.lives.push(code);
    return `${str(this.passage.name)},${this.lives.length - 1},${inline}`;
  }

  call(node, scope) {
    this.calls.push({ name: node.name, args: tokens(node.rest), line: node.line });
    const args = [];
    const named = [];
    for (const token of tokens(node.rest)) {
      const pair = /^([\p{L}_][\p{L}\p{N}_-]*)=(.+)$/su.exec(token);
      if (pair) named.push(`${str(pair[1])}:${this.value(pair[2], node.line, scope)}`);
      else args.push(this.value(token, node.line, scope));
    }
    return `o.call(${str(node.name)},[${args}],{${named}});if(o.dest)return;`;
  }

  value(token, line, scope) {
    if (/^\{.*\}$/s.test(token)) return this.expr(token.slice(1, -1), line, scope);
    if (/^(["']).*\1$/s.test(token)) return str(token.slice(1, -1));
    if (/^(true|false|null|-?\d+(\.\d+)?)$/.test(token)) return token;
    return str(token);
  }

  branches(node, scope, emit) {
    return node.branches
      .map(({ test, line, nodes }, i) => {
        const head = test === null ? '' : `if${this.condition(test, line, scope)}`;
        return `${i ? 'else ' : ''}${head}{${emit(nodes)}}`;
      })
      .join('');
  }

  loop(node, scope, emit) {
    const k = `$k${this.loops++}`;
    const inner = [...scope, node.item, ...(node.index ? [node.index] : [])];
    const list = this.expr(node.list, node.line, scope, '清單');
    const index = node.index ? `const ${node.index}=${k};` : '';
    return `{let ${k}=-1;for(const ${node.item} of E.iterate(${list})){${k}++;${index}${emit(inner, k)}}}`;
  }

  // ---- menu ---------------------------------------------------------------

  menu(nodes, scope, keys = []) {
    return nodes
      .map((node) => {
        switch (node.type) {
          case 'choice':
            return this.choice(node, scope, keys);
          case 'group':
            return `m.group(${str(node.name)});`;
          case 'include':
            return `m.include(${this.target(node.target, node.line, scope, 'include')});`;
          case 'if':
            return hasMenu(node) ? `m.line=${node.line};${this.branches(node, scope, (inner) => this.menu(inner, scope, keys))}` : '';
          case 'for':
            return hasMenu(node)
              ? `m.line=${node.line};${this.loop(node, scope, (inner, k) => this.menu(node.nodes, inner, [...keys, k]))}`
              : '';
          case 'live':
          case 'after':
            if (hasMenu(node)) this.fail(`選項不能放在 @${node.type} 裡面。`, node.line);
            return '';
          default:
            return '';
        }
      })
      .join('');
  }

  choice(node, scope, keys) {
    const id = [str(`${this.passage.name}#${this.choices++}`), ...keys.map((k) => `":"+${k}`)].join('+');
    const html = ({ text, line }) => `m.html(o=>{${this.inline(text, line, scope)}})`;
    const needs = node.needs.map(
      ({ test, reason, line }) => `{ok:!!${this.condition(test, line, scope)},reason:${html({ text: reason, line })}}`,
    );
    const names = `const {${HELPERS}}=H;`;
    return (
      `m.line=${node.line};m.add({id:${id},line:${node.line},once:${node.once},label:${html({ text: node.label, line: node.line })},` +
      `hint:${node.hint ? html(node.hint) : 'null'},needs:[${needs}],cost:${this.cost(node.cost, scope)},` +
      `run(E,S,T,H,o){${names}{${this.body(node.nodes, scope)}}}});`
    );
  }

  cost(cost, scope) {
    if (!cost) return 'null';
    const entries = splitTop(cost.text, ',').map((part) => {
      const text = part.trim();
      const time = /^(?:(\d+)h)?(?:(\d+)m)?$/.exec(text);
      if (text && time) return `time:${Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0)}`;
      const change = /^\$([\p{ID_Continue}.]+)\s*([+-].+)$/su.exec(text);
      if (!change) this.fail(`看不懂代價「${text}」。寫法像 @cost 1h20m, $體力 -5, $金錢 -30`, cost.line);
      this.noting(cost.line).add(change[1].split('.')[0]);
      return `${str(change[1])}:${this.expr(change[2], cost.line, scope)}`;
    });
    return `{${entries}}`;
  }

  // ---- 行內文字 -------------------------------------------------------------

  paragraph(node, scope) {
    // 開頭是 [人名] 或 [人名 表情] 的行是台詞，自成一段。
    let code = '';
    let open = [];
    const close = () => {
      if (!open.length) return;
      const raw = BLOCK_HTML.test(open[0].text);
      const body = open.map(({ text, line }) => this.inline(text, line, scope)).join(raw ? '' : `o.w("<br>");`);
      code += raw ? body : `o.w("<p>");${body}o.w("</p>");`;
      open = [];
    };
    for (const entry of node.lines) {
      const say = /^\[(?!\[)([^\]\s]+)(?:\s+([^\]]+))?\]\s*(.+)$/.exec(entry.text);
      if (!say) {
        open.push(entry);
        continue;
      }
      close();
      code += `o.line=${entry.line};o.say(${str(say[1])},${str(say[2] ?? null)},()=>{${this.inline(say[3], entry.line, scope)}});`;
    }
    close();
    return code;
  }

  inline(text, line, scope) {
    const code = [`o.line=${line};`];
    const stack = [];
    let buffer = '';
    const flush = () => {
      if (buffer) code.push(`o.w(${str(buffer)});`);
      buffer = '';
    };
    const marks = { '**': 'strong', '*': 'em' };
    const openMarks = new Set();

    for (let i = 0; i < text.length; ) {
      const c = text[i];
      if (c === '\\' && i + 1 < text.length) {
        buffer += text[i + 1];
        i += 2;
      } else if (c === '{') {
        const end = matchBrace(text, i);
        if (end < 0) this.fail('有 { 沒有對應的 }。要顯示大括號本身請寫 \\{。', line);
        flush();
        code.push(this.tag(text.slice(i + 1, end).trim(), line, scope, stack));
        i = end + 1;
      } else if (text.startsWith('[[', i)) {
        const end = text.indexOf(']]', i);
        if (end < 0) this.fail('連結 [[ 沒有對應的 ]]。', line);
        const [label, target = label] = splitTop(text.slice(i + 2, end), '->').map((part) => part.trim());
        flush();
        code.push(`o.link(${this.target(target, line, scope)},()=>{${this.inline(label, line, scope)}});`);
        i = end + 2;
      } else if (c === '<' && /[a-z/]/i.test(text[i + 1] ?? '')) {
        // HTML 標籤原樣帶過，但屬性裡的 {表達式} 仍然有效。
        const end = text.indexOf('>', i);
        const stop = end < 0 ? text.length : end + 1;
        while (i < stop) {
          if (text[i] === '{') {
            const close = matchBrace(text, i);
            if (close < 0) this.fail('有 { 沒有對應的 }。', line);
            flush();
            code.push(`o.v(${this.expr(text.slice(i + 1, close), line, scope)});`);
            i = close + 1;
          } else buffer += text[i++];
        }
      } else if (c === '*') {
        const mark = text.startsWith('**', i) ? '**' : '*';
        const closing = openMarks.has(mark);
        if (closing || text.indexOf(mark, i + mark.length) >= 0) {
          buffer += `<${closing ? '/' : ''}${marks[mark]}>`;
          if (closing) openMarks.delete(mark);
          else openMarks.add(mark);
        } else buffer += mark;
        i += mark.length;
      } else {
        buffer += c;
        i++;
      }
    }
    flush();
    if (stack.length) this.fail(`{${stack.at(-1)}} 沒有對應的 {/${stack.at(-1)}}。`, line);
    return code.join('');
  }

  tag(source, line, scope, stack) {
    const pop = (name) => {
      if (stack.pop() !== name) this.fail(`{/${name}} 前面沒有可以配對的 {${name}}。`, line);
    };
    let match;
    if ((match = /^if\s+(.+)$/s.exec(source))) {
      stack.push('if');
      return `if${this.condition(match[1], line, scope)}{`;
    }
    if ((match = /^elseif\s+(.+)$/s.exec(source))) {
      if (stack.at(-1) !== 'if') this.fail('{elseif} 前面沒有 {if}。', line);
      return `}else if${this.condition(match[1], line, scope)}{`;
    }
    if (source === 'else') {
      if (stack.at(-1) !== 'if') this.fail('{else} 前面沒有 {if}。', line);
      return '}else{';
    }
    if (source === '/if') {
      pop('if');
      return '}';
    }
    if ((match = /^fx\s+([\w-]+)$/.exec(source))) {
      stack.push('fx');
      return `o.w(${str(`<span class="m-fx" data-fx="${match[1]}">`)});`;
    }
    if (source === '/fx') {
      pop('fx');
      return 'o.w("</span>");';
    }
    if ((match = /^live:\s*(.+)$/s.exec(source))) {
      return `o.live(${this.live(`o.v(${this.expr(match[1], line, scope)});`, scope, line, true)});`;
    }
    if ((match = /^html:\s*(.+)$/s.exec(source))) return `o.w(String(${this.expr(match[1], line, scope)}));`;
    return `o.v(${this.expr(source, line, scope)});`;
  }
}

const hasMenu = (node) =>
  node.type === 'choice' ||
  node.type === 'group' ||
  node.type === 'include' ||
  Boolean(node.nodes?.some(hasMenu)) ||
  Boolean(node.branches?.some((branch) => branch.nodes.some(hasMenu)));

/** 指令參數：以空白分隔，但 {…} 和引號內的空白保留。 */
function tokens(text) {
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

/** 編譯一個段落，回傳 JS 物件原始碼與靜態資訊（給檢查工具用）。 */
function compilePassage(passage) {
  const g = new Generator(passage);
  const names = `const {${HELPERS}}=H;`;
  const body = g.body(passage.nodes, []);
  const menu = g.menu(passage.nodes, []);
  const lives = g.lives.map((code) => `(E,S,T,H,o)=>{${names}{${code}}}`);
  const code =
    `{name:${str(passage.name)},tags:${str(passage.tags)},file:${str(passage.file)},line:${passage.line},` +
    `body(E,S,T,H,o){${names}{${body}}},menu(E,S,T,H,m){${names}{${menu}}},lives:[${lives}]}`;
  const { name, tags, file, line } = passage;
  return { code, name, tags, file, line, links: g.links, vars: [...g.vars].map(([id, at]) => ({ name: id, line: at })), calls: g.calls };
}

/** 編譯整個檔案。回傳 { code, passages }；code 是一個 JS 陣列字面值。 */
export function compile(source, file = 'story.mise') {
  const passages = parse(source, file).map(compilePassage);
  return { code: `[${passages.map((p) => p.code).join(',\n')}]`, passages };
}

/** 在執行期編譯（模組、測試、開發工具用）。 */
export function compileNow(source, file) {
  return new Function(`"use strict";return ${compile(source, file).code}`)();
}
