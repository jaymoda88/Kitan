/**
 * 對標：docs/parity.json 裡標「有」的項目，這裡一一證明真的有。
 * 也檢查那份表自己：每個「有」都要附上存在的測試，數字要和版本對得上。
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Engine, Saves, compileNow, memoryBackend } from '../src/core/index.js';
import { visibleText } from '../src/core/output.js';
import { audioSystem } from '../src/view/audio.js';
import { bundle, openProject, toHtml } from '../tools/project.js';
import { STATUS, readParity, tally, testNames } from '../tools/parity.js';

const boot = (story, definition = {}, options) => {
  const E = new Engine({ id: 't', story, ...definition }, options);
  E.start(1);
  return E;
};
const shown = (E) => E.S._log.at(-1).html;
const show = (story, definition, options) => shown(boot(`:: a\n${story}\n:: b [夜 冷]\n乙`, definition, options));
const pick = (E, label) => E.choose(E.menu().find((item) => item.label === label).id);

// ---- 計分表自己 ------------------------------------------------------------

test('計分表：每個「有」、macro 的每個「部分」都附上真的存在的測試', async () => {
  const { items } = await readParity();
  const names = await testNames();
  // Macro 是最常用的，「部分」也要證明那一部分真的有
  const need = (item) => item.status === '有' || (item.class === 'Macro' && item.status === '部分') || item.test;
  const bad = items.filter((item) => need(item) && !names.has(item.test)).map((item) => `${item.class}／${item.name}：${item.test ?? '沒有附測試'}`);
  assert.deepEqual(bad, []);
});

test('計分表：項目齊全，數字和目前的版本對得上', async () => {
  const { items, history } = await readParity();
  assert.equal(items.length, 665);
  for (const item of items) {
    assert.ok(STATUS.includes(item.status), `${item.name}：狀態「${item.status}」不對`);
    assert.ok(item.status === '有' || item.note, `${item.name}：不是「有」就要寫差在哪`);
  }
  assert.equal(new Set(items.map((item) => `${item.class}|${item.group}|${item.name}`)).size, 665, '有重複的項目');
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(history[version], tally(items), `history 裡的 ${version} 要照現在的數字更新`);
});

// ---- 劇本 ------------------------------------------------------------------

test('對標 連結：[[段落]]、[[文字->段落]]，文字和目標都能用變數', () => {
  const html = show('[[b]] [[去->b]] [[{$字}->{$站}]]', { state: { 字: '出發', 站: 'b' } });
  assert.equal(html.match(/data-goto="b"/g).length, 3);
  assert.match(html, />b<.*>去<.*>出發</);
});

test('對標 點圖片換段落', () => {
  assert.match(show('[[![門](門.png)->b]]', { assets: { '門.png': 'x' } }), /<button[^>]*data-goto="b"><img src="門\.png" alt="門"><\/button>/);
});

test('對標 點圖片換段落，順便改變數', () => {
  const E = boot(':: a\n[[![門](門.png)->b][$門開 = true]]\n:: b\n{$門開}', { assets: { '門.png': 'x' } });
  const [, place] = /data-act="([^"]+)"><img/.exec(E.S._log.at(-1).html);
  assert.equal(E.choose(place.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<')), true);
  assert.equal(shown(E), '<p>true</p>');
});

/** SugarCube 官方文件裡，七個輸入 macro 的範例做的事，用 Kitan 的寫法再做一遍。 */
test('對標 七個輸入 macro 的範例：預設值、自動聚焦、按 Enter 換段落、選項來自清單和物件', () => {
  const story = `:: a
派 {input $派 藍莓} {input $名 "" enter=b autofocus}
{textarea $日記 "第一天" autofocus}
{number $年紀 1 120} {number $半 min=0 max=1 step=0.5}
{check $洗好 label=洗好了} {check $口味 香草 巧克力}
{radio $餡 藍莓} {radio $餡 櫻桃}
{select $肉 雞 牛 魚} {select $國 of $國家} {select $碼 of $代碼}
{cycle $果 蘋果 香蕉 櫻桃 once=true} {cycle $號 of [1, 2, 3]}
:: b
到了`;
  const E = boot(story, { state: { 國家: ['冰島', '丹麥'], 代碼: { 冰島: 'IS', 丹麥: 'DK' } } });
  const S = E.store.snapshot();
  assert.deepEqual([S.派, S.名, S.日記, S.年紀, S.半, S.洗好, S.口味, S.餡, S.肉, S.國, S.碼, S.果, S.號], ['藍莓', '', '第一天', 1, 0, false, '香草', '', '雞', '冰島', 'IS', '蘋果', 1]);
  const html = E.S._log.at(-1).html;
  assert.equal(html.match(/<(?:input|textarea|select|button)[^>]*data-input/g).length, 14);
  assert.equal(html.match(/ autofocus=""/g).length, 2);
  assert.match(html, /&quot;enter&quot;:&quot;b&quot;/);
  assert.match(html, /&quot;once&quot;:true/);
  assert.throws(() => boot(':: a\n{check $x 要}'), /寫兩個/);
});

