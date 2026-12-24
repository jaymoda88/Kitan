/**
 * 挑錯用的壓力測試。亂數種子固定，失敗訊息會帶種子與步數，可以直接重現。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Engine, Saves, Store, cleanHtml, compile, compileNow, memoryBackend, stat, toRaw } from '../src/core/index.js';
import { check } from '../tools/check.js';
import { openProject } from '../tools/project.js';

// ---- 工具 ----

/** 固定種子的亂數：next(n) 給 0..n-1。 */
const seeded = (seed) => {
  let s = seed >>> 0;
  return (n) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
};
const boot = (story, def = {}, options) => {
  const E = new Engine({ id: 't', story, ...def }, options);
  E.start(1);
  return E;
};
const text = (E) => E.S._log.map((entry) => entry.html).join('\n');
const labels = (E) => E.menu().map((item) => item.label);
const pick = (E, label) => {
  const choice = E.menu().find((item) => item.label === label);
  assert.ok(choice, `沒有「${label}」，只有：${labels(E).join('、')}`);
  return E.choose(choice.id);
};
const savesOf = (E) => new Saves(E, { backend: memoryBackend(), autos: 3 });
const tamper = (saves, change) => {
  const save = JSON.parse(saves.export());
  change(save);
  return JSON.stringify(save);
};
const caught = (fn) => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

// ===========================================================================
// 1. 還原
// ===========================================================================

const isBox = (value) => value !== null && typeof value === 'object';
function boxes(node, found = [], seen = new Set()) {
  const raw = toRaw(node);
  if (seen.has(raw)) return found;
  seen.add(raw);
  found.push(node);
  for (const key of Object.keys(node)) if (isBox(node[key])) boxes(node[key], found, seen);
  return found;
}
const holds = (outer, inner) => boxes(outer).some((box) => toRaw(box) === toRaw(inner));

/** 隨機挑一個容器做一件事。刻意混進搬移、共用同一個子物件、稀疏陣列。 */
function mutate(root, next, log) {
  root.物 ??= {}; // 搬家可能把根欄位搬走
  root.列 ??= [];
  const all = boxes(root);
  if (all.length > 60) {
    log.push('重設');
    root.物 = { a: { v: 1 }, b: [1, 2, 3] };
    root.列 = [{ v: 1 }, { v: 2 }];
    return;
  }
  const box = all[next(all.length)];
  const fresh = () => [next(100), `s${next(9)}`, null, true, { v: next(9), 內: { w: next(9) } }, [next(9), { q: next(9) }]][next(6)];
  const list = all.filter((item) => Array.isArray(item));
  const arr = list[next(list.length)];
  const named = all.filter((item) => !Array.isArray(item) && item !== root);
  const dict = named.length ? named[next(named.length)] : root.物;
  const ops = {
    寫鍵: () => (dict[`k${next(6)}`] = fresh()),
    同欄多次: () => {
      for (let i = 0; i < 4; i++) dict.重複 = i % 2 ? fresh() : i;
    },
    刪鍵: () => {
      const keys = Object.keys(dict);
      if (keys.length) delete dict[keys[next(keys.length)]];
    },
    刪了又加: () => {
      dict.閃 = 1;
      delete dict.閃;
      dict.閃 = fresh();
    },
    push: () => arr.push(fresh(), fresh()),
    pop: () => arr.pop(),
    shift: () => arr.shift(),
    unshift: () => arr.unshift(fresh()),
    splice: () => arr.splice(next(arr.length + 1), next(3), ...Array.from({ length: next(3) }, fresh)),
    sort: () => arr.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)),
    reverse: () => arr.reverse(),
    縮短: () => (arr.length = next(arr.length + 1)),
    拉長: () => (arr.length += next(3)),
    跳著寫: () => (arr[arr.length + next(3)] = fresh()),
    刪元素: () => delete arr[next(arr.length + 1)],
    填滿: () => arr.fill(next(9), next(arr.length + 1)),
    整個換掉: () => (root[['物', '列'][next(2)]] = next(2) ? { a: [fresh()], b: { v: 1 } } : [fresh(), { v: next(9) }]),
    過濾: () => (root.列 = Array.isArray(root.列) ? root.列.filter((_, i) => i % 2 === 0) : [1]),
    搬家: () => {
      const keys = Object.keys(box).filter((key) => isBox(box[key]));
      if (!keys.length) return;
      const key = keys[next(keys.length)];
      const moved = box[key];
      if (holds(moved, dict)) return; // 不做循環參照
      dict[`搬${next(4)}`] = moved;
      if (next(2)) delete box[key];
      if (!Array.isArray(moved)) moved.搬後 = next(99);
    },
  };
  const names = Object.keys(ops);
  const name = names[next(names.length)];
  if (['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', '縮短', '拉長', '跳著寫', '刪元素', '填滿'].includes(name) && !arr) return;
  log.push(name);
  ops[name]();
}

test('還原：60 個種子 × 120 步隨機操作，逐步 undo 都與快照相同，畫面依賴也跟得上', () => {
  let ops = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const next = seeded(seed);
    const store = new Store({ depth: 1000, strict: false }); // 連根欄位都會刪掉再加回來
    store.declare({ 物: { a: { v: 1 }, b: [1, 2, 3] }, 列: [{ v: 1 }, { v: 2 }], 數: 0 });
    let mirror = '';
    store.effect(() => (mirror = JSON.stringify(store.state)));
    const history = [store.snapshot()];
    const log = [];
    const same = (label) => {
      store.flush();
      assert.equal(mirror, JSON.stringify(store.snapshot()), `種子 ${seed} ${label}：effect 沒跟上，操作 ${log.slice(-8)}`);
    };
    for (let step = 0; step < 120; step++) {
      store.begin();
      for (let i = next(5); i >= 0; i--, ops++) mutate(store.state, next, log);
      store.state.數 += 1;
      history.push(store.snapshot());
      same(`第 ${step} 步`);
    }
    for (let step = 119; step >= 0; step--) {
      assert.ok(store.undo());
      history.pop();
      assert.deepEqual(store.snapshot(), history.at(-1), `種子 ${seed} 退到第 ${step} 步不一致`);
      same(`退到第 ${step} 步`);
    }
    assert.equal(store.undo(), false);
  }
  assert.ok(ops > 15000);
});

test('還原：超過上限時丟最舊的，剩下的仍然逐步正確', () => {
  const next = seeded(7);
  const store = new Store({ depth: 5, strict: false });
  store.declare({ 物: { a: { v: 1 }, b: [1, 2, 3] }, 列: [{ v: 1 }] });
  const history = [];
  for (let i = 0; i < 40; i++) {
    history.push(store.snapshot());
    store.begin();
    mutate(store.state, next, []);
  }
  assert.equal(store.steps, 5);
  for (let i = 0; i < 5; i++) {
    store.undo();
    assert.deepEqual(store.snapshot(), history.pop());
  }
  assert.equal(store.undo(), false);
});

test('還原：刪鍵再退回後，鍵的順序不變', () => {
  const E = boot(':: a\n@for _k of $包\n  + {_k}\n    @js delete $包[_k]\n@end', { state: { 包: { 傘: 1, 燈: 1, 信: 1 } } });
  const before = labels(E);
  pick(E, '傘');
  E.back();
  assert.deepEqual(labels(E), before);
});

