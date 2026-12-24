/** 0.0.3：路線圖第 1 到 7 項的回歸測試。測試名稱前面的編號就是路線圖的項次。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Engine, Saves, compile, memoryBackend } from '../src/core/index.js';
import { check } from '../tools/check.js';
import { openProject, readStory } from '../tools/project.js';

const boot = (story, def = {}, options) => {
  const E = new Engine({ id: 't', story, ...def }, options);
  E.start(1);
  return E;
};
const text = (E) => E.S._log.map((entry) => entry.html).filter(Boolean).join('\n');
const labels = (E) => E.menu().map((item) => item.label);
const pick = (E, label) => {
  const choice = E.menu().find((item) => item.label === label);
  assert.ok(choice, `沒有「${label}」，只有：${labels(E).join('、')}`);
  return E.choose(choice.id);
};
const savesOf = (E) => new Saves(E, { backend: memoryBackend(), autos: 3 });

/** 臨時做一個專案資料夾，用完就刪。 */
async function project(t, files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-v003-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries({ 'kitan.json': '{"title":"t"}', ...files })) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  return openProject(root);
}
const game = (body = '') => `import { defineGame } from 'kitan';\nexport default defineGame({ id: 't', ${body} });`;

// ===========================================================================
// 3. 跑錯順序
// ===========================================================================

test('3 enter 改道：原段落一個字都不跑，也不算來過', () => {
  const seen = [];
  const E = boot(':: 家\n+ 出門 -> 礦坑\n:: 礦坑\n@set $錢 += 100\n挖到了。\n:: 醫院\n你醒了。來過礦坑 {visited("礦坑")} 次。', {
    state: { 錢: 0, 血: 0 },
    on: { enter({ passage, from, o }, E) { seen.push([passage.name, from]); if (E.S.血 <= 0 && passage.name === '礦坑') o.goto('醫院'); } },
  });
  assert.equal(pick(E, '出門'), true);
  assert.equal(E.S._passage, '醫院');
  assert.equal(E.S.錢, 0);
  assert.equal(text(E), '<p>你醒了。來過礦坑 0 次。</p>');
  assert.deepEqual({ ...E.S._visits }, { 家: 1, 醫院: 1 });
  assert.deepEqual(seen, [['家', null], ['礦坑', '家'], ['醫院', '家']]);
  E.back();
  assert.equal(E.S._passage, '家');
});

test('3 enter 改道：監聽時印的字留著，表情和來過的次數照舊', () => {
  const E = boot(':: 家\n@look mouth=open\n+ 出門 -> 礦坑\n+ 再去 -> 礦坑\n:: 礦坑\n挖。\n+ 回家 -> 家\n:: 醫院\n你醒了。', {
    state: { 累: false },
    actor: { size: [1, 1], layers: [] },
    on: { enter({ passage, o }, E) { if (E.S.累 && passage.name === '礦坑') { o.w('<p>你腿一軟。</p>'); o.goto('醫院'); } } },
  });
  pick(E, '出門');
  pick(E, '回家');
  E.act(() => { E.S.累 = true; });
  pick(E, '再去');
  assert.equal(text(E), '<p>你腿一軟。</p>\n<p>你醒了。</p>');
  assert.equal(E.S._visits.礦坑, 1);
});

test('3 @include 兩次：每次各記各的 _變數，選項不會都變成最後一個', () => {
  const E = boot(':: 店\n@set _物 = "茶"\n@include 商品\n@set _物 = "酒"\n@include 商品\n:: 商品\n{_物}一份。\n+ 買{_物}\n  @set $買 = _物\n  你買了{_物}。', { state: { 買: null } });
  assert.deepEqual(labels(E), ['買茶', '買酒']);
  pick(E, '買茶');
  assert.equal(E.S.買, '茶');
  assert.match(text(E), /你買了茶。/);
});

test('3 @include 放在 @for 裡：看得到迴圈的變數，讀檔後選項和即時區塊還是對的', () => {
  const E = boot(':: 店\n@for _物, _序 of $貨\n  @include 商品\n@end\n:: 商品\n{_序}.{_物.名} {live: _物.名 + $量}\n+ 買{_物.名}\n  @set $買 = _物.名', { state: { 買: null, 量: 3, 貨: [{ 名: '茶' }, { 名: '酒' }] } });
  assert.deepEqual(labels(E), ['買茶', '買酒']);
  assert.match(text(E), /0\.茶 .*data-scope="\[&quot;@0:0&quot;\]".*\n?.*1\.酒/s);
  const other = boot(':: 店\n@for _物, _序 of $貨\n  @include 商品\n@end\n:: 商品\n{_序}.{_物.名} {live: _物.名 + $量}\n+ 買{_物.名}\n  @set $買 = _物.名', { state: { 買: null, 量: 3, 貨: [] } });
  savesOf(other).import(savesOf(E).export());
  assert.deepEqual(labels(other), ['買茶', '買酒']);
  pick(other, '買茶');
  assert.equal(other.S.買, '茶');
});

