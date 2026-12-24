/** 0.0.8：0.1.0 驗收時找到的錯，每一個都有一條會抓到它的測試。要在畫面上看的在 test/browser/checks-fixes.js。 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Engine, Saves, compile, memoryBackend, compileNow } from '../src/core/index.js';
import { visibleText } from '../src/core/output.js';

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
const reload = (E, story, def = {}) => {
  const other = new Engine({ id: 't', story, ...def });
  other.start(99);
  new Saves(other, { backend: memoryBackend() }).import(new Saves(E, { backend: memoryBackend() }).export(), { trusted: true });
  return other;
};
const open = (E, nth = 0) => E.reveal([...text(E).matchAll(/data-reveal="([^"]+)"/g)][nth][1]);

// 1 壞掉的模組 --------------------------------------------------------------

test('模組的設定、時鐘、數值寫壞了：只跳過它自己，裝到一半的也拿掉', () => {
  const bad = {
    設定: { settings: { q: { type: 'weird' } } },
    時鐘: { clock: { start: '7am' } },
    數值: { stats: { 體力: { start: '很多' } } },
    一半: { npcs: { 鬼: { name: '鬼' } }, state: { 垃圾: 1 }, helpers: { 甲: () => 1 }, data: { 表: { 壞: 1 } }, story: ':: 起\n被蓋掉了\n:: 多的\n不該在', audio: { tracks: { 雜音: 'x.mp3' }, fade: 9 }, on: { enter: () => assert.fail('不該被叫到') }, settings: { r: { min: 5, max: 1 } } },
  };
  for (const [name, part] of Object.entries(bad)) {
    const good = { id: 'g', name: '好的', parts: [{ stats: { 體力: { max: 50 } }, state: { 好: 1 } }] };
    const E = boot(':: 起\n原本\n+ 走', { stats: { 體力: { start: 9, min: 0, max: 100 } }, data: { 表: { 好: 1 } } }, { mods: [{ id: 'b', name, parts: [part] }, good] });
    assert.deepEqual(E.broken.map(({ mod }) => mod.name), [name]);
    assert.deepEqual([labels(E), E.S.體力, E.schema.體力.max, E.S.好, '垃圾' in E.S], [['走'], 9, 50, 1, false], name);
    assert.deepEqual([[...E.passages.keys()], E.npcs.size, E.fn.甲, Object.keys(E.data.表), E.audio.tracks.size, E.audio.fade], [['起'], 0, undefined, ['好'], 0, 0.9], name);
    assert.match(text(E), /原本/);
  }
});

// 2 迴圈裡的一次性選項 -------------------------------------------------------

test('@for 裡的 * 選項認的是哪一樣東西，不是第幾個', () => {
  const E = boot(':: 起\n@set $貨 = ["刀", "弓", "盾"]\n-> 店\n:: 店\n@for _x of $貨\n* 買{_x}\n  @do $貨.splice($貨.indexOf(_x), 1)\n  -> 店\n@end\n+ 進貨\n  @do $貨.unshift("刀")\n  -> 店');
  assert.deepEqual(labels(E), ['買刀', '買弓', '買盾', '進貨']);
  pick(E, '買刀');
  assert.deepEqual(labels(E), ['買弓', '買盾', '進貨']);
  pick(E, '買盾');
  assert.deepEqual(labels(E), ['買弓', '進貨']);
  pick(E, '進貨');
  assert.deepEqual(labels(E), ['買弓', '進貨']); // 刀買過了，再進貨也不會出現
});

test('@for 裡的 * 選項：物件看 id 或名字，一樣的東西各算各的，巢狀也行', () => {
  const E = boot(':: 起\n@for _人 of $人們\n@for _話 of _人.話\n* 問{_人.名}{_話}\n@end\n@end\n@for _x of ["豆", "豆"]\n* 吃{_x}\n@end\n+ 換順序\n  @do $人們.reverse()', { state: { 人們: [{ 名: '顏', 話: ['一', '二'] }, { 名: '林', 話: ['一'] }] } });
  pick(E, '問顏一');
  pick(E, '吃豆');
  assert.deepEqual(labels(E), ['問顏二', '問林一', '吃豆', '換順序']);
  pick(E, '換順序');
  assert.deepEqual(labels(E), ['問林一', '問顏二', '吃豆', '換順序']);
});

// 3 迴圈裡設的 _變數 ---------------------------------------------------------

test('@for 裡 @set _變數，選項、連結、{reveal} 用的都是自己那一圈的值', () => {
  const story = ':: 起\n@for _x of [1, 2, 3]\n@set _y = _x * 10\n@set _話 = "第" + _x\n+ 拿{_y}\n  @need _y < 30 :: {_y}太重\n  @hint {_話}\n  @cost $錢 -_y\n  @set $拿 = _y\n  拿了{_y}。\n[[走{_y}->末][$走 = _y]] {reveal 看{_y}}看到{_y}和{_x}{/reveal}\n@end\n:: 末\n{$走}';
  const def = { state: { 錢: 100, 拿: 0, 走: 0 } };
  const E = boot(story, def);
  assert.deepEqual(E.menu().map(({ label, hint, locked }) => [label, hint, locked]), [['拿10', '第1', null], ['拿20', '第2', null], ['拿30', '第3', ['30太重']]]);
  pick(E, '拿10');
  assert.deepEqual([E.S.拿, E.S.錢], [10, 90]);
  open(E, 1);
  assert.match(text(E), /看到20和2/);
  const F = reload(E, story, def);
  pick(F, '拿20');
  assert.deepEqual([F.S.拿, F.S.錢], [20, 70]);
  open(F, 0);
  assert.match(text(F), /看到10和1/);
  F.choose([...text(F).matchAll(/data-act="([^"]+)"/g)][1][1].replace(/&quot;/g, '"').replace(/&gt;/g, '>'));
  assert.deepEqual([F.S._passage, F.S.走], ['末', 20]);
});

test('留下來的值不會跟著 @include 跑，也看得到外面後來改的東西', () => {
  const E = boot(':: 起\n@set _總 = 0\n@for _x of [1, 2]\n@set _y = _x\n+ 加{_y}\n  @set _總 = _總 + _y\n  @set $總 = _總\n@end', { state: { 總: 0 } });
  pick(E, '加1');
  pick(E, '加2');
  assert.equal(E.S.總, 3);
});

// 4 沒有規則的 @cost ---------------------------------------------------------

test('沒有替數值寫規則，@cost 也不會扣成負的', () => {
  const E = boot(':: 起\n@set $錢 = 5\n+ 買\n  @cost $錢 -10\n+ 糖\n  @cost $錢 -5');
  assert.deepEqual(E.menu().map(({ label, locked }) => [label, locked]), [['買', ['錢不夠，需要 10，現在 5']], ['糖', null]]);
  assert.equal(pick(E, '買'), false);
  pick(E, '糖');
  assert.equal(E.S.錢, 0);
  assert.equal(E.menu()[1].locked.length, 1);
  // 寫了規則但沒有下限，就是准它欠
  const F = boot(':: 起\n+ 借\n  @cost $錢 -10', { stats: { 錢: { start: 5 } } });
  pick(F, '借');
  assert.equal(F.S.錢, -5);
});

// 5 Enter 不能繞過 @need ------------------------------------------------------

test('輸入框按 Enter：有選項通往那一段就等於按它', () => {
  const E = boot(':: 起\n{input $名 enter=末}\n+ 確定 -> 末\n  @need $名 != "" :: 先寫名字\n  @cost $錢 -1\n:: 末\n完\n+ 再來 -> 起', { state: { 名: '', 錢: 3 } });
  const heard = [];
  E.on('refused', ({ reasons }) => heard.push(...reasons));
  assert.equal(E.submit('末'), false);
  assert.deepEqual([E.S._passage, heard], ['起', ['先寫名字']]);
  E.put({ to: ['S', '名'], kind: 'input' }, '顏');
  E.submit('末');
  assert.deepEqual([E.S._passage, E.S.錢], ['末', 2]);
  E.submit('起'); // 同一段裡沒有這種選項時就直接過去
  assert.equal(E.S._passage, '起');
  const F = boot(':: 起\n{input $名 enter=末}\n:: 末\n完');
  F.submit('末');
  assert.equal(F.S._passage, '末');
});

// 6、7 回上一步 ---------------------------------------------------------------

test('接回進度之後，畫面會知道又可以回上一步了', () => {
  const story = ':: 起\n+ 走 -> 末\n:: 末\n完';
  const E = boot(story);
  pick(E, '走');
  const kept = new Saves(E, { backend: memoryBackend() }).keep();
  const F = new Engine({ id: 't', story });
  let can = null;
  F.store.effect(() => void (can = F.canBack));
  F.store.flush();
  assert.equal(can, false);
  new Saves(F, { backend: memoryBackend() }).resume(kept);
  F.store.flush();
  assert.equal(can, true);
});

test('倒數完換了段落，回上一步是倒數還沒開始的樣子', () => {
  const story = ':: 門\n+ 進去 -> 房\n:: 房\n@set $秒 = 3\n@every 1s\n@set $秒 -= 1\n@if $秒 <= 0\n-> 末\n@end\n@end\n+ 拿 -> 桌\n:: 桌\n桌\n:: 末\n來不及了';
  for (const undo of [100, 1]) {
    const E = boot(story, { undo });
    pick(E, '進去');
    const run = () => {
      const { id } = E.S._timers[0];
      for (let i = 0; i < 3; i++) E.tick(id);
    };
    run();
    assert.deepEqual([E.S._passage, E.S.秒], ['末', 0]);
    E.back();
    assert.deepEqual([E.S._passage, E.S.秒, E.S._timers.length], ['房', 3, 1], `undo ${undo}`);
    E.forward();
    assert.deepEqual([E.S._passage, E.S.秒], ['末', 0]);
    E.back();
    run();
    assert.equal(E.S._passage, '末');
    E.back();
    assert.equal(E.S.秒, 3);
    if (undo > 1) {
      E.back();
      assert.equal(E.S._passage, '門');
    }
  }
});

test('倒數途中自己走掉、存過檔、一開場就倒數，回上一步都對', () => {
  const E = boot(':: 房\n@set $秒 = 3\n@every 1s\n@set $秒 -= 1\n@if $秒 <= 0\n-> 末\n@end\n@end\n+ 拿 -> 桌\n:: 桌\n桌\n:: 末\n來不及了');
  const tick = (n) => { for (let i = 0; i < n; i++) E.tick(E.S._timers[0].id); };
  tick(1);
  pick(E, '拿');
  E.back();
  assert.deepEqual([E.S._passage, E.S.秒], ['房', 2]);
  new Saves(E, { backend: memoryBackend() }).keep(); // 重新整理前會這樣把每一步走一遍
  tick(2);
  assert.equal(E.S._passage, '末');
  E.back();
  assert.deepEqual([E.S._passage, E.S.秒, E.canBack], ['房', 3, false]);
});

// 10 {reveal} ----------------------------------------------------------------

test('{reveal} 的內容點開才算', () => {
  const story = ':: 起\n{reveal 開箱}{$錢} 元，{num($錢 * 2)}{if $錢 > 5}，很多{/if}{/reveal}\n+ 賺\n  @set $錢 = 9';
  const def = { state: { 錢: 1 }, tags: { 記: (o) => void (o.E.S.錢 += 100) } };
  const E = boot(story, def);
  assert.ok(!text(E).includes('1 元'));
  pick(E, '賺');
  assert.equal(open(E), true);
  assert.match(text(E), /9 元，18，很多/);
  assert.match(text(reload(E, story, def)), /9 元/);
  E.back();
  assert.match(text(E), /class="m-reveal"/);
  // 裡面的指令也是點了才做，回上一步一起退
  const F = boot(':: 起\n+ 等\n{reveal 摸}{#記}有東西{/reveal}', def);
  assert.equal(F.S.錢, 1);
  pick(F, '等');
  open(F);
  assert.equal(F.S.錢, 101);
  F.back();
  assert.equal(F.S.錢, 1);
});

test('{reveal} 裡的選項按鈕、巢狀、壞掉的程式', () => {
  const E = boot(':: 起\n{reveal 一}甲{reveal 二}乙{+ 買}{/reveal}{/reveal}\n+ 買\n  @set $買 = true');
  assert.equal(E.menu()[0].placed, true); // 還沒點開時不會跑到選項區
  open(E);
  assert.match(text(E), /甲/);
  assert.ok(!text(E).includes('乙'));
  open(E);
  assert.match(text(E), /乙<span class="m-hole"/);
  const heard = [];
  const F = boot(':: 起\n{reveal 一}{fn.壞()}{/reveal}', { helpers: { 壞: () => { throw new Error('壞了'); } }, on: { error: ({ where }) => void heard.push(where) } });
  assert.equal(open(F), false);
  assert.deepEqual([heard.length, /m-revealed/.test(text(F))], [1, false]);
  assert.match(heard[0], /:2/);
});

// 11 聲音 --------------------------------------------------------------------

const audio = { tracks: { 海浪: '海浪.mp3', 雨: { src: '雨.mp3', loop: true } }, groups: { 環境: ['海浪', '雨'] }, lists: { 旅店: ['海浪', '雨'] } };
const assets = { '海浪.mp3': 'a', '雨.mp3': 'b' };

test('還沒播就先調的音量、循環、靜音，播的時候算數；停掉再播也還在', () => {
  const E = boot(':: 起\n+ 等', { audio, assets });
  const say = (line, named = {}) => E.act(() => E.directives.get(line.split(' ')[0]).call(E, null, line.split(' ').slice(1), named));
  const info = (key) => (({ volume, loop, muted }) => [volume, loop, muted])(E.audio.info(key));
  say('audio 海浪 loop', { volume: 0.3 });
  assert.equal(E.audio.info('海浪'), null);
  say('audio 海浪 play');
  assert.deepEqual(info('海浪'), [0.3, true, false]);
  say('audio 海浪 mute');
  say('audio 海浪 stop');
  say('audio 海浪 play');
  assert.deepEqual(info('海浪'), [0.3, true, true]);
  say('audio :環境', { volume: 0.5 });
  say('audio 雨 play');
  assert.deepEqual([info('海浪')[0], info('雨')[0]], [0.5, 0.5]);
  say('playlist 旅店 mute', { volume: 0.2 });
  say('playlist 旅店 play');
  assert.deepEqual([E.audio.info('清單:旅店').volume, E.audio.info('清單:旅店').muted], [0.2, true]);
});

test('unload 正在播的會停', () => {
  const E = boot(':: 起\n+ 等', { audio, assets });
  const gone = [];
  E.audio.driver = { info: () => ({}), load() {}, unload: (name) => gone.push(name) };
  E.audio.run('海浪', 'play loop');
  E.audio.run('海浪', 'unload');
  assert.deepEqual([E.audio.info('海浪'), gone], [null, ['海浪']]);
  E.audio.run('雨', 'play');
  E.audio.unload('雨');
  assert.equal(E.audio.info('雨'), null);
});

// 12 {select} ----------------------------------------------------------------

test('{select} 的選項：名字可以有空白，照寫的順序；清單可以是 Map、Set', () => {
  const spec = (line, def = {}) => {
    const E = boot(`:: 起\n${line}`, def);
    const [, json] = /data-input="([^"]*)"/.exec(text(E));
    return [JSON.parse(json.replace(/&quot;/g, '"')).list, E.S.x];
  };
  assert.deepEqual(spec('{select $x "First Class"=1 Eco=2 class=big}'), [[['First Class', 1], ['Eco', 2]], 1]);
  assert.deepEqual(spec("{cycle $x 甲 乙=2 '丙 丁'}"), [[['甲', '甲'], ['乙', 2], ['丙 丁', '丙 丁']], '甲']);
  assert.deepEqual(spec('{select $x of fn.表()}', { helpers: { 表: () => new Map([['二', 2], ['一', 1]]) } }), [[['二', 2], ['一', 1]], 2]);
  assert.deepEqual(spec('{select $x of fn.表()}', { helpers: { 表: () => new Set(['a', 'b']) } }), [[['a', 'a'], ['b', 'b']], 'a']);
  assert.match(compile(':: 起\n{select $x 2=甲 required}').code, /"2","甲"|\[null,"2=甲"\]/);
});

test('@quiet 的選項選了不留回音；不能亂放', () => {
  const E = boot(':: a\n店\n+ 買\n  @quiet\n  @set $錢 -= 1\n+ 賣\n  @set $錢 += 1', { state: { 錢: 5 } });
  pick(E, '買');
  assert.deepEqual([E.S.錢, E.S._log.length, E.store.steps], [4, 1, 1]);
  pick(E, '賣');
  assert.equal(E.S._log.at(-1).label, '賣');
  assert.throws(() => boot(':: a\n@quiet'), /只能寫在選項底下/);
});

test('打開視窗看看又關掉、選項只是打開存檔視窗，都不多算一步', () => {
  const story = ':: a\n字\n+ 看信\n  @dialog 信\n+ 存檔\n  @dialog saves\n* 只看一次\n  @dialog saves\n+ 帳本\n  @dialog 帳本\n+ 地圖\n  @dialog 地圖\n:: 信\n信\n:: 帳本\n@set $看過 = true\n帳\n:: 地圖\n圖\n+ 看信 -> @dialog 信';
  const E = boot(story, { state: { 看過: false } });
  const asked = [];
  E.on('dialog', ({ name }) => asked.push(name));
  pick(E, '看信');
  assert.deepEqual([E.S._dialogs.length, E.store.steps], [1, 1]);
  E.close();
  assert.deepEqual([E.S._dialogs.length, E.store.steps, E.S._log.length, E.canForward], [0, 0, 1, false]);
  pick(E, '存檔');
  assert.deepEqual([asked, E.store.steps, E.S._turn], [['saves'], 0, 1]);
  pick(E, '只看一次');
  assert.deepEqual([asked.length, E.store.steps], [2, 1], '一次性的用掉了，要算一步');
  E.back();
  pick(E, '帳本');
  E.close();
  assert.deepEqual([E.S.看過, E.store.steps], [true, 1], '視窗裡改過東西就要算');
  E.back();
  pick(E, '地圖');
  E.choose(E.menu(E.S._dialogs[0].key)[0].id, E.S._dialogs[0].key);
  E.close();
  E.close();
  assert.deepEqual([E.S._dialogs.length, E.store.steps], [0, 2], '疊兩層的照舊，不會把外面那層又變回來');
});

test('某一步出錯還原之後，不能「往前一步」走進那個壞掉的一步', () => {
  const E = boot(':: a\n字\n+ 好\n  @set $錢 = 6\n+ 壞\n  @set $錢 = 99\n  @js throw new Error("壞了")', { state: { 錢: 5 } });
  E.on('error', () => {});
  pick(E, '壞');
  assert.deepEqual([E.S.錢, E.canForward, E.forward()], [5, false, false]);
  pick(E, '好');
  E.back();
  pick(E, '壞');
  assert.deepEqual([E.S.錢, E.canForward, E.forward(), E.S.錢], [5, true, true, 6], '原本可以往前的還在');
});

test('內文裡可以寫 <style>，大括號不會被當成變數', () => {
  const html = boot(':: a\n<svg viewBox="0 0 9 9">\n<style>\n.甲 { fill: red; }\n* > #b { content: "$x"; }\n@media (width > 1px) { .c { top: 0 } }\n</style>\n<rect class="{$類}"/>\n</svg>', { state: { 類: '甲' } }).S._log[0].html;
  assert.match(html, /\.甲 \{ fill: red; \} \* > #b \{ content: "\$x"; \} @media \(width > 1px\) \{ \.c \{ top: 0 \} \} <\/style>/);
  assert.match(html, /<rect class="甲"\/>/);
  assert.throws(() => boot(':: a\n<style>\n.a {}'), /沒有 <\/style>/);
});

test('聲音的路徑前面多寫 assets/ 也認得，跟圖片一樣', () => {
  const E = boot(':: a\n@audio assets/雨.mp3 play loop\n@bgm assets/歌.mp3', { assets: { '雨.mp3': 'x', '歌.mp3': 'y' } });
  assert.deepEqual(E.audio.wanted().map(({ name }) => name).sort(), ['歌.mp3', '雨.mp3'].sort());
});

test('lookup 第三個是要拿哪一欄，第四個是看哪一欄找', () => {
  const data = { 商品: [{ 名: '繩子', 價: 12 }, { 名: '刀', 價: 30 }], 設定: { 甲: { 值: 1 } } };
  const { H } = boot(':: a\n一', { data });
  assert.deepEqual([H.lookup(data.商品, '刀', '價'), H.lookup(data.商品, 12, '名', '價'), H.lookup(data.設定, '甲', '值'), H.lookup(data.商品, 30, undefined, '價').名], [30, '繩子', 1, '刀']);
  assert.throws(() => H.lookup(data.商品, '刀', '價錢'), /找不到欄位「價錢」/);
});

/** docs/recipes.md 的範例照抄就要能玩。 */
const recipe = (title) => {
  const part = readFileSync(new URL('../docs/recipes.md', import.meta.url), 'utf8').split(/^## /m).find((one) => one.startsWith(title));
  return /```\n([\s\S]*?)```/.exec(part)[1];
};

test('範例：原地更新的商店', () => {
  const E = boot(recipe('買東西'), { start: '雜貨店' });
  const text = () => visibleText(E).html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text(), /40.*繩子 12 元，剩 2.*包包：空的/);
  pick(E, '買火把');
  assert.match(text(), /35.*火把 5 元，剩 0.*包包：火把/);
  assert.deepEqual([E.S._log.length, E.menu().map(({ label }) => label)], [1, ['買繩子', '離開']]);
  E.back();
  assert.match(text(), /40.*火把 5 元，剩 1/);
});

