import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, stat } from '../src/core/store.js';

const make = (defaults, schema, options) => {
  const store = new Store({ schema, ...options });
  store.declare(defaults);
  return store;
};

test('數值不管從哪裡寫都守住上下限', () => {
  const store = make({ 體力: 50, npc: { yen: { 信任: 5 } } }, { 體力: stat({ min: 0, max: 100 }), npc: { '*': { 信任: stat({ min: 0, max: 10 }) } } });
  store.state.體力 += 999;
  assert.equal(store.state.體力, 100);
  store.state.npc.yen.信任 -= 99;
  assert.equal(store.state.npc.yen.信任, 0);
  store.state.npc.new = { 信任: 3 };
  store.state.npc.new.信任 = 42;
  assert.equal(store.state.npc.new.信任, 10);
});

test('上限可以隨其他數值變動', () => {
  const store = make({ 力量: 3, 負重: 0 }, { 負重: stat({ min: 0, max: (S) => S.力量 * 10 }) });
  store.state.負重 = 99;
  assert.equal(store.state.負重, 30);
});

test('NaN、函式、類別實體都進不了狀態', () => {
  const store = make({ hp: 1, any: null }, { hp: stat({ min: 0 }) });
  assert.throws(() => (store.state.hp = NaN), /有限數字/);
  assert.throws(() => (store.state.hp = '5'), /必須是數字/);
  assert.throws(() => (store.state.any = () => 1), /純資料/);
  assert.throws(() => (store.state.any = { deep: new Map() }), /Map 的實體/);
  assert.equal(store.state.hp, 1);
});

test('打錯名字會報錯並提示', () => {
  const store = make({ stamina: 1 });
  assert.throws(() => store.state.stmaina, /是不是要用「stamina」/);
  assert.throws(() => (store.state.stamnia = 2), /是不是要用「stamina」/);
});

test('衍生數值隨來源更新，而且不能直接寫', () => {
  const store = make({ a: 2 }, { twice: stat({ computed: (S) => S.a * 2 }) });
  const seen = [];
  store.effect(() => seen.push(store.state.twice));
  store.state.a = 5;
  store.flush();
  assert.deepEqual(seen, [4, 10]);
  assert.throws(() => (store.state.twice = 1), /算出來的/);
});

test('effect 只在讀過的欄位改變時重跑', () => {
  const store = make({ a: 1, b: 1, list: [] });
  let runs = 0;
  const stop = store.effect(() => {
    runs++;
    void store.state.a;
  });
  store.state.b = 2;
  store.flush();
  assert.equal(runs, 1);
  store.state.a = 2;
  store.state.a = 3;
  store.flush();
  assert.equal(runs, 2);
  stop();
  store.state.a = 4;
  store.flush();
  assert.equal(runs, 2);
});

test('一個 effect 壞掉不會拖垮其他的', () => {
  const store = make({ a: 1 });
  let ok = 0;
  store.effect(() => {
    if (store.state.a > 1) throw new Error('boom');
  });
  store.effect(() => {
    ok = store.state.a;
  });
  store.state.a = 2;
  assert.throws(() => store.flush(), /boom/);
  assert.equal(ok, 2);
});

test('回上一步能還原各種陣列與物件操作', () => {
  const store = make({ bag: ['傘', '鑰匙', '信'], who: { yen: { 信任: 1 } }, n: 1 });
  const S = store.state;
  const steps = [
    () => S.bag.push('燈'),
    () => S.bag.splice(1, 1),
    () => (S.bag.length = 0),
    () => S.bag.unshift('a', 'b'),
    () => S.bag.sort(),
    () => S.bag.pop(),
    () => (S.bag[5] = '洞'),
    () => delete S.who.yen,
    () => (S.who = { chen: { 信任: 9 } }),
    () => ((S.n += 1), (S.n += 1)),
    () => (S.bag = S.bag.filter((x) => x !== '信')),
  ];
  const history = [store.snapshot()];
  for (const step of steps) {
    store.begin();
    step();
    history.push(store.snapshot());
  }
  while (store.undo()) {
    history.pop();
    assert.deepEqual(store.snapshot(), history.at(-1));
  }
  assert.equal(history.length, 1);
});

test('一步的記帳量只跟改動有關，跟狀態大小無關', () => {
  const big = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, { v: i }]));
  const store = make({ big, n: 0 });
  store.begin();
  store.state.n = 1;
  store.state.big.k42.v = -1;
  assert.equal(store.lastStepSize, 2);
});

test('讀檔會補上新版本才有的欄位', () => {
  const store = make({ a: 1, npc: { yen: { 信任: 0 }, chen: { 信任: 0 } } });
  store.replace({ a: 7, npc: { yen: { 信任: 5 } } }, { a: 1, b: 2, npc: { yen: { 信任: 0 }, chen: { 信任: 0 } } });
  assert.deepEqual(store.snapshot(), { a: 7, b: 2, npc: { yen: { 信任: 5 }, chen: { 信任: 0 } } });
});

test('唯讀期間寫入會報錯', () => {
  const store = make({ a: 1 });
  assert.throws(() => store.readonly(() => (store.state.a = 2)), /只能讀不能寫/);
  store.state.a = 3;
  assert.equal(store.state.a, 3);
});
