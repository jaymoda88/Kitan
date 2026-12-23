import { Engine } from '../src/core/engine.js';
import { compileNow } from '../src/core/lang.js';
import { Output } from '../src/core/output.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { listAssets, loadDefinition, readStory } from './project.js';

/** 靜態檢查加上亂走測試。回傳 { errors, notes, stats }。 */
export async function check(project, { runs = 60, steps = 250 } = {}) {
  const story = await readStory(project);
  const errors = [...story.errors];
  const notes = [];
  if (errors.length) return { errors, notes, stats: null };

  let definition;
  try {
    definition = await loadDefinition(project);
  } catch (error) {
    notes.push(`game.js 沒辦法在瀏覽器外執行（${error.message.split('\n')[0]}），只檢查了劇本的連結。`);
  }
  const names = new Set(story.passages.map((p) => p.name));
  if (!definition) {
    for (const p of story.passages) for (const { target, line } of p.links) if (!names.has(target)) errors.push(`${p.file}:${line}  連到不存在的段落「${target}」。`);
    return { errors, notes, stats: null };
  }

  const files = [...new Set(story.passages.map((p) => p.file))];
  const live = await Promise.all(files.map(async (file) => compileNow(await readFile(path.join(project.root, 'story', file), 'utf8'), file)));
  const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
  const create = () => new Engine(definition, { plugins: [{ story: live, assets }] });
  const E = create();

  const say = (kind, id, list) => E.unknown(kind, id, list);
  const firstArg = { scene: ['場景', E.scenes], cast: ['NPC', E.npcs], actor: ['立繪', E.actors], mount: ['元件', E.mounts], emote: ['NPC', E.npcs] };
  const declared = Object.keys(E.store.snapshot()).filter((name) => !name.startsWith('_'));
  for (const p of story.passages) {
    const at = (line) => `${p.file}:${line}  `;
    for (const { target, line } of p.links) if (!E.passages.has(target)) errors.push(at(line) + say('段落', target, E.passages.keys()));
    for (const { name, line } of p.vars) if (!E.store.has(name)) errors.push(at(line) + say('狀態', name, declared));
    for (const { name, args, line } of p.calls) {
      if (!E.directives.has(name)) errors.push(at(line) + say('指令', `@${name}`, [...E.directives.keys()].map((k) => `@${k}`)));
      const [kind, map] = firstArg[name] ?? [];
      const id = args[0];
      if (map && id && !id.startsWith('{') && id !== 'none' && !map.has(id)) errors.push(at(line) + say(kind, id, map.keys()));
      if (name === 'sfx' || ((name === 'bgm' || name === 'ambient') && id !== 'stop')) if (id && !id.startsWith('{') && !E.assets.has(id)) errors.push(at(line) + say('聲音檔', id, E.assets.keys()));
    }
  }
  const start = E.config.start ?? E.passages.keys().next().value;
  if (!E.passages.has(start)) errors.push(`game.js 的 start 指到不存在的段落「${start}」。`);
  if (errors.length) return { errors, notes, stats: null };

  // 亂走：用固定種子重複遊玩，找出執行期錯誤、死路與從沒走到的段落。
  const visited = new Set();
  const failures = new Map();
  const deadEnds = new Map();
  let taken = 0;
  let largest = 0;
  for (let run = 0; run < runs; run++) {
    const game = create();
    const trail = [];
    game.on('error', ({ error, where }) => failures.set(`${where}  ${error.message}`, trail.slice(-6)));
    let dice = run + 1;
    const next = (n) => ((dice = (Math.imul(dice, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n;
    if (!game.start(run + 1)) break;
    for (let step = 0; step < steps; step++) {
      let menu;
      try {
        menu = game.menu();
      } catch (error) {
        failures.set(`${error.where ?? game.S._passage}  ${error.message}`, trail.slice(-6));
        break;
      }
      try {
        renderLive(game);
      } catch (error) {
        failures.set(`${game.S._passage} 的即時區塊  ${error.message}`, trail.slice(-6));
      }
      const probes = [...game.probes.values()];
      if (probes.length && next(6) === 0) probes[next(probes.length)](game, next);
      const open = menu.filter((item) => !item.locked);
      if (!open.length) {
        const passage = game.passage(game.S._passage);
        const links = story.passages.find((p) => p.name === passage.name)?.links ?? [];
        if (!passage.tags.includes('結局') && !links.length) deadEnds.set(passage.name, `${passage.file}:${passage.line}  段落「${passage.name}」走到這裡沒有任何可以選的事${menu.length ? '（全部鎖住）' : ''}。如果是結局，請加上 [結局] 標籤。`);
        break;
      }
      const choice = open[next(open.length)];
      trail.push(choice.label.replace(/<[^>]+>/g, ''));
      // 面板操作可能剛好讓這個選項鎖住，那就下一輪重抽；真的出錯才停。
      if (!game.choose(choice.id) && failures.size) break;
      taken++;
    }
    for (const name of Object.keys(game.S._visits)) visited.add(name);
    for (const text of game.warnings) if (!notes.includes(text)) notes.push(text);
    largest = Math.max(largest, JSON.stringify(game.store.snapshot()).length);
  }
  for (const [text, trail] of failures) errors.push(`${text}\n      重現路徑：${trail.join(' → ') || '開場'}`);
  errors.push(...deadEnds.values());
  const included = new Set(story.passages.flatMap((p) => p.links.filter((link) => link.kind === 'include').map((link) => link.target)));
  const never = [...E.passages.keys()].filter((name) => !visited.has(name) && !included.has(name));
  if (never.length) notes.push(`亂走 ${taken} 步都沒走到：${never.join('、')}`);
  return { errors, notes, stats: { passages: E.passages.size, visited: E.passages.size - never.length, runs, taken, largest } };
}

/** 即時區塊平常由畫面層執行；這裡替它跑一遍，錯誤才不會等到玩家看見。 */
function renderLive(game) {
  for (const entry of game.S._log) {
    for (const [, name, index] of entry.html.matchAll(/data-live="([^"]+)\|(\d+)"/g)) {
      const passage = game.passages.get(name);
      if (!passage || name !== game.S._passage) continue;
      const o = new Output(game);
      o.passage = passage;
      game.store.readonly(() => passage.lives[index](game, game.S, game.S._local, game.H, o));
    }
  }
}
