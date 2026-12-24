import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, Saves, memoryBackend, compile } from '../src/core/index.js';

const boot = (story, def = {}) => {
  const E = new Engine({ id: 't', story, ...def });
  E.start(1);
  return E;
};
const text = (E) => E.S._log.map((entry) => entry.html).join('\n');
const pick = (E, label) => {
  const choice = E.menu().find((item) => item.label === label);
  assert.ok(choice, `沒有「${label}」，只有：${E.menu().map((item) => item.label).join('、')}`);
  return E.choose(choice.id);
};

// ---- 語言 ----

test('表達式：$狀態、_暫存、字串與屬性不會被誤改', () => {
  const E = boot(':: a\n@js _x = 2; _o = { $k: 1, _y: "$n" };\n{$n + _x} {"$n"} {_o._y} {_o.$k} {`v${$n}`} {$人.名字}', { state: { n: 3, 人: { 名字: '岑' } } });
  assert.equal(text(E), '<p>5 $n $n 1 v3 岑</p>');
});

test('數值輸出一律跳脫，{html:} 才會放行', () => {
  const E = boot(':: a\n{$n}\n\n{html: $n}', { state: { n: '<img onerror=x>' } });
  assert.equal(text(E), '<p>&lt;img onerror=x&gt;</p><p><img onerror=x></p>');
});

test('段落、換行、強調、HTML 與跳脫字元', () => {
  const E = boot(':: a\n第一行\n第二行\n\n**重**與*斜* 3 * 4\n\n<div class="x{1+1}">塊</div>\n\n\\{不是表達式\\}');
  assert.equal(text(E), '<p>第一行<br>第二行</p><p><strong>重</strong>與<em>斜</em> 3 * 4</p><div class="x2">塊</div><p>{不是表達式}</p>');
});

test('行內條件、區塊條件、迴圈', () => {
  const E = boot(':: a\n有{if $n > 2}很多{elseif $n > 0}一些{else}沒有{/if}。\n\n@for _x, _i of $list\n  @if _i > 0\n    {_i}:{_x}\n  @else\n    頭\n  @end\n@end', { state: { n: 1, list: ['a', 'b'] } });
  assert.equal(text(E), '<p>有一些。</p><p>頭</p><p>1:b</p>');
});

test('台詞會帶出 NPC 的名字', () => {
  const E = boot(':: a\n[yen 微笑] 你好。\n[路人] 借過。', { npcs: { yen: { name: '顏', color: '#abc' } } });
  assert.match(text(E), /--who:#abc.*顏.*微笑.*你好。/);
  assert.match(text(E), /路人/);
});

for (const [name, source, pattern] of [
  ['條件誤用 =', ':: a\n@if $n = 1\n@end', /s\.kitan:2 .*要比較請用 ==/],
  ['括號沒關', ':: a\n\n文字 {$n', /s\.kitan:3 .*沒有對應的 }/],
  ['語法錯誤', ':: a\n{$n +}', /s\.kitan:2 .*看不懂/],
  ['缺 @end', ':: a\n@if $n\n文字', /s\.kitan:2 .*沒有對應的 @end/],
  ['多出來的 @end', ':: a\n@end', /s\.kitan:2 .*多出來的 @end/],
  ['行內沒關', ':: a\n{if 1}x', /s\.kitan:2 .*沒有對應的 {\/if}/],
  ['選項裡的選項', ':: a\n+ 外\n  + 內', /s\.kitan:3 .*不能再放選項/],
  ['@need 沒寫原因', ':: a\n+ 外\n  @need $n', /s\.kitan:3 .*@need/],
]) {
  test(`編譯錯誤指到行號：${name}`, () => assert.throws(() => compile(source, 's.kitan'), pattern));
}

test('條件裡的 =>、<=、字串裡的 = 不會誤判', () => {
  compile(':: a\n@if $l.some(x => x >= 1) && $s !== "a=b" && $n <= 3\n@end');
});

// ---- 回合 ----

const SHOP = `
:: 店
@visit
{if visited() > 1}又來了。{else}第一次。{/if}
+ 買燈
  @cost 20m, $錢 -30
  @need $名聲 >= 1 :: 老闆還不認得你（名聲 {$名聲}）
  @js $包.push('燈')
  你買了一盞燈。
* 打招呼
  @set $名聲 += 1
  老闆點頭。
+ 出去 -> 街
:: 街
雨。
+ 回店裡 -> 店
`;
const SHOP_DEF = {
  clock: { start: '08:00' },
  stats: { 錢: { min: 0, start: 50 }, 名聲: { min: 0, max: 5 }, 體力: { min: 0, max: 100, start: 100, perHour: -6 } },
  state: { 包: [] },
  directives: { visit() {} },
};

