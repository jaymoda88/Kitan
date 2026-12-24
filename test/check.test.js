/**
 * kitan check：每種常見的錯，都要說得出是哪個檔、哪一行；正常的寫法不能誤報。
 * 一列一個案例：[名稱, 檔案, 預期]。檔案裡的 «» 標出錯在哪一行，跑之前會拿掉。
 * 預期是正規式時，還要對得上訊息；'乾淨' 是不能有錯誤也不能有提醒，'沒錯' 是可以提醒。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { check } from '../tools/check.js';
import { openProject } from '../tools/project.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const END = '\n+ 走 -> 末\n\n:: 末 [結局]\n完。\n';
const game = (body) => `import { defineGame } from 'kitan';\nexport default defineGame({\n  id: 't',\n${body}\n});\n`;
/** 一段劇本，後面接好結局。 */
const story = (text, more = {}) => ({ 'story/a.kitan': text + END, ...more });
const NPC = { 'game.js': game("  scenes: { 廚房: { layers: [], spots: { 灶前: { x: 1, y: 1 } } } },\n  npcs: { 顏: { name: '顏姨', acts: { 攪鍋: {} } } },") };
const event = (text) => ({ 'data/事件.yaml': `- 名: 甲\n  內文: |\n    你好。\n${text}` });