test('3 @include 裡改過的 _變數 會帶回外面，迴圈的變數不會漏出來', () => {
  const E = boot(':: a\n@set _數 = 1\n@for _甲 of [5]\n  @include b\n@end\n外面 {_數} {typeof _甲}\n:: b\n@set _數 += _甲');
  assert.equal(text(E), '<p>外面 6 undefined</p>');
});

test('3 @else if 和 {else if} 跟 elseif 一樣', () => {
  const story = (n) => `:: a\n@if ${n} == 1\n一\n@else if ${n} == 2\n二\n@else\n其他\n@end\n{if ${n} == 1}甲{else if ${n} == 2}乙{else}丙{/if}`;
  assert.deepEqual([1, 2, 3].map((n) => text(boot(story(n)))), ['<p>一</p><p>甲</p>', '<p>二</p><p>乙</p>', '<p>其他</p><p>丙</p>']);
  assert.throws(() => compile(':: a\n@if 1\n甲\n@else if\n乙\n@end'), /@elseif 後面要有條件/);
  assert.throws(() => compile(':: a\n{if 1}甲{else if}乙{/if}'), /\{elseif\} 後面要有條件/);
});

test('3 story/ 裡不是 .kitan 的檔案會提醒', async (t) => {
  const p = await project(t, { 'game.js': game(), 'story/a.kitan': ':: a [結局]\n好。', 'story/第二章.txt': ':: b\n漏掉。', 'story/舊/c.twee': ':: c' });
  assert.match((await readStory(p)).notes.join(), /第二章\.txt、舊\/c\.twee/);
  const { errors, notes } = await check(p, { runs: 1, steps: 1 });
  assert.deepEqual(errors, []);
  assert.match(notes.join(), /第二章\.txt/);
});

test('3 檢查工具：被 enter 改道的段落不算走到', async (t) => {
  const p = await project(t, { 'game.js': game("on: { enter({ passage, o }) { if (passage.name === '乙') o.goto('丙'); } }"), 'story/a.kitan': ':: 甲\n+ 走 -> 乙\n:: 乙\n乙。\n:: 丙 [結局]\n丙。' });
  const { notes } = await check(p, { runs: 2, steps: 3 });
  assert.match(notes.join(), /沒走到：乙/);
});

// ===========================================================================
// 4. HTML 包得住整段，表格能用迴圈
// ===========================================================================

const html = (body, state = {}) => text(boot(`:: a\n${body}`, { state: { 貨: [{ 名: '茶', 價: 3 }, { 名: '酒', 價: 9 }], 真: true, ...state } }));

test('4 表格裡用 @for 和 @if，不會多出 <p>', () => {
  assert.equal(
    html('<table>\n@for _貨 of $貨\n<tr><td>{_貨.名}</td><td>{_貨.價} 元</td></tr>\n@end\n@if $真\n<tr><td colspan="2">完</td></tr>\n@end\n</table>'),
    '<table><tr><td>茶</td><td>3 元</td></tr><tr><td>酒</td><td>9 元</td></tr><tr><td colspan="2">完</td></tr></table>',
  );
});

test('4 <div> 包兩段文字：一個 div、兩個 p；寫在同一行就不分段', () => {
  assert.equal(html('<div class="信">\n一\n\n二\n三\n</div>\n四').replace(/\n/g, ''), '<div class="信"><p>一</p><p>二<br>三</p></div><p>四</p>');
  assert.equal(html('<div>一</div>二'), '<div>一</div><p>二</p>');
  assert.equal(html('<details>\n<summary>標題</summary>\n內文\n</details>').replace(/\n/g, ''), '<details><summary>標題</summary><p>內文</p></details>');
});