test('對標 HTML 實體照樣顯示', () => assert.equal(show('&copy; &hearts;'), '<p>&copy; &hearts;</p>'));

test('對標 運算式：一行好幾個運算、索引、樣板字串、把運算式當參數', () => {
  const E = boot(':: a\n@set $甲 = 1; $乙 = [5, 6]\n@收 {$乙[1] + 1} 名={`第${$甲}`}\n{$乙[0]} {$丙.丁[0]} {[1, 2].map((x) => x * 2).join()}', {
    state: { 甲: 0, 乙: [], 丙: { 丁: ['深'] } },
    directives: { 收(o, args, named) { this.got = [args, named]; } },
  });
  assert.equal(shown(E), '<p>5 深 2,4</p>');
  assert.deepEqual(E.got, [[7], { 名: '第1' }]);
});

test('對標 變數不用先宣告；strict: true 時才會報錯', () => {
  assert.equal(show('@set $新 = 3\n{$新}'), '<p>3</p>');
  assert.throws(() => show('@set $新 = 3', { strict: true }), /沒有宣告過/);
});

test('對標 @set 改值、delete 刪掉、@js 執行一行或一整塊', () => {
  const E = boot(':: a\n@set $數 += 2\n@js delete $包.鑰匙\n@js\nfor (let i = 0; i < 3; i++) {\n  $數 += 10;\n}\n@end\n{$數} {Object.keys($包).length}', { state: { 數: 1, 包: { 鑰匙: 1 } } });
  assert.equal(shown(E), '<p>33 0</p>');
});

test('對標 @for 裡的選項記得當下的值', () => {
  const E = boot(':: a\n@for _x of ["甲", "乙", "丙"]\n+ 選{_x}\n  拿到{_x}\n@end');
  pick(E, '選乙');
  assert.match(shown(E), /拿到乙/);
});

test('對標 <<print>>：平常跳脫；值裡有標記的用 {kitan:}，有 HTML 的用 {html:}', () => {
  const state = { 字: '**粗** [[去->b]] <i>x</i>' };
  assert.equal(show('{$字}', { state }), '<p>**粗** [[去-&gt;b]] &lt;i&gt;x&lt;/i&gt;</p>');
  assert.match(show('{kitan: $字}', { state }), /<strong>粗<\/strong> <button[^>]*data-goto="b"[^>]*>去<\/button> <i>x<\/i>/);
  assert.match(show('{html: $字}', { state }), /<i>x<\/i>/);
});

test('對標 <<linkappend>> <<linkprepend>>：點了之後原本的字留著，內容接在後面或前面', () => {
  const E = boot(':: a\n我看到{reveal 門}門後的人{/reveal}、{reveal 光}有光{/reveal}');
  const read = () => visibleText(E).html.replace(/<span hidden>.*?<\/span>/g, '').replace(/<[^>]+>/g, '');
  assert.match(read(), /我看到門.*光/);
  for (const [, id] of [...visibleText(E).html.matchAll(/ data-reveal="([^"]*)"/g)]) E.reveal(id);
  assert.equal(read(), '我看到門後的人、有光');
});

test('對標 <<back>>：文字連結和選項都能退一步，沒得退就鎖著', () => {
  const E = boot(':: a\n+ 走 -> b\n:: b\n[[反悔->@back]]\n+ 退 -> @back');
  pick(E, '走');
  assert.match(shown(E), /data-goto="@back"/);
  pick(E, '退');
  assert.equal(E.S._passage, 'a');
});

test('對標 <<addclass>> <<removeclass>> <<toggleclass>>：class 寫成數值，數值變了就跟著換', () => {
  const E = boot(':: a\n@live\n<div class="牆 {$天氣}">字</div>\n@end\n+ 下雨\n  @set $天氣 = "雨"\n+ 停\n  @set $天氣 = ""', { state: { 天氣: '' } });
  const now = () => /<div class="(牆[^"]*)"/.exec(visibleText(E).html)[1].trim();
  const seen = [now()];
  for (const label of ['下雨', '停']) seen.push((pick(E, label), now()));
  assert.deepEqual(seen, ['牆', '牆 雨', '牆']);
});