test('把關：整個子物件一起寫入時，底下的數值也要守上下限', () => {
  const store = new Store({ schema: { 人: { '*': { 交情: stat({ min: 0, max: 10 }) } } } });
  store.declare({ 人: {} });
  store.state.人.顏 = { 交情: 999 };
  assert.equal(store.state.人.顏.交情, 10);
});

test('定義檔裡的資料放進狀態後再改，不能改到定義本身', () => {
  const 道具 = { 劍: { 耐久: 10 } };
  const E = boot(':: a\n+ 拿\n  @js $包.push(fn.道具.劍)\n+ 砍\n  @set $包[0].耐久 -= 1', { state: { 包: [] }, helpers: { 道具 } });
  pick(E, '拿');
  pick(E, '拿');
  pick(E, '砍');
  assert.deepEqual([E.S.包[0].耐久, E.S.包[1].耐久, 道具.劍.耐久], [9, 10, 10]);
});

test('凍結的物件放進狀態後要讀得到', () => {
  const store = new Store();
  store.declare({ x: null });
  store.state.x = Object.freeze({ a: { b: 1 } });
  assert.equal(store.state.x.a.b, 1);
});

test('狀態不收循環參照，否則匯出會壞', () => {
  const store = new Store();
  store.declare({ o: {} });
  assert.throws(() => (store.state.o.自己 = store.state.o), /純資料|循環/);
});

test('__proto__ 當鍵時不能改到 Object.prototype', () => {
  const E = boot(':: a\n+ 寫\n  @js $筆記[$名].汙染 = "x"', { state: { 筆記: {}, 名: '__proto__' }, on: { error() {} } });
  try {
    pick(E, '寫');
    assert.equal({}.汙染, undefined);
  } finally {
    delete Object.prototype.汙染;
  }
});

test('整數數值配 perHour：分幾次走和一次走，結果要一樣', () => {
  const make = () => boot(':: a\n+ 短\n  @cost 5m\n+ 長\n  @cost 1h', { stats: { 體力: { min: 0, max: 100, start: 100, int: true, perHour: -6 }, 餓: { min: 0, max: 100, int: true, perHour: 6 } } });
  const [short, long] = [make(), make()];
  for (let i = 0; i < 12; i++) pick(short, '短');
  pick(long, '長');
  assert.deepEqual([short.S.體力, short.S.餓], [long.S.體力, long.S.餓]);
});

test('模組只改上限時，不能把起始值歸零', () => {
  const E = boot(':: a', { stats: { hp: { min: 0, max: 10, start: 5 } } }, { mods: [{ stats: { hp: { max: 99 } } }] });
  assert.equal(E.S.hp, 5);
});

// ===========================================================================
// 2. 交易
// ===========================================================================

const RISKY = `
:: 廳
廳裡。{random(1, 9)}
+ 正常
  @cost 7m
  @js $包.push(random(1, 1000))
  @set $錢 += 1
  做了。
+ 去炸房 -> 炸房
${['js', 'set', 'helper', 'after', 'enter', 'time', 'missing', 'directive', 'include', 'loop'].map((kind) => `* 壞${kind}\n  @cost 13m\n  @js $包.push(random(1, 1000)); $包.shift(); delete $人.顏; $人.陳 = { 交情: 1 }\n  @set $錢 += 5\n  @look mouth=open\n  @cast 顏 spot=門\n  已經寫了一些字。\n  ${{
  js: '@js null.x', set: "@set $錢 = '很多'", helper: '@js fn.炸()', after: '@js $模式 = "after"', enter: '-> 炸房', time: '@js $模式 = "time"\n  @advance 1',
  missing: '-> {"沒有" + "這段"}', directive: '@炸', include: '@include 炸房', loop: '-> 迴圈',
}[kind]}`).join('\n')}
:: 炸房
@set $錢 += 100
@js random(1, 6); $包.length = 0
字已經出來了。
@js $人.沒有這個人.交情 += 1
:: 迴圈
@set $錢 += 1
-> 迴圈
`;
const riskyDef = (errors) => ({
  clock: { start: '08:00' },
  stats: { 錢: { min: 0, start: 10 }, 體力: { min: 0, max: 100, start: 80, perHour: -6 } },
  state: { 包: [1, 2, 3], 人: { 顏: { 交情: 2 } }, 模式: null },
  npcs: { 顏: { name: '顏姨' } },
  helpers: { 炸() { throw new Error('helper 壞了'); } },
  directives: { 炸() { this.S.錢 = 0; throw new Error('指令壞了'); } },
  on: {
    error: (report) => errors.push(report),
    'turn:after': (_, E) => { if (E.S.模式 === 'after') throw new Error('turn:after 壞了'); },
    time: (_, E) => { if (E.S.模式 === 'time') throw new Error('time 壞了'); },
  },
});

test('交易：十種出錯位置都整步還原，之後的遊戲與沒出過錯的完全一樣', () => {
  const errors = [];
  const E = boot(RISKY, riskyDef(errors));
  const twin = boot(RISKY, riskyDef([])); // 從不選壞選項的對照組
  const bad = labels(E).filter((label) => label.startsWith('壞') || label === '去炸房');
  assert.equal(bad.length, 11);
  for (const [i, label] of bad.entries()) {
    const before = { state: E.store.snapshot(), menu: E.menu().map(({ run, ...rest }) => rest), steps: E.store.steps };
    assert.equal(pick(E, label), false, label);
    assert.deepEqual(E.store.snapshot(), before.state, `${label}：狀態沒還原`);
    assert.deepEqual(E.menu().map(({ run, ...rest }) => rest), before.menu, `${label}：選單變了`);
    assert.equal(E.store.steps, before.steps, `${label}：歷史步數變了`);
    assert.equal(E.busy, false);
    assert.equal(E.deltas.size, 0);
    assert.equal(errors.length, i + 1, `${label}：錯誤事件應該剛好一次`);
    assert.ok(pick(E, '正常') && pick(twin, '正常'));
    assert.deepEqual(E.store.snapshot(), twin.store.snapshot(), `${label}：出錯影響了後續`);
  }
  while (E.back()) assert.ok(twin.back());
  assert.equal(twin.canBack, false);
  assert.deepEqual(E.store.snapshot(), twin.store.snapshot());
});

test('交易：關掉回上一步（undo: 0）時，出錯仍然整步還原', () => {
  const E = boot(RISKY, { ...riskyDef([]), undo: 0 });
  pick(E, '正常');
  const before = E.store.snapshot();
  assert.equal(pick(E, '壞js'), false);
  assert.deepEqual(E.store.snapshot(), before);
  assert.equal(E.canBack, false);
});

test('交易：歷史已滿時，出錯的那一步不該吃掉一步可退的歷史', () => {
  const E = boot(':: a\n+ 好\n  @set $n += 1\n+ 壞\n  @js null.x', { undo: 3, state: { n: 0 }, on: { error() {} } });
  for (let i = 0; i < 3; i++) pick(E, '好');
  pick(E, '壞');
  assert.equal(E.store.steps, 3);
});