test('4 <select>、<svg>、<ul> 裡不加 <p>，也不加 <br>', () => {
  assert.equal(html('選：<select>\n@for _貨 of $貨\n<option>{_貨.名}</option>\n@end\n</select> 好\n尾'), '<p>選：<select><option>茶</option><option>酒</option></select> 好<br>尾</p>');
  assert.equal(html('<svg>\n<circle r="1"/>\n<g>\n<path d="M0"/>\n</g>\n</svg>').replace(/\n/g, ''), '<p><svg><circle r="1"/><g><path d="M0"/></g></svg></p>');
  assert.equal(html('<ul>\n<li>一\n<li>二\n</ul>').replace(/\n/g, ''), '<ul><li>一<li>二</ul>');
});

test('4 <span> 可以跨好幾段，每一段都有樣式', () => {
  assert.equal(html('<span class="紅">一\n\n二</span>三'), '<p><span class="紅">一</span></p><p><span class="紅">二</span>三</p>');
  assert.equal(html('<span class="紅">\n一\n\n二\n</span>').replace(/\n/g, ''), '<span class="紅"><p>一</p><p>二</p></span>');
});

test('4 標籤沒關會報錯，指到開的那一行；條件裡開關成對的不算', () => {
  assert.throws(() => html('一\n\n<div class="x">\n二\n\n三'), /:4 {2}<div> 到這一段結束都沒有關。請補上 <\/div>/);
  assert.throws(() => html('@for _i of 2\n<div>\n@end'), /:3 {2}<div> 到 @for 的一圈結束都沒有關/);
  assert.throws(() => html('+ 選\n  <b>粗'), /:3 {2}<b> 到選項的內容結束都沒有關/);
  assert.throws(() => html('如果 a<b 就好'), /「<b」被當成 HTML 標籤，後面卻一直沒有 >/);
  assert.equal(html('{if $真}<b>{/if}粗{if $真}</b>{/if}'), '<p><b>粗</b></p>');
  assert.equal(html('@if $真\n<div class="a">\n@else\n<div class="b">\n@end\n文\n</div>').replace(/\n/g, ''), '<div class="a"><p>文</p></div>');
});

test('4 @live 放在表格裡用 <tbody>；放不進去的地方會說', () => {
  assert.match(html('<table>\n@live\n<tr><td>{$真}</td></tr>\n@end\n</table>'), /^<table><tbody class="m-live" data-live="a\|0"><\/tbody><\/table>$/);
  assert.throws(() => html('<table><tbody>\n@live\n<tr><td>1</td></tr>\n@end\n</tbody></table>'), /@live 不能直接放在 <tbody> 裡面/);
});

test('4 標籤跨行寫也行，報錯的行號不會跑掉', () => {
  assert.equal(html('<div class="a"\n     data-x="{$真}">一</div>').replace(/\n/g, ' '), '<div class="a" data-x="true">一</div>');
  assert.throws(() => html('<div class="a"\n     data-x="{$真 +}">一</div>'), /:3 {2}看不懂/);
});

// ===========================================================================
// 1. 讀檔後內文一樣不少（清洗的細節在 test/browser 用真的瀏覽器驗）
// ===========================================================================

test('1 自己存的檔讀回來原封不動；從檔案匯入才清洗', async () => {
  const story = ':: a\n<video id="雨" src="雨.mp4"></video>\n<input name="名">';
  const E = boot(story);
  const saves = savesOf(E);
  const before = E.S._log[0].html;
  await saves.write('slot-1');
  E.start(2);
  await saves.read('slot-1');
  assert.equal(E.S._log[0].html, before);
  const file = saves.export();
  saves.import(file, { trusted: true });
  assert.equal(E.S._log[0].html, before);
  saves.import(file); // 沒有 DOM 的環境只留文字
  assert.doesNotMatch(E.S._log[0].html, /</);
});

test('1 屬性裡的變數：會執行程式的網址拿掉，沒加引號的補上引號', () => {
  const E = boot(':: a\n<a href="{$壞}">甲</a><a href={$壞}>乙</a><a href="/找?名={$名}">丙</a><i title={$名}>丁</i><img src="{$圖}">', { state: { 壞: ' java\nscript:alert(1)', 名: 'x onclick=alert(1) "', 圖: 'data:image/png;base64,AA==' } });
  assert.equal(text(E), '<p><a href="">甲</a><a href="">乙</a><a href="/找?名=x onclick=alert(1) &quot;">丙</a><i title="x onclick=alert(1) &quot;">丁</i><img src="data:image/png;base64,AA=="></p>');
  assert.equal(E.warnings.length, 1); // 同一行同一個原因只說一次
});

// ===========================================================================
// 2. 圖片和影片路徑自動對
// ===========================================================================

