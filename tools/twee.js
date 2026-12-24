/**
 * 讀 SugarCube 的東西：Twine 匯出的 HTML、.twee，和段落裡的語法。只讀，不管怎麼變成 Kitan（那是 convert.js）。
 */

// ---------------------------------------------------------------------------
// 整個故事
// ---------------------------------------------------------------------------

const ENTITY = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0' };
const unescape = (text) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, num, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : num ? String.fromCodePoint(Number(num)) : (ENTITY[name.toLowerCase()] ?? whole)));
const attributes = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, name, a, b]) => [name.toLowerCase(), unescape(a ?? b)]));
const friendly = (text) => Object.assign(new Error(text), { friendly: true });

/** 一個檔的內容 → { title, ifid, start, format, version, passages: [{ name, tags, text }], script, style }。 */
export function readStoryFile(text, file = '') {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return /<tw-storydata\b/i.test(text) ? readTwine2(text) : /<div[^>]+id=["']?store-?area/i.test(text) ? readTwine1(text) : readTwee(text, file);
}

function readTwine2(html) {
  const at = html.search(/<tw-storydata\b/i);
  const stop = html.indexOf('</tw-storydata>', at);
  const area = html.slice(at, stop < 0 ? undefined : stop);
  const head = attributes(/^<tw-storydata\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/i.exec(area)?.[1] ?? '');
  const inside = (pattern) => [...area.matchAll(pattern)].map(([, body]) => unescape(body)).join('\n');
  const passages = [...area.matchAll(/<tw-passagedata\b((?:"[^"]*"|'[^']*'|[^"'>])*)>([\s\S]*?)<\/tw-passagedata>/gi)].map(([, attrs, body]) => {
    const { pid, name = '', tags = '' } = attributes(attrs);
    return { pid, name, tags: tags.split(/\s+/).filter(Boolean), text: unescape(body) };
  });
  const start = passages.find((one) => one.pid === head.startnode)?.name;
  return finish({
    title: head.name, ifid: head.ifid, start, format: head.format, version: head['format-version'], passages,
    script: inside(/<script\b[^>]*twine-user-script[^>]*>([\s\S]*?)<\/script>/gi), style: inside(/<style\b[^>]*twine-user-stylesheet[^>]*>([\s\S]*?)<\/style>/gi),
  });
}

/** Twine 1 的 HTML。\n \t 是寫成兩個字的跳脫。 */
function readTwine1(html) {
  const passages = [...html.matchAll(/<div\b((?:"[^"]*"|'[^']*'|[^"'>])*\btiddler=(?:"[^"]*"|'[^']*'|[^"'>])*)>([\s\S]*?)<\/div>/gi)].map(([, attrs, body]) => {
    const { tiddler, tags = '' } = attributes(attrs);
    return { name: tiddler, tags: tags.split(/\s+/).filter(Boolean), text: unescape(body).replace(/\\(n|t|s|\\)/g, (_, c) => ({ n: '\n', t: '\t', s: '\\', '\\': '\\' })[c]) };
  });
  return finish({ passages });
}

function readTwee(text, file) {
  const passages = [];
  for (const line of text.split('\n')) {
    const head = /^::\s*((?:\\.|[^\\[{])+?)\s*(?:\[((?:\\.|[^\]])*)\])?\s*(\{.*\})?\s*$/.exec(line);
    if (head) {
      const plain = (part) => part.replace(/\\(.)/g, '$1');
      passages.push({ name: plain(head[1]), tags: (head[2] ?? '').split(/\s+/).filter(Boolean).map(plain), lines: [], file });
    } else if (passages.length) passages.at(-1).lines.push(line);
  }
  return finish({ passages: passages.map(({ lines, ...one }) => ({ ...one, text: lines.join('\n').trimEnd() })) });
}

/** 好幾個檔合成一個故事。 */
export const mergeStories = (stories) =>
  finish(stories.reduce((all, one) => ({
    ...Object.fromEntries(['title', 'ifid', 'start', 'format', 'version'].map((key) => [key, all[key] ?? one[key]])),
    passages: [...all.passages, ...one.passages], script: [all.script, one.script].filter(Boolean).join('\n'), style: [all.style, one.style].filter(Boolean).join('\n'),
  })));

/** 標題、程式、樣式可能寫成段落，拿出來。 */
function finish(story) {
  const { script = '', style = '' } = story;
  const found = { ...story, script: [script], style: [style], passages: [] };
  for (const passage of story.passages) {
    const { name, tags, text } = passage;
    if (name === 'StoryTitle') found.title ??= text.trim();
    else if (name === 'StoryData') {
      try {
        const data = JSON.parse(text);
        found.ifid ??= data.ifid;
        found.start ??= data.start;
        found.format ??= data.format;
        found.version ??= data['format-version'];
      } catch {
        // 寫壞的 StoryData 不影響劇本
      }
    } else if (tags.includes('script')) found.script.push(text);
    else if (tags.includes('stylesheet')) found.style.push(text);
    else if (!/^Twine\.private$/.test(tags[0] ?? '')) found.passages.push(passage);
  }
  found.script = found.script.filter((one) => one.trim()).join('\n\n');
  found.style = found.style.filter((one) => one.trim()).join('\n\n');
  return found;
}

export function wrongFormat({ format, passages }) {
  if (!passages.length) return friendly('裡面找不到段落。要給 Twine 匯出的 HTML，或 .twee 檔。');
  if (format && !/sugarcube/i.test(format)) return friendly(`這是 ${format} 的故事。目前只會轉 SugarCube 的。`);
  return null;
}

// ---------------------------------------------------------------------------
// 段落的語法
// ---------------------------------------------------------------------------

/** 有收尾的內建 macro → 它裡面可以分段的字。 */
const CONTAINERS = {
  if: ['elseif', 'else'], switch: ['case', 'default'], for: [], link: [], button: [], click: [], linkappend: [], linkprepend: [], linkreplace: [],
  replace: [], append: [], prepend: [], timed: ['next'], repeat: [], silently: [], silent: [], nobr: [], script: [], type: [], do: [], done: [], capture: [], widget: [],
  cycle: ['option', 'optionsfrom'], listbox: ['option', 'optionsfrom'], createaudiogroup: ['track'], createplaylist: ['track'],
};
const MACRO = /<<(\/?[A-Za-z][\w-]*|[=-])\s*((?:\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[(?:[<>]?img)?\[[^\n]*?\]\]+|[^>]|>(?!>))*)>>/iy;
const LOOSE = /<<(\/?[A-Za-z][\w-]*|[=-])\s*([^\n]*?)>>/y;
/** 屬性的值。裡面可能夾著 <<if $x is "a">>，那對引號不算結束。 */
const VALUE = String.raw`"(?:[^"<]|<(?!<)|<<(?:(?!>>)[\s\S])*>>)*"|'(?:[^'<]|<(?!<)|<<(?:(?!>>)[\s\S])*>>)*'`;
const TAG = new RegExp(String.raw`<(\/?)([A-Za-z][\w:-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:${VALUE}|[^\s"'=<>\x60]+))?)*)\s*(\/?)>`, 'y');
/** 一個一個屬性：名稱、引號裡的值、沒有引號的值。 */
export const eachAttribute = (text) => [...text.matchAll(new RegExp(String.raw`([^\s"'<>/=]+)(?:\s*=\s*(${VALUE}|[^\s"'=<>\x60]+))?`, 'g'))].map(([, name, value]) => [name, value?.replace(/^(["'])([\s\S]*)\1$/, '$2')]);
const VAR = /[$_](?=[\w$]*[A-Za-z])[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[(?:\d+|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[$_][A-Za-z_$][\w$]*)\])*/y;
const URL = /\b(?:https?|ftp|mailto):(?:\/\/)?[^\s<>"')\]]+/y;
const STYLES = { "''": 'strong', '//': 'em', __: 'u', '==': 's', '~~': 'sub', '^^': 'sup' };
const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
/** 下一個一樣的出現，就等於關掉前一個。 */
const LOOSE_TAGS = new Set(['p', 'li', 'td', 'th', 'tr', 'option', 'dt', 'dd']);

/**
 * 一段文字 → 節點的清單：
 *   text s、nl（soft：nobr 裡的）、var code、url s、comment s、raw s、html name attrs、style tag body、mark how
 *   sheet s（<style>）、script s（<script>）
 *   link { text, target, setter }、img { src, title, align, target, setter }、macro { name, args, body, clauses }
 * 每個節點都有 src（原文）。沒聽過的 macro，後面找得到收尾才算有內容。
 */
export function parseMarkup(source, { nobr = false } = {}) {
  let at = 0;
  const enders = new Map(); // 每種收尾最後一次出現在哪裡
  for (const found of source.matchAll(/<<(?:\/|end)([A-Za-z][\w-]*)\s*>>/gi)) enders.set(found[1].toLowerCase(), found.index);
  const open = []; // 外面有哪些還沒收尾的 macro
  const problems = [];
  const match = (pattern) => {
    pattern.lastIndex = at;
    return pattern.exec(source);
  };
  const closes = (name) => {
    const plain = name.startsWith('/') ? name.slice(1) : /^end./.test(name) && open.some((one) => one.name === name.slice(3)) ? name.slice(3) : null;
    return plain && open.findLastIndex((one) => one.name === plain) >= 0 ? plain : null;
  };

  /** stop：'' 粗體這種記號；到了就停。遇到外層 macro 的收尾也停。 */
  const read = (stop = null) => {
    const nodes = [];
    let from = at;
    const flush = () => {
      if (at > from) nodes.push({ t: 'text', s: source.slice(from, at), src: source.slice(from, at) });
    };
    const push = (node, end) => {
      flush();
      nodes.push({ ...node, src: source.slice(at, end) });
      from = at = end;
    };
    while (at < source.length) {
      const c = source[at];
      const two = source.slice(at, at + 2);
      const lineStart = at === 0 || source[at - 1] === '\n';
      let found;
      if (stop && source.startsWith(stop, at)) break;
      if (c === '\n') {
        push({ t: 'nl', soft: nobr }, at + 1);
        continue;
      }
      if (c === '\\' && /^\\[ \t]*\n/.test(source.slice(at, at + 40))) {
        push({ t: 'nl', soft: true, tight: true }, source.indexOf('\n', at) + 1);
        continue;
      }
      if (two === '/*' || two === '/%' || source.startsWith('<!--', at)) {
        const close = two === '/*' ? '*/' : two === '/%' ? '%/' : '-->';
        const end = source.indexOf(close, at + 2);
        if (end >= 0) {
          push({ t: 'comment', s: source.slice(at + (close === '-->' ? 4 : 2), end) }, end + close.length);
          continue;
        }
      }
      if (two === '<<' && (found = match(MACRO) ?? match(LOOSE))) {
        const name = found[1];
        const lower = name.toLowerCase();
        if (closes(name)) break;
        if (open.at(-1)?.clauses.includes(lower)) break;
        if (open.some((one) => one.clauses.includes(lower)) && ['else', 'elseif', 'case', 'default', 'next'].includes(lower)) break;
        flush();
        const start = at;
        at += found[0].length;
        if (name.startsWith('/')) problems.push(`多出來的 ${found[0]}`);
        else nodes.push({ ...macro(name, found[2].trim()), get src() { return source.slice(start, this.end); } });
        from = at;
        continue;
      }
      if (two === '[[' || /^\[[<>]?img\[/i.test(source.slice(at, at + 6))) {
        const link = readBrackets(source, at);
        if (link) {
          push(link.node, link.end);
          continue;
        }
      }
      if (c === '{' && source.startsWith('{{{', at)) {
        const end = source.indexOf('}}}', at + 3);
        if (end >= 0) {
          push({ t: 'code', s: source.slice(at + 3, end) }, end + 3);
          continue;
        }
      }
      if (source.startsWith('"""', at)) {
        const end = source.indexOf('"""', at + 3);
        if (end >= 0) {
          push({ t: 'raw', s: source.slice(at + 3, end) }, end + 3);
          continue;
        }
      }
      if (c === '<' && (found = match(TAG))) {
        const name = found[2].toLowerCase();
        const end = at + found[0].length;
        if (!found[1] && ['nowiki', 'script', 'style'].includes(name)) {
          const close = source.toLowerCase().indexOf(`</${name}>`, end);
          if (close >= 0) {
            push({ t: { nowiki: 'raw', style: 'sheet' }[name] ?? name, s: source.slice(end, close) }, close + name.length + 3);
            continue;
          }
        }
        push({ t: 'html', name, close: Boolean(found[1]), attrs: found[3], alone: Boolean(found[4]) || VOID.has(name) }, end);
        continue;
      }
      if (two === '@@') {
        const end = source.indexOf('@@', at + 2);
        const head = /^@@((?:[ \t]*(?:[#.][\w-]+|[\w-]+\s*:[^;@\n]*))+;)?/.exec(source.slice(at, at + 400));
        if (end > at + 2) {
          const start = at;
          flush();
          at += head[0].length;
          const isBlock = source[at] === '\n';
          if (isBlock) at++;
          const body = read('@@');
          if (source.startsWith('@@', at)) {
            at += 2;
            const { id, classes, css } = styled(head[1] ?? '');
            const attrs = `${id ? ` id="${id}"` : ''}${classes.length ? ` class="${classes.join(' ')}"` : ''}${css ? ` style="${css.replaceAll('"', "'")}"` : ''}` || ' class="marked"';
            const name = isBlock ? 'div' : 'span';
            nodes.push({ t: 'html', name, attrs, src: `<${name}${attrs}>` }, ...body, { t: 'html', name, close: true, attrs: '', src: `</${name}>` });
            from = at;
            continue;
          }
          at = start;
          from = start;
        }
      }
      if (STYLES[two] && !(two === '__' && /^_{5,}/.test(source.slice(at))) && source.indexOf(two, at + 2) > at + 1) {
        const start = at;
        flush();
        at += 2;
        const body = read(two);
        if (source.startsWith(two, at) && body.length) {
          at += 2;
          nodes.push({ t: 'style', tag: STYLES[two], body, src: source.slice(start, at) });
          from = at;
        } else {
          at = start + 2; // 後面沒有配對，就是普通的字
          from = start;
        }
        continue;
      }
      if (lineStart && !nobr) {
        if ((found = /^(!{1,6})[ \t]*(?=[^\s!])/.exec(source.slice(at, at + 20)))) {
          push({ t: 'mark', how: '#'.repeat(found[1].length) }, at + found[0].length);
          continue;
        }
        if ((found = /^([*#]+)[ \t]*(?=\S)/.exec(source.slice(at, at + 20)))) {
          push({ t: 'mark', how: found[1].at(-1) === '*' ? '-' : '1.', depth: found[1].length - 1 }, at + found[0].length);
          continue;
        }
        if ((found = /^(>+)[ \t]*(?=\S)/.exec(source.slice(at, at + 20)))) {
          push({ t: 'mark', how: '>' }, at + found[0].length);
          continue;
        }
        if ((found = /^-{4,}[ \t]*(?=\n|$)/.exec(source.slice(at)))) {
          push({ t: 'mark', how: '---' }, at + found[0].length);
          continue;
        }
      }
      if ((c === '$' || c === '_') && !/[\w$]/.test(source[at - 1] ?? ' ')) {
        if (/^\$\$[A-Za-z_$]/.test(source.slice(at, at + 3))) {
          const word = /^\$+[\w$]*/.exec(source.slice(at))[0];
          push({ t: 'raw', s: word.slice(1) }, at + word.length);
          continue;
        }
        if ((found = match(VAR))) {
          push({ t: 'var', code: found[0] }, at + found[0].length);
          continue;
        }
      }
      if (/[fhm]/.test(c) && !/\w/.test(source[at - 1] ?? ' ') && (found = match(URL))) {
        push({ t: 'url', s: found[0] }, at + found[0].length);
        continue;
      }
      at++;
    }
    flush();
    return nodes;
  };

  /** 讀完一個 macro，at 停在它的後面。 */
  const macro = (name, args) => {
    const key = name.toLowerCase() in CONTAINERS ? name.toLowerCase() : name;
    const node = { t: 'macro', name: key, args, clauses: [], body: null, end: at };
    if (key === 'script') {
      const end = source.slice(at).search(/<<(?:\/|end)script>>/i);
      if (end >= 0) {
        node.body = [{ t: 'raw', s: source.slice(at, at + end), src: source.slice(at, at + end) }];
        at += end;
        at = source.indexOf('>>', at) + 2;
      }
      node.end = at;
      return node;
    }
    const known = CONTAINERS[key];
    const later = (enders.get(name.toLowerCase()) ?? -1) >= at;
    if (!later) {
      if (known) problems.push(`<<${name}>> 沒有收尾`);
      return node;
    }
    const holder = { name, clauses: known ?? [] };
    open.push(holder);
    node.body = read();
    for (;;) {
      const next = match(MACRO) ?? match(LOOSE);
      if (!next) break;
      const lower = next[1].toLowerCase();
      if (holder.clauses.includes(lower)) {
        const from = at;
        at += next[0].length;
        node.clauses.push({ name: lower, args: next[2].trim(), body: read(), src: source.slice(from, at) });
      } else if (next[1] === `/${name}` || next[1] === `end${name}` || (known && [`/${key}`, `end${key}`].includes(lower))) {
        at += next[0].length;
        break;
      } else {
        problems.push(`<<${name}>> 沒有收尾`); // 先遇到外層的收尾
        break;
      }
    }
    open.pop();
    node.end = at;
    return node;
  };

  const nodes = [];
  while (at < source.length) {
    const before = at;
    nodes.push(...read());
    if (at < source.length && at === before) at++; // 配不起來的收尾，跳過
  }
  return { nodes: tidy(nodes), problems };
}

function styled(text) {
  const parts = text.split(';').map((one) => one.trim()).filter(Boolean);
  const found = { id: null, classes: [], css: '' };
  for (const part of parts) {
    if (/^[#.]/.test(part)) {
      for (const [, mark, name] of part.matchAll(/([#.])([\w-]+)/g)) {
        if (mark === '#') found.id = name;
        else found.classes.push(name);
      }
    } else found.css += `${part};`;
  }
  return found;
}

/** [[文字|段落][程式]]、[img[說明|圖][段落][程式]]。 */
export function readBrackets(source, at) {
  const image = /^\[([<>])?img\[/i.exec(source.slice(at, at + 6));
  const parts = [];
  let i = at + (image ? image[0].length : 2);
  for (;;) {
    let depth = 0;
    const from = i;
    for (; i < source.length; i++) {
      const c = source[i];
      if (c === '\n' && !parts.length) return null;
      if ((c === '"' || c === "'") && parts.length && !(image && parts.length === 1)) {
        const end = source.indexOf(c, i + 1);
        if (end > 0) i = end;
      } else if (c === '[') depth++;
      else if (c === ']' && depth-- === 0) break;
    }
    if (i >= source.length) return null;
    parts.push(source.slice(from, i));
    if (source[i + 1] === '[') i += 2;
    else if (source[i + 1] === ']') break;
    else return null;
  }
  const split = (text) => {
    const [arrow, back, pipe] = [text.indexOf('->'), text.indexOf('<-'), text.indexOf('|')];
    if (arrow >= 0) return [text.slice(0, arrow), text.slice(arrow + 2)];
    if (back >= 0) return [text.slice(back + 2), text.slice(0, back)];
    if (pipe >= 0) return [text.slice(0, pipe), text.slice(pipe + 1)];
    return [null, text];
  };
  const [text, target] = split(parts[0]).map((one) => one?.trim());
  const end = i + 2;
  if (!image) return { end, node: { t: 'link', text: text ?? target, target, setter: parts[1]?.trim() || null } };
  const hasLink = parts.length > 1;
  return { end, node: { t: 'img', title: text ?? '', align: { '<': 'left', '>': 'right' }[image[1]] ?? null, target: hasLink ? parts[1].trim() : null, setter: parts[2]?.trim() || null, file: target } };
}

/**
 * 整理一層節點：
 *   nobr、capture、done 只是包著，拆開；跨行的粗體改成標籤，才能一行一行輸出；
 *   沒關的標籤補上、多出來的收尾拿掉（SugarCube 也是在同一層裡找收尾）。
 */
function tidy(nodes, soft = false) {
  const flat = [];
  for (const node of nodes) {
    if (node.t === 'nl' && soft) flat.push({ ...node, soft: true });
    else if (node.t === 'style') {
      const body = tidy(node.body, soft);
      if (body.some((one) => one.t === 'nl' && !one.soft)) flat.push({ t: 'html', name: node.tag, attrs: '', src: `<${node.tag}>` }, ...body, { t: 'html', name: node.tag, close: true, attrs: '', src: `</${node.tag}>` });
      else flat.push({ ...node, body });
    } else if (node.t === 'macro') {
      const inner = soft || node.name === 'nobr';
      const body = node.body && node.name !== 'script' ? tidy(node.body, inner) : node.body;
      const clauses = node.clauses.map((one) => ({ ...one, body: tidy(one.body, inner) }));
      if (['nobr', 'capture', 'done'].includes(node.name) && body) flat.push(...(node.name === 'nobr' ? trim(body) : body));
      else flat.push({ ...node, src: node.src, body, clauses });
    } else flat.push(node);
  }
  return balance(flat);
}

const isSpace = (node) => node.t === 'nl' || (node.t === 'text' && !node.s.trim());
export function trim(nodes) {
  let [from, to] = [0, nodes.length];
  while (from < to && isSpace(nodes[from])) from++;
  while (to > from && isSpace(nodes[to - 1])) to--;
  return nodes.slice(from, to);
}

function balance(nodes) {
  if (!nodes.some((node) => node.t === 'html')) return nodes;
  const out = [];
  const open = [];
  const shut = (item) => out.push({ t: 'html', name: item.name, close: true, attrs: '', src: `</${item.name}>`, mate: item });
  for (const node of nodes) {
    if (node.t !== 'html' || (node.alone && !node.close)) {
      out.push(node);
      continue;
    }
    if (!node.close) {
      if (LOOSE_TAGS.has(node.name) && open.at(-1)?.name === node.name) shut(open.pop());
      const item = { ...node };
      open.push(item);
      out.push(item);
      continue;
    }
    const at = open.findLastIndex((one) => one.name === node.name);
    if (at < 0) continue;
    while (open.length > at + 1) shut(open.pop());
    out.push({ ...node, mate: open.pop() });
  }
  while (open.length) shut(open.pop());
  return out;
}

// ---------------------------------------------------------------------------
// macro 的參數
// ---------------------------------------------------------------------------

/**
 * 參數 → [{ kind, value }]：
 *   text  字；code  要算的（$變數、`算式`、settings.x）；link、img  中括號那一種；number、boolean、null
 */
export function readArgs(text) {
  const found = [];
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i);
      i = end < 0 ? text.length : end + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let end = i + 1;
      while (end < text.length && text[end] !== c) end += text[end] === '\\' ? 2 : 1;
      const inner = text.slice(i + 1, end);
      if (c === '`') found.push({ kind: 'code', value: inner.trim() });
      else found.push({ kind: 'text', value: unquote(inner), quoted: true });
      i = end + 1;
      continue;
    }
    if (c === '[' && (text[i + 1] === '[' || /^\[[<>]?img\[/i.test(text.slice(i, i + 6)))) {
      const link = readBrackets(text, i);
      if (link) {
        found.push({ kind: link.node.t, ...link.node, value: text.slice(i, link.end) });
        i = link.end;
        continue;
      }
    }
    let end = i;
    while (end < text.length && !/\s/.test(text[end])) end++;
    const word = text.slice(i, end);
    i = end;
    if (/^[$_][A-Za-z_$]/.test(word) || /^(?:settings|setup)[.[]/.test(word)) found.push({ kind: 'code', value: word });
    else if (word === 'null' || word === 'undefined') found.push({ kind: 'null', value: 'null' });
    else if (word === 'true' || word === 'false') found.push({ kind: 'boolean', value: word });
    else if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(word)) found.push({ kind: 'number', value: String(Number(word)) });
    else if (/^-?Infinity$|^NaN$/.test(word)) found.push({ kind: 'code', value: word });
    else found.push({ kind: 'text', value: word });
  }
  return found;
}

/** 引號裡的跳脫字元還原。 */
export const unquote = (text) => text.replace(/\\(u[\da-fA-F]{4}|x[\da-fA-F]{2}|.)/gs, (_, c) => (c[0] === 'u' || c[0] === 'x') && c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: '\n', t: '\t', r: '' }[c] ?? c));
