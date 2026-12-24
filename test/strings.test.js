/** 路線圖第 18 項：玩家看得到的字不准寫死，每一句都要有英文和簡中。 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Engine, Saves, memoryBackend } from '../src/core/index.js';
import { builtins } from '../src/core/builtins.js';
import { PHASES } from '../src/core/clock.js';
import { SHARED } from '../src/core/mix.js';
import { skipLiteral } from '../src/core/scan.js';
import { packOf, said, tell, translator } from '../src/core/text.js';
import { en } from '../src/strings/en.js';
import { ja } from '../src/strings/ja.js';
import { ko } from '../src/strings/ko.js';
import { hans } from '../src/strings/zh-Hans.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const list = (dir) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((name) => name.endsWith('.js')).map((name) => `${dir}/${name}`);
const HAN = /[\p{Script=Han}、；：（）「」，。\u3000]/u;

/** 給作者看的：開發工具整個檔案、警告、回報錯誤時說「哪一塊」、編輯器和主控台的訊息。 */
const AUTHOR_FILES = new Set(['src/view/dev.js']);
const AUTHOR_CALL = /(?:E\.warn|E\.fault|E\.unknown|attach|resolve|console\.\w+)\($/;

/** 原始碼裡每一段寫了中文的字串：{ line, text, calls }。calls 是包著它的呼叫，最後一個最近。 */
function chinese(source, line = 1, outer = []) {
  const found = [];
  const open = [...outer];
  for (let i = 0; i < source.length; i++) {
    if (source.startsWith('//', i)) i = source.indexOf('\n', i);
    else if (source.startsWith('/*', i)) i = source.indexOf('*/', i) + 1;
    else if (source[i] === '(') open.push(/[\w$.]*\($/.exec(source.slice(Math.max(0, i - 40), i + 1))[0]);
    else if (source[i] === ')') open.pop();
    else {
      const end = skipLiteral(source, i);
      if (end <= i) continue;
      const text = source.slice(i, end);
      // 樣板字串裡 ${…} 的程式不算字，另外看
      const plain = text.startsWith('`') ? text.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '') : text;
      if (!text.startsWith('/') && HAN.test(plain)) found.push({ line: line + source.slice(0, i).split('\n').length - 1, text, calls: [...open] });
      if (text.startsWith('`')) for (const { 0: inner, index } of text.matchAll(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g)) found.push(...chinese(inner.slice(2, -1), line + source.slice(0, i + index).split('\n').length - 1, open));
      i = end - 1;
    }
  }
  return found;
}

test('畫面層的程式裡，玩家看得到的字都經過 t()', () => {
  const loose = [];
  for (const file of [...list('src/view'), 'src/index.js']) {
    if (AUTHOR_FILES.has(file)) continue;
    for (const { line, text, calls } of chinese(read(file))) {
      const inside = calls.at(-1) ?? '';
      if (/(?:^|\.)t\($/.test(inside) || calls.some((call) => AUTHOR_CALL.test(call))) continue;
      loose.push(`${file}:${line} ${text}`);
    }
  }
  // 視窗的標題在開的時候才翻譯；開發版的標題、找不到圖片時的警告只有作者看得到
  const fine = /app\.js:\d+ (?:'存檔'|'設定'|`\$\{E\.title\}（開發）`)$|actor\.js:\d+ `立繪圖層「/;
  assert.deepEqual(loose.filter((one) => !fine.test(one)), []);
});

test('掃描器自己是準的：寫死的抓得到，註解、警告、t() 不算', () => {
  const texts = (source) => chinese(source).filter(({ calls }) => !/(?:^|\.)t\($/.test(calls.at(-1) ?? '') && !calls.some((call) => AUTHOR_CALL.test(call))).map(({ text }) => text);
  assert.deepEqual(texts("make('b', '', '存檔')"), ["'存檔'"]);
  assert.deepEqual(texts("make('b', '', t('存檔')); // 註解裡的字\nE.warn(`沒有「${id}」`)"), []);
  assert.deepEqual(texts('node.title = `${a}　共 ${n} 個`'), ['`${a}　共 ${n} 個`']);
  assert.deepEqual(texts("x = `${t('存檔')} ${ok ? '好' : ''}`"), ["'好'"]);
});

/** 程式裡用到的每一句。 */
const used = new Set([
  ...['src/core', 'src/view'].flatMap(list).concat('src/index.js').flatMap((file) => [...read(file).matchAll(/(?<![\w$])t\('((?:[^'\\]|\\.)*)'/g)].map((match) => match[1])),
  ...Object.entries(builtins.settings).map(([id, { label }]) => label ?? id),
  ...PHASES.map(([, name]) => name),
  '存檔', '設定', ...Object.values(SHARED),
]);

test('每種語言每一句都有，也沒有多出來的', () => {
  assert.ok(used.size > 50, `只找到 ${used.size} 句，掃描方式可能壞了`);
  for (const [name, pack] of Object.entries({ en, hans, ja, ko })) {
    assert.deepEqual([...used].filter((key) => !(key in pack)), [], `${name} 少了`);
    assert.deepEqual(Object.keys(pack).filter((key) => !used.has(key)), [], `${name} 多了，程式裡已經沒有這句`);
    for (const [key, text] of Object.entries(pack)) {
      const holes = (one) => [...one.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]).sort();
      assert.deepEqual(holes(text), holes(key), `${name}「${key}」的 {…} 對不上`);
    }
  }
  const leaked = Object.entries(en).filter(([, text]) => HAN.test(text.replace(/\{[^}]*\}/g, '')));
  assert.deepEqual(leaked, [], '英文裡還有中文');
  assert.deepEqual(Object.values(ko).filter((text) => HAN.test(text.replace(/\{[^}]*\}/g, ''))), [], '韓文裡還有中文');
});

test('寫給作者看的錯誤，不會原樣貼給看不懂中文的玩家', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const [zh, english] = [translator(), translator(en, {}, null, 'en')];
  const wrong = Object.assign(new Error('a.kitan:3  找不到段落「末」。'), { file: 'a.kitan', line: 3 });
  assert.equal(tell(wrong, zh), wrong.message);
  assert.equal(tell(wrong, english), 'There is a mistake in a.kitan, line 3.');
  assert.equal(tell(new Error('體力必須是數字'), english), 'Details are in the browser console.');
  assert.equal(log.mock.callCount(), 2, '原文要留在主控台');
  assert.equal(tell(new Error('QuotaExceeded'), english), 'QuotaExceeded');
  assert.equal(tell(said('No passage called “廚房”.'), english), 'No passage called “廚房”.');
  // 畫面層只有這幾行可以直接用 error.message：開發版的通知和記號、給作者的警告
  const raw = [...list('src/view'), 'src/index.js', 'src/core/mix.js'].filter((file) => !AUTHOR_FILES.has(file)).flatMap((file) => read(file).split('\n').filter((line) => /error\.message/.test(line) && !line.includes('E.dev ?')).map((line) => `${file} ${line.trim()}`));
  assert.deepEqual(raw, ['src/view/prose.js mark.title = `${error.where ?? \'\'} ${error.message}`.trim();']);
});

test('語言代號對到哪一套', () => {
  assert.deepEqual(['zh-Hant', 'zh-TW', 'zh', 'zh-HK'].map(packOf), [null, null, null, null]);
  assert.deepEqual(['zh-CN', 'zh-Hans', 'zh-Hans-CN', 'zh-SG'].map(packOf), Array(4).fill('zh-Hans'));
  assert.deepEqual(['en', 'en-US', 'EN-gb'].map(packOf), ['en', 'en', 'en']);
  assert.deepEqual(['ja', 'ko-KR', 'fr', 'enx'].map(packOf), ['ja', 'ko', undefined, undefined]);
});

test('strings 左邊寫鍵或畫面上看到的字都行，也可以給函式', () => {
  const t = translator(en, { Saves: 'Journal', 讀取: 'Resume', '第 {n} 天': ({ n }) => `Day ${n} of 30` });
  assert.deepEqual([t('存檔'), t('讀取'), t('第 {n} 天', { n: 3 }), t('關閉'), t('沒有這句')], ['Journal', 'Resume', 'Day 3 of 30', 'Close', '沒有這句']);
  assert.equal(translator({}, { 存檔: '寫日記' })('存檔'), '寫日記');
  assert.equal(translator()('已安裝 {名}', { 名: '{n}' }), '已安裝 {n}', '填進去的字不會再被當成洞');
});

test('核心給玩家看的字也跟著語言走：代價、時間、存檔錯誤', async () => {
  const E = new Engine({ id: 't', clock: { start: '20:00' }, stats: { gold: { label: 'Gold', start: 1, min: 0 } }, story: ':: a\n{clock.phase}\n+ Buy\n  @cost $gold -5\n+ Rest\n  @cost 1h30m\n+ Back -> @back' }, { words: en, lang: 'en' });
  E.start(1);
  const [buy, rest, back] = E.menu();
  assert.match(E.S._log[0].html, /Night/);
  assert.deepEqual([buy.locked, rest.costs, back.locked], [['Not enough Gold: need 5, have 1'], ['1 h 30 min'], ['Nothing to go back to']]);
  const saves = new Saves(E, { backend: memoryBackend() });
  await assert.rejects(saves.read('slot-1'), /This slot is empty\./);
  assert.equal((await saves.write('slot-1')).clock, 'Day 1 20:00');
});
