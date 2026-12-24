/**
 * 換了語言之後，畫面上已經印出來的字也要換過去。
 *
 * 文字紀錄存的是印好的字，所以沒辦法直接翻。做法是退回那一步之前，用新的語言把同一步再走一次，
 * 只拿它印出來的字，其他都不算數：數值、骰子、玩家打的字都維持原本的樣子。
 */

import { openReveal } from './output.js';

/** 改寫 session 裡重新整理前留的那一份。在畫面還沒出來之前做；做不到的那幾句就留著原本的語言。 */
export function retell(E, saves, key) {
  const kept = sessionStorage.getItem(key);
  if (!kept) return;
  try {
    const save = JSON.parse(kept);
    if (!save.lang || save.lang === E.config.lang) return;
    E.memory.aside(() => rewrite(E, saves, kept, save));
    save.lang = E.config.lang;
    sessionStorage.setItem(key, JSON.stringify(save));
  } catch {
    // 接不回來的話，等一下 resume() 會說
  }
}

const entriesOf = (state) => [['', state._log], ...(state._dialogs ?? []).map((one) => [one.key, one.log])].flatMap(([where, log]) => log.map((entry) => [`${where}|${entry.id}|${entry.turn}|${entry.passage}`, entry]));

export function rewrite(E, saves, kept, save) {
  const steps = [...(save.past?.steps ?? []).map(({ note }) => note), save.past?.base];
  const told = new Map(); // 哪一句 → 新的字
  const opened = entriesOf(save.state).flatMap(([, { html }]) => [...html.matchAll(/data-revealed="([^"]+)"/g)].map(([, id]) => id));
  const turns = [...new Set(entriesOf(save.state).map(([, { turn }]) => turn))].sort((a, b) => a - b);
  for (const turn of turns) {
    const at = steps.findIndex((note) => note?.turn === turn);
    const how = steps[at]?.how;
    if (!how) continue;
    try {
      if (how[0] === 'start') E.start(how[1]);
      else {
        saves.resume(kept);
        if (at >= save.past.steps.length || !E.jump(-(at + 1))) continue;
        // 這一步可能會用 @replace 改前面的字，所以前面的先換成新的
        for (const [key, entry] of entriesOf(E.S)) if (told.has(key)) entry.html = told.get(key).html;
        again(E, how);
      }
    } catch {
      continue;
    }
    // 玩家點開過的 {reveal} 照樣點開，內容要趁這一步的變數還在時算
    for (const id of opened) if (entriesOf(E.S).some(([, { html }]) => html.includes(`data-reveal="${id}"`))) E.reveal(id);
    const fresh = entriesOf(E.S);
    for (const [key, { html, label }] of fresh) if (told.has(key) || key.split('|')[2] === String(turn)) told.set(key, { html, label });
  }
  for (const [key, entry] of entriesOf(save.state)) {
    const next = told.get(key);
    if (!next) continue;
    // 舊存檔裡內容藏在 HTML 裡的，在這裡點開
    entry.html = [...entry.html.matchAll(/data-revealed="([^"]+)"/g)].reduce((html, [, id]) => openReveal(html, id) ?? html, next.html);
    if (next.label) entry.label = next.label;
  }
}

function again(E, [what, ...args]) {
  if (what === 'choose') E.choose(...args);
  else if (what === 'go') E.go(...args);
  else if (what === 'open') E.open(...args);
  else if (what === 'tick') E.tick(...args);
  else if (what === 'ticks') for (const [id, times] of args[0]) for (let i = 0; i < times; i++) E.tick(id);
}