test('對標 <<masteraudio>>：總音量、靜音、全停、全部先載好', () => {
  const E = boot(':: a\n一', { audio: { tracks: { 甲: '甲.mp3', 乙: '乙.mp3' } }, assets: { '甲.mp3': '甲', '乙.mp3': '乙' } });
  const loaded = [];
  E.audio.driver = { info: () => ({}), load: (name) => loaded.push(name), unload: (name) => loaded.push(`-${name}`) };
  const run = (target, actions, options) => E.act(() => E.audio.run(target, actions, options));
  run(':all', 'load');
  run('甲', 'play');
  run(':master', 'mute', { volume: 0.5 });
  assert.deepEqual([loaded, E.audio.wanted()[0].muted, E.audio.wanted()[0].volume], [['甲', '乙'], true, 0.5]);
  run(':master', 'unmute');
  assert.equal(E.audio.wanted()[0].muted, false);
  run(':master', 'stop');
  assert.deepEqual(E.audio.wanted(), []);
  run(':all', 'unload');
  assert.deepEqual(loaded.slice(2), ['-甲', '-乙']);
});

test('對標 <<removeaudiogroup>> <<removeplaylist>>：用程式拿掉', () => {
  const E = boot(':: a\n一', { audio: { tracks: { 甲: '甲.mp3' }, groups: { 組: ['甲'] }, lists: { 單: ['甲'] } }, assets: { '甲.mp3': '甲' } });
  E.audio.run(':組', 'stop');
  assert.deepEqual([E.audio.groups.has('組'), E.audio.groups.get('組'), E.audio.lists.has('單'), E.audio.lists.get('單').length], [true, ['甲'], true, 1]);
  E.audio.groups.delete('組');
  E.audio.lists.clear();
  assert.throws(() => E.audio.run(':組', 'stop'), /找不到/);
  assert.throws(() => E.audio.playlist('單', 'play'), /找不到/);
});

test('對標 @include 可以包在 HTML 標籤裡', () => {
  assert.equal(show('<aside class="框">\n@include b\n</aside>'), '<aside class="框"><p>乙</p></aside>');
});

test('對標 @goto 立刻跳走，後面的一行都不跑', () => {
  const E = boot(':: a\n@goto b\n@set $數 = 9\n:: b\n到了', { state: { 數: 0 } });
  assert.deepEqual([E.S._passage, E.S.數], ['b', 0]);
});

// ---- 函式與狀態 ------------------------------------------------------------

test('對標 同一個種子得到同樣的亂數；E.roll、E.start(種子)、S._rng', () => {
  const run = (seed) => {
    const E = new Engine({ id: 't', story: ':: a\n{random(1, 1000)} {either("甲", "乙", "丙")} {either([1, 2])}' });
    E.start(seed);
    return [shown(E), E.roll(), E.S._rng];
  };
  assert.deepEqual(run(7), run(7));
  assert.notDeepEqual(run(7), run(8));
  assert.ok(run(7)[1] >= 0 && run(7)[1] < 1);
});

test('對標 陣列、字串、數字的原生方法都能用在狀態上，也能回上一步', () => {
  const E = boot(
    ':: a\n+ 改\n  @js $甲.push(4); $甲.unshift(0); $甲.pop(); $甲.shift(); $甲 = $甲.concat([9])\n  {$甲.join("")} {$深.flat().length} {$甲.flatMap((x) => [x, x]).length} {$甲.includes(9)} {$甲[0]} {$甲.at(-1)} {$字[0]}{$字.at(-1)}{$字.includes("二")} {Math.trunc(1.7)}',
    { state: { 甲: [3, 1], 深: [[1], [2]], 字: '一二三' } },
  );
  pick(E, '改');
  assert.equal(shown(E), '<p>319 2 6 true 3 9 一三true 1</p>');
  E.back();
  assert.deepEqual(E.store.snapshot().甲, [3, 1]);
});

