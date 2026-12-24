/** 0.0.7：聲音，還有接 React 的部分。要在畫面上看的在 test/browser/checks-sound.js 和 checks-react.js。 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { Engine, Saves, memoryBackend } from '../src/core/index.js';
import { legacy } from '../src/core/legacy.js';
import { check } from '../tools/check.js';
import { bundle, openProject } from '../tools/project.js';

const assets = Object.fromEntries(['海浪.mp3', '雨.mp3', '門.mp3', '甲.mp3', '乙.mp3', '丙.mp3', '丁.mp3'].map((name) => [name, `網址/${name}`]));
const audio = {
  tracks: { 海浪: '海浪.mp3', 雨: { src: ['雨.ogg', '雨.mp3'], volume: 0.5, loop: true } },
  groups: { 環境: ['海浪', '雨'] },
  lists: { 旅店: ['甲.mp3', { src: '乙.mp3', volume: 0.5 }, '丙.mp3', '丁.mp3'] },
};
const boot = (story = ':: 起\n+ 等', more = {}) => {
  const E = new Engine({ id: 't', story, assets, audio, ...more });
  E.start(1);
  return E;
};
/** 在一步裡執行一行指令。 */
const say = (E, line, named = {}) => {
  const [name, ...args] = line.split(' ');
  E.act(() => E.directives.get(name).call(E, null, args, named));
};
const pick = (E, label) => E.choose(E.menu().find((one) => one.label === label).id);
const playing = (E) => E.audio.wanted().map(({ key, name }) => (key === name ? key : `${key}=${name}`));

test('22 <<audio>> 的每個動作都有對應', () => {
  const E = boot();
  say(E, 'audio 海浪 play loop', { volume: 0.4, fade: '3s' });
  assert.equal(E.audio.takeFade('海浪'), 3);
  assert.deepEqual([E.audio.info('海浪').volume, E.audio.info('海浪').loop, E.audio.info('海浪').playing], [0.4, true, true]);
  say(E, 'audio 海浪 mute unloop');
  assert.deepEqual([E.audio.info('海浪').muted, E.audio.info('海浪').loop], [true, false]);
  say(E, 'audio 海浪 unmute pause');
  assert.deepEqual([E.audio.info('海浪').muted, E.audio.info('海浪').paused], [false, true]);
  const { n } = E.audio.wanted()[0];
  say(E, 'audio 海浪 play');
  assert.equal(E.audio.wanted()[0].n, n, '暫停後 play 是接著播，不是重來');
  say(E, 'audio 海浪 play');
  assert.notEqual(E.audio.wanted()[0].n, n, '不循環的再叫一次就再響一次');
  say(E, 'audio 海浪', { time: '1:30', volume: 0.1 });
  assert.deepEqual([E.audio.wanted()[0].at, E.audio.info('海浪').volume], [90, 0.1]);
  say(E, 'audio 海浪 stop');
  assert.equal(E.audio.info('海浪'), null);
  say(E, 'audio 海浪', { volume: 0.2 }); // 沒在播的，改音量不會讓它開始
  assert.equal(E.audio.info('海浪'), null);
});

test('22 群組：現成的、自己列的、:not()', () => {
  const E = boot();
  say(E, 'audio :環境 play');
  say(E, 'bgm 甲.mp3');
  say(E, 'audio 門.mp3 play');
  assert.deepEqual(playing(E), ['海浪', '雨', 'bgm=甲.mp3', '門.mp3']);
  say(E, 'audio :環境:not(雨) pause');
  assert.deepEqual([E.audio.info('海浪').paused, E.audio.info('雨').paused], [true, false]);
  say(E, 'audio :paused stop');
  assert.deepEqual(playing(E), ['雨', 'bgm=甲.mp3', '門.mp3']);
  say(E, 'audio :looped mute');
  assert.deepEqual(E.audio.wanted().map((one) => one.muted), [true, true, false]);
  say(E, 'audio :muted unmute');
  say(E, 'audio :sfx stop');
  assert.deepEqual(playing(E), ['雨', 'bgm=甲.mp3']);
  say(E, 'audio :master', { volume: 0.5 });
  assert.deepEqual(E.audio.wanted().map((one) => one.volume), [0.25, 0.5]);
  say(E, 'audio :all:not(bgm) stop');
  assert.deepEqual(playing(E), ['bgm=甲.mp3']);
  say(E, 'audio :master stop');
  assert.deepEqual(playing(E), []);
});