test('交易：凍結的常數放進狀態會抄一份，之後改得動，也不影響常數', () => {
  const errors = [];
  const 常數 = Object.freeze({ a: 1 });
  const E = boot(':: a\n+ 拿\n  @set $x = fn.常數\n  @set $x.a = 2', { state: { x: null }, helpers: { 常數 }, on: { error: (r) => errors.push(r) } });
  assert.equal(pick(E, '拿'), true);
  assert.deepEqual([E.S.x.a, 常數.a, errors.length], [2, 1, 0]);
  E.back();
  assert.equal(E.S.x, null);
  assert.throws(() => Object.freeze(E.S), /不能凍結/);
});

test('交易：在回合裡呼叫 E.start() 要被擋下，不能毀掉進度', () => {
  const E = boot(':: a\n+ 好\n  @set $n += 1\n+ 重來\n  @js E.start()', { state: { n: 0 }, on: { error() {} } });
  pick(E, '好');
  const before = E.store.snapshot();
  pick(E, '重來');
  assert.deepEqual(E.store.snapshot(), before);
});

test('交易：在回合裡呼叫 E.back() 後出錯，不能退兩步', () => {
  const E = boot(':: a\n+ 好\n  @set $n += 1\n+ 退\n  @js E.back()\n  @js null.x', { state: { n: 0 }, on: { error() {} } });
  pick(E, '好');
  pick(E, '好');
  pick(E, '退');
  assert.equal(E.S.n, 2);
});

test('錯誤位置：@include 進來的選項出錯，要指到它自己的檔案', () => {
  const errors = [];
  const story = [compileNow(':: 廳\n@include 出口', 'A.kitan'), compileNow('\n\n\n\n:: 出口\n+ 走\n  @js null.x', 'B.kitan')];
  const E = new Engine({ id: 't', story, on: { error: (r) => errors.push(r.where) } });
  E.start(1);
  pick(E, '走');
  assert.deepEqual(errors, ['B.kitan:7（出口）']);
});

// ===========================================================================
// 3. turn:after 改道與 @restart
// ===========================================================================

test('turn:after 改道：結果文字與新段落文字各一次，造訪次數只加一', () => {
  const E = boot(':: 廳\n廳。\n+ 淋雨\n  @set $體溫 -= 10\n  你淋了雨。\n:: 發冷\n@set $體溫 = 36\n你倒下了。\n+ 起來 -> 廳', {
    stats: { 體溫: { min: 0, max: 40, start: 36 } },
    on: { 'turn:after': ({ o }, E) => void (E.S.體溫 < 30 && o.goto('發冷')) },
  });
  const before = E.store.snapshot();
  assert.equal(pick(E, '淋雨'), true);
  assert.deepEqual(E.S._log.map((e) => [e.passage, e.html]), [['廳', '<p>你淋了雨。</p>'], ['發冷', '<p>你倒下了。</p>']]);
  assert.equal(E.S._passage, '發冷');
  assert.deepEqual(E.store.snapshot()._visits, { 廳: 1, 發冷: 1 });
  assert.equal(E.S._turn, before._turn + 1);
  E.back();
  assert.deepEqual(E.store.snapshot(), before);
});

test('turn:after 每次都改道：有上限、整步還原、之後還能玩', () => {
  const errors = [];
  let on = false;
  let enters = 0;
  const E = boot(':: 廳\n廳。\n+ 等\n  @set $n += 1', {
    state: { n: 0 },
    on: { 'turn:after': ({ o }) => void (on && o.goto('廳')), enter: () => enters++, error: (r) => errors.push(r.error.message) },
  });
  const before = E.store.snapshot();
  on = true;
  enters = 0;
  assert.equal(pick(E, '等'), false);
  assert.match(errors[0], /連續跳轉超過/);
  assert.ok(enters <= 41);
  assert.deepEqual(E.store.snapshot(), before);
  on = false;
  assert.equal(pick(E, '等'), true);
  assert.equal(E.S.n, 1);
});

test('turn:after 改道後會再檢查一次；first 只有第一次是 true，每步只算一次的事看它', () => {
  const E = boot(':: 廳\n+ 走\n  走。\n:: 街\n街。', { state: { 步: 0 }, on: { 'turn:after': ({ o, first }, E) => { if (first) E.S.步++; if (E.S._turn > 1 && E.S._passage === '廳') o.goto('街'); } } });
  const before = E.S.步;
  pick(E, '走');
  assert.equal(E.S.步, before + 1);
});

test('@restart：不留舊狀態、busy 不卡住、能接著玩', () => {
  const story = `:: 廳
廳。
+ 玩
  @cost 30m
  @set $n += 1
  @js $包.push('燈'); $人.陳 = 1
  @look mouth=open
* 一次
+ 重來
  @restart
+ 重來再跳 -> 街
  @restart
+ 重來兩次
  @restart
  @restart
+ 重來但壞掉
  @restart
  @js null.x
:: 街
街。`;
  const make = () => boot(story, { clock: { start: '08:00' }, state: { n: 0, 包: [], 人: {} }, on: { error() {} } });
  const { _rng, ...fresh } = make().store.snapshot();
  for (const label of ['重來', '重來再跳', '重來兩次']) {
    const E = make();
    pick(E, '玩');
    pick(E, '一次');
    assert.equal(pick(E, label), true);
    const { _rng: seed, ...now } = E.store.snapshot();
    assert.deepEqual(now, fresh, label);
    assert.deepEqual([E.busy, E.again, E.canBack], [false, false, false]);
    assert.ok(pick(E, '玩') && E.S.n === 1);
  }
  const E = make();
  pick(E, '玩');
  assert.equal(pick(E, '重來但壞掉'), false);
  pick(E, '玩');
  assert.equal(E.S.n, 2, '失敗那一步的 @restart 不能留到下一步');
});

test('@restart 寫在開場段落時要有清楚的錯誤', () => {
  const error = caught(() => boot(':: a\n@restart'));
  assert.ok(error);
  assert.ok(!(error instanceof RangeError), error.message);
});

test('段落互相 @include 時要有清楚的錯誤', () => {
  const error = caught(() => boot(':: a\n@include b\n:: b\n@include a'));
  assert.ok(error);
  assert.ok(!(error instanceof RangeError), error.message);
});

test('同一個 @if chance() 底下的文字與選項要一起出現', () => {
  let wrong = 0;
  for (let seed = 0; seed < 200; seed++) {
    const E = new Engine({ id: 't', story: ':: a\n@if chance(50)\n  有人敲門。\n  + 開門\n@end' });
    E.start(seed);
    if (text(E).includes('敲門') !== labels(E).includes('開門')) wrong++;
  }
  assert.equal(wrong, 0);
});

// ===========================================================================
// 4. 存檔
// ===========================================================================

const BOX = ':: 廳\n廳。{random(1, 9)}\n+ 玩\n  @set $錢 += 1\n  @js $包.push(random(1, 99))\n  玩了。\n+ 去街 -> 街\n:: 街\n街。\n+ 回 -> 廳';
const boxDef = { clock: { start: '08:00' }, stats: { 錢: { min: 0, max: 50, start: 5 } }, state: { 包: [], 資料: {} } };

