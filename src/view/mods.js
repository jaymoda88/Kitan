/**
 * 模組：玩家在遊戲裡安裝，存在瀏覽器裡，開機時套在遊戲定義之後。
 *   .mise   新段落，或蓋掉同名段落。有 :: 段落的 .md 也算
 *   data/ 底下的 .json   改遊戲的資料表：同名的項目換掉，清單整個換掉
 *   .js     呼叫 Mise.mod({...})，形狀和遊戲定義、外掛完全相同
 *   其他檔  當成資產；路徑相同就取代原本的圖片或聲音（美化包不必寫程式）
 */

import { compile, compileNow } from '../core/lang.js';

const KEY = 'mods';
const kindOf = (path) => (/\.(?:mise|md)$/.test(path) ? 'story' : path.endsWith('.js') ? 'code' : /^data\/.+\.json$/.test(path) ? 'data' : null);

export class Mods {
  /** t 是介面文字，見 core/text.js。 */
  constructor(saves, t) {
    this.saves = saves;
    this.t = t;
  }

  async all() {
    return (await (await this.saves.ready).get(KEY)) ?? [];
  }

  async list() {
    return (await this.all()).map(({ id, name, on }) => ({ id, name, on }));
  }

  async #store(list) {
    await (await this.saves.ready).set(KEY, list);
  }

  async install(files) {
    const entries = [];
    let folder = null;
    for (const file of files) {
      const parts = (file.webkitRelativePath || file.name).split('/');
      if (parts.length > 1) folder = parts.shift();
      const path = parts.join('/').replace(/^assets\//, '');
      if (parts.at(-1).startsWith('.')) continue;
      let kind = kindOf(path);
      const text = kind ? await file.text() : null;
      if (path.endsWith('.md') && !/^::\s*\S/m.test(text)) kind = null; // 說明檔，不是劇本
      if (kind === 'story') compile(text, path); // 先試編譯，寫錯就當場說，不要等到重開才壞
      if (kind === 'data') JSON.parse(text);
      entries.push({ path, code: Boolean(kind), data: kind ? text : file });
    }
    if (!entries.length) throw new Error(this.t('裡面沒有可以安裝的檔案。'));
    const name = folder ?? entries.map((entry) => entry.path).join(this.t('、'));
    const list = (await this.all()).filter((mod) => mod.name !== name);
    list.push({ id: `${Date.now()}`, name, on: true, entries });
    try {
      await this.#store(list);
    } catch {
      throw new Error(this.t('瀏覽器存不下這個模組。'));
    }
    return name;
  }

  async toggle(id, on) {
    await this.#store((await this.all()).map((mod) => (mod.id === id ? { ...mod, on } : mod)));
  }

  async remove(id) {
    await this.#store((await this.all()).filter((mod) => mod.id !== id));
  }

  /** 開機時呼叫。一個模組壞掉只會跳過它自己。 */
  async load(api, onError) {
    const parts = [];
    for (const mod of (await this.all()).filter((item) => item.on)) {
      try {
        const own = [];
        const assets = {};
        for (const { path, code, data } of mod.entries) {
          if (!code) assets[path] = URL.createObjectURL(data);
          else if (kindOf(path) === 'story') own.push({ story: compileNow(data, `${mod.name}/${path}`) });
          else if (kindOf(path) === 'data') own.push({ data: path.slice(5, -5).split('/').reduceRight((value, key) => ({ [key]: value }), JSON.parse(data)) });
          else new Function('Mise', data)({ ...api, mod: (definition) => own.push(definition) });
        }
        parts.push({ assets }, ...own);
      } catch (error) {
        onError(this.t('模組「{名}」載入失敗，已跳過：{原因}', { 名: mod.name, 原因: error.message }));
      }
    }
    return parts;
  }
}
