/**
 * 把遊戲、模組、翻譯合成引擎要的東西。不碰瀏覽器的儲存空間，那是 view/mods.js 的事。
 */

import { compilePieces } from './lang.js';
import { applyStep } from './patching.js';
import { nearest } from './store.js';
import { split } from './parse.js';
import { tell } from './text.js';

/** 兩個模組都換掉同一個時，要說出來的東西。 */
export const SHARED = { npcs: 'NPC', scenes: '場景', actors: '立繪圖', panels: '面板', dialogs: '視窗', directives: '指令', mounts: '元件', layouts: '版面', assets: '素材' };

/**
 * 照 after、before 排順序；沒寫的維持玩家排的。少了 needs 的拿掉。
 * mods：[{ id, name, after, before, needs }]。回傳 { list, lost: [{ mod, needs }], circle }。
 */
export function sortMods(mods) {
  const names = new Set(mods.map(({ name }) => name));
  const lost = [];
  let list = mods;
  for (let going = true; going; ) {
    going = false;
    list = list.filter((mod) => {
      const missing = (mod.needs ?? []).filter((name) => !names.has(name));
      if (!missing.length) return true;
      lost.push({ mod, needs: missing });
      names.delete(mod.name);
      going = true;
      return false;
    });
  }
  const first = new Map(list.map((mod) => [mod, new Set()])); // 模組 → 要排在它前面的
  for (const mod of list) {
    for (const other of list) {
      if (other === mod) continue;
      if ([...(mod.after ?? []), ...(mod.needs ?? [])].includes(other.name)) first.get(mod).add(other);
      if ((mod.before ?? []).includes(other.name)) first.get(other).add(mod);
    }
  }
  const sorted = [];
  const left = [...list];
  let circle = null;
  while (left.length) {
    let at = left.findIndex((mod) => [...first.get(mod)].every((other) => sorted.includes(other)));
    if (at < 0) {
      circle ??= left.map(({ name }) => name);
      at = 0;
    }
    sorted.push(...left.splice(at, 1));
  }
  return { list: sorted, lost, circle };
}

/** 段落換成別的語言：走進去才編譯，所以劇本再長也不會拖慢開場。 */
function spoken(passage, piece, words, fault) {
  let made = null;
  const get = () => {
    if (made) return made;
    try {
      [made] = compilePieces([piece], words);
    } catch (error) {
      fault(error); // 譯文寫壞了就用原文，遊戲照樣走得下去
      made = passage;
    }
    return made;
  };
  return { ...passage, body: (...args) => get().body(...args), menu: (...args) => get().menu(...args), get lives() { return get().lives; }, get reveals() { return get().reveals; }, ...(passage.timers ? { get timers() { return get().timers; } } : {}) };
}

/**
 * story：遊戲編好的段落。files：[[檔名, 原文], …]，沒附就是 null。words：現在這個語言的翻譯，玩原文時是 null。
 * mods：[{ id, name, pieces, patches: [{ passage, steps }], parts, assets }]，已經排好順序。
 * 回傳 { story, mods, notes }；notes 是 模組 id → [{ text, bad }]。
 */