test('選項：鎖住的原因、代價、一次性、時間', () => {
  const E = boot(SHOP, SHOP_DEF);
  let buy = E.menu()[0];
  assert.deepEqual(buy.locked, ['老闆還不認得你（名聲 0）']);
  assert.equal(E.choose(buy.id), false);
  pick(E, '打招呼');
  assert.ok(!E.menu().some((c) => c.label === '打招呼'));
  buy = E.menu()[0];
  assert.equal(buy.locked, null);
  assert.deepEqual(buy.costs, ['20 分', '錢 −30']);
  pick(E, '買燈');
  assert.equal(E.S.錢, 20);
  assert.equal(E.S.體力, 98);
  assert.equal(E.clock.text, '08:20');
  assert.deepEqual([...E.S.包], ['燈']);
  assert.match(E.menu()[0].locked[0], /錢不夠，需要 30，現在 20/);
});

test('翻頁後只留這一步的文字；造訪次數正確', () => {
  const E = boot(SHOP, SHOP_DEF);
  pick(E, '打招呼');
  assert.equal(E.S._log.length, 2);
  pick(E, '出去');
  assert.match(text(E), /雨。/);
  assert.doesNotMatch(text(E), /老闆點頭/);
  pick(E, '回店裡');
  assert.match(text(E), /又來了/);
});

test('回上一步完整還原，包括文字、時間與一次性選項', () => {
  const E = boot(SHOP, SHOP_DEF);
  const before = E.store.snapshot();
  pick(E, '打招呼');
  pick(E, '買燈');
  pick(E, '出去');
  assert.ok(E.back() && E.back() && E.back());
  assert.deepEqual(E.store.snapshot(), before);
  assert.equal(E.canBack, false);
});

test('中途出錯時整步作廢，而且說得出在哪一行', () => {
  const reports = [];
  const E = boot(':: a\n+ 炸\n  @set $n = 99\n  @js null.x', { state: { n: 1 }, on: { error: (r) => reports.push(r) } });
  const before = E.store.snapshot();
  assert.equal(pick(E, '炸'), false);
  assert.deepEqual(E.store.snapshot(), before);
  assert.match(reports[0].where, /:4（a）/);
});

test('互相跳轉的段落不會卡死', () => {
  assert.throws(() => boot(':: a\n-> b\n:: b\n-> a'), /連續跳轉超過/);
});

test('重算選單沒有副作用，亂數選項在同一步內固定', () => {
  const E = boot(':: a\n@for _i of 20\n  @if chance(50)\n    + 項{_i}\n      選了{_i}。\n  @end\n@end');
  const before = E.store.snapshot();
  const first = E.menu().map((c) => c.label);
  assert.ok(first.length > 2 && first.length < 18);
  for (let i = 0; i < 5; i++) assert.deepEqual(E.menu().map((c) => c.label), first);
  assert.deepEqual(E.store.snapshot(), before);
  pick(E, first[1]);
  assert.match(text(E), new RegExp(`選了${first[1].slice(1)}。`));
});

test('選項條件裡偷改狀態會被擋下', () => {
  const E = boot(':: a\n+ x\n  @need $n++ > 5 :: 不行', { state: { n: 0 }, on: { error() {} } });
  assert.throws(() => E.menu(), /只能讀不能寫/);
});

test('資料定義的行動依地點出現', () => {
  const E = boot(':: 大廳 [室內]\n嗨\n+ 走 -> 街\n:: 街\n雨', {
    state: { n: 0 },
    actions: {
      擦桌: { label: '擦桌子', where: '#x', run: () => {} },
      點燈: { label: '點燈', group: '當下', where: ['室內'], needs: [[(S) => S.n > 0, '沒有油']], run: (o) => o.w('<p>亮了</p>') },
    },
  });
  assert.deepEqual(E.menu().map((c) => [c.label, c.group, c.locked]), [['走', null, null], ['點燈', '當下', ['沒有油']]]);
  pick(E, '走');
  assert.equal(E.menu().length, 0);
});

test('NPC 依作息出現，@cast 可以臨時覆蓋', () => {
  const E = boot(':: a\n@scene 廳\n+ 等\n  @cost 2h\n+ 叫他\n  @cast yen spot=門 act=揮手 mark=!\n+ 放他走\n  @cast yen auto', {
    clock: { start: '08:00' },
    scenes: { 廳: { name: '大廳' } },
    npcs: { yen: { name: '顏', acts: { 擦: { label: '在擦吧檯' } }, schedule: (S, clock) => (clock.between('09:00', '12:00') ? { at: '廳', spot: '吧檯', act: '擦' } : null) } },
  });
  assert.equal(E.present().length, 0);
  pick(E, '叫他');
  assert.deepEqual([E.present()[0].spot, E.present()[0].mark], ['門', '!']);
  pick(E, '放他走');
  pick(E, '等');
  assert.deepEqual([E.present()[0].spot, E.present()[0].label], ['吧檯', '在擦吧檯']);
});

