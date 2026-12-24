/** 0.0.4：路線圖第 8 到 15 項的回歸測試。測試名稱前面的編號就是路線圖的項次。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Engine, Saves, compile, memoryBackend } from '../src/core/index.js';
import { kindOf } from '../src/core/expr.js';
import { bundle, openProject } from '../tools/project.js';
import { check } from '../tools/check.js';

const boot = (story, def = {}, options) => {
  const E = new Engine({ id: 't', story, ...def }, options);
  E.start(1);
  return E;
};
const text = (E) => E.S._log.map((entry) => entry.html).filter(Boolean).join('\n');
const show = (story, def, options) => text(boot(`:: a\n${story}`, def, options));
const labels = (E) => E.menu().map((item) => item.label);
const pick = (E, label) => {
  const choice = E.menu().find((item) => item.label === label);
  assert.ok(choice, `沒有「${label}」，只有：${labels(E).join('、')}`);
  return E.choose(choice.id);
};
const fails = (story, pattern) => assert.throws(() => compile(story, 't.kitan'), pattern);
/** 存檔再讀回一個全新的引擎，等於關掉瀏覽器再打開。 */
const reload = (E, story, def = {}) => {
  const other = new Engine({ id: 't', story, ...def });
  other.start(99);
  new Saves(other, { backend: memoryBackend() }).import(new Saves(E, { backend: memoryBackend() }).export(), { trusted: true });
  return other;
};
/** 輸入框的規格，照出現的順序。 */
const fields = (E) => [...text(E).matchAll(/data-input="([^"]*)"/g)].map(([, json]) => JSON.parse(json.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')));

async function project(t, files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-v004-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  return openProject(root);
}
const game = (body = '') => `import { defineGame } from 'kitan';\nexport default defineGame({ id: 't', ${body} });`;
const quick = { runs: 6, steps: 40 };

// ===========================================================================
// 8. 外掛的區塊和句中標記
// ===========================================================================

const BOX = {
  blocks: {
    box: { body(o, [title], { tone = '淡' }, content) { o.w(`<aside class="box ${tone}"><h3>${title}</h3>`); content(); o.w('</aside>'); } },
    藏: (o, [open], named, content) => void (open && content()),
  },
  tags: { icon: (o, [name], { size = 16 }) => o.w(`<i class="icon-${name}" style="--s:${size}"></i>`) },
};

test('8 區塊：標題、具名參數、內容、裡面的選項', () => {
  const E = boot(':: a\n前面。\n@box 桌上筆記 tone=濃\n體力 {$體力}\n\n第二段。\n+ 撕下\n  嘶。\n@/box\n後面。', { ...BOX, state: { 體力: 5 } });
  assert.equal(text(E), '<p>前面。</p><aside class="box 濃"><h3>桌上筆記</h3><p>體力 5</p><p>第二段。</p></aside><p>後面。</p>');
  assert.deepEqual(labels(E), ['撕下']);
  assert.equal(pick(E, '撕下'), true);
  assert.match(text(E), /嘶。/);
});

test('8 區塊沒有把內容印出來，裡面的選項也不會出現', () => {
  assert.deepEqual(labels(boot(':: a\n@藏 {false}\n+ 看不到\n@/藏\n+ 看得到', BOX)), ['看得到']);
  assert.deepEqual(labels(boot(':: a\n@藏 {true}\n+ 看不到\n@/藏\n+ 看得到', BOX)), ['看不到', '看得到']);
});

test('8 區塊可以巢狀，可以放在 @if、@for、選項裡，內容能跳走', () => {
  assert.equal(show('@box 外\n@box 內\n字\n@/box\n@/box', BOX), '<aside class="box 淡"><h3>外</h3><aside class="box 淡"><h3>內</h3><p>字</p></aside></aside>');
  const E = boot(':: a\n@for _x of [1, 2]\n@box {_x}\n@if _x is 2\n二\n@end\n+ 選{_x}\n  @box 結果\n  拿了 {_x}\n  @/box\n  @need true :: 不行\n@/box\n@end', BOX);
  assert.deepEqual(labels(E), ['選1', '選2']);
  pick(E, '選2');
  assert.match(text(E), /<h3>結果<\/h3><p>拿了 2<\/p>/);
  const F = boot(':: a\n@box x\n字\n-> b\n@/box\n不會印\n:: b\n到了', BOX);
  assert.equal(F.S._passage, 'b');
  assert.ok(!text(F).includes('不會印'));
});

test('8 區塊配對：多的、沒收尾的、跨層的都說得清楚', () => {
  fails(':: a\n字\n@/box', /t\.kitan:3 {2}@\/box 前面沒有可以配對的 @box/);
  fails(':: a\n@box x\n@if true\n@/box\n@end', /不在同一層|多出來的/);
  fails(':: a\n@box x\n<div>\n@/box', /<div>/);
  assert.throws(() => boot(':: a\n@box x\n字', BOX), /@box 是一整塊的，要用 @\/box 收尾/);
  assert.throws(() => boot(':: a\n@note x\n字\n@/note'), /找不到指令「@note」.*少裝了外掛/);
  assert.throws(() => boot(':: a\n@看 x\n字\n@/看', { directives: { 看() {} } }), /@看 不能包內容/);
});

