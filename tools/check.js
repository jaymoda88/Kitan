import { Engine } from '../src/core/engine.js';
import { compileNow } from '../src/core/lang.js';
import { renderLive } from '../src/core/output.js';
import { candidates } from '../src/core/sanitize.js';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { BINDINGS, BUILTIN_ACTIONS, BUILTIN_PANELS, DEFAULT_LAYOUT, OVERLAY, bindName, currentLayout, holds, readLayout } from '../src/core/layout.js';
import { isExternal } from '../src/core/output.js';
import { listAssets, loadDefinition, readLayouts, readStory } from './project.js';

/** 靜態檢查加上亂走測試。回傳 { errors, notes, stats }。 */
export async function check(project, { runs = 60, steps = 250 } = {}) {
  const story = await readStory(project);
  const errors = [...story.errors];
  const { layouts, notes: skipped } = await readLayouts(project);
  const notes = [...story.notes, ...skipped];
  const remark = (text) => notes.includes(text) || notes.push(text);
  if (errors.length) return { errors, notes, stats: null };

  let definition;
  try {
    definition = await loadDefinition(project);
  } catch (error) {
    notes.push(`game.js 沒辦法在瀏覽器外執行（${error.message.split('\n')[0]}），只檢查了劇本的連結。`);
  }
  const names = new Set(story.passages.map((p) => p.name));
  if (!definition) {
    for (const p of story.passages) for (const { target, line } of p.links) if (!names.has(target) && !isExternal(target)) errors.push(`${p.file}:${line}  連到不存在的段落「${target}」。`);
    return { errors, notes, stats: null };
  }

  const files = [...new Set(story.passages.map((p) => p.file))];
  const live = await Promise.all(files.map(async (file) => compileNow(await readFile(path.join(project.root, 'story', file), 'utf8'), file)));
  const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
  const create = () => new Engine(definition, { plugins: [{ story: live, assets, layouts }] });
  const E = create();

  const say = (kind, id, list) => E.unknown(kind, id, list);
  const firstArg = { layout: ['版面', new Map([['default', ''], ...E.layouts])], scene: ['場景', E.scenes], cast: ['NPC', E.npcs], actor: ['立繪', E.actors], mount: ['元件', E.mounts], emote: ['NPC', E.npcs] };
  const declared = Object.keys(E.store.snapshot()).filter((name) => !name.startsWith('_'));
  for (const p of story.passages) {
    const at = (line) => `${p.file}:${line}  `;
    for (const { target, line } of p.links) if (!E.passages.has(target) && !isExternal(target)) errors.push(at(line) + say('段落', target, E.passages.keys()));
    for (const { name, line } of p.vars) if (!E.store.has(name)) errors.push(at(line) + say('狀態', name, declared));
    for (const { name, args, line } of p.calls) {
      if (!E.directives.has(name)) errors.push(at(line) + say('指令', `@${name}`, [...E.directives.keys()].map((k) => `@${k}`)));
      const [kind, map] = firstArg[name] ?? [];
      const id = args[0];
      if (map && id && !id.startsWith('{') && id !== 'none' && !map.has(id)) errors.push(at(line) + say(kind, id, map.keys()));
      if (name === 'sfx' || ((name === 'bgm' || name === 'ambient') && id !== 'stop')) if (id && !id.startsWith('{') && !E.assets.has(id)) errors.push(at(line) + say('聲音檔', id, E.assets.keys()));
    }
  }
  for (const p of story.passages) {
    for (const { path: file, line } of p.assets) {
      if (file.includes('{')) continue; // 有變數的要實際走到才知道
      const lost = E.lost(file);
      if (lost) errors.push(`${p.file}:${line}  ${lost}`);
    }
  }
  errors.push(...checkLayouts(E, say), ...(await checkThemes(project, story.passages, remark)));
  for (const [name, html] of E.layouts) {
    if (!holds(readLayout(html), 'choices', 'center')) remark(`版面「${name}」沒有放選項區（data-panel="choices"）。用這個版面的段落，要靠內文連結或版面上的按鈕才能往下走。`);
  }
  const start = E.config.start ?? E.passages.keys().next().value;
  if (!E.passages.has(start)) errors.push(`game.js 的 start 指到不存在的段落「${start}」。`);
  if (errors.length) return { errors, notes, stats: null };

  // 亂走：用固定種子重複遊玩，找出執行期錯誤、死路與從沒走到的段落。
  const visited = new Set();
  const failures = new Map();
  const deadEnds = new Map();
  const browserOnly = await vendorNames(project);
  let taken = 0;
  let largest = 0;
  for (let run = 0; run < runs; run++) {
    const game = create();
    const trail = [];
    const fail = (error, where) => {
      // 傳統 script 套件只存在瀏覽器裡，這裡叫不到不代表寫錯。
      const missing = /^(\S+) is not defined$/.exec(error.message)?.[1];
      if (missing && browserOnly(missing)) remark(`${where}  用到瀏覽器裡的 ${missing}，這一段要自己在瀏覽器測。`);
      else failures.set(`${where}  ${error.message}`, trail.slice(-6));
    };
    game.on('error', ({ error, where }) => fail(error, where));
    // 當場記下來：@restart 會把造訪紀錄清空。
    game.on('enter', ({ passage, o }) => void (o.dest === null && visited.add(passage.name))); // 被改道的不算走到
    let dice = run + 1;
    const next = (n) => ((dice = (Math.imul(dice, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n;
    const probes = [...game.probes.values()];
    const probe = () => probes[next(probes.length)](game, next);
    if (!game.start(run + 1)) break;
    for (let step = 0; step < steps; step++) {
      if (probes.length && next(6) === 0) probe();
      let ways;
      try {
        ways = waysOut(game);
        // 選項全鎖住時，面板操作可能會解開。
        for (let i = 0; i < 20 && probes.length && !ways.open.length; i++) {
          probe();
          ways = waysOut(game);
        }
      } catch (error) {
        fail(error, error.where ?? game.S._passage);
        break;
      }
      const { open, hidden, locked, broken, html } = ways;
      if (hidden) failures.set(`段落「${game.S._passage}」用的版面「${game.S._layout ?? 'default'}」沒有選項區，玩家會卡住。請在版面裡加上 data-panel="choices"。`, trail.slice(-6));
      for (const file of mediaIn(html)) {
        const lost = game.lost(file);
        if (lost) failures.set(`${madeBy(story.passages, game.S._passage, file)}  ${lost}`, trail.slice(-6));
      }
      if (broken) fail(broken, `${game.S._passage} 的即時區塊`);
      if (!open.length) {
        const passage = game.passage(game.S._passage);
        if (!passage.tags.includes('結局')) deadEnds.set(passage.name, `${passage.file}:${passage.line}  段落「${passage.name}」走到這裡沒有任何可以選的事${locked ? '（全部鎖住）' : ''}。如果是結局，請加上 [結局] 標籤。`);
        break;
      }
      const way = open[next(open.length)];
      trail.push(way.name);
      if (!way.go()) break;
      taken++;
    }
    for (const text of game.warnings) remark(text);
    largest = Math.max(largest, JSON.stringify(game.store.snapshot()).length);
  }
  for (const [text, trail] of failures) errors.push(`${text}\n      重現路徑：${trail.join(' → ') || '開場'}`);
  errors.push(...deadEnds.values());
  const included = new Set(story.passages.flatMap((p) => p.links.filter((link) => link.kind === 'include').map((link) => link.target)));
  const never = [...E.passages.keys()].filter((name) => !visited.has(name) && !included.has(name));
  if (never.length) notes.push(`亂走 ${taken} 步都沒走到：${never.join('、')}`);
  return { errors, notes, stats: { passages: E.passages.size, visited: E.passages.size - never.length, runs, taken, largest } };
}

/** 玩家現在能做的事：沒鎖住的選項，加上目前文字裡還能按的 [[連結]]。 */
function waysOut(game) {
  const menu = game.menu();
  const open = menu.filter((item) => !item.locked).map((item) => ({ name: item.label.replace(/<[^>]+>/g, ''), go: () => game.choose(item.id) }));
  const { html, broken } = visibleText(game);
  const targets = new Set([...html.matchAll(/ data-goto="([^"]*)"/g)].map(([, name]) => unescape(name)));
  for (const name of targets) open.push({ name: `[[${name}]]`, go: () => game.go(name) });
  // 版面沒有選項區，也沒有別的路，玩家其實按不到。
  const layout = currentLayout(game);
  const byLayout = layout.goto.length + layout.action.filter(({ name }) => !BUILTIN_ACTIONS.includes(name)).length;
  const hidden = menu.some((item) => !item.locked) && !targets.size && !byLayout && !holds(layout, 'choices', 'center');
  return { open, hidden, locked: menu.length > 0, broken, html: html + menu.map((item) => item.label + (item.hint ?? '')).join('') };
}

/** 目前這一段看得到的文字。即時區塊平常由畫面層執行，這裡替它跑一遍，錯誤才不會等到玩家看見。 */
function visibleText(game) {
  let html = '';
  let broken = null;
  for (const entry of game.S._log) {
    if (entry.passage !== game.S._passage) continue;
    html += entry.html;
    for (const [, live, scope] of entry.html.matchAll(/data-live="([^"]+)"(?: data-scope="([^"]+)")?/g)) {
      try {
        html += renderLive(game, { live: unescape(live), scope: scope && unescape(scope) }) ?? '';
      } catch (error) {
        broken = error;
      }
    }
  }
  return { html, broken };
}

const unescape = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]);

/** 版面和面板的名字有沒有對上。 */
function checkLayouts(E, say) {
  const found = [];
  const panels = new Map([...Object.entries(BUILTIN_PANELS), ...E.panels].filter(([, def]) => def !== false));
  for (const id of E.config.layout?.hide ?? []) panels.delete(id);
  const regions = new Set([...readLayout(DEFAULT_LAYOUT).region.map((one) => one.name), OVERLAY]);
  for (const [name, html] of E.layouts) {
    const layout = readLayout(html);
    const errors = { push: (line, text) => found.push({ name, line, text }) };
    for (const { name: region } of layout.region) regions.add(region);
    const seen = new Set();
    for (const { name: id, line } of layout.panel) {
      if (!panels.has(id)) errors.push(line, say('面板', id, panels.keys()));
      if (seen.has(id)) errors.push(line, `面板「${id}」放了兩次。一塊面板只能在一個地方。`);
      seen.add(id);
    }
    for (const { name: raw, line } of layout.bind) {
      const id = bindName(raw);
      if (!(id in BINDINGS) && !E.store.has(id.split('.')[0])) errors.push(line, say('狀態', id, [...Object.keys(E.store.snapshot()).filter((key) => !key.startsWith('_')), ...Object.keys(BINDINGS)]));
    }
    for (const { name: id, line } of layout.action) if (!BUILTIN_ACTIONS.includes(id) && !E.actions.has(id)) errors.push(line, say('按鈕功能', id, [...BUILTIN_ACTIONS, ...E.actions.keys()]));
    for (const { name: target, line } of layout.goto) if (!E.passages.has(target)) errors.push(line, say('段落', target, E.passages.keys()));
    for (const file of mediaIn(html)) {
      const lost = E.lost(file);
      if (lost) errors.push(html.slice(0, html.indexOf(file)).split('\n').length, lost);
    }
  }
  const errors = found.sort((a, b) => (a.name === b.name ? a.line - b.line : 0)).map(({ name, line, text }) => `layouts/${name}.html:${line}  ${text}`);
  for (const [id, def] of panels) {
    const region = def.region ?? BUILTIN_PANELS[id]?.region ?? 'right';
    if (!regions.has(region)) errors.push(`面板「${id}」要放在「${region}」，但沒有這一區。${say('區', region, regions)}可以用的有 ${[...regions].join('、')}。`);
  }
  return errors;
}

/** @theme 用到的名字，樣式裡要真的有。 */
async function checkThemes({ root }, passages, remark) {
  const used = passages.flatMap((p) => p.calls.filter((call) => call.name === 'theme').map((call) => ({ name: call.args[0], at: `${p.file}:${call.line}` })));
  if (!used.length) return [];
  const css = await readFile(path.join(root, 'style.css'), 'utf8').catch(() => '');
  for (const { name, at } of used) {
    if (!name || name.startsWith('{') || ['default', 'light', 'dark'].includes(name) || css.includes(name)) continue;
    remark(`${at}  style.css 裡沒有提到配色「${name}」，換過去不會有變化。寫法是 [data-theme="${name}"] { --m-bg: … }`);
  }
  return [];
}

/** 畫面上的圖片與影音用到哪些檔案。 */
function mediaIn(html) {
  const found = new Set();
  for (const [, attrs] of html.matchAll(/<(?:img|video|audio|source|track|image)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    for (const [, name, value] of attrs.matchAll(/\s(src|poster|srcset|href)\s*=\s*"([^"]*)"/g)) {
      const text = unescape(value);
      if (name === 'srcset') for (const [file] of candidates(text)) found.add(file);
      else found.add(text);
    }
  }
  return found;
}

/** 這個檔名是哪一行印出來的：找寫法對得上的那一行，例如 hero/{$服裝}.png。 */
function madeBy(passages, name, file) {
  const fits = ({ path: pattern }) => new RegExp(`^${pattern.split(/\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's').test(file);
  for (const p of [...passages].sort((a, b) => (b.name === name) - (a.name === name))) {
    const hit = p.assets.find((asset) => asset.path.includes('{') && fits(asset));
    if (hit) return `${p.file}:${hit.line}`;
  }
  const here = passages.find((p) => p.name === name);
  return `${here?.file}:${here?.line}（${name}）`;
}

/** vendor/ 裡的傳統 script 有沒有提到這個全域名稱。 */
async function vendorNames(project) {
  const dir = path.join(project.root, 'vendor');
  const files = await readdir(dir, { recursive: true }).catch(() => []);
  const code = (await Promise.all(files.filter((file) => file.endsWith('.js')).map((file) => readFile(path.join(dir, file), 'utf8')))).join('\n');
  return (name) => code.includes(name);
}