test('後裝的模組蓋掉前面的段落、行動與數值規則', () => {
  const base = { id: 't', story: ':: a\n原版', stats: { hp: { max: 10, start: 5 } }, actions: { x: { label: 'X' } } };
  const E = new Engine(base, { mods: [{ story: ':: a\n改版', stats: { hp: { max: 99, start: 50 } }, actions: { x: false } }] });
  E.start(1);
  assert.match(text(E), /改版/);
  assert.equal(E.S.hp, 50);
  assert.equal(E.menu().length, 0);
});

// ---- 存檔 ----

const withSaves = (E) => new Saves(E, { backend: memoryBackend(), autos: 3 });

test('存讀一輪，連選單與後續亂數都一致', async () => {
  const E = boot(SHOP, SHOP_DEF);
  const saves = withSaves(E);
  pick(E, '打招呼');
  await saves.write('slot-1');
  const before = E.store.snapshot();
  const rolls = [E.roll(), E.roll()];
  pick(E, '出去');
  await saves.read('slot-1');
  assert.deepEqual(E.store.snapshot(), { ...before, _log: E.store.snapshot()._log });
  assert.deepEqual([E.roll(), E.roll()], rolls);
  assert.equal(E.canBack, true);
});

test('自動存檔輪替，不會無限增加', async () => {
  const E = boot(SHOP, SHOP_DEF);
  const saves = withSaves(E);
  for (let i = 0; i < 5; i++) await saves.auto();
  assert.equal((await saves.list()).length, 3);
});

test('舊存檔會依序升級；新存檔拒絕在舊版本開啟', () => {
  const v1 = boot(SHOP, { ...SHOP_DEF, version: 1 });
  const file = withSaves(v1).export();
  const E = boot(SHOP, { ...SHOP_DEF, version: 3, state: { 包: [], 新: 1 }, migrations: { 3: (s) => (s.錢 += 1), 2: (s) => (s.錢 *= 2) } });
  withSaves(E).import(file);
  assert.equal(E.S.錢, 101);
  assert.equal(E.S.新, 1);
  assert.throws(() => withSaves(v1).import(withSaves(E).export()), /較新的版本/);
});

test('壞掉或別款遊戲的存檔不會動到目前進度', () => {
  const E = boot(SHOP, SHOP_DEF);
  const before = E.store.snapshot();
  const saves = withSaves(E);
  assert.throws(() => saves.import('not json'), /讀不出來/);
  assert.throws(() => saves.import('{"a":1}'), /不是這個引擎/);
  assert.throws(() => saves.import(JSON.stringify({ ...JSON.parse(saves.export()), game: 'other' })), /另一款/);
  const gone = JSON.parse(saves.export());
  gone.state._passage = '刪掉的段落';
  assert.throws(() => saves.import(JSON.stringify(gone)), /沒有這個段落/);
  assert.deepEqual(E.store.snapshot(), before);
});

test('存檔不能汙染原型，也不能夾帶標籤', () => {
  const E = boot(SHOP, SHOP_DEF);
  const saves = withSaves(E);
  const evil = saves.export().replace('"包":[]', '"包":[],"__proto__":{"hacked":1}').replace('第一次。', '<img src=x onerror=alert(1)>');
  saves.import(evil);
  assert.equal({}.hacked, undefined);
  assert.doesNotMatch(text(E), /onerror/);
});

test('表情撐到離開這一段為止，同一步剛設的會留著', () => {
  const E = boot(
    `:: 甲
+ 嚇一跳
  @look 吃驚
  啊。
+ 帶著表情走 -> 乙
  @look 吃驚
+ 走 -> 乙

:: 乙
到了。
+ 回去 -> 甲`,
    { actor: { looks: { 吃驚: { mouth: 'open' } }, layers: [] } },
  );
  pick(E, '嚇一跳');
  assert.equal(E.S._look.mouth, 'open');
  pick(E, '走');
  assert.equal(E.S._look.mouth, undefined);
  pick(E, '回去');
  pick(E, '帶著表情走');
  assert.equal(E.S._look.mouth, 'open');
});

test('存檔格名稱寫錯會直接說，不會存到看不見的地方', async () => {
  const saves = new Saves(boot(':: a\n嗨'), { backend: memoryBackend() });
  await assert.rejects(saves.write(1), /slot-1/);
  await saves.write('slot-1');
  assert.deepEqual((await saves.list()).map((s) => s.slot), ['slot-1']);
});