test('8 句中標記：參數、具名參數，沒裝外掛時指出是哪一個', () => {
  assert.equal(show('拿到{#icon 鑰匙 size=32}了，還有{#icon {$物}}', { ...BOX, state: { 物: '信' } }), '<p>拿到<i class="icon-鑰匙" style="--s:32"></i>了，還有<i class="icon-信" style="--s:16"></i></p>');
  assert.throws(() => boot(':: a\n{#icno 鑰匙}', BOX), /找不到標記「\{#icno\}」。是不是要用「\{#icon\}」/);
});

test('8 kitan check：漏寫結尾、沒人認得的區塊和標記都指出行號', async (t) => {
  const plugin = "blocks: { box: (o, args, named, content) => content() }, tags: { icon: () => {} }";
  const bad = await check(await project(t, { 'game.js': game(plugin), 'story/a.kitan': ':: a [結局]\n@box 一\n字\n\n{#icom x}\n@盒 x\n字\n@/盒' }), quick);
  assert.equal(bad.errors.length, 3, bad.errors.join('\n'));
  assert.match(bad.errors[0], /^a\.kitan:2 .*@box .*@\/box/);
  assert.match(bad.errors.find((one) => one.includes('icom')), /^a\.kitan:5 .*\{#icon\}/);
  assert.match(bad.errors.find((one) => one.includes('盒')), /^a\.kitan:6 .*外掛/);
});

// ===========================================================================
// 14. 流程控制和常用函式
// ===========================================================================

test('14 @switch：一次比好幾個值、預設、數字和字串分得開、可以包選項', () => {
  const story = (value) => show(`@switch $髮色\n@case '紅' '赭'\n像火。\n@case 3, 4\n數字。\n@case {$別的}\n一樣。\n@default\n看不清。\n@end`, { state: { 髮色: value, 別的: '藍' } });
  assert.equal(story('赭'), '<p>像火。</p>');
  assert.equal(story(4), '<p>數字。</p>');
  assert.equal(story('4'), '<p>看不清。</p>');
  assert.equal(story('藍'), '<p>一樣。</p>');
  const E = boot(':: a\n@switch random(1, 3)\n@case 1\n一\n+ 選一\n@case 2\n二\n+ 選二\n@default\n三\n+ 選三\n@end');
  assert.deepEqual(labels(E), [`選${/<p>(.)/.exec(text(E))[1]}`]);
  fails(':: a\n@switch $x\n@default\n@case 1\n@end', /@default 要寫在最後面/);
  fails(':: a\n@switch $x\n字\n@case 1\n@end', /中間不能放東西/);
  fails(':: a\n@case 1', /多出來的 @case/);
});

test('14 @while、@break、@continue；停不下來時報行號', () => {
  assert.equal(show('@set _i = 0\n@while _i < 5\n@set _i += 1\n@if _i is 2\n@continue\n@end\n@if _i is 4\n@break\n@end\n{_i}\n@end\n完'), '<p>1</p><p>3</p><p>完</p>');
  assert.deepEqual(labels(boot(':: a\n@for _x of [1, 2, 3, 4]\n@if _x is 2\n@continue\n@end\n@if _x is 4\n@break\n@end\n+ 選{_x}\n@end')), ['選1', '選3']);
  let where;
  const E = new Engine({ id: 't', story: ':: a\n字\n+ 走\n  @while true\n  @end' });
  E.on('error', (report) => (where = report));
  E.start(1);
  pick(E, '走');
  assert.match(where.error.message, /@while 轉了 10000 圈還沒停/);
  assert.match(where.where, /模組\.kitan:4/);
  fails(':: a\n@break', /@break 只能寫在 @for 或 @while 裡面/);
  fails(':: a\n@for _x of [1]\n+ 選\n  @break\n@end', /@break 不能跨過 選項/);
  fails(':: a\n@while $x\n+ 選\n@end', /不能放在 @while 裡面/);
});

test('14 previous、lastVisited、visitedTags、visited 好幾個', () => {
  const E = boot(':: 家\n+ 去市場 -> 市場\n:: 市場 [白天 熱鬧]\n{if previous() === "家"}從家裡來。{/if}{lastVisited("家")}{lastVisited("海")}\n+ 去海 -> 海\n:: 海 [白天]\n{previous()} {visited("家", "市場")} {visited("家", "沒去過")} {visitedTags("白天")} {visitedTags("白天", "熱鬧")} {lastVisited("家")} {lastVisited()}\n+ 等\n  {previous()}');
  pick(E, '去市場');
  assert.equal(text(E), '<p>從家裡來。1-1</p>');
  pick(E, '去海');
  assert.equal(text(E), '<p>市場 1 0 2 1 2 0</p>');
  pick(E, '等');
  assert.match(text(E), /<p>市場<\/p>$/);
});

test('14 @return：從任何段落進說明再回來，中間改的狀態留著；[選單] 之間翻頁不影響', () => {
  const story = ':: 家\n+ 說明 -> 說明\n:: 海\n+ 說明 -> 說明\n:: 說明 [選單]\n+ 調音量\n  @set $音量 = 3\n+ 下一頁 -> 說明二\n+ 返回 -> @return\n:: 說明二 [選單]\n[[返回->@return]]\n+ 返回 -> @return';
  const E = boot(story);
  pick(E, '說明');
  pick(E, '調音量');
  pick(E, '下一頁');
  pick(E, '返回');
  assert.equal(E.S._passage, '家');
  assert.equal(E.S.音量, 3);
  E.go('海');
  pick(E, '說明');
  assert.equal(E.go('@return'), true);
  assert.equal(E.S._passage, '海');
  E.back();
  assert.equal(E.S._passage, '說明');
  assert.throws(() => boot(':: a\n-> @return'), /前面沒有段落可以回去/);
});

test('14 改道時，上一段、去過的時間都不受影響', () => {
  const E = boot(':: 家\n+ 去 -> 礦坑\n:: 礦坑\n挖\n:: 醫院\n{previous()}{lastVisited("礦坑")}', { on: { enter({ passage, o }) { if (passage.name === '礦坑') o.goto('醫院'); } } });
  pick(E, '去');
  assert.equal(text(E), '<p>家-1</p>');
});

test('14 常用函式，走存檔裡的亂數種子', () => {
  const story = ':: a\n@set $牌 = [1, 2, 3, 4, 5, 6, 7, 8]\n+ 洗\n  @set $洗 = shuffle($牌)\n+ 抽\n  @set $手 = pluck($牌, 3)\n+ 看\n  @set $看 = pick($牌, 2); $一 = pick($牌); $小數 = randomFloat(1, 2)';
  const E = boot(story);
  pick(E, '洗');
  assert.deepEqual([...E.S.洗].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.notDeepEqual([...E.S.洗], [...E.S.牌]);
  assert.deepEqual([...E.S.牌], [1, 2, 3, 4, 5, 6, 7, 8]);
  const F = reload(E, story);
  for (const one of [E, F]) { pick(one, '抽'); pick(one, '看'); }
  assert.equal(E.S.手.length, 3);
  assert.equal(E.S.牌.length, 5);
  assert.deepEqual(F.store.snapshot().手, E.store.snapshot().手);
  assert.deepEqual(F.store.snapshot().看, E.store.snapshot().看);
  assert.ok(E.S.小數 >= 1 && E.S.小數 < 2 && E.S.小數 === F.S.小數);
  assert.equal(
    show('{count([1, 2, 1], 1)} {count([1, 5, 9], (x) => x > 3)} {clamp(12, 0, 10)} {removeOne($包, "藥")} {$包.join()} {removeOne($包, "沒有")}', { state: { 包: ['藥', '刀', '藥'] } }),
    '<p>2 2 10 true 刀,藥 false</p>',
  );
  const G = boot(':: a\n@set $乙 = copy($甲); $乙.深.push(3)', { state: { 甲: { 深: [1, 2] } } });
  assert.deepEqual([[...G.S.甲.深], [...G.S.乙.深]], [[1, 2], [1, 2, 3]]);
});

// ===========================================================================
// 12. 不宣告就能用
// ===========================================================================

test('12 寫過就算宣告：看得出型別的從 0、空字串、false、空清單開始', () => {
  const story = ':: a\n{$次數}|{$名字}|{$有沒有}|{$包包.length}|{$別名}\n+ 做\n  @set $次數 += 1\n  @set $名字 = "福"\n  @set $有沒有 to true\n  @js $包包.push("刀")\n  @set $別名 = $次數\n  @set $怪 = fn.x()';
  const E = boot(story, { helpers: { x: () => 3 } });
  assert.equal(text(E), '<p>0||false|0|0</p>');
  assert.equal(E.S.怪, undefined);
  pick(E, '做');
  assert.deepEqual([E.S.次數, E.S.名字, E.S.有沒有, E.S.包包[0], E.S.怪], [1, '福', true, '刀', 3]);
  assert.equal(reload(E, story, { helpers: { x: () => 3 } }).S.次數, 1);
});

test('12 宣告過的照宣告；strict: true 時照樣報錯', () => {
  assert.equal(show('{$血}\n+ x\n  @set $血 = "字"', { state: { 血: 7 } }), '<p>7</p>');
  assert.throws(() => boot(':: a\n@set $新 = 3', { strict: true }), /沒有宣告過「新」/);
  assert.throws(() => boot(':: a\n{$新}', { strict: true }), /沒有宣告過「新」/);
});

test('12 猜型別', () => {
  const kinds = {
    '3': 'number', '-1.5': 'number', '"字"': 'string', '`a${1}`': 'string', 'true': 'boolean', 'null': 'null', '[]': 'array', '{ a: 1 }': 'object',
    '$b': '=b', '!$b': 'boolean', 'not $b': 'boolean', '$b > 3': 'boolean', '$b is 3': 'boolean', '$b ? 1 : 2': 'number', '$b ? 1 : "二"': '?',
    '$b ?? 0': '?', '1 + 2': 'number', '$a + 1': 'number', '"第" + $b': 'string', '$b * 2': 'number', 'random(1, 6)': 'number', "either('甲', '乙')": 'string',
    'chance(3)': 'boolean', 'shuffle($b)': 'array', 'fn.x()': '?', '$b.c': '?', 'Math.max(1, 2)': 'number', '(3)': 'number', 'copy($b)': '=b',
  };
  for (const [code, kind] of Object.entries(kinds)) assert.equal(kindOf(code, 'a'), kind, code);
});

test('12 英文運算子；字串、屬性名、變數名裡的不會被換掉', () => {
  const yes = (code, state = {}) => assert.equal(show(`{if ${code}}對{else}錯{/if}`, { state: { a: 3, b: 0, c: 'to', o: { is: 1, to: 2 }, ...state } }), '<p>對</p>', code);
  for (const code of [
    '$a is 3', '$a isnot 4', '$a is not 4', '$a eq "3"', '$a neq 4', '$a gt 2', '$a gte 3', '$a lt 4', '$a lte 3', '$a is 3 and $b is 0', '$b or $a', 'not $b', '$a and not $b',
    'not ($a is 4)', 'def $a', 'ndef $沒有', 'def $a and ndef $沒有', '$c is "to"', '$c is \'to\'', '"a is b and c".length is 12', '$o.is is 1', '$o.to gt $o.is', '[1, 2].length is 2',
    '({ is: 5 }).is is 5', '($a is 3)', '$a is -3 * -1', '`${$a is 3}` is "true"',
  ]) yes(code);
  const E = boot(':: a\n@set $x to 1, $y to $x + 1\n@set $z to ($x is 1 and $y is 2)\n@js const to = 5; const is = to + 1; $w = is;');
  assert.deepEqual([E.S.x, E.S.y, E.S.z, E.S.w], [1, 2, true, 6]);
  fails(':: a\n@if $a to 3\n@end', /是「寫入」/);
  assert.equal(show('@set $線索 to 1\n@if $線索 gte 1 and not $受傷\n你想通了。\n@end\n+ 痛\n  @set $受傷 to true'), '<p>你想通了。</p>');
});

test('12 [初始]：開場前先跑，不印字、不算來過、不能跳過去', () => {
  const E = boot(':: 準備 [初始]\n這行不會印\n@set $錢 = 30; $背包 = ["刀"]\n:: 開場\n{$錢} {$背包.join()} {visited("準備")} {previous()}|');
  assert.equal(text(E), '<p>30 刀 0 |</p>');
  assert.equal(E.S._passage, '開場');
  assert.equal(E.start(3), true);
  assert.equal(E.S.錢, 30);
  assert.throws(() => boot(':: 準備 [初始]\n@set $錢 = 1\n:: a\n-> 準備'), /只在開場前跑一次/);
  fails(':: 準備 [初始]\n+ 選', /不能有選項/);
});

test('12 空資料夾只放一個 .kitan：能檢查、能打包', async (t) => {
  const p = await project(t, { '冒險.kitan': ':: 開場\n@set $步 += 1\n第 {$步} 步。\n+ 再走 -> 開場\n+ 停 -> 尾\n:: 尾 [結局]\n完。' });
  const { errors, notes, stats } = await check(p, quick);
  assert.deepEqual(errors, [], notes.join('\n'));
  assert.equal(stats.visited, 2);
  const { js } = await bundle(p, {});
  assert.match(js, /第 /);
});

test('12 完全沒有劇本的資料夾：說清楚要放什麼', async (t) => {
  await assert.rejects(async () => project(t, { 'a.txt': 'x' }), /\.kitan/);
});

test('12 kitan check：打錯字指到那一行；寬鬆模式的遊戲檢查會過', async (t) => {
  const story = ':: a [結局]\n@set $線索 to 1\n{$線索}\n\n{$線所}';
  const bad = await check(await project(t, { 'game.js': game(), 'story/a.kitan': story }), quick);
  assert.equal(bad.errors.length, 1, bad.errors.join('\n'));
  assert.match(bad.errors[0], /^a\.kitan:5 .*線所.*線索/);
  const ok = await check(await project(t, { 'game.js': game('strict: false'), 'story/a.kitan': story.replace('線所', '線索') }), quick);
  assert.deepEqual(ok.errors, []);
  const strict = await check(await project(t, { 'game.js': game('strict: true'), 'story/a.kitan': story.replace('線所', '線索') }), quick);
  assert.match(strict.errors[0], /^a\.kitan:2 .*線索/);
});

test('12 kitan check：猜不出起始值的要自己寫；game.js 裡用到的名字不算打錯', async (t) => {
  const bad = await check(await project(t, { 'game.js': game('helpers: { 抽: () => ({}) }'), 'story/a.kitan': ':: a\n{$目標}\n+ 走 -> b\n:: b [結局]\n@set $目標 = fn.抽()' }), quick);
  assert.match(bad.errors.join('\n'), /^a\.kitan:5 .*目標.*起始值/);
  const both = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a\n{$東西}\n+ 走 -> b\n:: b [結局]\n@set $東西 = 1\n@set $東西 = "字"' }), quick);
  assert.match(both.errors.join('\n'), /東西.*起始值/);
  const ok = await check(await project(t, { 'game.js': game('setup(E) { E.S.外來 = 5; }, helpers: { 抽: () => 1 }'), 'story/a.kitan': ':: a [結局]\n@set $目標 = fn.抽()\n{$目標}{$外來}' }), quick);
  assert.deepEqual(ok.errors, []);
});

// ===========================================================================
// 13. 排版短寫法
// ===========================================================================

test('13 標題、分隔線、引用', () => {
  assert.equal(show('# 菜單\n今天只有湯。\n###### 小字\n---\n後面'), '<h1>菜單</h1>\n<p>今天只有湯。</p>\n<h6>小字</h6>\n<hr>\n<p>後面</p>');
  assert.equal(show('> 信上寫著\n> 第二行\n>\n> 第二段\n外面').replace(/\n/g, ''), '<blockquote class="m-quote"><p>信上寫著<br>第二行</p><p>第二段</p></blockquote><p>外面</p>');
  assert.equal(show('#不是標題\n>_< 也不是引用\n-5 度\n1.5 倍\n--').replace(/<br>/g, '|'), '<p>#不是標題|>_< 也不是引用|-5 度|1.5 倍|--</p>');
});

test('13 清單：巢狀、混排、接續行、@for 接成一張、編號往下數', () => {
  const flat = (html) => html.replace(/\n/g, '');
  assert.equal(flat(show('- 熱湯\n  很燙\n- 飯')), '<ul class="m-list"><li>熱湯<br>很燙</li><li>飯</li></ul>');
  assert.equal(flat(show('- 一\n  - 一之一\n    1. 深\n  - 一之二\n- 二')), '<ul class="m-list"><li>一<ul class="m-list"><li>一之一<ol class="m-list"><li>深</li></ol></li><li>一之二</li></ul></li><li>二</li></ul>');
  assert.equal(flat(show('1. 先洗手\n2. 再吃\n- 換一種')), '<ol class="m-list"><li>先洗手</li><li>再吃</li></ol><ul class="m-list"><li>換一種</li></ul>');
  assert.equal(flat(show('@for _x of ["甲", "乙"]\n- {_x}\n@end')), '<ul class="m-list"><li>甲</li><li>乙</li></ul>');
  assert.equal(flat(show('3. 從三開始')), '<ol class="m-list" start="3"><li>從三開始</li></ol>');
  assert.equal(flat(show('- **粗** {$x} [[走->b]]', { state: { x: 1 } })), '<ul class="m-list"><li><strong>粗</strong> 1 <button type="button" class="m-link" data-goto="b">走</button></li></ul>');
});

test('13 表格：標題列、對齊、@for 接成一張、格子裡的 | 不會切錯', () => {
  const flat = (html) => html.replace(/\n/g, '');
  assert.equal(
    flat(show('| 品項 | 價錢 |\n|---|--:|\n@for _x of [["魚", 3], ["菜", 1]]\n| {_x[0] || "無"} | {_x[1]} |\n@end')),
    '<table class="m-table"><thead><tr><th>品項</th><th style="text-align:right">價錢</th></tr></thead><tbody><tr><td>魚</td><td>3</td></tr><tr><td>菜</td><td>1</td></tr></tbody></table>',
  );
  assert.equal(flat(show('| a\\|b | [[去|b]] | `x|y` |')), '<table class="m-table"><tbody><tr><td>a|b</td><td><button type="button" class="m-link" data-goto="b">去</button></td><td><code>x|y</code></td></tr></tbody></table>');
});

test('13 刪除線、原樣、原樣區塊', () => {
  assert.equal(show('~~刪除~~ `原樣 {$x} *不斜* <b>` 一個 ` 沒關係 ~~~~'), '<p><s>刪除</s> <code>原樣 {$x} *不斜* &lt;b&gt;</code> 一個 ` 沒關係 ~~~~</p>');
  assert.equal(show('```\n@if 不會跑\n\n  縮排 <b>{$x}\n:: 不是段落\n```\n後面'), '<pre class="m-raw"><code>@if 不會跑\n\n  縮排 &lt;b&gt;{$x}\n:: 不是段落</code></pre><p>後面</p>');
  fails(':: a\n字\n```\n沒關', /t\.kitan:3 .*沒有結尾/);
});

test('13 註解：句子中間、跨行、HTML 註解；字中間的 /* 不算', () => {
  assert.equal(show('前/* 藏 {$沒有} */後 /* 又藏 */ 尾'), '<p>前/* 藏 {$沒有} */後  尾</p>'.replace('前/* 藏 {$沒有} */後', '前後'));
  assert.equal(show('一\n/* 第一行\n\n@set $x = 1\n*/\n二'), '<p>一<br>二</p>');
  assert.equal(show('一<!-- {$沒有} -->二\n<!-- 整行\n\n很多行 -->三'), '<p>一二<br>三</p>');
  assert.equal(show('<input type="file" accept="image/*"> 和 */ 都在'), '<p><input type="file" accept="image/*"> 和 */ 都在</p>');
  assert.equal(show('`/* 原樣 */` {"/* 字串 */"}'), '<p><code>/* 原樣 */</code> /* 字串 */</p>');
  fails(':: a\n字\n/* 沒關', /t\.kitan:3 .*註解一直沒有寫 \*\//);
});

test('13 行尾的 \\：下一行直接接上來', () => {
  assert.equal(show('很長的一句話，\\\n分兩行寫。'), '<p>很長的一句話，分兩行寫。</p>');
  assert.equal(show('反斜線 \\\\\n換行'), '<p>反斜線 \\<br>換行</p>');
});

test('13 放在 HTML 標籤裡、選項底下、引用裡都一樣', () => {
  const flat = (html) => html.replace(/\n/g, '');
  assert.equal(flat(show('<div>\n# 題\n- 一\n</div>')), '<div><h1>題</h1><ul class="m-list"><li>一</li></ul></div>');
  assert.equal(flat(show('> - 一\n> - 二')), '<blockquote class="m-quote"><ul class="m-list"><li>一</li><li>二</li></ul></blockquote>');
  assert.equal(show('<pre>\n- 原樣\n# 原樣\n</pre>').replace(/\n+/g, '|'), '<pre>|- 原樣|# 原樣|</pre>');
  const E = boot(':: a\n+ 看\n  - 一\n    - 二\n  | a | b |');
  pick(E, '看');
  assert.match(flat(text(E)), /<ul class="m-list"><li>一<ul class="m-list"><li>二<\/li><\/ul><\/li><\/ul><table class="m-table">/);
});

test('13 kitan check：SugarCube 的舊寫法，每一行都有提示', async (t) => {
  const old = [
    '<<set $gold to 5>>', '<<if $gold gte 3>>', "''粗的''", '<</if>>', '[img[a.png]]', '! 標題', '<<link "走" "a">><</link>>', '你有 $gold 元', '<<print $gold>>', '//斜的//',
    '<<textbox "$name" "福">>', '/% 舊註解 %/', '@@.red;字@@', '<<widget "x">>', '{{{原樣}}}',
  ];
  const { errors, notes } = await check(await project(t, { 'game.js': game('state: { gold: 1 }'), 'story/a.kitan': `:: a [結局]\n${old.join('\n')}` }), quick);
  const all = [...errors, ...notes].join('\n');
  for (const [i, line] of old.entries()) assert.match(all, new RegExp(`a\\.kitan:${i + 2} `), `第 ${i + 2} 行「${line}」沒有提示：\n${all}`);
  assert.match(all, /@set \$gold to 5/);
  assert.match(all, /\{\$gold\}/);
});

test('13 kitan check：不是變數的 $ 不吵人，寫 \\$ 也不吵', async (t) => {
  const { errors, notes } = await check(await project(t, { 'game.js': game('state: { gold: 1 }'), 'story/a.kitan': ':: a [結局]\n$100 和 \\$gold 和 US$，`$gold`，{$gold}' }), quick);
  assert.deepEqual([...errors, ...notes], []);
});

// ===========================================================================
// 10. 按鈕放在內文任何地方
// ===========================================================================

const SHOP = `:: 店
<table>
@for _貨 of $貨
<tr><td>{_貨.名}</td><td>{+ 買}</td></tr>
+ 買
  @cost $金錢 -_貨.價
  @js $包包.push(_貨.名)
@end
</table>
+ 走 -> 店`;
const GOODS = { stats: { 金錢: { min: 0, start: 10 } }, state: { 貨: [{ 名: '魚', 價: 8 }, { 名: '船', 價: 99 }, { 名: '菜', 價: 2 }], 包包: [] } };

test('10 {+ 名稱}：表格每列一個按鈕，鎖住的說原因，讀檔後能按，回上一步會退', () => {
  const E = boot(SHOP, GOODS);
  assert.equal(text(E).match(/<td><span class="m-hole" data-hole="[^"]+">買<\/span><\/td>/g).length, 3);
  const placed = E.menu().filter((item) => item.placed);
  assert.deepEqual(placed.map((item) => Boolean(item.locked)), [false, true, false]);
  assert.match(placed[1].locked[0], /金錢不夠/);
  assert.deepEqual(E.menu().filter((item) => !item.placed).map((item) => item.label), ['走']);
  assert.equal(E.choose(placed[2].place), true);
  assert.deepEqual([E.S.金錢, ...E.S.包包], [8, '菜']);
  const F = reload(E, SHOP, GOODS);
  const again = F.menu().filter((item) => item.placed);
  assert.equal(again.length, 3);
  assert.equal(F.choose(again[0].id), true);
  assert.deepEqual([F.S.金錢, ...F.S.包包], [0, '菜', '魚']);
  E.back();
  assert.deepEqual([E.S.金錢, E.S.包包.length], [10, 0]);
});

test('10 洞沒有印出來時，選項照樣列在下面，玩家不會卡住', () => {
  const story = ':: a\n@if $有\n桌上有把{+ 刀}。\n@end\n+ 刀\n  拿了。';
  assert.equal(boot(story, { state: { 有: false } }).menu()[0].placed, false);
  assert.equal(boot(story, { state: { 有: true } }).menu()[0].placed, true);
});

test('10 @id 取名、同名的依序對上、名字對不上時報錯', () => {
  const E = boot(':: a\n{+ 刀}、{+ 刀}、{+ 信}\n+ 刀\n  一\n+ 刀\n  二\n* 拆開那封很長的信\n  @id 信\n  三');
  const places = [...text(E).matchAll(/data-hole="([^"]+)"/g)].map(([, key]) => key);
  assert.equal(new Set(places).size, 3);
  assert.ok(E.menu().every((item) => item.placed));
  E.choose(E.menu()[1].id);
  assert.match(text(E), /二/);
  fails(':: a\n{+ 刀子}\n+ 刀', /t\.kitan:2 .*找不到同一段裡叫「刀子」的選項。這一段有：刀。/);
  fails(':: a\n{+ 買}\n@for _x of [1]\n+ 買\n@end', /寫在迴圈外面/);
});

test('10 一個選項可以放在迴圈的每一列；放在 @live 裡會跟著變', () => {
  assert.equal(text(boot(':: a\n@for _x of 3\n{+ 走}\n@end\n+ 走')).match(/data-hole/g).length, 3);
  const E = boot(':: a\n@live\n@for _物 of $包包\n{_物}{+ 用}\n+ 用\n  @do removeOne($包包, _物)\n@end\n@end', { state: { 包包: ['藥', '酒'] } });
  const usable = () => E.menu().filter((item) => item.placed);
  assert.equal(usable().length, 2);
  E.choose(usable()[0].id);
  assert.deepEqual([...E.S.包包], ['酒']);
  assert.equal(usable().length, 1);
});

test('10 [[文字->段落][程式]]：點下去才執行；[[文字|段落]]、[[段落<-文字]] 都認得', () => {
  const story = ':: a\n[[推開門->b][$門開 = true, $步 += 1]] [[去|b]] [[b<-也去]] [[{$字}->{$站}][$清單[$清單.length] = "]]"]]\n:: b\n到了 {$門開} {$步}';
  const E = boot(story, { state: { 字: '走', 站: 'b', 清單: [] } });
  assert.equal(text(E).match(/data-goto="b"/g).length, 4);
  assert.match(text(E), />去<.*>也去<.*>走</);
  assert.equal(E.S.門開, false);
  assert.deepEqual(labels(E), []);
  const acts = [...text(E).matchAll(/data-act="([^"]+)"/g)].map(([, key]) => key.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&#39;/g, "'"));
  const F = reload(E, story, { state: { 字: '走', 站: 'b', 清單: [] } });
  assert.equal(F.choose(acts[0]), true);
  assert.equal(text(F), '<p>到了 true 1</p>');
  assert.equal(E.choose(acts[1]), true);
  assert.deepEqual([...E.S.清單], [']]']);
  E.back();
  assert.deepEqual([E.S._passage, E.S.清單.length], ['a', 0]);
  fails(':: a\n[[官網->https://x.y][$a = 1]]', /站外的連結不能帶程式/);
  fails(':: a\n[[去->b][$a = ]]', /看不懂/);
});

test('10 帶程式的連結：在 @for、選項的結果裡、元件裡都能用', () => {
  const story = ':: a\n@for _x of ["甲", "乙"]\n[[{_x}->b][$選 = _x]]\n@end\n+ 翻\n  [[信->b][$選 = "信"]]\n@卡 丙\n:: b\n{$選}\n:: 卡 [元件]\n@args _名\n[[{_名}->b][$選 = _名]]';
  const acts = (E) => [...text(E).matchAll(/data-act="([^"]+)"/g)].map(([, key]) => key.replace(/&quot;/g, '"').replace(/&gt;/g, '>'));
  const run = (nth, open) => {
    const E = boot(story);
    if (open) pick(E, '翻');
    assert.equal(E.choose(acts(E)[nth]), true, acts(E)[nth]);
    return text(E);
  };
  assert.equal(run(1), '<p>乙</p>');
  assert.equal(run(2), '<p>丙</p>');
  assert.equal(run(3, true), '<p>信</p>');
});

// ===========================================================================
// 11. 輸入元件
// ===========================================================================

test('11 七種輸入：起始值、綁哪裡、選項', () => {
  const E = boot(':: a\n{input $名字 placeholder="不寫就叫阿福" maxlength=8} {check $帶傘 label=帶傘} {check $派 "" 藍莓} {radio $職業 廚師} {radio $職業 水手}\n{select $房間 of $空房} {cycle $心情 開心 普通 難過} {number $賭注 min=1 max=$金錢} {range $音量 0 10 2} {textarea $日記 rows=3}\n{select $艙 頭等=1 普通=2} {input $人.名}', { state: { 空房: ['101', '102'], 金錢: 50, 人: { 名: '海' } } });
  const [input, check, pie, cook, , room, mood, bet, volume, diary, cabin, deep] = fields(E);
  assert.deepEqual(input, { to: ['S', '名字'], kind: 'input' });
  assert.match(text(E), /<input type="text" class="m-input is-input" placeholder="不寫就叫阿福" maxlength="8" data-input/);
  assert.match(text(E), /<label class="m-ask"><input type="checkbox"[^>]*> 帶傘<\/label>/);
  assert.deepEqual([check.on, check.off, pie.on, pie.off, cook.on], [true, false, '藍莓', '', '廚師']);
  assert.deepEqual(room.list, [['101', '101'], ['102', '102']]);
  assert.deepEqual([bet.min, bet.max, volume.step, volume.max], [1, 50, 2, 10]);
  assert.deepEqual([diary.kind, cabin.list], ['textarea', [['頭等', 1], ['普通', 2]]]);
  assert.deepEqual(deep.to, ['S', '人', '名']);
  // 畫面上看到什麼，狀態就是什麼
  assert.deepEqual([E.S.名字, E.S.帶傘, E.S.房間, E.S.心情, E.S.賭注, E.S.音量, E.S.艙], ['', false, '101', '開心', 1, 0, 1]);
  assert.equal(mood.kind, 'cycle');
});

test('11 改值不算一步，回上一步時一起退；讀檔後值還在；守 min、max、選項', () => {
  const story = ':: a\n{input $名字} {number $賭注 min=1 max=10} {select $房 甲 乙} {number $血}\n+ 等\n  等了 {$名字}。';
  const def = { stats: { 血: { min: 0, max: 5, int: true, start: 5 } } };
  const E = boot(story, def);
  const [name, bet, room, blood] = fields(E);
  pick(E, '等');
  const turn = E.S._turn;
  assert.equal(E.put(name, '阿福'), true);
  assert.equal(E.put(bet, 99), true);
  assert.equal(E.put(bet, 'abc'), false);
  assert.equal(E.put(room, '丙'), false);
  assert.equal(E.put(blood, 3.4), true);
  assert.deepEqual([E.S.名字, E.S.賭注, E.S.房, E.S.血, E.S._turn], ['阿福', 10, '甲', 3, turn]);
  assert.equal(reload(E, story, def).S.名字, '阿福');
  pick(E, '等');
  E.back();
  assert.equal(E.S.名字, '阿福');
  E.back();
  assert.deepEqual([E.S.名字, E.S.賭注, E.S.血], ['', 1, 5]);
});

test('11 bind：任何 HTML 輸入框都能綁；_變數、清單裡的一格也行', () => {
  const E = boot(':: a\n<input type="color" bind="$髮色"> <select bind=$房 class="x"><option>甲</option></select>\n@set _暫 = "x"\n{input _暫}\n@for _物, _i of $清單\n{check $清單[_i].有}\n@end', { state: { 清單: [{ 有: false }, { 有: true }], 髮色: '#ff0000' } });
  assert.match(text(E), /<input type="color" data-input="[^"]+"> <select data-input="[^"]+" class="x">/);
  const [color, , temp, , second] = fields(E);
  assert.deepEqual([color.to, temp.to, second.to], [['S', '髮色'], ['T', '暫'], ['S', '清單', 1, '有']]);
  E.put(color, '#00ff00');
  E.put(temp, 'y');
  E.put(second, false);
  assert.deepEqual([E.S.髮色, E.S._local.暫, E.S.清單[1].有], ['#00ff00', 'y', false]);
  assert.equal(E.S.房, '');
  fails(':: a\n@for _x of $清單\n{input _x}\n@end', /不能綁迴圈變數/);
  fails(':: a\n{radio $x}', /要寫選到時的值/);
  fails(':: a\n{select $x}', /要有選項/);
});

test('11 填了才能按：選項的條件跟著輸入框變', () => {
  const E = boot(':: a\n{input $名字}\n+ 確定\n  @need $名字 :: 先寫名字');
  assert.deepEqual(E.menu()[0].locked, ['先寫名字']);
  E.put(fields(E)[0], '福');
  assert.equal(E.menu()[0].locked, null);
});

test('11 kitan check 亂走時會隨機填值', async (t) => {
  const { errors, notes, stats } = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a\n{check $甲} {number $乙 0 3} {input $丙} {select $丁 一 二}\n<select bind="$戊"><option>子</option><option value="丑">x</option></select>\n+ 去\n  @need $甲 and $乙 is 3 and $丙 and $丁 is "二" and $戊 is "丑" :: 沒填\n  -> b\n+ 等\n:: b [結局]\n到了' }), { runs: 30, steps: 200 });
  assert.deepEqual(errors, [], notes.join('\n'));
  assert.equal(stats.visited, 2);
});

// ===========================================================================
// 9. 劇本裡自己做元件
// ===========================================================================

const CARD = `:: 市場
@商品 鮮魚 35
今天{$天氣}剛到。
@/商品
@商品 海帶
錢 {$金錢}

:: 商品 [元件]
@args _名, _價 = 10
<div class="card">**{_名}** {_價} 元
@content
</div>
+ 買{_名}
  @cost $金錢 -_價
  拿走{_名}。`;
const PURSE = { state: { 天氣: '早上' }, stats: { 金錢: { min: 0, start: 40 } } };

test('9 同一段兩個元件：文字、內容、選項、扣的錢都各自正確，讀檔後也對', () => {
  const E = boot(CARD, PURSE);
  assert.equal(text(E).replace(/\n/g, ''), '<div class="card"><strong>鮮魚</strong> 35 元<p>今天早上剛到。</p></div><div class="card"><strong>海帶</strong> 10 元</div><p>錢 40</p>');
  assert.deepEqual(labels(E), ['買鮮魚', '買海帶']);
  const F = reload(E, CARD, PURSE);
  assert.deepEqual(labels(F), ['買鮮魚', '買海帶']);
  pick(F, '買海帶');
  assert.equal(F.S.金錢, 30);
  assert.match(text(F), /拿走海帶。/);
  assert.deepEqual(F.menu().map((item) => Boolean(item.locked)), [true, false]);
});

test('9 元件裡用元件；參數不會改到外面；@content 看到的是外面的變數', () => {
  const story = ':: a\n@set _名 = "外"\n@外框 甲\n裡面說{_名}\n+ 選{_名}\n@/外框\n{_名}\n:: 外框 [元件]\n@args _名\n@set _名 = _名 + "改"\n[{_名}]\n@內框 {_名}\n@content\n@/內框\n:: 內框 [元件]\n@args _字\n({_字})\n@content';
  const E = boot(story);
  assert.equal(text(E).replace(/<\/?p>/g, '|'), '|[甲改]||(甲改)||裡面說外||外|');
  assert.deepEqual(labels(E), ['選外']);
});

test('9 給參數：具名、預設值用得到前面的參數、_args 是全部、包空白用引號', () => {
  const story = (call) => show(`${call}\n:: 卡 [元件]\n@args _名, _價 = 3, _雙 = _價 * 2\n{_名}/{_價}/{_雙}/{_args.length}`);
  assert.equal(story('@卡 魚'), '<p>魚/3/6/1</p>');
  assert.equal(story('@卡 "大 魚" 價=5'), '<p>大 魚/5/10/1</p>');
  assert.equal(story('@卡 名=魚 _雙=1'), '<p>魚/3/1/0</p>');
  assert.equal(story('@set $x = "變"\n@卡 $x {1 + 1}'), '<p>變/2/4/2</p>');
  assert.throws(() => story('@卡'), /元件 @卡 少了參數 _名/);
  assert.throws(() => story('@卡 魚 重=3'), /沒有叫「重」的參數/);
});

test('9 少給參數、用錯地方時指出行號', async (t) => {
  let where;
  const E = new Engine({ id: 't', story: ':: a\n字\n\n@卡\n:: 卡 [元件]\n@args _名\n{_名}' });
  E.on('error', (report) => (where = report.where));
  E.start(1);
  assert.match(where, /:4（a）/);
  const bad = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a [結局]\n@卡\n\n@卡 魚 重=1\n\n[[去->卡]]\n:: 卡 [元件]\n@args _名\n{_名}' }), quick);
  assert.equal(bad.errors.length, 3, bad.errors.join('\n'));
  assert.match(bad.errors[0], /^a\.kitan:2 .*_名/);
  assert.match(bad.errors[1], /^a\.kitan:4 .*重/);
  assert.match(bad.errors[2], /^a\.kitan:6 .*是元件/);
  fails(':: a\n@args _x', /只能寫在標了 \[元件\]/);
  fails(':: 商 品 [元件]\n字', /不能有空白/);
  fails(':: scene [元件]\n字', /已經是內建指令/);
  fails(':: 卡 [元件]\n字\n@args _x', /最前面/);
});

test('9 一次性選項：每個元件各記各的；放在迴圈裡也對', () => {
  const E = boot(':: a\n@for _x of ["魚", "菜", "魚"]\n@卡 {_x}\n@end\n:: 卡 [元件]\n@args _名\n* 拿{_名}\n  拿了');
  assert.deepEqual(labels(E), ['拿魚', '拿菜', '拿魚']);
  E.choose(E.menu()[0].id);
  assert.deepEqual(labels(E), ['拿菜', '拿魚']);
  E.choose(E.menu()[1].id);
  assert.deepEqual(labels(E), ['拿菜']);
});

test('9 元件裡的 {+ 洞}、即時區塊、輸入框；元件放在 @live 裡', () => {
  const E = boot(':: a\n@卡 甲\n@卡 乙\n:: 卡 [元件]\n@args _名\n{_名}{+ 拿} {live: _名 + $數}\n+ 拿\n  @set $拿了 = _名\n  @set $數 += 1');
  const placed = E.menu();
  assert.deepEqual(placed.map((item) => item.placed), [true, true]);
  assert.notEqual(placed[0].id, placed[1].id);
  E.choose(placed[1].place);
  assert.equal(E.S.拿了, '乙');
  const F = boot(':: a\n@live\n@血條 體 {$體}\n@end\n:: 血條 [元件]\n@args _名, _值\n{_名}={_值}{live: $體 * 2}', { state: { 體: 4 } });
  F.S.體 = 5;
  const [, live] = /data-live="([^"]+)"/.exec(text(F));
  const { renderLive } = F.constructor === Engine ? helpers : {};
  assert.match(renderLive(F, { live }), /體=5<span>10<\/span>/);
});
import * as helpers from '../src/core/output.js';

test('9 元件放在句子裡：{#名稱 參數}，拿掉外層的 <p>；裡面的選項、一次性、讀檔都照常', () => {
  const story = ':: a\n{#稱呼 顏}說：「{#稱呼 海 尊=true}在{if $亮}{#燈}{else}暗處{/if}。」\n@for _x of [1, 2]\n第{_x}本{#書 {_x}}\n@end\n[顏] {#稱呼 海}早。\n+ 等\n  又拿一本{#書 3}\n:: 稱呼 [元件]\n@args _名, _尊 = false\n@if _尊\n{_名}大人\n@else\n**{_名}**\n@end\n:: 燈 [元件]\n燈下\n:: 書 [元件]\n@args _號\n{+ 翻}\n* 翻\n  翻了{_號}';
  const E = boot(story, { state: { 亮: true } });
  assert.match(text(E), /^<p><strong>顏<\/strong>說：「海大人在燈下。」<\/p>/);
  assert.match(text(E), /<span class="m-line"><strong>海<\/strong>早。<\/span>/);
  assert.deepEqual(E.menu().map((item) => [item.label, Boolean(item.placed)]), [['翻', true], ['翻', true], ['等', false]]);
  const F = reload(E, story, { state: { 亮: true } });
  F.choose(F.menu()[1].place);
  assert.match(text(F), /翻了2/);
  pick(F, '等');
  assert.equal(F.menu().filter((item) => item.label === '翻').length, 2);
  F.choose(F.menu().at(-1).id);
  assert.match(text(F), /翻了3/);
});

test('9 元件放在句子裡：選項的文字、@live、裡面是整塊的時候', async (t) => {
  const E = boot(':: a\n@live\n{#名 {$x}}\n@end\n一{#塊}二\n+ 找{#名 顏}\n:: 名 [元件]\n@args _誰\n<b>{_誰}</b>\n:: 塊 [元件]\n<div>塊</div>', { state: { x: 1 } });
  assert.deepEqual(labels(E), ['找<b>顏</b>']);
  assert.match(helpers.renderLive(E, { live: 'a|0' }), /<b>1<\/b>/);
  assert.match(E.warnings.join(), /元件「塊」裡有整塊的東西/);
  const bad = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a [結局]\n{#卡}\n\n{#卡片 1}\n@live\n{#卡 1}\n@end\n:: 卡 [元件]\n@args _名\n{_名}\n+ 選' }), quick);
  assert.match(bad.errors.join('\n'), /a\.kitan:2 .*少了參數 _名/);
  assert.match(bad.errors.join('\n'), /a\.kitan:4 .*是不是要用「\{#卡\}」/);
  assert.match(bad.errors.join('\n'), /a\.kitan:6 .*不能放在 @live/);
});

test('9 元件自己跳走、互相引用', () => {
  const E = boot(':: a\n@門\n不會印\n:: b\n到了\n:: 門 [元件]\n-> b');
  assert.equal(E.S._passage, 'b');
  assert.ok(!text(E).includes('不會印'));
  assert.throws(() => boot(':: a\n@甲\n:: 甲 [元件]\n@甲'), /互相引用/);
});

// ===========================================================================
// 15. 原地替換、計時、打字機
// ===========================================================================

test('15 {reveal}：點了才換上來，重新整理後還是開的，回上一步會收回去', () => {
  const story = ':: a\n桌上有{reveal 一封信}信紙發黃，<span>字很急</span>。{/reveal}。{reveal 筆}斷了{/reveal}\n+ 等';
  const E = boot(story);
  pick(E, '等');
  const ids = [...text(E).matchAll(/data-reveal="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, 2);
  assert.equal(E.reveal(ids[0]), true);
  assert.equal(E.reveal(ids[0]), false);
  assert.match(text(E), /桌上有<span class="m-revealed" data-revealed="[^"]+">信紙發黃，<span>字很急<\/span>。<\/span>。<span class="m-reveal"/);
  assert.match(text(reload(E, story)), /m-revealed/);
  E.back();
  assert.ok(!text(E).includes('m-revealed'));
});

test('15 {slot} 和 @replace @append @prepend @remove：改的是紀錄，存檔裡也是改過的', () => {
  const story = ':: a\n{slot 門口}門關著。{/slot}尾\n+ 敲門\n  @replace 門口 有{$誰}應聲。\n+ 再敲\n  @append 門口 {if true}又一聲。{/if}\n+ 聽\n  @prepend 門口 先\n+ 拆\n  @remove 門口\n+ 很多\n  @replace 門口\n    第一段\n\n    第二段\n  @end\n  說完';
  const E = boot(story, { state: { 誰: '人' } });
  pick(E, '敲門');
  assert.equal(text(E), '<p><span class="m-part" data-slot="門口">有人應聲。</span>尾</p>');
  pick(E, '再敲');
  pick(E, '聽');
  assert.match(text(E), />先有人應聲。又一聲。<\/span>尾/);
  assert.match(text(reload(E, story, { state: { 誰: '人' } })), /先有人應聲/);
  pick(E, '很多');
  assert.match(text(E), /門口">第一段<br>第二段<\/span>尾<\/p>\n<p>說完<\/p>$/);
  pick(E, '拆');
  assert.match(text(E), /^<p>尾<\/p>/);
  E.back();
  assert.match(text(E), /第一段<br>第二段/);
  assert.equal(E.warnings.length, 0);
});

test('15 @slot 整塊、名稱帶變數、同一步裡剛印的也換得到；找不到時提醒', () => {
  assert.equal(show('@slot 桌\n空的。\n@end\n@replace 桌\n一把刀。\n@end'), '<div class="m-part" data-slot="桌"><p>一把刀。</p></div>');
  const E = boot(':: a\n@for _x of [1, 2]\n{slot 列{_x}}原{/slot}\n@end\n@replace 列{1 + 1} 換了\n@replace 沒有 字');
  assert.match(text(E), /列1">原<.*列2">換了</s);
  assert.match(E.warnings[0], /沒有叫「沒有」的 \{slot\}/);
});

test('15 @timer、@every、@stop：每次觸發算一步，換段落自動取消', () => {
  const story = ':: a\n@timer 3s\n  @set $到 = true\n  -> b\n@end\n@every 1s 倒數\n  @set $秒 += 1\n  @if $秒 is 3\n  @stop 倒數\n  @end\n@end\n+ 走 -> b\n:: b\n到了';
  const E = boot(story);
  const [late, each] = [...E.S._timers];
  assert.deepEqual([late.ms, late.every, each.ms, each.every, each.label], [3000, false, 1000, true, '倒數']);
  const turn = E.S._turn;
  E.tick(each.id);
  assert.deepEqual([E.S.秒, E.S._turn], [1, turn + 1]);
  E.tick(each.id);
  E.tick(each.id);
  assert.equal(E.S._timers.length, 1);
  assert.equal(E.tick(each.id), false);
  assert.equal(reload(E, story).S._timers.length, 1);
  assert.equal(E.tick(late.id), true);
  assert.deepEqual([E.S._passage, E.S.到, E.S._timers.length], ['b', true, 0]);
  E.back(); // 回到剛進來的樣子，兩個計時都從頭走
  assert.deepEqual([E.S._passage, E.S.秒, E.S._timers.length], ['a', 0, 2]);
  pick(E, '走');
  assert.equal(E.S._timers.length, 0);
});

test('15 計時不會把玩家的步數擠掉：回上一步退到玩家上次選的地方', () => {
  const E = boot(':: a\n@every 1s\n@set $秒 += 1\n@end\n+ 甲\n  @set $甲 = 1\n+ 乙\n  @set $乙 = 1', { undo: 3 });
  pick(E, '甲');
  const { id } = E.S._timers[0];
  for (let i = 0; i < 20; i++) E.tick(id);
  pick(E, '乙');
  for (let i = 0; i < 20; i++) E.tick(id);
  assert.deepEqual([E.S.甲, E.S.乙, E.S.秒], [1, 1, 40]);
  E.back();
  assert.deepEqual([E.S.甲, E.S.乙, E.S.秒], [1, 0, 20]);
  E.back();
  assert.deepEqual([E.S.甲, E.S.秒], [0, 0]);
  assert.equal(E.canBack, false);
});

test('15 計時裡印字、換 {slot}、出錯時還原', () => {
  const E = boot(':: a\n{slot 鐘}滴{/slot}\n@timer 1s\n@replace 鐘 答\n有人來了。\n@end\n@timer 2s\n@set $x = 1\n@js throw new Error("壞")\n@end', { on: { error: () => {} } });
  const [one, two] = [...E.S._timers];
  E.tick(one.id);
  assert.match(text(E), /鐘">答<.*\n<p>有人來了。<\/p>/s);
  assert.equal(E.tick(two.id), false);
  assert.equal(E.S.x, 0);
  fails(':: a\n@for _x of [1]\n@timer 1s\n@end\n@end', /@timer 不能放在 @for 裡面/);
  fails(':: a\n@live\n@timer 1s\n@end\n@end', /不能放在 @live/);
  fails(':: a\n@timer 三秒\n@end', /寫法是 @timer/);
  fails(':: a\n@timer 1s\n+ 選\n@end', /選項不能放在 @timer/);
});

test('15 {fx type speed=30ms}：設定帶到特效；沒有設定的輸出不變', () => {
  assert.equal(show('{fx type speed=30ms}走{/fx}{fx wave}浪{/fx}'), '<p><span class="m-fx" data-fx="type" data-props="{&quot;speed&quot;:&quot;30ms&quot;}">走</span><span class="m-fx" data-fx="wave">浪</span></p>');
});

test('15 kitan check：假時鐘跑完計時；@after 裡改數值會提醒；{slot} 名字打錯報錯', async (t) => {
  const ok = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a\n等。\n@timer 3s\n-> b\n@end\n:: b [結局]\n到了' }), quick);
  assert.deepEqual([ok.errors, ok.stats.visited], [[], 2]);
  const bad = await check(await project(t, { 'game.js': game(), 'story/a.kitan': ':: a [結局]\n@after 1s\n@set $x = 1\n@end\n{slot 門口}x{/slot}{$x}\n@replace 門囗 字' }), quick);
  assert.match(bad.notes.join('\n'), /a\.kitan:3 .*@timer/);
  assert.match(bad.errors.join('\n'), /^a\.kitan:6 .*門囗.*門口/);
});

// ===========================================================================
// 混在一起用
// ===========================================================================

test('9 元件放在選項結果、@timer、@while、@include 裡：印出來之後，裡面的選項都在', () => {
  const card = '\n:: 卡 [元件]\n@args _名\n+ 買{_名}\n  買了{_名}';
  const E = boot(`:: a\n@for _x of [1, 2]\n+ 看{_x}\n  @卡 {_x}\n@end${card}`);
  assert.deepEqual(labels(E), ['看1', '看2']);
  pick(E, '看1');
  pick(E, '看2');
  assert.deepEqual(labels(E), ['看1', '買1', '看2', '買2']);
  pick(E, '買1');
  assert.match(text(E), /買了1/);
  assert.deepEqual(labels(boot(`:: a\n@set _i = 0\n@while _i < 2\n@set _i += 1\n@卡 {_i}\n@end${card}`)), ['買1', '買2']);
  const F = boot(`:: a\n@timer 1s\n@卡 燈\n@end${card}`);
  F.tick(F.S._timers[0].id);
  assert.deepEqual(labels(F), ['買燈']);
  const G = boot(':: a\n+ 走近\n  @include 櫃子\n:: 櫃子\n看到櫃子。\n* 打開\n  開了');
  pick(G, '走近');
  assert.deepEqual(labels(G), ['走近', '打開']);
  assert.deepEqual(labels(reload(G, ':: a\n+ 走近\n  @include 櫃子\n:: 櫃子\n看到櫃子。\n* 打開\n  開了')), ['走近', '打開']);
});

test('12 @set、@do 的括號可以寫到下一行', () => {
  assert.equal(show('@set $x = {\n  甲: [1,\n    2], // 註解\n  乙: "}"\n}\n@do $x.甲.push(\n  3\n)\n{$x.甲.length}{$x.乙}'), '<p>3}</p>');
  fails(':: a\n字\n@set $x = [1,\n:: b', /t\.kitan:3 .*括號一直沒有關/);
});

test('14 說話的人和表情可以用變數', () => {
  assert.equal(show('[{$誰} {$情}] 早。', { state: { 誰: '明', 情: '笑' }, npcs: { 明: { name: '阿明' } } }), '<p class="m-say" data-who="明"><b class="m-who">阿明</b><i class="m-mood">笑</i><span class="m-line">早。</span></p>');
});

test('11 選項清單是物件：指定顯示和存哪個欄位', () => {
  const state = { 貨: [{ 名: '魚', 號: 7 }, { 名: '菜', 號: 8 }] };
  const E = boot(':: a\n{select $x of $貨 text=名 value=號}{$x}', { state });
  assert.deepEqual(fields(E)[0].list, [['魚', 7], ['菜', 8]]);
  assert.equal(E.S.x, 7);
  assert.throws(() => boot(':: a\n{select $x of $貨}', { state }), /text=名 value=編號/);
});

test('15 {slot}、{reveal} 放進 @live 會講清楚', () => {
  fails(':: a\n@live\n{reveal 信}字{/reveal}\n@end', /t\.kitan:3 .*\{reveal\} 不能放在 @live 裡面/);
  fails(':: a\n@live\n@slot 甲\n@end\n@end', /@slot 不能放在 @live 裡面/);
});

test('11 輸入框改不到物件的原型', () => {
  const E = boot(':: a\n字');
  assert.throws(() => E.put({ to: ['S', '__proto__', 'x'], kind: 'input' }, 1), /不能綁/);
  assert.throws(() => E.put({ to: ['S', 'constructor', 'prototype', 'x'], kind: 'input' }, 1), /不能綁/);
  assert.equal({}.x, undefined);
});
