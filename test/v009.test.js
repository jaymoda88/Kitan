/** 0.0.9：體質。讀檔後能往回退、圖片快取有上限、畫面靜止就不重畫。要在畫面上看的在 test/browser/checks-health.js。 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Engine, Saves, memoryBackend } from '../src/core/index.js';
import { Images, LIMITS } from '../src/view/images.js';
import { Ticker } from '../src/view/ticker.js';

const boot = (story, def = {}) => {
  const E = new Engine({ id: 't', story, ...def });
  E.start(1);
  return E;
};
const pick = (E, label) => E.choose(E.menu().find((item) => item.label === label).id);
const plain = (value) => JSON.parse(JSON.stringify(value));
const STORY = ':: 起\n{$次}\n+ 加\n  @set $次 += 1\n  @do $袋.push({ n: $次 })\n  加到 {$次}\n+ 搬\n  @do $袋[0].n = 99\n  @do $箱.a = $袋.shift()\n+ 走 -> 二\n\n:: 二\n到了\n+ 回 -> 起';
const DEF = { state: { 次: 0, 袋: [], 箱: {} } };

test('讀檔後能一步一步退回去，每一步都跟存檔前一樣', async () => {
  const E = boot(STORY, DEF);
  const saves = new Saves(E, { backend: memoryBackend() });
  for (const label of ['加', '加', '搬', '走', '回', '加']) pick(E, label);
  await saves.write('slot-1');
  const labels = E.history().map(({ label }) => label);
  const states = [plain(E.store.snapshot())];
  while (E.back()) states.push(plain(E.store.snapshot()));

  const F = boot(STORY, DEF);
  const other = new Saves(F, { backend: { ...await saves.ready } });
  await other.read('slot-1');
  assert.deepEqual(F.history().map(({ label }) => label), labels);
  for (const [i, state] of states.entries()) {
    assert.deepEqual(plain(F.store.snapshot()), state, `退 ${i} 步`);
    assert.equal(F.back(), i < states.length - 1);
  }
  while (F.forward());
  assert.deepEqual(plain(F.store.snapshot()), states[0]);
  pick(F, '加');
  assert.equal(F.S.次, states[0].次 + 1);
});

test('存檔不會動到現在的遊戲，也不會讓畫面重跑', async () => {
  const E = boot(STORY, DEF);
  const saves = new Saves(E, { backend: memoryBackend() });
  for (const label of ['加', '加', '走']) pick(E, label);
  E.back();
  E.store.flush();
  let ran = 0;
  E.store.effect(() => { ran += 1; return [E.S.次, E.S._log.length, E.S._passage, E.canBack, E.canForward]; });
  const before = [E.store.snapshot(), E.canForward, E.history()];
  await saves.write('slot-1');
  await saves.auto();
  E.store.flush();
  assert.deepEqual([E.store.snapshot(), E.canForward, E.history()], before);
  assert.equal(ran, 1);
});

test('歷史不佔空間：文字紀錄十步只存一份；清單裡看不到它', async () => {
  const long = '很長的一段字。'.repeat(200);
  const E = boot(`:: 起\n${long}\n+ 走 -> 起`, { flow: 'log' });
  const saves = new Saves(E, { backend: memoryBackend() });
  for (let i = 0; i < 40; i++) pick(E, '走');
  await saves.write('slot-1');
  const kept = await saves.get('slot-1');
  assert.equal(kept.past.steps.length, 10);
  assert.ok(JSON.stringify(kept.past).length < JSON.stringify(kept.state).length * 0.6, '十步的歷史比現在的狀態還小');
  assert.equal('past' in (await saves.list())[0], false);
  assert.ok(!saves.export().includes('"past"'));
  assert.ok(!(await saves.exportAll()).includes('"past"'));
});

test('不接的時候：別人給的檔案、改過欄位、設成不留、段落不見了', async () => {
  const E = boot(STORY, DEF);
  const saves = new Saves(E, { backend: memoryBackend() });
  for (const label of ['加', '走', '回', '加']) pick(E, label);
  await saves.write('slot-1');
  const save = await saves.get('slot-1');
  const load = async (story, def, one = save, options = {}) => {
    const F = boot(story, def);
    const backend = memoryBackend();
    await backend.set('slot-1', one);
    await new Saves(F, { backend, ...options }).read('slot-1');
    return F;
  };
  assert.equal((await load(STORY, DEF)).history().length, 5);
  assert.equal((await load(STORY, DEF, { ...save, foreign: true })).canBack, false, '整包匯入的');
  const newer = await load(STORY, { state: { ...DEF.state, 新的: { 級: 1 } } });
  assert.deepEqual([newer.canBack, newer.S.新的.級, newer.S.次], [false, 1, 2], '多了欄位');
  assert.equal((await load(STORY.replaceAll(':: 二', ':: 三').replaceAll('-> 二', '-> 三'), DEF)).history().length, 2, '「二」不見了，只剩它之後的');
  const none = new Saves(E, { backend: memoryBackend(), history: 0 });
  await none.write('slot-1');
  assert.equal((await none.get('slot-1')).past, undefined);
  assert.equal(JSON.parse(none.keep()).past.steps.length, 4, '重新整理用的一定留');
});

test('狀態很大時少留幾步，起點的說明還是對的', () => {
  const E = boot(':: 起\n{$n}\n+ 走\n  @set $n += 1\n  @set $大 = "字".repeat(300) + $n', { state: { n: 0, 大: '' } });
  for (let i = 0; i < 6; i++) pick(E, '走');
  const all = E.store.tail(10);
  const some = E.store.tail(10, 1500);
  assert.ok(some.steps.length > 0 && some.steps.length < all.steps.length);
  assert.deepEqual(some.base, all.steps[some.steps.length].note);
  assert.deepEqual(E.store.tail(10), all, '看過一次不會變');
});

/** 假的瀏覽器：圖片馬上載好，大小寫在檔名裡。 */
function fakes(run) {
  const old = [globalThis.Image, globalThis.document];
  globalThis.Image = class {
    set src(url) {
      [this.naturalWidth, this.naturalHeight] = /(\d+)x(\d+)/.exec(url).slice(1).map(Number);
      this.onload();
    }
  };
  const ctx = { drawImage() {}, fillRect() {} };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    return run(new Images({ asset: (path) => path, warn() {} }));
  } finally {
    [globalThis.Image, globalThis.document] = old;
  }
}