test('存檔：隨機狀態經過 寫入→讀取 與 匯出→匯入 都不變，後續走向也相同', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    const next = seeded(seed);
    const E = boot(BOX, boxDef);
    E.S.資料 = { 物: { a: { v: 1 }, b: [1, 2, 3] }, 列: [{ v: 1 }] };
    for (let i = 0; i < 30; i++) {
      mutate(E.S.資料, next, []);
      E.choose(E.menu()[next(E.menu().length)].id);
    }
    // 稀疏陣列與 undefined 進 JSON 會變 null，另外有測試；這裡先攤平。
    E.S.資料 = JSON.parse(JSON.stringify(E.S.資料));
    const want = E.store.snapshot();
    const saves = savesOf(E);
    const file = saves.export();
    await saves.write('slot-1');
    pick(E, labels(E)[0]);
    await saves.read('slot-1');
    const strip = ({ _log, _foreign, ...rest }) => rest; // 匯入時會標上 _foreign
    assert.deepEqual(strip(E.store.snapshot()), strip(want), `種子 ${seed}`);
    const other = boot(BOX, boxDef);
    savesOf(other).import(file);
    assert.deepEqual(strip(other.store.snapshot()), strip(want), `種子 ${seed}`);
    for (let i = 0; i < 10; i++) {
      const id = E.menu()[next(E.menu().length)].id;
      assert.ok(E.choose(id) && other.choose(id));
    }
    assert.deepEqual(strip(other.store.snapshot()), strip(E.store.snapshot()), `種子 ${seed} 讀檔後走向不同`);
  }
});

test('存檔：遊戲中刪掉的東西，讀檔後不能自己回來', () => {
  const E = boot(':: a\n+ 用掉傘\n  @js delete $包.傘', { state: { 包: { 傘: 1, 燈: 1 } } });
  pick(E, '用掉傘');
  const saves = savesOf(E);
  saves.apply(saves.pack());
  assert.deepEqual({ ...E.S.包 }, { 燈: 1 });
});

test('存檔：值是 undefined 的欄位，匯出再匯入後不能變回預設值', () => {
  const E = boot(':: a\n+ 清掉\n  @set $目標 = undefined', { state: { 目標: '龍' }, on: { error() {} } });
  pick(E, '清掉');
  const before = E.S.目標;
  const saves = savesOf(E);
  saves.import(saves.export());
  assert.equal(E.S.目標, before);
});

test('存檔：截斷、亂改型別的檔案若被拒絕，目前進度一個字都不能動', () => {
  const E = boot(BOX, boxDef);
  pick(E, '玩');
  const saves = savesOf(E);
  const good = saves.export();
  const before = E.store.snapshot();
  for (let cut = 0; cut < good.length; cut += 3) {
    assert.throws(() => saves.import(good.slice(0, cut)), /讀不出來|不是這個引擎/);
    assert.deepEqual(E.store.snapshot(), before);
  }
  const next = seeded(3);
  let refused = 0;
  let accepted = 0;
  for (let i = 0; i < 400; i++) {
    const text = tamper(saves, (save) => {
      const box = [save, save.state, save.state, save.state._log[0]][next(4)];
      const keys = Object.keys(box);
      const key = keys[next(keys.length)];
      box[key] = [null, 'x', -1, [], {}, [null], 1e308, true][next(8)];
      if (next(5) === 0) delete box[key];
    });
    const now = E.store.snapshot();
    const error = caught(() => saves.import(text));
    if (error) {
      refused++;
      assert.deepEqual(E.store.snapshot(), now);
    } else accepted++;
    saves.import(good);
  }
  assert.ok(refused > 20 && accepted > 20, `拒收 ${refused}、收下 ${accepted}`);
  assert.throws(() => saves.import(good.replace('"錢":6', '"錢":1e999')), /有限數字/);
  assert.equal(E.S.錢, 6);
});

test('存檔：內容結構不對時，要說清楚而不是丟 TypeError', () => {
  const saves = savesOf(boot(BOX, boxDef));
  for (const change of [(s) => (s.state = null), (s) => (s.state._log = [null])]) {
    const error = caught(() => saves.import(tamper(saves, change)));
    assert.ok(!(error instanceof TypeError), error?.message);
  }
});

test('存檔：引擎自己的欄位型別壞掉時要拒收，不能收下後卡死', () => {
  const E = boot(BOX, { ...boxDef, on: { error() {} } });
  const saves = savesOf(E);
  caught(() => saves.import(tamper(saves, (s) => (s.state._visits = null))));
  assert.equal(pick(E, '去街'), true);
});

test('存檔：讀進來的數值也要守規則', () => {
  const E = boot(BOX, boxDef);
  const saves = savesOf(E);
  caught(() => saves.import(tamper(saves, (s) => (s.state.錢 = 99999))));
  assert.ok(E.S.錢 <= 50, `錢變成 ${E.S.錢}`);
});

test('存檔：缺 version 的檔案不能跳過遷移直接收下', () => {
  const E = boot(':: a', { version: 2, state: { n: 1 }, migrations: { 2: (s) => (s.n *= 2) } });
  const saves = savesOf(E);
  const error = caught(() => saves.import(tamper(saves, (s) => (delete s.version, (s.state.n = 5)))));
  assert.ok(error || E.S.n === 10, `沒有報錯，n = ${E.S.n}`);
});

test('存檔：遷移丟錯時進度不動、原檔不變、還能繼續玩', () => {
  const old = savesOf(boot(BOX, { ...boxDef, version: 1 })).pack();
  const copy = structuredClone(old);
  const ran = [];
  const E = boot(BOX, { ...boxDef, version: 3, migrations: { 2: (s) => { s.錢 = 40; ran.push(2); }, 3: () => { throw new Error('遷移壞了'); } } });
  pick(E, '玩');
  const before = E.store.snapshot();
  assert.throws(() => savesOf(E).apply(old), /遷移壞了/);
  assert.deepEqual(ran, [2]);
  assert.deepEqual(old, copy);
  assert.deepEqual(E.store.snapshot(), before);
  assert.ok(E.canBack && pick(E, '玩'));
});

test('存檔：load 監聽者丟錯時，進度也要維持原樣', () => {
  const E = boot(BOX, { ...boxDef, on: { load() { throw new Error('面板壞了'); } } });
  const saves = savesOf(E);
  const old = saves.export();
  pick(E, '玩');
  const before = E.store.snapshot();
  assert.throws(() => saves.import(old), /面板壞了/);
  assert.deepEqual(E.store.snapshot(), before);
});

test('存檔：write() 要存下呼叫當下的狀態', async () => {
  const E = boot(BOX, boxDef);
  const saves = savesOf(E);
  const pending = saves.write('slot-1');
  pick(E, '玩');
  assert.equal((await pending).turn, 1);
});

test('存檔：新版在前面插入選項後，用過的一次性選項仍然算用過', () => {
  const v1 = boot(':: a\n* 拿鑰匙', { version: 1 });
  pick(v1, '拿鑰匙');
  const v2 = boot(':: a\n* 新的事\n* 拿鑰匙', { version: 2 });
  savesOf(v2).import(savesOf(v1).export());
  assert.deepEqual(labels(v2), ['新的事']);
});