test('場景和立繪不寫 size 會用預設大小；寫錯會說要怎麼寫', () => {
  const E = new Engine({ id: 't', story: ':: a\n一', scenes: { 屋: { name: '屋' }, 街: { size: [10, 20] } }, actor: {} });
  assert.deepEqual([E.scenes.get('屋').size, E.scenes.get('街').size, E.actors.get('hero').size], [[240, 144], [10, 20], [128, 200]]);
  assert.throws(() => new Engine({ id: 't', story: ':: a\n一', scenes: { 屋: { size: 240 } } }), /場景「屋」的 size 要寫成 \[寬, 高\]/);
});

test('2 ![說明](路徑) 變成圖片，說明和路徑都能用變數', () => {
  assert.equal(html('![雨夜的 "碼頭"](cg/{$真 ? "碼)頭" : "x"}.png)'), '<img src="cg/碼)頭.png" alt="雨夜的 &quot;碼頭&quot;">');
  assert.equal(html('看![小](i.png)這個，\\![不是](圖)'), '<p>看<img src="i.png" alt="小">這個，![不是](圖)</p>');
});

test('2 E.asset：短路徑、多寫 assets/、編碼過的中文都認得，外部網址不管', () => {
  const E = boot(':: a\n一', { assets: { 'cg/碼頭.png': 'data:image/png;base64,AA==', 'v/雨.mp4': 'assets/v/%E9%9B%A8.mp4' } });
  for (const path of ['cg/碼頭.png', './cg/碼頭.png', 'assets/cg/碼頭.png', 'cg/%E7%A2%BC%E9%A0%AD.png', 'cg/碼頭.png?v=2']) assert.equal(E.asset(path), 'data:image/png;base64,AA==', path);
  assert.equal(E.asset('v/雨.mp4#t=3'), 'assets/v/%E9%9B%A8.mp4#t=3');
  for (const path of ['https://x.y/a.png', '/a.png', '#a', 'data:image/png,', 'cg/沒有.png']) assert.equal(E.asset(path), null, path);
  assert.equal(E.lost('https://x.y/a.png'), null);
  assert.match(E.lost('cg/碼头.png'), /找不到素材「cg\/碼头\.png」。是不是要用「cg\/碼頭\.png」/);
});