test('22 還沒播的也能一起先調；from 是從多大聲開始淡，只用一次', () => {
  const E = boot();
  const loaded = [];
  E.audio.driver = { info: () => ({}), load: (name) => loaded.push(name), unload() {} };
  say(E, 'audio :all:not(雨) volume=0.4 load'.replace(' volume=0.4', ''), { volume: 0.4 });
  assert.deepEqual([loaded.includes('海浪'), loaded.includes('雨'), playing(E)], [true, false, []]);
  say(E, 'audio 海浪 play', { fade: '5s', from: 0.25, volume: 0.75 });
  assert.deepEqual([E.audio.takeFade('海浪'), E.audio.takeFrom('海浪'), E.audio.takeFrom('海浪')], [5, 0.25, null]);
  say(E, 'audio 雨', { fade: '3s', from: 0.5, volume: 0.2 });
  say(E, 'audio 雨 play');
  assert.deepEqual([E.audio.takeFade('雨'), E.audio.takeFrom('雨')], [null, null], '沒在播時寫的 fade 不留到下次');
  say(E, 'audio 雨 stop');
  say(E, 'audio :all play');
  assert.deepEqual(playing(E), ['海浪'], ':all play 不會把登記過的全部放出來');
  assert.throws(() => E.audio.run('海浪', 'play', { from: 3 }), /0 到 1/);
});

test('22 播放清單：換下一首、循環、隨機不連播同一首、關掉隨機留在同一首', () => {
  const E = boot();
  const key = '清單:旅店';
  const now = () => E.audio.info(key)?.name[0];
  say(E, 'playlist 旅店 play');
  const heard = [now()];
  for (let i = 0; i < 4; i++) heard.push((E.audio.ended(key), now()));
  assert.equal(heard.join(''), '甲乙丙丁甲');
  assert.equal(E.audio.info(key).channel, 'bgm');
  E.audio.ended(key);
  say(E, 'playlist 旅店 shuffle');
  assert.equal(now(), '乙', '打開隨機時，正在播的不斷');
  const mixed = [now()];
  for (let i = 0; i < 199; i++) mixed.push((E.audio.ended(key), now()));
  for (let i = 0; i < 200; i += 4) assert.equal(new Set(mixed.slice(i, i + 4)).size, 4, '每一輪每首各一次');
  assert.ok(mixed.every((one, i) => one !== mixed[i + 1]), '連播兩次同一首');
  assert.ok(new Set(Array.from({ length: 50 }, (_, i) => mixed.slice(i * 4, i * 4 + 4).join(''))).size > 5, '每一輪順序都一樣');
  const last = now();
  say(E, 'playlist 旅店 unshuffle unloop');
  assert.equal(now(), last);
  for (let i = 0; i < 4; i++) E.audio.ended(key);
  assert.equal(E.audio.info(key), null, '不循環的播完就停');
  say(E, 'playlist 臨時 丙.mp3 丁.mp3 play');
  say(E, 'playlist 臨時 skip');
  assert.equal(E.audio.info('清單:臨時').name, '丁.mp3');
  say(E, 'playlist 臨時 stop');
  say(E, 'playlist 臨時 stop'); // 已經停了，再停一次不算錯
  assert.deepEqual(playing(E), []);
});

test('22 @bgm @ambient 照舊；同一首不重來，暫停再播接得回來', () => {
  const E = boot();
  say(E, 'bgm 甲.mp3', { volume: 0.5 });
  assert.deepEqual(JSON.parse(JSON.stringify(E.S._audio)), { bgm: { src: '甲.mp3', volume: 0.5 } }, '存檔裡的格式跟以前一樣');
  say(E, 'ambient 雨.mp3');
  say(E, 'bgm 甲.mp3');
  assert.deepEqual([E.audio.info('bgm').volume, E.audio.wanted()[0].n], [1, null]);
  say(E, 'bgm pause');
  say(E, 'bgm play');
  assert.equal(E.audio.info('bgm').playing, true);
  say(E, 'bgm stop');
  assert.deepEqual(playing(E), ['ambient=雨.mp3']);
});