test('存檔：__proto__、constructor、prototype 放在任何一層都不會汙染原型', () => {
  const E = boot(BOX, boxDef);
  const saves = savesOf(E);
  const evil = '"__proto__":{"汙染":1},"constructor":{"prototype":{"汙染":1}},"prototype":{"汙染":1}';
  const text = saves.export().replace('"資料":{}', `"資料":{"深":{${evil}},"列":[{${evil}}],${evil}}`).replace('"state":{', `"state":{${evil},`).replace(/^\{/, `{${evil},`);
  assert.ok(text.includes('__proto__'));
  saves.import(text);
  assert.equal({}.汙染, undefined);
  assert.equal([].汙染, undefined);
  assert.equal(Object.getPrototypeOf(E.store.snapshot()), Object.prototype);
  assert.deepEqual(E.store.snapshot().資料, { 深: {}, 列: [{}] });
  assert.ok(pick(E, '玩'));
});

test('清洗（Node 沒有 DOM 的那條路）：文字與選項標籤都不留完整標籤', () => {
  const E = boot(BOX, boxDef);
  const saves = savesOf(E);
  for (const bad of [
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<IMG SRC=x ONERROR=alert(1)>', '<svg/onload=alert(1)>', '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>', '<<script>script>alert(1)<</script>/script>', '<iframe srcdoc="<script>1</script>"></iframe>', '<!--><img src=x onerror=1>-->', '<p\nonclick=1>x</p>',
  ]) {
    saves.import(tamper(saves, (s) => (s.state._log = [{ id: 1, turn: 1, passage: '廳', html: bad, label: bad }])));
    const [entry] = E.S._log;
    assert.doesNotMatch(entry.html + entry.label, /<[^>]*>/, bad);
  }
  assert.equal(cleanHtml('1 &lt; 2'), '1 &lt; 2');
});

/**
 * 只模擬 cleanHtml 用到的 DOM，外加一條 HTML 規格的行為：
 * <form> 的具名子元素會蓋掉同名屬性（[LegacyOverrideBuiltIns]），兩個以上同名時拿到的是可迭代的清單。
 */
class FakeNode {
  constructor(localName, attrs = {}, childNodes = []) {
    Object.assign(this, { localName, childNodes, attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })) });
    for (const child of childNodes) child.parent = this;
  }
  get children() {
    const named = this.localName === 'form' ? this.childNodes.filter((c) => c.attributes.some((a) => a.name === 'name' && a.value === 'children')) : [];
    return named.length > 1 ? named : named[0] ?? [...this.childNodes];
  }
  replaceWith(...nodes) {
    const { parent } = this;
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1, ...nodes);
    for (const node of nodes) node.parent = parent;
  }
  remove() {
    this.replaceWith();
  }
  querySelectorAll(selector) {
    const names = selector.split(',');
    const all = this.childNodes.flatMap((c) => [c, ...c.querySelectorAll('*')]);
    return selector === '*' ? all : all.filter((c) => names.includes(c.localName));
  }
  removeAttribute(name) {
    this.attributes = this.attributes.filter((a) => a.name !== name);
  }
  get innerHTML() {
    return this.childNodes.map((c) => `<${c.localName}${c.attributes.map((a) => ` ${a.name}="${a.value}"`).join('')}>${c.innerHTML}</${c.localName}>`).join('');
  }
}
const withFakeDom = (tree, fn) => {
  const content = new FakeNode('#fragment', {}, tree());
  globalThis.Element = FakeNode;
  globalThis.document = { createElement: () => ({ content, set innerHTML(_) {}, get innerHTML() { return content.innerHTML; } }) };
  try {
    return fn();
  } finally {
    delete globalThis.document;
    delete globalThis.Element;
  }
};

test('清洗（模擬 DOM）：一般的事件屬性會被拿掉', () => {
  const out = withFakeDom(() => [new FakeNode('marquee', {}, [new FakeNode('img', { src: 'x', onerror: 'alert(1)' })]), new FakeNode('a', { href: 'javascript:1' })], () => cleanHtml('<marquee>'));
  assert.equal(out, '<img src="x"></img><a></a>');
});

test('清洗（模擬 DOM）：form 用同名 input 蓋掉 children 也不能夾帶 onerror', () => {
  const form = () => [new FakeNode('form', {}, [new FakeNode('input', { name: 'children' }), new FakeNode('input', { name: 'children' }), new FakeNode('img', { src: 'x', onerror: 'alert(1)' })])];
  assert.doesNotMatch(withFakeDom(form, () => cleanHtml('<form>')), /onerror/);
});

test('清洗：存檔裡的狀態經過 {html:} 印出來，也不能夾帶事件屬性', () => {
  const E = boot(':: a\n+ 看\n  {html: $簡介}', { state: { 簡介: '<b>好</b>' } });
  const saves = savesOf(E);
  saves.import(tamper(saves, (s) => (s.state.簡介 = '<img src=x onerror=alert(1)>')));
  pick(E, '看');
  assert.doesNotMatch(text(E), /onerror/);
});

// ===========================================================================
// 5. 編譯器
// ===========================================================================

/** 產生隨機巢狀劇本，同時算出應該出現的文字與選項。 */
function randomStory(next) {
  let serial = 0;
  const lines = [];
  const units = ['  ', '    ', '\t', '　　', ' \t'];
  const deeper = (indent) => indent + units[next(units.length)];
  const block = (indent, depth, vars, inChoice) => {
    const parts = Array.from({ length: 1 + next(3) }, () => node(indent, depth, vars, inChoice));
    return (env, out) => parts.forEach((part) => part(env, out));
  };
  const node = (indent, depth, vars, inChoice) => {
    const id = ++serial;
    const kind = depth <= 0 ? 0 : next(inChoice ? 4 : 6);
    const show = vars.map((v) => `{${v}}`).join('');
    const expect = (env) => `${id}${vars.map((v) => env[v]).join('')}`;
    if (next(4) === 0) lines.push(next(2) ? '' : `${indent}// 註解 @end { -> ::`);
    if (kind <= 1) {
      lines.push(`${indent}〈${id}${show}〉`);
      return (env, out) => out.text.push(expect(env));
    }
    if (kind === 2) {
      const size = 1 + next(3);
      const arms = [];
      for (let i = 0; i < size; i++) {
        const last = i > 0 && i === size - 1;
        const want = next(3);
        lines.push(`${indent}${i === 0 ? `@if $n == ${want}` : last ? '@else' : `@elseif $n == ${want}`}`);
        arms.push([last ? null : want, block(deeper(indent), depth - 1, vars, inChoice)]);
      }
      lines.push(`${indent}@end`);
      return (env, out) => arms.find(([want]) => want === null || want === env.n)?.[1](env, out);
    }
    if (kind === 3) {
      const name = `_項${id}`;
      const count = next(3);
      lines.push(`${indent}@for ${name} of ${count}`);
      const body = block(deeper(indent), depth - 1, [...vars, name], inChoice);
      lines.push(`${indent}@end`);
      return (env, out) => {
        for (let i = 0; i < count; i++) body({ ...env, [name]: i }, out);
      };
    }
    if (kind === 4) {
      lines.push(`${indent}@group 組${id}`);
      return (env, out) => void (out.group = `組${id}`);
    }
    lines.push(`${indent}+ 選${id}${show}`);
    const result = block(deeper(indent), depth - 1, vars, true);
    return (env, out) => out.menu.push({ label: `選${expect(env)}`, group: out.group, result, env });
  };
  const run = block('', 4, [], false);
  return { source: `:: 起\n${lines.join('\n')}\n:: 尾\n`, expect: (n) => { const out = { text: [], menu: [], group: null }; run({ n }, out); return out; } };
}
const marks = (html) => [...html.matchAll(/〈([^〉]*)〉/g)].map((m) => m[1]);

