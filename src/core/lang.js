/**
 * .kitan 劇本編譯器：文字 → JS 原始碼。
 * 打包時跑一次；遊戲執行時不解析、不 eval。只有玩家載入的模組才會在瀏覽器裡編譯。
 *
 * 每個段落編成兩個函式：
 *   body  進場時跑一次，輸出文字、改變狀態。
 *   menu  純函式，只列出目前有哪些選項；狀態一變就能安全重算。
 * 另外 lives 是即時區塊，timers 是時間到了才跑的內容。
 *
 * 文字怎麼切成語法樹在 parse.js，$名稱 和英文運算子在 expr.js，# 標題 - 清單在 markup.js。
 */

import { rewrite, writesIn } from './expr.js';
import { HtmlFlow, PAIRED, PAIR_END, hidesBlock, onlyMedia, onlyOpening, tokenize } from './html-flow.js';
import { blocks, lineBreaks, pictures, wholeLines } from './markup.js';
import { sameWords } from './oldname.js';
import { FIELD_ATTRS, dialogOf, escapeHtml, unescapeHtml } from './output.js';
import { CompileError, boardOf, isOpening, isWidget, parse, parseBody, settle, split, tagged, tokens, walk, unshield } from './parse.js';
import { candidates } from './sanitize.js';
import { blank, find, matchBrace, readLink, skipRaw, splitText, splitTop } from './scan.js';
import { SAY, translate } from './words.js';

export { CompileError, parse };

/** 劇本裡可以直接呼叫、不必加前綴的工具。 */
export const HELPERS = [
  'random', 'randomFloat', 'chance', 'either', 'pick', 'pluck', 'shuffle', 'visited', 'previous', 'lastVisited', 'visitedTags', 'clock',
  'npc', 'present', 'has', 'count', 'removeOne', 'clamp', 'copy', 'fn', 'num', 'setting', 'passage', 'tags',
  'data', 'lookup', 'recall', 'lang',
];