test('範例：看得到倒數的限時選擇', () => {
  const E = boot(recipe('看得到倒數'));
  const text = () => visibleText(E).html;
  assert.match(text(), /還有 5 秒[\s\S]*value="5"/);
  E.tick(E.S._timers[0].id);
  assert.match(text(), /還有 4 秒[\s\S]*value="4"/);
  pick(E, '跳窗');
  assert.deepEqual([E.S._passage, E.S._timers.length], ['屋頂', 0]);
  E.back();
  for (let i = 0; i < 4; i++) E.tick(E.S._timers[0].id);
  assert.equal(E.S._passage, '被抓');
  E.back();
  assert.deepEqual([E.S._passage, E.S.剩], ['追兵', 5]);
});

// ———— 示範遊戲「別掛」 ————

const 別掛 = async () => {
  const at = (name) => new URL(`../examples/hold-the-line/${name}`, import.meta.url);
  const story = readdirSync(at('story')).sort().map((file) => compileNow(readFileSync(at(`story/${file}`), 'utf8').replace(/^ *@(audio|sfx|ambient) .*$/gm, ''), file));
  // game.js 要打包才跑得動（字型、WebGL），這裡只要起始值和規則
  const code = readFileSync(at('game.js'), 'utf8').replace(/^import .*$/gm, '').replace('export default defineGame(', 'return (');
  const { panels: _, choice: __, ...game } = new Function(code)();
  return (labels) => {
    const E = new Engine({ ...game, id: 'hold' }, { plugins: [{ story }] });
    E.on('error', ({ error }) => { throw error; });
    E.start(1);
    for (const label of ['坐下來', ...labels, '放下耳機，等天亮']) pick(E, label);
    return [E.S._passage, [...E.S.回來].sort().join(''), E.S.電];
  };
};
const 牆 = ['一號線', '家裡有沒有進水？', '那是什麼聲音？'];

