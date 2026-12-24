import { existsSync } from 'node:fs';
import { sameWords } from '../src/core/oldname.js';
import { Engine } from '../src/core/engine.js';
import { Store } from '../src/core/store.js';
import { compileNow } from '../src/core/lang.js';
import { PLACES, builtins, placeOf, sideOf } from '../src/core/builtins.js';
import { startValues } from '../src/core/expr.js';
import { brief, dialogOf, element, isExternal, unescapeHtml as unescape, visibleText, windowOf } from '../src/core/output.js';
import { boardOf, isWidget, readClick, tagged } from '../src/core/parse.js';
import { candidates } from '../src/core/sanitize.js';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { ZONE_NAMES, compose, regionOf } from '../src/core/presets.js';
import { BINDINGS, BUILTIN_ACTIONS, BUILTIN_DIALOGS, BUILTIN_PANELS, OVERLAY, PRESET_NAMES, allLayouts, bindName, currentLayout, hasLayout, holds, layoutOf, readLayout } from '../src/core/layout.js';
import { shapeOf as outline } from '../src/view/areas.js';
import { filesOf } from '../src/view/preload.js';
import { Places, checkCss, checkDefinition, checkFiles, checkHtml, doubleKeys, effectNames, near, noComments, scriptsInData, slips, unplayable, wrongLang } from './lint.js';
import { bundle, listAssets, loadDefinition, readData, readLangs, readLayouts, readScripts, readStory, scriptFiles, storyFiles } from './project.js';
import { TEXT_FX } from '../src/view/text-fx.js';
import { compileAll } from '../src/core/lang.js';
import { mix } from '../src/core/mix.js';
import { split } from '../src/core/parse.js';
import { Words, readCells } from '../src/core/words.js';
import { collect, damage, isStale } from './words.js';

