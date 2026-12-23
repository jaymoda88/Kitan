import { Engine } from '../src/core/engine.js';
import { compileNow } from '../src/core/lang.js';
import { startValues } from '../src/core/expr.js';
import { element, isExternal, unescapeHtml as unescape, visibleText } from '../src/core/output.js';
import { isWidget } from '../src/core/parse.js';
import { candidates } from '../src/core/sanitize.js';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { BINDINGS, BUILTIN_ACTIONS, BUILTIN_PANELS, DEFAULT_LAYOUT, OVERLAY, bindName, currentLayout, holds, readLayout } from '../src/core/layout.js';
import { listAssets, loadDefinition, readLayouts, readScripts, readStory, storyFiles } from './project.js';

/** 靜態檢查加上亂走測試。回傳 { errors, notes, stats }。 */
export async function check(project, { runs = 60, steps = 250 } = {}) {
  const story = await readStory(project);
  const errors = [...story.errors];
  const { layouts, notes: skipped } = await readLayouts(project);
  const notes = [...story.notes, ...skipped];
  const remark = (text) => notes.includes(text) || notes.push(text);
  for (const { file, name, line } of story.bare) remark(bareText(`${file}:${line}  `, name));
  if (errors.length) return { errors: sorted(errors), notes, stats: null };

  let definition;
  try {
    definition = await loadDefinition(project);
  } catch (error) {
    notes.push(`game.js 沒辦法在瀏覽器外執行（${error.message.split('\n')[0]}），只檢查了劇本的連結。`);
  }
  const names = new Set(story.passages.filter((p) => !isWidget(p.tags)).map((p) => p.name));
  if (!definition) {
    for (const p of story.passages) for (const { target, line } of p.links) if (!names.has(target) && !isExternal(target)) errors.push(`${p.file}:${line}  連到不存在的段落「${target}」。`);
    return { errors, notes, stats: null };
  }

  const live = await Promise.all((await storyFiles(project)).map(async ({ file, full }) => compileNow(await readFile(full, 'utf8'), file)));
  const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
  const create = () => new Engine(definition, { plugins: [{ story: live, assets, layouts }] });
  const E = create();
  const scripts = await readScripts(project);

  const say = (kind, id, list) => E.unknown(kind, id, list);
  const firstArg = { layout: ['版面', new Map([['default', ''], ...E.layouts])], scene: ['場景', E.scenes], cast: ['NPC', E.npcs], actor: ['立繪', E.actors], mount: ['元件', E.mounts], emote: ['NPC', E.npcs] };
  checkVars();
  const slots = story.passages.flatMap((p) => p.slots.map(({ name }) => name));
  for (const p of story.passages) {
    const at = (line) => `${p.file}:${line}  `;
    for (const { target, line } of p.links) {
      if (E.passages.has(target) || isExternal(target)) continue;
      const wrong = E.piece(target);
      errors.push(at(line) + (wrong ? reasonOf(() => E.passage(target)) : say('段落', target, E.passages.keys())));
    }
    for (const call of p.calls) {
      const { name, args, line } = call;
      const wrong = checkCall(call);
      if (wrong) errors.push(at(line) + wrong);
      if (call.tag) continue;
      const [kind, map] = firstArg[name] ?? [];
      const id = args[0];
      if (map && id && !id.startsWith('{') && id !== 'none' && !map.has(id)) errors.push(at(line) + say(kind, id, map.keys()));
      if (name === 'sfx' || ((name === 'bgm' || name === 'ambient') && id !== 'stop')) if (id && !id.startsWith('{') && !E.assets.has(id)) errors.push(at(line) + say('聲音檔', id, E.assets.keys()));
    }
    for (const { name, line } of p.swaps) {
      if (name.includes('{') || slots.some((slot) => shapeOf(slot).test(name)) || scripts.includes(name)) continue;
      errors.push(at(line) + E.unknown('{slot}', name, slots));
    }
    for (const { line, text } of p.notes) remark(at(line) + text);
    for (const { name, line } of p.bare) {
      if (E.store.has(name)) errors.push(bareText(at(line), name));
      else remark(bareText(at(line), name));
    }
  }

  /** 指令、區塊、元件、句中標記：有沒有這個東西，參數對不對。 */
  function checkCall({ name, args, named, tag, block, live }) {
    if (tag && E.tags.has(name)) return null;
    if (tag && !E.widgets.has(name)) return E.unknownTag(name);
    if (!tag && E.directives.has(name) && !block) return null;
    if (!tag && E.blocks.has(name)) return block ? null : `@${name} 是一整塊的，要用 @/${name} 收尾。`;
    const widget = E.widgets.get(name);
    if (widget) {
      const params = widget.params ?? [];
      const plain = (id) => id.replace(/^_/, '');
      const extra = named.find((id) => !params.some(([one]) => one === plain(id)));
      if (extra) return `元件 @${name} 沒有叫「${extra}」的參數。${params.length ? `它有：${params.map(([id]) => id).join('、')}。` : '它沒有寫 @args。'}`;
      if (live && story.passages.some((one) => one.name === name && one.offers)) return `元件 @${name} 裡有選項，不能放在 @live 裡面：那一塊只能顯示，選項不會出現。`;
      const lost = params.find(([id, fallback], i) => !fallback && i >= args.length && !named.some((one) => plain(one) === id));
      return lost ? `元件 @${name} 少了參數 _${lost[0]}。` : null;
    }
    if (E.directives.has(name)) return `@${name} 不能包內容，後面不用寫 @/${name}。`;
    const known = [...E.directives.keys(), ...E.blocks.keys(), ...E.widgets.keys()].map((id) => `@${id}`);
    return `${E.unknown('指令', `@${name}`, known)}${block ? '它有自己的收尾，可能是外掛的區塊，少裝了外掛？' : ''}`;
  }

  /** 狀態：打錯字的、猜不出起始值的、寫了沒人用的。 */
  function checkVars() {
    const all = Object.keys(E.store.snapshot()).filter((name) => !name.startsWith('_'));
    const declared = new Set(all.filter((name) => !E.guessed.includes(name)));
    const at = (p, line) => `${p.file}:${line}  `;
    if (E.config.strict) {
      for (const p of story.passages) for (const { name, line } of p.vars) if (!E.store.has(name)) errors.push(at(p, line) + say('狀態', name, declared));
      return;
    }
    const written = new Map();
    for (const p of story.passages) for (const write of p.writes) written.set(write.name, [...(written.get(write.name) ?? []), { ...write, p }]);
    const inCode = (name) => new RegExp(`(?<![\\p{ID_Continue}$])${name.replace(/\$/g, '\\$&')}(?![\\p{ID_Continue}$])`, 'u').test(scripts);
    const { unclear } = startValues([...written.values()].flat(), E.store.snapshot());
    const uses = new Map();
    for (const p of story.passages) {
      for (const { name, line, times } of p.vars) {
        if (E.store.has(name) && !written.has(name)) continue;
        if (!written.has(name)) {
          if (!inCode(name)) errors.push(`${at(p, line)}${say('狀態', name, new Set([...all, ...written.keys()]))}劇本裡沒有任何地方寫過它。`);
          continue;
        }
        uses.set(name, (uses.get(name) ?? 0) + times);
        // 同一段裡先寫再讀，或在 [初始] 裡寫過，就不需要起始值。
        const first = written.get(name).filter((write) => write.p === p).map((write) => write.line);
        if (!unclear.has(name) || E.openings.has(p.name) || Math.min(...first) <= line || inCode(name)) continue;
        if (written.get(name).some((write) => E.openings.has(write.p.name))) continue;
        const { p: from, line: where, code } = written.get(name)[0];
        const why = unclear.get(name).length > 1 ? '，有的地方寫成這種，有的地方寫成那種' : '';
        errors.push(`${at(from, where)}看不出「${name}」一開始該是什麼${why}（${code}），可是 ${p.file}:${line} 會先讀到它。請在 [初始] 段落或 game.js 的 state 寫一個起始值。`);
        unclear.delete(name);
      }
    }
    for (const [name, writes] of written) {
      if (declared.has(name) || writes.some((write) => write.read) || (uses.get(name) ?? 0) > writes.length || inCode(name)) continue;
      remark(`${at(writes[0].p, writes[0].line)}寫了「${name}」，但沒有任何地方用到它。`);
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
  if (errors.length) return { errors: sorted(errors), notes, stats: null };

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
    // 面板的操作、文字裡的輸入框：不是選項，但會影響選項。
    const probes = [...game.probes.values(), fillIn];
    const probe = () => probes[next(probes.length)](game, next);
    const clock = new Map(); // 假時鐘：每個計時還剩多久
    if (!game.start(run + 1)) break;
    for (let step = 0; step < steps; step++) {
      if (next(3) === 0) probe();
      let ways;
      try {
        ways = waysOut(game);
        // 選項全鎖住時，面板操作可能會解開。
        for (let i = 0; i < 20 && !ways.open.length && (probes.length > 1 || ways.fields); i++) {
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
      const timer = soonest(game, clock);
      if (timer && (!open.length || next(4) === 0)) {
        trail.push(`（等 ${timer.ms / 1000} 秒）`);
        if (!game.tick(timer.id)) break;
        taken++;
        continue;
      }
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

/** 玩家現在能做的事：沒鎖住的選項，加上目前文字裡還能按的 [[連結]] 和還沒點開的 {reveal}。 */
function waysOut(game) {
  const menu = game.menu();
  const open = menu.filter((item) => !item.locked).map((item) => ({ name: item.label.replace(/<[^>]+>/g, ''), go: () => game.choose(item.id) }));
  const { html, broken } = visibleText(game);
  const seen = withoutHidden(html);
  const links = new Map([...seen.matchAll(/ data-goto="([^"]*)"(?: data-act="([^"]*)")?/g)].map(([whole, name, act]) => [whole, { name: unescape(name), act: act && unescape(act) }]));
  for (const { name, act } of links.values()) open.push({ name: `[[${name}]]`, go: () => (act ? game.choose(act) : game.go(name)) });
  for (const [, id] of seen.matchAll(/ data-reveal="([^"]*)"/g)) open.push({ name: '（點開文字）', go: () => game.reveal(id) });
  // 版面沒有選項區，也沒有別的路，玩家其實按不到。
  const layout = currentLayout(game);
  const byLayout = layout.goto.length + layout.action.filter(({ name }) => !BUILTIN_ACTIONS.includes(name)).length;
  const hidden = menu.some((item) => !item.locked && !item.placed) && open.length === menu.filter((item) => !item.locked && !item.placed).length && !byLayout && !holds(layout, 'choices', 'center');
  return { open, hidden, locked: menu.length > 0, broken, fields: seen.includes(' data-input="'), html: html + menu.map((item) => item.label + (item.hint ?? '')).join('') };
}

/** 拿掉 {reveal} 裡還沒點開的部分。 */
function withoutHidden(html) {
  for (let at = html.indexOf('<span hidden>'); at >= 0; at = html.indexOf('<span hidden>', at)) html = html.slice(0, at) + html.slice(element(html, at).end);
  return html;
}

/** 下一個會到的計時。 */
function soonest(game, clock) {
  const timers = game.S._timers;
  for (const id of clock.keys()) if (!timers.some((one) => one.id === id)) clock.delete(id);
  if (!timers.length) return null;
  for (const { id, ms } of timers) if (!clock.has(id)) clock.set(id, ms);
  const [id, wait] = [...clock].sort((a, b) => a[1] - b[1])[0];
  for (const [key, left] of clock) clock.set(key, left - wait);
  const timer = timers.find((one) => one.id === id);
  clock.set(id, timer.ms);
  return { id, ms: wait };
}

/** 替玩家亂填文字裡的輸入框。 */
function fillIn(game, next) {
  const html = withoutHidden(visibleText(game).html);
  for (const match of html.matchAll(/<(\w+)\b((?:"[^"]*"|'[^']*'|[^>"'])*?) data-input="([^"]*)"((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    if (next(2)) continue;
    const [whole, tag, before, json, after] = match;
    const spec = JSON.parse(unescape(json));
    const attr = (name) => unescape(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(before + after)?.slice(1).find((one) => one !== undefined) ?? '');
    const pick = (list) => list[next(list.length)];
    const type = attr('type').toLowerCase();
    let value;
    if (spec.list) value = pick(spec.list)[1];
    else if (tag === 'select') {
      const options = [...html.slice(match.index + whole.length, html.indexOf('</select', match.index)).matchAll(/<option\b([^>]*)>([^<]*)/g)];
      if (!options.length) continue;
      value = pick(options.map(([, attrs, label]) => unescape(/\svalue\s*=\s*["']?([^"'>]*)/.exec(attrs)?.[1] ?? label.trim())));
    } else if (spec.kind === 'check') value = pick([spec.on, spec.off]);
    else if (spec.kind === 'radio') value = spec.on;
    else if (type === 'checkbox') value = next(2) === 1;
    else if (type === 'radio') value = attr('value');
    else if (type === 'number' || type === 'range') {
      const low = Number(attr('min') || 0);
      const high = Number(attr('max') || low + 100);
      const by = Number(attr('step')) || 1;
      value = pick([low, high, low + next(Math.floor((high - low) / by) + 1) * by]);
    } else value = pick(['', '阿福', 'A', '一段很長很長的字'.repeat(4), '<b>&"\'']).slice(0, Number(attr('maxlength')) || undefined);
    game.put(spec, value);
  }
}

/** 有 {…} 的名稱 → 樣子對得上就算。 */
const shapeOf = (text) => new RegExp(`^${text.split(/\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's');

const reasonOf = (run) => {
  try {
    run();
  } catch (error) {
    return error.message;
  }
  return '';
};

const bareText = (at, name) => `${at}「$${name}」會原樣印出來。要印它的值請寫 {$${name}}；真的要印錢字號就寫 \\$。`;

/** 照檔名和行號排，讀起來才是從上到下。 */
function sorted(errors) {
  const place = (text) => /^(.+?):(\d+) /.exec(text)?.slice(1) ?? ['\uffff', 0];
  return errors.map((text) => [text, ...place(text)]).sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] < b[1] ? -1 : 1)).map(([text]) => text);
}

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
  const fits = ({ path: pattern }) => shapeOf(pattern).test(file);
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