test('示範「別掛」：兩種路都能三個人全救到，走錯順序就不行', async () => {
  const play = await 別掛();
  // 車去山腳，點亮燈塔，讓爸爸去接
  const 燈 = ['把電分給燈塔', '回總機'], 接 = ['把兩條線接在一起', '二號和三號', '回總機'];
  const 前 = [...牆, '請她先別掛', '叫消防車', '去山腳最後一間', '回總機', '二號線', '你看得到什麼？', '請他先別掛', '三號線', '請他先別掛'];
  assert.deepEqual(play([...前, ...燈, ...接]).slice(0, 2), ['三個人', '坤禾霞']);
  assert.deepEqual(play([...前, ...接, ...燈]).slice(0, 2), ['三個人', '坤禾霞'], '先衝過去，燈來得及亮也行');
  assert.deepEqual(play([...前, ...接]).slice(0, 2), ['一個人', '霞'], '沒有燈就衝過去，兩個都回不來');
  // 叫她自己走，她認出聲音，車去舊港
  const 她 = [...牆, '你講電話好熟練', '請她先別掛', '三號線', '你聽到什麼？', '請他先別掛', '把兩條線接在一起', '一號和三號', '回總機', '叫消防車', '去舊港堤防', '回總機', '二號線', '你看得到什麼？', '請他先別掛', '把兩條線接在一起', '一號和二號', '回總機'];
  assert.deepEqual(play([...她, '一號線', '叫她掛掉電話，現在就走', '回總機']).slice(0, 2), ['三個人', '坤禾霞']);
  assert.deepEqual(play([]), ['沒有接', '', 40]);
});

test('示範「別掛」：電剩十二分鐘，山腳那條線就斷了；她走了以後不能再叫車去', async () => {
  const play = await 別掛();
  const 拖 = Array.from({ length: 23 }, () => ['二號線', '請他先別掛']).flat();
  assert.throws(() => play([...牆, '請她先別掛', ...拖, '一號線']), /一號線/);
  assert.throws(() => play([...牆, '你講電話好熟練', '叫她掛掉電話，現在就走', '回總機', '叫消防車']), /叫消防車/);
});