test('編譯器：400 份隨機巢狀劇本（@if／@for／@group／選項、混用縮排、CRLF）與手算結果一致', () => {
  let choices = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const next = seeded(seed);
    const { source, expect } = randomStory(next);
    const n = next(3);
    for (const story of [source, source.replaceAll('\n', '\r\n')]) {
      const E = boot(story, { state: { n } });
      const want = expect(n);
      assert.deepEqual(marks(text(E)), want.text, `種子 ${seed}\n${source}`);
      const menu = E.menu();
      assert.deepEqual(menu.map((m) => [m.label, m.group]), want.menu.map((m) => [m.label, m.group]), `種子 ${seed}\n${source}`);
      assert.equal(new Set(menu.map((m) => m.id)).size, menu.length);
      for (const [i, item] of menu.entries()) {
        choices++;
        assert.ok(E.choose(item.id));
        const out = { text: [], menu: [], group: null };
        want.menu[i].result(want.menu[i].env, out);
        assert.deepEqual(marks(E.S._log.filter((e) => e.turn === E.S._turn).map((e) => e.html).join('')), out.text, `種子 ${seed} ${item.label}\n${source}`);
        E.back();
      }
    }
  }
  assert.ok(choices > 300);
});

test('編譯器：字串與樣板字串裡的 $ { } -> :: // 原樣保留', () => {
  const E = boot(
    ':: a\n{"$n { } -> :: //"}|{\'$n } { -> :: //\'}|{`$n { } -> :: // ${$n + `${$n}`}`}\n' +
      '+ {"-> :: } $n"} 走 -> b\n  @need $s != "::" && $s != "->" :: 原因 {"::"} 在此\n  @cost 5m\n:: b\n到',
    { state: { n: 3, s: '::' }, clock: {} },
  );
  assert.equal(text(E), '<p>$n { } -&gt; :: //|$n } { -&gt; :: //|$n { } -&gt; :: // 33</p>');
  const [item] = E.menu();
  assert.equal(item.label, '-&gt; :: } $n 走');
  assert.deepEqual(item.locked, ['原因 :: 在此']);
  E.S.s = '';
  E.choose(item.id);
  assert.equal(E.S._passage, 'b');
});

test('編譯器：中文與擴充漢字變數、BOM、空段落、尾端空白', () => {
  const E = boot('\uFEFF// 開頭註解\n\n:: 甲  [室內 夜]  \n@js _總和 = $錢.現金 + 1\n{$錢.現金} {_總和} {$𠮷} {$人・名}\n:: 空\n:: 尾', { state: { 錢: { 現金: 2 }, 𠮷: '吉', 人・名: '岑' } });
  assert.equal(text(E), '<p>2 3 吉 岑</p>');
  assert.deepEqual(E.passages.get('甲').tags, ['室內', '夜']);
  assert.ok(E.go('空'));
  assert.deepEqual(E.menu(), []);
});

for (const [name, source, line] of [
  ['全形運算子', ':: a\n\n@if $n ＞ 1\nx\n@end', 3],
  ['全形引號', ':: a\r\n字\r\n@set $名 = 「岑」', 3],
  ['CRLF 之後的語法錯誤', ':: a\r\n一\r\n\r\n二 {$n +}\r\n', 4],
  ['巢狀區塊少一個 @end', ':: a\n@if 1\n  @for _x of 2\n    字\n@end\n:: b\n字', 2],
  ['選項裡的 @if 沒關', ':: a\n+ x\n  @if 1\n    字\n@end', 3],
  ['沒關的字串', ':: a\n字\n@if $s == \'abc\n@end', 3],
  ['@js 大括號不成對', ':: a\n字\n@js if ($n) {', 3],
  ['代價寫錯', ':: a\n+ x\n  字\n  @cost 半小時', 4],
  ['縮排外的 @need', ':: a\n+ x\n@need 1 :: 不', 3],
  ['即時區塊放在 @for 裡', ':: a\n@for _x of 2\n  {live: _x}\n@end', 3],
  ['第一段之前有內容', '// 註解\n字\n:: a', 2],
]) {
  test(`編譯器：錯誤指到正確行號——${name}`, () => assert.throws(() => compile(source, '章.kitan'), (e) => e.name === 'CompileError' && e.message.startsWith(`章.kitan:${line} `)));
}

for (const [name, source, line, why] of [
  ['行內兩個 {else}', ':: a\n\n{if 1}x{else}y{else}z{/if}', 3, 'lang.js tag() 沒檢查重複的 {else}'],
  ['同一段兩次 @js const', ':: a\n@js const t = 1\n@js const t = 2', 3, 'lang.js 逐行檢查語法，合起來才重複宣告'],
  ['嚴格模式不允許的 08', ':: a\n字\n@if clock.h == 08\n@end', 3, 'lang.js syntax() 用寬鬆模式檢查，實際以嚴格模式執行'],
]) {
  test(`編譯器：錯誤要帶檔名與行號——${name}`, () => {
    assert.throws(() => compileNow(source, '章.kitan'), (e) => e.message.startsWith(`章.kitan:${line} `));
  });
}

test('編譯器：@else if 不能默默當成 @else', () => {
  const error = caught(() => compile(':: a\n@if false\n甲\n@else if false\n乙\n@end', '章.kitan'));
  if (!error) assert.equal(text(boot(':: a\n@if false\n甲\n@else if false\n乙\n@end')), '');
  else assert.match(error.message, /^章\.kitan:4 /);
});

for (const [name, label] of [['撇號', "Don't go"], ['右括號', ':) 笑一個'], ['沒成對的引號', '3" 的釘子']]) {
  test(`編譯器：選項文字有${name}時，-> 仍然是跳轉`, () => {
    assert.deepEqual(compile(`:: a\n+ ${label} -> b\n:: b`).passages[0].links.map((l) => l.target), ['b']);
  });
}

test('編譯器：正規表示式裡的底線與引號不會被改寫', () => {
  assert.equal(text(boot(':: a\n{"x_ab".replace(/_ab/, "!")}')), '<p>x!</p>');
  assert.equal(text(boot(':: a\n{$s.replace(/"/g, "!")}', { state: { s: 'a"b' } })), '<p>a!b</p>');
});

test('編譯器：巢狀樣板字串裡的撇號', () => {
  assert.equal(text(boot(":: a\n{`${$n ? `it's` : ''}`}", { state: { n: 1 } })), '<p>it&#39;s</p>');
});

test('編譯器：跨行的 HTML 標籤不能把屬性黏在一起', () => {
  assert.match(text(boot(':: a\n<img\n  src="a.png"\n  alt="x">')), /<img\s+src="a\.png"\s+alt="x">/);
});

