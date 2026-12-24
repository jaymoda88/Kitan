/**
 * 段落地圖（kitan dev 的 /map）：每一段是一格，箭頭是選項和連結通到哪。
 * 斷掉的連結、走進去出不來的段落、沒有人連過去的段落都標出來；點一下，開著的遊戲就跳到那一段。
 */
import { BUILTIN_DIALOGS, readLayout } from '../src/core/layout.js';
import { boardOf, isOpening, isWidget, tagged } from '../src/core/parse.js';
import { isExternal } from '../src/core/output.js';
import { loadDefinition, readLayouts, readScripts, readStory } from './project.js';

const W = 170;
const H = 40;
const GAP_X = 70;
const GAP_Y = 18;

/**
 * 每一段的種類、連到哪、有沒有問題。start 是第一段，scripted 是用程式畫的視窗，
 * known 說明這一段是不是在劇本以外的地方用到，framed 是不是版面上固定的一塊，exits 是不是隨時都有路可走（例如版面上有「回家」按鈕）。
 */
export function mapOf(passages, { start = null, scripted = [], known = () => false, framed = () => false, exits = false } = {}) {
  const byName = new Map(passages.map((one) => [one.name, one]));
  const nodes = new Map();
  for (const one of passages) {
    const kind = isWidget(one.tags) ? '元件' : isOpening(one.tags) ? '初始' : boardOf(one.tags)?.tag.split(/[:：]/)[0] ?? (tagged(one.tags, 'ending') ? '結局' : '段落');
    nodes.set(one.name, { name: one.name, kind, at: `${one.file}:${one.line}`, tags: one.tags, trouble: [] });
  }
  const edges = [];
  const add = (from, to, kind, at) => {
    if (!edges.some((edge) => edge.from === from && edge.to === to && edge.kind === kind)) edges.push({ from, to, kind, at });
  };
  for (const one of passages) {
    for (const { target, line, kind } of one.links) {
      if (isExternal(target)) continue;
      const at = `${one.file}:${line}`;
      if (!byName.has(target)) {
        if (kind === 'dialog' && [...scripted, ...BUILTIN_DIALOGS].includes(target)) continue; // 用程式畫的視窗
        if (!nodes.has(target)) nodes.set(target, { name: target, kind: '沒有這段', at, tags: [], trouble: ['連到不存在的段落'] });
      }
      add(one.name, target, kind, at);
    }
    for (const { name, line } of one.calls) if (isWidget(byName.get(name)?.tags ?? [])) add(one.name, name, 'include', `${one.file}:${line}`);
  }

  // 元件、引入的段落裡的選項，也算是用它的那一段的出路
  const wayOut = (name, seen = new Set()) => {
    if (seen.has(name)) return false;
    seen.add(name);
    const one = byName.get(name);
    if (!one) return false;
    return one.offers || one.leaves || edges.some((edge) => edge.from === name && edge.kind === 'include' && wayOut(edge.to, seen));
  };
  const first = start ?? passages.find((one) => !isWidget(one.tags) && !isOpening(one.tags) && !boardOf(one.tags))?.name;
  // 側欄、頁首頁尾上的連結，哪一段都看得到
  const always = exits || passages.some((one) => boardOf(one.tags) && one.leaves);
  const opened = new Set(edges.filter(({ kind }) => kind !== 'go').map(({ to }) => to));
  for (const node of nodes.values()) {
    if (node.kind !== '段落') continue;
    if (framed(node.name) && !edges.some(({ to }) => to === node.name)) {
      node.kind = '面板';
      continue;
    }
    if (!always && !wayOut(node.name) && !opened.has(node.name)) node.trouble.push('走進來就沒有出路（結局請標 [結局]）');
    if (node.name !== first && !edges.some(({ to, from }) => to === node.name && from !== node.name) && !known(node.name)) node.trouble.push('沒有任何地方連到這裡');
  }
  return { nodes: [...nodes.values()], edges, first };
}

