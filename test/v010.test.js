/** 0.0.10：舞台上的多個角色、可以點的場景。要在畫面上看的在 test/browser/checks-stage.js。 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Engine, Saves, memoryBackend } from '../src/core/index.js';
import { spread } from '../src/view/stage.js';
import { covered, shapeOf } from '../src/view/areas.js';
import { check } from '../tools/check.js';
import { openProject } from '../tools/project.js';

const boot = (story, def = {}) => {
  const E = new Engine({ id: 't', story, ...def });
  E.start(1);
  return E;
};
const pick = (E, label) => E.choose(E.menu().find((item) => item.label === label).id);
const plain = (value) => JSON.parse(JSON.stringify(value));
const people = { size: [10, 20], layers: [] };
const actors = {
  顏: { ...people, name: '顏姨', looks: { 平靜: {}, 微笑: { mouth: 'smile' }, 生氣: { brow: 'firm' } } },
  陳: { ...people, name: '老陳', looks: { 笑: { mouth: 'smile' } } },
};
const at = (E, id) => plain(E.S._stage[id]);

test('@show：上場、改位置和表情，沒寫到的維持原樣', () => {
  const E = boot(':: 起\n@show 顏 微笑 at=左 from=右\n@show 陳 at=80 flip\n哈囉\n+ 換\n  @show 顏 brow=up\n+ 走\n  @show 顏 生氣 at=中\n  @show 陳 flip=false', { actors });
  assert.deepEqual(Object.keys(E.S._stage), ['顏', '陳']);
  assert.deepEqual(at(E, '顏'), { at: 22, look: { mouth: 'smile' }, flip: false, from: 'right' });
  assert.deepEqual(at(E, '陳'), { at: 80, look: {}, flip: true, from: null });
  pick(E, '換');
  assert.deepEqual(at(E, '顏').look, { mouth: 'smile', brow: 'up' });
  pick(E, '走');
  assert.deepEqual(at(E, '顏'), { at: 50, look: { brow: 'firm' }, flip: false, from: 'right' });
  assert.equal(at(E, '陳').flip, false);
  E.back();
  assert.equal(at(E, '陳').flip, true);
});

test('@hide 和 @look 指名；換段落還在台上', () => {
  const E = boot(':: 起\n@show 顏\n@show 陳\n嗨\n+ 走 -> 二\n\n:: 二\n@look 陳 笑\n@hide 顏\n到了\n+ 清\n  @hide all', { actors });
  pick(E, '走');
  assert.deepEqual(Object.keys(E.S._stage), ['陳']);
  assert.deepEqual(at(E, '陳').look, { mouth: 'smile' });
  pick(E, '清');
  assert.deepEqual(plain(E.S._stage), {});
});

test('說話的人是 _talk，表情跟著台詞換；只有旁白就沒有人在說話', () => {
  const E = boot(':: 起\n@show 顏\n@show 陳\n[顏 微笑] 早。\n[陳 笑] 早。\n+ 說\n  [顏 生氣] 你遲到了。\n+ 路人\n  [路人] 借過。\n+ 旁白\n  沒有人說話。\n+ 沒字\n  @set $a = 1', { actors, state: { a: 0 } });
  assert.equal(E.S._talk, '陳');
  assert.deepEqual([at(E, '顏').look, at(E, '陳').look], [{ mouth: 'smile' }, { mouth: 'smile' }]);
  pick(E, '說');
  assert.equal(E.S._talk, '顏');
  assert.deepEqual(at(E, '顏').look, { brow: 'firm' });
  assert.match(E.S._log.at(-1).html, /m-mood is-posed">生氣/);
  pick(E, '旁白');
  assert.equal(E.S._talk, null);
  pick(E, '說');
  pick(E, '路人');
  assert.equal(E.S._talk, null);
});

test('台詞裡的表情不是 looks 裡的，就照舊印字、不動立繪', () => {
  const E = boot(':: 起\n@show 顏 微笑\n[顏 小聲] 噓。\n[陳 笑] 我不在台上。', { actors });
  assert.deepEqual(at(E, '顏').look, { mouth: 'smile' });
  assert.match(E.S._log[0].html, /<i class="m-mood">小聲/);
  assert.match(E.S._log[0].html, /<i class="m-mood">笑/);
  assert.equal(E.S._talk, '顏');
  assert.match(E.S._log[0].html, /m-who">顏姨/, '沒有寫成 NPC 的，用立繪的名字');
});

test('後面寫的 @show、@look 蓋過前面台詞的表情', () => {
  const E = boot(':: 起\n@show 顏\n[顏 微笑] 早。\n@look 顏 生氣\n……', { actors });
  assert.deepEqual(at(E, '顏').look, { brow: 'firm' });
});

test('寫錯會說哪裡錯、有哪些可以用', () => {
  for (const [line, want] of [
    ['@show', /後面要有立繪的名稱/],
    ['@show 嚴', /立繪「嚴」/],
    ['@show 顏 微哭', /表情組合「微哭」/],
    ['@show 顏 at=上面', /舞台位置「上面」/],
    ['@show 顏 at=120', /0 到 100/],
    ['@show 顏 from=天上', /進場的方向「天上」/],
    ['@show 顏 陳', /表情組合「陳」/],
    ['@show 顏 微笑 陳', /一次只能讓一個人/],
    ['@hide', /@hide all/],
    ['@hide 嚴', /立繪「嚴」/],
    ['@look 顏 微笑', /不在舞台上/],
  ]) assert.throws(() => boot(`:: 起\n${line}\n嗨`, { actors }), want, line);
});

test('只有一個主角的遊戲照舊：@look 改右邊那格，_actor 是主角', () => {
  const E = boot(':: 起\n@look 微笑\n嗨', { actor: { ...people, looks: { 微笑: { mouth: 'smile' } } } });
  assert.equal(E.S._actor, 'hero');
  assert.deepEqual(plain(E.S._look), { mouth: 'smile' });
  assert.equal(boot(':: 起\n@show 顏\n嗨', { actor: people, actors }).S._actor, 'hero', '主角留在右邊');
  const F = boot(':: 起\n嗨\n+ 換\n  @actor none\n+ 回\n  @actor 陳', { actors });
  assert.equal(F.S._actor, '顏');
  pick(F, '換');
  assert.equal(F.S._actor, null);
  pick(F, '回');
  assert.equal(F.S._actor, '陳');
  assert.equal(boot(':: 起\n@show 顏\n嗨', { actors }).S._actor, null, '用舞台的遊戲，右邊不要自己冒出一個人');
});

test('存檔讀檔：台上的人、表情、誰在說話都回來；0.0.9 的存檔沒有舞台也讀得進來', async () => {
  const story = ':: 起\n@show 顏 at=左\n[顏 微笑] 早。\n+ 走\n  @hide all\n  走了。';
  const E = boot(story, { actors });
  const backend = memoryBackend();
  const saves = new Saves(E, { backend });
  await saves.write('slot-1');
  const before = plain(E.store.snapshot());
  pick(E, '走');
  await saves.read('slot-1');
  assert.deepEqual(plain(E.store.snapshot()), before);
  assert.equal(E.S._talk, '顏');

  const [key] = (await backend.keys()).filter((one) => /slot-1$/.test(one));
  const old = await backend.get(key);
  assert.ok(old.state._stage, '存檔的樣子變了，這裡要跟著改');
  delete old.state._stage;
  delete old.state._talk;
  delete old.past;
  await backend.set(key, old);
  await saves.read('slot-1');
  assert.deepEqual(plain(E.S._stage), {});
  pick(E, '走');
  assert.equal(E.S._talk, null);
});

test('沒寫 at 的平均分開站', () => {
  const xs = (...list) => spread(list.map((x) => ({ at: x }))).map(Math.round);
  assert.deepEqual(xs(null), [50]);
  assert.deepEqual(xs(null, null), [28, 72]);
  assert.deepEqual(xs(null, null, null), [17, 50, 83]);
  assert.deepEqual(xs(10, null), [10, 72]);
});

test('@click：選項帶著熱區的名字，其他規則照舊', () => {
  const E = boot(':: 起\n{$n}\n+ 看窗外\n  @click 窗\n  外面在下雨。\n* 開門\n  @click 門 only\n  @need $n > 0 :: 門鎖著\n  開了。\n@for _x of [\'甲\',\'乙\']\n+ 找{_x}\n  @click {_x}\n@end', { state: { n: 0 } });
  const by = Object.fromEntries(E.menu().map((item) => [item.label, item]));
  assert.deepEqual(by.看窗外.click, { at: '窗', only: false });
  assert.deepEqual(by.開門.click, { at: '門', only: true });
  assert.ok(by.開門.locked);
  assert.deepEqual(by.找乙.click, { at: '乙', only: false });
  assert.equal(E.choose(by.開門.id), false);
});

test('@click 只能寫在選項底下；actions 也能寫 click', () => {
  assert.throws(() => boot(':: 起\n@click 窗\n嗨'), /@click 只能寫在選項底下/);
  const E = boot(':: 起\n@scene 房間\n嗨', { scenes: { 房間: { size: [10, 10], layers: [], areas: { 窗: [0, 0, 5, 5] } } }, actions: { 看窗: { label: '看窗', where: ['房間'], click: '窗 only', run() {} } } });
  assert.deepEqual(E.menu()[0].click, { at: '窗', only: true });
});

test('多邊形的熱區算得出外框；細長斜線多邊形不會誤判成被蓋住', () => {
  assert.deepEqual(shapeOf([1, 2, 3, 4]), { box: [1, 2, 3, 4], points: null });
  assert.deepEqual(shapeOf([[10, 0], [20, 10], [0, 10]]).box, [0, 0, 20, 10]);
  const thin = [[0.85, 0], [1, 0], [0.15, 1], [0, 1]]; // 只佔外框 15% 面積
  const node = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };
  const other = {};
  const oldDoc = globalThis.document;
  try {
    // 只有斜線裡面是 node，外面全是別的元素：其實完全沒被蓋住
    globalThis.document = {
      elementFromPoint: (x, y) => {
        const u = x / 100 + y / 100;
        return u >= 0.85 && u <= 1.15 ? node : other;
      },
    };
    assert.equal(covered(node, thin), false);
    globalThis.document = { elementFromPoint: () => other };
    assert.equal(covered(node, thin), true);
  } finally {
    globalThis.document = oldDoc;
  }
});

async function runCheck(t, storyText, gameBody = '', extraFiles = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'mise-v010-check-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const baseGame = `import { defineGame } from 'mise-engine';\nexport default defineGame({\n  id: 't',\n  actors: {\n    顏: { name: '顏姨', size: [10, 20], looks: { 微笑: {} }, layers: [] },\n  },\n  scenes: {\n    房: { size: [100, 100], layers: [], areas: { 窗: [10, 10, 20, 20] } },\n  },\n  npcs: { 明: { name: '阿明', schedule: () => ({ at: '房' }) } },\n${gameBody}\n});\n`;
  let at = null;
  let story = storyText;
  if (story.includes('«»')) {
    at = `a.mise:${story.slice(0, story.indexOf('«»')).split('\n').length}`;
    story = story.replace('«»', '');
  }
  const files = { 'game.js': baseGame, 'story/a.mise': `${story}\n+ 走 -> 末\n\n:: 末 [結局]\n完。\n`, ...extraFiles };
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  return { at, ...(await check(await openProject(root), { runs: 4, steps: 20 })) };
}

test('mise check：舞台指令、台詞表情、@click 與熱區形狀都要抓得到錯，正確寫法不誤報', async (t) => {
  const clean = await runCheck(t, ':: 起\n@scene 房\n@show 顏 微笑 at=左 from=右\n[顏 微笑] 早。\n+ 看窗\n  @click 窗\n  看。');
  assert.deepEqual([...clean.errors, ...clean.notes], []);

  const cases = [
    ['@show 不存在的立繪', ':: 起\n«»@show 嚴', '', {}, 'errors', /立繪「嚴」/],
    ['@show 錯表情', ':: 起\n«»@show 顏 微哭', '', {}, 'errors', /表情組合「微哭」/],
    ['@show 錯位置名', ':: 起\n«»@show 顏 at=上面', '', {}, 'errors', /舞台位置「上面」/],
    ['@show 位置超界', ':: 起\n«»@show 顏 at=120', '', {}, 'errors', /0 到 100/],
    ['@show 錯進場方向', ':: 起\n«»@show 顏 from=天上', '', {}, 'errors', /進場的方向「天上」/],
    ['@hide 不存在的立繪', ':: 起\n«»@hide 嚴', '', {}, 'errors', /立繪「嚴」/],
    ['@look 舞台角色錯表情', ':: 起\n@show 顏\n«»@look 顏 微哭', '', {}, 'errors', /表情組合「微哭」/],
    ['台詞表情拼錯', ':: 起\n@show 顏\n«»[顏 微哭] 嗨。', '', {}, 'notes', /沒有叫「微哭」的表情.*「微笑」/],
    ['@click 指到不存在的熱區', ':: 起\n@scene 房\n+ 看\n«»  @click 門門', '', {}, 'errors', /場景上的地方「門門」/],
    ['areas 形狀不對', ':: 起\n@scene 房\n+ 看\n  @click 窗', '  scenes: { 房: { size: [100, 100], layers: [], areas: { 窗: [10, 10, 20, 20], 壞: [1, 2] } } },', {}, 'errors', /壞.*要寫成 \[x, y, 寬, 高\]/],
    ['areas 超出場景外', ':: 起\n@scene 房\n+ 看\n  @click 窗', '  scenes: { 房: { size: [100, 100], layers: [], areas: { 窗: [10, 10, 20, 20], 外面: [500, 500, 10, 10] } } },', {}, 'errors', /外面.*整塊在場景外面/],
    ['areas 沒人用到', ':: 起\n@scene 房\n+ 看\n  @click 窗', '  scenes: { 房: { size: [100, 100], layers: [], areas: { 窗: [10, 10, 20, 20], 沒用: [0, 0, 10, 10] } } },', {}, 'notes', /沒用.*沒有選項用到/],
    ['自訂版面漏放舞台', ':: 起\n@show 顏', '', { 'layouts/default.html': '<main><div data-panel="log"></div><div data-panel="choices"></div></main>' }, 'notes', /沒有放舞台（data-panel="stage"）/],
  ];

  await Promise.all(cases.map(async ([name, story, gameBody, extra, bucket, pattern]) => {
    const res = await runCheck(t, story, gameBody, extra);
    const lines = res[bucket];
    assert.ok(lines.length > 0, `${name}：沒報出任何${bucket === 'errors' ? '錯誤' : '提醒'}`);
    if (res.at) assert.ok(lines.some((line) => line.startsWith(`${res.at} `)), `${name}：應指到 ${res.at}，實際為：\n${lines.join('\n')}`);
    assert.match(lines.join('\n'), pattern, name);
  }));
});
