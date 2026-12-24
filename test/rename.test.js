/** 從 Mise 改名成 Kitan：舊的劇本、設定檔、外掛、模組、存檔都要照樣能用。 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Engine, memoryBackend } from '../src/core/index.js';
import { moveSaves, recall } from '../src/core/oldname.js';
import { check } from '../tools/check.js';
import { checkMod } from '../tools/mod.js';
import { bundle, openProject, toHtml } from '../tools/project.js';

async function folder(t, files) {
  const dir = await mkdtemp(path.join(tmpdir(), 'kitan-rename-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), text);
  }
  return dir;
}
const OLD = {
  'mise.json': '{ "title": "舊遊戲", "id": "old", "lang": "en" }',
  'story/a.mise': ':: 起\n{mise: data.事.甲}\n句子裡也有{mise: data.事.乙}。\n@mise data.事.丙\n@印\n+ 走 -> 新\n',
  'story/b.kitan': ':: 新\n新的\n+ 回 -> 起\n',
  'data/事.json': '{ "甲": "甲文", "乙": "乙文", "丙": "丙文" }',
  'game.js': "import { defineGame } from 'mise-engine';\nexport default defineGame({ start: '起', directives: { 印: (o) => o.mise('指令印的') } });\n",
  'shell.html': '<!doctype html><html><head><title>{{title}}</title></head><body><div id="mise"></div></body></html>',
};

test('整個舊專案不改一個字：讀得到、檢查得過、打包得出來', async (t) => {
  const project = await openProject(await folder(t, OLD));
  assert.deepEqual([project.title, project.config.id], ['舊遊戲', 'old']);
  const { errors, stats } = await check(project, { runs: 5, steps: 20 });
  assert.deepEqual(errors, []);
  assert.ok(stats);
  const html = toHtml(project, await bundle(project, { inline: true }));
  assert.match(html, /<div id="mise">/);
});

test('設定檔寫壞時，指的是真的那個檔名；兩個都有就用新的', async (t) => {
  await assert.rejects(openProject(await folder(t, { ...OLD, 'mise.json': '{\n"a" 1}' })), /^Error: mise\.json:2/);
  await assert.rejects(openProject(await folder(t, { 'kitan.json': '{\n"a" 1}', 'a.kitan': ':: a\n一' })), /^Error: kitan\.json:2/);
  const both = await openProject(await folder(t, { ...OLD, 'kitan.json': '{ "title": "新" }' }));
  assert.equal(both.title, '新');
  const { errors } = await check(await openProject(await folder(t, { ...OLD, 'mise.json': '{\n"titel": "x" }' })), { runs: 1, steps: 2 });
  assert.match(errors.join('\n'), /mise\.json:2 {2}.*title/);
});

test('{kitan: …} 和 {mise: …}、@kitan 和 @mise 印出一樣的東西', () => {
  const say = (word) => {
    const E = new Engine({ id: 't', data: { 甲: '**一**\n+ 買 -> 起', 乙: '二' }, story: `:: 起\n{${word}: data.甲}\n三{${word}: data.乙}四\n@${word} data.乙` });
    E.start(1);
    return [E.S._log.map(({ html }) => html.replaceAll(word, '')), E.menu().map(({ label }) => label)];
  };
  assert.deepEqual(say('mise'), say('kitan'));
  assert.match(say('kitan')[0].join(''), /<strong>一<\/strong>[\s\S]*三二四/);
});

test('舊模組：.mise 劇本和 Mise.mod() 都認得', async (t) => {
  const mod = await folder(t, { 'mod.json': '{ "name": "舊模組" }', '加.mise': ':: 加的\n嗨\n', 'x.js': "Mise.mod({ patch: { 起: [{ find: '甲', to: '丁' }] } });" });
  const { errors } = await checkMod(mod);
  assert.deepEqual(errors, []);
});

/** 只有 localStorage 的瀏覽器。IndexedDB 那一條在瀏覽器裡驗，見 checks-health.js 第 34 項。 */
function shelf(t, values) {
  const map = new Map(Object.entries(values));
  const box = new Proxy({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, String(value)), removeItem: (key) => void map.delete(key) }, { ownKeys: () => [...map.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: box, configurable: true });
  t.after(() => (old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage));
  return map;
}

test('設定和記憶：新名字底下沒有才看舊的', (t) => {
  shelf(t, { 'mise:settings:g': '舊', 'mise:memory:g': '舊記憶', 'kitan:settings:g': '新' });
  assert.deepEqual([recall(localStorage, 'kitan:settings:g'), recall(localStorage, 'kitan:memory:g'), recall(localStorage, 'kitan:read:g')], ['新', '舊記憶', null]);
});

test('存檔只搬一次：舊的留著，玩家刪光之後不會又冒出來', async (t) => {
  const map = shelf(t, { 'mise:g:slot-1': '{"turn":3}', 'mise:別的:slot-1': '{"turn":9}' });
  const made = () => ({ ...memoryBackend(), kind: 'localstorage' });
  const backend = made();
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual([await backend.keys(), await backend.get('slot-1')], [['slot-1'], { turn: 3 }]);
  assert.ok(map.has('mise:g:slot-1'));
  await backend.delete('slot-1');
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual(await backend.keys(), []);
  // 新名字底下已經有存檔，就不要動它
  const used = made();
  await used.set('slot-2', { turn: 1 });
  await moveSaves(used, 'kitan:別的');
  assert.deepEqual(await used.keys(), ['slot-2']);
});