/** 靜態檢查加上亂走測試。回傳 { errors, notes, stats }。 */
export async function check(project, { runs = 60, steps = 250 } = {}) {
  const story = await readStory(project);
  const errors = [...story.errors];
  const { layouts, notes: skipped } = await readLayouts(project);
  const { data, errors: wrong, notes: about, files: dataFiles, texts } = await readData(project);
  const { langs, files: langFiles, texts: langTexts, errors: wrongWords, notes: aboutWords } = await readLangs(project);
  errors.push(...wrong, ...wrongWords);
  const notes = [...story.notes, ...about, ...skipped, ...aboutWords];
  const remark = (text) => notes.includes(text) || notes.push(text);
  const code = await scriptFiles(project);
  const files = await checkFiles(project, { scripts: code.map(([, text]) => text).join('\n') });
  errors.push(...files.errors);
  files.notes.forEach(remark);
  for (const [file, text] of Object.entries(texts)) if (/\.json$/i.test(file)) for (const { key, line } of doubleKeys(text)) errors.push(`data/${file}:${line}  「${key}」寫了兩次，前面那個會被蓋掉。`);
  for (const lang of Object.keys(langs)) {
    const bad = wrongLang(lang);
    if (bad) errors.push(`lang/${langFiles[lang][0]}  ${bad}`);
  }
  const titles = new Set(story.passages.map((p) => p.name));
  const wanted = new Set(story.passages.flatMap((p) => p.links.map(({ target }) => target)).filter((name) => !titles.has(name)));
  for (const [file, source] of story.sources) {
    const slip = slips(source, titles, wanted, code.map(([, text]) => text).join('\n'));
    for (const [line, text] of slip.errors) errors.push(`${file}:${line}  ${text}`);
    for (const [line, text] of slip.notes) remark(`${file}:${line}  ${text}`);
  }
  const inData = scriptsInData({ passages: story.passages, sources: story.sources, data, files: dataFiles, texts });
  errors.push(...inData.errors);
  /** .kitan 的段落，加上資料檔裡當劇本印的文字。 */
  const all = [...story.passages, ...inData.passages];
  for (const { file, name, line } of story.bare) remark(bareText(`${file}:${line}  `, name));
  if (story.errors.length || wrong.length || wrongWords.length || inData.errors.length) return { errors: sorted([...new Set(errors)]), notes, stats: null };

  const every = new Set(story.passages.map((p) => p.name));
  /** game.js 有問題時，至少把連錯的段落一起說。 */
  const linksOnly = () => {
    const names = new Set(story.passages.filter((p) => !isWidget(p.tags) && !boardOf(p.tags)).map((p) => p.name));
    for (const p of all) for (const { target, line, kind } of p.links) if (!(kind === 'tip' ? every : names).has(target) && !isExternal(target) && kind !== 'dialog') errors.push(`${p.file}:${line}  連到不存在的段落「${target}」。`);
    return { errors: sorted([...new Set(errors)]), notes, stats: null };
  };
  if (!story.passages.length) return { errors: ['還沒有任何段落。在 story/ 放一個 .kitan 檔，第一行寫 :: 段落名稱。', ...errors], notes, stats: null };

  const fromVendor = await vendorNames(project);
  const fakes = new Set();
  try {
    return await inspect();
  } finally {
    for (const name of fakes) delete globalThis[name];
  }

  async function inspect() {
    let definition;
    try {
      definition = await loadDefinition(project, { fakes, extra: fromVendor });
    } catch (error) {
      errors.push(...(error.lines ?? [`game.js  ${error.message.split('\n')[0]}`]));
      return linksOnly();
    }
    if (fakes.size) remark(`game.js 一開始就用到瀏覽器的 ${[...fakes].join('、')}。這裡沒有瀏覽器，用假的代替，跟它有關的要自己開來看。`);
    const places = new Places(code, existsSync(path.join(project.root, project.place)) ? await readFile(path.join(project.root, project.place), 'utf8') : '', project.place);

    const sources = await Promise.all((await storyFiles(project)).map(async ({ file, full }) => ({ file, text: await readFile(full, 'utf8') })));
    const live = sources.map(({ file, text }) => compileNow(text, file));
    const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
    // 每種語言各備一份劇本。亂走時輪流用，譯文裡的程式才跑得到
    const first = definition.lang ?? project.config.lang ?? 'zh-Hant';
    const tongues = Object.entries(langs).filter(([code]) => code !== first).map(([code, rows]) => {
      const table = new Words(rows);
      return { code, table, story: mix({ story: live.flat(), files: sources.map(({ file, text }) => [file, text]), words: table }).story };
    });
    const create = (tongue = null) => new Engine(definition, { plugins: [{ story: tongue?.story ?? live, assets, layouts, data: structuredClone(data) }], ...(tongue ? { lang: tongue.code, table: tongue.table } : {}) });
    // 真的打包一次：樣式裡的圖、沒裝的套件、shell.html 這些，打包時才知道
    const bundled = [];
    try {
      const { warnings } = await bundle(project, { inline: false, minify: false });
      bundled.push(...warnings);
    } catch (error) {
      if (!error.friendly) throw error;
      bundled.push(...error.message.split('\n').filter(Boolean));
    }
    errors.push(...bundled.map((text) => places.pin(text)));
    let E;
    try {
      E = create();
      new Store({ schema: E.schema, strict: false, depth: 1 }).replace(E.initialState());
    } catch (error) {
      errors.push(places.blame(error.message));
      return linksOnly();
    }
    const scripts = code.map(([, text]) => text).join('\n');
    /** 只看程式，不看註解；HTML 只看 data- 和 {…} 裡的。vendor/ 的套件也可能會改狀態。 */
    const running = [...(await scriptFiles(project, { vendor: true }))].map(([file, text]) => (/\.html$/.test(file) ? [...text.matchAll(/data-[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)|\{[^{}]*\}/g)].map(([part]) => (/^data-(?:bind|goto|passage)/.test(part) ? '' : part)).join('\n') : noComments(text))).join('\n');
    const styles = [];
    for (const file of await readdir(project.root)) if (/\.css$/.test(file)) styles.push([file, await readFile(path.join(project.root, file), 'utf8')]);
    const about = checkDefinition(definition, E, places);
    errors.push(...about.errors, ...(await checkCss(styles, scripts, E.layouts, [...story.sources.values(), JSON.stringify(data), ...code.filter(([file]) => /\.[jt]sx?$/.test(file)).map(([, text]) => text)].join('\n'))));
    about.notes.forEach(remark);
    await checkWords();

    const say = (kind, id, list) => E.unknown(kind, id, list);
    const firstArg = { layout: ['版面', { has: (name) => hasLayout(E, name), keys: () => ['default', ...E.layouts.keys(), ...PRESET_NAMES] }], scene: ['場景', E.scenes], cast: ['NPC', E.npcs], actor: ['立繪', E.actors], mount: ['元件', E.mounts], emote: ['NPC', E.npcs], show: ['立繪', E.actors], hide: ['立繪', { has: (name) => name === 'all' || E.actors.has(name), keys: () => ['all', ...E.actors.keys()] }] };
    checkVars();
    checkClicks();
    // setting('難度') 和 {#setting 難度} 的名字
    const effects = await effectNames(styles);
    for (const { file, text } of sources) {
      text.split('\n').forEach((one, i) => {
        for (const [, , name] of one.matchAll(/(?<![\p{ID_Continue}$.])setting\(\s*(['"])(.+?)\1\s*\)/gu)) if (!E.settings.rules.has(name)) errors.push(`${file}:${i + 1}  ${say('設定', name, E.settings.rules.keys())}`);
        // data.商品 的名字。寫在一般文字裡的 data. 不算
        for (const { index, 1: name } of one.matchAll(/(?<![\p{ID_Continue}$.])data\.([\p{ID_Start}_][\p{ID_Continue}]*)/gu)) {
          if (Object.hasOwn(E.data, name) || /(?:\(|,|^|\s)data\s*(?:,[^()]*)?\)?\s*=>/.test(one) || !(/^\s*@/.test(one) || one.lastIndexOf('{', index) > one.lastIndexOf('}', index))) continue;
          errors.push(`${file}:${i + 1}  ${say('資料', `data.${name}`, Object.keys(E.data).map((key) => `data.${key}`))}`);
        }
      });
    }
    // recall('破關') 的名字：要有地方 @remember 過
    const recalled = new Set(all.flatMap((p) => p.memories.filter((one) => !one.gone).map(({ name }) => name)));
    const known = (name) => recalled.has(name) || new RegExp(`(['"\`])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`).test(scripts);
    for (const { file, text } of sources) {
      text.split('\n').forEach((one, i) => {
        for (const [, , name] of one.matchAll(/(?<![\p{ID_Continue}$.])recall\(\s*(['"])(.+?)\1/gu)) if (!known(name)) errors.push(`${file}:${i + 1}  ${say('記憶', name, recalled)}沒有任何地方用 @remember 記過它。`);
      });
    }
    for (const p of all) for (const { name, line, gone } of p.memories) if (gone && name !== 'all' && !known(name)) errors.push(`${p.file}:${line}  ${say('記憶', name, recalled)}`);
    /** 劇本裡當場列出來的播放清單：@playlist 旅途 甲.mp3 乙.mp3 play */
    const listed = new Set(all.flatMap((p) => p.calls.filter(({ name, args }) => name === 'playlist' && args.slice(1).some((word) => /^[{$_]/.test(word) || E.audio.track(word))).map(({ args }) => args[0])));
    const slots = all.flatMap((p) => p.slots.map(({ name }) => name));
    for (const p of all) {
      const at = (line) => `${p.file}:${line}  `;
      for (const { target, line, kind } of p.links) {
        if (isExternal(target)) continue;
        if (kind === 'dialog' || kind === 'tip') {
          const [piece, scripted] = [story.passages.find((one) => one.name === target), kind === 'dialog' && (E.dialogs.has(target) || BUILTIN_DIALOGS.includes(target))];
          if (!piece && !scripted) errors.push(at(line) + say(kind === 'dialog' ? '視窗或段落' : '段落', target, [...every, ...(kind === 'dialog' ? [...E.dialogs.keys(), ...BUILTIN_DIALOGS] : [])]));
          else if (kind === 'tip' && piece.offers) remark(`${at(line)}提示框只能看，「${target}」裡的選項不會出現。要能按就開成視窗：[[文字->@dialog ${target}]]`);
          continue;
        }
        if (E.passages.has(target)) continue;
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
        const wrongSound = checkSound(call);
        if (wrongSound) errors.push(at(line) + wrongSound);
        if (name === 'cast') checkCast(call, at(line));
        if (name === 'show' || name === 'look') checkPose(call, at(line));
        if (name === 'effect' && id && !/^[{$_]/.test(id) && !effects.has(id)) {
          const text = `${at(line)}${say('效果', id, effects)}自己的效果要在樣式裡寫 .do-${id}。`;
          if (near(id, effects)) errors.push(text);
          else remark(text);
        }
      }
      for (const { name, line } of p.effects) if (!E.textFx.has(name) && !Object.hasOwn(TEXT_FX, name)) errors.push(at(line) + say('文字特效', name, [...E.textFx.keys(), ...Object.keys(TEXT_FX)]));
      const people = [...E.npcs, ...E.actors].flatMap(([id, def]) => [id, def.name].filter(Boolean));
      for (const { name, mood, line } of p.speakers) {
        const looks = Object.keys(E.actors.get(name)?.looks ?? {});
        if (mood && near(mood, looks)) remark(`${at(line)}「${name}」沒有叫「${mood}」的表情，只有「${near(mood, looks)}」。是不是打錯？`);
        const who = !people.includes(name) && near(name, people);
        if (who) remark(`${at(line)}說話的是「${name}」，可是人物裡只有「${who}」。是不是打錯？`);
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

    /** @cast 的站位和動作。 */
    function checkCast({ args: [id], given = {} }, at) {
      const npc = E.npcs.get(id);
      if (!npc) return;
      const spots = [...E.scenes.values()].flatMap((scene) => Object.keys(scene.spots ?? {}));
      for (const [kind, name, list] of [['站位', given.spot, spots], ['動作', given.act, Object.keys(npc.acts ?? {})]]) {
        if (!name || /^[{$_]/.test(name) || !list.length || list.includes(name) || name === 'idle') continue;
        if (near(name, list)) errors.push(at + say(kind, name, list));
        else remark(at + say(kind, name, list));
      }
    }

    /** @show 顏 微笑 at=左 from=右、@look 微笑：表情、站哪、從哪邊來有沒有打錯。 */
    function checkPose({ name, args, given = {} }, at) {
      const unsure = (word) => word === undefined || /^[{$_]/.test(word);
      if (E.directives.get(name) !== builtins.directives[name]) return;
      const own = name === 'show' || (args.length > 1 && E.actors.has(args[0]));
      const poses = own ? args.slice(1).filter((word) => word !== 'flip') : args.slice(0, 1);
      const people = own ? [E.actors.get(args[0])].filter(Boolean) : [...E.actors.values()];
      const looks = new Set(['reset', ...people.flatMap((def) => Object.keys(def.looks ?? {}))]);
      if (people.length && !unsure(poses[0]) && !looks.has(poses[0])) errors.push(at + say('表情組合', poses[0], looks));
      if (name !== 'show') return;
      if (!unsure(given.at) && placeOf(given.at) === undefined) errors.push(`${at}${say('舞台位置', given.at, PLACES.keys())}也可以寫 0 到 100，0 是最左邊。`);
      if (!unsure(given.from) && !sideOf(given.from)) errors.push(at + say('進場的方向', given.from, ['左', '右', '下', 'none']));
    }

    /** 場景上可以點的地方：@click 的名字要找得到，areas 的形狀要對，寫了要有人用。 */
    function checkClicks() {
      const clicks = all.flatMap((p) => p.clicks.map((one) => ({ ...one, at: `${p.file}:${one.line}  ` })));
      for (const [id, def] of E.actions) if (typeof def?.click === 'string') clicks.push({ name: readClick(def.click).at, at: `${places.of(['actions', id, 'click']) ?? 'game.js'}  ` });
      const areas = [...E.scenes].flatMap(([scene, def]) => Object.entries(def.areas ?? {}).map(([name, area]) => ({ scene, name, area })));
      const names = new Set([...areas.map(({ name }) => name), ...E.npcs.keys()]);
      const open = clicks.some(({ name }) => name.includes('{'));
      for (const { name, at } of clicks) {
        if (name.includes('{') || names.has(name)) continue;
        errors.push(`${at}${say('場景上的地方', name, names)}可以點的地方寫在場景的 areas，也可以直接寫 NPC 的名稱。`);
      }
      const isPoint = (one) => Array.isArray(one) && one.length === 2 && one.every(Number.isFinite);
      for (const { scene, name, area } of areas) {
        const at = `${places.of(['scenes', scene, 'areas', name]) ?? places.of(['scenes', scene]) ?? 'game.js'}  場景「${scene}」的 areas「${name}」`;
        const box = Array.isArray(area) && area.length === 4 && area.every(Number.isFinite);
        if (!box && !(Array.isArray(area) && area.length > 2 && area.every(isPoint))) {
          errors.push(`${at}要寫成 [x, y, 寬, 高]，或三個以上的點 [[x, y], [x, y], [x, y]]。`);
          continue;
        }
        const { box: [x, y, w, h] } = outline(area);
        const [W, H] = E.scenes.get(scene).size;
        if (x >= W || y >= H || x + w <= 0 || y + h <= 0) errors.push(`${at}整塊在場景外面，場景是 ${W}×${H}。`);
        else if (!open && !clicks.some((one) => one.name === name)) remark(`${at}沒有選項用到。在選項底下寫 @click ${name} 才點得到。`);
      }
    }

    /** 翻譯：漏翻的、動到程式的、換掉之後編譯不過的、連結指錯的。 */
    async function checkWords() {
      if (!tongues.length) return;
      const units = collect({ sources: story.sources, E, definition, scripts, layouts, lang: first });
      for (const { code, table } of tongues) {
        const where = `lang/${langFiles[code][0]}`;
        const own = new Map(units.map((unit) => [sameWords(unit.text), unit]));
        for (const [from, to] of langs[code]) {
          const wrong = String(to).trim() && own.has(sameWords(from).normalize('NFC').trim()) && damage(from, to);
          if (wrong) errors.push(`${rowOf(code, from)}  「${brief(from)}」：${wrong}（${own.get(sameWords(from).normalize('NFC').trim()).where}）`);
        }
        for (const [file, source] of story.sources) {
          for (const piece of split(source, file)) {
            let before;
            try {
              [before] = compileAll([piece]).passages;
              const [after] = compileAll([piece], table).passages;
              const targets = new Set(before.links.map(({ target }) => target));
              for (const { target, line } of after.links) if (!targets.has(target) && !isExternal(target)) errors.push(`${rowOf(code, target)}  ${file}:${line} 的譯文把連結指到「${target}」，原文沒有連到那裡。-> 後面的段落名稱不要翻；沒有寫 -> 的，請改成 [[譯文->段落名稱]]。`);
            } catch (error) {
              if (before) errors.push(`${rowOf(code, source.split('\n')[error.line - 1]?.trim().replace(/^[+*]\s+/, '') ?? '')}  ${file}:${error.line} 的譯文看不懂：${error.reason ?? error.message}`);
            }
          }
        }
        const counted = units.filter((unit) => unit.kind !== '值');
        const empty = counted.filter((unit) => table.look(unit.text) === undefined);
        if (empty.length) remark(`${where}  還有 ${empty.length} 句沒翻（共 ${counted.length} 句），會顯示原文。例如「${brief(empty[0].text)}」（${empty[0].where}）。執行 kitan lang ${code} 會補進表裡。`);
        const stale = await staleIn(project, langFiles[code]);
        if (stale) remark(`${where}  ${stale} 句的原文改過，譯文還是舊的。看完把備註欄清掉就不會再提醒。`);
      }
    }

    /** 這段字在翻譯檔的哪一行。 */
    function rowOf(code, text) {
      for (const file of langFiles[code]) {
        const at = langTexts[file].indexOf(/\.json$/i.test(file) ? JSON.stringify(text).slice(1, -1) : text.replaceAll('"', '""'));
        if (text && at >= 0) return `lang/${file}:${langTexts[file].slice(0, at).split('\n').length}`;
      }
      return `lang/${langFiles[code][0]}`;
    }

    /** 不是現成的文字（接起來的、寫在程式裡的）裡有選項：別人匯入你的存檔時會認不得，先說。 */
    function lateText(game, text) {
      if (/[{}<>@[\]()`=\\]/.test(text) && /^[ \t]*[+*]\s/m.test(text) && !game.ours(text)) remark(`當劇本印的文字「${brief(text)}」不在 data/ 裡，裡面又有選項。玩家匯入別人給的存檔後，這些選項會暫時不見，要再走進那一段才會出現。放進 data/ 就沒有這個問題。`);
    }

    /** 聲音的指令：檔名、群組、動作有沒有打錯。{變數} 要跑起來才知道。 */
    function checkSound({ name, args }) {
      if (!['sfx', 'bgm', 'ambient', 'audio', 'playlist'].includes(name)) return null;
      const unsure = (word) => /^[{$_]/.test(word);
      if (name === 'audio' || name === 'playlist') return reasonOf(() => E.audio.parse(name, args, { unsure, known: listed }));
      const file = args.find((word) => !['stop', ...(name === 'sfx' ? [] : ['play', 'pause', 'loop', 'unloop', 'mute', 'unmute'])].includes(word));
      return file && !unsure(file) && !E.audio.track(file) ? say('聲音檔', file, E.audio.names()) : file && !unsure(file) && E.assets.has(file) ? unplayable(file, 'sound') : null;
    }

    /** game.js 的 audio：列出來的檔案和音軌都要在。 */
    function checkAudio() {
      for (const [name, { sources, channel }] of E.audio.tracks) {
        for (const file of sources) {
          const lost = E.lost(file);
          if (lost) errors.push(`game.js 的 audio.tracks「${name}」：${lost}`);
        }
        if (channel && !E.settings.rules.has(`volume.${channel}`)) errors.push(`game.js 的 audio.tracks「${name}」：沒有「volume.${channel}」這條設定，請在 settings 加上。`);
      }
      for (const [name, list] of E.audio.groups) for (const one of list) if (!E.audio.track(one)) errors.push(`game.js 的 audio.groups「${name}」：${say('聲音', one, E.audio.names())}`);
      for (const [name, list] of E.audio.lists) for (const { name: one } of list) if (!E.audio.track(one)) errors.push(`game.js 的 audio.lists「${name}」：${say('聲音', one, E.audio.names())}`);
    }

    /** 指令、區塊、元件、句中標記：有沒有這個東西，參數對不對。 */
    function checkCall({ name, args, named, tag, block, live }) {
      if (tag && E.tags.has(name)) return name === 'setting' && args[0] && !args[0].startsWith('{') && !E.settings.rules.has(args[0]) ? say('設定', args[0], E.settings.rules.keys()) : null;
      if (tag && !E.widgets.has(name)) return E.unknownTag(name);
      if (!tag && name === 'dialog' && E.widgets.has(args[0])) return checkParams(E.widgets.get(args[0]), args.slice(1), named.filter((id) => !['title', 'class', 'close'].includes(id)));
      if (!tag && E.directives.has(name) && !block) return null;
      if (!tag && E.blocks.has(name)) return block ? null : `@${name} 是一整塊的，要用 @/${name} 收尾。`;
      const widget = E.widgets.get(name);
      if (widget) {
        if (live && story.passages.some((one) => one.name === name && one.offers)) return `元件 @${name} 裡有選項，不能放在 @live 裡面：那一塊只能顯示，選項不會出現。`;
        return checkParams(widget, args, named);
      }
      if (E.directives.has(name)) return `@${name} 不能包內容，後面不用寫 @/${name}。`;
      const known = [...E.directives.keys(), ...E.blocks.keys(), ...E.widgets.keys()].map((id) => `@${id}`);
      return `${E.unknown('指令', `@${name}`, known)}${block ? '它有自己的收尾，可能是外掛的區塊，少裝了外掛？' : ''}`;
    }

    function checkParams({ name, params = [] }, args, named) {
      const plain = (id) => id.replace(/^_/, '');
      const extra = named.find((id) => !params.some(([one]) => one === plain(id)));
      if (extra) return `元件 @${name} 沒有叫「${extra}」的參數。${params.length ? `它有：${params.map(([id]) => id).join('、')}。` : '它沒有寫 @args。'}`;
      const lost = params.find(([id, fallback], i) => !fallback && i >= args.length && !named.some((one) => plain(one) === id));
      return lost ? `元件 @${name} 少了參數 _${lost[0]}。` : null;
    }

    /** 狀態：打錯字的、猜不出起始值的、寫了沒人用的。 */
    function checkVars() {
      const known = Object.keys(E.store.snapshot()).filter((name) => !name.startsWith('_'));
      const declared = new Set(known.filter((name) => !E.guessed.includes(name)));
      const at = (p, line) => `${p.file}:${line}  `;
      if (E.config.strict) {
        for (const p of all) for (const { name, line } of p.vars) if (!E.store.has(name)) errors.push(at(p, line) + say('狀態', name, declared));
        return;
      }
      const written = new Map();
      for (const p of all) for (const write of p.writes) written.set(write.name, [...(written.get(write.name) ?? []), { ...write, p }]);
      // E.S[`k${n}`] 這種組出來的名稱
      const built = [...running.matchAll(/S\[`([^`]*\$\{[^`]*)`\]/g)].map(([, text]) => shapeOf(text.replaceAll('${', '{')));
      const inCode = (name) => built.some((shape) => shape.test(name)) || new RegExp(`(?<![\\p{ID_Continue}$])${name.replace(/\$/g, '\\$&')}(?![\\p{ID_Continue}$])`, 'u').test(running);
      // 引擎開場時只看 .kitan 猜起始值，資料檔裡的劇本要印出來才編譯
      for (const [name, writes] of written) {
        const early = writes.every(({ p }) => p.data) && !E.store.has(name) && !inCode(name) && writes.find((write) => /[-+*/%]=|\+\+|--/.test(write.code));
        if (early) errors.push(`${at(early.p, early.line)}「${name}」只有資料檔裡的劇本寫過，一開始還沒有值，加減會變成 NaN。請在 [初始] 段落或 game.js 的 state 寫一個起始值。`);
      }
      const { unclear } = startValues([...written.values()].flat(), E.store.snapshot());
      const uses = new Map();
      for (const p of all) {
        for (const { name, line, times } of p.vars) {
          if (E.store.has(name) && !written.has(name)) continue;
          if (!written.has(name)) {
            if (!inCode(name)) errors.push(`${at(p, line)}${say('狀態', name, new Set([...known, ...written.keys()]))}劇本裡沒有任何地方寫過它。`);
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
        const like = near(name, [...uses.keys(), ...declared].filter((one) => one !== name));
        remark(`${at(writes[0].p, writes[0].line)}寫了「${name}」，但沒有任何地方用到它。${like ? `是不是要用「${like}」？` : ''}`);
      }
    }
    checkTemps();
    checkFields();
    for (const p of all) {
      for (const { path: file, line } of p.assets) {
        if (file.includes('{')) continue; // 有變數的要實際走到才知道
        const lost = E.lost(file);
        if (lost) errors.push(`${p.file}:${line}  ${lost}`);
        else if (E.asset(file) && unplayable(file)) errors.push(`${p.file}:${line}  ${unplayable(file)}`);
      }
    }
    if (Array.isArray(definition.preload) || typeof definition.preload === 'string') {
      for (const file of [definition.preload].flat()) if (!filesOf(file, E.assets.keys()).some((one) => E.lost(one) === null)) errors.push(`game.js 的 preload：${say('素材', file, E.assets.keys())}`);
    }
    checkAudio();
    errors.push(...checkLayouts(E, say, remark, places), ...(await checkThemes(project, all, remark)));
    for (const [name, html] of allLayouts(E)) {
      if (!holds(readLayout(html), 'choices', 'center')) remark(`版面「${name}」沒有放選項區（data-panel="choices"）。用這個版面的段落，要靠內文連結或版面上的按鈕才能往下走。`);
      if (all.some((p) => p.calls.some((one) => one.name === 'show')) && !holds(readLayout(html), 'stage', 'center')) remark(`版面「${name}」沒有放舞台（data-panel="stage"）。用這個版面的段落，@show 請上來的人看不到。`);
    }
    const start = E.config.start ?? E.passages.keys().next().value;
    if (!E.passages.has(start)) errors.push(`game.js 的 start：指到不存在的段落「${start}」。`);
    if (errors.length) return { errors: sorted([...new Set(errors.map((text) => places.pin(text)))]), notes, stats: null };

    // 亂走：用固定種子重複遊玩，找出執行期錯誤、死路與從沒走到的段落。
    const visited = new Set();
    const failures = new Map();
    const deadEnds = new Map();
    let taken = 0;
    let largest = 0;
    let memory = {}; // 上一輪記住的。隔一輪帶著它玩，第二輪才有的內容也走得到
    for (let run = 0; run < runs; run++) {
      const tongue = [null, ...tongues][run % (tongues.length + 1)];
      const game = create(tongue);
      const spoken = tongue ? `（${tongue.code}）` : '';
      if (run % 2) for (const [name, value] of Object.entries(memory)) game.memory.set(name, value);
      const trail = [];
      const fail = (error, where) => {
        // 傳統 script 套件只存在瀏覽器裡，這裡叫不到不代表寫錯。
        const missing = /^(\S+) is not defined$/.exec(error.message)?.[1];
        if (missing && fromVendor(missing)) remark(`${where}  用到瀏覽器裡的 ${missing}，這一段要自己在瀏覽器測。`);
        else failures.set(inFile(`${where}${spoken}  ${error.message}`), trail.slice(-6));
      };
      game.on('error', ({ error, where }) => fail(error, where));
      // 當場記下來：@restart 會把造訪紀錄清空。
      game.on('enter', ({ passage, o }) => void (o.dest === null && visited.add(passage.name))); // 被改道的不算走到
      let dice = run + 1;
      const next = (n) => ((dice = (Math.imul(dice, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n;
      if (run) shuffleSettings(game, next); // 第一輪用預設值，之後每輪換一組
      // 面板的操作、文字裡的輸入框：不是選項，但會影響選項。
      const probes = [...game.probes.values(), fillIn];
      const probe = () => probes[next(probes.length)](game, next);
      const clock = new Map(); // 假時鐘：每個計時還剩多久
      if (!game.start(run + 1)) break;
      for (let step = 0; step < steps; step++) {
        let ways;
        try {
          if (next(3) === 0) probe();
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
        for (const id of game.npcs.keys()) {
          const at = reasonable(() => game.whereabouts(id)?.at);
          const want = at && !game.scenes.has(at) && near(at, game.scenes.keys());
          if (want) failures.set(`${places.of(['npcs', id]) ?? 'game.js'}  NPC「${id}」要去的場景「${at}」不存在。是不是要用「${want}」？`, trail.slice(-6));
        }
        const { open, hidden, locked, broken, html, dialog } = ways;
        for (const { name } of game.S._dialogs) visited.add(name);
        if (hidden) failures.set(`段落「${game.S._passage}」用的版面「${game.S._layout ?? 'default'}」沒有選項區，玩家會卡住。請在版面裡加上 data-panel="choices"。`, trail.slice(-6));
        if (html.includes('[object Object]')) failures.set(`${madeBy(story.passages, game.S._passage, '[object Object]')}  印出來的是「[object Object]」：大括號裡是一整個物件，要寫到欄位，例如 {$人物.名字}。`, trail.slice(-6));
        for (const file of mediaIn(html)) {
          const lost = game.lost(file);
          if (lost) failures.set(`${madeBy(story.passages, game.S._passage, file)}  ${lost}`, trail.slice(-6));
        }
        if (broken) fail(broken, broken.where ?? `${game.S._passage} 的即時區塊`);
        const timer = soonest(game, clock);
        if (timer && (!open.length || next(4) === 0)) {
          trail.push(`（等 ${timer.ms / 1000} 秒）`);
          if (!game.tick(timer.id)) break;
          taken++;
          continue;
        }
        const [cue] = dialog ? [] : game.audio.cues();
        if (cue && (!open.length || next(4) === 0)) {
          trail.push('（等聲音播完）');
          if (!game.audio.ended(cue)) break;
          taken++;
          continue;
        }
        if (!open.length && dialog) {
          const { file, line } = game.piece(dialog.name);
          deadEnds.set(dialog.name, `${file}:${line}  視窗「${dialog.name}」關不掉（close=false），裡面也沒有可以選的事，玩家會卡在這裡。`);
          break;
        }
        if (!open.length) {
          const passage = game.passage(game.S._passage);
          if (!tagged(passage.tags, 'ending')) deadEnds.set(passage.name, `${passage.file}:${passage.line}  段落「${passage.name}」走到這裡沒有任何可以選的事${locked ? '（全部鎖住）' : ''}。如果是結局，請加上 [結局] 標籤。`);
          break;
        }
        // 面板的按鈕隨時都在，不然每一步都在丟東西，主線走不遠
        let side = [];
        try {
          if (!dialog) side = waysAside(game);
        } catch (error) {
          fail(error, error.where ?? game.S._passage);
          break;
        }
        const way = side.length && next(5) === 0 ? side[next(side.length)] : open[next(open.length)];
        trail.push(way.name);
        try {
          if (!way.go()) break;
        } catch (error) {
          const from = game.passage(game.S._passage);
          const spot = story.passages.find((p) => p.name === from.name)?.turns?.[0];
          fail(error, spot ? `${from.file}:${spot.line}（${from.name}）` : `${from.file}（${from.name}）`);
          break;
        }
        taken++;
      }
      for (const text of game.warnings) {
        // 印出 undefined：多半是名稱打錯。程式裡提到過的變數可能在瀏覽器裡才有值，只提醒
        if (text.includes('（undefined）') && !maybeLater(text)) failures.set(inFile(text), trail.slice(-6));
        else remark(inFile(text));
      }
      memory = { ...memory, ...game.memory.all() };
      for (const text of game.scripts) lateText(game, text);
      largest = Math.max(largest, JSON.stringify(game.store.snapshot()).length);
    }
    for (const [text, trail] of failures) errors.push(`${text}\n      重現路徑：${trail.join(' → ') || '開場'}`);
    errors.push(...deadEnds.values());
    // 在 JavaScript 裡用 api.passage(el, '名稱')、api.dialog('名稱')、E.open('名稱') 畫的
    const drawn = new Set([...scripts.matchAll(/\b(?:passage|dialog|open)\(\s*(?:[^()'"`]*,\s*)?(['"`])(.+?)\1/g)].map((match) => match[2]));
    const included = new Set(story.passages.flatMap((p) => p.links.filter((link) => link.kind === 'include' || link.kind === 'tip').map((link) => link.target)));
    for (const html of allLayouts(E).values()) for (const { name } of readLayout(html).passage) included.add(name);
    // 版面上的按鈕亂走時不會按，那些段落不算漏掉
    for (const html of allLayouts(E).values()) for (const [, , to] of html.matchAll(/data-goto\s*=\s*(["'])(?:@dialog\s+)?(.*?)\1/g)) included.add(to.split(/\s+/)[0]).add(to);
    for (const name of BUILTIN_DIALOGS) included.add(name);
    const never = [...E.passages.keys()].filter((name) => !visited.has(name) && !included.has(name) && !drawn.has(name));
    // 沒有任何地方連過去的，跟有路但沒碰到的，是兩回事
    const linked = new Set(all.flatMap((p) => p.links.map(({ target }) => target)));
    const words = all.some((p) => p.turns.length) ? story.sources.map(([, text]) => text.replace(/^::.*$/gm, '')).join('\n') + running : running;
    const alone = never.filter((name) => !linked.has(name) && !words.includes(name));
    const missed = never.filter((name) => !alone.includes(name));
    if (alone.length) notes.push(`沒有任何地方連過去：${alone.map((name) => `${name}（${E.passages.get(name).file}:${E.passages.get(name).line}）`).join('、')}`);
    if (missed.length) notes.push(`亂走 ${taken} 步都沒走到：${missed.join('、')}。有路，只是沒碰到；條件很難湊到的段落要自己試。`);
    return { errors, notes, stats: { passages: E.passages.size, visited: E.passages.size - never.length, runs, taken, largest } };

    /** 訊息說的是「資料裡的文字第幾行」，換成資料檔的行號。 */
    function inFile(text) {
      for (const p of inData.passages) {
        const mark = new RegExp(`^.*?文字「${brief(p.text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}」第 (\\d+) 行`, 's');
        const hit = mark.exec(text);
        if (hit) return `${p.file}:${p.at(Number(hit[1]))} ${text.slice(hit[0].length)}`;
      }
      return text;
    }

    /** 那一行印的東西，會不會是要在瀏覽器裡跑過才有。 */
    function maybeLater(text) {
      const [, file, line] = /^(\S+?):(\d+)/.exec(inFile(text)) ?? [];
      const row = story.sources.find(([name]) => name === file)?.[1].split('\n')[line - 1] ?? '';
      return [...row.matchAll(/\$([\p{ID_Start}_][\p{ID_Continue}]*)/gu)].some(([, name]) => new RegExp(`S\\.${name}(?![\\p{ID_Continue}$])`, 'u').test(running)) || fakes.size > 0;
    }

    /** _變數：全部劇本都沒有設過的，就是打錯。 */
    function checkTemps() {
      const sets = new Set(all.flatMap((p) => [...p.sets, ...p.params.map((one) => one.name ?? one[0]), ...p.calls.flatMap(({ named }) => named.map((name) => name.replace(/^_/, '')))]));
      for (const [, text] of story.sources) for (const [, name] of text.matchAll(/@for\s+(?:_[\p{ID_Continue}]+\s*,\s*)?_([\p{ID_Continue}]+)/gu)) sets.add(name);
      for (const p of all) {
        const told = new Set();
        for (const { name, line } of p.reads) {
          if (sets.has(name) || told.has(name) || new RegExp(`['"\`]_?${name}['"\`]|\\b_?${name}\\s*:`, 'u').test(running)) continue;
          told.add(name);
          errors.push(`${p.file}:${line}  ${say('暫存變數', `_${name}`, [...p.sets].map((one) => `_${one}`))}沒有任何地方設過它。`);
        }
      }
    }

    /** $人.顏.交情、_貨.價、data.商品[0].名：最後那一欄如果整個專案都沒有寫過，就是打錯。 */
    function checkFields() {
      const whole = [...story.sources.map(([, text]) => text), ...Object.values(texts), running, JSON.stringify(E.data), JSON.stringify(E.store.snapshot())].join('\n');
      const built = new Set([Array, String, Object, Number, Function, Map, Set].flatMap((Type) => Object.getOwnPropertyNames(Type.prototype)).concat('id name def at spot act mark label'.split(' ')));
      const known = new Map();
      const written = (key) => {
        if (!known.has(key)) known.set(key, new RegExp(`(?<![\\p{ID_Continue}$.])${key}(?![\\p{ID_Continue}$])|\\.${key}\\s*(?:=(?![=>])|to\\s|\\?\\?=|[-+*/]=|\\+\\+|--)`, 'u').test(whole));
        return known.get(key);
      };
      const keys = new Set([...whole.matchAll(/(?<![\p{ID_Continue}$.])["']?([\p{ID_Start}_][\p{ID_Continue}]*)["']?\s*:/gu)].map(([, key]) => key));
      for (const { file, text } of sources) {
        let code = false;
        text.split('\n').forEach((one, i) => {
          if (one.trim() === '@js') code = true;
          else if (code && one.trim() === '@end') code = false;
          for (const { 0: path, 1: chain, index } of one.matchAll(/(?<![\p{ID_Continue}$.])(?:\$[\p{ID_Start}_][\p{ID_Continue}]*|_[\p{ID_Start}][\p{ID_Continue}]*|data)((?:\??\.[\p{ID_Start}_][\p{ID_Continue}]*|\[[^[\]]*\])+)(?![\p{ID_Continue}(])/gu)) {
            if (!(code || /^\s*(?:@|\+|\*)/.test(one) || one.lastIndexOf('{', index) > one.lastIndexOf('}', index))) continue;
            const steps = [...chain.matchAll(/\.([\p{ID_Start}_][\p{ID_Continue}]*)/gu)];
            if (path.startsWith('data')) steps.shift(); // data.商品 的「商品」上面查過了
            for (const [, key] of steps) {
              if (built.has(key) || written(key)) continue;
              const like = near(key, keys);
              const line = `${file}:${i + 1}  「${path}」的「${key}」沒有任何地方寫過。${like ? `是不是要用「${like}」？` : ''}`;
              if (like) errors.push(line);
              else remark(line);
            }
          }
        });
      }
    }
  }
}


/** 作者的函式在這裡叫，出錯就當沒有：真的有問題時，畫面那邊會報。 */
const reasonable = (run) => {
  try {
    return run();
  } catch {
    return undefined;
  }
};

/** 有幾句標著「原文改過」。 */
async function staleIn({ root }, files) {
  let count = 0;
  for (const file of files.filter((one) => /\.[ct]sv$/i.test(one))) {
    const [head = [], ...rows] = readCells(await readFile(path.join(root, 'lang', file), 'utf8'));
    const at = head.findIndex((one) => one.trim() === '備註');
    if (at >= 0) count += rows.filter((row) => isStale(row[at])).length;
  }
  return count;
}

/** 遊戲裡全部要翻的字，給 kitan lang 用。 */
export async function collectText(project, target) {
  const story = await readStory(project);
  if (story.errors.length) throw Object.assign(new Error(story.errors.join('\n')), { friendly: true });
  const { layouts } = await readLayouts(project);
  const { data } = await readData(project);
  let definition = {};
  let E = null;
  try {
    definition = await loadDefinition(project);
    const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
    E = new Engine(definition, { plugins: [{ story: story.sources.map(([file, text]) => compileNow(text, file)), assets, layouts, data }] });
  } catch (error) {
    console.log(`・ game.js 沒辦法在瀏覽器外執行（${error.message.split('\n')[0]}），只抽了劇本和版面裡的字。`);
  }
  return collect({ sources: story.sources, E, definition, scripts: await readScripts(project), layouts, lang: definition.lang ?? project.config.lang ?? 'zh-Hant', target });
}

/** 一塊地方的選項和連結。stage 見 Engine.menu。 */
function waysIn(game, menu, html, stage) {
  const open = menu.filter((item) => !item.locked).map((item) => ({ name: item.label.replace(/<[^>]+>/g, ''), go: () => game.choose(item.id, stage) }));
  const links = new Map([...html.matchAll(/ data-goto="([^"]*)"(?: data-act="([^"]*)")?/g)].map(([whole, name, act]) => [whole, { name: unescape(name), act: act && unescape(act) }]));
  for (const { name, act } of links.values()) {
    const dialog = dialogOf(name);
    if (name === '@back' && !game.canBack) continue;
    if (dialog !== null && (!game.piece(dialog) || BUILTIN_DIALOGS.includes(dialog))) continue; // 用程式畫的視窗，只有瀏覽器裡有
    open.push({ name: `[[${name}]]`, go: () => (act ? game.choose(act, stage) : game.go(name)) });
  }
  for (const [, id] of html.matchAll(/ data-reveal="([^"]*)"/g)) open.push({ name: '（點開文字）', go: () => game.reveal(id) });
  return open;
}

/** 面板裡的按鈕。 */
function waysAside(game) {
  const layout = currentLayout(game);
  const panels = game.panelList().filter(({ id, region, passage }) => passage && holds(layout, id, region)).map(({ passage }) => passage);
  const own = BUILTIN_DIALOGS.filter((name) => game.piece(name)); // 自己寫的設定、存檔視窗，隨時打得開
  return [...panels, ...own].flatMap((name) => {
    const { html, items } = game.view(name);
    return waysIn(game, items.filter((item) => !item.link), html, { name });
  });
}

/** 遊戲自己加的設定，隨便換一組：難度之類的分支才走得到。 */
function shuffleSettings(game, next) {
  for (const { id, type, options, on, off, min, max } of game.settings.rules.values()) {
    if (id in builtins.settings || next(2)) continue;
    if (type === 'list') game.settings.set(id, options[next(options.length)][0]);
    else if (type === 'toggle') game.settings.set(id, next(2) ? on : off);
    else if (type === 'range') game.settings.set(id, next(2) ? min : max);
  }
}

/** 玩家現在能做的事：沒鎖住的選項，加上目前文字裡還能按的 [[連結]] 和還沒點開的 {reveal}。視窗開著時，只碰得到最上面那個。 */
function waysOut(game) {
  const dialog = game.S._dialogs.at(-1) ?? null;
  const menu = game.menu(dialog?.key);
  const { html, broken } = visibleText(game, dialog?.key);
  const seen = withoutHidden(html);
  const open = waysIn(game, menu, seen, dialog?.key ?? null);
  if (dialog) {
    if (dialog.close !== false) open.push({ name: '（關掉視窗）', go: () => game.close() });
    return { open, dialog, locked: menu.length > 0, broken, fields: seen.includes(' data-input="'), html };
  }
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
  const front = game.S._dialogs.at(-1)?.key ?? null;
  const timers = game.S._timers.filter((one) => windowOf(one.path) === front); // 跟 view/timers.js 一樣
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
  const key = game.S._dialogs.at(-1)?.key;
  const aside = key ? '' : game.panelList().filter((one) => one.passage).map((one) => game.view(one.passage).html).join('');
  const html = withoutHidden(visibleText(game, key).html) + aside;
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
function checkLayouts(E, say, remark, places) {
  const found = [];
  const panels = new Map(E.panelList().filter(({ id, passage, region }) => !passage || region || E.piece(id)).map((def) => [def.id, def]));
  const regions = new Set([OVERLAY]);
  const placed = new Set();
  const made = []; // game.js 裡寫錯的
  // 自己寫了 layouts/default.html 的，還是可以用內建三欄的那幾區
  if (typeof E.layouts.get('default') === 'string') {
    for (const { name } of readLayout(compose(E, {}, () => {}).html).region) regions.add(name);
    if (E.config.layout?.preset) remark('有 layouts/default.html，所以 layout 選的 preset 沒有用到。');
  }
  for (const name of new Set(['default', ...E.layouts.keys()])) {
    if (typeof E.layouts.get(name) === 'string') continue;
    const where = name === 'default' && !E.layouts.has(name) ? 'game.js 的 layout' : `game.js 的 layouts「${name}」`;
    const layout = readLayout(layoutOf(E, name, (text) => made.push(`${where}：${text}`)).html);
    for (const { name: region } of layout.region) regions.add(region);
    const all = [...layout.panel, ...layout.passage].map((one) => one.name);
    for (const id of all) placed.add(id);
    for (const id of new Set(all.filter((one, i) => all.indexOf(one) !== i))) made.push(`${where}：「${id}」放了兩次。一塊面板只能在一個地方。`);
  }
  for (const [name, html] of E.layouts) {
    if (typeof html !== 'string') continue;
    const layout = readLayout(html);
    const errors = { push: (line, text) => found.push({ name, line, text }) };
    for (const [line, text] of checkHtml(html)) errors.push(line, text);
    for (const { name: region } of layout.region) regions.add(region);
    const seen = new Set();
    for (const { name: id, line } of layout.panel) {
      if (!panels.has(id)) errors.push(line, say('面板', id, panels.keys()));
      if (seen.has(id)) errors.push(line, `面板「${id}」放了兩次。一塊面板只能在一個地方。`);
      seen.add(id);
      placed.add(id);
    }
    for (const { name: target, line } of layout.toggle) {
      if (![...html.matchAll(/data-zone\s*=\s*["']?([^"'\s>]+)/g)].some(([, zone]) => regionOf(zone) === regionOf(target))) errors.push(line, `data-toggle="${target}" 要收的那一塊，沒有標 data-zone="${target}"。`);
    }
    for (const { name: raw, line } of layout.bind) {
      const id = bindName(raw);
      if (!(id in BINDINGS) && !E.store.has(id.split('.')[0])) errors.push(line, say('狀態', id, [...Object.keys(E.store.snapshot()).filter((key) => !key.startsWith('_')), ...Object.keys(BINDINGS)]));
    }
    for (const { name: id, line } of layout.action) if (!BUILTIN_ACTIONS.includes(id) && !E.actions.has(id)) errors.push(line, say('按鈕功能', id, [...BUILTIN_ACTIONS, ...E.actions.keys()]));
    for (const { name: id, line } of layout.passage) {
      if (!E.piece(id)) errors.push(line, say('段落', id, E.passages.keys()));
      if (seen.has(id)) errors.push(line, `「${id}」放了兩次。一塊面板只能在一個地方。`);
      seen.add(id);
    }
    for (const { name: target, line } of layout.goto) {
      const dialog = dialogOf(target);
      if (dialog !== null ? E.piece(dialog) || E.dialogs.has(dialog) || BUILTIN_DIALOGS.includes(dialog) : ['@back', '@return', '@close'].includes(target) || E.passages.has(target)) continue;
      errors.push(line, say(dialog === null ? '段落' : '視窗或段落', dialog ?? target, E.passages.keys()));
    }
    for (const file of mediaIn(html)) {
      const lost = E.lost(file);
      if (lost) errors.push(html.slice(0, html.indexOf(file)).split('\n').length, lost);
    }
  }
  const errors = found.sort((a, b) => (a.name === b.name ? a.line - b.line : 0)).map(({ name, line, text }) => `layouts/${name}.html:${line}  ${text}`);
  for (const [id, def] of panels) {
    const { region } = def;
    if (id in BUILTIN_PANELS || placed.has(id)) continue; // 內建的可以不放；指名放的不用靠區
    const zone = ZONE_NAMES.find((one) => regionOf(one) === region);
    const piece = E.passages.has(id) || def.passage ? E.piece(def.passage ?? id) : null;
    const from = piece ? `${piece.file}:${piece.line}  ` : `${places.of(['panels', id]) ?? 'game.js'}  `;
    if (zone && !regions.has(region)) made.push(`${from}「${id}」要放在「${zone}」，但版面設定（layout）把那一塊換掉或關掉了。把「${id}」也列進去，或換一塊。`);
    else if (region && !regions.has(region)) errors.push(`${from}面板「${id}」要放在「${region}」，但沒有這一區。${say('區', region, regions)}可以用的有 ${[...regions].join('、')}。`);
  }
  return [...made, ...errors];
}

/** @theme 用到的名字，樣式裡要真的有。 */
async function checkThemes({ root }, passages, remark) {
  const used = passages.flatMap((p) => p.calls.filter((call) => call.name === 'theme').map((call) => ({ name: call.args[0], at: `${p.file}:${call.line}` })));
  const wrong = [];
  if (!used.length) return wrong;
  const css = await readFile(path.join(root, 'style.css'), 'utf8').catch(() => '');
  for (const { name, at } of used) {
    if (!name || name.startsWith('{') || ['default', 'light', 'dark'].includes(name) || css.includes(name)) continue;
    const own = [...css.matchAll(/data-theme\s*=\s*["']?([^"'\]]+)/g)].map((match) => match[1]);
    const like = near(name, own);
    const text = `${at}  style.css 裡沒有提到配色「${name}」，換過去不會有變化。${like ? `是不是要用「${like}」？` : `寫法是 [data-theme="${name}"] { --m-bg: … }`}`;
    if (like) wrong.push(text);
    else remark(text);
  }
  return wrong;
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
