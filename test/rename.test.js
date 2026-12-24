/** 從 Mise 改名成 Kitan：舊的劇本、設定檔、外掛、模組、存檔都要照樣能用。 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Engine, Saves, memoryBackend } from '../src/core/index.js';
import { moveSaves, recall } from '../src/core/oldname.js';
import { applyStep } from '../src/core/patching.js';
import { check } from '../tools/check.js';
import { checkMod } from '../tools/mod.js';
import { bundle, openProject, toHtml } from '../tools/project.js';
import { merge } from '../tools/words.js';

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

test('存檔每一格只搬一次：舊的留著，刪光不會又冒出來，新名字底下有的不會被蓋掉', async (t) => {
  const map = shelf(t, { 'mise:g:slot-1': '{"turn":3}', 'mise:別的:slot-1': '{"turn":9}', 'mise:別的:slot-2': '{"turn":8}' });
  const made = () => ({ ...memoryBackend(), kind: 'localstorage' });
  const backend = made();
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual([await backend.keys(), await backend.get('slot-1')], [['slot-1'], { turn: 3 }]);
  assert.ok(map.has('mise:g:slot-1'));
  await backend.delete('slot-1');
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual(await backend.keys(), []);
  const used = made();
  await used.set('slot-2', { turn: 1 });
  await moveSaves(used, 'kitan:別的');
  assert.deepEqual([await used.get('slot-1'), await used.get('slot-2')], [{ turn: 9 }, { turn: 1 }]);
});

test('存檔搬到一半空間滿了，下次接著搬；中間刪掉的不會回來。壞掉的一格不拖累別的', async (t) => {
  const map = shelf(t, { 'mise:g:slot-1': '{"turn":1}', 'mise:g:slot-2': '{壞', 'mise:g:slot-3': '{"turn":3}', 'mise:g:slot-4': '{"turn":4}' });
  const memory = memoryBackend();
  let room = 1;
  const backend = { ...memory, kind: 'localstorage', set: async (key, value) => {
    if (room-- <= 0) throw new Error('QuotaExceededError');
    return memory.set(key, value);
  } };
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual(await backend.keys(), ['slot-1']);
  assert.notEqual(map.get('kitan:moved:g'), '1');
  await backend.delete('slot-1');
  room = 9;
  await moveSaves(backend, 'kitan:g');
  assert.deepEqual([await backend.keys(), map.get('kitan:moved:g')], [['slot-3', 'slot-4'], '1']);
});

test('舊存檔庫這次打不開，不能當成沒有舊存檔', async (t) => {
  const map = shelf(t, {});
  const old = globalThis.indexedDB;
  t.after(() => void (globalThis.indexedDB = old));
  const opening = (name) => ({ open: () => {
    const request = { error: { name } };
    setTimeout(() => request.onerror({ preventDefault() {} }));
    return request;
  } });
  const backend = { ...memoryBackend(), kind: 'indexeddb' };
  globalThis.indexedDB = opening('UnknownError');
  await moveSaves(backend, 'kitan:g');
  assert.equal(map.has('kitan:moved:g'), false);
  globalThis.indexedDB = opening('AbortError'); // 自己取消的：本來就沒有
  await moveSaves(backend, 'kitan:g');
  assert.equal(map.get('kitan:moved:g'), '1');
});

/** 同一個遊戲，用舊寫法和新寫法各寫一次。 */
const both = (word) => ({ id: 't', data: { a: '鐘', b: `嗨{${word}: data.a}\n* 內層 -> 起` }, story: `:: 起\n看 [[走{${word}: data.a}->尾][$x = 1]]\n* 問{${word}: data.a}的事 -> 起\n+ 留 -> 起\n{${word}: data.b}\n\n:: 尾\n完` });