test('對標 目前段落、第幾步、來過幾次、可以退幾步，都讀得到', () => {
  const E = boot(':: a\n{$_passage} {$_turn}\n:: b\n{$_passage} {$_turn} {visited("a")} {visited("沒去過的")}');
  assert.equal(shown(E), '<p>a 1</p>');
  assert.equal(E.store.steps, 0);
  E.go('b');
  assert.equal(shown(E), '<p>b 2 1 0</p>');
  assert.deepEqual([E.S._passage, E.S._turn, E.store.steps, E.S._visits.a, 'c' in E.S._visits], ['b', 2, 1, 1, false]);
});

test('對標 E.passages：查段落、看別段的標籤、篩選、執行中增減', () => {
  const E = boot(':: a\n{E.passages.get("b").tags.join("、")}\n:: b [夜 冷]\n乙');
  assert.equal(shown(E), '<p>夜、冷</p>');
  assert.deepEqual([E.passages.has('b'), E.passages.has('c')], [true, false]);
  assert.deepEqual([...E.passages.values()].filter((passage) => passage.tags.includes('夜')).map((passage) => passage.name), ['b']);
  assert.equal([...E.passages.values()].find((passage) => passage.tags.length === 0).name, 'a');
  for (const passage of compileNow(':: c\n新的 {1 + 1}')) E.passages.set(passage.name, passage);
  E.go('c');
  assert.equal(shown(E), '<p>新的 2</p>');
  E.passages.delete('b');
  assert.throws(() => E.go('b'), /找不到段落/);
});

test('對標 E.store 用路徑讀寫巢狀的狀態，也查得到規則', () => {
  const E = boot(':: a\n一', { state: { 人: { 顏: { 交情: 1 } } }, stats: { 體力: { min: 0, max: 20, start: 12 } } });
  E.act(() => E.store.set('人.顏.交情', 3));
  assert.deepEqual([E.store.get('人.顏.交情'), E.store.get('人.沒有.交情'), E.store.has('體力'), E.store.has('沒有')], [3, undefined, true, false]);
  assert.equal(E.store.rule('體力').max, 20);
  E.back();
  assert.equal(E.store.get('人.顏.交情'), 1);
});

test('對標 o.passage 有名稱和標籤', () => assert.equal(show('{o.passage.name} {o.passage.tags.length}'), '<p>a 0</p>'));

test('對標 狀態放得下布林、數字、字串、null、陣列、物件，存讀後一樣', () => {
  const state = { 真: true, 數: -1.5, 字: '〈&"', 空: null, 列: [1, [2, { 深: '層' }]], 物: { 甲: { 乙: [] } } };
  const E = boot(':: a\n一', { state });
  const saves = new Saves(E, { backend: memoryBackend() });
  const text = saves.export();
  E.S.列 = [];
  saves.import(text);
  const after = E.store.snapshot();
  for (const [key, value] of Object.entries(state)) assert.deepEqual(after[key], value, key);
});

// ---- game.js ---------------------------------------------------------------

test('對標 start、title、id、version、起始狀態', () => {
  const E = new Engine({ id: '島', version: 3, title: '島的故事', start: '海邊', story: ':: 山上\n山\n:: 海邊\n海', state: () => ({ 錢: 5 }), on: { start: (_, engine) => void (engine.S.錢 += engine.H.random(1, 1)) } });
  E.start(1);
  assert.deepEqual([E.S._passage, E.config.title, E.S.錢], ['海邊', '島的故事', 6]);
  const save = new Saves(E, { backend: memoryBackend() }).pack();
  assert.deepEqual([save.game, save.version], ['島', 3]);
});

test('對標 undo：最多退幾步；0 就不能退', () => {
  const walk = (undo) => {
    const E = boot(':: a\n一', { undo });
    for (let i = 0; i < 5; i++) E.go('a');
    return [E.store.steps, E.canBack];
  };
  assert.deepEqual([walk(2), walk(0), walk(undefined)], [[2, true], [0, false], [5, true]]);
});

test('對標 E.busy：回合進行中是 true，其他時候是 false', () => {
  const seen = [];
  const E = boot(':: a\n一', { on: { enter: (_, engine) => seen.push(engine.busy) } });
  assert.deepEqual([seen, E.busy], [[true], false]);
});

test('對標 E.go 換段落、@restart 重新開始', () => {
  const E = boot(':: a\n+ 重來\n  @restart\n:: b\n乙', { state: { 數: 1 } });
  E.go('b');
  assert.equal(E.S._passage, 'b');
  E.go('a');
  E.act(() => (E.S.數 = 9));
  pick(E, '重來');
  assert.deepEqual([E.S._passage, E.S.數, E.S._turn], ['a', 1, 1]);
});

