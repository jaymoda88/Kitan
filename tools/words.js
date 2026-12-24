/**
 * kitan lang：把遊戲裡給玩家看的字全部抽出來，寫成一張表（lang/en.csv），填上譯文就是另一種語言。
 * 再跑一次會補上新的句子，填過的都留著；原文改過的那幾句會標出來。
 */

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isStat } from '../src/core/store.js';
import { boardOf, parseBody, settle, split, tokens, walk } from '../src/core/parse.js';
import { matchBrace, skipLiteral } from '../src/core/scan.js';
import { newWords, sameWords } from '../src/core/oldname.js';
import { Words, linksIn, readCells, unitsOf } from '../src/core/words.js';
import { en } from '../src/strings/en.js';
import { packOf } from '../src/core/text.js';

const FIELD = /^(?:input|textarea|number|range|check|radio|select|cycle)\s+[$_]/;
/** 內建的指令。它們的參數都是代號、檔名。 */
const PLAIN = new Set('scene cast look actor layout theme advance restart mount dialog emote effect bgm ambient sfx audio playlist'.split(' '));
const tidy = (text) => String(text).normalize('NFC').trim();
const plain = (text) => text.replace(/^(["'])([\s\S]*)\1$/, '$2');

/** 一句話裡的每個 {…}：[內容, …]。 */
export function holesIn(text) {
  const found = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '{') {
      const end = matchBrace(text, i);
      if (end < 0) break;
      found.push(text.slice(i + 1, end).trim());
      i = end;
    }
  }
  return found;
}

/** 程式裡的字串：[文字, …]。 */
function stringsIn(code) {
  const found = [];
  for (let i = 0; i < code.length; ) {
    const end = skipLiteral(code, i);
    if (end > i && /["'`]/.test(code[i])) {
      const text = code.slice(i + 1, end - 1);
      if (code[i] !== '`' || !text.includes('${')) found.push(text.replace(/\\(['"`\\])/g, '$1'));
    }
    i = end > i ? end : i + 1;
  }
  return found;
}

/** 這一行有沒有要翻的字。只有圖片、數值、標籤的不用。 */
export function isWordy(text) {
  let rest = text;
  for (const hole of holesIn(text)) {
    rest = rest.replace(`{${hole}}`, ' ');
    if (!/^(?:if|elseif|else\s+if|slot|fx|live|kitan|mise|#|\+|\/|input|textarea|number|range|check|radio|select|cycle)\b|^[#+/]/.test(hole) && stringsIn(hole).some((one) => /\p{L}/u.test(one))) return true;
    if (/^(?:reveal|(?:input|textarea|number|range|check|radio)\b.*\s(?:label|placeholder)=)/.test(hole)) return true;
  }
  return /\p{L}/u.test(rest.replace(/<[^>]*>/g, ' ').replace(/&\w+;/g, ' '));
}

/**
 * 全部要翻的：[{ text, kind, where }]，照出現的順序，一樣的字只列一次。
 * kind 是「值」的，是程式裡的字：可能會印在畫面上，也可能只是代號，沒翻也不算漏。
 */
export function collect({ sources, E, definition = {}, scripts = '', layouts = {}, lang = 'zh-Hant', target }) {
  const found = new Map();
  const put = (text, kind, where) => {
    const key = tidy(text ?? '');
    if (!key || !/\p{L}/u.test(key)) return;
    const old = found.get(sameWords(key));
    if (!old) found.set(sameWords(key), { text: key, kind, where: [where] });
    else {
      if (old.kind === '值' && kind !== '值') old.kind = kind;
      if (old.where.length < 3 && !old.where.includes(where)) old.where.push(where);
    }
  };
  const ids = new Set(E ? [E.passages, E.widgets, E.boards, E.edges, E.openings, E.scenes, E.npcs, E.actors, E.assets, E.layouts, E.mounts, E.directives, E.audio.tracks, E.settings.rules].flatMap((map) => [...map.keys()]) : []);
  // 程式裡的字串多半是代號。原文是中日韓文時，只收有那種字的；不然只收有空格的，像一句話的
  const speaks = /^(?:zh|ja|ko)/i.test(lang) ? (text) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text) : (text) => /\p{L}.*\s.*\p{L}|^\p{Lu}\p{Ll}+$/u.test(text);
  const value = (text, where) => !ids.has(text) && speaks(text) && !/^[./]|\.\w{2,4}$/.test(text) && put(text, '值', where);

  const script = (passage, where) => {
    for (const { text, line, kind, who } of unitsOf(passage.nodes)) {
      const at = `${where(line)}${who && !who.startsWith('{') ? ` ${E?.npcs.get(who)?.name ?? who}` : ''}`;
      if (isWordy(text)) put(text, kind, at);
      if (who && !who.startsWith('{') && !(E?.npcs.get(who) ?? E?.actors.get(who)?.name)) put(who, '名字', where(line));
      for (const hole of holesIn(text)) {
        if (FIELD.test(hole)) {
          for (const token of tokens(hole).slice(2)) {
            const [, name, given] = /^([\p{L}_-]+)=(.+)$/su.exec(token) ?? [null, null, token];
            if (/^(?:of|text|value|class|id|style|min|max|step)$/.test(name ?? token)) continue;
            if (name && !['label', 'placeholder', 'title'].includes(name)) value(name, where(line));
            else if (name) put(plain(given), '介面', where(line));
            else for (const one of /^[{$_]/.test(given) ? stringsIn(given) : [plain(given)]) value(one, where(line));
          }
        } else if (!isWordy(text)) for (const one of stringsIn(hole)) value(one, where(line)); // 不然那一行整句都會翻到
      }
      for (const { code } of linksIn(text)) for (const one of stringsIn(code ?? '')) value(one, where(line));
    }
    for (const { node } of walk(passage.nodes)) {
      if (node.type === 'js' || node.type === 'remember') for (const one of stringsIn(node.code)) value(one, where(node.line));
      if (node.type === 'for') for (const one of stringsIn(node.list)) value(one, where(node.line));
      if (node.type === 'call') {
        const fixed = PLAIN.has(node.name); // @look 微笑、@cast 顏 spot=吧檯：都是代號，印不出來
        for (const token of tokens(node.rest)) {
          const [, name, given] = /^([\p{L}_][\p{L}\p{N}_-]*)=(?!=)(.+)$/su.exec(token) ?? [null, null, token];
          if (name === 'title' || name === 'label') put(plain(given), '介面', where(node.line));
          else if (fixed) continue;
          else if (/^\{/.test(given)) for (const one of stringsIn(given)) value(one, where(node.line));
          else value(plain(given), where(node.line));
        }
        if (node.name === 'dialog') {
          const [to = '', ...more] = tokens(node.rest);
          if (!/^[{$_]|^close$/.test(to) && !more.some((one) => one.startsWith('title=')) && !E?.dialogs.get(to)?.title) put(to, '介面', where(node.line));
        }
      }
      if (node.type === 'args') for (const { value: given } of node.params) for (const one of stringsIn(given ?? '')) value(one, where(node.line));
    }
  };
  for (const [file, source] of sources) for (const piece of split(source, file)) {
    script(settle({ ...piece }), (line) => `${file}:${line}`);
    if (boardOf(piece.tags)?.kind === 'panel') value(piece.name, `${file}:${piece.line}`);
  }

  // 「存檔」「設定」這種引擎本來就有的字，每種語言都附了
  const screen = (text, where) => !(tidy(text) in en) && put(text, '介面', where);
  const game = (text, what) => typeof text === 'string' && screen(text, `game.js ${what}`);
  game(definition.title, 'title');
  for (const [seen, text] of Object.entries(definition.strings ?? {})) game(text, `strings ${seen}`);
  if (E) {
    const rules = (node) => {
      for (const rule of Object.values(node)) {
        if (!isStat(rule)) {
          rules(rule);
          continue;
        }
        if (rule.hidden !== true) game(rule.label, `stats.${rule.id}`);
        game(rule.unit, `stats.${rule.id}`);
        for (const [, name] of rule.tiers ?? []) game(name, `stats.${rule.id}`);
        for (const one of rule.options ?? []) if (typeof one === 'string') value(one, `game.js stats.${rule.id}`);
      }
    };
    rules(E.schema);
    for (const [id, def] of E.npcs) {
      put(def.name ?? id, '名字', `game.js npcs.${id}`);
      for (const act of Object.values(def.acts ?? {})) game(act.label, `npcs.${id}`);
    }
    for (const [what, map, key] of [['scenes', E.scenes, 'name'], ['actors', E.actors, 'name'], ['dialogs', E.dialogs, 'title'], ['panels', E.panels, 'title']]) for (const [id, def] of map) if (def) game(def[key], `${what}.${id}`);
    for (const [id, def] of E.actions) {
      game(def.label ?? id, `actions.${id}`);
      game(def.hint, `actions.${id}`);
      for (const [, reason] of def.needs ?? []) game(reason, `actions.${id}`);
    }
    for (const [, name] of E.config.clock?.phases ?? []) game(name, 'clock.phases');
    const table = (node, where) => {
      if (typeof node === 'string') {
        if (/^\s*(?:[-+*#@[]|->)|\n|\{/.test(node)) {
          try {
            const passage = { name: where, tags: [], file: where, line: 1, lines: node.split(/\r?\n/).map((text, i) => ({ text, line: i + 1 })) };
            parseBody(passage);
            script(passage, () => where);
            return;
          } catch {
            // 不是劇本，整段當成一句
          }
        }
        value(node, where);
      } else if (node && typeof node === 'object') {
        for (const [key, one] of Object.entries(node)) {
          if (!Array.isArray(node)) value(key, where); // 名稱也常常直接印出來：@for _名 of data.零件
          table(one, Array.isArray(node) ? where : `${where}.${key}`);
        }
      }
    };
    for (const [name, one] of Object.entries({ ...E.data })) table(one, `data.${name}`);
    for (const [name, one] of Object.entries(E.defaults)) if (!name.startsWith('_')) table(one, `game.js state.${name}`);
  }
  for (const [id, def] of Object.entries(definition.settings ?? {})) {
    if (!def) continue;
    game(def.label ?? id, `settings.${id}`);
    game(def.desc, `settings.${id}`);
    for (const one of Array.isArray(def.options) ? def.options : Object.values(def.options ?? {})) game(one, `settings.${id}`);
  }
  for (const [name, html] of Object.entries(layouts)) {
    for (const [, text] of html.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '').matchAll(/>([^<>]*\p{L}[^<>]*)(?=<)/gu)) screen(text, `layouts/${name}.html`);
    for (const [, text] of html.matchAll(/\s(?:title|aria-label|alt|placeholder)\s*=\s*"([^"]+)"/gi)) screen(text, `layouts/${name}.html`);
  }
  // 自己寫的程式裡的 E.t('…')
  for (const [, , text] of scripts.matchAll(/(?<![\w$])t\(\s*(['"`])((?:\\.|(?!\1).)+)\1/g)) screen(text.replace(/\\(.)/g, '$1'), '程式裡的 t()');
  // 引擎自己的按鈕：附的只有繁中、簡中、英文
  if (target && packOf(target) === undefined) for (const text of Object.keys(en)) put(text, '按鈕', '引擎');
  return [...found.values()].map(({ where, ...one }) => ({ ...one, where: where.join('、') }));
}

const HEAD = ['原文', '譯文', '類別', '在哪', '段落', '備註'];
const CHANGED = '⚠ 原文改過，這是舊的譯文。以前是：';
const GONE = '⚠ 遊戲裡已經沒有這一句';
export const isStale = (note = '') => note.startsWith(CHANGED);

const cell = (text) => (/[",\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
const toCsv = (rows) => `\uFEFF${[HEAD, ...rows].map((row) => row.map((one) => cell(one ?? '')).join(',')).join('\r\n')}\r\n`;

/** 兩句話像不像，0 到 1。看有多少相鄰的兩個字一樣。 */
function alike(a, b) {
  const pairs = (text) => new Set([...text].slice(1).map((c, i) => [...text][i] + c));
  const [x, y] = [pairs(a), pairs(b)];
  if (!x.size || !y.size) return 0;
  let same = 0;
  for (const one of x) if (y.has(one)) same++;
  // 只是多加了半句也算像
  return Math.max((2 * same) / (x.size + y.size), Math.min(x.size, y.size) > 2 ? (0.8 * same) / Math.min(x.size, y.size) : 0);
}

/** 舊的表加上現在的句子 → 新的表。units 見 collect()，rows 是舊的一列一列（{ 原文, 譯文, … }）。 */
export function merge(units, rows) {
  const old = new Map();
  for (const row of rows) old.set(`${tidy(row.段落 ?? '')}\n${sameWords(tidy(row.原文))}`, row);
  const used = new Set();
  const out = [];
  const lost = [];
  for (const unit of units) {
    const row = old.get(`\n${sameWords(unit.text)}`);
    if (row) used.add(row);
    else lost.push(unit);
    out.push([unit.text, row?.譯文 ?? '', unit.kind, unit.where, '', row?.備註 === GONE ? '' : (row?.備註 ?? '')]);
    // 只用在某一段的譯文，跟在同一句後面
    for (const other of rows) if (tidy(other.段落 ?? '') && sameWords(tidy(other.原文)) === sameWords(unit.text)) {
      used.add(other);
      out.push([unit.text, other.譯文 ?? '', unit.kind, unit.where, tidy(other.段落), other.備註 ?? '']);
    }
  }
  const rest = rows.filter((row) => !used.has(row) && tidy(row.譯文 ?? ''));
  let changed = 0;
  for (const unit of lost) {
    const [best, score] = rest.filter((row) => !used.has(row) && !tidy(row.段落 ?? '')).map((row) => [row, alike(tidy(row.原文), unit.text)]).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!best || score < 0.55) continue;
    used.add(best);
    changed++;
    const at = out.find((row) => row[0] === unit.text && !row[4]);
    at[1] = best.譯文;
    at[5] = `${CHANGED}${tidy(best.原文)}`;
  }
  const gone = rest.filter((row) => !used.has(row));
  for (const row of gone) out.push([row.原文, row.譯文, row.類別 ?? '', '', tidy(row.段落 ?? ''), GONE]);
  return { rows: out, fresh: lost.length, changed, gone: gone.length };
}

/** 寫 lang/<代號>.csv。回傳 { file, total, done, fresh, changed, gone }。 */
export async function writeLang(project, code, units) {
  const file = path.join(project.root, 'lang', `${code}.csv`);
  let rows = [];
  if (existsSync(file)) {
    const [head = [], ...cells] = readCells(await readFile(file, 'utf8'));
    rows = cells.map((row) => Object.fromEntries(head.map((name, i) => [name.trim(), row[i] ?? ''])));
  }
  const next = merge(units, rows);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, toCsv(next.rows));
  const live = next.rows.filter((row) => !row[4] && row[5] !== GONE && row[2] !== '值');
  return { file, total: live.length, done: live.filter((row) => tidy(row[1])).length, ...next };
}

/** 譯文有沒有動到不該動的：{…}、連結的目標和程式。回傳說明，沒問題是 null。 */
export function damage(from, to) {
  [from, to] = [newWords(from), newWords(to)];
  const count = (list) => list.reduce((map, one) => map.set(one, (map.get(one) ?? 0) + 1), new Map());
  const fixed = (text) => holesIn(text).filter((hole) => !stringsIn(hole).length || FIELD.test(hole)).filter((hole) => !/^(?:if|else|elseif|\/|reveal|fx)/.test(hole)).map((hole) => (FIELD.test(hole) ? hole.replace(/\s(?:label|placeholder|title)=(?:"[^"]*"|'[^']*'|\S+)/g, '') : hole));
  const [a, b] = [count(fixed(from)), count(fixed(to))];
  for (const [hole, n] of a) if ((b.get(hole) ?? 0) < n) return FIELD.test(hole) ? `{${hole}} 裡的選項和名稱是存進存檔的值，不能翻。要換掉畫面上的字，請另外翻那個字。` : `譯文少了 {${hole}}。`;
  for (const hole of b.keys()) if (!a.has(hole)) return `譯文多了 {${hole}}，原文沒有。`;
  const code = (text) => linksIn(text).map((link) => link.code).filter(Boolean);
  const [x, y] = [count(code(from)), count(code(to))];
  for (const one of x.keys()) if (!y.has(one)) return `譯文的連結少了 [${one}]。`;
  return null;
}

export const wordsOf = (rows) => new Words(rows);