/** 排位置：離開頭幾步就放第幾欄；從開頭走不到的排在下面。 */
export function arrange({ nodes, edges, first }) {
  const depth = new Map();
  const visit = (roots) => {
    const queue = roots.filter((name) => !depth.has(name));
    for (const name of queue) depth.set(name, 0);
    for (let i = 0; i < queue.length; i++) {
      for (const { from, to } of edges) {
        if (from !== queue[i] || depth.has(to)) continue;
        depth.set(to, depth.get(from) + 1);
        queue.push(to);
      }
    }
    return queue;
  };
  const groups = [visit([first].filter(Boolean))];
  const others = nodes.filter(({ name }) => !depth.has(name) && !edges.some(({ to }) => to === name)).map(({ name }) => name);
  groups.push(visit(others), visit(nodes.map(({ name }) => name)));
  const spot = new Map();
  let top = 0;
  for (const group of groups) {
    const columns = [];
    for (const name of group) (columns[depth.get(name)] ??= []).push(name);
    // 每一欄照「誰連過來」的平均高度排，線才不會亂交叉
    columns.forEach((names, x) => {
      const pull = (name) => {
        const from = edges.filter(({ to, from: source }) => to === name && spot.has(source)).map(({ from: source }) => spot.get(source).y);
        return from.length ? from.reduce((sum, y) => sum + y, 0) / from.length : 0;
      };
      names.map((name, i) => [name, pull(name), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([name], i) => spot.set(name, { x: x * (W + GAP_X), y: top + i * (H + GAP_Y) }));
    });
    top += Math.max(0, ...columns.map((names) => names?.length ?? 0)) * (H + GAP_Y) + (group.length ? 30 : 0);
  }
  return { spot, width: Math.max(...[...spot.values()].map(({ x }) => x + W), W), height: Math.max(top, H) };
}

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function curve(a, b) {
  const [x1, y1, y2] = [a.x + W, a.y + H / 2, b.y + H / 2];
  if (b.x > a.x) return `M${x1} ${y1}C${x1 + GAP_X * 0.6} ${y1} ${b.x - GAP_X * 0.6} ${y2} ${b.x - 4} ${y2}`;
  // 往回走的從下面繞，才不會壓在格子上
  const low = Math.max(y1, y2) + H * 0.5 + 6;
  return `M${a.x + W / 2} ${a.y + H}C${a.x + W / 2} ${low + 14} ${b.x + W / 2} ${low + 14} ${b.x + W / 2} ${b.y + H + 4}`;
}

const LINES = { go: '走過去', dialog: '開視窗', include: '放進來', tip: '提示框' };

export async function mapPage(project) {
  const { passages, errors } = await readStory(project);
  if (errors.length && !passages.length) throw new Error(errors.join('\n'));
  const definition = await loadDefinition(project).catch(() => ({}));
  const { layouts } = await readLayouts(project);
  const scripts = await readScripts(project);
  const found = Object.values(layouts).map(readLayout);
  // game.js 的 layout: { 左: '背包' }
  const zones = [definition.layout, ...Object.values(definition.layouts ?? {})].flatMap((one) => (one && typeof one === 'object' ? Object.values(one).flat() : []));
  const panels = new Set([...zones, ...found.flatMap(({ passage }) => passage.map(({ name }) => name))]);
  const placed = new Set([...panels, ...found.flatMap(({ goto }) => goto.map(({ name }) => name))]);
  const known = (name) => placed.has(name) || ["'", '"', '`'].some((mark) => scripts.includes(`${mark}${name}${mark}`));
  const parts = [definition, ...(definition.plugins ?? [])];
  const leaves = (action) => Boolean(action.goto) || /\bgoto\(|\.go\(/.test(String(action.run));
  const exits = found.some(({ goto }) => goto.length) || parts.some(({ actions }) => Object.values(actions ?? {}).some(leaves));
  const map = mapOf(passages, { start: definition.start, scripted: parts.flatMap(({ dialogs }) => Object.keys(dialogs ?? {})), known, framed: (name) => panels.has(name), exits });
  const { spot, width, height } = arrange(map);
  const boxes = map.nodes.map(({ name, kind, at, tags, trouble }) => {
    const { x, y } = spot.get(name);
    const plain = kind === '段落' || kind === '結局' || kind === '沒有這段';
    const title = [at, ...tags.map((tag) => `[${tag}]`), ...trouble].join('\n');
    return `<button class="node${trouble.length ? ' bad' : ''}${kind === '沒有這段' ? ' gone' : ''}${name === map.first ? ' first' : ''}" style="left:${x}px;top:${y}px" data-name="${escape(name)}"${kind === '段落' || kind === '結局' ? ' data-go' : ''} title="${escape(title)}"><b>${escape(name)}</b>${plain && kind !== '結局' ? '' : `<i>${kind}</i>`}</button>`;
  });
  const paths = map.edges.map(({ from, to, kind, at }) => `<path class="${kind}" data-from="${escape(from)}" data-to="${escape(to)}" d="${curve(spot.get(from), spot.get(to))}"><title>${escape(`${from} → ${to}　${at}`)}</title></path>`);
  const troubles = map.nodes.filter((node) => node.trouble.length).map(({ name, at, trouble }) => `<li><a href="#" data-show="${escape(name)}">${escape(name)}</a>　${escape(trouble.join('；'))}　<small>${escape(at)}</small></li>`);
  return `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>${escape(project.title)} 段落地圖</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; background: #10191b; color: #e6e2d4; font: 14px/1.6 system-ui, sans-serif; }
header { position: sticky; inset: 0 0 auto; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; padding: 12px 20px; background: #182528; border-bottom: 1px solid #2d4146; }
h1 { font-size: 16px; margin: 0; }
input { font: inherit; color: inherit; background: #10191b; border: 1px solid #2d4146; border-radius: 4px; padding: 4px 10px; }
#said { color: #97a6a3; }
.key { display: flex; gap: 14px; color: #97a6a3; }
.key svg { vertical-align: middle; margin-right: 4px; }
ul { margin: 0; padding: 12px 20px 0 36px; color: #e8a08c; }
a { color: inherit; } small { color: #97a6a3; }
#map { position: relative; margin: 30px 40px 60px; }
#map svg { position: absolute; inset: 0; overflow: visible; }
path { fill: none; stroke: #55717a; stroke-width: 1.5; marker-end: url(#tip); }
path.dialog { stroke: #ee8148; stroke-dasharray: 6 4; } path.include { stroke: #86b8ab; stroke-dasharray: 2 4; } path.tip { stroke: #97a6a3; stroke-dasharray: 1 5; }
.node { position: absolute; box-sizing: border-box; width: ${W}px; height: ${H}px; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 12px; font: inherit; color: inherit; text-align: start; background: #203135; border: 1px solid #2d4146; border-radius: 4px; }
.node[data-go] { cursor: pointer; } .node[data-go]:hover { border-color: #ee8148; }
.node b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .node i { flex: none; font-style: normal; font-size: 12px; color: #97a6a3; }
.node.first { border-color: #86b8ab; } .node.bad { border-color: #e8a08c; color: #e8a08c; } .node.gone { border-style: dashed; background: none; }
#map.is-focus :is(.node, path):not(.on) { opacity: .16; }
</style>
<header><h1>${escape(project.title)}</h1><span>${map.nodes.length} 格</span><input type="search" placeholder="找段落" aria-label="找段落">
<span class="key">${Object.entries(LINES).map(([kind, text]) => `<span><svg width="30" height="8"><path class="${kind}" d="M0 4H24"/></svg>${text}</span>`).join('')}</span><span id="said" role="status">點一格，開著的遊戲就跳到那一段。</span></header>
${troubles.length ? `<ul>${troubles.join('')}</ul>` : ''}
<div id="map" style="width:${width}px;height:${height}px"><svg width="${width}" height="${height}"><defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" style="fill:#97a6a3;stroke:none;marker-end:none"/></marker></defs>${paths.join('')}</svg>${boxes.join('')}</div>
<script>
const map = document.querySelector('#map'), said = document.querySelector('#said'), search = document.querySelector('input');
const channel = new BroadcastChannel('kitan-dev');
let waiting = 0;
channel.onmessage = ({ data }) => { if (!data.went) return; clearTimeout(waiting); said.textContent = '遊戲跳到「' + data.went + '」了。'; };
/** 只亮這幾格和連著它們的線。 */
function focusOn(names) {
  map.classList.toggle('is-focus', names !== null);
  const near = new Set(names ?? []);
  for (const path of map.querySelectorAll('path[data-from]')) {
    const on = names?.some((name) => name === path.dataset.from || name === path.dataset.to) ?? false;
    path.classList.toggle('on', on);
    if (on) near.add(path.dataset.from).add(path.dataset.to);
  }
  for (const node of map.querySelectorAll('.node')) node.classList.toggle('on', near.has(node.dataset.name));
}
map.addEventListener('pointerover', ({ target }) => { const node = target.closest('.node'); if (!search.value) focusOn(node ? [node.dataset.name] : null); });
search.addEventListener('input', () => {
  const word = search.value.trim();
  const hits = [...map.querySelectorAll('.node')].filter((node) => node.dataset.name.includes(word));
  focusOn(word ? hits.map((node) => node.dataset.name) : null);
  if (word) hits[0]?.scrollIntoView({ block: 'center', inline: 'center' });
});
document.addEventListener('click', (event) => {
  const show = event.target.closest('[data-show]');
  if (show) { event.preventDefault(); search.value = show.dataset.show; search.dispatchEvent(new Event('input')); return; }
  const node = event.target.closest('.node[data-go]');
  if (!node) return;
  const { name } = node.dataset;
  channel.postMessage({ go: name });
  // 沒有開著的遊戲回答，就開一個
  clearTimeout(waiting);
  waiting = setTimeout(() => { said.textContent = '沒有開著的遊戲，開了一個新的。'; open('/?start=' + encodeURIComponent(name), 'kitan-game'); }, 400);
});
</script>`;
}