test('劇本改成新寫法後，舊存檔照樣接得上：用過的選項不會回來，畫面上的連結點得動', () => {
  const labels = (E) => E.menu().filter((one) => one.label).map(({ label }) => label);
  const open = (word) => {
    const E = new Engine(both(word));
    E.start(1);
    return [E, new Saves(E, { backend: memoryBackend() })];
  };
  for (const [from, to] of [['mise', 'kitan'], ['kitan', 'mise'], ['mise', 'mise']]) {
    const [before, saves] = open(from);
    for (const label of ['問鐘的事', '內層']) before.choose(before.menu().find((one) => one.label === label).id);
    const [after, shelf] = open(to);
    shelf.import(saves.export());
    assert.deepEqual(labels(after), labels(before), `${from} → ${to}`);
    const act = JSON.parse(/data-act="([^"]*)"/.exec(before.S._log.map(({ html }) => html).join(''))[1].replaceAll('&quot;', '"').replaceAll('&gt;', '>'))[0];
    assert.equal(after.choose(JSON.stringify([act])), true, `${from} → ${to} 的連結`);
    assert.deepEqual([after.S._passage, after.S.x], ['尾', 1]);
  }
  // 代號要跟改名前一模一樣
  const [E] = open('kitan');
  assert.ok(E.menu().some(({ id }) => id === '起#問{mise: data.a}的事'));
});

test('劇本改成新寫法後，翻好的譯文照樣能用', async (t) => {
  const csv = '原文,譯文\n看{mise: data.a}。,See {mise: data.a}.\n問{mise: data.a},Ask {kitan: data.a}\n';
  for (const word of ['mise', 'kitan']) {
    const dir = await folder(t, { 'data/a.json': '"鐘"', 'a.kitan': `:: 起\n看{${word}: data.a}。\n+ 問{${word}: data.a} -> 起`, 'lang/en.csv': csv });
    const project = await openProject(dir);
    const { errors, notes } = await check(project, { runs: 1, steps: 5 });
    assert.deepEqual(errors, [], word);
    assert.doesNotMatch(notes.join('\n'), /[3-9] 句沒翻|原文改過/, word);
    const rows = [{ 原文: '看{mise: data.a}。', 譯文: 'See {mise: data.a}.' }];
    const { changed, fresh } = merge([{ text: `看{${word}: data.a}。`, kind: '內文', where: 'a' }], rows);
    assert.deepEqual([changed, fresh], [0, 0], word);
  }
});

test('模組的修補：找舊寫法或新寫法都找得到，正規式也是', () => {
  for (const [script, wanted] of [['kitan', 'mise'], ['mise', 'kitan']]) {
    const text = `甲\n句{${script}: data.乙}子`;
    assert.equal(applyStep(text, { how: 'replace', find: `句{${wanted}: data.乙}子`, text: '換了' }), '甲\n換了');
    assert.equal(applyStep(text, { how: 'replace', find: new RegExp(`\\{${wanted}: data\\.乙\\}`), text: '丙' }), '甲\n句丙子');
  }
});

test('匯入的遊戲從設定檔寫的那一段開始；沒有素材也能分開打包', async (t) => {
  const dir = await folder(t, { 'kitan.json': '{ "id": "s", "start": "乙" }', 'a.kitan': ':: 甲\n一\n+ 去 -> 乙\n\n:: 乙\n二\n+ 去 -> 甲' });
  const project = await openProject(dir);
  const { errors, notes } = await check(project, { runs: 1, steps: 3 });
  assert.deepEqual([errors, notes], [[], []]);
  assert.match((await bundle(project, { inline: true })).js, /start:\s*["']乙["']/);
  await writeFile(path.join(dir, 'game.js'), 'export default {};');
  assert.match((await bundle(await openProject(dir), { inline: true })).js, /start:\s*["']乙["']/);
  execFileSync(process.execPath, [fileURLToPath(new URL('../tools/cli.js', import.meta.url)), 'build', dir, '--folder'], { encoding: 'utf8' });
});