test('2 檢查工具：內文的檔名打錯會指出行號，有變數的走到了也會說', async (t) => {
  const files = { 'assets/衣/雨衣.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'assets/夜.mp4': 'x' };
  const wrong = await project(t, { ...files, 'game.js': game(), 'story/a.kitan': ':: a [結局]\n一\n\n<video src="業.mp4"></video>\n![圖](衣/雨衣.png)' });
  assert.deepEqual((await check(wrong, { runs: 1, steps: 1 })).errors, ['a.kitan:4  找不到素材「業.mp4」。是不是要用「夜.mp4」？']);
  const dynamic = await project(t, { ...files, 'game.js': game("state: { 穿: '雨衣' }"), 'story/a.kitan': ':: a\n+ 換 -> b\n  @set $穿 = "雪衣"\n:: b [結局]\n好。\n\n<img src="衣/{$穿}.png">' });
  assert.match((await check(dynamic, { runs: 1, steps: 3 })).errors.join(), /^a\.kitan:7 {2}找不到素材「衣\/雪衣\.png」/);
});

// ===========================================================================
// 5. 整頁版面（畫面上的行為在 test/browser 用真的瀏覽器驗）
// ===========================================================================

const FIGHT = '<div class="fight">\n<header>體力 <b data-bind="$體力"></b><button data-action="saves">存檔</button></header>\n<main data-panel="log"></main>\n<footer data-panel="choices"></footer>\n</div>';

test('5 @layout 換版面，回上一步和讀檔會跟著回去，重新開始回到預設', async () => {
  const E = boot(':: a\n+ 打\n  @layout 戰鬥\n+ 收\n  @layout default', { layouts: { 戰鬥: FIGHT } });
  assert.equal(E.S._layout, null);
  pick(E, '打');
  assert.equal(E.S._layout, '戰鬥');
  const file = savesOf(E).export();
  pick(E, '收');
  assert.equal(E.S._layout, null);
  E.back();
  assert.equal(E.S._layout, '戰鬥');
  E.start(1);
  assert.equal(E.S._layout, null);
  savesOf(E).import(file);
  assert.equal(E.S._layout, '戰鬥');
});

test('5 檢查工具：版面名稱、面板、數值、按鈕、段落寫錯，都指出檔案和行號', async (t) => {
  const root = await project(t, {
    'game.js': game("stats: { 體力: { min: 0, max: 9, start: 5 } }"),
    'story/a.kitan': ':: a [結局]\n@layout 戰門\n好。',
    'layouts/戰鬥.html': '<div>\n<b data-bind="體利"></b>\n<i data-panel="logg"></i>\n<button data-action="save">存</button>\n<button data-goto="b">去</button>\n<p data-panel="choices"></p><p data-panel="choices"></p>\n<img src="沒有.png">\n</div>',
  });
  const { errors } = await check(root, { runs: 1, steps: 1 });
  const all = errors.join('\n');
  assert.match(all, /a\.kitan:2 {2}找不到版面「戰門」。是不是要用「戰鬥」/);
  assert.match(all, /layouts\/戰鬥\.html:2 {2}找不到狀態「體利」。是不是要用「體力」/);
  assert.match(all, /layouts\/戰鬥\.html:3 {2}找不到面板「logg」。是不是要用「log」/);
  assert.match(all, /layouts\/戰鬥\.html:4 {2}找不到按鈕功能「save」。是不是要用「saves」/);
  assert.match(all, /layouts\/戰鬥\.html:5 {2}找不到段落「b」/);
  assert.match(all, /layouts\/戰鬥\.html:6 {2}面板「choices」放了兩次/);
  assert.match(all, /layouts\/戰鬥\.html:7 {2}找不到素材「沒有\.png」/);
});

test('5 檢查工具：版面漏放選項區會說；玩家真的會卡住時算錯誤', async (t) => {
  const files = { 'game.js': game(), 'layouts/劇情.html': '<main data-panel="log"></main>' };
  const stuck = await check(await project(t, { ...files, 'story/a.kitan': ':: a\n@layout 劇情\n+ 走 -> b\n:: b [結局]\n完' }), { runs: 1, steps: 3 });
  assert.match(stuck.notes.join(), /版面「劇情」沒有放選項區/);
  assert.match(stuck.errors.join(), /段落「a」用的版面「劇情」沒有選項區，玩家會卡住/);
  const fine = await check(await project(t, { ...files, 'story/a.kitan': ':: a\n@layout 劇情\n[[b]]\n:: b [結局]\n完' }), { runs: 1, steps: 3 });
  assert.deepEqual(fine.errors, []);
});

test('3 檢查工具：面板指到不存在的區會報錯，指到自己版面的區就沒事', async (t) => {
  const wrong = await project(t, { 'game.js': game("panels: { 地圖: { region: '左邊', mount() {} } }"), 'story/a.kitan': ':: a [結局]\n一' });
  assert.match((await check(wrong, { runs: 1, steps: 1 })).errors.join(), /面板「地圖」要放在「左邊」，但沒有這一區。/);
  const fine = await project(t, { 'game.js': game("panels: { 地圖: { region: '左邊', mount() {} } }"), 'story/a.kitan': ':: a [結局]\n一', 'layouts/default.html': '<div><i data-region="左邊"></i><main data-region="center"></main></div>' });
  assert.deepEqual((await check(fine, { runs: 1, steps: 1 })).errors, []);
});

// ===========================================================================
// 6. 樣式和程式的掛勾
// ===========================================================================

test('6 @theme 存在狀態裡；檢查工具會說樣式表沒有這個名字', async (t) => {
  const E = boot(':: a\n+ 換\n  @theme 紙');
  pick(E, '換');
  assert.equal(E.S._theme, '紙');
  E.back();
  assert.equal(E.S._theme, null);
  const root = await project(t, { 'game.js': game(), 'style.css': '[data-theme="紙"] { --m-bg: #fff; }', 'story/a.kitan': ':: a [結局]\n@theme 紙\n@theme light\n@theme 夜\n一' });
  const { notes, errors } = await check(root, { runs: 1, steps: 1 });
  assert.deepEqual(errors, []);
  assert.match(notes.join('\n'), /a\.kitan:4 {2}style\.css 裡沒有提到配色「夜」/);
  assert.equal(notes.filter((text) => text.includes('沒有提到配色')).length, 1);
});

test('6 站外連結不當成段落；段落連結照樣檢查', async (t) => {
  const root = await project(t, { 'game.js': game(), 'story/a.kitan': ':: a [結局]\n[[官網->https://example.com/]] [[去->沒有]]' });
  const { errors } = await check(root, { runs: 1, steps: 1 });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /a\.kitan:2 {2}找不到段落「沒有」/);
});
