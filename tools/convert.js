/**
 * SugarCube 的一段內文 → Kitan 的寫法。
 *
 * 一次看一行。整行能寫成一句話的就寫成一句：{if}、{$名稱}、{+ 按鈕}。
 * 寫不成的才拆成 @if … @end 這種一塊一塊的。轉不了的留下原文，標上「要自己轉」，不假裝轉好了。
 */
import { CompileError, compile } from '../src/core/lang.js';
import { RESERVED } from '../src/core/parse.js';
import { unclosed } from '../src/core/scan.js';
import { MARKUP, Todo, convertCode, namesIn, stripCode, writesOf } from './twine-code.js';
import { eachAttribute, parseMarkup, readArgs, trim } from './twee.js';

export const MARK = '要自己轉：';
const LINE_START = '\uE000'; // 這一行開頭的記號是故意的，不用跳脫
/** 印不出東西、只做事的 macro。 */
const QUIET = new Set('set run unset goto audio playlist masteraudio cacheaudio waitforaudio createaudiogroup createplaylist removeaudiogroup removeplaylist replace append prepend remove stop script silently silent addclass removeclass toggleclass redo repeat widget dialog='.split(' '));
const PRINTS = new Set('print = - link button click linkappend linkprepend linkreplace back return checkbox radiobutton textbox textarea numberbox listbox cycle copy actions choice'.split(' '));
/** <<do>> 裡擲了骰子的，<<redo>> 才需要真的重算一次。 */
const ROLLS = /\b(?:random\w*|either|pluck\w*|shuffle\w*)\s*\(/;
const tagsOf = (args) => {
  const words = readArgs(args);
  const at = words.findIndex(({ value }) => value === 'tag');
  return (at < 0 ? '' : (words[at + 1]?.value ?? '')).split(/\s+/).filter(Boolean);
};
/** 重擲用的計數變數。 */
const redoOf = (tag = '') => `$redo${tag ? `_${tag.replace(/[^\w]/g, '_')}` : ''}`;
const redone = (args) => (args.trim() ? args.replace(/["']/g, '').trim().split(/\s+/).map((tag) => redoOf(tag)) : [redoOf()]);
const DICE = /\b(?:random|randomFloat|either|pick|pluck|shuffle|chance)\(/;
const PLACE = /^[$_][A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[[^[\]]*\])*$/;
const flat = (text) => text.replace(/\s+/g, ' ').trim();
const flatMap = (nodes, run) => nodes.flatMap((node) => [run(node), ...(node.body ? flatMap(node.body, run) : []), ...(node.clauses ?? []).flatMap((one) => flatMap(one.body, run))]);

/** 段落名稱裡有 Kitan 認得的符號時，換成長得像的全形字。 */
export const safeName = (name) =>
  name.trim().replace(/->/g, '→').replace(/<-/g, '←').replace(/\?\?/g, '？？').replace(/[[\]{}|`\\]/g, (c) => ({ '[': '［', ']': '］', '{': '｛', '}': '｝', '|': '｜', '`': '｀', '\\': '＼' })[c]).replace(/^@/, '＠');

/** 整個故事共用的東西：有哪些段落、widget，哪些 id 會被換掉。 */
export class World {
  constructor(story, { nobr = false, media = new Map(), globals = new Set() } = {}) {
    this.globals = globals; // 遊戲放在 window 上、已經搬到 setup 的函式
    this.media = media; // 圖片、聲音段落 → 存成的檔案
    this.names = new Map(story.passages.map(({ name }) => [name, safeName(name)]));
    this.helpers = new Set();
    this.audio = { tracks: {}, groups: {}, lists: {}, background: false };
    this.preload = new Set(); // 開場前先載好的聲音
    this.styles = [];
    this.nobr = nobr;
    this.files = new Set(); // 用到的圖片、聲音
    this.macros = new Map(); // 不認得的 macro → 次數
    this.stubs = new Map(); // 不認得的 macro → 先留著的空元件
    this.extra = 0;
    this.dialogs = new Map(); // 視窗的內容 → 做成了哪一段
    this.parsed = new Map();
    this.widgets = new Map();
    this.temps = new Set(['_args', '_contents']);
    this.slots = new Set();
    this.rolls = new Set(); // 哪些 <<redo>> 要真的重擲
    this.redos = new Set(); // 真的有人叫的 <<redo>>
    this.html = new Set(); // 裡面存著 HTML 的變數
    this.markup = new Set(); // 裡面存著 SugarCube 語法的變數
    const boards = new Set();
    const elsewhere = new Set();
    for (const { name, tags, text } of story.passages) {
      const found = parseMarkup(text, { nobr: nobr || tags.includes('nobr') });
      if (text.includes('Dialog')) found.nodes = mergeDialogs(found.nodes);
      this.parsed.set(name, found);
      const panel = PANELS.has(name);
      for (const [, id] of text.matchAll(/\bid\s*=\s*["']?([\p{L}\p{N}_-]+)/gu)) (panel ? boards : elsewhere).add(id);
      for (const [, id] of text.matchAll(/@@[^;\n]*#([\w-]+)[^;\n]*;/g)) (panel ? boards : elsewhere).add(id);
      flatMap(found.nodes, (node) => {
        if (node.t !== 'macro') return;
        if (['replace', 'append', 'prepend', 'remove', 'copy'].includes(node.name)) {
          const [target] = readArgs(node.args);
          const id = target?.kind === 'text' && /^#([\p{L}\p{N}_-]+)$/u.exec(target.value)?.[1];
          if (id) this.slots.add(id);
        }
        if (node.name === 'redo') for (const one of redone(node.args)) this.redos.add(one);
        if (node.name === 'do' && ROLLS.test(node.src)) for (const tag of ['', ...tagsOf(node.args)]) this.rolls.add(redoOf(tag));
        if (node.name === 'widget') {
          const [title, kind] = readArgs(node.args);
          if (title?.value) this.widgets.set(title.value, { name: title.value, body: node.body ?? [], container: kind?.value === 'container', nobr: tags.includes('nobr'), from: name });
        }
        if (['set', 'run', 'for', 'capture'].includes(node.name)) {
          for (const one of node.name === 'capture' || node.name === 'for' ? namesIn(node.args) : writesOf(node.args)) if (one[0] === '_') this.temps.add(one);
          const texts = [...node.args.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)];
          if (node.name === 'set' && texts.some(([, , text]) => MARKUP.test(text))) for (const one of writesOf(node.args)) this.markup.add(one);
          for (const [, one, , value] of node.args.matchAll(/([$_][A-Za-z_$][\w$]*)[\w$.]*\s*(?:=|\bto\b|\+=)\s*(["'`])((?:\\.|(?!\2).)*)\2/g)) {
            if (MARKUP.test(value)) this.markup.add(one);
            else if (/<\/?[a-z][^>]*>/i.test(value)) this.html.add(one);
          }
        }
        for (const [, one] of node.args.matchAll(/["'](_[A-Za-z_$][\w$]*)["']/g)) if (['checkbox', 'radiobutton', 'textbox', 'textarea', 'numberbox', 'listbox', 'cycle'].includes(node.name)) this.temps.add(one);
      });
    }
    // 從裡面拿出來的一項也是：<<for _句 range $對話>>、<<set _句 to $對話[3]>>
    const passed = [...this.parsed.values()].flatMap(({ nodes }) => flatMap(nodes, (node) => (node.name === 'for' ? [...node.args.matchAll(/([$_][\w$]+)\s+range\s+([$_][\w$]+)/g)] : node.name === 'set' ? [...node.args.matchAll(/([$_][\w$]+)\s*(?:=|\bto\b)\s*([$_][\w$]+)\s*[.[]/g)] : []))).flat();
    for (let changed = true; changed; ) {
      changed = false;
      for (const [, to, from] of passed) {
        if (this.markup.has(from) === this.markup.has(to)) continue;
        this.markup.add(to).add(from); // 印的時候一樣當劇本，所以兩邊的字串都要轉
        changed = true;
      }
    }
    this.places = elsewhere;
    this.boardOnly = new Set([...boards].filter((id) => !elsewhere.has(id)));
    const taken = new Set(this.names.values());
    this.taken = taken;
    for (const widget of this.widgets.values()) widget.to = this.name(widget.name);
  }

  /** macro 的名稱 → 元件的名稱。跟指令、段落撞名就換一個。 */
  name(macro) {
    let to = macro;
    while (this.taken.has(to) || RESERVED.has(to) || ['setting', 'saves', 'mods', 'continue'].includes(to) || !/^[A-Za-z][\w-]*$/.test(to)) to = `w_${to.replace(/[^\w-]/g, '')}`;
    this.taken.add(to);
    return to;
  }

  /** 遊戲自己用 JavaScript 加的 macro：呼叫的地方照樣轉好，另外留一個空元件，作者寫一次就全部生效。 */
  stub(name) {
    if (/^(?:else|elseif|case|default|next|option|optionsfrom|track|stop|break|continue|copy|print|end.+)$/i.test(name) || name.startsWith('/')) return null;
    this.macros.set(name, (this.macros.get(name) ?? 0) + 1);
    if (!this.stubs.has(name)) this.stubs.set(name, { name, to: this.name(name), stub: true });
    return this.stubs.get(name);
  }

  use(name) {
    this.helpers.add(name);
    return `fn.${name}`;
  }

  code(source) {
    const every = [...writesOf(source)].some((name) => this.markup.has(name));
    const code = convertCode(source, (name) => this.use(name), { globals: this.globals, markup: (text) => this.string(text), every });
    if (/(?<![\w$.])fn(?:\.[\p{L}\p{N}_$]+|\[[^\]]*\])*\s*(?:=(?![=>])|\bto\b|[-+*/]=|\+\+|--)/u.test(code)) throw new Todo('改了 setup 裡的東西。setup 不會存檔，會變的請放進 $變數，不會變的寫在 setup.js');
    return code;
  }

  /** 存在字串裡的內文。印出來的地方會寫 {kitan: 變數}。 */
  string(text) {
    if (halfTags(text.replace(/<<[\s\S]*?>>/g, ''))) throw new Todo('把 HTML 一段一段接起來，裡面又有 SugarCube 的語法');
    const writer = new Writer(this, {});
    const lines = writer.finish(writer.emit(parseMarkup(text).nodes, { option: true }));
    if (writer.todos.length || writer.more.length) throw new Todo(`字串裡的語法轉不了：${writer.todos[0]?.why ?? '裡面有按鈕'}`);
    return `${/^\s/.test(text) ? ' ' : ''}${lines.join('\n')}${/\s$/.test(text) ? ' ' : ''}`;
  }

  /** 這幾個節點會不會在畫面上留下東西。 */
  prints(nodes, seen = new Set()) {
    return nodes.some((node) => {
      if (node.t === 'text') return Boolean(node.s.trim());
      if (['nl', 'comment', 'sheet', 'script'].includes(node.t)) return false;
      if (node.t !== 'macro') return true;
      const { name } = node;
      if (PRINTS.has(name)) return true;
      if (QUIET.has(name)) return false;
      if (name === 'include' || name === 'display') {
        const [to] = readArgs(node.args);
        const target = to?.target ?? to?.value;
        if (to?.kind === 'code' || !this.parsed.has(target) || seen.has(target)) return true;
        return this.prints(this.parsed.get(target).nodes, new Set([...seen, target]));
      }
      const widget = this.widgets.get(name);
      if (widget) {
        if (seen.has(name)) return false;
        return widget.container || this.prints(widget.body, new Set([...seen, name]));
      }
      const inside = [...(node.body ?? []), ...node.clauses.flatMap((one) => one.body)];
      return node.body ? this.prints(inside, seen) : !['break', 'continue'].includes(name);
    });
  }

  /** 會不會改到 $變數，連裡面用到的 widget 一起看。側欄裡不能這樣做。 */
  changes(nodes, seen = new Set()) {
    return flatMap(nodes, (node) => {
      if (node.t !== 'macro') return false;
      if (['link', 'button', 'click'].includes(node.name)) return false; // 按了才做
      if (['set', 'run'].includes(node.name)) return [...writesOf(node.args)].some((name) => name[0] === '$' && name !== '$args');
      const body = this.widgets.get(node.name)?.body ?? (['include', 'display'].includes(node.name) ? this.parsed.get(readArgs(node.args)[0]?.value)?.nodes : null);
      if (!body || seen.has(node.name)) return false;
      return this.changes(body, new Set([...seen, node.name]));
    }).some(Boolean);
  }

  /** 名字還沒人用過的小元件，給「換掉的內容裡又有按鈕」用。 */
  fresh(kind = '按鈕') {
    let name;
    do name = `${kind}${++this.extra}`;
    while (this.taken.has(name));
    this.taken.add(name);
    return name;
  }
}

/** 字串裡的 HTML 標籤不完整：開了沒關、關了沒開，要跟別的字串接起來才算數。 */
function halfTags(text) {
  const open = [];
  const rest = text.replace(/<(\/?)([a-z][\w-]*)(?:"[^"]*"|'[^']*'|[^"'<>])*>/gi, (whole, close, name) => {
    if (close) open.at(-1) === name.toLowerCase() ? open.pop() : open.push('?');
    else if (!/\/>$/.test(whole) && !/^(?:area|br|col|embed|hr|img|input|link|meta|source|track|wbr|p|li|td|th|tr)$/i.test(name)) open.push(name.toLowerCase());
    return '';
  });
  return open.length > 0 || /<\/?[a-z][^<>]*$/i.test(rest) || /^[^<>]*[^<>\s-]>/.test(rest);
}

/** 一直顯示在側欄、自己會更新的段落。 */
export const PANELS = new Map([['StoryBanner', 1], ['StoryDisplayTitle', 2], ['StorySubtitle', 3], ['StoryAuthor', 4], ['StoryCaption', 40], ['StoryMenu', 60], ['StoryShare', 70]]);

/**
 * 轉一段。回傳 { lines, todos, notes, more }：
 *   todos  要自己轉的：[{ what, why }]；notes  轉了但不完全一樣的；more  另外要加的段落
 *   stubs  用到哪些遊戲自己加的 macro
 */
export function convertPassage(world, nodes, options = {}) {
  if (options.widget?.container) nodes = withContent(nodes);
  const writer = new Writer(world, options);
  const lines = writer.finish(writer.emit(nodes, {}));
  return { lines, todos: writer.todos, notes: [...writer.notes], more: writer.more, stubs: writer.stubs };
}

/** 元件裡印出 _contents 的地方。 */
const withContent = (nodes) =>
  nodes.map((node) => {
    if (/^(?:<<(?:=|-|print)\s*)?[$_]contents\s*(?:>>)?$/.test(node.src)) return { t: 'contents', src: node.src };
    return { ...node, src: node.src, ...(node.body ? { body: withContent(node.body) } : {}), ...(node.clauses ? { clauses: node.clauses.map((one) => ({ ...one, body: withContent(one.body) })) } : {}) };
  });

/**
 * Dialog.setup(標題)、Dialog.wiki(內容)、Dialog.open() 常常分成好幾個 macro 寫。合成一個，內容另外做成一段。
 * 內容是算出來的就不動。
 */
function mergeDialogs(nodes) {
  const out = [];
  const isDialog = (node) => node.t === 'macro' && (['run', 'set'].includes(node.name) ? /^Dialog\s*\./.test(node.args) : node.name === 'script' && /^\s*Dialog\s*\./.test(stripCode(node.body?.[0]?.s ?? '')));
  const codeOf = (node) => (node.name === 'script' ? stripCode(node.body[0].s) : node.args).trim().replace(/;$/, '');
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!isDialog(node)) {
      const deep = node.t === 'macro' && node.name !== 'script' && node.body;
      out.push(deep ? { ...node, src: node.src, body: mergeDialogs(node.body), clauses: node.clauses.map((one) => ({ ...one, body: mergeDialogs(one.body) })) } : node);
      continue;
    }
    let to = i;
    const code = [codeOf(node)];
    for (let k = i + 1; k < nodes.length && !/\.open\(/.test(code.at(-1)); k++) {
      if (isDialog(nodes[k])) code.push(codeOf(nodes[(to = k)]));
      else if (nodes[k].t !== 'nl' && !(nodes[k].t === 'text' && !nodes[k].s.trim())) break;
    }
    const found = /^Dialog\s*\.\s*(?:setup|create)\(\s*((["'])(?:\\.|(?!\2).)*\2)?[^)]*\)\s*;?\s*(?:Dialog)?\s*\.\s*(?:wiki|append)\(\s*((["'`])(?:\\.|(?!\4)[\s\S])*\4)\s*\)\s*;?\s*(?:Dialog)?\s*\.\s*open\(\s*\)$/.exec(code.join(';\n'));
    if (!found || (found[4] === '`' && found[3].includes('${'))) {
      out.push(node);
      continue;
    }
    const [title] = readArgs(found[1] ?? '');
    const text = found[4] === '`' ? found[3].slice(1, -1) : readArgs(found[3])[0].value;
    out.push({ t: 'macro', name: 'dialog=', args: '', title: title?.value ?? '', text, clauses: [], body: null, src: nodes.slice(i, to + 1).map((one) => one.src).join('') });
    i = to;
  }
  return out;
}

class Writer {
  constructor(world, { panel = false, widget = null } = {}) {
    this.world = world;
    this.todos = [];
    this.notes = new Set();
    this.more = [];
    this.labels = new Map();
    this.repeats = new Set(); // 按鈕上的字跟別的重複，名字要留著
    this.panel = panel;
    this.stubs = new Set(); // 用到哪些還沒寫的元件
    this.widget = widget;
    this.html = 0; // 在幾層 HTML 標籤裡
    this.slotCount = 0;
  }

  // ---- 記下轉不了的 ----------------------------------------------------------

  /** 原文留在註解裡。 */
  todo(node, why) {
    const what = flat(typeof node === 'string' ? node : node.src);
    this.todos.push({ what: what.length > 160 ? `${what.slice(0, 160)}…` : what, why, name: node.name ?? null });
    return `/* ${MARK}${what.replaceAll('*/', '*\\/')} */`;
  }

  /** 做做看；轉不了就留下原文。 */
  attempt(node, run) {
    const kept = [this.todos.length, this.more.length];
    try {
      return run();
    } catch (error) {
      if (!(error instanceof Todo)) throw error;
      this.todos.length = kept[0];
      this.more.length = kept[1];
      return null === node ? null : [this.todo(node, error.message)];
    }
  }

  code(source) {
    const code = flat(this.world.code(source));
    if (!code) throw new Todo('後面沒有內容');
    return code;
  }

  // ---- 一行一行 -------------------------------------------------------------

  emit(nodes, ctx) {
    const out = [];
    let line = [];
    const end = () => {
      const before = out.length;
      const spaces = line.every((node) => node.t === 'nl' || (node.t === 'text' && !node.s.trim()));
      if (spaces) {
        if (out.length && out.at(-1).s) out.push({ s: '' });
      } else {
        const lines = this.line(line, ctx);
        const listed = (one) => one && !one.cmd && one.s.startsWith(LINE_START);
        let to = out.length;
        while (listed(out[to - 1])) to--;
        const first = lines.findIndex((one) => !one.cmd);
        if (to < out.length && first > 0 && listed(lines[first]) && lines.slice(0, first).every(({ s }) => s.startsWith('@set '))) out.splice(to, 0, ...lines.splice(0, first)); // 清單中間不能斷開
        out.push(...lines);
      }
      line = [];
      return out.length > before;
    };
    for (const node of this.grouped(nodes, ctx)) {
      if (node.t === 'nl' && !node.soft) end();
      else line.push(node);
    }
    if (line.length) end();
    while (out.length && !out.at(-1).s) out.pop();
    return out;
  }

  /** 會被換掉的那一塊（<span id="門">）包成一個節點。 */
  grouped(nodes, ctx) {
    if (this.panel || ctx.live || !this.world.slots.size) return nodes;
    const out = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      out.push(node);
      const id = nodes[i + 1]?.t !== 'slot' && node.t === 'html' && !node.close && !node.alone && /\bid\s*=\s*["']?([\p{L}\p{N}_-]+)/u.exec(node.attrs)?.[1];
      if (!id || !this.world.slots.has(id)) continue;
      const stop = nodes.findIndex((one, k) => k > i && one.mate === node);
      if (stop < 0) continue;
      const body = nodes.slice(i + 1, stop);
      out.push({ t: 'slot', id, body, src: body.map((one) => one.src).join('') });
      i = stop - 1;
    }
    return out;
  }

  line(nodes, ctx) {
    const real = nodes.filter((node) => !(node.t === 'nl' || (node.t === 'text' && !node.s.trim())));
    const cmd = (lines) => lines.map((s) => (typeof s === 'string' ? { s, cmd: true } : { cmd: true, ...s }));
    // 整行都只是做事，沒有印字
    if (real.every((node) => node.t === 'comment' || this.quiet(node))) return real.flatMap((node) => cmd(node.t === 'comment' ? [this.comment(node, true)] : this.act(node, ctx)));
    if (real.length === 1 && real[0].t === 'macro') {
      const [only] = real;
      const tall = trim(only.body ?? []).some((node) => node.t === 'nl' && !node.soft); // 好幾行的分開寫比較好讀
      const small = tall && only.name === 'if' ? null : only.name === 'type' ? this.sentence(nodes, ctx) : ['if', 'include', 'display'].includes(only.name) || !BLOCKS.has(only.name) ? this.sentence(nodes, ctx, 90) : null;
      return small ?? this.block(only, ctx);
    }
    if (real.length === 1 && ['slot', 'contents'].includes(real[0].t)) return this.block(real[0], ctx);
    const whole = this.sentence(nodes, ctx, nodes.some((node) => node.t === 'nl') ? 260 : 4000);
    if (whole) return whole;
    if (nodes.some((node) => node.t === 'nl')) return this.softLines(nodes, ctx);
    return this.pieces(nodes, ctx);
  }

  /** nobr 裡的換行不算換行：每一行後面加 \ 接起來。 */
  softLines(nodes, ctx) {
    const out = [];
    let part = [];
    const end = () => {
      const lines = part.some((node) => node.t !== 'text' || node.s.trim()) ? this.line(part, ctx) : [];
      if (lines.length) out.push(...lines.slice(0, -1), { ...lines.at(-1), join: true });
      part = [];
    };
    for (const node of nodes) {
      if (node.t === 'nl') end();
      else part.push(node);
    }
    end();
    return out;
  }

  /** 句子裡夾著一定要自己站一行的東西：拆開，前後各自成一段。 */
  pieces(nodes, ctx) {
    const out = [];
    let run = [];
    const flush = () => {
      if (run.some((node) => node.t !== 'text' || node.s.trim())) out.push(...(this.sentence(run, ctx) ?? run.flatMap((node) => (node.t === 'macro' ? this.block(node, ctx) : (this.sentence([node], ctx) ?? [])))));
      run = [];
    };
    let split = 0;
    for (const node of nodes) {
      const blocky = node.t === 'slot' || node.t === 'contents' || (node.t === 'macro' && !this.quiet(node) && !this.fits(node, ctx));
      if (blocky || (node.t === 'macro' && this.quiet(node))) {
        flush();
        out.push(...(blocky ? this.block(node, ctx) : this.act(node, ctx).map((s) => ({ s, cmd: true }))));
        if (blocky && node.name !== 'include') split++;
      } else run.push(node);
    }
    flush();
    if (split) this.notes.add('句子中間有整塊的內容，拆成前後兩段');
    return out;
  }

  /** 試著寫成一句話；不改任何東西。 */
  fits(node, ctx) {
    const kept = this.snapshot();
    const found = this.attempt(null, () => this.inline([node], ctx));
    this.restore(kept);
    return Boolean(found) && !Array.isArray(found);
  }

  snapshot() {
    return { todos: [...this.todos], more: [...this.more], labels: new Map(this.labels), repeats: new Set(this.repeats), html: this.html, slotCount: this.slotCount, extra: this.world.extra, notes: new Set(this.notes) };
  }

  restore({ extra, ...kept }) {
    Object.assign(this, kept);
    this.world.extra = extra;
  }

  /** 一行寫成一句。放不進句子裡的動作搬到前後。寫不成回傳 null。 */
  sentence(nodes, ctx, limit = Infinity) {
    const kept = this.snapshot();
    const found = this.attempt(null, () => this.inline(nodes, ctx));
    if (!found || Array.isArray(found) || found.s.length > limit || (limit < 100 && (found.pre.length || found.post.length || found.defs.length))) {
      this.restore(kept);
      return null;
    }
    const cmd = (s) => ({ s, cmd: true });
    if (!this.html && !this.panel && !ctx.live && /^\{\+ [^{}]+\}$/.test(found.s.trim())) return this.alone(found).map(cmd);
    return [...found.pre.map(cmd), ...(found.s.trim() ? [{ s: found.s.trim() }] : []), ...found.post.map(cmd), ...found.defs.map(cmd)];
  }

  /** 這一行只有一個按鈕：直接寫選項，不用 {+ } 指定位置。自動取的名字也用不到了。 */
  alone({ s, pre, post, defs }) {
    const name = s.trim().slice(3, -1);
    const auto = /^鈕\d+$/.test(name) && !this.repeats.has(name);
    return [...pre, ...defs.filter((line) => !(auto && line === `  @id ${name}`)), ...post];
  }

  // ---- 句子 -----------------------------------------------------------------

  /** → { s, pre, post, defs }。pre、post 是要搬到這一行前後的動作，defs 是按鈕的內容。 */
  inline(nodes, ctx) {
    const parts = [];
    let hard = 0;
    for (const node of this.grouped(nodes, ctx)) {
      if (node.t === 'nl') {
        if (!node.soft && ++hard > 2) return null;
        parts.push({ s: node.soft ? (node.tight ? '' : ' ') : '<br>', pre: [], post: [], defs: [], src: '' });
        continue;
      }
      if (node.t === 'macro' && this.quiet(node)) {
        if (/^(?:break|continue)$/.test(node.name) || flatMap([node], (one) => ['break', 'continue'].includes(one.name)).some(Boolean)) return null;
        parts.push({ act: this.act(node, ctx), src: node.src, writes: this.writes(node) });
        continue;
      }
      const one = this.piece(node, ctx);
      if (!one) return null;
      parts.push({ s: '', pre: [], post: [], defs: [], ...(typeof one === 'string' ? { s: one } : one), src: node.src });
    }
    const [pre, post, defs] = [[], [], []];
    const touches = (from, to, names) => names === null || parts.slice(from, to).some((one) => one.s !== undefined && [...names].some((name) => namesIn(one.src).has(name)));
    let late = false;
    for (const [i, part] of parts.entries()) {
      if (part.act) {
        const goes = part.after || late || touches(0, i, part.writes);
        if (goes && touches(i + 1, parts.length, part.writes)) return null;
        late ||= goes;
        (goes ? post : pre).push(...part.act);
      } else {
        pre.push(...part.pre);
        post.push(...part.post);
        defs.push(...part.defs);
      }
    }
    return { s: parts.map((part) => part.s ?? '').join('').replace(/([^\uE000 ]) {2,}/g, '$1 '), pre, post, defs }; // 清單開頭的縮排要留著
  }

  /** 寫了哪些變數；看不出來就是 null。 */
  writes(node) {
    const found = new Set();
    for (const one of flatMap([node], (inner) => inner)) {
      if (one.t !== 'macro') continue;
      if (['set', 'run', 'unset'].includes(one.name)) for (const name of one.name === 'set' ? writesOf(one.args) : namesIn(one.args)) found.add(name);
      else if (one.name === 'script' || this.world.widgets.has(one.name) || one.name === 'include') return null;
    }
    return found;
  }

  /** 側欄會一直重畫，裡面不能放會改變數的 widget。 */
  still(node, ctx) {
    if (!this.panel || ctx.option || node.t !== 'macro') return;
    if ((this.world.widgets.has(node.name) || ['include', 'display'].includes(node.name)) && this.world.changes([node])) throw new Todo(`側欄會一直重畫，不能用會改變數的 <<${node.name}>>。請把改變數的部分搬到標了 [頁首] 的段落`);
  }

  piece(node, ctx) {
    this.still(node, ctx);
    switch (node.t) {
      case 'text': return this.text(node.s);
      case 'raw': return this.text(node.s);
      case 'code': return /[`\n]/.test(node.s) || !node.s ? this.text(node.s) : `\`${node.s}\``;
      case 'var': return this.variable(node);
      case 'url': return `[[${node.s}->${node.s}]]`;
      case 'comment': return this.comment(node, false);
      case 'html': return this.element(node, ctx);
      case 'mark': return `${LINE_START}${'  '.repeat(node.depth ?? 0)}${node.how} `;
      case 'slot': {
        const inner = this.inline(node.body, ctx);
        return inner && { ...inner, s: `{slot ${node.id}}${inner.s}{/slot}` };
      }
      case 'style': {
        const inner = this.inline(node.body, ctx);
        if (!inner) return null;
        const mark = { strong: '**', em: '*', s: '~~' }[node.tag];
        const plain = mark && inner.s.trim() === inner.s && inner.s && !/[*~<]/.test(inner.s);
        return { ...inner, s: plain ? `${mark}${inner.s}${mark}` : `<${node.tag}>${inner.s}</${node.tag}>` };
      }
      case 'img': return this.image(node, ctx);
      case 'link': return this.link(this.label(node.text), node.target, node.setter, [], ctx, node);
      case 'script': return this.todo(node, '內文裡的 <script>');
      case 'macro': return this.macro(node, ctx);
      default: return null;
    }
  }

  comment({ s }, alone) {
    if (!s.trim()) return '';
    const text = s.replaceAll('*/', '*\\/').trim();
    return alone ? `/* ${text} */` : text.includes('\n') ? '' : ` /* ${text} */`;
  }

  /** 給人看的字。Kitan 會當成語法的，前面加 \。 */
  text(text) {
    return text
      .replace(/[\\{`*]/g, '\\$&')
      .replace(/~~|\[\[|!(?=\[)/g, '\\$&')
      .replace(/<(?=\/?[a-z!])/gi, '\\<')
      .replace(/\$(?=[\p{ID_Start}_])/gu, '\\$')
      .replace(/\u00a0/g, '&nbsp;')
      .replace(/\t/g, ' ')
      .replace(/ *\n */g, '<br>');
  }

  variable({ code }) {
    const name = /^[$_][\w$]*/.exec(code)[0];
    if (name[0] === '_' && !this.world.temps.has(name)) return this.text(code);
    return `{${this.world.markup.has(name) ? 'kitan: ' : this.world.html.has(name) ? 'html: ' : ''}${this.code(code)}}`;
  }

  /** <<print>>：字串裡有標籤的照樣輸出。 */
  print(source) {
    const code = this.code(source);
    const words = [...code.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map(([, , text]) => text).join(' ');
    const names = [...namesIn(code)];
    if (/<<|\[\[|\[img\[/.test(words.replace(/\[\[[^\]{}]*->/g, '')) || /<<|\[\[|\[img\[/.test([...source.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map(([, , text]) => text).filter((text) => !/^(?:[^<[]|<(?!<)|\[(?!\[))*(?:<<[^]*>>|\[\[[^]*\]\])[^]*$/.test(text)).join(' '))) throw new Todo('把 SugarCube 的語法組成字串再印出來');
    if (MARKUP.test(source) || (names.some((name) => this.world.markup.has(name)) && !/\.length\b|[<>=]=?\s*\d/.test(code))) return `{kitan: ${code}}`;
    return `{${/<\/?[a-z][^>]*>?/i.test(words) || names.some((name) => this.world.html.has(name)) ? 'html: ' : ''}${code}}`;
  }

  element(node) {
    if (node.close) {
      this.html = Math.max(0, this.html - 1);
      return `</${node.name}>`;
    }
    if (!node.alone) this.html++;
    const attrs = [];
    for (const [name, text] of eachAttribute(node.attrs)) {
      const live = /^(?:@|sc-eval:)(.+)$/.exec(name);
      if (live) attrs.push(`${live[1]}="{${this.code(text ?? "''").replaceAll('"', "'")}}"`);
      else if (name === 'data-passage') attrs.push(`data-goto="${this.target(text ?? '').replaceAll('"', "'")}"`);
      else if (name === 'data-setter') throw new Todo('data-setter');
      else if (/^on/i.test(name) && /\b(?:SugarCube|State|Engine|Dialog|UI|Wikifier|setup|jQuery|\$)\b|\$[(.]/.test(text ?? '')) throw new Todo(`${name}= 裡面用到 SugarCube 或 jQuery`);
      else if (text === undefined) attrs.push(name);
      else if (text?.includes('<<')) attrs.push(`${name}="${this.attribute(text)}"`);
      else {
        if (['src', 'poster'].includes(name)) this.world.files.add(text);
        attrs.push(`${name}="${text.replaceAll('"', '&quot;').replaceAll('{', '&#123;')}"`);
      }
    }
    return `<${node.name}${attrs.map((one) => ` ${one}`).join('')}>`;
  }

  /** 屬性裡的 <<if>>、<<print>>。SugarCube 其實不會執行，這裡照作者的意思轉。 */
  attribute(text) {
    this.notes.add('HTML 屬性裡的 <<if>>、<<print>>，SugarCube 不會執行，這裡轉成會動的');
    const quoted = (code) => code.replace(/"((?:\\.|[^"\\])*)"/g, (_, inner) => `'${inner.replaceAll("'", "\\'")}'`);
    const parts = (nodes) => nodes.map((node) => {
      if (node.t !== 'macro') return { text: node.src };
      if (['print', '=', '-'].includes(node.name)) return { code: quoted(this.code(node.args)) };
      if (node.name !== 'if') throw new Todo(`屬性裡的 <<${node.name}>>`);
      const branches = [{ test: node.args, body: node.body ?? [] }, ...node.clauses.map((one) => ({ test: one.name === 'else' ? null : one.args, body: one.body }))];
      if (branches.at(-1).test !== null) branches.push({ test: null, body: [] });
      return { code: branches.map(({ test, body }) => `${test === null ? '' : `(${quoted(this.condition(test))}) ? `}${joined(parts(body))}`).join(' : ') };
    });
    const joined = (list) => list.map(({ text: plain, code }) => (code ? `(${code})` : `'${plain.replace(/[\\']/g, '\\$&').replace(/\n/g, ' ')}'`)).join(' + ') || "''";
    const nodes = parts(parseMarkup(text.replaceAll('&quot;', "'")).nodes);
    if (nodes.some(({ code }) => code?.includes('"'))) throw new Todo('屬性裡的算式有雙引號');
    return nodes.map(({ text: plain, code }) => (code ? `{${code}}` : plain.replaceAll('{', '&#123;'))).join('');
  }

  /** 圖片的路徑：寫死的，或是變數、算式。 */
  source(src) {
    if (/^[$_][A-Za-z_$]/.test(src) || /["'`(+]/.test(src)) return `{${this.code(src.replace(/^`(.*)`$/s, '$1')).replaceAll('"', "'")}}`;
    if (this.world.media.has(src)) return this.world.media.get(src);
    this.world.files.add(src);
    return src;
  }

  picture({ file, title, align }) {
    const path = this.source(file);
    return align || /[()]/.test(path.replace(/\{.*\}/s, '')) ? `<img src="${path}" alt="${this.text(title ?? '').replaceAll('"', '&quot;')}"${align ? ` class="align-${align}"` : ''}>` : `![${this.text(title ?? '')}](${path})`;
  }

  image(node, ctx) {
    return node.target ? this.link({ s: this.picture(node) }, node.target, node.setter, [], ctx, node) : this.picture(node);
  }

  // ---- 連結和按鈕 ------------------------------------------------------------

  /** 連結上的字。SugarCube 會把它當成語法。 */
  label(text, code = false) {
    if (code || /^[$_][A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(text.trim())) return { s: this.print(text) };
    const inner = this.inline(parseMarkup(flat(text), { nobr: true }).nodes, { option: true });
    if (!inner || inner.pre.length || inner.defs.length || inner.post.length) throw new Todo('連結的文字太複雜');
    return { s: inner.s.replaceAll(LINE_START, '').trim().replace(/->|<-|\?\?/g, '\\$&') || '…' }; // 空的連結點不到，給它三個點
  }

  /** 連到哪裡：段落、網址，或算出來的。 */
  target(name) {
    if (PANELS.has(name) || /^(?:StoryInit|Passage(?:Header|Footer|Ready|Done))$/.test(name)) throw new Todo(`${name} 會自己出現，不能跳過去，也不能放進別段`);
    if (this.world.names.has(name)) return this.world.names.get(name);
    if (/^(?:https?|mailto|ftp):/i.test(name)) return name;
    if (/^[$_][A-Za-z_$]/.test(name) || /["'`]|\w\(/.test(name) || /^setup\./.test(name)) {
      const code = this.code(name);
      const plain = /^(["'])([^"']*)\1$/.exec(code);
      return plain ? (this.world.names.get(plain[2]) ?? safeName(plain[2])) : `{${code}}`;
    }
    return safeName(name);
  }

  /**
   * 點下去的東西。只是換段落，或順便改幾個變數的，寫成 [[文字->段落][程式]]；
   * 其他的寫成選項，按鈕用 {+ 名稱} 放在原本的位置。
   */
  link(label, target, setter, body, ctx, node, { attrs = [] } = {}) {
    const wrap = this.wrapper(attrs, 1);
    const to = target === null ? null : target.startsWith('@') ? target : this.target(target);
    const simple = this.simple(body);
    const steps = [setter ? this.code(setter) : null, simple].filter(Boolean).join('; ');
    if (to !== null && simple !== null) {
      if (steps && /^(?:https?|mailto):/.test(to)) throw new Todo('站外連結又要改變數');
      return `${wrap[0]}[[${label.s}->${to}]${steps ? `[${steps}]` : ''}]${wrap[1]}`;
    }
    if (ctx.option) return `${wrap[0]}${this.outside(node, label, to, setter, body)}${wrap[1]}`;
    const name = this.key(label.s);
    return { s: `${wrap[0]}{+ ${name}}${wrap[1]}`, defs: this.option(label.s, name, to, setter, body) };
  }

  /** 後面寫的 class "甲" id "乙" element "div" → 包在外面的一層：['<span class="甲" id="乙">', '</span>']。 */
  wrapper(words, from) {
    const found = {};
    for (let i = from; i < words.length - 1; i++) {
      const { kind, quoted, value } = words[i];
      if (kind === 'text' && !quoted && ['class', 'id', 'role', 'element'].includes(value)) found[value] = words[++i];
    }
    const { element, ...attrs } = found;
    if (!element && !Object.keys(attrs).length) return ['', ''];
    const tag = /^[a-z][a-z\d]*$/i.exec(element?.value ?? '')?.[0] ?? 'span';
    if (Object.keys(attrs).length) this.notes.add('按鈕、連結、打字機的 class 和 id 寫在外面包的一層。樣式裡寫 a.名稱、button.名稱 的要改');
    return [`<${tag}${Object.entries(attrs).map(([name, one]) => ` ${name}="${one.kind === 'code' ? `{${this.code(one.value).replaceAll('"', "'")}}` : one.value.replaceAll('"', '&quot;')}"`).join('')}>`, `</${tag}>`];
  }

  /** 內容只有 set、run 的話，回傳合成一句的程式；不是就回傳 null。 */
  simple(body) {
    const steps = [];
    for (const node of trim(body)) {
      if (node.t === 'nl' || node.t === 'comment' || node.t === 'text') continue;
      if (node.t !== 'macro' || !['set', 'run'].includes(node.name)) return null;
      const code = this.attempt(null, () => this.code(node.args));
      if (code === null || this.special(code)) return null;
      steps.push(code);
    }
    return steps.join('; ');
  }

  special = (code) => /^\s*(?:Engine|Dialog|UI|Save|memorize|forget)\b/.test(code);

  /** 同一段裡，按鈕的名字不能重複；不好認的字另外取名。 */
  key(label) {
    const plain = /^[^{}[\]<>*`~\\|/&"]{1,40}$/.test(label) && !/->|^\s|\s$/.test(label);
    const taken = (name) => this.labels.has(name);
    let name = plain ? label : null;
    const again = taken(label);
    for (let i = this.labels.size + 1; !name || taken(name); i++) name = `鈕${i}`;
    this.labels.set(name, true).set(label, true);
    if (again) this.repeats.add(name);
    return name;
  }

  option(label, name, to, setter, body) {
    const inner = this.quietly(body, { option: true });
    if (setter) inner.unshift({ s: `@set ${this.code(setter)}` });
    const at = inner.findIndex(({ s }) => /^-> /.test(s));
    const jump = to ?? (at >= 0 && at === inner.length - 1 ? inner.pop().s.slice(3) : null);
    return [`+ ${label}${jump ? ` -> ${jump}` : ''}`, ...(name && name !== label ? [`  @id ${name}`] : []), ...this.finish(inner).map((line) => (line ? `  ${line}` : line))];
  }

  /** 選項的內容裡不能再放選項：另外做成一個小元件，再放進來。 */
  outside(node, label, to, setter, body) {
    const inner = new Writer(this.world, { widget: this.widget });
    const lines = inner.option(label.s, null, to, setter, body);
    const names = [...namesIn(node.src)].filter((one) => one[0] === '_' && this.world.temps.has(one) && !['_args', '_contents'].includes(one) && !writesOf(node.src).has(one));
    if (/\b_args\b|\b_contents\b/.test(node.src)) throw new Todo('widget 裡，換掉的內容又有按鈕');
    this.todos.push(...inner.todos);
    for (const one of inner.stubs) this.stubs.add(one);
    this.more.push(...inner.more);
    const name = this.world.fresh();
    this.more.push({ name, tags: ['元件'], lines: [...(names.length ? [`@args ${names.join(', ')}`] : []), `{+ ${label.s}}`, ...lines] });
    if (inner.key(label.s) !== label.s) this.more.at(-1).lines.splice(-lines.length - 1, lines.length + 1, '{+ 鈕}', lines[0], '  @id 鈕', ...lines.slice(1));
    return `{#${name}${names.map((one) => ` {${one}}`).join('')}}`;
  }

  /** 按下去、時間到才做的事：印出來的字 SugarCube 會丟掉，只留下動作。 */
  quietly(nodes, ctx) {
    const out = [];
    for (const node of nodes) {
      if (node.t === 'script') out.push({ s: this.todo(node, '內文裡的 <script>') });
      if (node.t === 'comment' && node.s.trim()) out.push({ s: this.comment(node, true) });
      if (node.t !== 'macro' || PRINTS.has(node.name)) continue;
      if (this.quiet(node)) out.push(...this.act(node, ctx).map((s) => ({ s, cmd: true })));
      else if (['if', 'switch', 'for', 'timed'].includes(node.name)) out.push(...this.block(node, { ...ctx, silent: true }));
      else if (this.world.widgets.has(node.name) || ['include', 'display'].includes(node.name)) {
        out.push(...this.block(node, ctx));
        this.notes.add('按鈕裡用到會印字的 widget 或段落。SugarCube 不顯示那些字，Kitan 會');
      } else if (node.name !== 'type' && node.name !== 'do') out.push(...this.block(node, ctx));
    }
    return out;
  }

  // ---- 動作 -----------------------------------------------------------------

  /** 這個節點只做事、不印字。 */
  quiet(node) {
    if (node.t !== 'macro') return node.t === 'sheet';
    if (['break', 'continue'].includes(node.name) || QUIET.has(node.name)) return true;
    if (['if', 'for', 'switch', 'timed'].includes(node.name) || this.world.widgets.has(node.name) || ['include', 'display'].includes(node.name)) return !this.world.prints([node]);
    return false;
  }

  /** 動作 → 一行一行的指令。 */
  act(node, ctx) {
    if (node.t === 'sheet') {
      this.world.styles.push(node.s);
      return [];
    }
    return this.attempt(node, () => this.does(node, ctx));
  }

  does(node, ctx) {
    const { name, args } = node;
    const words = readArgs(args);
    const [first] = words;
    switch (name) {
      case 'set': {
        if (/^setup\s*(?:=|to\b)\s*(?:setup\s*\|\|\s*)?\{\s*\}$/.test(args.trim())) return []; // 本來就有，不用再開一個
        const code = this.world.code(args);
        const lines = code.split('\n').map((one) => one.trim()).filter(Boolean);
        if (!lines.length) throw new Todo('後面沒有內容');
        if (this.panel && !ctx.option && [...writesOf(code)].some((one) => one[0] === '$')) throw new Todo('側欄會一直重畫，不能在裡面改變數。請搬到標了 [頁首] 的段落');
        return this.settle('@set', lines);
      }
      case 'run': return this.run(args);
      case 'dialog=': {
        // 試寫的時候會重來，所以整份結果都記著，不是只記名稱
        const { dialogs } = this.world;
        if (!dialogs.has(node.text)) {
          const inner = convertPassage(this.world, parseMarkup(node.text).nodes);
          dialogs.set(node.text, { ...inner, name: this.world.fresh('視窗') });
        }
        const { name, lines, more, todos, stubs } = dialogs.get(node.text);
        this.todos.push(...todos);
        for (const one of stubs) this.stubs.add(one);
        this.more.push(...more, { name, tags: [], lines });
        return [`@dialog ${name}${node.title ? ` title=${this.token({ kind: 'text', value: node.title })}` : ''}`];
      }
      case 'unset': return [...stripCode(args).matchAll(/[$_][\w$]+(?:\.[\w$]+|\[(?:[^[\]]|"[^"]*"|'[^']*')*\])*/g)].map(([place]) => (/[.[]/.test(place) ? `@do delete ${place}` : `@set ${place} = null`));
      case 'goto': {
        if (!first) throw new Todo('不知道要去哪');
        if (this.panel && !ctx.option) throw new Todo('側欄不能自己換段落');
        return [`-> ${this.target(first.target ?? (first.kind === 'code' ? first.value : first.value))}`];
      }
      case 'replace':
      case 'append':
      case 'prepend':
      case 'remove': return this.swap(node, first, ctx);
      case 'stop': return ['@stop'];
      case 'repeat': {
        const time = this.time(first);
        if (this.panel || ctx.loop) throw new Todo(`${this.panel ? '側欄' : '迴圈'}裡不能計時`);
        const quiet = !this.world.prints(node.body);
        if (time < 100) this.notes.add(`<<repeat ${first.value}>> 改成每 0.1 秒一次，那是 @every 最快的速度`);
        return [`@every ${Math.max(time, 100)}ms`.replace(/(\d+)000ms$/, '$1s'), ...this.finish(quiet ? this.quietly(node.body, { ...ctx, option: true }) : this.emit(trim(node.body), { ...ctx, option: true })), '@end'];
      }
      case 'timed': return this.timed(node, first, ctx);
      case 'script': return this.script(node, first);
      case 'silently':
      case 'silent': return this.finish(this.quietly(node.body ?? [], ctx));
      case 'redo': {
        const all = redone(args);
        const rolls = all.filter((one) => this.world.rolls.has(one));
        this.notes.add(rolls.length ? '擲骰子的 <<do>> 用一個計數變數重擲。按別的選項時也可能跟著重擲' : '<<redo>> 拿掉了：數值一變，<<do>> 的內容就自己更新');
        return rolls.map((one) => `@set ${one} += 1`);
      }
      case 'waitforaudio':
        // 到這裡為止登記過的，開場前先載好
        for (const files of Object.values(this.world.audio.tracks)) this.world.preload.add([files].flat()[0]);
        return [];
      case 'removeaudiogroup':
      case 'removeplaylist':
        this.notes.add('聲音的群組和清單都列在 game.js，不用拆掉');
        return [];
      case 'widget': return [];
      case 'break':
      case 'continue': return [`@${name}`];
      case 'cacheaudio': {
        const files = words.slice(1).filter(({ value }) => value).map(({ value }) => value.replace(/^\w+\|/, '')).map((file) => this.world.media.get(file) ?? file);
        if (first) this.world.audio.tracks[first.value] = files.length === 1 ? files[0] : files;
        for (const file of files) this.world.files.add(file);
        return [];
      }
      case 'createaudiogroup':
        this.world.audio.groups[first.value.replace(/^:/, '')] = node.clauses.map((one) => readArgs(one.args)[0]?.value).filter(Boolean);
        return [];
      case 'createplaylist':
        this.world.audio.lists[first.value] = node.clauses.map((one) => {
          const list = readArgs(one.args);
          const at = list.findIndex(({ value }) => value === 'volume');
          return at > 0 ? { src: list[0].value, volume: Number(list[at + 1]?.value ?? 1) } : list[0].value;
        });
        return [];
      case 'audio':
      case 'playlist': return this.sound(name, this.value(first), words.slice(1));
      case 'masteraudio': return this.master(words);
      case 'addclass':
      case 'removeclass':
      case 'toggleclass': throw new Todo('要換長相，請用 {if} 決定印哪個 class');
      default: return this.finish(this.block(node, ctx));
    }
  }

  /** 好幾行的程式：括號沒關完可以直接跨行，不然就接成一行。 */
  settle(word, lines) {
    const last = lines.length - 1;
    lines[last] = lines[last].replace(/[,;\s]+$/, ''); // 最後多一個逗號，SugarCube 不管，Kitan 會報錯
    const code = lines.join('\n');
    const opens = /[([{]$/.test(lines[0]);
    return lines.length > 1 && opens ? `${word} ${code}`.split('\n').map((one, i) => (i ? `  ${one}` : one)) : [`${word} ${lines.join(' ')}`];
  }

  run(args) {
    const code = stripCode(args).trim().replace(/;$/, '');
    const text = (pattern) => pattern.exec(code);
    let found;
    if ((found = text(/^Engine\.(?:play|display)\(\s*(["'])([^"']+)\1\s*\)$/))) return [`-> ${this.target(found[2])}`];
    if (text(/^Engine\.restart\(\)$/) || text(/^UI\.restart\(\)$/)) return ['@restart'];
    if (text(/^UI\.saves\(\)$/)) return ['@dialog saves'];
    if (text(/^UI\.settings\(\)$/)) return ['@dialog settings'];
    if (text(/^Dialog\.close\(\)$/)) return ['@dialog close'];
    if ((found = text(/^memorize\(\s*(["'])([\w-]+)\1\s*,([\s\S]+)\)$/))) return [`@remember ${found[2]} = ${this.code(found[3])}`];
    if ((found = text(/^forget\(\s*(["'])([\w-]+)\1\s*\)$/))) return [`@forget ${found[2]}`];
    const name = /Story\.get\(\s*(["'])([^"']+)\1\s*\)/.exec(code)?.[2] ?? /\.wikiPassage\(\s*(["'])([^"']+)\1/.exec(code)?.[2];
    if (name && /^Dialog\./.test(code) && /\.open\(/.test(code)) {
      const title = /Dialog\.(?:setup|create)\(\s*(["'])([^"']*)\1/.exec(code)?.[2];
      return [`@dialog ${this.token({ kind: 'text', value: this.world.names.get(name) ?? safeName(name) })}${title ? ` title=${this.token({ kind: 'text', value: title })}` : ''}`];
    }
    const lines = this.world.code(args).split('\n').map((one) => one.trim()).filter(Boolean);
    if (!lines.length) throw new Todo('後面沒有內容');
    if (this.panel && [...writesOf(lines.join('\n'))].some((one) => one[0] === '$')) throw new Todo('側欄會一直重畫，不能在裡面改變數。請搬到標了 [頁首] 的段落');
    return this.settle('@do', lines);
  }

  script(node, first) {
    const code = node.body?.[0]?.s ?? '';
    if (!stripCode(code).trim()) return [];
    const converted = this.world.code(code);
    if (first?.value?.toLowerCase() === 'twinescript') return ['@js', ...converted.split('\n').filter((one) => one.trim()), '@end'];
    return ['@js', ...converted.split('\n').filter((one) => one.trim()), '@end'];
  }

  swap(node, first, ctx) {
    const { name } = node;
    if (first?.kind !== 'text' || !/^#[\p{L}\p{N}_-]+$/u.test(first.value)) throw new Todo('只能換掉用 id 指定的地方');
    const id = first.value.slice(1);
    if (this.world.boardOnly.has(id)) {
      this.notes.add('側欄會自己更新，不用再換掉');
      return [];
    }
    if (this.panel && !ctx.option) throw new Todo('側欄會一直重畫，不能換掉裡面的字。請用 @if');
    if (ctx.live) throw new Todo('@live 裡不能換掉別的地方');
    if (!this.world.places.has(id)) throw new Todo(`沒有一段裡面有 id="${id}"。可能在 StoryInterface，或是程式加上去的`);
    if (name === 'remove') return [`@remove ${id}`];
    if (flatMap(node.body ?? [], (one) => one.name === 'copy').some(Boolean)) throw new Todo('<<copy>> 沒有直接對應的寫法');
    const lines = this.emit(trim(node.body ?? []), { ...ctx, option: true });
    const only = lines.length === 1 && !lines[0].cmd ? this.finish(lines)[0] : null;
    // 前後的空白是作者故意留的：「dog」後面接「 chasing」
    const pad = (text) => (name === 'append' && /^[ \t]/.test(node.body[0]?.s ?? '') ? `&#32;${text}` : name === 'prepend' && /[ \t]$/.test(node.body.at(-1)?.s ?? '') ? `${text}&#32;` : text);
    if (only) return [`@${name} ${id} ${pad(only)}`];
    return [`@${name} ${id}`, ...this.finish(lines), '@end'];
  }

  /** "2s"、"500ms" → 毫秒。 */
  time(arg) {
    const found = /^(\d*\.?\d+)(ms|s)$/.exec(arg?.value ?? '');
    if (!found || arg.kind === 'code') throw new Todo('時間要是寫死的，例如 2s');
    return Math.round(Number(found[1]) * (found[2] === 's' ? 1000 : 1));
  }

  timed(node, first, ctx) {
    if (this.panel || ctx.loop || ctx.live) throw new Todo(`${this.panel ? '側欄' : ctx.loop ? '迴圈' : '@live '}裡不能計時`);
    let at = this.time(first);
    let step = at;
    const out = [];
    for (const part of [{ body: node.body }, ...node.clauses]) {
      if (part.args !== undefined) {
        step = part.args ? this.time(readArgs(part.args)[0]) : step;
        at += step;
      }
      const time = at % 1000 ? `${at}ms` : `${at / 1000}s`;
      const prints = !ctx.silent && this.world.prints(part.body);
      const acts = flatMap(part.body, (one) => this.quiet(one) && one.t === 'macro').some(Boolean);
      if (prints && !acts) out.push(`@after ${time}`, ...this.finish(this.emit(trim(part.body), { ...ctx, option: true })), '@end');
      else out.push(`@timer ${time}`, ...this.finish(prints ? this.emit(trim(part.body), { ...ctx, option: true }) : this.quietly(part.body, { ...ctx, option: true })), '@end');
    }
    return out;
  }

  sound(name, target, words) {
    const found = [];
    let volume = null;
    let from = null; // 淡入淡出之前寫的 volume，是從多大聲開始
    let play = false;
    const fade = (time) => {
      from = volume;
      found.push(`fade=${time}s`);
    };
    for (let i = 0; i < words.length; i++) {
      const { value } = words[i];
      const next = () => this.value(words[++i]);
      if (value === 'volume') volume = next();
      else if (value === 'time') found.push(`time=${next()}`);
      else if (value === 'goto') {
        const to = words[++i];
        found.push(`goto=${this.token({ kind: 'text', value: this.target(to.target ?? to.value) })}`);
      } else if (value === 'fadein') {
        fade(5); // SugarCube 沒寫時間就是 5 秒
        volume = 1;
        play = true;
      } else if (value === 'fadeout') {
        found.push('pause');
        fade(5);
        volume = null;
      } else if (value === 'fadeto' || value === 'fadeoverto') {
        fade(value === 'fadeto' ? 5 : next());
        volume = next();
        // 淡到 0 就停在那裡，跟 fadeout 一樣
        if (Number(volume) === 0) {
          found.push('pause');
          volume = null;
        } else play = true;
      } else if (value === 'play') play = true;
      else if (['pause', 'stop', 'mute', 'unmute', 'loop', 'unloop', 'load', 'unload', 'shuffle', 'unshuffle', 'skip'].includes(value)) found.push(value);
      else throw new Todo(`聲音的「${value}」沒有對應的寫法`);
    }
    return [`@${name} ${[target, play ? 'play' : null, ...found.filter((one) => !one.includes('=')), ...found.filter((one) => one.includes('=')), from === null ? null : `from=${from}`, volume === null ? null : `volume=${volume}`].filter(Boolean).join(' ')}`];
  }

  master(words) {
    const hide = words.find(({ value }) => /^(?:no)?muteonhide$/.test(value))?.value;
    if (hide) {
      if (hide === 'nomuteonhide') this.world.audio.background = true; // 遊戲裡會關掉的，就當作一直播
      this.notes.add(hide === 'muteonhide' ? '切到別的分頁時，Kitan 本來就會先停掉聲音' : '切到別的分頁也繼續播，寫在 game.js 的 audio.background，玩到一半不能換');
      const rest = words.filter(({ value }) => !/^(?:no)?muteonhide$/.test(value));
      return rest.length ? this.master(rest) : [];
    }
    const all = words.some(({ value }) => ['stop', 'load', 'unload'].includes(value));
    return this.sound('audio', all ? ':all' : ':master', words);
  }

  // ---- 參數 -----------------------------------------------------------------

  /** 一個參數 → 寫在 @指令 後面的樣子。 */
  token(arg) {
    if (!arg) throw new Todo('少了參數');
    if (arg.kind === 'link') return this.token({ kind: 'text', value: this.world.names.get(arg.target) ?? arg.target });
    if (arg.kind === 'img') throw new Todo('參數是圖片');
    if (arg.kind === 'code') {
      const code = this.code(arg.value);
      return /^\$[A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)*$/.test(code) ? code : `{${code}}`;
    }
    if (arg.kind !== 'text') return arg.value;
    const { value } = arg;
    if (/<<|\[\[/.test(value)) throw new Todo('參數裡有 SugarCube 的語法');
    if (/^[\p{L}#.:][\p{L}\p{N}_:./#%-]*$/u.test(value) && !/^(?:true|false|null|of)$/.test(value)) return value;
    if (!/[\n"\\]/.test(value)) return `"${value}"`;
    if (!/[\n'\\]/.test(value)) return `'${value}'`;
    return `{${JSON.stringify(value)}}`;
  }

  value(arg) {
    return this.token(arg).replace(/^(["'])([^\s]*)\1$/, '$2');
  }

  /** 輸入框綁哪裡："$name"，或 `"$list[" + _i + "]"`。 */
  place(arg) {
    if (!arg) throw new Todo('沒有寫要存到哪個變數');
    let text = arg.value;
    if (arg.kind === 'code') {
      const parts = arg.value.split(/\s*\+\s*/);
      if (!/["'`]/.test(arg.value)) throw new Todo('要存到哪個變數，執行時才知道');
      text = parts.map((part) => /^(["'`])(.*)\1$/s.exec(part)?.[2] ?? part).join('').replace(/\[(["'])([$_][\w$.]+)\1\]/g, '[$2]').replace(/\$\{([^}]*)\}/g, '$1').replace(/\.([$_][\w$]+)/g, '[$1]');
    }
    text = text.replace(/\[\s*(["'])([A-Za-z_]\w*)\1\s*\]/g, '.$2');
    if (!PLACE.test(text)) throw new Todo('要存到哪個變數，執行時才知道');
    return this.code(text);
  }

  // ---- 句子裡的 macro ---------------------------------------------------------

  macro(node, ctx) {
    const { name, args } = node;
    const words = readArgs(args);
    const [first, second] = words;
    switch (name) {
      case 'print':
      case '=':
      case '-': return this.print(args);
      case 'if': return this.ifs(node, ctx);
      case 'link':
      case 'button':
      case 'click': return this.linkMacro(node, words, ctx);
      case 'linkappend':
      case 'linkprepend':
      case 'linkreplace': return this.reveal(node, first, ctx);
      case 'back':
      case 'return': return this.goBack(name, words, node);
      case 'actions':
      case 'choice': {
        if (!first) throw new Todo('少了參數');
        if (name === 'choice' && first.kind === 'text') return this.link(this.label(second?.value ?? first.value), first.value, null, [], ctx, node);
        return words.map((one) => this.link(one.kind === 'link' ? this.label(one.text) : this.label(one.value), one.target ?? one.value, one.setter ?? null, [], ctx, node)).join('<br>');
      }
      case 'checkbox':
      case 'radiobutton': {
        const place = this.place(first);
        const values = words.slice(1).filter((one) => !(one.kind === 'text' && !one.quoted && /^(?:autocheck|checked)$/.test(one.value)));
        const checked = words.some((one) => one.kind === 'text' && !one.quoted && one.value === 'checked');
        const plain = name === 'checkbox' && values[0]?.value === 'false' && values[1]?.value === 'true';
        const on = name === 'checkbox' ? (values[1] ?? { kind: 'boolean', value: 'true' }) : values[0];
        const s = name === 'checkbox' ? `{check ${place}${plain ? '' : ` ${this.token(values[0])} ${this.token(values[1])}`}}` : `{radio ${place} ${this.token(on)}}`;
        return { s, pre: checked ? [`@set ${place} = ${this.literal(on)}`] : [] };
      }
      case 'textbox':
      case 'textarea':
      case 'numberbox': {
        const place = this.place(first);
        const rest = words.slice(1);
        const focus = rest.some((one) => one.kind === 'text' && !one.quoted && one.value === 'autofocus') ? ' autofocus' : '';
        const [given, to] = rest.filter((one) => !(one.kind === 'text' && !one.quoted && one.value === 'autofocus'));
        const same = !given || (given.kind === 'text' && !given.value) || (given.kind === 'code' && this.code(given.value) === place);
        const enter = to ? ` enter=${this.token({ kind: 'text', value: this.target(to.target ?? to.value) })}` : '';
        if (name === 'numberbox') return { s: `{number ${place}${enter}${focus}}`, pre: same ? [] : [`@set ${place} = ${this.literal(given)}`] };
        return `{${name === 'textarea' ? 'textarea' : 'input'} ${place}${same ? '' : ` ${this.token(given)}`}${enter}${focus}}`;
      }
      case 'listbox':
      case 'cycle': return this.choices(node, words);
      case 'type': {
        const inner = this.inline(trim(node.body ?? []), ctx);
        if (!inner) return null;
        const start = words.findIndex(({ value }) => value === 'start');
        if (words.some(({ value }) => ['keep', 'none', 'skipkey'].includes(value))) this.notes.add('打字機的游標和跳過鍵的設定沒有帶過來。Kitan 按一下就跳完');
        const wrap = this.wrapper(words, 1);
        return { ...inner, s: `${wrap[0]}{fx type speed=${this.time(first)}ms${start > 0 ? ` delay=${this.time(words[start + 1])}ms` : ''}}${inner.s.trim()}{/fx}${wrap[1]}` };
      }
      case 'do': {
        if (ctx.loop || ctx.option) return null;
        const only = trim(node.body ?? []);
        if (only.length !== 1) return null;
        const roll = this.roll(node);
        const live = (code) => `{live: ${roll ? `(${roll}, ${code})` : code}}`;
        if (only[0].t === 'var') return live(this.code(only[0].code));
        if (['print', '=', '-'].includes(only[0].name)) return live(this.code(only[0].args));
        return null;
      }
      case 'timed': {
        // 晚一點才出現在句子裡的字：先留一個洞，時間到了補上
        if (this.panel || ctx.loop || ctx.live || ctx.option) return null;
        const hole = `晚${++this.slotCount}`;
        let at = this.time(first);
        let step = at;
        const post = [];
        for (const part of [{ body: node.body }, ...node.clauses]) {
          if (part.args !== undefined) {
            step = part.args ? this.time(readArgs(part.args)[0]) : step;
            at += step;
          }
          const inner = this.inline(part.body, { ...ctx, option: true });
          if (!inner || inner.defs.length) return null;
          const text = inner.s.replace(/^(?:\s|<br>)+/, (space) => (/[ \t]/.test(space) ? '&#32;' : '')).replace(/(?:\s|<br>)+$/, '');
          post.push(`@timer ${at % 1000 ? `${at}ms` : `${at / 1000}s`}`, ...inner.pre, ...(text ? [`@append ${hole} ${text}`] : []), ...inner.post, '@end');
        }
        return { s: `{slot ${hole}}{/slot}`, post };
      }
      case 'copy':
        throw new Todo('<<copy>> 沒有直接對應的寫法');
      case 'include':
      case 'display':
      case 'for':
      case 'switch': return null;
      default: {
        const widget = this.world.widgets.get(name);
        if (widget) {
          if (widget.container || this.tall(widget)) return null;
          return this.call(widget, words);
        }
        if (node.body) return null;
        const stub = this.world.stub(name);
        if (stub) return this.call(stub, words);
        throw new Todo(this.unknown(node));
      }
    }
  }

  unknown = ({ name }) => `這裡不該有 <<${name}>>`;

  /** 句子裡的元件。 */
  call(widget, words) {
    if (widget.stub) this.stubs.add(widget.name);
    return `{#${widget.to}${words.map((one) => ` ${this.token(one)}`).join('')}}`;
  }

  /** widget 會印出整塊的東西，不能放在句子裡。 */
  tall(widget) {
    widget.tall ??= flatMap(widget.body, (node) => (node.t === 'html' && /^(?:div|table|p|ul|ol|h\d|hr|center|section|blockquote|pre|form|fieldset)$/.test(node.name)) || node.t === 'mark' || ['include', 'display'].includes(node.name)).some(Boolean);
    return widget.tall;
  }

  literal(arg) {
    if (arg.kind === 'code') return this.code(arg.value);
    return arg.kind === 'text' ? JSON.stringify(arg.value) : arg.value;
  }

  ifs(node, ctx) {
    const branches = [{ test: node.args, body: node.body ?? [] }, ...node.clauses.map((one) => ({ test: one.name === 'else' && !/^if\b/.test(one.args) ? null : one.args.replace(/^if\b/, ''), body: one.body }))];
    const parts = branches.map(({ test, body }) => ({ test: test === null ? null : this.condition(test), inner: this.inline(trim(body), ctx), edge: [/^\s/.test(body[0]?.s ?? ''), /[^\n]\s$/.test(body.at(-1)?.s ?? '')] }));
    if (parts.some(({ inner }) => !inner)) return null;
    const heads = ['if', 'elseif'];
    const text = parts.map(({ test, inner, edge }, i) => `{${test === null ? 'else' : `${heads[Math.min(i, 1)]} ${test}`}}${edge[0] && inner.s ? ' ' : ''}${inner.s}${edge[1] && inner.s ? ' ' : ''}`).join('');
    const spread = (key) => {
      if (!parts.some(({ inner }) => inner[key].length)) return [];
      return [...parts.flatMap(({ test, inner }, i) => [test === null ? '@else' : `@${heads[Math.min(i, 1)]} ${test}`, ...inner[key]]), '@end'];
    };
    const [pre, post, defs] = ['pre', 'post', 'defs'].map(spread);
    const tests = parts.map(({ test }) => test ?? '').join(' ');
    if ((pre.length || post.length || defs.length) && DICE.test(tests)) return null; // 每次擲出來不一樣，不能分開問
    if (pre.length || post.length) {
      const wrote = this.writes(node);
      if (wrote === null || [...namesIn(tests)].some((name) => wrote.has(name))) return null;
    }
    return { s: `${text}{/if}`, pre, post, defs };
  }

  condition(code) {
    const plain = this.code(code);
    if (/(?<![=!<>])=(?![=>])/.test(plain.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ''))) throw new Todo('條件裡的 = 是寫入，不是比較');
    return plain;
  }

  linkMacro(node, words, ctx) {
    const [first, second] = words;
    if (!first) throw new Todo('少了參數');
    const body = node.body ?? [];
    if (first.kind === 'link') return this.link(this.label(first.text), first.target, first.setter, body, ctx, node, { attrs: words });
    if (first.kind === 'img') return this.link({ s: this.picture(first) }, first.target, first.setter, body, ctx, node, { attrs: words });
    const label = first.kind === 'code' ? this.label(first.value, true) : this.label(first.value);
    const to = second && !(second.kind === 'text' && !second.quoted && ['class', 'id', 'role'].includes(second.value)) ? (second.target ?? second.value) : null;
    return this.link(label, to, null, body, ctx, node, { attrs: words });
  }

  goBack(name, words, node) {
    const [first, second] = words;
    const spot = name === 'back' ? '@back' : '@return';
    const plain = name === 'back' ? 'Back' : 'Return';
    let label = { s: plain };
    let to = second ? (second.target ?? second.value) : null;
    if (first?.kind === 'link') {
      to = first.target;
      label = first.text === first.target ? label : this.label(first.text);
    } else if (first?.kind === 'img') {
      to = first.target;
      label = { s: this.picture(first) };
    } else if (first) label = first.kind === 'code' ? this.label(first.value, true) : this.label(first.value);
    if (to && name === 'back') throw new Todo('退回到某一段。Kitan 的 @back 只退一步');

    return `[[${label.s}->${to ? this.target(to) : spot}]]`;
  }

  /** 點開才出現的字。只有字就用 {reveal}；裡面還要做事的，用按鈕換掉。 */
  reveal(node, first, ctx) {
    if (!first) throw new Todo('少了參數');
    const label = first.kind === 'code' ? this.label(first.value, true) : this.label(first.value);
    const join = (text) => ({ linkreplace: text, linkappend: `${label.s}${text}`, linkprepend: `${text}${label.s}` })[node.name];
    const acts = flatMap(node.body ?? [], (one) => one.t === 'macro' && this.quiet(one)).some(Boolean);
    const inner = acts ? null : this.inline(node.body ?? [], ctx);
    if (inner && !inner.pre.length && !inner.post.length && !inner.defs.length && !this.panel && !ctx.live) return `{reveal ${label.s}}${join(inner.s)}{/reveal}`;
    if (this.panel || ctx.live || ctx.option || ctx.loop) throw new Todo('點開之後要做事，這裡放不了');
    const hole = `點${++this.slotCount}`;
    const name = this.key(label.s);
    const lines = this.finish(this.emit(trim(node.body ?? []), { option: true }));
    return {
      s: `{slot ${hole}}{+ ${name}}{/slot}`,
      defs: [`+ ${label.s}`, ...(name === label.s ? [] : [`  @id ${name}`]), `  @replace ${hole}`, ...(node.name === 'linkappend' ? [`    ${label.s}`] : []), ...lines.map((one) => `    ${one}`), ...(node.name === 'linkprepend' ? [`    ${label.s}`] : []), '  @end'],
    };
  }

  /** <<do>> 要跟著哪幾個計數變數重擲。 */
  roll = (node) => (ROLLS.test(node.src) ? ['', ...tagsOf(node.args)].map((tag) => redoOf(tag)).filter((one) => this.world.redos.has(one)).join(', ') : '');

  choices(node, words) {
    const place = this.place(words[0]);
    const kind = node.name === 'cycle' ? 'cycle' : 'select';
    const once = words.some(({ value }) => value === 'once') ? ' once=true' : '';
    const pre = [];
    const options = [];
    let from = null;
    for (const { name, args } of node.clauses) {
      if (name === 'optionsfrom') {
        from = this.code(readArgs(args)[0]?.kind === 'code' && !/^[$_]/.test(args) ? readArgs(args)[0].value : args.replace(/^`(.*)`$/s, '$1'));
        continue;
      }
      const list = readArgs(args);
      const picked = list.findIndex((one) => one.kind === 'text' && !one.quoted && one.value === 'selected');
      if (picked >= 0) list.splice(picked, 1);
      const [label, value = label] = list;
      if (!label) continue;
      if (picked >= 0) pre.push(`@set ${place} = ${this.literal(value)}`);
      options.push({ label, value });
    }
    if (from && options.length) throw new Todo('<<option>> 和 <<optionsfrom>> 混著用');
    if (from) return { s: `{${kind} ${place} of ${from}${once}}`, pre };
    if (!options.length) throw new Todo('沒有選項');
    const plain = options.every(({ label, value }) => label === value && label.kind !== 'code');
    if (plain) return { s: `{${kind} ${place} ${options.map(({ label }) => this.token(label)).join(' ')}${once}}`, pre };
    const numeric = options.some(({ label }) => /^\d+$/.test(label.value));
    const key = (label) => (label.kind === 'code' ? `[${this.code(label.value)}]` : JSON.stringify(label.value));
    if (!numeric) return { s: `{${kind} ${place} of { ${options.map(({ label, value }) => `${key(label)}: ${this.literal(value)}`).join(', ')} }${once}}`, pre };
    return { s: `{${kind} ${place} of [${options.map(({ label, value }) => `{ t: ${label.kind === 'code' ? this.code(label.value) : JSON.stringify(label.value)}, v: ${this.literal(value)} }`).join(', ')}] text=t value=v${once}}`, pre };
  }

  // ---- 自己站一行的 ------------------------------------------------------------

  block(node, ctx) {
    const kept = this.snapshot();
    const lines = this.attempt(null, () => this.tower(node, ctx));
    if (lines) return lines;
    this.restore(kept);
    let why = '這種寫法放不進來';
    try {
      this.tower(node, ctx);
    } catch (error) {
      if (!(error instanceof Todo)) throw error;
      why = error.message;
    }
    this.restore(kept);
    // 外殼轉不了，裡面的照樣轉
    const inside = node.body && !['if', 'switch', 'for', 'cycle', 'listbox', 'link', 'button', 'click', 'timed', 'repeat', 'script'].includes(node.name) ? this.emit(trim(node.body), ctx) : null;
    const text = `<<${node.name}${node.args ? ` ${node.args}` : ''}>>`;
    if (inside) return [{ s: this.todo({ src: text, name: node.name }, why), cmd: true }, ...inside];
    return [{ s: this.todo(node, why), cmd: true }];
  }

  tower(node, ctx) {
    this.still(node, ctx);
    const cmd = (s) => ({ s, cmd: true });
    const inner = (body, more = {}) => {
      const next = { ...ctx, ...more };
      return ctx.silent ? this.quietly(body, next) : this.emit(trim(body), next);
    };
    if (node.t === 'contents') return [cmd('@content')];
    if (node.t === 'slot') return [cmd(`@slot ${node.id}`), ...this.emit(trim(node.body), ctx), cmd('@end')];
    const { name, args } = node;
    const words = readArgs(args);
    const [first] = words;
    switch (name) {
      case 'if': return [
        cmd(`@if ${this.condition(args)}`), ...inner(node.body ?? []),
        ...node.clauses.flatMap((one) => [cmd(one.name === 'else' && !/^if\b/.test(one.args) ? '@else' : `@elseif ${this.condition(one.args.replace(/^if\b/, ''))}`), ...inner(one.body)]),
        cmd('@end'),
      ];
      case 'switch':
        if (!node.clauses.length) throw new Todo('沒有 <<case>>');
        return [cmd(`@switch ${this.code(args)}`), ...node.clauses.flatMap((one) => [cmd(one.name === 'default' ? '@default' : `@case ${readArgs(one.args).map((word) => this.token(word)).join(' ')}`), ...inner(one.body)]), cmd('@end')];
      case 'for': return this.loop(node, ctx, inner);
      case 'include':
      case 'display': {
        if (!first) throw new Todo('不知道要放哪一段');
        const to = this.target(first.target ?? first.value);
        const tag = words[1]?.kind === 'text' ? words[1].value : null;
        return [...(tag ? [{ s: `<${tag}>` }] : []), cmd(`@include ${to}`), ...(tag ? [{ s: `</${tag}>` }] : [])];
      }
      case 'timed': return this.timed(node, first, ctx).map(cmd);
      case 'do':
        if (ctx.loop) throw new Todo('@live 不能放在迴圈裡');
        return [cmd('@live'), ...(this.roll(node) ? [cmd(`@set _redo = [${this.roll(node)}]`)] : []), ...inner(node.body ?? [], { live: true }), cmd('@end')];
      case 'type': {
        const speed = this.time(first);
        this.notes.add('打字機的內容有好幾行，每一行各打各的');
        return this.emit(trim(node.body ?? []), ctx).map((line) => (line.cmd || !line.s ? line : { ...line, s: `{fx type speed=${speed}ms}${line.s}{/fx}` }));
      }
      case 'linkreplace':
      case 'linkappend':
      case 'linkprepend':
      case 'link':
      case 'button':
      case 'click': {
        const found = this.macro(node, ctx);
        const one = typeof found === 'string' ? { s: found } : found;
        const all = { pre: [], post: [], defs: [], ...one };
        if (!this.html && !this.panel && !ctx.live && /^\{\+ [^{}]+\}$/.test(one.s)) return this.alone(all).map(cmd);
        return [...all.pre.map(cmd), { s: one.s }, ...all.post.map(cmd), ...all.defs.map(cmd)];
      }
      default: {
        const widget = this.world.widgets.get(name) ?? (this.quiet(node) || PRINTS.has(name) || KNOWN.has(name) ? null : this.world.stub(name));
        if (!widget && this.quiet(node)) return this.does(node, ctx).map(cmd);
        if (widget) {
          if (widget.stub) this.stubs.add(name);
          const head = `@${widget.to}${words.map((one) => ` ${this.token(one)}`).join('')}`;
          return node.body ? [cmd(head), ...this.emit(trim(node.body), ctx), cmd(`@/${widget.to}`)] : [cmd(head)];
        }
        const found = this.sentence([node], ctx);
        if (found) return found;
        const told = this.macro(node, ctx);
        if (told) return [{ s: typeof told === 'string' ? told : told.s }];
        throw new Todo(this.unknown(node));
      }
    }
  }

  /** 三種 <<for>>：數數字的、一個一個拿的、只有條件的。 */
  loop({ args, body = [], src }, ctx, inner) {
    const cmd = (s) => ({ s, cmd: true });
    const more = { loop: true };
    const range = /^(?:([$_][\w$]+)\s*,\s*)?([$_][\w$]+)\s+range\s+([\s\S]+)$/.exec(args.trim());
    const named = (item, lines) => (item[0] === '_' ? lines : [cmd(`@set ${item} = _${item.slice(1)}`), ...lines]);
    if (range) {
      const [, key, item, list] = range;
      const from = this.code(list);
      const [i, one] = [key && `_${key.slice(1)}`, `_${item.slice(1)}`];
      const isObject = /^\{/.test(from) || (/^[$_][\w$]+$/.test(from) && this.objects.has(from));
      if (isObject) {
        const k = i ?? '_鍵';
        return [cmd(`@for ${k} of ${from}`), ...(key?.[0] === '$' ? [cmd(`@set ${key} = ${k}`)] : []), cmd(`@set ${item} = ${/^[$_]/.test(from) ? from : `(${from})`}[${k}]`), ...inner(body, more), cmd('@end')];
      }
      return [cmd(`@for ${one}${i ? `, ${i}` : ''} of ${from}`), ...(key?.[0] === '$' ? [cmd(`@set ${key} = ${i}`)] : []), ...named(item, inner(body, more)), cmd('@end')];
    }
    const parts = args.split(';').map((one) => one.trim());
    if (parts.length === 1) return [cmd(`@while ${parts[0] ? this.condition(parts[0]) : 'true'}`), ...inner(body, more), cmd('@end')];
    if (parts.length !== 3) throw new Todo('看不懂這個 <<for>>');
    const [start, test, step] = parts;
    const begin = /^([$_][\w$]+)\s*(?:=|\bto\b)\s*([\s\S]+)$/.exec(start);
    const until = /^([$_][\w$]+)\s*(<=|<|>=|>|\blte\b|\blt\b|\bgte\b|\bgt\b)\s*([\s\S]+)$/.exec(test);
    const add = /^([$_][\w$]+)\s*(?:(\+\+|--)|([+-])=\s*([\s\S]+)|(?:=|\bto\b)\s*\1\s*([+-])\s*([\s\S]+))$/.exec(step);
    const name = begin?.[1];
    const changed = name ? flatMap(body, (one) => (one.name === 'set' || one.name === 'run' ? [...writesOf(one.args)] : [])).flat() : [];
    if (name && until?.[1] === name && add?.[1] === name && !changed.includes(name)) {
      const by = add[2] ? (add[2] === '++' ? '1' : '-1') : `${(add[3] ?? add[5]) === '-' ? '-' : ''}${this.code(add[4] ?? add[6])}`;
      const down = by.startsWith('-');
      const op = { lte: '<=', lt: '<', gte: '>=', gt: '>' }[until[2]] ?? until[2];
      const [from, to] = [this.code(begin[2]), this.code(until[3])];
      const one = `_${name.slice(1)}`;
      if (down === op.startsWith('>')) {
        const edge = op.endsWith('=') ? (/^-?\d+$/.test(to) ? String(Number(to) + (down ? -1 : 1)) : `${to} ${down ? '-' : '+'} 1`) : to;
        const list = from === '0' && by === '1' ? edge : `${this.world.use('range')}(${from}, ${edge}${by === '1' ? '' : `, ${by}`})`;
        return [cmd(`@for ${one} of ${list}`), ...named(name, inner(body, more)), cmd('@end')];
      }
    }
    if (/<<continue>>/.test(src)) throw new Todo('這種 <<for>> 裡用了 <<continue>>');
    return [...(start ? [cmd(`@set ${this.code(start)}`)] : []), cmd(`@while ${test ? this.condition(test) : 'true'}`), ...inner(body, more), ...(step ? [cmd(`@set ${this.code(step)}`)] : []), cmd('@end')];
  }

  /** 看得出來是 { } 的變數。 */
  get objects() {
    this.world.objects ??= new Set([...this.world.parsed.values()].flatMap(({ nodes }) => flatMap(nodes, (node) => (node.name === 'set' ? [...node.args.matchAll(/([$_][\w$]+)\s*(?:=|\bto\b)\s*\{/g)].map(([, name]) => name) : []))).flat());
    return this.world.objects;
  }

  // ---- 收尾 -----------------------------------------------------------------

  /** 一行一行的字。行首碰巧像語法的，前面加 \。 */
  finish(lines) {
    const out = [];
    for (const [i, { s, cmd, join }] of lines.entries()) {
      if (cmd) {
        out.push(...s.split('\n'));
        continue;
      }
      let text = s;
      if (text.trimStart().startsWith(LINE_START)) text = text.trimStart().slice(1).trimEnd();
      else if (/^(?:[+\-#>]|\d+[.)]|#{1,6})\s|^@[\p{L}/]|^\/\/|^->|^\|.*\|$|^-{3,}$|^::|^\[(?!\[)/u.test(text)) text = /^\d/.test(text) ? text.replace(/[.)]/, '\\$&') : `\\${text}`;
      const next = lines[i + 1];
      out.push(text.replaceAll(LINE_START, '') + (join && next && !next.cmd && next.s ? ' \\' : ''));
    }
    return out;
  }
}

/** 會印字、有自己一套轉法的。 */
const KNOWN = new Set('type do timed repeat include display for switch if copy'.split(' '));

/** 自己站一行時比較好讀的。 */
const BLOCKS = new Set(['if', 'for', 'switch', 'timed', 'repeat', 'do', 'type', 'link', 'button', 'click', 'linkreplace', 'linkappend', 'linkprepend', 'include', 'display']);

/**
 * 真的編譯一次。編不過的那一行留成註解再試；怎麼樣都不行就回傳 null。
 * 這裡攔下來的都是轉換工具自己沒處理好的，不會讓整個遊戲跑不起來。
 */
export function verify(name, tags, lines, todos) {
  const text = [...lines];
  for (let tries = 0; tries < 12; tries++) {
    try {
      const [passage] = compile([`:: ${name}${tags.length ? ` [${tags.join(' ')}]` : ''}`, ...text].join('\n'), 'x').passages;
      return Object.assign(text, { writes: passage.writes ?? [], vars: passage.vars ?? [] });
    } catch (error) {
      if (!(error instanceof CompileError)) throw error;
      const at = error.line - 2;
      const line = text[at];
      if (line === undefined || !line.trim() || /^\s*(?:@(?:if|else|elseif|end|for|while|switch|case|default|js|slot|live|timer|every|after|replace|append|prepend)\b|@\/|\/\*|\+ )/.test(line)) return null;
      let to = at + 1;
      if (/^\s*@(?:set|do)\b/.test(line)) while (to < text.length && unclosed(text.slice(at, to).join('\n'))) to++; // 一個 @set 寫了好幾行
      text.splice(at, to - at, `/* ${MARK}${text.slice(at, to).join('\n').trim().replaceAll('*/', '*\\/')} */`);
      todos.push({ what: line.trim().slice(0, 160), why: error.reason, name: null });
    }
  }
  return null;
}
