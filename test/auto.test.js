/** 自動播放和快轉已讀：什麼時候替玩家按、什麼時候該停。瀏覽器裡的樣子在 test/browser/checks-ui.js 第 33 項。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Engine } from '../src/core/index.js';
import { autoSystem } from '../src/view/auto.js';

/** 只給 auto.js 用得到的那一點 DOM。 */
function play(t, story, def = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const names = ['document', 'window', 'localStorage'];
  const old = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const saved = new Map();
  put('document', Object.assign(new EventTarget(), { hidden: false, activeElement: null, body: null }));
  put('window', new EventTarget());
  put('localStorage', { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) });
  const stop = new AbortController();
  t.after(() => {
    stop.abort();
    names.forEach((name, i) => (old[i] ? Object.defineProperty(globalThis, name, old[i]) : delete globalThis[name]));
  });
  const E = new Engine({ id: 't', story, ...def });
  const app = Object.assign(new EventTarget(), { querySelector: () => null, querySelectorAll: () => [] });
  const auto = autoSystem(app, { E, S: E.S, on: (name, run) => E.on(name, run), signal: stop.signal, cleanup() {} });
  E.start(1);
  const key = (type, name) => document.dispatchEvent(Object.assign(new Event(type), { key: name }));
  return { E, S: E.S, auto, key, wait: (ms) => t.mock.timers.tick(ms) };
}
/** 先走過一遍，讓這些段落都算讀過。 */
const visit = (E, ...names) => names.forEach((name) => E.go(name));

test('只剩一個能一直按的選項：快轉和自動播放都不替玩家按', (t) => {
  const { E, S, auto, wait } = play(t, ':: 店\n錢 {$錢}\n+ 買一個\n  @set $錢 -= 1\n  買了。\n\n:: 外\n外面', { state: { 錢: 100 } });
  visit(E, '外', '店');
  for (const toggle of [auto.toggleSkip, auto.toggleAuto]) {
    toggle();
    for (let i = 0; i < 40; i++) wait(500);
    assert.deepEqual([S.錢, auto.mode], [100, 'off']);
  }
});

test('只能用一次的選項、會到別段的選項照樣往下走，到分支停下', (t) => {
  const { E, S, auto, wait } = play(t, ':: 起\n一\n* 看一眼\n  看了。\n\n:: 中\n二\n+ 走 -> 完\n\n:: 完\n三\n+ 甲 -> 起\n+ 乙 -> 中');
  auto.toggleAuto();
  wait(7000);
  assert.deepEqual(Object.keys(S._once).length, 1);
  assert.equal(auto.mode, 'off');
  visit(E, '中', '完', '中');
  auto.toggleSkip();
  wait(100);
  assert.deepEqual([S._passage, auto.mode], ['完', 'off']);
});

test('兩段互相通往對方、選項通回自己：繞回來就停，不會一直轉', (t) => {
  const { E, S, auto, wait } = play(t, ':: 甲\n@set $步 += 1\n一\n+ 去 -> 乙\n\n:: 乙\n@set $步 += 1\n二\n+ 回 -> 甲\n\n:: 等\n@set $步 += 1\n三\n+ 再等 -> 等', { state: { 步: 0 } });
  visit(E, '乙', '等', '甲');
  let from = S.步;
  auto.toggleSkip();
  for (let i = 0; i < 40; i++) wait(100);
  assert.deepEqual([S._passage, S.步 - from, auto.mode], ['甲', 2, 'off']);
  visit(E, '等');
  from = S.步;
  auto.toggleSkip();
  for (let i = 0; i < 40; i++) wait(100);
  assert.deepEqual([S.步 - from, auto.mode], [1, 'off']);
});

test('寫了 @goto 但條件不符、留在原地：最多按一次', (t) => {
  const { S, auto, wait } = play(t, ':: 起\n一\n+ 敲門\n  @set $敲 += 1\n  @if $敲 > 50\n    @goto 裡\n  @end\n\n:: 裡\n開了', { state: { 敲: 0 } });
  auto.toggleAuto();
  for (let i = 0; i < 40; i++) wait(500);
  assert.ok(S.敲 <= 1, `敲了 ${S.敲} 次`);
  assert.equal(auto.mode, 'off');
});

test('有 @every 的段落：計時一直跳，自動播放照樣時間到就走', (t) => {
  const { E, S, auto, wait } = play(t, ':: 起\n@every 1s\n  @set $秒 += 1\n@end\n一\n+ 走 -> 完\n\n:: 完\n二\n+ 甲 -> 起\n+ 乙 -> 起', { state: { 秒: 0 } });
  auto.toggleAuto();
  for (let i = 0; i < 6 && S._passage === '起'; i++) {
    wait(1000);
    for (const { id } of [...S._timers]) E.tick(id);
  }
  assert.deepEqual([S._passage, auto.mode], ['完', 'off']);
});

test('按住 Ctrl 才快轉：點一下、Ctrl+C 不算，放開就停', (t) => {
  const { E, S, auto, key, wait } = play(t, ':: 甲\n一\n+ 去 -> 乙\n\n:: 乙\n二\n+ 去 -> 丙\n\n:: 丙\n三\n+ 去 -> 丁\n\n:: 丁\n四\n+ 去 -> 甲');
  visit(E, '乙', '丙', '丁', '甲');
  key('keydown', 'Control');
  wait(100);
  key('keyup', 'Control');
  wait(2000);
  assert.equal(S._passage, '甲', '只點一下');
  key('keydown', 'Control');
  key('keydown', 'c');
  wait(2000);
  assert.equal(S._passage, '甲', '組合鍵');
  key('keyup', 'Control');
  key('keydown', 'Control');
  wait(300);
  wait(80);
  assert.equal(S._passage, '乙');
  key('keyup', 'Control');
  wait(2000);
  assert.deepEqual([S._passage, auto.mode], ['乙', 'off'], '放開就停');
});

test('沒讀過的不快轉；自動播放等到一半開了視窗，會停下而不是卡在開著', (t) => {
  const { S, auto, wait } = play(t, ':: 甲\n一\n+ 去 -> 乙\n\n:: 乙\n二\n+ 去 -> 甲');
  auto.toggleSkip();
  wait(1000);
  assert.deepEqual([S._passage, auto.mode], ['甲', 'off']);
  auto.toggleAuto();
  assert.equal(auto.mode, 'auto');
  document.hidden = true;
  wait(7000);
  assert.deepEqual([S._passage, auto.mode], ['甲', 'off']);
});