/** 值是網址的屬性。用到變數時，印出前要檢查。 */
const URL_ATTRS = new Set(['href', 'src', 'poster', 'action', 'formaction', 'data', 'xlink:href']);
/** 內建指令不會帶選項進來，選單可以略過它們。 */
const PLAIN = new Set('scene cast look actor show hide layout theme advance restart mount dialog emote effect bgm ambient sfx audio playlist'.split(' '));
/** 可以綁的位置：$名稱、$人物.名字、$清單[_i].數量、_暫存。 */
const PLACE = /^([$_])([\p{ID_Start}_][\p{ID_Continue}]*)((?:\.[\p{ID_Start}_][\p{ID_Continue}]*|\[[^[\]]*\])*)$/u;
const FIELD = /^(input|textarea|number|range|check|radio|select|cycle)\s+([$_](?:[^\s[]|\[[^\]]*\])*)(?:\s+(.*))?$/s;
/** 名字=值。名字裡有空白就加引號："頭等艙 靠窗"=1 */
const NAMED = /^(?:([\p{L}_][\p{L}\p{N}_-]*)|(["'])(.*?)\2)=(?!=)(.+)$/su;
/** 輸入框自己的設定，不是選項。 */
const FIELD_WORDS = new Set(['label', 'enter', 'text', 'value', 'once']);
/** @while 最多轉幾圈。 */
const WHILE_LIMIT = 10000;
const NEWLINE = 'o.w("\\n");';
const BREAK = 'o.w("<br>");';
const str = (value) => JSON.stringify(typeof value === 'string' ? unshield(value) : value);

// ---------------------------------------------------------------------------
// 產生程式碼
// ---------------------------------------------------------------------------

/** 每次算結果都可能不同的寫法。 */
const RANDOM = /\b(?:chance|random|randomFloat|either|pick|pluck|shuffle|Math\s*\.\s*random)\s*\(/;

class Generator {
  /** partial：只編其中幾行來找錯，標籤沒關是正常的。 */
  constructor(passage, nodes, partial = false) {
    this.passage = passage;
    /** 選項和擲骰子的代號用它開頭。資料裡的文字名稱很長，另外有一個短的。 */
    this.id = passage.id ?? passage.name;
    this.partial = partial;
    this.flow = this.newFlow();
    this.assets = []; // 內文用到的圖片與影片
    this.vars = new Map(); // 用到的狀態 → 第一次出現的行號
    this.uses = new Map(); // 用到的狀態 → 出現幾次
    this.wrote = []; // 寫了哪些狀態、看起來是什麼型別
    this.links = [];
    this.leaves = false; // 有沒有路可以走去別段，包括 @return 和要執行才知道的 {…}
    this.lives = [];
    this.reveals = []; // 點開才算的內容
    this.opens = []; // 還沒收尾的 {reveal}
    this.timers = [];
    this.calls = [];
    this.slots = []; // {slot 名稱}：[{ name, line }]
    this.swaps = []; // @replace 名稱
    this.memories = []; // @remember、@forget 的名字
    this.reads = []; // 讀了哪些 _名稱
    this.sets = new Set(['args']); // 哪些 _名稱 設過、傳進來過
    this.turns = []; // 要跑起來才知道去哪一段的連結
    this.prints = []; // 當劇本印的運算式
    this.speakers = []; // [人名] 台詞
    this.clicks = []; // @click 的名字
    this.effects = []; // {fx 名稱}
    this.bare = []; // 忘了加大括號的 $名稱
    this.notes = []; // 沒有錯，但八成不是作者要的
    this.acts = new Map(); // 文字節點 → 裡面點下去會執行程式的連結
    this.actIds = new Map();
    this.asks = false; // 有沒有輸入框（或可能帶進輸入框）
    this.loops = 0;
    this.rounds = []; // 目前在哪幾層迴圈裡：{ node, k }
    this.wall = null; // @break 跨不過去的那一層；'loop' 表示可以用
    this.rolls = 0;
    this.includes = 0;
    this.inMenu = false;
    this.inLive = false;
    /** 標了 [面板] 的段落會一直重畫，只能顯示；選項底下的內容除外。 */
    this.board = boardOf(passage.tags)?.kind === 'panel';
    this.showing = this.board;
    this.here = null;
    this.temps = new Set(['args']); // 這一段自己設過的 _名稱
    this.choices = [];
    const labels = new Map();
    const holes = new Set();
    for (const { node, loops } of walk(nodes)) {
      if (node.type === 'choice') {
        // 用選項文字當代號，而不是第幾個：改版時在前面插入新選項，用過的一次性選項才不會認錯。
        // 翻成別的語言時也用原文，換語言才不會認錯。
        const key = node.name ?? node.was ?? node.label;
        const name = sameWords(key);
        const seen = labels.get(name) ?? 0;
        labels.set(name, seen + 1);
        this.choices.push({ node, key, loops, id: `${this.id}#${name}${seen ? `~${seen + 1}` : ''}` });
      }
      if (node.type === 'text') for (const { text } of node.lines) for (const { source = '' } of tokenize(text)) if (/^\+\s/.test(source)) holes.add(source.slice(1).trim());
      if (node.type === 'js') for (const name of tempsIn(node.code)) this.temps.add(name);
      if (node.type === 'args') for (const { name } of node.params) this.temps.add(name);
    }
    for (const choice of this.choices) choice.hole = holes.has(choice.key);
    this.holes = new Map(); // {+ 名稱} 出現過幾次
  }

  /**
   * 這個選項或連結在迴圈裡，又用到迴圈裡才設的 _變數：印的時候把當下的值留一份，
   * 不然等玩家按的時候，每一個都會變成最後一圈的值。回傳要留哪些名稱。
   */
  caught(node) {
    if (!this.rounds.length || this.inLive) return [];
    const sets = this.setsInLoop();
    if (!sets.length) return [];
    const text = JSON.stringify(node, (key, value) => (key === 'sets' ? undefined : value));
    return sets.filter((name) => new RegExp(`(?<![\\p{ID_Continue}$.])_${name}(?![\\p{ID_Continue}$])`, 'u').test(text));
  }

  /** 最外面那層迴圈每一圈都會設的 _變數。選項底下設的不算：那是按了才設，要看得到前一次按的結果。 */
  setsInLoop() {
    const { node: outer } = this.rounds[0];
    const inside = new Set([...walk(outer.nodes)].filter(({ node }) => node.type === 'choice').flatMap(({ node }) => [...walk(node.nodes)].map((one) => one.node)));
    return (outer.sets ??= [...new Set([...walk(outer.nodes)].flatMap(({ node }) => (node.type === 'js' && !inside.has(node) ? tempsIn(node.code) : [])))]);
  }

  /** 留值用的記號。@ 開頭，才不會被當成作者的 _變數 帶進 @include。 */
  catchKey(id) {
    return `"@留:"+${this.keyed(id)}`;
  }

  /** 印選項的地方：把 caught() 說的那幾個留下來。 */
  keep(id, names) {
    return names.length ? `o.keep(${this.catchKey(id)},{${names.map((name) => `${str(name)}:T.${name}`)}});` : '';
  }

  get indexes() {
    return this.rounds.map(({ k }) => k);
  }

  fail(message, line) {
    throw new CompileError(message, this.passage.file, line);
  }

  newFlow(holder) {
    return new HtmlFlow((message, line) => this.fail(message, line), holder);
  }

  /** 另外算一份標籤有沒有關。給不接在內文裡的部分用：選項的結果、即時區塊。 */
  isolated(where, holder, run) {
    const outer = this.flow;
    this.flow = this.newFlow(holder);
    const code = run();
    if (!this.partial) this.flow.settle(where);
    this.flow = outer;
    return code;
  }

  /** @live、@after 的外框要用什麼標籤。<table> 裡放 <div> 會被瀏覽器丟到外面。 */
  holder(node) {
    if (this.flow.stack.some((item) => item.name === 'svg')) return 'g';
    const { name } = this.flow.container;
    if (name === 'table') return 'tbody';
    if (['thead', 'tbody', 'tfoot', 'tr', 'colgroup', 'select', 'optgroup', 'datalist'].includes(name)) {
      this.fail(`@${node.type} 不能直接放在 <${name}> 裡面，瀏覽器會把它丟到外面。請把整個 <${name === 'select' || name === 'optgroup' ? 'select' : 'table'}> 放進 @${node.type}。`, node.line);
    }
    return 'div';
  }

  noting(line) {
    return {
      add: (name) => {
        this.uses.set(name, (this.uses.get(name) ?? 0) + 1);
        if (!this.vars.has(name)) this.vars.set(name, line);
      },
      temp: (name) => void this.reads.push({ name, line }),
    };
  }

  /** 記下這段程式寫了哪些狀態。 */
  written(code, line) {
    for (const { name, kind, at } of writesIn(code)) this.wrote.push({ name, kind, line: line + lineBreaks(code, at), code: code.slice(at).split('\n')[0].trim() });
  }

  expr(code, line, scope, what = '表達式') {
    const out = rewrite(code, scope, this.noting(line)).trim();
    if (!out) this.fail(`${what}是空的。`, line);
    this.syntax(`return (${out}\n)`, code, line);
    return `(${out})`;
  }

  condition(code, line, scope) {
    if (/(?<![=!<>])=(?![=>])/.test(blank(rewrite(code, scope, new Set())))) {
      this.fail(`條件「${code}」裡的 = 是「寫入」。要比較請用 == 或 is。`, line);
    }
    return this.expr(code, line, scope, '條件');
  }

  syntax(code, original, line) {
    const problem = syntaxError(code);
    if (problem) this.fail(`看不懂「${original.trim()}」：${problem}`, line);
  }

  /**
   * 內文進場時跑一次，選單則會一直重算。條件或清單裡有擲骰子時，只擲進場那一次，
   * 選單沿用結果；不然會出現「有人敲門」的文字，卻沒有「開門」的選項。
   */
  settled(code, expression, node, owner = node) {
    if (this.inLive || !this.listed(owner) || !RANDOM.test(blank(code))) return expression;
    node.roll ??= this.rolls++;
    const key = [str(`?${this.id}#${node.roll}`), ...this.indexes.map((k) => `":"+${k}`)].join('+');
    return this.inMenu ? `(T[${key}]??${expression})` : `(T[${key}]=${expression})`;
  }

  /** 這個 @if 或 @for 會不會影響選單。迴圈裡的 @break 也算：選單要在同一圈停下來。 */
  listed(node) {
    return hasMenu(node) || mayMenu(node) || (this.rounds.length > 0 && hasBreak(node));
  }

  /** 每個 @include 的記號；在迴圈裡時，每一圈各算一個。內文和選單用同一個。 */
  includeKey(node) {
    node.key ??= `@${this.includes++}`;
    return [str(node.key), ...this.indexes.map((k) => `":"+${k}`)].join('+');
  }

  /** 跳轉目標：一般文字就是段落名稱；{…} 則當成表達式。 */
  target(text, line, scope, kind = 'go') {
    const dynamic = /^\{(.+)\}$/s.exec(text);
    if (kind === 'go') this.leaves = true;
    if (dynamic) {
      if (kind === 'go') this.turns.push({ line });
      return this.expr(dynamic[1], line, scope);
    }
    this.refer(text, line, kind);
    return str(text);
  }

  /** 記下「這一行連到哪一段」，給 kitan check 對。@include 在內文和選單各走一遍，只記一次。 */
  refer(target, line, kind = 'go') {
    if (target === '@return' || target === '@back' || target === '@close') return;
    const dialog = dialogOf(target);
    if (dialog !== null) [target, kind] = [dialog, 'dialog'];
    if (!this.links.some((link) => link.target === target && link.line === line && link.kind === kind)) this.links.push({ target, line, kind });
  }

  // ---- body ---------------------------------------------------------------

  body(nodes, scope) {
    return nodes.map((node) => this.bodyNode(node, scope)).join('');
  }

  bodyNode(node, scope) {
    const at = `o.line=${node.line};`;
    this.here = node;
    if (this.showing) this.onlyShows(node);
    switch (node.type) {
      case 'text':
        return this.paragraph(node, scope);
      case 'raw':
        return `${at}o.w(${str(`<pre class="m-raw"><code>${escapeHtml(node.text)}</code></pre>`)});`;
      case 'js': {
        const code = rewrite(node.code, scope, this.noting(node.line), !node.plain);
        this.syntax(code, node.code, node.line);
        this.written(node.code, node.line);
        // 等號左邊寫到的都算設過，[_a, _b] = … 也是
        for (const part of node.code.split(/(?<![=!<>])=(?![=>])|\bto\s/).slice(0, -1)) for (const [, name] of part.matchAll(/(?<![\p{ID_Continue}$.])_([\p{ID_Start}][\p{ID_Continue}]*)/gu)) this.sets.add(name);
        return `${at}${code}\n;`;
      }
      case 'if':
        return at + this.bodyIf(node, scope);
      case 'for':
      case 'while': {
        const base = this.flow.stack;
        this.flow.stack = [...base];
        const inside = (inner) => this.body(node.nodes, inner);
        const code = node.type === 'for' ? this.loop(node, scope, inside) : this.whileLoop(node, scope, inside);
        if (!this.partial) this.flow.settle(` @${node.type} 的一圈結束`, base);
        this.flow.stack = base.filter((item) => this.flow.stack.includes(item));
        return at + code;
      }
      case 'break':
      case 'continue':
        if (this.wall !== 'loop' && !this.partial) {
          this.fail(this.wall ? `@${node.type} 不能跨過 ${this.wall}。` : `@${node.type} 只能寫在 @for 或 @while 裡面。`, node.line);
        }
        return `${node.type};`;
      case 'goto':
        return `${at}return o.goto(${this.target(node.target, node.line, scope)});`;
      case 'include':
        this.asks = true;
        return `${at}o.include(${this.target(node.target, node.line, scope, 'include')},${this.includeKey(node)},${given(scope)});if(o.dest)return;`;
      case 'kitan':
        this.asks = this.leaves = true;
        this.prints.push({ code: node.code, line: node.line });
        return `${at}o.kitan(${this.expr(node.code, node.line, scope)},${this.includeKey(node)},${given(scope)});if(o.dest)return;`;
      case 'after':
        return this.after(node, scope);
      case 'live': {
        const tag = this.holder(node);
        const was = this.inLive;
        this.inLive = true;
        const code = this.walled('@live', () => this.isolated(' @live 結束', tag, () => this.body(node.nodes, [])));
        this.inLive = was;
        return `${at}o.live(${this.live(code, scope, node.line, tag)});`;
      }
      case 'timer':
        return at + this.timer(node, scope);
      case 'remember': {
        this.memories.push({ name: node.name, line: node.line });
        const value = this.expr(node.code, node.line, scope);
        return `${at}o.remember(${str(node.name)},${node.op === '=' ? value : `H.recall(${str(node.name)},0)${node.op[0]}${value}`});`;
      }
      case 'forget':
        this.memories.push({ name: node.name, line: node.line, gone: true });
        return `${at}o.forget(${node.name === 'all' ? 'null' : str(node.name)});`;
      case 'stop':
        return `${at}o.stop(${node.label ? this.words(node.label, node.line, scope) : 'null'});`;
      case 'slot': {
        if (this.inLive) this.fail('@slot 不能放在 @live 裡面：那一塊會一直重畫，換過的地方留不住。', node.line);
        const tag = this.holder(node);
        this.slots.push({ name: node.name, line: node.line });
        const inner = this.isolated(' @slot 結束', tag, () => this.body(node.nodes, scope));
        return `${at}o.slot(${this.words(node.name, node.line, scope)},${str(tag)});${inner}o.w('</${tag}>');`;
      }
      case 'swap': {
        this.swaps.push({ name: node.name, line: node.line });
        const name = this.words(node.name, node.line, scope);
        if (node.how === 'remove') return `${at}o.swap("remove",${name});`;
        const inner = this.walled(`@${node.how}`, () => this.isolated(` @${node.how} 結束`, null, () => this.body(node.nodes, scope)));
        return `${at}o.swap(${str(node.how)},${name},()=>{${inner}});if(o.dest)return;`;
      }
      case 'args':
        if (!isWidget(this.passage.tags)) this.fail('@args 只能寫在標了 [元件] 的段落裡。', node.line);
        if (node !== this.first && !this.partial) this.fail('@args 要寫在元件的最前面。', node.line);
        return '';
      case 'content':
        if (!isWidget(this.passage.tags)) this.fail('@content 只能寫在標了 [元件] 的段落裡。', node.line);
        return `${at}o.content();if(o.dest)return;`;
      case 'call':
        return at + this.call(node, scope);
      case 'choice': // 選項本身只屬於 menu，這裡只留值
        return this.keep(this.choices.find((one) => one.node === node).id, this.caught(node));
      default:
        return ''; // group 只屬於 menu
    }
  }

  /** 面板會一直重畫，裡面直接寫的東西只能顯示。 */
  onlyShows(node) {
    const instead = '要做這件事，請放在選項底下，或寫在標了 [頁首] 的段落。';
    const { type, line } = node;
    if (type === 'js') {
      const [write] = writesIn(node.code);
      if (write) this.fail(`面板會一直重畫，不能在這裡改「$${write.name}」。${instead}`, line);
    } else if (type === 'goto') this.fail('面板不能自己換段落。請寫成選項（+ 文字 -> 段落）或連結（[[文字->段落]]）。', line);
    else if (type === 'remember' || type === 'forget') this.fail(`面板會一直重畫，不能在這裡寫 @${type}。${instead}`, line);
    else if (type === 'timer' || type === 'stop' || type === 'swap') this.fail(`面板會一直重畫，不能在這裡寫 @${type === 'timer' ? (node.every ? 'every' : 'timer') : (node.how ?? type)}。${instead}`, line);
    else if (type === 'slot') this.fail('面板會一直重畫，@slot 換過的地方留不住。請用 @if。', line);
    else if (type === 'call' && PLAIN.has(node.name) && node.name !== 'mount') this.fail(`面板會一直重畫，不能在這裡寫 @${node.name}。${instead}`, line);
  }

  /** 內容會變成另一個函式：@break 跳不出去。 */
  walled(name, run) {
    const { wall } = this;
    this.wall = wall ? name : null;
    const code = run();
    this.wall = wall;
    return code;
  }

  timer(node, scope) {
    const name = node.every ? '@every' : '@timer';
    if (this.board) this.fail(`面板裡不能用 ${name}，請寫在段落或視窗裡。`, node.line);
    if (scope.length) this.fail(`${name} 不能放在 @for 裡面。`, node.line);
    if (this.inLive) this.fail(`${name} 不能放在 @live 裡面，那裡只能顯示，不能改東西。`, node.line);
    const { rounds } = this;
    this.rounds = [];
    const code = this.walled(name, () => this.isolated(` ${name} 結束`, null, () => this.body(node.nodes, [])));
    this.rounds = rounds;
    this.timers.push(code);
    return `o.timer(${node.ms},${node.every},${this.timers.length - 1},${node.label ? this.words(node.label, node.line, scope) : 'null'});`;
  }

  /** 各條路打開、關掉的標籤可能不同，走完要併起來。 */
  bodyIf(node, scope) {
    const base = this.flow.stack;
    const ends = [];
    const code = this.branches(node, scope, (nodes) => {
      this.flow.stack = [...base];
      const inner = this.body(nodes, scope);
      ends.push(this.flow.stack);
      return inner;
    });
    if (node.branches.at(-1).test !== null) ends.push(base);
    this.flow.merge(base, ends);
    return code;
  }

  after(node, scope) {
    const early = [...walk(node.nodes)].find(({ node: inner }) => ['js', 'goto', 'swap'].includes(inner.type));
    if (early) this.notes.push({ line: early.node.line, text: '@after 只是讓文字晚一點出現，裡面改數值、換段落的指令會馬上執行。要時間到了才做，請改用 @timer。' });
    const tag = this.holder(node);
    const inner = this.isolated(' @after 結束', tag, () => this.body(node.nodes, scope));
    return `o.line=${node.line};o.w('<${tag} class="m-after" style="--m-delay:${node.ms}ms">');${inner}o.w('</${tag}>');`;
  }

  live(code, scope, line, tag) {
    if (scope.length) this.fail('即時區塊不能放在 @for 裡面；請把 @for 搬進 @live。', line);
    this.lives.push(`o.line=${line};${code}`);
    return `${str(this.passage.name)},${this.lives.length - 1},${str(tag)}`;
  }

  call(node, scope) {
    const { args, named, plain } = this.params(node.rest, node.line, scope);
    this.calls.push({ name: node.name, args: plain, named: named.map(([name]) => name), given: named.plain, block: Boolean(node.nodes), live: this.inLive, line: node.line });
    if (node.name === 'dialog' && plain[0] && plain[0] !== 'close' && !/^[{$_]/.test(plain[0])) this.refer(plain[0], node.line, 'dialog');
    if (['audio', 'playlist', 'bgm', 'ambient'].includes(node.name)) {
      const to = named.find(([name]) => name === 'goto')?.[1];
      if (to?.startsWith('"')) this.refer(JSON.parse(to), node.line);
    }
    const given = `${str(node.name)},[${args}],{${named.map(([name, value]) => `${str(name)}:${value}`)}}`;
    if (PLAIN.has(node.name)) return `o.call(${given});if(o.dest)return;`;
    this.asks = true;
    let content = '';
    if (node.nodes) {
      // 內容會放進外掛自己印的標籤裡，那是什麼標籤這裡看不到；已經在 <table> 之類的裡面時，照樣不分段。
      const { container } = this.flow;
      const inner = this.walled(`@${node.name}`, () => this.isolated(` @/${node.name} `, container.solid ? container.name : null, () => this.body(node.nodes, scope)));
      content = `,()=>{${inner}}`;
    }
    return `o.call(${given},${this.includeKey(node)}${content});if(o.dest)return;`;
  }

  /** 指令後面的參數：照順序的、名字=值 的。plain 是給檢查工具看的，去掉引號。 */
  params(rest, line, scope) {
    const args = [];
    const named = [];
    named.plain = {}; // 直接寫在那裡的值，給檢查工具看
    const plain = [];
    for (const token of tokens(rest)) {
      const pair = NAMED.exec(token);
      if (pair) {
        named.push([pair[1] ?? pair[3], this.value(pair[4], line, scope)]);
        named.plain[pair[1] ?? pair[3]] = pair[4].replace(/^(["'])(.*)\1$/s, '$2');
      }
      else {
        args.push(this.value(token, line, scope));
        plain.push(token.replace(/^(["'])(.*)\1$/s, '$2'));
      }
    }
    return { args, named, plain };
  }

  /** 一個參數。{…} 和單獨的 $名稱 是表達式，其他照字面。_名稱 要在這一段設過才算，不然可能是檔名。 */
  value(token, line, scope) {
    if (/^\{.*\}$/s.test(token)) return this.expr(token.slice(1, -1), line, scope);
    if (/^(["']).*\1$/s.test(token)) return str(token.slice(1, -1));
    if (/^(true|false|null|-?\d+(\.\d+)?)$/.test(token)) return token;
    const place = PLACE.exec(token);
    if (place && (place[1] === '$' || scope.includes(`_${place[2]}`) || this.temps.has(place[2]))) return this.expr(token, line, scope);
    return str(token);
  }

  /** 夾著 {…} 的一般文字 → 字串。給 {slot 列{_i}} 這種名稱用。 */
  words(text, line, scope) {
    const parts = [];
    for (let i = 0; i < text.length; ) {
      const open = text.indexOf('{', i);
      const end = open < 0 ? -1 : matchBrace(text, open);
      if (end < 0) {
        parts.push(str(text.slice(i)));
        break;
      }
      if (open > i) parts.push(str(text.slice(i, open)));
      parts.push(this.expr(text.slice(open + 1, end), line, scope));
      i = end + 1;
    }
    return parts.length === 1 ? parts[0] : `""+${parts.join('+')}`;
  }

  branches(node, scope, emit) {
    const pick = node.on ? `$s${this.loops++}` : null;
    const tests = ({ test, line }) =>
      pick
        ? tokens(test).map((token) => `${pick}===${this.value(token.replace(/(?<=.),$/, ''), line, scope)}`).join('||')
        : `!!${this.condition(test, line, scope)}`;
    const code = node.branches
      .map((branch, i) => {
        const { test, line, nodes } = branch;
        const head = test === null ? '' : `if(${pick ? tests(branch) : this.settled(test, tests(branch), branch, node)})`;
        void line;
        return `${i ? 'else ' : ''}${head}{${emit(nodes)}}`;
      })
      .join('');
    if (!pick) return code;
    const only = node.branches[0].test === null ? 'if(true)' : ''; // 只有 @default
    return `{const ${pick}=${this.settled(node.on, this.expr(node.on, node.line, scope), node)};${only}${code}}`;
  }

  /** 在迴圈裡面產生程式碼。 */
  round(node, k, emit) {
    const { wall } = this;
    this.rounds.push({ node, k });
    this.wall = 'loop';
    const code = emit();
    this.wall = wall;
    this.rounds.pop();
    return code;
  }

  loop(node, scope, emit) {
    const k = `$k${this.loops++}`;
    const inner = [...scope, node.item, ...(node.index ? [node.index] : [])];
    const list = this.settled(node.list, this.expr(node.list, node.line, scope, '清單'), node);
    const index = node.index ? `const ${node.index}=${k};` : '';
    // 每一圈各有一個序號：選項的內容是之後才跑的，共用一個的話會全部變成最後一圈
    return `{let ${k}n=0;for(const ${node.item} of E.iterate(${list})){const ${k}=${k}n++;${index}${this.round(node, k, () => emit(inner))}}}`;
  }

  whileLoop(node, scope, emit) {
    const k = `$k${this.loops++}`;
    const test = this.condition(node.test, node.line, scope);
    return `for(let ${k}=0;${test};${k}++){if(${k}>=${WHILE_LIMIT})o.endless(${node.line},${WHILE_LIMIT});${this.round(node, k, () => emit(scope))}}`;
  }

  // ---- menu ---------------------------------------------------------------

  menu(nodes, scope) {
    return nodes.map((node) => this.menuNode(node, scope)).join('');
  }

  menuNode(node, scope) {
    const inner = (list) => this.menu(list, scope);
    /** 裡面只有外掛指令時，要真的用到了元件才去算條件和清單，免得白跑一遍作者的函式。 */
    const wrap = (code) => (hasMenu(node) || !mayMenu(node) ? code : `if(m.ran(${callKeys(node)})){${code}}`);
    switch (node.type) {
      case 'choice':
        return this.choice(node, scope);
      case 'group':
        return `m.group(${str(node.name)});`;
      case 'include':
        return `m.include(${this.target(node.target, node.line, scope, 'include')},${this.includeKey(node)});`;
      case 'text':
        return this.menuActs(node, scope) + this.printed([node]);
      case 'kitan':
        return this.printed([node]);
      case 'break':
      case 'continue':
        return `${node.type};`;
      case 'content':
        return 'm.content();';
      case 'if':
        return this.listed(node) ? wrap(`m.line=${node.line};${this.branches(node, scope, inner)}`) : '';
      case 'for':
        return hasMenu(node) || mayMenu(node) ? wrap(`m.line=${node.line};${this.loop(node, scope, (more) => this.menu(node.nodes, more))}`) : '';
      case 'while':
        if (hasMenu(node, ['choice', 'group', 'text'])) this.fail('選項和點下去才執行的連結不能放在 @while 裡面，請改用 @for。', node.line);
        return this.printed(node.nodes);
      case 'slot':
        return inner(node.nodes);
      case 'live': {
        const was = this.inLive;
        this.inLive = true;
        const code = this.walled('@live', () => inner(node.nodes));
        this.inLive = was;
        return code;
      }
      case 'call': {
        if (PLAIN.has(node.name)) return '';
        const content = node.nodes ? this.walled(`@${node.name}`, () => inner(node.nodes)) : '';
        return `m.call(${str(node.name)},${this.includeKey(node)}${content ? `,()=>{${content}},${this.inLive}` : ''});`;
      }
      case 'after':
      case 'timer':
      case 'swap': {
        const choice = [...walk(node.nodes)].find(({ node: one }) => one.type === 'choice' || one.type === 'group');
        const name = node.type === 'timer' ? (node.every ? 'every' : 'timer') : (node.how ?? node.type);
        if (choice) this.fail(`選項不能放在 @${name} 裡面。`, choice.node.line);
        return this.later(node.nodes, scope);
      }
      default:
        return '';
    }
  }

  /** [[文字->段落][程式]]：選單裡放一份「點下去要做什麼」，畫面上的連結靠代號找到它。 */
  menuActs(node, scope) {
    return (this.acts.get(node) ?? [])
      .map(({ id, target, code, line, rounds, names }) => {
        if (rounds.length !== this.rounds.length) return '';
        const to = target.startsWith('{') ? 'null' : str(target);
        const { showing } = this;
        this.showing = false;
        const run = this.inlineCode(code, line, scope);
        this.showing = showing;
        return `m.line=${line};m.act(${this.keyed(id)},${to},(E,S,T,H,o)=>{${names.length ? `T=E.kept(T,${this.catchKey(id)});` : ''}const {${HELPERS}}=H;o.line=${line};${run}\n;return o.goto(${this.target(target, line, scope)});});`;
      })
      .join('');
  }

  /** 選項的結果、計時的內容：印出來之後，裡面的元件、@include 帶來的選項，還有帶程式的連結都要能用。 */
  later(nodes, scope) {
    return this.printed(nodes) + this.laterActs(nodes, scope);
  }

  /** 真的印出來過的元件和 @include，才列出它們的選項。不必重算條件，看有沒有留下它的 _變數 就知道。 */
  printed(nodes) {
    const keys = [...walk(nodes)].flatMap(({ node }) => (node.type === 'include' ? [node] : spots(node))).map((spot) => this.includeKey(spot));
    return keys.length ? `m.printed(${keys});` : '';
  }

  /** 還沒印出來的文字裡的連結。條件不用管，印出來了才點得到；算不出來就跳過。 */
  laterActs(nodes, scope) {
    const collect = (list, names) =>
      list
        .map((node) => {
          if (node.type === 'text') return this.menuActs(node, names);
          if (node.branches) return node.branches.map((branch) => collect(branch.nodes, names)).join('');
          if (!node.nodes || node.type === 'while') return '';
          if (node.type !== 'for') return collect(node.nodes, names);
          return hasMenu(node) ? this.loop(node, names, (more) => collect(node.nodes, more)) : '';
        })
        .join('');
    const code = collect(nodes, scope);
    return code ? `m.quietly(()=>{${code}});` : '';
  }

  inlineCode(code, line, scope) {
    const out = rewrite(code, scope, this.noting(line));
    this.syntax(out, code, line);
    return out;
  }

  /** 代號加上「第幾圈」，迴圈裡的每一個才分得開。 */
  keyed(id, depth = this.rounds.length) {
    return [str(id), ...this.indexes.slice(0, depth).map((k) => `":"+${k}`)].join('+');
  }

  choice(node, scope) {
    const { id, hole } = this.choices.find((one) => one.node === node);
    const names = this.caught(node);
    const kept = names.length ? `T=E.kept(T,${this.catchKey(id)});` : '';
    const html = ({ text, line }) => `m.html(o=>{${this.inline(text, line, scope)}})`;
    const needs = node.needs.map(
      ({ test, reason, line }) => `{ok:!!${this.condition(test, line, scope)},reason:${html({ text: reason, line })}}`,
    );
    const helpers = `const {${HELPERS}}=H;`;
    const { inMenu, inLive, showing } = this;
    const last = node.nodes.at(-1);
    const jump = last?.type === 'goto' && (last.target === '@back' || last.target === '@close') ? last.target : null;
    if (jump === '@back' && node.nodes.length > 1) this.fail('-> @back 會整步退回去，這個選項底下寫的其他事都不會留下來。請單獨寫。', last.line);
    if (jump === '@back' && node.costs.length) this.fail('-> @back 會整步退回去，@cost 扣掉的也會退回來。請把 @cost 拿掉。', last.line);
    // 只是關視窗的不算一步；有代價、只能選一次的就要算
    const alone = jump !== null && node.nodes.length === 1 && (jump === '@back' || (!node.once && !node.costs.length));
    this.inMenu = this.inLive = this.showing = false; // 選項的內容是按下去才跑一次，算內文
    const run = alone ? '' : this.walled('選項', () => this.isolated('選項的內容結束', null, () => this.body(node.nodes, scope)));
    Object.assign(this, { inMenu, inLive, showing });
    // 迴圈裡的一次性選項用「哪一樣東西」來認，不是第幾圈：清單前面多一樣、少一樣都不會認錯
    const once = node.once && this.rounds.length ? [str(id), ...this.rounds.map(({ node: round, k }) => (round.type === 'for' ? `E.mark(${round.item},${k})` : k))].join('+":"+') : node.once;
    if (node.click) this.clicks.push({ name: node.click.at, line: node.click.line });
    const click = node.click ? `click:{at:${this.words(node.click.at, node.click.line, scope)},only:${node.click.only}},` : '';
    const add = (
      `m.line=${node.line};m.add({id:${this.keyed(id)},line:${node.line},once:${once},${last?.type === 'goto' && !last.target.startsWith('{') ? `to:${str(last.target)},` : ''}${hole ? 'hole:true,' : ''}${alone ? `jump:${str(jump)},` : ''}${node.quiet ? 'quiet:true,' : ''}${click}label:${html({ text: node.label, line: node.line })},` +
      `hint:${node.hint ? html(node.hint) : 'null'},needs:[${needs}],cost:${this.cost(node.costs, scope)},` +
      `run(E,S,T,H,o){${kept}${helpers}{${run}}}});${this.later(node.nodes, scope)}`
    );
    return kept ? `(T=>{${add}})(E.kept(T,${this.catchKey(id)}));` : add;
  }

  /** {+ 名稱}：同一段裡叫這個名字的選項，按鈕放在這裡。 */
  hole(name, line, scope) {
    const named = this.choices.filter((one) => one.key === name);
    if (!named.length) {
      if (this.partial) return '';
      const others = [...new Set(this.choices.map((one) => one.key))];
      this.fail(`{+ ${name}} 找不到同一段裡叫「${name}」的選項。${others.length ? `這一段有：${others.join('、')}。` : '這一段一個選項都沒有。'}要寫跟選項一樣的字，或在選項底下用 @id 取個名字。`, line);
    }
    const fits = named.filter((one) => one.loops.every((loop, i) => this.rounds[i]?.node === loop));
    if (!fits.length) this.fail(`{+ ${name}} 寫在迴圈外面，叫「${name}」的選項卻在 @for 裡面，分不出是哪一圈的。請把它們放在同一個 @for 裡。`, line);
    const nth = this.holes.get(name) ?? 0;
    this.holes.set(name, nth + 1);
    const { node, id, loops } = fits[Math.min(nth, fits.length - 1)];
    for (const open of this.opens) (open.holes ??= []).push(this.keyed(id, loops.length)); // 還沒點開時，按鈕也不要跑到選項區
    return `o.hole(${this.keyed(id, loops.length)},()=>{${this.inline(node.label, node.line, scope)}});`;
  }

  /** 輸入框要改哪裡 → ["S","人物","名字"]。 */
  place(text, line, scope, kind) {
    const match = PLACE.exec(text);
    if (!match) this.fail(`輸入框要綁 $名稱 或 _名稱，看不懂「${text}」。`, line);
    const [, mark, name, rest] = match;
    if (mark === '_' && this.board) this.fail('面板會一直重畫，_變數 留不住。面板裡的輸入框要綁 $名稱。', line);
    if (mark === '_' && scope.includes(`_${name}`)) this.fail(`輸入框不能綁迴圈變數「_${name}」，改了也不會寫回清單。請寫成 $清單[_序號].名稱。`, line);
    if (mark === '_') this.sets.add(name);
    const path = [...rest.matchAll(/\.([^.[]+)|\[([^\]]*)\]/g)].map(([, key, code]) => (key ? str(key) : this.expr(code, line, scope)));
    if (mark === '$') {
      this.noting(line).add(name);
      this.wrote.push({ name, kind: !rest ? kind : rest.startsWith('.') ? 'object' : '?', line, code: text, read: true });
    }
    return `[${[str(mark === '$' ? 'S' : 'T'), str(name), ...path]}]`;
  }

  /** {input $名字 …}、{select $房間 of $空房} 之類。 */
  field(kind, place, rest, line, scope) {
    this.asks = true;
    const all = tokens(rest);
    let of = 'null';
    let words = all;
    if (all[0] === 'of') {
      const stop = all.findIndex((token, i) => i > 1 && /^[\p{L}_-]+=(?!=)/u.test(token));
      const list = all.slice(1, stop < 0 ? undefined : stop).join(' ');
      of = this.expr(list, line, scope, '選項清單');
      words = stop < 0 ? [] : all.slice(stop);
    }
    const { args, named } = this.params(words.join(' '), line, scope);
    const literal = (value) => (/^"/.test(value) ? 'string' : /^-?\d/.test(value) ? 'number' : /^(?:true|false)$/.test(value) ? 'boolean' : 'null');
    const guess = { input: 'string', textarea: 'string', number: 'number', range: 'number', check: args.length > 1 ? literal(args[1]) : 'boolean', radio: literal(args[0] ?? ''), select: 'null', cycle: 'null' }[kind];
    if (kind === 'radio' && !args.length) this.fail('{radio} 要寫選到時的值：{radio $職業 廚師}', line);
    if ((kind === 'select' || kind === 'cycle') && of === 'null' && !args.length && !named.length) this.fail(`{${kind}} 要有選項：{${kind} ${place} 甲 乙 丙}，或 {${kind} ${place} of 清單}`, line);
    const enter = named.find(([name]) => name === 'enter');
    if (enter && /^"/.test(enter[1])) this.refer(JSON.parse(enter[1]), line);
    let own = '';
    let attrs = named;
    if ((kind === 'select' || kind === 'cycle') && of === 'null') {
      const option = (name) => !FIELD_ATTRS.test(name) && !FIELD_WORDS.has(name);
      own = `,[${words.map((token) => NAMED.exec(token)).map((pair, i) => (!pair ? `[null,${this.value(words[i], line, scope)}]` : option(pair[1] ?? pair[3]) ? `[${str(pair[1] ?? pair[3])},${this.value(pair[4], line, scope)}]` : null)).filter(Boolean)}]`;
      attrs = named.filter(([name]) => !option(name));
    }
    return `o.field(${str(kind)},${this.place(place, line, scope, guess)},[${args}],{${attrs.map(([name, value]) => `${str(name)}:${value}`)}},${of}${own});`;
  }

  cost(costs, scope) {
    if (!costs.length) return 'null';
    const total = new Map(); // 同一項寫了兩次就加起來
    const add = (key, amount) => total.set(key, total.has(key) ? `${total.get(key)}+${amount}` : amount);
    for (const { text: whole, line } of costs) {
      for (const part of splitTop(whole, ',')) {
        const text = part.trim();
        const time = /^(?:(\d+)h)?(?:(\d+)m)?$/.exec(text);
        if (text && time) {
          add('time', String(Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0)));
          continue;
        }
        const change = /^\$([\p{ID_Continue}.]+)\s*([+-].+)$/su.exec(text);
        if (!change) this.fail(`看不懂代價「${text}」。寫法像 @cost 1h20m, $體力 -5, $金錢 -30`, line);
        this.noting(line).add(change[1].split('.')[0]);
        // 只會扣的不算寫過：名稱打錯時才看得出來
        if (change[2][0] === '+') this.wrote.push({ name: change[1].split('.')[0], kind: change[1].includes('.') ? 'object' : 'number', line, code: text, read: true });
        add(change[1], this.expr(change[2], line, scope));
      }
    }
    return `{${[...total].map(([key, amount]) => `${str(key)}:${amount}`)}}`;
  }

  // ---- 行內文字 -------------------------------------------------------------

  /**
   * 連續幾行文字。平常包成一個 <p>，換行變成 <br>；碰到 <div>、<table> 這類標籤時，
   * 由 HtmlFlow 決定哪裡要包、哪裡不能包。開頭是 [人名] 的行是台詞，自成一段。
   */
  paragraph(node, scope) {
    const { flow } = this;
    let code = '';
    let first = true;
    for (const item of [flow.root, ...flow.stack]) item.filled = item.tight = false;

    for (const { text, line } of blocks(wholeLines(node.lines))) {
      const say = SAY.exec(text);
      if (say && !flow.container.solid) {
        if (!say[1].includes('{')) this.speakers.push({ name: say[1].trim(), mood: say[2]?.trim() ?? null, line });
        code += `${this.endParagraph()}o.line=${line};o.say(${this.words(say[1], line, scope)},${say[2] ? this.words(say[2], line, scope) : 'null'},()=>{${this.inline(say[3], line, scope)}});`;
        first = true;
        continue;
      }
      const tokens = tokenize(text);
      if (tokens.unfinished) this.fail(`「${tokens.unfinished}」被當成 HTML 標籤，後面卻一直沒有 >。要印出小於符號本身，請寫 \\<。`, line);
      const media = onlyMedia(tokens);
      const wrapper = onlyOpening(tokens) && !flow.paragraph;
      const thisLine = {}; // 記號：在這一行打開的標籤，裡面的文字不分段
      const ifs = []; // 句子裡的 {if}、{fx}
      let gap = !first; // 上一行的換行還沒印
      let from = null; // 還沒印出來的文字從哪裡開始
      let started = false;
      first = false;
      const write = (start, end) => {
        code += this.inline(text.slice(start, end), line + lineBreaks(text, start), scope);
      };
      const flush = (end) => {
        if (from === null) return;
        if (!started && gap) code += NEWLINE;
        if (!started) gap = false;
        write(from, end);
        from = null;
        started = false;
      };

      for (const [k, token] of tokens.entries()) {
        const { type } = token;
        const at = line + lineBreaks(text, token.from);
        if (type === 'close' && flow.find(token.name)?.asleep) {
          flush(token.from); // 上一段結束時已經替它關好了
          flow.close(token);
          continue;
        }
        if (!ifs.length && (flow.isBlock(token) || (wrapper && type === 'open'))) {
          flush(token.from);
          code += this.endParagraph();
          if (gap) code += NEWLINE;
          gap = false;
          if (type === 'open') {
            write(token.from, token.to);
            const item = flow.open(token, at, text.slice(token.from, token.to), wrapper);
            if (item) item.opened = thisLine;
          } else if (flow.close(token) || token.name !== 'p') write(token.from, token.to);
          flow.container.filled = false;
          continue;
        }
        from ??= token.from;
        if (type === 'space' || type === 'comment') continue;
        if (!started) {
          started = true;
          const nested = hidesBlock(tokens, k);
          if (nested) code += this.endParagraph();
          const box = flow.container;
          if (box.opened === thisLine) box.tight = true;
          const loose = nested || (media && !box.auto); // 不包 <p>，也不用 <br> 接
          if (!loose && !box.auto && !box.solid && !box.tight) code += (gap ? NEWLINE : '') + this.startParagraph(scope);
          else if (gap) code += !loose && flow.breaks && box.filled ? BREAK : NEWLINE;
          if (!loose) flow.container.filled = true;
          gap = false;
        }
        if (type === 'open') flow.open(token, at, text.slice(token.from, token.to), media && !flow.paragraph);
        else if (type === 'close') flow.close(token);
        else if (type === 'code') this.follow(token.source, ifs);
      }
      if (started) flow.container.filled = true;
      flush(text.length);
    }
    return code + this.endParagraph();
  }

  /** 跟著句子裡的 {if} 走：每一條路都從同樣的標籤開始，走完併起來。 */
  follow(source, ifs) {
    const { flow } = this;
    const top = ifs.at(-1);
    if (PAIRED.test(source)) {
      ifs.push({ base: flow.stack, ends: [], isIf: source.startsWith('if'), hasElse: false });
      flow.stack = [...flow.stack];
    } else if (/^else\b|^elseif\b/.test(source) && top?.isIf) {
      top.ends.push(flow.stack);
      top.hasElse ||= source === 'else';
      flow.stack = [...top.base];
    } else if (PAIR_END.test(source) && top) {
      ifs.pop();
      if (!top.isIf) return;
      flow.merge(top.base, top.hasElse ? [...top.ends, flow.stack] : [...top.ends, flow.stack, top.base]);
    }
  }

  startParagraph(scope) {
    const { flow } = this;
    const asleep = flow.stack.filter((item) => item.asleep);
    for (const item of asleep) item.asleep = false;
    flow.stack = [...flow.stack.filter((item) => !asleep.includes(item)), { name: 'p', auto: true }, ...asleep];
    return `o.w("<p>");${asleep.map((item) => this.inline(item.source, item.line, scope)).join('')}`;
  }

  /** 關掉自動加的 <p>。裡面還沒關的 <b>、<span> 先關起來，下一段再接著開。 */
  endParagraph() {
    const { flow } = this;
    const at = flow.stack.findIndex((item) => item.auto);
    if (at < 0) return '';
    const inside = flow.stack.slice(at + 1);
    if (inside.some((item) => item.solid)) return ''; // <select> 之類的還沒關，這一段還沒完
    for (const item of inside) item.asleep = true;
    flow.stack = [...flow.stack.slice(0, at), ...inside];
    return `o.w(${str(`${inside.map((item) => `</${item.name}>`).reverse().join('')}</p>`)});`;
  }

  /** 一小段文字：處理 {…}、[[連結]]、*強調*，HTML 標籤原樣帶過。 */
  inline(source, line, scope) {
    const text = pictures(source);
    const code = [`o.line=${line};`];
    const stack = [];
    let buffer = '';
    const flush = () => {
      if (buffer) code.push(`o.w(${str(buffer)});`);
      buffer = '';
    };
    const marks = { '**': 'strong', '*': 'em', '~~': 's' };
    const openMarks = new Set();
    /** 目前在哪個 HTML 標籤裡：quote 是屬性值的引號，url 表示這個值要檢查網址。 */
    let tag = null;
    const endValue = () => {
      if (tag.url) {
        flush();
        code.push('o.url();');
      }
      if (tag.quote === ' ') buffer += '"';
      tag.quote = null;
      tag.url = false;
    };

    for (let i = 0; i < text.length; ) {
      const c = text[i];
      if (tag) {
        // 標籤原樣帶過，但屬性裡的 {表達式} 仍然有效。引號裡的 > 不算結束。
        if (c === '{') {
          const end = matchBrace(text, i);
          if (end < 0) this.fail('有 { 沒有對應的 }。', line);
          flush();
          code.push(`o.v(${this.expr(text.slice(i + 1, end), line + lineBreaks(text, i), scope)},true);`);
          i = end + 1;
          continue;
        }
        if (tag.quote === ' ' ? /[\s>]/.test(c) : tag.quote === c) {
          const quoted = tag.quote !== ' ';
          endValue();
          if (!quoted) continue;
        } else if (!tag.quote && c === '=' && /\sbind\s*$/i.test(text.slice(0, i))) {
          // <input bind="$名字">：換成畫面層認得的 data-input
          const quoted = /^=\s*(["'])(.*?)\1/s.exec(text.slice(i));
          const plain = quoted ?? /^=\s*()([^\s>]+)/.exec(text.slice(i));
          if (!plain) this.fail('bind= 後面要有 $名稱。', line);
          buffer = buffer.replace(/\s*bind\s*$/i, '');
          flush();
          const type = /\stype\s*=\s*["']?(\w+)/i.exec(text.slice(tag.from, find(text, i, '>')))?.[1].toLowerCase();
          const kind = type === 'checkbox' ? 'boolean' : type === 'number' || type === 'range' ? 'number' : 'string';
          code.push(`o.bind(${this.place(plain[2].trim(), line + lineBreaks(text, i), scope, kind)});`);
          i += plain[0].length;
          continue;
        } else if (!tag.quote && c === '=') {
          i = this.attribute(text, i, line, tag, (part) => (buffer += part));
          if (tag.url) {
            flush();
            code.push('o.from=o.html.length;');
          }
          continue;
        } else if (!tag.quote && c === '>') tag = null;
        if (c === '$') this.forgot(text, i, line);
        buffer += c;
        i++;
      } else if (c === '\\' && i + 1 < text.length) {
        buffer += text[i + 1];
        i += 2;
      } else if (skipRaw(text, i) > i) {
        const end = skipRaw(text, i);
        buffer += `<code>${escapeHtml(text.slice(i + 1, end - 1))}</code>`;
        i = end;
      } else if (c === '{') {
        const end = matchBrace(text, i);
        if (end < 0) this.fail('有 { 沒有對應的 }。要顯示大括號本身請寫 \\{。', line);
        flush();
        code.push(this.tag(text.slice(i + 1, end).trim(), line, scope, stack, code));
        if (this.opens.length) this.opens.at(-1).at ??= code.length;
        i = end + 1;
      } else if (text.startsWith('[[', i)) {
        const link = readLink(text, i);
        if (!link) this.fail(text.indexOf(']]', i) < 0 ? '連結 [[ 沒有對應的 ]]。' : '連結的寫法是 [[文字->段落]] 或 [[文字->段落][$名稱 = 值]]，這裡的括號對不起來。', line);
        flush();
        code.push(this.link(link, line, scope));
        i = link.end;
      } else if (/^<\/?[a-z]/i.test(text.slice(i, i + 3))) {
        tag = { name: /^<\/?([\w:-]+)/.exec(text.slice(i))[1].toLowerCase(), from: i, quote: null, url: false };
        buffer += c;
        i++;
      } else if (c === '*' || text.startsWith('~~', i)) {
        const mark = c === '~' ? '~~' : text.startsWith('**', i) ? '**' : '*';
        const closing = openMarks.has(mark);
        if (closing || hasMark(text, i + mark.length, mark)) {
          buffer += `<${closing ? '/' : ''}${marks[mark]}>`;
          if (closing) openMarks.delete(mark);
          else openMarks.add(mark);
        } else buffer += mark;
        i += mark.length;
      } else {
        if (c === '$') this.forgot(text, i, line);
        buffer += c;
        i++;
      }
    }
    if (tag) this.fail(`「<${tag.name}」被當成 HTML 標籤，後面卻一直沒有 >。要印出小於符號本身，請寫 \\<。`, line);
    flush();
    if (stack.length) this.fail(`{${stack.at(-1)}} 沒有對應的 {/${stack.at(-1).replace('else', 'if')}}。`, line);
    return code.join('');
  }

  /** 內文裡裸寫的 $名稱 會原樣印出來。先記著，由 kitan check 判斷是不是忘了加大括號。 */
  forgot(text, i, line) {
    const name = /^\$([\p{ID_Start}_][\p{ID_Continue}]*)/u.exec(text.slice(i))?.[1];
    if (name) this.bare.push({ name, line: line + lineBreaks(text, i) });
  }

  /**
   * {reveal 文字}內容{/reveal}：內容點開的時候才算，所以另外變成一個函式。
   * 那時候迴圈早就跑完了，用到的迴圈變數要跟著留下來。
   */
  revealed({ at, line, label, holes = [] }, code, scope) {
    const inside = code.splice(at).join('');
    const uses = (name) => new RegExp(`(?<![\\p{ID_Continue}$.])${name.replace('$', '\\$')}(?![\\p{ID_Continue}$])`, 'u').test(inside);
    const own = [...scope, ...this.indexes].filter(uses);
    const temps = (this.rounds.length ? this.setsInLoop() : []).filter((name) => inside.includes(`T.${name}`));
    this.reveals.push(`${own.length ? `const {${own.map((name) => `${str(name)}:${name}`)}}=H.$held;` : ''}o.line=${line};${inside}`);
    const held = [...own.map((name) => `${str(name)}:${name}`), ...temps.map((name) => `${str(name)}:T.${name}`)];
    return `o.reveal(()=>{${label}},${this.reveals.length - 1},{${held}},[${holes}]);`;
  }

  /** [[文字??說明]]：滑過或點一下，出現小框。說明是段落的名稱，或用引號直接寫字。 */
  tip(label, about, line, scope) {
    const text = `()=>{${this.inline(label, line, scope)}}`;
    const plain = /^(["'])(.*)\1$/s.exec(about);
    if (plain) return `o.tip(null,${text},()=>{${this.inline(plain[2], line, scope)}});`;
    return `o.tip(${this.target(about, line, scope, 'tip')},${text});`;
  }

  /** [[文字->段落]]、[[段落<-文字]]、[[文字|段落]]、[[段落]]，後面可以再接 [點下去做的事]。 */
  link({ body, code }, line, scope) {
    const about = splitText(body, '??').map((part) => part.trim());
    if (about.length === 2 && about[0] && about[1] && ['->', '<-', '|'].every((mark) => splitText(body, mark).length === 1)) {
      if (code) this.fail('[[文字??說明]] 只會跳出小框，不能帶程式。', line);
      return this.tip(...about, line, scope);
    }
    const forward = splitText(body, '->');
    const backward = splitText(body, '<-');
    const pipe = splitText(body, '|');
    const [label, target = label] = (forward.length > 1 ? forward : backward.length > 1 ? [backward[1], backward[0]] : pipe).map((part) => part.trim());
    const text = `()=>{${this.inline(label, line, scope)}}`;
    if (!code) return `o.link(${this.target(target, line, scope)},${text});`;
    if (/^(?:https?:\/\/|mailto:)/i.test(target)) this.fail('連到站外的連結不能帶程式。', line);
    if (!this.acts || !this.here) this.fail('這裡的連結不能帶程式。', line);
    // 用連結的原文當代號：改版後在前面多放一個連結，舊存檔裡的也不會認錯。
    const source = `${this.id}>${sameWords(this.passage.links?.get(body) ?? body)}`;
    const seen = this.actIds.get(source) ?? 0;
    this.actIds.set(source, seen + 1);
    const id = seen ? `${source}~${seen + 1}` : source;
    if (!this.acts.has(this.here)) this.acts.set(this.here, []);
    const names = this.caught({ body, code });
    this.acts.get(this.here).push({ id, target, code, line, rounds: this.indexes, names });
    this.written(code, line);
    return `${this.keep(id, names)}o.act(${this.keyed(id)},${this.target(target, line, scope)},${text});`;
  }

  /**
   * text[i] 是屬性的 =。印出等號和開頭的引號，回傳值開始的位置。
   * 沒加引號的值用到變數時補上引號，不然值裡的空白會變成別的屬性。
   */
  attribute(text, i, line, tag, write) {
    const name = /([^\s"'<>/=]+)\s*$/.exec(text.slice(0, i))?.[1].toLowerCase();
    const space = /^=\s*/.exec(text.slice(i))[0];
    write(space);
    i += space.length;
    const quoted = text[i] === '"' || text[i] === "'";
    const start = quoted ? i + 1 : i;
    const end = find(text, start, quoted ? text[i] : /[\s>]/);
    const value = text.slice(start, end);
    const dynamic = value.includes('{');
    if (quoted) {
      tag.quote = text[i];
      write(text[i]);
    } else if (dynamic) {
      tag.quote = ' ';
      write('"');
    }
    tag.url = dynamic && URL_ATTRS.has(name);
    if (name === 'data-goto') this.leaves = true;
    if (name === 'data-goto' && dynamic) this.turns.push({ line: line + lineBreaks(text, i) });
    if (name === 'style') for (const [, , file] of value.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)) this.assets.push({ path: file, line: line + lineBreaks(text, i) });
    if (name === 'data-goto' && !dynamic) this.refer(unescapeHtml(value), line + lineBreaks(text, i));
    if (['img', 'video', 'audio', 'source', 'track', 'image'].includes(tag.name)) {
      const at = line + lineBreaks(text, i);
      if (name === 'src' || name === 'poster' || (tag.name === 'image' && name.endsWith('href'))) this.assets.push({ path: value, line: at });
      if (name === 'srcset' && !dynamic) for (const [path] of candidates(value)) this.assets.push({ path, line: at });
    }
    return start;
  }

  tag(source, line, scope, stack, code) {
    const pop = (name) => {
      if (stack.pop() !== name) this.fail(`{/${name}} 前面沒有可以配對的 {${name}}。`, line);
    };
    let match;
    if ((match = /^if\s+(.+)$/s.exec(source))) {
      stack.push('if');
      return `if${this.condition(match[1], line, scope)}{`;
    }
    if (/^else\s*if$/.test(source)) this.fail('{elseif} 後面要有條件。', line);
    if ((match = /^else\s*if\s+(.+)$/s.exec(source))) {
      if (stack.at(-1) === 'else') this.fail('{elseif} 要寫在 {else} 前面。', line);
      if (stack.at(-1) !== 'if') this.fail('{elseif} 前面沒有 {if}。', line);
      return `}else if${this.condition(match[1], line, scope)}{`;
    }
    if (source === 'else') {
      if (stack.at(-1) === 'else') this.fail('一個 {if} 只能有一個 {else}。', line);
      if (stack.at(-1) !== 'if') this.fail('{else} 前面沒有 {if}。', line);
      stack[stack.length - 1] = 'else';
      return '}else{';
    }
    if (source === '/if') {
      if (stack.at(-1) === 'else') stack[stack.length - 1] = 'if';
      pop('if');
      return '}';
    }
    if ((match = /^fx\s+([\p{L}\p{N}_-]+)(?:\s+(.+))?$/su.exec(source))) {
      stack.push('fx');
      this.effects.push({ name: match[1], line });
      if (!match[2]) return `o.w(${str(`<span class="m-fx" data-fx="${match[1]}">`)});`;
      const { named } = this.params(match[2], line, scope);
      return `o.fx(${str(match[1])},{${named.map(([name, value]) => `${str(name)}:${value}`)}});`;
    }
    if ((match = /^(reveal|slot)\s/.exec(source)) && (this.inLive || this.showing)) this.fail(`{${match[1]}} 不能放在${this.showing ? '面板' : ' @live '}裡面：那一塊會一直重畫，改過的地方留不住。請用 {if}。`, line);
    if ((match = /^reveal\s+(.+)$/s.exec(source))) {
      stack.push('reveal');
      this.opens.push({ at: null, line, label: this.inline(match[1], line, scope) });
      return '';
    }
    if ((match = /^slot\s+(.+)$/s.exec(source))) {
      stack.push('slot');
      this.slots.push({ name: match[1].trim(), line });
      return `o.slot(${this.words(match[1].trim(), line, scope)},"span");`;
    }
    if (source === '/fx' || source === '/slot') {
      pop(source.slice(1));
      return 'o.w("</span>");';
    }
    if (source === '/reveal') {
      pop('reveal');
      return this.revealed(this.opens.pop(), code, scope);
    }
    if ((match = /^\+\s+(.+)$/s.exec(source))) return this.hole(match[1].trim(), line, scope);
    if ((match = /^#([\p{L}][\p{L}\p{N}_-]*)(?:\s+(.+))?$/su.exec(source))) {
      const { args, named, plain } = this.params(match[2] ?? '', line, scope);
      this.calls.push({ name: match[1], args: plain, named: named.map(([name]) => name), tag: true, live: this.inLive, line });
      // 可能是劇本裡的元件，所以跟 @名稱 一樣要有自己的記號
      const spot = {};
      this.asks = true;
      if (this.here) (this.here.spots ??= []).push(spot);
      return `o.tag(${str(match[1])},[${args}],{${named.map(([name, value]) => `${str(name)}:${value}`)}},${this.includeKey(spot)});if(o.dest)return;`;
    }
    if ((match = /^(?:kitan|mise):\s*(.+)$/s.exec(source))) {
      const spot = {};
      this.asks = this.leaves = true;
      this.prints.push({ code: match[1], line });
      if (this.here) (this.here.spots ??= []).push(spot);
      return `o.kitan(${this.expr(match[1], line, scope)},${this.includeKey(spot)},${given(scope)},true);if(o.dest)return;`;
    }
    if ((match = FIELD.exec(source))) return this.field(match[1], match[2], match[3] ?? '', line, scope);
    if ((match = /^live:\s*(.+)$/s.exec(source))) {
      return `o.live(${this.live(`o.v(${this.expr(match[1], line, scope)});`, scope, line, 'span')});`;
    }
    if ((match = /^html:\s*(.+)$/s.exec(source))) return `o.w(String(${this.expr(match[1], line, scope)}));`;
    return `o.v(${this.expr(source, line, scope)});`;
  }
}

/** 這個節點底下有沒有會進選單的東西。 */
const hasMenu = (node, types = ['choice', 'group', 'include', 'content', 'text']) =>
  (types.includes(node.type) && (node.type !== 'text' || node.lines.some(({ text }) => text.includes('][')))) ||
  Boolean(node.nodes?.some((one) => hasMenu(one, types))) ||
  Boolean(node.branches?.some((branch) => branch.nodes.some((one) => hasMenu(one, types))));

/** @for 的變數，交給另外印的那一段。 */
/** 這段程式設了哪些 _名稱。 */
const tempsIn = (code) => [...code.matchAll(/(?<![\p{ID_Continue}$.])_([\p{ID_Start}][\p{ID_Continue}]*)\s*(?:=(?![=>])|to\s|[-+*/%]=|\+\+|--)/gu)].map(([, name]) => name);

const given = (scope) => `{${scope.map((name) => `${str(name.slice(1))}:${name}`)}}`;

/** 印出來才知道裡面有什麼：自訂指令、當成劇本印的文字。 */
const isCustom = (node) => (node.type === 'call' && !PLAIN.has(node.name)) || node.type === 'kitan';
/** 這個節點用到它們的地方：@名稱 是它自己，文字裡可能有好幾個 {#名稱}、{kitan: …}（印過內文之後才知道）。 */
const spots = (node) => (isCustom(node) ? [node] : (node.type === 'text' && node.spots) || []);
/** 自訂指令可能是元件，元件裡可能有選項；要跑起來才知道。 */
const mayMenu = (node) => [...walk([node])].some(({ node: one }) => isCustom(one) || (one.type === 'text' && one.lines.some(({ text }) => /\{(?:#|kitan:|mise:)/.test(text))));
const callKeys = (node) => [...walk([node])].flatMap(({ node: one }) => spots(one)).filter(({ key }) => key).map(({ key }) => str(key));

/** 有沒有對外面那一圈喊 @break、@continue。 */
const hasBreak = (node) =>
  Boolean(node.branches?.some(({ nodes }) => nodes.some((one) => one.type === 'break' || one.type === 'continue' || (one.type === 'if' && hasBreak(one)))));

/** 後面還有沒有同樣的 * 可以配對；跳脫、{表達式}、`原樣` 和 HTML 標籤裡的不算。 */
function hasMark(text, from, mark) {
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') i = Math.max(i, matchBrace(text, i));
    else if (skipRaw(text, i) > i) i = skipRaw(text, i) - 1;
    else if (text[i] === '<' && /[a-z/]/i.test(text[i + 1] ?? '')) i = text.indexOf('>', i) < 0 ? text.length : text.indexOf('>', i);
    else if (text.startsWith('~~', i)) {
      if (mark === '~~') return i > from;
      i++;
    } else if (text[i] === '*') {
      const found = text.startsWith('**', i) ? '**' : '*';
      if (found === mark) return true;
      i += found.length - 1;
    }
  }
  return false;
}

/** 瀏覽器的英文訊息 → 中文。沒列到的照原樣。 */
function inWords(message, code) {
  if (/[“”‘’]/.test(blank(code))) return '引號要用半形的 " 或 \'，不能用 “ ” ‘ ’。';
  const [wide] = /[（）｛｝［］，；＝＋－＜＞！]/.exec(blank(code)) ?? [];
  if (wide) return `「${wide}」是全形的，程式裡要用半形。`;
  const known = [
    [/^Unexpected end of input$/, () => '還沒寫完，後面少了東西。'],
    [/^missing \) after/, () => '少了右括號 )，或兩個東西中間少了逗號。'],
    [/^Unexpected (?:identifier|string|number|token) ?'?(.*?)'?$/, (what) => (what ? `「${what}」寫在這裡接不起來，前面可能少了運算子、逗號或括號。` : '有東西接不起來，前面可能少了運算子、逗號或括號。')],
    [/^Invalid or unexpected token$/, () => '有看不懂的符號，或引號沒有關。'],
    [/^Invalid left-hand side/, () => '等號左邊要是一個變數。'],
  ];
  for (const [pattern, say] of known) {
    const match = pattern.exec(message);
    if (match) return say(match[1]);
  }
  return message;
}

/** 用執行時同樣的嚴格模式檢查語法。沒問題回傳 null。 */
function syntaxError(code) {
  try {
    new Function(`"use strict";${code}`);
  } catch (error) {
    if (error instanceof SyntaxError) return inWords(error.message, code);
    // 其他錯誤代表環境禁止動態編譯（CSP），跳過預先檢查。
  }
  return null;
}

/** 編譯一個段落，回傳 JS 物件原始碼與靜態資訊（給檢查工具用）。 */
function compilePassage(passage) {
  const result = generate(passage, passage.nodes);
  const problem = syntaxError(`return ${result.code}`);
  if (problem) throw new CompileError(`單看每一行都沒錯，合起來卻看不懂：${problem}`, passage.file, culprit(passage, passage.nodes) ?? passage.line);
  return result;
}

/** 合起來才出錯（例如同一段宣告兩次 const t）時，一個一個加回去，看是哪一行弄壞的。 */
function culprit(passage, nodes, wrap = (list) => list) {
  for (const [i, node] of nodes.entries()) {
    const before = nodes.slice(0, i);
    if (!syntaxError(`return ${generate(passage, wrap([...before, node]), true).code}`)) continue;
    if (node.nodes) return culprit(passage, node.nodes, (list) => wrap([...before, { ...node, nodes: list }])) ?? node.line;
    for (const [k, branch] of (node.branches ?? []).entries()) {
      const swap = (list) => wrap([...before, { ...node, branches: [...node.branches.slice(0, k), { ...branch, nodes: list }] }]);
      const line = culprit(passage, branch.nodes, swap);
      if (line) return line;
    }
    return node.line;
  }
  return null;
}

/** partial：只拿其中幾行來找錯，不檢查標籤有沒有關。 */
function generate(passage, nodes, partial = false) {
  const g = new Generator(passage, nodes, partial);
  g.first = nodes[0];
  if (isOpening(passage.tags)) {
    const wrong = [...walk(nodes)].find(({ node }) => node.type === 'choice' || node.type === 'goto');
    if (wrong) g.fail('標了 [初始] 的段落在開場前就跑完了，不能有選項，也不能跳走。從哪一段開始，寫在 game.js 的 start。', wrong.node.line);
  }
  const names = `const {${HELPERS}}=H;`;
  const body = g.isolated('這一段結束', null, () => g.body(nodes, []));
  g.inMenu = true;
  const menu = g.menu(nodes, []);
  const wrap = (code) => `(E,S,T,H,o)=>{${names}{${code}}}`;
  const extra = [];
  if (g.asks) extra.push('asks:true');
  if (g.calls.some(({ name }) => name === 'show')) extra.push('shows:true');
  if (g.reveals.length) extra.push(`reveals:[${g.reveals.map(wrap)}]`);
  if (g.timers.length) extra.push(`timers:[${g.timers.map(wrap)}]`);
  const writes = new Set(g.wrote.map(({ name, kind }) => str([name, kind])));
  if (writes.size) extra.push(`writes:[${[...writes]}]`);
  const params = g.first?.type === 'args' ? g.first.params : [];
  if (isWidget(passage.tags)) {
    const values = params.map(({ name, value }) => `[${str(name)},${value === null ? 'null' : `(E,S,T,H)=>{${names}return ${g.expr(value, g.first.line, [])};}`}]`);
    extra.push(`params:[${values}]`);
  }
  const code =
    `{name:${str(passage.name)},tags:${str(passage.tags)},file:${str(passage.file)},line:${passage.line},` +
    `body(E,S,T,H,o){${names}{${body}}},menu(E,S,T,H,m){${names}{${menu}}},lives:[${g.lives.map(wrap)}]${extra.map((part) => `,${part}`).join('')}}`;
  const { name, tags, file, line } = passage;
  return {
    code, name, tags, file, line, params,
    links: g.links, vars: [...g.vars].map(([id, at]) => ({ name: id, line: at, times: g.uses.get(id) })), calls: g.calls, assets: g.assets,
    offers: g.choices.length > 0, leaves: g.leaves, writes: g.wrote, slots: g.slots, swaps: g.swaps, bare: g.bare, notes: g.notes,
    reads: g.reads, sets: [...new Set([...g.sets, ...g.temps])], turns: g.turns, prints: g.prints, speakers: g.speakers, clicks: g.clicks, effects: g.effects, memories: g.memories,
  };
}

/** 編譯整個檔案。回傳 { code, passages }；code 是一個 JS 陣列字面值。words 是翻譯，見 words.js。 */
export function compile(source, file = 'story.kitan', words = null) {
  return compileAll(split(source, file), words);
}

/** 編譯切好的段落。原本的不會被改到，可以重複用。 */
export function compileAll(pieces, words = null) {
  const passages = pieces.map((piece) => {
    if (tagged(piece.tags, 'patch')) throw new CompileError('[修補] 只有模組能用。自己的遊戲請直接改那一段。', piece.file, piece.line);
    const passage = settle({ ...piece });
    if (words) translate(passage, words);
    return compilePassage(passage);
  });
  return { code: `[${passages.map((p) => p.code).join(',\n')}]`, passages };
}

const load = ({ code }) => new Function(`"use strict";return ${code}`)();

/** 在執行期編譯（模組、測試、開發工具用）。 */
export const compileNow = (source, file, words) => load(compile(source, file, words));
export const compilePieces = (pieces, words) => load(compileAll(pieces, words));

/** 把一段文字當成段落的內容編譯。name 是引擎找它用的名稱，id 是選項代號的開頭。 */
export function compileText(text, name, id, words = null) {
  const passage = { name, id, tags: [], file: null, line: 1, lines: linesOf(text) };
  parseBody(passage);
  if (words) translate(passage, words);
  return load(compilePassage(passage));
}

const linesOf = (text) => text.split(/\r?\n/).map((one, i) => ({ text: one, line: i + 1 }));