test('22 狀態跟著走：讀檔接回同一首和清單位置，回上一步也退', () => {
  const E = boot(':: 起\n+ 播\n  @playlist 旅店 play shuffle\n  @audio 雨 play\n+ 停\n  @audio :all stop');
  pick(E, '播');
  for (let i = 0; i < 6; i++) E.audio.ended('清單:旅店');
  const [before, snapshot] = [playing(E), E.store.snapshot()._audio];
  const saves = new Saves(E, { backend: memoryBackend() });
  const text = saves.export();
  pick(E, '停');
  assert.deepEqual(playing(E), []);
  E.back();
  assert.deepEqual([playing(E), E.store.snapshot()._audio], [before, snapshot]);
  const F = boot();
  new Saves(F, { backend: memoryBackend() }).import(text);
  assert.deepEqual(playing(F), before);
  F.audio.ended('清單:旅店');
  E.audio.ended('清單:旅店');
  assert.deepEqual(playing(F), playing(E), '下一首也一樣');
});

test('22 改過的存檔：格式不對的不播，也不去抓外面的網址', () => {
  const E = boot();
  const saves = new Saves(E, { backend: memoryBackend() });
  const save = saves.pack();
  save.state._audio = { bgm: { src: 'https://example.com/追蹤.mp3', volume: 1 }, 海浪: null, 雨: { src: '雨', volume: 'x' }, '清單:旅店': { list: '旅店', i: -1, volume: 1 }, '清單:外': { list: '外', tracks: ['https://example.com/a.mp3'], i: 0, volume: 1 }, '清單:沒有': { list: '沒有', i: 0, volume: 1 }, '門.mp3': { src: '門.mp3', volume: 1, loop: true } };
  saves.import(JSON.stringify(save));
  assert.deepEqual(playing(E), ['門.mp3']);
});

test('22 播完換段落：走開了就不算，算一步，能退回去', () => {
  const E = boot(':: 起\n+ 聽\n  @audio 門.mp3 play goto=完\n+ 走 -> 別處\n\n:: 別處\n+ 等\n\n:: 完\n結束');
  pick(E, '聽');
  assert.deepEqual([E.audio.cues(), E.audio.info('門.mp3').loop], [['門.mp3'], false]);
  pick(E, '走');
  assert.deepEqual(E.audio.cues(), []);
  E.back();
  assert.equal(E.audio.ended('門.mp3'), true);
  assert.deepEqual([E.S._passage, playing(E)], ['完', []]);
  E.back();
  assert.equal(E.S._passage, '起');
});

test('22 寫錯時說得出是什麼', () => {
  const E = boot(undefined, { on: {} });
  for (const [line, named, want] of [
    ['audio 海狼 play', {}, /海浪/], ['audio 海浪 plya', {}, /plya/], ['audio', {}, /後面要有聲音的名稱/], ['audio :環竟 play', {}, /:環境/],
    ['playlist 旅館 play', {}, /旅店/], ['playlist 旅店 甲.mp4 play', {}, /甲\.mp3/], ['audio 海浪 play', { volume: 5 }, /0 到 1/], ['audio 海浪 play', { fade: '三秒' }, /看不懂時間/],
    ['audio 海浪 play', { valume: 1 }, /volume/], ['audio 海浪 play', { channel: '人聲' }, /ambient/], ['bgm', {}, /後面要有聲音檔/],
  ]) assert.throws(() => say(E, line, named), want, line);
  for (const bad of [{ tracks: { bgm: '甲.mp3' } }, { tracks: { 'a b': '甲.mp3' } }, { tracks: { 空: '' } }, { lists: { 空: [] } }, { groups: { all: ['甲.mp3'] } }]) assert.throws(() => boot(undefined, { audio: bad }), /audio/);
});

test('22 模組能加音軌、拿掉音軌', () => {
  const E = new Engine({ id: 't', story: ':: 起\n字', assets, audio }, { mods: [{ audio: { tracks: { 海浪: '丁.mp3', 雨: false }, lists: { 新: ['甲.mp3'] } } }] });
  assert.deepEqual([E.audio.track('海浪').sources, E.audio.track('雨'), [...E.audio.lists.keys()]], [['丁.mp3'], null, ['旅店', '新']]);
});