async function run(t, files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-check-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let at = null;
  for (let [file, content] of Object.entries(files)) {
    if (typeof content === 'string' && content.includes('«»')) {
      at = `${file.replace(/^story\//, '')}:${content.slice(0, content.indexOf('«»')).split('\n').length}`;
      content = content.replace('«»', '');
    }
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  try {
    return { at, ...(await check(await openProject(root), { runs: 4, steps: 30 })) };
  } catch (error) {
    if (!error.friendly) throw error; // 作者看到的不能是程式的堆疊
    return { at, errors: [error.message], notes: [] };
  }
}

const groups = {
  '檔案放錯地方、名稱打錯、內容不對': [
    ['stroy/', { 'stroy/a.kitan': ':: a [結局]\n嗨' }, /是不是要叫「story」/],
    ['layout/', story(':: a\n嗨', { 'layout/default.html': '<p>' }), /layout\/ {2}沒有讀進來。是不是要叫「layouts」/],
    ['styles.css', story(':: a\n嗨', { 'styles.css': 'p{}' }), /styles\.css {2}沒有讀進來/],
    ['劇本放進 vendor/', story(':: a\n嗨', { 'vendor/b.kitan': ':: b' }), /vendor\/b\.kitan {2}沒有讀進來/],
    ['.htm', story(':: a\n嗨', { 'layouts/b.htm': '<p>' }), /layouts\/b\.htm {2}.*\.html/],
    ['空的劇本', { 'story/a.kitan': '' }, /還沒有任何段落/],
    ['Big5 的劇本', { ...story(':: a\n嗨\n+ 去 -> b'), 'story/b.kitan': Buffer.concat([Buffer.from(':: b\n'), Buffer.from([0xa4, 0xa4, 0xa4, 0xe5]), Buffer.from('\n+ 回 -> a')]) }, /b\.kitan:2 {2}.*UTF-8/],
    ['圖是空的', story(':: a\n![x](圖.png)', { 'assets/圖.png': '' }), /assets\/圖\.png {2}是空的/],
    ['內容不是圖', story(':: a\n![x](圖.png)', { 'assets/圖.png': '文字' }), /assets\/圖\.png {2}.*內容卻不是圖/],
    ['.psd', story(':: a\n«»![x](圖.psd)', { 'assets/圖.psd': '8BPS' }), /畫不出來/],
    ['@bgm 指到圖', story(':: a\n«»@bgm 圖.png', { 'assets/圖.png': PNG }), /放得出來的聲音/],
    ['vendor 的語法', story(':: a\n嗨', { 'vendor/a.js': '«»var a = {;' }), /./],
    ['shell.html', story(':: a\n嗨', { 'shell.html': '«»<!doctype html><html><head></head><body></body></html>' }), /id="kitan"/],
  ],
  'kitan.json': [
    ['欄位打錯', story(':: a\n嗨', { 'kitan.json': '{\n«»  "titel": "x"\n}' }), /「title」/],
    ['語言代號', story(':: a\n嗨', { 'kitan.json': '{\n«»  "lang": "english"\n}' }), /不是語言代號/],
    ['preset', story(':: a\n嗨', { 'kitan.json': '{\n«»  "layout": { "preset": "視覺小説" }\n}' }), /「視覺小說」/],
    ['icon', story(':: a\n嗨', { 'kitan.json': '{\n«»  "icon": "圖示.png"\n}' }), /圖示\.png/],
    ['外掛沒裝', story(':: a\n嗨', { 'kitan.json': '{\n«»  "plugins": ["esbuild-sass-plugin"]\n}' }), /npm install/],
    ['整份是 null', story(':: a\n嗨', { 'kitan.json': '«»null' }), /大括號/],
    ['多一個逗號', story(':: a\n嗨', { 'kitan.json': '{\n«»  "title": "x",\n}' }), /逗號/],
  ],
  'game.js 壞掉算錯誤，不是提醒': [
    ['語法', story(':: a\n嗨', { 'game.js': "import { defineGame } from 'kitan';\nexport default defineGame({\n  id: 't'\n«»  title: 'x',\n});" }), /./],
    ['執行就出錯', story(':: a\n嗨', { 'game.js': "import { defineGame } from 'kitan';\n«»const x = foo.bar;\nexport default defineGame({ id: 't' });" }), /foo is not defined/],
    ['別的檔案裡出錯', story(':: a\n嗨', { 'game.js': "import './b.js';\nexport default {};", 'b.js': '\n«»null.x;' }), /null/],
    ['import 不到', story(':: a\n嗨', { 'game.js': "«»import './npc.js';\nexport default {};" }), /npc\.js/],
    ['忘了 export default', story(':: a\n嗨', { 'game.js': 'const a = 1;' }), /game\.js:1 {2}沒有匯出遊戲/],
    ['引擎開不起來', story(':: a\n嗨', { 'game.js': game("«»  clock: { start: '7am' },") }), /08:15/],
    ['起始值不合規則', story(':: a\n嗨', { 'game.js': game("«»  stats: { 體力: { min: 0, max: 9, start: '八' } },") }), /必須是數字/],
  ],
  'game.js 的欄位': [
    ['stat', story(':: a\n嗨', { 'game.js': game('«»  stat: { 體力: { min: 0 } },') }), /沒有「stat」這個欄位/],
    ['mx', story(':: a\n嗨', { 'game.js': game('  stats: {\n«»    體力: { min: 0, mx: 9, start: 1 },\n  },') }), /「max」/],
    ['start', story(':: a\n嗨', { 'game.js': game("«»  start: 'b',") }), /不存在的段落「b」/],
    ['立繪的圖', story(':: a\n嗨', { 'game.js': game("  actor: { size: [9, 9], layers: [\n«»    { id: '身', z: 1, src: 'hero/a.png' },\n  ] },") }), /hero\/a\.png/],
    ['場景的圖', story(':: a\n嗨', { 'game.js': game("  scenes: { 廚房: { layers: [\n«»    { src: 'k.png', z: 0 },\n  ] } },") }), /k\.png/],
    ['行程裡的狀態', story(':: a\n嗨', { 'game.js': game("  state: { 錢: 1 },\n  npcs: { 顏: {\n«»    schedule: (S) => (S.錢錢 > 1 ? { at: '廚房' } : null),\n  } },") }), /「錢錢」/],
    ['行程去的場景', story(':: a\n嗨', { 'game.js': game("  scenes: { 廚房: { layers: [] } },\n«»  npcs: { 顏: { schedule: () => ({ at: '廚旁' }) } },") }), /「廚房」/],
    ['actions 的 where', story(':: 開場\n嗨', { 'game.js': game("«»  actions: { 逃: { label: '逃', where: ['開揚'], run() {} } },") }), /「開場」/],
    ['面板的區', story(':: a\n嗨', { 'game.js': game("«»  panels: { 圖: { region: 'lfet', render: () => '' } },") }), /「left」/],
    ['音軌', story(':: a\n嗨', { 'game.js': game("«»  audio: { tracks: { 海: 'sea.mp3' } },") }), /sea\.mp3/],
  ],
  '變數和欄位': [
    ['條件裡的 _變數', story(':: a\n@set _數 = 1\n«»@if _敉 > 1\n嗨{_數}\n@end'), /_敉/],
    ['巢狀欄位', story(':: a\n@set $人 = { 顏: { 交情: 2 } }\n{$人.顏.交情}\n«»@if $人.顏.交晴 > 1\n嗨\n@end'), /「交情」/],
    ['資料的欄位', story(':: a\n@for _貨 of data.商品\n«»{if _貨.價格 > 5}貴{/if}\n@end', { 'data/商品.csv': '名,價\n繩,12' }), /「價」/],
    ['@cost', story(':: a\n@set $體力 = 5\n{$體力}\n+ 跑\n«»  @cost $體刀 -1'), /「體力」/],
    ['只寫在 game.js 的註解裡', story(':: a\n@set $體力 = 5\n{$體力}\n«»{$體刀}', { 'game.js': game('  // 體刀') }), /「體刀」/],
    ['計算出來的段落', story(':: a\n@set $下 = "未"\n嗨\n«»[[去->{$下}]]'), /「末」/],
  ],
  '資料檔裡的劇本': [
    ['變數', story(':: a\n@set $體力 = 5\n{$體力}{kitan: data.事件[0].內文}', event('«»    {if $體刀 > 3}有{/if}\n')), /「體力」/],
    ['連結', story(':: a\n{kitan: data.事件[0].內文}', event('«»    + 跑 -> 未\n')), /「末」/],
    ['指令', story(':: a\n{kitan: data.事件[0].內文}', event('«»    @secne 廚房\n')), /@scene/],
    ['沒走到的那一筆', story(':: a\n{kitan: data.事件[0].內文}', event('- 名: 乙\n  內文: |\n«»    ![x](沒.png)\n')), /沒\.png/],
    ['一開始沒有值', story(':: a\n{kitan: data.事件[0].內文}', event('    + 收\n«»      @set $錢 += 5\n')), /起始值/],
  ],
  '資料檔': [
    ['JSON 重複的鍵', story(':: a\n{data.a.b}', { 'data/a.json': '{\n  "b": 1,\n«»  "b": 2\n}' }), /寫了兩次/],
    ['JSON 多一個逗號', story(':: a\n{data.a[0]}', { 'data/a.json': '[\n«»  1,\n]' }), /逗號/],
  ],
  '看起來像指令、其實會印出來的字': [
    ['：： 段落', { 'story/a.kitan': ':: a\n嗨\n+ 走 -> 末\n\n«»：： 末\n完' }, /半形/],
    ['一個冒號', { 'story/a.kitan': ':: a\n嗨\n+ 走 -> 末\n\n«»: 末 [結局]\n完' }, /兩個冒號/],
    ['＠set', story(':: a\n«»＠set $a = 1'), /半形/],
    ['＋', story(':: a\n«»＋ 跑 -> 末'), /半形/],
    ['+ 沒空格', story(':: a\n«»+跑 -> 末'), /空一格/],
    ['=>', story(':: a\n«»+ 跑 => 末'), /->/],
    ['→', story(':: a\n«»+ 跑 → 末'), /->/],
    ['【結局】', { 'story/a.kitan': ':: a\n嗨\n+ 走 -> 末\n\n«»:: 末 【結局】\n完' }, /\[結局\]/],
    ['圖少了右括號', story(':: a\n«»![窗](窗.png', { 'assets/窗.png': PNG }), /右括號/],
    ['[面版:左]', story(':: a\n嗨', { 'story/b.kitan': '«»:: 欄 [面版:左]\n狀態' }), /\[面板:左\]/],
    ['全形引號', story(':: a\n«»@set $a = “好”'), /半形/],
  ],
  '名稱': [
    ['{fx}', story(':: a\n«»{fx waev}字{/fx}'), /「wave」/],
    ['@effect', story(':: a\n«»@effect shkae'), /「shake」/],
    ['站位', story(':: a\n@scene 廚房\n«»@cast 顏 spot=灶煎', NPC), /「灶前」/],
    ['動作', story(':: a\n@scene 廚房\n«»@cast 顏 spot=灶前 act=攪過', NPC), /「攪鍋」/],
    ['@theme', story(':: a\n«»@theme 血目', { 'style.css': '[data-theme="血月"] { --m-bg: #300 }' }), /「血月」/],
  ],
  '版面和樣式': [
    ['data-pannel', story(':: a\n嗨', { 'layouts/default.html': '<main>\n<div data-panel="log"></div><div data-panel="choices"></div>\n«»<div data-pannel="狀態"></div>\n</main>' }), /data-panel/],
    ['標籤沒關', story(':: a\n嗨', { 'layouts/default.html': '<main>\n«»<div data-panel="log">\n<div data-panel="choices"></div>\n</main>' }), /沒有關/],
    ['樣式變數', story(':: a\n嗨', { 'style.css': '«»:root { --m-accnt: #d98; }' }), /--m-accent/],
    ['印出整個物件', story(':: a\n@set $人 = { 名: "顏" }\n{$人}來了'), /object Object.*寫到欄位/],
    ['骨架的 class 很短，內文裡也有那個字', story(':: a\n他沒說話，在聽電話。', { 'layouts/default.html': '<main class="話"><div data-panel="log"></div><div data-panel="choices"></div></main>', 'style.css': '«».話 .m-log { color: red }' }), /「\.話」在版面的骨架裡/],
    ['樣式從骨架選進面板', story(':: a\n嗨', { 'layouts/default.html': '<main class="外框" data-panel="log"></main>\n<div data-panel="choices"></div>', 'style.css': '.外框 { color: red }\n[data-tags] .m-log, .外框 > p { color: red }\n«».外框:hover .m-log { color: red; }' }), /外框.*選不到.*data-layout/],
    ['樣式的圖', story(':: a\n嗨', { 'style.css': 'p{}\n«»body { background: url(assets/紙.png); }' }), /紙\.png/],
    ['內文的 style', story(':: a\n«»<div style="background:url(\'紙.png\')">嗨</div>'), /紙\.png/],
  ],
  '翻譯檔': [
    ['多一格', story(':: a\n嗨', { 'lang/en.csv': '原文,譯文\n完。,End.\n«»嗨,Hi, there' }), /多了一格/],
    ['標題欄', story(':: a\n嗨', { 'lang/en.csv': '«»甲,乙\n嗨,Hi' }), /「原文」/],
    ['弄丟變數', story(':: a\n@set $錢 = 1\n有 {$錢} 元', { 'lang/en.csv': '原文,譯文\n«»有 {$錢} 元,Some money' }), /少了 \{\$錢\}/],
    ['JSON 壞掉', story(':: a\n嗨', { 'lang/en.json': '{\n«»  "嗨": "Hi",\n}' }), /逗號/],
    ['檔名', story(':: a\n嗨', { 'lang/english.csv': '原文,譯文\n嗨,Hi' }), /lang\/english\.csv {2}.*不是語言代號/],
    ['@live 裡執行才出的錯，也有行號', story(':: a\n@set $物 = null\n@live\n字\n\n«»{$物.甲}\n@end'), /^a\.kitan:6/],
  ],
  '正常的寫法不能誤報': [
    ['旗標和記憶只寫在資料檔', story(":: a\n@set $錢 = 0\n{$錢}{if recall('撿過')}過了{/if}\n{kitan: data.事件[0].內文}", event('    + 收\n      @set $錢 += 5\n      @remember 撿過 = true\n')), '乾淨'],
    ['只有版面上的按鈕連過去、{clock} 直接印', story(':: a\n現在 {clock}\n+ 走 -> 末\n:: 紀錄 [選單]\n{#log}', { 'layouts/default.html': '<main><button data-goto="@dialog 紀錄">紀錄</button><div data-panel="log"></div><div data-panel="choices"></div></main>' }), '乾淨'],
    ['{slot} 寫在資料檔', story(':: a\n{kitan: data.a[0].文}\n+ 敲\n  @replace 門 有人。', { 'data/a.yaml': '- 文: "{slot 門}關著{/slot}"' }), '乾淨'],
    ['參數叫 data', story(':: a\n@set $單 = [{ 價: 3 }]\n{$單.map((data) => data.價).join()}'), '乾淨'],
    ["空字串 ''", story(":: a\n@set $甲 = '', $乙 = ''\n{$甲}{$乙}嗨"), '乾淨'],
    ['組出來的名稱', story(':: a\n{$k1}', { 'game.js': game('  on: { start(_, E) { for (const n of [1, 2]) E.S[`k${n}`] = n; } },') }), '乾淨'],
    ['vendor 寫狀態', story(':: a\n{$天氣}', { 'vendor/w.js': 'setTimeout(() => { Kitan.engine.S.天氣 = "雨"; });' }), '沒錯'],
    ['game.js 用到 window', story(':: a\n嗨', { 'game.js': `const wide = window.innerWidth > 900;\n${game("  title: wide ? '寬' : '窄',")}` }), '沒錯'],
    ['一行正常的星號和冒號', story(':: a\n5 * 3 = 15\n時間：下午\n**粗**和 \\*\\*\n+1 分\n箭頭 → 往右'), '乾淨'],
  ],
};

for (const [title, cases] of Object.entries(groups)) {
  test(title, async (t) => {
    await Promise.all(cases.map(async ([name, files, want]) => {
      const { at, errors, notes } = await run(t, files);
      const all = errors.join('\n');
      if (want === '乾淨') return assert.deepEqual([...errors, ...notes], [], name);
      if (want === '沒錯') return assert.deepEqual(errors, [], name);
      assert.ok(errors.length, `${name}：完全沒報`);
      if (at) assert.ok(errors.some((one) => one.startsWith(`${at} `) || one.startsWith(`${at}（`)), `${name}：要指到 ${at}，卻是\n${all}`);
      assert.match(all, want, name);
      assert.doesNotMatch(all, /\n\s+at /, name);
    }));
  });
}

test('兩輪檢查之間不留下假的瀏覽器', async (t) => {
  await run(t, story(':: a\n嗨', { 'game.js': `window.addEventListener('x', () => {});\n${game('')}` }));
  assert.equal(typeof globalThis.window, 'undefined');
});

test('用到了瀏覽器的東西，劇本裡的錯還是查得到', async (t) => {
  const { at, errors } = await run(t, story(':: a\n«»{$沒寫過}', { 'game.js': `const w = window.innerWidth;\n${game('')}` }));
  assert.match(errors.join(), new RegExp(`^${at} `));
});

test('走不到的段落：分得出「沒有路」和「沒碰到」', async (t) => {
  const { notes } = await run(t, story(':: a\n@set $n = 0\n嗨{$n}\n@if $n > 99\n+ 進去 -> 密室\n@end', { 'story/b.kitan': ':: 密室 [結局]\n一\n\n:: 孤島 [結局]\n二' }));
  assert.match(notes.join('\n'), /沒有任何地方連過去：孤島（b\.kitan:4）/);
  assert.match(notes.join('\n'), /都沒走到：密室。/);
});
