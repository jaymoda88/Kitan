/**
 * 介面上的字。程式裡一律寫 t('存檔')，鍵就是繁體中文，所以繁中不需要語言包。
 * 其他語言放在 src/strings/，形狀是 { 繁中: 那個語言 }。
 *
 * 作者可以在 game.js 的 strings 改掉任何一句。左邊寫「畫面上看到的字」就好：
 *   strings: { 存檔: '寫日記' }        繁中遊戲
 *   strings: { Saves: 'Journal' }     英文遊戲
 */

const HOLE = /\{([\p{L}\p{N}_]+)\}/gu;

/** 語言代號 → 內建的哪一套。null 是繁中，不用語言包；undefined 是沒有內建。 */
export function packOf(lang = 'zh-Hant') {
  const code = String(lang).toLowerCase();
  if (/^zh(?:-(?:cn|sg|hans))(?:-|$)/.test(code)) return 'zh-Hans';
  if (/^zh(?:-|$)/.test(code)) return null;
  if (/^en(?:-|$)/.test(code)) return 'en';
  return undefined;
}

/** 回傳 t(字, { 名稱: 值 })。沒有翻譯的就用原本的字，所以不會印出空白。 */
export function translator(pack = {}, own = {}) {
  const table = new Map(Object.entries(pack));
  const back = new Map(); // 畫面上看到的字 → 鍵
  for (const [key, text] of table) if (typeof text === 'string' && !back.has(text)) back.set(text, key);
  for (const [seen, text] of Object.entries(own)) table.set(table.has(seen) ? seen : (back.get(seen) ?? seen), text);
  return (key, values = {}) => {
    const text = table.get(key) ?? key;
    if (typeof text === 'function') return String(text(values));
    return text.replace(HOLE, (whole, name) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
  };
}