test('編譯器：單獨的 * 後面有乘法時，不會開出沒關的 <em>', () => {
  assert.doesNotMatch(text(boot(':: a\n注意* 共 {$n * 2} 元', { state: { n: 3 } })), /<em>/);
});

test('編譯器：選項底下寫兩行 @cost，兩筆都要算（或報錯）', () => {
  const source = ':: a\n+ x\n  @cost 5m\n  @cost $n -1';
  if (caught(() => compile(source))) return;
  assert.deepEqual(boot(source, { state: { n: 3 }, clock: {} }).menu()[0].costs, ['5 分', 'n −1']);
});

test('編譯器：放在選項內 @if 裡的 @cost，不能無條件生效', () => {
  const source = ':: a\n+ x\n  @if false\n    @cost 5m\n  @end';
  if (caught(() => compile(source))) return;
  assert.equal(boot(source).menu()[0].cost, null);
});

test('編譯器：選項內容中間的頂格註解，不能把後面的內容切出去', () => {
  assert.equal(text(boot(':: a\n+ x\n  一\n// 註解\n  二')), '');
});

test('編譯器：@need 的原因可以含有 ::', () => {
  assert.deepEqual(boot(':: a\n+ x\n  @need false :: 前 :: 後').menu()[0].locked, ['前 :: 後']);
});

test('編譯器：選項用 tab、內容用四個空白時，不能默默當成選項外的文字', () => {
  const source = ':: a\n@if 1\n\t+ x\n    結果\n@end';
  if (caught(() => compile(source))) return;
  assert.equal(text(boot(source)), '');
});

// ===========================================================================
// kitan check
// ===========================================================================