test('對標 自訂指令：參數、具名參數、this、出錯會指出行號；查、換、拿掉', () => {
  const E = boot(':: a\n@記 1 "兩 個" 色=紅', { directives: { 記(o, args, named) { o.w(JSON.stringify([args, named, this instanceof Engine])); } } });
  assert.equal(shown(E), '[[1,"兩 個"],{"色":"紅"},true]');
  assert.deepEqual([E.directives.has('記'), typeof E.directives.get('記'), E.directives.has('沒有')], [true, 'function', false]);
  assert.throws(() => boot(':: a\n\n@壞', { directives: { 壞() { throw new Error('不行'); } } }), (error) => error.message === '不行' && /:3/.test(error.where));
  assert.equal(boot(':: a\n一', { directives: { restart: false } }).directives.has('restart'), false);
});

test('對標 helpers：劇本用 fn 叫；執行中能加、能查、能拿掉', () => {
  const E = boot(':: a\n{fn.招呼("王")} {fn.稅}\n:: b\n{fn.再見()}', { helpers: { 招呼: (name) => `你好${name}`, 稅: 0.1 } });
  assert.equal(shown(E), '<p>你好王 0.1</p>');
  E.fn.再見 = () => '再見';
  E.go('b');
  assert.equal(shown(E), '<p>再見</p>');
  delete E.fn.再見;
  assert.deepEqual([Object.keys(E.fn), '再見' in E.fn], [['招呼', '稅'], false]);
});

test('對標 事件的順序；setup 在開場前；E.on 能取消；能發自己的事件', () => {
  const seen = [];
  const log = (name) => () => void seen.push(name);
  const names = ['start', 'turn:before', 'enter', 'turn:after', 'turn:done'];
  const E = boot(':: a\n@js fn.記("內文")', { setup: log('setup'), helpers: { 記: (name) => void seen.push(name) }, on: { ...Object.fromEntries(names.map((name) => [name, log(name)])), 自訂: ({ 值 }) => void seen.push(值) } });
  assert.deepEqual(seen, ['setup', 'start', 'turn:before', 'enter', '內文', 'turn:after', 'turn:done']);
  seen.length = 0;
  const off = E.on('自訂', log('第二個'));
  E.emit('自訂', { 值: 1 });
  off();
  E.emit('自訂', { 值: 2 });
  assert.deepEqual(seen, [1, '第二個', 2]);
});

// ---- 存檔、設定、聲音 ------------------------------------------------------

test('對標 Kitan.saves：寫、讀、刪、自動、列出、數一數、找最新的、匯出匯入', async () => {
  const E = boot(':: a\n一', { state: { 數: 1 } });
  const saves = new Saves(E, { slots: 3, autos: 2, backend: memoryBackend() });
  assert.deepEqual([saves.slots, saves.autos], [3, 2]);
  await saves.write('slot-1', { 備註: '決戰前' });
  E.act(() => (E.S.數 = 2));
  for (let i = 0; i < 3; i++) await saves.auto();
  const list = await saves.list();
  assert.equal(list.length, 3);
  assert.equal(list.filter((save) => save.slot.startsWith('auto')).length, 2);
  assert.equal(list.some((save) => save.slot === 'slot-2'), false);
  assert.match([...list].sort((a, b) => b.when - a.when)[0].slot, /^auto-/);
  const first = list.find((save) => save.slot === 'slot-1');
  assert.deepEqual([first.備註, first.place, first.turn], ['決戰前', 'a', 1]);
  await saves.read('slot-1');
  assert.equal(E.S.數, 1);
  await saves.read('auto-0');
  assert.equal(E.S.數, 2);
  const text = saves.export();
  await saves.read('slot-1');
  saves.import(text);
  assert.equal(E.S.數, 2);
  await saves.remove('slot-1');
  await saves.remove('auto-0');
  assert.deepEqual((await saves.list()).map((save) => save.slot), ['auto-1']);
});

test('對標 玩家設定：改了會記住，下次打開還在', (t) => {
  const box = new Map();
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => box.get(key) ?? null, setItem: (key, value) => box.set(key, value) } });
  t.after(() => (real ? Object.defineProperty(globalThis, 'localStorage', real) : delete globalThis.localStorage));
  const open = (id) => {
    const { settings } = boot(':: a\n一', { id });
    settings.attach({ get: () => localStorage.getItem(id), set: (text) => localStorage.setItem(id, text) });
    return settings;
  };
  const settings = open('t');
  assert.equal(settings.get('size'), 1);
  settings.set('size', 1.2);
  settings.set('自己的', '也行');
  const next = open('t');
  assert.deepEqual([next.get('size'), next.get('自己的'), open('別款').get('size')], [1.2, '也行', 1]);
});

