/**
 * 模組：玩家在遊戲裡安裝，存在瀏覽器裡，開機時套在遊戲定義之後。
 *   .kitan   新段落，或蓋掉同名段落。標 [修補] 的只改一小段。有 :: 段落的 .md 也算
 *   data/ 底下的 .json   改遊戲的資料表：同名的項目換掉，清單整個換掉
 *   lang/ 底下的 .csv .json   翻譯，也可以加一種遊戲沒有的語言
 *   .css    接在遊戲的樣式後面
 *   .js     呼叫 Kitan.mod({...})，形狀和遊戲定義、外掛完全相同
 *   mod.json   名稱、版本、要排在誰後面
 *   其他檔  當成資產；路徑相同就取代原本的圖片或聲音（美化包不必寫程式）
 * 可以是一個檔案、一個資料夾，或一個 .zip。
 */

import { compileAll } from '../core/lang.js';
import { sortMods } from '../core/mix.js';
import { split, tagged } from '../core/parse.js';
import { readPatch, stepsOf } from '../core/patching.js';
import { readWords } from '../core/words.js';
import { said, tell } from '../core/text.js';
import { unzip } from '../core/zip.js';

const KEY = 'mods';
const kindOf = (path) => {
  if (path === 'mod.json') return 'meta';
  if (/\.(?:kitan|mise|md)$/i.test(path)) return 'story';
  if (/\.js$/i.test(path)) return 'code';
  if (/\.css$/i.test(path)) return 'style';
  if (/^data\/.+\.json$/i.test(path)) return 'data';
  if (/^lang\/[^/]+(?:\/.+)?\.(?:csv|tsv|json)$/i.test(path)) return 'words';
  return null;
};
/** lang/en.csv、lang/en/序章.csv → en */
const langOf = (path) => path.split('/')[1].replace(/\.\w+$/, '');
/** 一段文字或一個檔案的所有名字：['甲'] 或 '甲'。 */
const listOf = (value) => [value ?? []].flat().map(String);

/** 檢查模組要求的遊戲版本，例如 1、">=1"、">=1 <3"。 */
export function matchesGameVersion(spec, current = 0) {
  if (spec === undefined || spec === null || spec === '') return true;
  const ver = Number(current);
  if (!Number.isFinite(ver)) return false;
  for (const clause of String(spec).trim().split(/\s+/)) {
    const match = /^(>=|<=|>|<|==|=)?\s*(\d+(?:\.\d+)?)$/.exec(clause);
    if (!match) return false;
    const target = Number(match[2]);
    const op = match[1] || '=';
    if ((op === '=' || op === '==') && ver !== target) return false;
    if (op === '>=' && !(ver >= target)) return false;
    if (op === '<=' && !(ver <= target)) return false;
    if (op === '>' && !(ver > target)) return false;
    if (op === '<' && !(ver < target)) return false;
  }
  return true;
}

export class Mods {
  /** t 是介面文字，見 core/text.js。 */
  constructor(saves, t) {
    this.saves = saves;
    this.t = t;
    /** 這次開機時每個模組要告訴玩家的事：id → [{ text, bad }]。 */
    this.notes = new Map();
  }

  async all() {
    return (await (await this.saves.ready).get(KEY)) ?? [];
  }

  async list() {
    return (await this.all()).map(({ id, name, on, version }) => ({ id, name, on, version: version ?? null, notes: on ? (this.notes.get(id) ?? []) : [] }));
  }

