/** 0.0.5：面板、視窗、提示框、設定、往前一步、段落地圖。畫面上的部分在 test/browser/checks-ui.js。 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Engine, Saves, Store, compileNow, memoryBackend } from '../src/core/index.js';
import { visibleText } from '../src/core/output.js';
import { Settings, settingRule } from '../src/core/settings.js';
import { check } from '../tools/check.js';
import { isLocal } from '../tools/dev.js';
import { arrange, mapOf } from '../tools/map.js';
import { openProject, readStory } from '../tools/project.js';

const boot = (story, more = {}) => {
  const E = new Engine({ id: 't', story, ...more });
  E.start(1);
  return E;
};
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
const main = (E) => plain(visibleText(E).html);
const top = (E) => E.S._dialogs.at(-1);
const inTop = (E) => plain(visibleText(E, top(E).key).html);
const labels = (E, stage) => E.menu(stage).map((item) => `${item.label}${item.locked ? '×' : ''}`);
const pick = (E, label, stage) => {
  const item = E.menu(stage).find((one) => one.label === label);
  assert.ok(item, `沒有「${label}」，有 ${labels(E, stage)}`);
  return E.choose(item.id, stage);
};
const quick = { runs: 12, steps: 40 };
const fails = (story, pattern) => assert.throws(() => compileNow(story, 'x.kitan'), pattern);

// ---- 16. 面板、頁首、頁尾 ----

const BAG = `:: 起
@set $包 = ["繩", "刀"]
開頭。
+ 走 -> 二

:: 二
第二段。

:: 背包 [面板:左:40]
**背包**（{$包.length}）
@for _物, _i of $包
{_物} {+ 丟掉}
+ 丟掉
  @js $包.splice(_i, 1)
@end
+ 點名
  有{$包.join("、")}。`;

test('16 [面板] 的段落：不能跳過去，內容跟著狀態，迴圈裡的選項記得各自的 _變數', () => {
  const E = boot(BAG);
  assert.deepEqual([...E.passages.keys()], ['起', '二']);
  assert.throws(() => E.go('背包'), /標了 \[面板:左:40\]，會自己出現/);
  assert.equal(plain(E.view('背包').html), '背包 （2） 繩 丟掉 刀 丟掉');
  const before = E.S._log.length;
  const [first] = E.view('背包').items;
  assert.ok(first.placed);
  E.choose(first.id, { name: '背包' });
  assert.deepEqual([[...E.S.包], E.S._turn, E.S._log.length], [['刀'], 2, before], '算一步，沒有印字就不留紀錄');
  E.back();
  assert.deepEqual([...E.S.包], ['繩', '刀']);
  pick(E, '點名', { name: '背包' });
  assert.match(main(E), /有繩、刀。$/);
  assert.equal(E.S._log.at(-1).label, '點名');
  assert.deepEqual(labels(E), ['走'], '面板的選項不會跑進主要的選項區');
});

test('16 choose 不說在哪裡，也找得到面板和視窗裡的選項', () => {
  const E = boot(BAG);
  assert.equal(E.choose(E.view('背包').items[1].id), true);
  assert.deepEqual([...E.S.包], ['繩']);
});

test('16 面板會一直重畫，直接改狀態、換段落在編譯時就說，選項底下可以', () => {
  const panel = (line) => `:: 欄 [面板:左]\n${line}`;
  fails(panel('@set $錢 = 1'), /x\.kitan:2 .*面板會一直重畫，不能在這裡改「\$錢」/);
  fails(panel('-> 二'), /面板不能自己換段落/);
  fails(panel('@timer 1s\n  好\n@end'), /不能在這裡寫 @timer/);
  fails(panel('@scene 屋'), /不能在這裡寫 @scene/);
  fails(panel('@slot 門\n關\n@end'), /@slot 換過的地方留不住/);
  fails(panel('{reveal 信}字{/reveal}'), /\{reveal\} 不能放在面板裡面/);
  fails(panel('{input _名}'), /面板裡的輸入框要綁 \$名稱/);
  fails(':: 欄 [面板:左 元件]\n字', /不能跟 \[元件\]/);
  fails(':: 欄 [頁首:左]\n字', /不用寫位置/);
  assert.doesNotThrow(() => compileNow(panel('@set _數 = 1\n{_數}\n+ 做\n  @set $錢 = 1\n  -> 二\n[[走->二][$錢 = 2]]'), 'x.kitan'));
});

test('16 面板用到的隨機在同一步裡固定，下一步才換', () => {
  const E = boot(':: 起\n開頭\n+ 等\n\n:: 籤 [面板:右]\n{random(1, 1000000)}');
  const once = E.view('籤').html;
  const seed = E.S._rng;
  assert.equal(E.view('籤').html, once);
  assert.equal(E.S._rng, seed, '畫面板不會用掉遊戲的隨機數');
  pick(E, '等');
  assert.notEqual(E.view('籤').html, once);
});

test('16 面板裡的輸入框：起始值在那一步結束前補上，跟段落裡一樣', () => {
  const E = boot(':: 起\n開頭\n\n:: 欄 [面板:左]\n{select $衣 紅 藍} {input $名 阿福} {number $數 min=3 max=9}\n@物品\n\n:: 物品 [元件]\n{check $帶傘}');
  assert.deepEqual([E.S.衣, E.S.名, E.S.數, E.S.帶傘], ['紅', '阿福', 3, false]);
  assert.equal(E.store.steps, 0);
});

test('16 [頁首] [頁尾]：每一段都跑，照順序；[接續] 不重印；選項也在；算好的 _變數 後面能用', () => {
  const E = boot(`:: 起
開頭
+ 走 -> 轉
+ 接 -> 續

:: 轉
轉走
-> 二

:: 二
第二段

:: 續 [接續]
接著

:: 甲 [頁首:2]
@set $次 += 1
@set _我的 = "甲" + $次
{_我的}

:: 乙 [頁首:1]
乙

:: 丙 [頁尾]
丙
+ 記一筆
  記下{_我的 ?? "沒有"}`);
  assert.equal(main(E), '乙 甲1 開頭 丙');
  assert.deepEqual(labels(E), ['走', '接', '記一筆']);
  pick(E, '記一筆');
  assert.match(main(E), /記下甲1$/, '頁首先算好的 _變數，後面的段落和頁尾都能用，跟 @include 一樣');
  pick(E, '接');
  assert.match(main(E), /接著$/);
  assert.equal(E.S.次, 1);
  E.go('起');
  pick(E, '走');
  assert.deepEqual(E.S._log.slice(-2).map(({ html }) => plain(html)), ['乙 甲3 轉走', '乙 甲4 第二段 丙'], '半路轉走的段落沒有頁尾');
  assert.ok(E.S._log.at(-1).html.includes('<div class="m-footer">'));
});

test('16 頁首可以把人帶走：例如沒體力就昏倒', () => {
  const E = boot(':: 起\n開頭\n+ 累 -> 二\n\n:: 二\n第二段\n\n:: 昏倒\n你昏倒了。\n\n:: 管 [頁首]\n@if $力 <= 0 && passage() !== "昏倒"\n-> 昏倒\n@end', { state: { 力: 1 } });
  E.S.力 = 0;
  pick(E, '累');
  assert.deepEqual([E.S._passage, main(E)], ['昏倒', '你昏倒了。']);
});

test('16 面板清單：內建、劇本、game.js、版面指名的，照順序；同名的蓋掉前面', () => {
  const E = boot(':: 起\n字\n\n:: 欄 [面板:左:15]\n欄\n\n:: 記 [面板]\n記\n\n:: 牆\n牆', {
    layouts: { 寬: '<aside data-passage="牆"></aside><main data-region="center"></main>' },
    panels: { scene: false, 自己: { order: 12, mount() {} }, 記: { region: 'center', order: 99 } },
  });
  const list = E.panelList().map(({ id, region, passage }) => [id, region, passage]);
  assert.deepEqual(list, [
    ['stage', 'center', undefined], ['place', 'left', undefined], ['log', 'center', undefined], ['actor', 'right', undefined], ['自己', 'right', undefined], ['欄', 'left', '欄'],
    ['choices', 'center', undefined], ['vitals', 'left', undefined], ['牆', null, '牆'], ['tools', 'left', undefined], ['記', 'center', '記'],
  ]);
});

test('16 新遊戲的範本：不寫 JavaScript，就有標題、選單和會更新的背包側欄', async () => {
  const opened = await openProject(fileURLToPath(new URL('../tools/template', import.meta.url)));
  assert.equal(existsSync(path.join(opened.root, 'game.js')), false);
  const { errors, stats } = await check(opened, quick);
  assert.deepEqual([errors, stats.visited === stats.passages], [[], true]);
  const story = ['start', '介面'].map((name) => readFileSync(path.join(opened.root, `story/${name}.kitan`), 'utf8')).join('\n');
  const E = new Engine({ id: 't', title: '新遊戲', story });
  E.start(1);
  assert.deepEqual([...E.boards.keys()], ['選單', '狀態', '背包']);
  assert.match(E.view('選單').html, /data-goto="@dialog 地圖"/);
  E.choose(E.view('背包').items[0].id);
  assert.match(plain(E.view('背包').html), /^背包 （1） 舊地圖/);
});

test('16 標題可以是函式，跟著劇情變', () => {
  const E = boot(':: 起\n@set $章 = "二"', { title: (S) => `第${S.章}章`, state: { 章: '一' } });
  assert.equal(E.title, '第二章');
});

// ---- 17. 視窗、提示框、設定 ----

const HARBOR = `:: 起
開頭。
+ 地圖
  @dialog 地圖 title=港區 class=寬
+ 卡
  @dialog 卡片 "羅盤" 價=9
+ 又走又開
  @dialog 地圖
  -> 二
+ 走 -> 二

:: 二
第二段。

:: 地圖
@set _次 = 0
有 {live: $錢} 元。
+ 買
  @cost $錢 -2
  @set _次 += 1
  買了 {_次} 次。
+ 離開 -> 二
+ 收 -> @close
+ 退 -> @back
+ 重開 -> @dialog 地圖
+ 看卡 -> @dialog 卡片
+ 全收
  @dialog close all

:: 卡片 [元件]
@args _名 = "空的", _價 = 0
{_名} {_價} 元`;

test('17 @dialog：標題、樣式、參數；選項算一步，_變數 留著，結果寫在視窗裡', () => {
  const E = boot(HARBOR, { state: { 錢: 9 } });
  pick(E, '地圖');
  const { key, name, title, class: look } = top(E);
  assert.deepEqual([name, title, look, inTop(E)], ['地圖', '港區', '寬', '有 元。 9']);
  const { length } = E.S._log;
  pick(E, '買', key);
  pick(E, '買', key);
  assert.deepEqual([E.S.錢, E.S._log.length, E.S._turn], [5, length, 4]);
  assert.match(inTop(E), /買了 1 次。.*買了 2 次。/);
  E.back();
  assert.deepEqual([E.S.錢, E.local([key]).次], [7, 1]);
  E.close();
  assert.deepEqual([E.S._dialogs.length, key in E.S._local], [0, false]);
  pick(E, '卡');
  assert.equal(inTop(E), '羅盤 9 元');
});

test('17 換段落視窗就關；同一步又換段落又開，開在新的那一段上', () => {
  const E = boot(HARBOR, { state: { 錢: 9 } });
  pick(E, '地圖');
  pick(E, '離開', top(E).key);
  assert.deepEqual([E.S._passage, E.S._dialogs.length], ['二', 0]);
  E.back();
  assert.deepEqual([E.S._passage, top(E).name], ['起', '地圖']);
  E.close();
  pick(E, '又走又開');
  assert.deepEqual([E.S._passage, top(E).name], ['二', '地圖']);
});

test('17 -> @close、-> @back、-> @dialog；同名的重開不會疊兩層；close all', () => {
  const E = boot(HARBOR, { state: { 錢: 9 } });
  pick(E, '地圖');
  pick(E, '買', top(E).key);
  const turn = E.S._turn;
  pick(E, '退', top(E).key);
  assert.deepEqual([E.S.錢, E.S._turn], [9, turn - 1]);
  pick(E, '買', top(E).key);
  pick(E, '重開', top(E).key);
  assert.deepEqual([E.S._dialogs.length, inTop(E)], [1, '有 元。 7'], '重開就是重畫');
  pick(E, '看卡', top(E).key);
  assert.deepEqual([E.S._dialogs.map((one) => one.name), inTop(E)], [['地圖', '卡片'], '空的 0 元']);
  E.close();
  pick(E, '收', top(E).key);
  assert.equal(E.S._dialogs.length, 0);
  assert.equal(E.close(), false);
  E.go('@dialog 地圖');
  E.go('@dialog 卡片');
  E.shut(true);
  assert.equal(E.S._dialogs.length, 0);
  E.open('卡片', { args: ['燈'], named: { 價: 3 }, title: '看看' });
  assert.deepEqual([inTop(E), top(E).title], ['燈 3 元', '看看']);
});

test('17 視窗寫錯會說清楚', () => {
  const run = (line, more = '') => {
    let said = null;
    const E = new Engine({ id: 't', story: `:: 起\n開頭\n+ 開\n  ${line}\n\n:: 跳\n-> 起\n\n:: 甲\n@dialog 乙\n\n:: 乙\n@dialog 甲\n\n:: 地圖\n圖${more}` });
    E.on('error', ({ error }) => void (said = error.message));
    E.start(1);
    pick(E, '開');
    return said;
  };
  assert.match(run('@dialog 地囹'), /沒有|找不到/);
  assert.match(run('@dialog 地囹'), /地圖/);
  assert.match(run('@dialog 跳'), /視窗「跳」一打開就要換段落/);
  assert.equal(run('@dialog 地圖'), null);
  fails(':: 起\n+ 退\n  @set $錢 = 1\n  -> @back', /整步退回去/);
});

test('17 兩個視窗輪流重開對方，會停下來', () => {
  let said = null;
  const E = new Engine({ id: 't', story: ':: 起\n開頭\n+ 開 -> @dialog 甲\n\n:: 甲\n甲\n@dialog 乙\n\n:: 乙\n乙\n@dialog 甲' });
  E.on('error', ({ error }) => void (said = error.message));
  E.start(1);
  pick(E, '開');
  assert.match(said, /可能是兩個視窗互相打開對方/);
  assert.equal(E.S._dialogs.length, 0);
});

test('17 用程式畫的視窗不算一步；段落同名就用段落的', () => {
  const asked = [];
  const E = boot(':: 起\n開頭\n+ 開\n  @dialog 圖集 頁=3 title=看圖\n+ 設 -> @dialog settings\n\n:: 新的\n字', { dialogs: { 圖集: { mount() {} } } });
  E.on('dialog', (one) => asked.push(one));
  pick(E, '開');
  assert.deepEqual([asked[0].name, asked[0].named, asked[0].title, E.S._dialogs.length], ['圖集', { 頁: 3 }, '看圖', 0]);
  const turn = E.S._turn;
  E.open('settings');
  assert.deepEqual([asked[1].name, E.S._turn], ['settings', turn]);
  const own = boot(':: 起\n開頭\n+ 設 -> @dialog settings\n\n:: settings\n我自己做的設定');
  const heard = [];
  own.on('dialog', (one) => heard.push(one.name));
  const before = own.S._turn;
  own.open('settings');
  pick(own, '設');
  // 段落做的設定也一樣：打開來看不算一步，也不進存檔。用選項打開也不算
  assert.deepEqual([heard, own.S._turn - before, own.S._dialogs.length, plain(own.view('settings').html)], [['settings', 'settings'], 0, 0, '我自己做的設定']);
});

test('17 存檔帶著開著的視窗；改版後沒有那一段就不開；壞掉的說得清楚', () => {
  const E = boot(HARBOR, { state: { 錢: 9 } });
  pick(E, '地圖');
  pick(E, '買', top(E).key);
  const save = new Saves(E, { backend: memoryBackend() }).pack();
  const load = (story, change = (one) => one) => {
    const F = boot(story, { state: { 錢: 9 } });
    new Saves(F, { backend: memoryBackend() }).apply(change(structuredClone(save)));
    return F;
  };
  const F = load(HARBOR);
  pick(F, '買', top(F).key);
  assert.match(inTop(F), /買了 1 次。.*買了 2 次。/);
  assert.deepEqual([F.history()[0].type, F.history().length], ['load', 2]);
  assert.equal(load(HARBOR.replace(':: 地圖', ':: 舊地圖').replaceAll('地圖 title', '舊地圖 title').replaceAll('@dialog 地圖', '@dialog 舊地圖')).S._dialogs.length, 0);
  assert.throws(() => load(HARBOR, (one) => (one.state._dialogs[0].log = 3, one)), /文字紀錄讀不出來/);
});

test('17 視窗有自己的計時，關掉就停；@stop 不會停到外面那一段的', () => {
  const E = boot(':: 起\n@every 1s\n  @set $外 += 1\n@end\n+ 開 -> @dialog 窗\n\n:: 窗\n@every 1s\n  @set $內 += 1\n  滴\n@end\n+ 停\n  @stop\n+ 收 -> @close');
  pick(E, '開');
  assert.equal(E.S._timers.length, 2);
  E.tick(E.S._timers[1].id);
  assert.deepEqual([E.S.外, E.S.內, /滴/.test(inTop(E))], [0, 1, true]);
  pick(E, '停', top(E).key);
  assert.deepEqual(E.S._timers.map((one) => one.path), [[]]);
  E.go('@dialog 窗');
  assert.equal(E.S._timers.length, 2);
  E.close();
  assert.equal(E.S._timers.length, 1);
});

test('17 [[文字??說明]]：段落的名稱或引號裡的字；不是連結，也不能帶程式', () => {
  const E = boot(':: 起\n[[鑰匙??說明]]和[[門??"要 {$錢} 元"]]，[[真的??->說明]]。\n\n:: 說明\n三年前的。', { state: { 錢: 3 } });
  const { html } = E.S._log[0];
  assert.match(html, /<span class="m-tip" tabindex="0" data-tip="說明">鑰匙<\/span>/);
  assert.match(html, /<span class="m-tip" tabindex="0">門<span class="m-tip-text" hidden>要 3 元<\/span><\/span>/);
  assert.match(html, /data-goto="說明">真的\?\?</);
  assert.equal(plain(E.view('說明').html), '三年前的。');
  fails(':: 起\n[[甲??乙][$錢 = 1]]', /只會跳出小框/);
});

test('17 設定的寫法：看得出種類就不用寫 type，寫錯馬上說', () => {
  assert.deepEqual([settingRule('難度', { options: ['輕鬆', '普通'] }), settingRule('難度', { options: { a: '甲', b: '乙' }, start: 'b' })].map(({ type, start, options }) => [type, start, options]), [
    ['list', '輕鬆', [['輕鬆', '輕鬆'], ['普通', '普通']]], ['list', 'b', [['a', '甲'], ['b', '乙']]],
  ]);
  assert.deepEqual([settingRule('速度', { min: 0, max: 10 }), settingRule('開', { start: false }), settingRule('記', { start: 'x' })].map(({ type, start, step }) => [type, start, step]), [['range', 10, 1], ['toggle', false, undefined], ['value', 'x', undefined]]);
  assert.throws(() => settingRule('難度', { type: 'list' }), /設定「難度」是 list，要有 options/);
  assert.throws(() => settingRule('難度', { options: ['甲'], start: '乙' }), /start 是「乙」/);
  assert.throws(() => settingRule('量', { type: 'range', min: 5 }), /要有 min 和 max/);
  assert.throws(() => settingRule('量', { min: 5, max: 1 }), /min 要比 max 小/);
  assert.throws(() => settingRule('量', { type: 'slider' }), /type 是「slider」/);
});

test('17 設定跟著瀏覽器走：只記改過的，不合規則的不用，可以整批回復', () => {
  const rules = () => new Map(Object.entries({ 難度: { options: ['輕鬆', '普通'], start: '普通' }, 量: { min: 0, max: 1, start: 0.5 }, 全: { type: 'toggle', keep: false }, 章: { type: 'header' } }).map(([id, def]) => [id, settingRule(id, def)]));
  let kept = JSON.stringify({ 難度: '地獄', 量: 0.2, 全: true, 舊的: 1 });
  const storage = { get: () => kept, set: (text) => void (kept = text) };
  const one = new Settings(rules());
  one.attach(storage, { 量: 0.9 });
  assert.deepEqual(one.values, { 難度: '普通', 量: 0.2, 全: false, 舊的: 1 });
  assert.throws(() => one.set('難度', '地獄'), /設定「難度」不能是 "地獄"/);
  one.set('難度', '輕鬆');
  one.set('全', true);
  assert.deepEqual(JSON.parse(kept), { 難度: '輕鬆', 量: 0.2, 舊的: 1 });
  one.reset('難度');
  one.reset();
  assert.deepEqual([one.get('難度'), one.get('量'), JSON.parse(kept)], ['普通', 0.9, { 舊的: 1 }]);
  const broken = new Settings(rules());
  broken.attach({ get: () => '{壞掉', set() { throw new Error('滿了'); } });
  broken.set('難度', '輕鬆');
  assert.equal(broken.get('難度'), '輕鬆');
});

test('17 setting()：劇本讀得到，畫面跟著變，改了會通知；名字打錯會說', async () => {
  const heard = [];
  const E = boot(':: 起\n{live: setting("難度")}\n\n:: 錯\n{setting("難渡")}', { settings: { 難度: { options: ['輕鬆', '普通'], start: '普通', onChange: (value, e) => heard.push([value, e === E]) }, size: { label: '字級' }, 'volume.sfx': false } });
  E.on('settings', ({ key, value }) => heard.push([key, value]));
  const seen = [];
  E.store.effect(() => seen.push(E.H.setting('難度')));
  E.settings.set('難度', '輕鬆');
  await Promise.resolve();
  E.store.flush();
  assert.deepEqual([heard, seen], [[['輕鬆', true], ['難度', '輕鬆']], ['普通', '輕鬆']]);
  assert.deepEqual([E.settings.rules.get('size').label, E.settings.rules.get('size').max, E.settings.rules.has('volume.sfx')], ['字級', 1.4, false], '內建的只寫要改的地方');
  let said = '';
  E.on('error', ({ error }) => void (said = error.message));
  E.go('錯');
  assert.match(said, /難渡.*難度/s);
});

test('16 tags() 和 passage()：目前這一段叫什麼、標了什麼', () => {
  const E = boot(':: 起 [夜 雨]\n{passage()}：{tags().join("、")}；{tags("二").length}\n\n:: 二 [日]\n二');
  assert.equal(main(E), '起：夜、雨；1');
});

// ---- 19. 往前一步、每一步 ----

test('19 回上一步再往前，狀態一個字都不差（隨機亂改 200 種）', () => {
  for (let seed = 1; seed <= 200; seed++) {
    let dice = seed;
    const next = (n) => ((dice = (Math.imul(dice, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n;
    const store = new Store({ strict: false, depth: 50 });
    store.replace({ 甲: { 一: 1, 二: [1, 2, 3], 三: { 深: true } }, 乙: ['a', 'b', 'c', 'd'], 丙: 0 });
    const { state } = store;
    const shape = () => JSON.stringify(store.snapshot());
    const shots = [shape()];
    const ways = [
      () => void (state.丙 = next(5)),
      () => void state.乙.push(`x${next(9)}`),
      () => void state.乙.splice(next(state.乙.length + 1), next(3), ...Array.from({ length: next(3) }, () => next(9))),
      () => void state.乙.reverse(),
      () => void (state.乙.length = next(state.乙.length + 1)),
      () => void state.乙.sort(),
      () => void delete state.甲[['一', '二', '三'][next(3)]],
      () => void (state.甲[['一', '二', '三', '四'][next(4)]] = next(2) ? { 新: next(9) } : next(9)),
      () => void (state.乙[next(6)] = next(9)),
      () => void (state.甲 = { ...state.甲, 換: next(9) }),
    ];
    for (let step = 0; step < 12; step++) {
      store.begin();
      for (let i = 0; i <= next(4); i++) ways[next(ways.length)]();
      shots.push(shape());
    }
    let at = shots.length - 1;
    for (let i = 0; i < 40; i++) {
      const go = next(2) ? 1 : -1;
      const moved = go > 0 ? store.redo() : store.undo();
      assert.equal(moved, at + go >= 0 && at + go < shots.length);
      if (moved) at += go;
      assert.equal(shape(), shots[at], `種子 ${seed}，走到第 ${at} 步`);
    }
    while (store.undo());
    while (store.redo());
    assert.ok(store.lastStepSize < 40, `來回走，紀錄不能越變越多：${store.lastStepSize}`);
  }
});

test('19 往前一步：中間做過別的事就沒有了；出錯的那一步不算', () => {
  const E = boot(':: 起\n開頭\n+ 加\n  @set $數 += 1\n+ 壞\n  @js throw new Error("壞")');
  E.on('error', () => {});
  pick(E, '加');
  pick(E, '加');
  pick(E, '加');
  assert.equal(E.jump(-2), true);
  assert.deepEqual([E.S.數, E.canForward, E.store.ahead], [1, true, 2]);
  pick(E, '壞');
  assert.equal(E.store.ahead, 2, '出錯的一步整步還原，往後的路還在');
  assert.equal(E.forward(), true);
  assert.equal(E.S.數, 2);
  pick(E, '加');
  assert.deepEqual([E.canForward, E.forward(), E.S.數], [false, false, 3]);
});

test('19 每一步叫什麼、改了什麼；擠掉的舊步不會錯位', () => {
  const E = boot(':: 起\n開頭\n+ 加\n  @set $數 += 1\n  @js $包.push($數)\n+ 走 -> 二\n\n:: 二\n二', { undo: 3, state: { 包: [] } });
  pick(E, '加');
  assert.deepEqual(E.history().map(({ at, turn, label, passage }) => [at, turn, label, passage]), [[-1, 1, null, '起'], [0, 2, '加', '起']]);
  const own = () => E.store.changes.filter((one) => !one.path.startsWith('_'));
  assert.deepEqual(own(), [{ path: '數', old: 0, now: 1 }, { path: '包.0', old: undefined, now: 1 }]);
  for (let i = 0; i < 4; i++) pick(E, '加');
  pick(E, '走');
  E.back();
  assert.deepEqual(E.history().map(({ at, turn, label }) => [at, turn, label]), [[-2, 4, '加'], [-1, 5, '加'], [0, 6, '加'], [1, 7, '走']]);
  E.jump(-99);
  assert.deepEqual([E.S._turn, E.S.數, E.canBack], [4, 3, false]);
});

// ---- 檢查工具、段落地圖 ----

const made = [];
after(() => Promise.all(made.map((root) => rm(root, { recursive: true }))));

async function project(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-v005-'));
  made.push(root);
  for (const [name, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), text);
  }
  return openProject(root);
}

test('check：視窗、提示框、面板、設定的名字打錯，說得出哪一行', async () => {
  const { errors } = await check(await project({
    'game.js': 'export default { id: "t", settings: { 難度: { options: ["輕鬆", "普通"] } } };',
    'layouts/default.html': '<main data-region="center"></main>\n<aside data-passage="背苞"></aside>\n<button data-goto="@dialog 地囹">圖</button><button data-goto="@back">退</button>',
    'a.kitan': ':: 起\n[[鑰匙??說名]]\n+ 開 -> @dialog 地囹\n+ 卡\n  @dialog 卡 "a" 錯=1\n{if setting("難渡") === "普通"}好{/if}\n{#setting 難肚}\n+ 走 -> 背包\n\n:: 說明\n字\n\n:: 地圖\n字\n\n:: 背包 [面板:底]\n字\n\n:: 卡 [元件]\n@args _名\n{_名}',
  }), quick);
  const has = (pattern) => assert.ok(errors.some((one) => pattern.test(one)), `少了 ${pattern}：\n${errors.join('\n')}`);
  has(/^a\.kitan:2 .*說名.*說明/);
  has(/^a\.kitan:3 .*地囹.*地圖/);
  has(/^a\.kitan:5 .*沒有叫「錯」的參數/);
  has(/^a\.kitan:6 .*難渡.*難度/);
  has(/^a\.kitan:7 .*難肚.*難度/);
  has(/^a\.kitan:8 .*標了 \[面板:底\]/);
  has(/^layouts\/default\.html:2 .*背苞/);
  has(/^layouts\/default\.html:3 .*地囹.*地圖/);
  has(/面板「背包」要放在「底」，但沒有這一區/);
  assert.ok(!errors.some((one) => /@back/.test(one)));
});

test('check：亂走會走進視窗、按面板、換設定；關不掉的視窗會說卡住', async () => {
  const good = await check(await project({
    'game.js': 'export default { id: "t", settings: { 難度: { options: ["輕鬆", "普通"], start: "普通" } } };',
    'a.kitan': ':: 起\n開頭\n@if setting("難度") === "輕鬆"\n+ 捷徑 -> 只有輕鬆\n@end\n+ 開 -> @dialog 地圖\n\n:: 只有輕鬆\n好\n+ 回 -> 起\n\n:: 地圖\n圖\n+ 去 -> 終\n\n:: 終 [結局]\n完\n\n:: 欄 [面板:左]\n{+ 按}\n+ 按\n  @set $按 += 1\n  @if $按 > 1\n  -> 密室\n  @end\n\n:: 密室\n到了\n+ 回 -> 起\n\n:: 說明\n字\n\n:: 二 [頁尾]\n[[字??說明]]',
  }), { runs: 40, steps: 60 });
  assert.deepEqual([good.errors, good.stats.visited, good.stats.passages], [[], 6, 6], good.notes.join('\n'));
  const stuck = await check(await project({ 'a.kitan': ':: 起\n開頭\n+ 開\n  @dialog 窗 close=false\n+ 再\n\n:: 窗\n出不去' }), quick);
  assert.match(stuck.errors.join('\n'), /a\.kitan:7 .*視窗「窗」關不掉（close=false），裡面也沒有可以選的事/);
});

test('段落地圖：斷掉的連結、沒有出路、沒人連過去的都標出來，元件和側欄不算', async () => {
  const { passages } = await readStory(await project({
    'a.kitan': ':: 起\n[[走->二]] [[斷->不見了]] [[圖->@dialog 圖集]] [[設->@dialog settings]]\n@小物\n+ 三 -> 三\n\n:: 二\n[[回去->@return]]\n\n:: 三\n沒路了\n\n:: 孤兒\n+ 回 -> 起\n\n:: 程式用\n+ 回 -> 起\n\n:: 小物 [元件]\n字\n\n:: 終 [結局]\n完\n\n:: 說明 \n字\n\n:: 尾 [頁尾]\n[[?->起]][[字??說明]]'.replace('[[?->起]]', ''),
  }));
  const map = mapOf(passages, { start: '起', scripted: ['圖集'], known: (name) => name === '程式用' });
  const trouble = Object.fromEntries(map.nodes.filter((one) => one.trouble.length).map((one) => [one.name, one.trouble.join('；')]));
  assert.deepEqual(trouble, { 不見了: '連到不存在的段落', 三: '走進來就沒有出路（結局請標 [結局]）', 孤兒: '沒有任何地方連到這裡' });
  assert.deepEqual(map.edges.filter((one) => one.from === '起').map(({ to, kind }) => `${kind} ${to}`), ['go 二', 'go 不見了', 'go 三', 'include 小物']);
  const { spot } = arrange(map);
  assert.equal(spot.size, map.nodes.length);
  assert.equal(new Set([...spot.values()].map(({ x, y }) => `${x},${y}`)).size, spot.size, '有兩格疊在一起');
  assert.ok(spot.get('二').x > spot.get('起').x);
});

// ---- 審查找到的錯 ----

const SHOP = { actions: { 賣: { label: '賣東西', where: ['商店'], run() {} } } };

test('審查：有頁首、頁尾時，行動的 where 還是看目前的段落', () => {
  for (const tag of ['頁首', '頁尾']) assert.deepEqual(labels(boot(`:: 商店\n歡迎\n\n:: 邊 [${tag}]\n一行`, SHOP)), ['賣東西']);
});

test('審查：頁尾用了同名的 _變數，正文的選項不受影響；頁首給的正文看得到', () => {
  const body = '@if _房 == "密室"\n+ 搜\n  找到\n@end';
  const tail = boot(`:: 起\n@set _房 = "密室"\n${body}\n\n:: 底 [頁尾]\n@set _房 = "尾"\n在{_房}`);
  assert.deepEqual([labels(tail), main(tail)], [['搜'], '在尾']);
  assert.deepEqual(labels(boot(`:: 起\n${body}\n\n:: 頂 [頁首]\n@set _房 = "密室"\n一行`)), ['搜']);
});

test('審查：-> @close 有代價或只能選一次，就真的扣、真的記住', () => {
  const E = boot(':: 起\n字\n@dialog 店\n\n:: 店\n店裡\n* 買 -> @close\n  @cost $錢 -10\n+ 走 -> @close', { state: { 錢: 15 } });
  const turn = E.S._turn;
  pick(E, '走', top(E).key);
  assert.deepEqual([E.S._turn, E.S.錢, E.S._dialogs.length], [turn, 15, 0]); // 只是關掉，不算一步
  E.open('店');
  pick(E, '買', top(E).key);
  assert.deepEqual([E.S.錢, E.S._dialogs.length], [5, 0]);
  E.open('店');
  assert.deepEqual(labels(E, top(E).key), ['走']);
  fails(':: 起\n+ 退 -> @back\n  @cost $錢 -1', /@cost 扣掉的也會退回來/);
});

test('審查：只能顯示的地方不能重來、放音效、做動作', () => {
  for (const line of ['@restart', '@sfx 門.mp3', '@effect shake']) {
    assert.throws(() => boot(`:: 起\n字\n\n:: 板 [面板:左]\n@include 雜\n\n:: 雜\n${line}`).view('板'), /不能寫在面板、提示框和 @live 裡/);
  }
});

test('審查：版面用 data-passage 指名的段落，輸入框也會補上起始值', () => {
  const layouts = { default: '<aside data-passage="控"></aside><main data-region="center"></main>' };
  assert.equal(boot(':: 起\n字\n\n:: 控\n{select $難度 普通 困難}', { state: { 難度: '' }, layouts }).S.難度, '普通');
});

test('審查：不信任的存檔一律清洗；引擎自己的欄位少了會補', () => {
  const E = boot(':: 起\n字\n+ 走 -> 二\n\n:: 二\n到了', { state: { 自介: '', 鑰匙: 1 } });
  const saves = new Saves(E, { backend: memoryBackend() });
  const save = saves.pack();
  save.state.自介 = '好<img src=x onerror=alert(1)>';
  saves.apply(save);
  assert.ok(!E.S.自介.includes('onerror'));
  const broken = JSON.parse(saves.export());
  const inner = ['_local', '_timers', '_visits', '_once', '_turn'];
  for (const key of [...inner, '鑰匙']) delete broken.state[key];
  broken.gone = [...inner, '鑰匙'].map((key) => [key]);
  saves.import(JSON.stringify(broken));
  assert.equal('鑰匙' in E.S, false); // 玩家用掉的不補
  assert.equal(E.go('二'), true);
});

test('審查：改版後拿掉的視窗，它的計時和 _變數 也一起收掉', () => {
  const story = ':: 起\n字\n@dialog 燈\n\n:: 燈\n@set _亮 = 1\n@every 1s\n  @set $數 += 1\n@end\n燈';
  const E = boot(story, { state: { 數: 0 } });
  assert.equal(E.S._timers.length, 1);
  const F = boot(':: 起\n字', { state: { 數: 0 } });
  new Saves(F, { backend: memoryBackend() }).apply(new Saves(E, { backend: memoryBackend() }).pack());
  assert.deepEqual([F.S._dialogs.length, F.S._timers.length, Object.keys(F.S._local)], [0, 0, []]);
});

test('審查：壞掉的設定紀錄不會出事；只寫 on、off 就是開關', () => {
  const E = boot(':: 起\n字', { settings: { 血: { on: '有', off: '無', start: '無' }, 標題: { type: 'header' } } });
  assert.equal(E.settings.rules.get('血').type, 'toggle');
  for (const text of ['[1]', '"字"', 'null', '{"__proto__":{"髒":1},"血":"有"}']) E.settings.attach({ get: () => text, set() {} });
  assert.deepEqual([E.settings.get('血'), E.settings.values.髒, {}.髒], ['有', undefined, undefined]);
});

test('審查：步數擠滿時，計時器不會弄亂歷史；讀檔失敗連「往前」都留著', () => {
  const E = boot(':: 起\n@every 1s\n  滴\n@end\n+ 等\n  好', { undo: 2 });
  pick(E, '等');
  pick(E, '等');
  const before = E.history().map((one) => one.turn);
  E.tick(E.S._timers[0].id);
  assert.deepEqual(E.history().map((one) => one.turn), before);
  const saves = new Saves(E, { backend: memoryBackend() });
  const save = saves.pack();
  E.back();
  E.on('load', () => {
    throw new Error('外掛壞了');
  });
  assert.throws(() => saves.apply(save), /外掛壞了/);
  assert.equal(E.canForward, true);
});

test('審查：連續模式走回同一段，上一次印的按鈕和連結不算數', () => {
  const E = boot(':: 起\n{+ 拿} [[走->二]]\n+ 拿\n  拿了\n\n:: 二\n[[回->起]]', { flow: 'log' });
  E.go('二');
  E.go('起');
  assert.equal(E.S._log.length, 3);
  assert.equal(visibleText(E).html.match(/data-hole/g).length, 1);
});

test('審查：元件自己有叫 title、class 的參數，@dialog 也給得到', () => {
  const E = boot(':: 起\n字\n@dialog 書 title=航海\n\n:: 書 [元件]\n@args _title\n《{_title}》');
  assert.deepEqual([inTop(E), top(E).title], ['《航海》', '航海']);
});

test('審查：開發伺服器只認本機的名字', () => {
  for (const host of ['localhost:5173', '127.0.0.1:80', '[::1]:5173', 'game.localhost']) assert.ok(isLocal(host), host);
  for (const host of [undefined, 'evil.example:5173', 'localhost.evil.example', '127.0.0.1.evil.example']) assert.ok(!isLocal(host), String(host));
});

test('審查：check 會跑到自己寫的 settings、saves 視窗', async () => {
  const run = async (story) => {
    const root = await mkdtemp(path.join(tmpdir(), 'kitan-own-'));
    made.push(root);
    await mkdir(path.join(root, 'story'));
    await writeFile(path.join(root, 'game.js'), 'export default {};');
    await writeFile(path.join(root, 'story', 'a.kitan'), story);
    return check(await openProject(root), quick);
  };
  const good = await run(':: 起\n字\n+ 等 -> 起\n\n:: settings\n{#setting size}\n+ 好了 -> @close');
  assert.deepEqual([good.errors, good.notes], [[], []]);
  const bad = await run(':: 起\n字\n+ 等 -> 起\n\n:: settings\n@set $改 = 1\n字');
  assert.equal(bad.errors.length, 1, bad.errors.join('\n'));
});