test('對標 背景音樂等到玩家第一次點擊才播，不會被瀏覽器擋掉', async (t) => {
  const heard = [];
  let allowed = false;
  const listeners = {};
  class Audio {
    constructor(src) { this.src = src; }
    play() { return allowed ? (heard.push(this.src), Promise.resolve()) : Promise.reject(Object.assign(new Error('擋'), { name: 'NotAllowedError' })); }
    pause() {}
    addEventListener() {}
    canPlayType() { return 'maybe'; }
  }
  const real = { Audio: globalThis.Audio, document: globalThis.document };
  Object.assign(globalThis, { Audio, document: { addEventListener: (type, run) => (listeners[type] = run) } });
  t.mock.timers.enable({ apis: ['setInterval'] });
  t.after(() => Object.assign(globalThis, real));
  const E = boot(':: a\n@bgm 雨.mp3', { assets: { '雨.mp3': '網址' } });
  audioSystem({ E, S: E.S, effect: (run) => E.store.effect(run), on: (name, run) => E.on(name, run), settings: { get: (id) => id !== 'volume.mute' }, signal: new AbortController().signal, cleanup() {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(heard, []);
  allowed = true;
  listeners.pointerdown();
  assert.deepEqual(heard, ['網址']);
});

// ---- 打包 ------------------------------------------------------------------

test('對標 打包：圖片、字型、聲音、樣式表、script 全部放進一個 HTML', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-parity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // 二進位內容，打包工具才會照一般檔案的方式轉
  const bytes = (text) => Buffer.from([0xff, 0xfe, 0x00, ...Buffer.from(text), 0xff, 0x80, 0x00]);
  const files = {
    'kitan.json': '{ "title": "測試", "lang": "ja" }',
    'game.js': "import { defineGame } from 'kitan';\nimport { 招呼 } from './工具.js';\nexport default defineGame({ id: 't', helpers: { 招呼 } });",
    '工具.js': "export const 招呼 = () => '從別的檔案來的';",
    'story/a.kitan': ':: a\n![](圖.png)\n![](https://example.com/遠.png)\n@bgm 雨.mp3',
    'style.css': "@import './先.css';\n@import './後.css';\n@font-face { font-family: 字; src: url('./字.woff2'); }\n.底 { background: url('./底.png'); }",
    '先.css': '.順序 { color: red; }',
    '後.css': '.順序 { color: blue; }',
    '底.png': bytes('BG'), '字.woff2': bytes('FONT'), 'assets/圖.png': bytes('PNG'), 'assets/雨.mp3': bytes('MP3'), 'assets/片.webm': bytes('WEBM'),
    'vendor/舊.js': 'window.舊套件 = 1;',
  };
  for (const name of ['jpg', 'webp', 'gif', 'avif', 'svg', 'ogg', 'wav', 'm4a']) files[`assets/檔.${name}`] = bytes(name);
  await Promise.all(['story', 'assets', 'vendor'].map((dir) => mkdir(path.join(root, dir))));
  await Promise.all(Object.entries(files).map(([name, text]) => writeFile(path.join(root, name), text)));
  const project = await openProject(root);
  const html = toHtml(project, await bundle(project));
  const data = (type, text) => `data:${type};base64,${bytes(text).toString('base64')}`;
  const wanted = { 'image/png': 'PNG', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'audio/mpeg': 'MP3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mp4': 'm4a', 'video/webm': 'WEBM', 'font/woff2': 'FONT' };
  for (const [type, text] of Object.entries(wanted)) assert.ok(html.includes(data(type, text)), type);
  assert.ok(html.includes(data('image/png', 'BG')), '樣式表裡的圖');
  for (const part of ['<html lang="ja">', '從別的檔案來的', 'window.舊套件 = 1;', 'https://example.com/遠.png']) assert.ok(html.includes(part), part);
  assert.equal([...html.matchAll(/\.順序\{color:([^}]+)\}/g)].at(-1)[1], '#00f', '後面的樣式表蓋過前面的');
  assert.ok(html.indexOf('@layer base,vendor,guard,kitan') < html.indexOf('.順序'), '引擎的樣式在作者的前面');
  assert.doesNotMatch(html, /<(?:script|link)\b[^>]*\s(?:src|href)=/, '不能再去抓別的檔案');
});