test('圖片快取有上限，正在用的和剛用過的不會被丟掉', () => {
  fakes((images) => {
    const file = (i) => `${i}-1000x2000.png`; // 一張 8 MB
    const me = {};
    images.hold(me, [{ path: file(0), tint: '#f00' }]);
    images.styled(file(0), { tint: '#f00' });
    const mine = images.styled(file(0), { tint: '#f00' });
    for (let i = 1; i < 200; i++) images.styled(file(i), { tint: '#f00' }), images.styled(file(i), { tint: '#f00' });
    const { loaded, styled } = images.memory;
    assert.ok(loaded <= LIMITS.loaded && loaded > LIMITS.loaded / 2, `${loaded}`);
    assert.ok(styled <= LIMITS.styled && styled > LIMITS.styled / 2, `${styled}`);
    assert.equal(images.styled(file(0), { tint: '#f00' }), mine, '正在用的還是同一張');
    images.hold(me);
    for (let i = 200; i < 300; i++) images.styled(file(i), { tint: '#f00' });
    assert.deepEqual([mine.width, mine.height], [0, 0], '被丟掉的畫布要歸零');
    assert.notEqual(images.styled(file(0), { tint: '#f00' }), mine, '不用了就會丟');
  });
});

test('動畫迴圈：說不會動就停，說幾毫秒後再畫就等到那時候', () => {
  const old = [globalThis.requestAnimationFrame, globalThis.setTimeout, globalThis.clearTimeout];
  let [now, frame, timer] = [0, null, null];
  globalThis.requestAnimationFrame = (run) => ((frame = run), 1);
  globalThis.setTimeout = (run, ms) => ((timer = { run, at: now + ms }), 1);
  globalThis.clearTimeout = () => (timer = null);
  const go = (ms) => {
    for (const end = now + ms; now < end; now += 16) {
      if (timer && timer.at <= now) timer.run(timer = null);
      const run = frame;
      frame = null;
      run?.(now);
    }
  };
  try {
    const ticker = new Ticker();
    const count = { 靜: 0, 眨: 0 };
    const still = ticker.add({ draw: () => ((count.靜 += 1), false) });
    go(1000);
    assert.deepEqual([count.靜, frame, timer], [1, null, null]);
    still.invalidate();
    go(1000);
    assert.equal(count.靜, 2);
    const blink = ticker.add({ draw: () => ((count.眨 += 1), 500) });
    go(2100);
    assert.ok(count.眨 >= 4 && count.眨 <= 6, `${count.眨}`);
    assert.equal(count.靜, 2, '別人在動，不用跟著畫');
    ticker.setMotion('off');
    go(1000);
    const off = count.眨;
    go(1000);
    assert.equal(count.眨, off);
    blink.stop();
    ticker.setMotion('full');
    let many = 0;
    ticker.add({ draw: () => void (many += 1) });
    go(1000);
    assert.ok(many >= 25 && many <= 35, `沒回傳的照樣一直畫：${many}`);
  } finally {
    [globalThis.requestAnimationFrame, globalThis.setTimeout, globalThis.clearTimeout] = old;
  }
});

