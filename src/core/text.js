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
  return /^(en|ja|ko)(?:-|$)/.exec(code)?.[1];
}

/**
 * 回傳 t(字, { 名稱: 值 })。沒有翻譯的就用原本的字，所以不會印出空白。
 * look 是遊戲自己的翻譯，見 words.js；玩的是原文時不用給。lang 是玩家現在看的語言。
 */
export function translator(pack = {}, own = {}, look = null, lang = 'zh-Hant') {
  const table = new Map(Object.entries(pack));
  const back = new Map(); // 畫面上看到的字 → 鍵
  for (const [key, text] of table) if (typeof text === 'string' && !back.has(text)) back.set(text, key);
  for (const [seen, text] of Object.entries(own)) {
    // 換成別的語言時，作者改過的字也要有翻譯才用，不然英文畫面上會冒出一句中文
    const said = look && !back.has(seen) ? look(text) : text;
    if (said !== undefined) table.set(table.has(seen) ? seen : (back.get(seen) ?? seen), said);
  }
  const t = (key, values = {}) => {
    const text = table.get(key) ?? look?.(String(key)) ?? key;
    if (typeof text === 'function') return String(text(values));
    return String(text).replace(HOLE, (whole, name) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
  };
  return Object.assign(t, { lang }); // tell() 要知道玩家看不看得懂中文
}

/** 寫給玩家看的錯誤：訊息已經翻譯過，可以直接放上畫面。 */
export const said = (message) => Object.assign(new Error(message), { said: true });

/**
 * 錯誤要怎麼跟玩家說。said() 的照講；其他都是寫給作者看的中文，看得懂中文的人才給原文，
 * 別的語言只說在哪個檔案第幾行，原文進主控台。瀏覽器自己丟的錯誤是英文，誰都給。
 */
export function tell(error, t) {
  const message = error?.message ?? String(error);
  if (error?.said || packOf(t.lang) === null || packOf(t.lang) === 'zh-Hans' || !/\p{Script=Han}/u.test(message)) return message;
  console.error('[Kitan]', error);
  if (error.file && error.line) return t('{檔案} 第 {n} 行有錯。', { 檔案: error.file, n: error.line });
  return t('詳細的原因寫在瀏覽器的主控台。');
}

/** 語言的名字，用它自己的文字寫：English、日本語、简体中文。 */
export function nameOfLang(code) {
  const known = { 'zh-hant': '繁體中文', 'zh-hans': '简体中文', zh: '中文' }[code.toLowerCase()];
  if (known) return known;
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return code;
  }
}

/** wants 是玩家的瀏覽器想要的語言，照順序；have 是遊戲有的。都對不上就回傳 null。 */
export function pickLang(wants, have) {
  const main = (code) => code.toLowerCase().split('-')[0];
  const zh = (code) => (main(code) === 'zh' ? (packOf(code) ?? 'zh-Hant') : null);
  for (const want of wants) {
    const found =
      have.find((one) => one.toLowerCase() === want.toLowerCase()) ??
      (zh(want) ? (have.find((one) => zh(one) === zh(want)) ?? have.find(zh)) : have.find((one) => main(one) === main(want)));
    if (found) return found;
  }
  return null;
}