  async #store(list) {
    await (await this.saves.ready).set(KEY, list);
  }

  /** files 是玩家選的檔案。每個 .zip 是一個模組，其他的合成一個。回傳裝好的名字。 */
  async install(files) {
    const zips = [...files].filter((file) => /\.zip$/i.test(file.name) && !file.webkitRelativePath);
    const others = [...files].filter((file) => !zips.includes(file));
    const packs = await Promise.all(zips.map((file) => this.#open(file)));
    if (others.length) {
      let folder = null;
      const loose = others.map((file) => {
        const parts = (file.webkitRelativePath || file.name).split('/');
        if (parts.length > 1) folder = parts.shift();
        return { path: parts.join('/'), file };
      });
      packs.push({ name: folder, files: loose });
    }
    const made = [];
    for (const pack of packs) made.push(await this.#read(pack));
    let list = await this.all();
    for (const mod of made) {
      const at = list.findIndex((one) => one.name === mod.name); // 裝過的換成新的，順序不變
      if (at < 0) list.push(mod);
      else list = list.map((one, i) => (i === at ? { ...mod, on: true } : one));
    }
    try {
      await this.#store(list);
    } catch {
      throw said(this.t('瀏覽器存不下這個模組。'));
    }
    return made.map(({ name }) => name).join(this.t('、'));
  }

  async #open(zip) {
    let files;
    try {
      files = await unzip(new Uint8Array(await zip.arrayBuffer()));
    } catch {
      throw said(this.t('「{名}」打不開：壓縮檔壞了，或是有加密。', { 名: zip.name }));
    }
    files = files.filter(({ path }) => !path.startsWith('__MACOSX/'));
    const tops = new Set(files.map(({ path }) => (path.includes('/') ? path.split('/')[0] : '')));
    const [top] = tops;
    // 整個資料夾一起壓的，多一層要拿掉。只有 lang/、data/ 一個資料夾的不是
    const wrapped = tops.size === 1 && top && !['assets', 'data', 'lang'].includes(top);
    return {
      name: zip.name.replace(/\.zip$/i, ''),
      files: files.map(({ path, bytes }) => ({ path: wrapped ? path.slice(top.length + 1) : path, file: new File([bytes], path.split('/').at(-1)) })),
    };
  }

  /** 先試著讀過一遍，寫錯就當場說，不要等到重開才壞。 */
  async #read({ name, files }) {
    const { t } = this;
    const entries = [];
    let meta = {};
    for (const { path: full, file } of files) {
      const path = full.replace(/^assets\//, '');
      if (path.split('/').some((part) => part.startsWith('.'))) continue;
      let kind = kindOf(path);
      const text = kind ? await file.text() : null;
      if (/\.md$/i.test(path) && !/^::\s*\S/m.test(text)) kind = null; // 說明檔，不是劇本
      try {
        if (kind === 'story') readStory(text, path);
        else if (kind === 'words') readWords(path, text);
        else if (kind === 'data') JSON.parse(text);
        else if (kind === 'meta') meta = JSON.parse(text) ?? {};
      } catch (error) {
        throw error.name === 'CompileError' ? error : said(t('{檔案}：{原因}', { 檔案: path, 原因: tell(error, t) }));
      }
      entries.push({ path, code: Boolean(kind), data: kind ? text : file });
    }
    if (entries.some(({ path }) => path === 'boot.json') && !entries.some(({ path }) => path === 'mod.json')) throw said(this.t('這是 SugarCube ModLoader 的模組，格式不一樣，裝不進來。'));
    if (!entries.length) throw said(this.t('裡面沒有可以安裝的檔案。'));
    const called = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : (name ?? entries.map((entry) => entry.path).join(this.t('、')));
    return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: called, version: meta.version === undefined ? null : String(meta.version), on: true, entries };
  }

  async toggle(id, on) {
    await this.#store((await this.all()).map((mod) => (mod.id === id ? { ...mod, on } : mod)));
  }

  async remove(id) {
    await this.#store((await this.all()).filter((mod) => mod.id !== id));
  }

  /** 往前（-1）或往後（1）搬。後面的蓋掉前面的。 */
  async move(id, by) {
    const list = await this.all();
    const at = list.findIndex((mod) => mod.id === id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= list.length) return;
    list.splice(to, 0, ...list.splice(at, 1));
    await this.#store(list);
  }

  note(id, text, bad = false) {
    this.notes.set(id, [...(this.notes.get(id) ?? []), { text, bad }]);
  }

  /**
   * 開機時呼叫。一個模組壞掉只會跳過它自己。照順序排好：
   * [{ id, name, pieces, patches, parts, assets, styles, langs }]，見 core/mix.js 的 mix()。
   */
  async load(api) {
    const { t } = this;
    const found = [];
    for (const mod of (await this.all()).filter((item) => item.on)) {
      const one = { id: mod.id, name: mod.name, after: [], before: [], needs: [], gameVersion: null, pieces: [], patches: [], parts: [], assets: {}, styles: [], langs: {} };
      const define = (definition) => {
        if (typeof definition === 'function') return void one.parts.push(definition);
        const { name, version, after, before, needs, gameVersion, patch, langs, story, id, lang, ...part } = definition;
        one.after.push(...listOf(after));
        one.before.push(...listOf(before));
        one.needs.push(...listOf(needs));
        if (gameVersion !== undefined && gameVersion !== null) one.gameVersion = gameVersion;
        for (const [passage, list] of Object.entries(patch ?? {})) one.patches.push({ passage, steps: stepsOf(list) });
        for (const [code, table] of Object.entries(langs ?? {})) (one.langs[code] ??= []).push(...Object.entries(table));
        if (typeof story === 'string') add(one, readStory(story, mod.name));
        else if (story) part.story = story;
        one.parts.push(part);
        return undefined;
      };
      try {
        for (const { path, code, data } of mod.entries) {
          const kind = code ? kindOf(path) : null;
          if (!kind) one.assets[path] = URL.createObjectURL(data);
          else if (kind === 'story') add(one, readStory(data, `${mod.name}/${path}`));
          else if (kind === 'data') one.parts.push({ data: path.slice(5, -5).split('/').reduceRight((value, key) => ({ [key]: value }), JSON.parse(data)) });
          else if (kind === 'words') (one.langs[langOf(path)] ??= []).push(...readWords(path, data));
          else if (kind === 'style') one.styles.push({ path, css: data });
          else if (kind === 'meta') {
            const { after, before, needs, gameVersion } = JSON.parse(data);
            define({ after, before, needs, gameVersion });
          } else new Function('Kitan', 'Mise', data)(...Array(2).fill({ ...api, mod: define })); // Mise 是舊名字
        }
        found.push(one);
      } catch (error) {
        this.note(mod.id, t('模組「{名}」載入失敗，已跳過：{原因}', { 名: mod.name, 原因: tell(error, t) }), true);
      }
    }
    const { list, lost, circle } = sortMods(found);
    for (const { mod, needs } of lost) this.note(mod.id, t('模組「{名}」載入失敗，已跳過：{原因}', { 名: mod.name, 原因: t('要先裝「{別的}」。', { 別的: needs.join(t('、')) }) }), true);
    if (circle) for (const mod of list) if (circle.includes(mod.name)) this.note(mod.id, t('先後順序互相矛盾，照清單的順序裝：{別的}', { 別的: circle.join(t('、')) }));
    return list;
  }

  /** 要跳出來告訴玩家的：只有真的沒裝成功的。 */
  get problems() {
    return [...this.notes.values()].flat().filter(({ bad }) => bad).map(({ text }) => text);
  }
}

const add = (mod, { pieces, patches }) => {
  mod.pieces.push(...pieces);
  mod.patches.push(...patches);
};

/** 模組的劇本：一般的段落，和標了 [修補] 的。 */
function readStory(text, file) {
  const all = split(text, file);
  const isPatch = ({ tags }) => tagged(tags, 'patch');
  const pieces = all.filter((one) => !isPatch(one));
  compileAll(pieces);
  return { pieces, patches: all.filter(isPatch).map((one) => ({ passage: one.name, steps: readPatch(one) })) };
}

/** 模組的樣式接在遊戲的後面。裡面的 url(圖.png) 先找模組自己的，再找遊戲的素材。 */
export function applyStyles(mods, E) {
  for (const { name, styles } of mods) {
    for (const { path, css } of styles) {
      const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
      const node = document.createElement('style');
      node.dataset.mod = name;
      node.textContent = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (whole, _, file) => {
        const near = new URL(file, `http://x/${encodeURI(folder)}`);
        const url = near.host === 'x' ? (E.asset(decodeURI(near.pathname.slice(1))) ?? E.asset(file)) : null;
        return url ? `url("${url}")` : whole;
      });
      document.head.append(node);
    }
  }
}