export function mix({ story, files = null, mods = [], words = null, t, fault = () => {} }) {
  const notes = new Map();
  const note = (mod, text, bad = false) => notes.set(mod.id, [...(notes.get(mod.id) ?? []), { text, bad }]);
  const compiled = new Map(story.map((passage) => [passage.name, passage]));
  const pieces = new Map((files ?? []).flatMap(([file, text]) => split(text, file)).map((piece) => [piece.name, piece]));

  // 先換整段的，再改一小段的：整段換掉的模組不管排在前面還後面，另一個的修補都還在
  const owner = new Map();
  for (const mod of mods) {
    for (const piece of mod.pieces) {
      const [passage] = compilePieces([piece]);
      if (owner.has(piece.name)) note(mod, t('「{別的}」也換掉了整段「{段落}」，用的是這一個。', { 別的: owner.get(piece.name).name, 段落: piece.name }));
      owner.set(piece.name, mod);
      compiled.set(piece.name, passage);
      pieces.set(piece.name, piece);
    }
  }
  const touched = new Map(); // 段落 → 改過它的模組
  for (const mod of mods) {
    for (const { passage: name, steps } of mod.patches) {
      const piece = pieces.get(name);
      if (!piece) {
        const hint = nearest(name, pieces.keys());
        note(mod, compiled.has(name) ? t('改不了「{段落}」：這個遊戲沒有附原文。', { 段落: name }) : `${t('找不到要改的段落「{段落}」。', { 段落: name })}${hint ? t('是不是「{段落}」？', { 段落: hint }) : ''}`, true);
        continue;
      }
      let text = piece.lines.map((one) => one.text).join('\n');
      const before = text;
      for (const step of steps) {
        try {
          text = applyStep(text, step);
        } catch (error) {
          const what = String(step.find).trim().split('\n')[0].slice(0, 30);
          const others = [...(touched.get(name) ?? []), ...(owner.has(name) && owner.get(name) !== mod ? [owner.get(name)] : [])];
          if (error.many) note(mod, t('「{段落}」裡有 {n} 個地方都是「{字}」，不知道要改哪一個。', { 段落: name, n: error.many, 字: what }), true);
          else if (error.lost) note(mod, `${t('「{段落}」裡找不到「{字}」，這一處沒有改。', { 段落: name, 字: what })}${others.length ? t('這一段先被「{別的}」改過。', { 別的: [...new Set(others)].map((one) => one.name).join(t('、')) }) : ''}`, true);
          else throw error;
        }
      }
      if (text === before) continue;
      const file = `${piece.file}（${mod.name}）`;
      const next = { ...piece, file, line: 0, lines: text.split('\n').map((one, i) => ({ text: one, line: i + 1 })) };
      try {
        compiled.set(name, compilePieces([next])[0]);
      } catch (error) {
        note(mod, t('改了「{段落}」之後劇本壞掉，這一段沒有改：{原因}', { 段落: name, 原因: tell(error, t) }), true);
        continue;
      }
      pieces.set(name, next);
      touched.set(name, [...(touched.get(name) ?? []), mod]);
    }
  }

  const seen = new Map();
  for (const mod of mods) {
    for (const part of [{ assets: mod.assets }, ...mod.parts]) {
      for (const [kind, label] of Object.entries(SHARED)) {
        for (const id of Object.keys((typeof part === 'object' && part?.[kind]) || {})) {
          const key = `${kind}\n${id}`;
          const other = seen.get(key);
          if (other && other !== mod) note(mod, t('「{別的}」也換掉了{什麼}「{名}」，用的是這一個。', { 別的: other.name, 什麼: t(label), 名: id }));
          seen.set(key, mod);
        }
      }
    }
  }

  const speak = (passage) => (words && pieces.has(passage.name) ? spoken(passage, pieces.get(passage.name), words, fault) : passage);
  const changed = [...new Set([...owner.keys(), ...touched.keys()])];
  return {
    notes,
    story: story.map(({ name }) => speak(compiled.get(name))),
    // 模組改過的再放一次在最後面：外掛自己帶的段落也蓋得掉
    mods: [...mods.map(({ id, name, assets, parts }) => ({ id, name, parts: [{ assets }, ...parts] })), { name: '', parts: [{ story: changed.map((name) => speak(compiled.get(name))) }] }],
  };
}

/** 招牌.en.png 是 招牌.png 的英文版。回傳要換掉的：{ '招牌.png': 網址 }。 */
export function spokenAssets(assets, lang) {
  const found = {};
  const tail = `.${lang.toLowerCase()}`;
  for (const [path, url] of Object.entries(assets)) {
    const dot = path.lastIndexOf('.');
    if (dot > 0 && path.slice(0, dot).toLowerCase().endsWith(tail)) found[path.slice(0, dot - tail.length) + path.slice(dot)] = url;
  }
  return found;
}