const checking = async (game, story, options = { runs: 8, steps: 30 }) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kitan-stress-'));
  try {
    await mkdir(path.join(dir, 'story'));
    await writeFile(path.join(dir, 'game.js'), `export default ${game}`);
    await writeFile(path.join(dir, 'story', 'a.kitan'), story);
    return await check(await openProject(dir), options);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

test('check：同檔重複段落、沒宣告的狀態、斷掉的連結都指到行號', async () => {
  assert.match((await checking('{ id: "x" }', ':: a [結局]\n1\n:: a\n2')).errors.join(), /a\.kitan:3 .*重複.*a\.kitan:1/);
  const { errors } = await checking('{ id: "x", state: { 體力: 1 } }', ':: a\n字\n{$體利}\n-> 沒有');
  assert.match(errors.join('\n'), /a\.kitan:3 .*體利/);
  assert.match(errors.join('\n'), /a\.kitan:4 .*沒有/);
});

test('check：選項全鎖住的死路要報出來', async () => {
  assert.equal((await checking('{ id: "x" }', ':: a\n+ 走 -> b\n  @need false :: 不行\n:: b [結局]\n字')).errors.length, 1);
});

test('check：內文連結 [[…]] 通往的段落也要走過', async () => {
  assert.match((await checking('{ id: "x" }', ':: a\n[[去->b]]\n:: b [結局]\n@js null.x')).errors.join(), /a\.kitan:4/);
});

test('check：@include 進來的即時區塊也要檢查', async () => {
  assert.match((await checking('{ id: "x", state: { n: null } }', ':: a [結局]\n@include b\n:: b\n{live: $n.x}')).errors.join(), /^a\.kitan:4（b）/);
});

test('check：重新開始之前走過的段落要算走過', async () => {
  assert.equal((await checking('{ id: "x" }', ':: a\n+ x -> b\n:: b\n+ 重來\n  @restart', { runs: 1, steps: 10 })).stats.visited, 2);
});

test('check：加引號的名稱與先寫的具名參數不該誤報', async () => {
  assert.deepEqual((await checking('{ id: "x", scenes: { "大 廳": {} } }', ':: a [結局]\n@scene "大 廳"\n@bgm volume=0.5 stop')).errors, []);
});

test('check：同一個 @include 斷掉只報一次', async () => {
  assert.equal((await checking('{ id: "x" }', ':: a [結局]\n@include 沒有')).errors.length, 1);
});

// ===========================================================================
// 0.0.2 修正時補的
// ===========================================================================

test('狀態：自己放回自己、包一層再放回自己，都要擋', () => {
  const store = new Store();
  store.declare({ a: { b: [] }, c: null });
  for (const bad of [() => (store.state.c = store.state), () => (store.state.c = { x: store.state }), () => store.state.a.b.push(store.state.a), () => store.state.a.b.push([{ y: store.state.a }])]) {
    assert.throws(bad, /繞一圈/);
  }
  const loop = {};
  loop.me = loop;
  assert.throws(() => (store.state.c = loop), /繞一圈/);
  store.state.c = store.state.a; // 兩個地方放同一個東西是可以的
  assert.deepEqual(store.snapshot(), { a: { b: [] }, c: { b: [] } });
});

test('狀態：刪掉宣告過的欄位後讀得到 undefined，也能再寫回來；沒宣告過的仍然報錯', () => {
  const store = new Store();
  store.declare({ 目標: 1 });
  delete store.state.目標;
  assert.equal(store.state.目標, undefined);
  store.state.目標 = 2;
  assert.equal(store.state.目標, 2);
  assert.throws(() => store.state.目摽, /是不是要用「目標」/);
});

test('存檔：新版加的欄位要補上，玩家清空的不補；讀檔後再存一次也一樣', () => {
  const story = ':: a\n+ 清\n  @js $包 = {}; delete $人.顏';
  const v1 = boot(story, { version: 1, state: { 包: { 傘: 1 }, 人: { 顏: { 交情: 1 }, 陳: { 交情: 1 } } } });
  pick(v1, '清');
  const v2 = boot(story, { version: 2, state: { 包: { 傘: 1, 新傘: 1 }, 人: { 顏: { 交情: 1 }, 陳: { 交情: 1, 欠: 0 } } } });
  savesOf(v2).import(savesOf(v1).export());
  const want = { 包: { 新傘: 1 }, 人: { 陳: { 交情: 1, 欠: 0 } } };
  const now = () => ({ 包: v2.store.snapshot().包, 人: v2.store.snapshot().人 });
  assert.deepEqual(now(), want);
  const saves = savesOf(v2);
  saves.import(saves.export());
  assert.deepEqual(now(), want);
});

test('存檔：讀進來的值不合規則時，那一格用預設值，其他照舊', () => {
  const def = { stats: { 體力: { min: 0, max: 100, start: 80 }, 職業: { options: ['渡工', '廚子'] }, 總和: { computed: (S) => S.體力 + 1 } }, shape: { 人: { '*': { 交情: { min: 0, max: 10 } } } }, state: { 人: { 顏: { 交情: 2 } } } };
  const E = boot(':: a', def);
  assert.equal(E.S.職業, '渡工');
  const saves = savesOf(E);
  saves.import(tamper(saves, (s) => Object.assign(s.state, { 體力: '很多', 職業: '船長', 總和: 5, 人: { 顏: { 交情: 99 } } })));
  assert.deepEqual([E.S.體力, E.S.職業, E.S.總和, E.S.人.顏.交情], [80, '渡工', 81, 10]);
});

test('存檔：load 監聽者丟錯後，回上一步的歷史也還在', () => {
  let bad = false;
  const E = boot(BOX, { ...boxDef, on: { load() { if (bad) throw new Error('壞'); } } });
  const saves = savesOf(E);
  const old = saves.export();
  pick(E, '玩');
  pick(E, '玩');
  bad = true;
  caught(() => saves.import(old));
  assert.equal(E.S.錢, 7);
  assert.ok(E.back() && E.back());
  assert.equal(E.S.錢, 5);
});

test('存檔：連續兩次自動存檔不會搶同一格，時間也分得出先後', async () => {
  const E = boot(BOX, boxDef);
  const saves = savesOf(E);
  const both = [saves.auto()];
  pick(E, '玩');
  both.push(saves.auto());
  await Promise.all(both);
  const list = (await saves.list()).sort((a, b) => b.when - a.when);
  assert.deepEqual(list.map((s) => [s.slot, s.turn]), [['auto-1', 2], ['auto-0', 1]]);
  assert.ok(list.every((s) => !('gone' in s) && !('state' in s)));
});

test('存檔：狀態裡一般的 < 和 & 不能被清洗改掉', () => {
  const E = boot(BOX, { ...boxDef, state: { ...boxDef.state, 話: '1 < 2 && 3 > 2 <3 &amp;' } });
  const saves = savesOf(E);
  saves.import(saves.export());
  assert.equal(E.S.話, '1 < 2 && 3 > 2 <3 &amp;');
});

test('事件：turn:done 的監聽者丟錯只回報，不影響這一步和其他監聽者', () => {
  const errors = [];
  let heard = 0;
  const E = new Engine({ id: 't', story: ':: a\n+ 走\n  @set $n += 1', state: { n: 0 }, on: { error: (r) => errors.push(r) } });
  E.on('turn:done', () => { throw new Error('面板壞了'); });
  E.on('turn:done', () => heard++);
  assert.equal(E.start(1), true);
  assert.equal(pick(E, '走'), true);
  assert.deepEqual([E.S.n, heard, errors.length, errors[0].soft], [1, 2, 2, true]);
});

test('擲骰子：@for、@elseif、@include 裡的隨機結果，文字與選項也一致', () => {
  const story = ':: a\n@for _i of random(1, 4)\n  [甲] 第{_i}\n  @if chance(30)\n    門{_i}開\n    + 進{_i}\n  @elseif chance(50)\n    窗{_i}開\n    + 爬{_i}\n  @end\n@end\n@include b\n:: b\n@if either(true, false)\n  燈亮\n  + 關燈\n@end';
  for (let seed = 0; seed < 100; seed++) {
    const E = new Engine({ id: 't', story });
    E.start(seed);
    const said = [...text(E).matchAll(/([門窗])(\d)開|燈亮/g)].map((m) => (m[1] ? `${m[1] === '門' ? '進' : '爬'}${m[2]}` : '關燈'));
    assert.deepEqual(labels(E), said, `種子 ${seed}`);
  }
});

test('編譯器：[[連結]] 與選項裡的跳脫、引號、右括號', () => {
  const links = (source) => compile(source).passages[0].links.map((l) => l.target);
  assert.deepEqual(links(":: a\n[[Don't look->b]] 和 [[:)->c]]"), ['b', 'c']);
  assert.deepEqual(links(':: a\n+ 箭頭 \\-> 不是跳轉'), []);
  assert.equal(boot(':: a\n+ 箭頭 \\-> 不是跳轉').menu()[0].label, '箭頭 -> 不是跳轉');
});

test('編譯器：除號、正規表示式、結尾標籤分得清楚', () => {
  const E = boot(':: a\n{$n / 2 / 1}|{($n) / 2}|{[4][0] / 2}|{/^\\d+[/}]?$/.test("12")}|{if $n / 2 > 1}大{/if}{fx 彈跳}字{/fx}', { state: { n: 4 } });
  assert.equal(text(E).replace(/<[^>]+>/g, ''), '2|2|2|true|大字');
});

test('編譯器：屬性裡的 > 和表達式不會提早結束標籤', () => {
  assert.equal(text(boot(':: a\n<b title="a > *b*" class={$n > 1 ? "x" : "y"}>粗*斜*</b>', { state: { n: 2 } })), '<p><b title="a > *b*" class="x">粗<em>斜</em></b></p>');
});

test('編譯器：合起來才錯的宣告，在巢狀區塊裡也指得到行', () => {
  const source = ':: a\n@js const t = 1\n@if true\n  @js const t = 2\n  @js const t = 3\n@end';
  assert.throws(() => compile(source, '章.kitan'), (e) => e.message.startsWith('章.kitan:5 '));
});

test('錯誤位置：actions 出錯時說得出是哪個行動', () => {
  const errors = [];
  const E = boot(':: a\n字', { actions: { 睡: { label: '睡', run() { throw new Error('床壞了'); } } }, on: { error: (r) => errors.push(r.where) } });
  pick(E, '睡');
  assert.deepEqual(errors, ['行動 睡']);
});

// ===========================================================================
// 6. 效能
// ===========================================================================

test('效能：歷史 200 步時，每一步與 undo 的耗時不隨狀態大小成長', (t) => {
  const story = `:: 甲
字 {$k1}
@for _i of 5
  + 選{_i}
    @cost 5m
    @js for (let i = 0; i < 10; i++) S['k' + i * 7] += 1
    做了{_i}。
@end
+ 走 -> 乙
:: 乙
到了。
+ 回 -> 甲`;
  const measure = (count, kind) => {
    const keys = Array.from({ length: count }, (_, i) => `k${i}`);
    const fields = kind === 'stats' ? { stats: Object.fromEntries(keys.map((k, i) => [k, { min: 0, max: 1e9, start: i }])) } : { state: Object.fromEntries(keys.map((k, i) => [k, i])) };
    const E = boot(story, { undo: 200, clock: { start: '08:00' }, ...fields });
    const next = seeded(9);
    const step = () => {
      const menu = E.menu();
      assert.equal(E.choose(menu[next(menu.length)].id), true);
    };
    for (let i = 0; i < 400; i++) step();
    const base = E.store.snapshot();
    const timed = (fn) => {
      const start = performance.now();
      for (let i = 0; i < 200; i++) fn();
      return (performance.now() - start) / 200;
    };
    const forward = timed(step);
    assert.equal(E.store.steps, 200);
    const undo = timed(() => assert.ok(E.back()));
    assert.deepEqual(E.store.snapshot(), base);
    const saves = savesOf(E);
    const pack = timed(() => saves.pack());
    t.diagnostic(`${kind} ${count} 欄：選單＋一步 ${forward.toFixed(4)} ms，undo ${undo.toFixed(4)} ms，存檔快照 ${pack.toFixed(3)} ms，匯出 ${(saves.export().length / 1024).toFixed(0)} KB`);
    return { forward, undo };
  };
  measure(70, 'state');
  for (const result of [measure(5000, 'state'), measure(5000, 'stats')]) {
    // 門檻放得很寬，只抓「每步複製整棵樹」這種等級的退步。
    assert.ok(result.forward < 10, `每步 ${result.forward} ms`);
    assert.ok(result.undo < 2, `undo ${result.undo} ms`);
  }
});