const made = [];
after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));
async function checking(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-007-'));
  made.push(root);
  for (const [file, text] of Object.entries({ 'assets/甲.mp3': 'x', 'assets/乙.mp3': 'x', ...files })) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
  return check(await openProject(root), { runs: 6, steps: 30 });
}

test('22 kitan check：打錯的聲音、群組、清單、目標段落、game.js 裡的檔案都指得出來', async () => {
  const story = ':: 起\n@audio 甲.mpe play\n@audio :環竟 stop\n@playlist 旅館 play\n@bgm 丙.mp3\n@audio 甲.mp3 play goto=沒有\n@audio {"甲" + ".mp3"} play\n+ 等';
  const { errors } = await checking({ 'story/a.kitan': story, 'game.js': 'export default { id: "t", audio: { tracks: { 海: "海.mp3" }, groups: { 環境: ["海", "山"] }, lists: { 旅店: ["甲.mp3", "丁.mp3"] } } };' });
  for (const want of [/a\.kitan:2 .*甲\.mp3/, /a\.kitan:3 .*:環境/, /a\.kitan:4 .*旅店/, /a\.kitan:5 .*丙\.mp3/, /a\.kitan:6 .*沒有/, /tracks「海」/, /groups「環境」.*山/, /lists「旅店」.*丁\.mp3/]) assert.ok(errors.some((one) => want.test(one)), `${want}\n${errors.join('\n')}`);
  assert.ok(!errors.some((one) => /a\.kitan:7/.test(one)));
});

test('22 kitan check：只靠「播完換段落」往下走的也走得到', async () => {
  const { errors, stats } = await checking({ 'story/a.kitan': ':: 起\n@audio 甲.mp3 play goto=二\n聽。\n\n:: 二\n@playlist 臨時 甲.mp3 乙.mp3 play goto=三\n@playlist 臨時 skip\n聽。\n\n:: 三 [結局]\n完' });
  assert.deepEqual([errors, stats.visited], [[], 3]);
});

test('22 舊寫法的提示直接給出 Kitan 的寫法', () => {
  const [one, two, three] = ['<<audio "sea" volume 0.5 loop play>>', '<<audio "sea" fadeoverto 5 0.2>>', '<<masteraudio stop>>'].map((text) => legacy(text)[0].text);
  assert.match(one, /@audio sea volume=0\.5 loop play$/);
  assert.match(two, /@audio sea volume=0\.2 fade=5s$/);
  assert.match(three, /@audio :master stop$/);
});

// ---- React 與自己畫的選項、設定 ----

test('groups 標 quiet：沒印字的選項不留下紀錄，有印字的照留', () => {
  const story = ':: 起\n開頭\n@group 零件\n+ 裝上\n  @set $x = 1\n+ 敲一下\n  很響。\n@group\n+ 等';
  const E = new Engine({ id: 't', story, state: { x: 0 }, groups: { 零件: { quiet: true } } });
  E.start(1);
  const pick = (label) => E.choose(E.menu().find((one) => one.label === label).id);
  const labels = () => E.S._log.map((one) => one.label ?? null).filter(Boolean);
  pick('裝上');
  assert.deepEqual([E.S.x, labels()], [1, []]);
  pick('敲一下');
  pick('等');
  assert.deepEqual(labels(), ['敲一下', '等']);
});

const withReact = "import { react } from 'kitan/react';\nimport { 元件 } from './元件.jsx';\nexport default { id: 't', mounts: { 元件: react(元件) } };\n";

test('React：遊戲沒裝 react 時，說得出要裝什麼；沒用到的遊戲不會帶到', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-007-'));
  made.push(root);
  await mkdir(path.join(root, 'story'));
  await writeFile(path.join(root, 'story/a.kitan'), ':: 起\n@mount 元件\n');
  await writeFile(path.join(root, 'game.js'), "export default { id: 't', mounts: { 元件() {} } };");
  const { js } = await bundle(await openProject(root));
  assert.ok(!js.includes('react.dev'), '沒用到 React 的遊戲不該帶到它');
  await writeFile(path.join(root, 'game.js'), withReact);
  await writeFile(path.join(root, '元件.jsx'), 'export const 元件 = () => <b>字</b>;\n');
  await assert.rejects(bundle(await openProject(root)), /npm install react react-dom/);
});