// 開發伺服器 ----------------------------------------------------------------

test('kitan dev：只改 CSS 不重新整理；換同名的圖、改劇本會；劇本寫壞再修好也會', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-dev-'));
  const write = (file, text) => writeFile(path.join(root, file), text);
  for (const dir of ['story', 'assets']) await mkdir(path.join(root, dir));
  await write('kitan.json', '{"title":"試","id":"dev","fonts":false}');
  await write('story/a.kitan', ':: 起\n第一版\n');
  await write('style.css', '.a { color: red }');
  await write('assets/x.svg', '<svg/>');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [fileURLToPath(new URL('../tools/cli.js', import.meta.url)), 'dev', root, '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  const stop = new AbortController();
  try {
    await new Promise((resolve, reject) => {
      child.stdout.on('data', (text) => String(text).includes('http://') && resolve());
      child.stderr.on('data', (text) => reject(new Error(String(text))));
    }).catch((error) => {
      if (!/EPERM/.test(error.message)) throw error;
      t.skip('這裡不准開連接埠');
      stop.abort();
    });
    if (stop.signal.aborted) return;
    child.stderr.removeAllListeners('data');
    const at = `http://localhost:${port}`;
    const page = await (await fetch(at)).text();
    assert.ok(page.includes('第一版') && page.includes('__kitanStory='));
    const reader = (await fetch(`${at}/__kitan`, { signal: stop.signal })).body.getReader();
    await reader.read();
    const next = async () => /event: (\w+)/.exec(new TextDecoder().decode((await reader.read()).value))[1];
    const after = async (file, text) => {
      await new Promise((resolve) => setTimeout(resolve, 250)); // 等上一次的檔案通知都到齊
      await write(file, text);
      return next();
    };
    assert.equal(await after('style.css', '.a { color: blue }'), 'style');
    assert.match(await (await fetch(`${at}/__kitan.css`)).text(), /color: blue/);
    assert.match(await (await fetch(at)).text(), /color: blue/, '之後手動重新整理也是新的');
    assert.equal(await after('assets/x.svg', '<svg id="b"/>'), 'change');
    assert.equal(await after('story/a.kitan', ':: 起\n第二版\n'), 'change');
    assert.ok((await (await fetch(at)).text()).includes('第二版'));
    assert.equal(await after('story/a.kitan', ':: 起\n{if\n'), 'change');
    assert.equal(await after('story/a.kitan', ':: 起\n第三版\n'), 'change');
    assert.ok((await (await fetch(at)).text()).includes('第三版'));
  } finally {
    stop.abort();
    child.kill();
    await rm(root, { recursive: true, force: true });
  }
});
