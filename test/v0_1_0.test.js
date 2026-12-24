/** 0.1.0：itch 打包、模組工具鏈（gameVersion／check／pack）、CG 畫廊範例、VS Code 擴充、套件白名單與五語系 Showcase。 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { SHOWCASE_COPY, SHOWCASE_LANGS, detectShowcaseLang } from '../showcase/i18n.js';
import { INTERACTIVE_BY_LANG, PLAYGROUND_TEMPLATES_BY_LANG } from '../showcase/templates.js';
import { Engine, compileNow } from '../src/core/index.js';
import { PRESET_NAMES } from '../src/core/layout.js';
import { unzip } from '../src/core/zip.js';
import { matchesGameVersion } from '../src/view/mods.js';
import { checkMod, packMod } from '../tools/mod.js';
import { zip } from '../tools/zip.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'tools/cli.js');

test('tools/zip.js 與 core/zip.js 雙向互通：中文檔名、空檔、二進位皆可還原', async () => {
  const entries = [
    { path: 'index.html', bytes: Buffer.from('<!doctype html><p>測試</p>', 'utf8') },
    { path: 'assets/圖片/主角.bin', bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 255]) },
    { path: 'empty.txt', bytes: Buffer.alloc(0) },
  ];
  const archive = zip(entries);
  const back = await unzip(new Uint8Array(archive));
  assert.deepEqual(
    back.map(({ path: p, bytes }) => [p, Buffer.from(bytes)]),
    entries.map(({ path: p, bytes }) => [p, bytes]),
  );
});

test('kitan build --itch 產出 index.html 與可用於 itch.io 的 .zip（含單檔與分檔模式）', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kitan-itch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'story'), { recursive: true });
  await mkdir(path.join(dir, 'assets'), { recursive: true });
  await writeFile(path.join(dir, 'kitan.json'), '{"id":"itch-test","title":"海港測試","fonts":false}');
  await writeFile(path.join(dir, 'story/a.kitan'), ':: 起\n![圖](pic.svg)\n');
  await writeFile(path.join(dir, 'assets/pic.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

  execFileSync(process.execPath, [CLI, 'build', dir, '--itch'], { encoding: 'utf8' });
  const zipPath = path.join(dir, 'dist/海港測試-itch.zip');
  assert.ok(existsSync(path.join(dir, 'dist/index.html')));
  assert.ok(existsSync(zipPath));
  const files = await unzip(new Uint8Array(await readFile(zipPath)));
  assert.deepEqual(files.map((f) => f.path), ['index.html']);

  execFileSync(process.execPath, [CLI, 'build', dir, '--itch', '--folder'], { encoding: 'utf8' });
  const folderFiles = await unzip(new Uint8Array(await readFile(zipPath)));
  assert.deepEqual(folderFiles.map((f) => f.path).sort(), ['assets/pic.svg', 'index.html']);
});

test('matchesGameVersion：支援單一數字、比較運算與複合範圍', () => {
  assert.equal(matchesGameVersion(undefined, 1), true);
  assert.equal(matchesGameVersion(null, 1), true);
  assert.equal(matchesGameVersion('1', 1), true);
  assert.equal(matchesGameVersion('1', 2), false);
  assert.equal(matchesGameVersion('>=1', 2), true);
  assert.equal(matchesGameVersion('>=1 <3', 2), true);
  assert.equal(matchesGameVersion('>=1 <3', 3), false);
  assert.equal(matchesGameVersion('>=1 <=3', 3), true);
  assert.equal(matchesGameVersion('bad-spec', 1), false);
});

test('kitan mod check 與 pack：能驗證現成模組、抓錯、並檢查 gameVersion', async (t) => {
  const sampleMod = path.join(ROOT, 'examples/mods/多一個結局');
  const sampleGame = path.join(ROOT, 'examples/letter');
  const ok = await checkMod(sampleMod, sampleGame);
  assert.deepEqual(ok.errors, []);
  assert.ok(ok.patches >= 1);

  const tmp = await mkdtemp(path.join(tmpdir(), 'kitan-mod-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const packed = path.join(tmp, 'ending.zip');
  await packMod(sampleMod, packed);
  assert.ok(existsSync(packed));
  const fromZip = await checkMod(packed, sampleGame);
  assert.deepEqual(fromZip.errors, []);

  // 壞的修補與 gameVersion 不相容
  const badMod = path.join(tmp, 'bad-mod');
  await mkdir(badMod, { recursive: true });
  await writeFile(path.join(badMod, 'mod.json'), JSON.stringify({ name: '壞模組', gameVersion: '>=99' }));
  await writeFile(path.join(badMod, 'patch.kitan'), ':: 信 [修補]\n=== 找\n根本沒有這句話\n=== 換成\n改好了\n');
  const bad = await checkMod(badMod, sampleGame);
  assert.ok(bad.errors.some((e) => /找不到/.test(e)));
  assert.ok(bad.notes.some((n) => /99/.test(n)));

  // SugarCube ModLoader 偵測
  const scMod = path.join(tmp, 'sc-mod');
  await mkdir(scMod, { recursive: true });
  await writeFile(path.join(scMod, 'boot.json'), '{"name":"old"}');
  const sc = await checkMod(scMod);
  assert.ok(sc.errors.some((e) => /SugarCube ModLoader/.test(e)));
});

test('docs/recipes.md 的 CG 畫廊與結局收集範例能編譯並跨周目記憶', () => {
  const doc = readFileSync(path.join(ROOT, 'docs/recipes.md'), 'utf8');
  const section = doc.split(/^## /m).find((one) => one.startsWith('CG 畫廊與結局收集'));
  assert.ok(section, 'docs/recipes.md 缺少 CG 畫廊與結局收集');
  const snippet = /^```\n([\s\S]*?)\n```/m.exec(section)[1];
  const storyText = `:: 入口\n+ 看畫廊 -> 畫廊\n+ 去結局 -> 結局一\n\n${snippet}`;
  const story = compileNow(storyText, 'cg.kitan');

  let saved = '{}';
  const storage = { get: () => saved, set: (v) => { saved = v; } };

  const E1 = new Engine({ id: 'cg-test', start: '入口', story });
  E1.memory.attach(storage);
  E1.start(1);
  E1.choose(E1.menu().find((m) => m.label === '去結局').id);
  assert.equal(E1.memory.get('cg_燈塔'), true);
  assert.equal(E1.memory.get('結局_海'), true);

  // 模擬重開新局，跨周目記憶仍保留並開啟回想視窗
  const E2 = new Engine({ id: 'cg-test', start: '入口', story });
  E2.memory.attach(storage);
  E2.start(1);
  E2.choose(E2.menu().find((m) => m.label === '看畫廊').id);
  assert.match(E2.S._log.at(-1).html, /已收集 CG：1／1/);
  const replay = E2.menu().find((m) => m.label === '重溫〈燈塔下的黎明〉');
  assert.ok(replay);
  E2.choose(replay.id);
  assert.equal(E2.S._dialogs.length, 1);
  assert.equal(E2.S._dialogs[0].name, '回想燈塔');
});

test('editors/vscode 的設定與 TextMate 語法 JSON 格式正確', () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'editors/vscode/package.json'), 'utf8'));
  const langCfg = JSON.parse(readFileSync(path.join(ROOT, 'editors/vscode/language-configuration.json'), 'utf8'));
  const grammar = JSON.parse(readFileSync(path.join(ROOT, 'editors/vscode/syntaxes/kitan.tmLanguage.json'), 'utf8'));
  assert.equal(pkg.contributes.languages[0].extensions[0], '.kitan');
  assert.equal(langCfg.comments.lineComment, '//');
  assert.equal(grammar.scopeName, 'source.kitan');
  assert.ok(Object.keys(grammar.repository).length >= 7);
});

test('npm pack --dry-run 只打包引擎與工具，不帶入測試與示範遊戲', () => {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const [{ files }] = JSON.parse(out);
  const paths = new Set(files.map((f) => f.path));
  assert.ok(paths.has('package.json') && paths.has('README.md') && paths.has('LICENSE'));
  assert.ok(files.some((f) => f.path.startsWith('src/')));
  assert.ok(files.some((f) => f.path.startsWith('tools/')));
  assert.ok(files.some((f) => f.path.startsWith('docs/')));
  assert.ok(!files.some((f) => f.path.startsWith('test/') || f.path.startsWith('examples/') || f.path.startsWith('showcase/')));
});

test('授權：引擎有 MIT 全文，React Bits 元件旁邊有它自己的授權，說明裡沒有本機路徑', () => {
  const text = (file) => readFileSync(path.join(ROOT, file), 'utf8');
  assert.match(text('LICENSE'), /^MIT License/);
  for (const dir of ['showcase/kit', 'examples/dive/ui/react-bits']) assert.match(text(`${dir}/LICENSE.md`), /Commons Clause[\s\S]*David Haz/);
  assert.doesNotMatch(text('editors/vscode/README.md'), /\/(?:Volumes|Users)\//);
});

test('detectShowcaseLang：網址參數、本地偏好與瀏覽器語言偵測順序正確', () => {
  assert.equal(detectShowcaseLang({ search: '?lang=ja', saved: 'ko', languages: ['zh-TW'] }), 'ja');
  assert.equal(detectShowcaseLang({ search: '', saved: 'ko', languages: ['zh-TW'] }), 'ko');
  assert.equal(detectShowcaseLang({ languages: ['zh-TW'] }), 'zh-Hant');
  assert.equal(detectShowcaseLang({ languages: ['zh-CN'] }), 'zh-Hans');
  assert.equal(detectShowcaseLang({ languages: ['ja-JP'] }), 'ja');
  assert.equal(detectShowcaseLang({ languages: ['ko-KR'] }), 'ko');
  assert.equal(detectShowcaseLang({ languages: ['en-US'] }), 'en');
  assert.equal(detectShowcaseLang({ languages: ['fr-FR'] }), 'en');
});

test('SHOWCASE_COPY 五語系字典鍵名完整且無空字串', () => {
  const walk = (node, prefix = '') => {
    if (Array.isArray(node)) return node.flatMap((v, i) => walk(v, `${prefix}[${i}]`));
    if (node && typeof node === 'object') return Object.keys(node).sort().flatMap((k) => walk(node[k], prefix ? `${prefix}.${k}` : k));
    assert.equal(typeof node, 'string', `${prefix} 應為字串`);
    assert.ok(node.trim().length > 0, `${prefix} 不可為空白`);
    return [prefix];
  };
  const baseKeys = walk(SHOWCASE_COPY['zh-Hant']);
  for (const code of SHOWCASE_LANGS) {
    const entry = SHOWCASE_COPY[code];
    assert.ok(entry, `缺少語系 ${code}`);
    assert.deepEqual(walk(entry), baseKeys, `${code} 字典結構與 zh-Hant 不一致`);
    assert.equal(entry.hero.metrics.length, 4);
    assert.deepEqual(entry.presets.cards.map((c) => c.id), PRESET_NAMES);
    assert.equal(entry.compare.highlights.length, 6);
  }
});

test('Showcase 五語系 Playground 範本與 React HUD 劇本全部編譯並可啟動', () => {
  for (const lang of SHOWCASE_LANGS) {
    const templates = PLAYGROUND_TEMPLATES_BY_LANG[lang];
    assert.deepEqual(Object.keys(templates), ['stage', 'shop', 'suspense']);
    for (const key of ['stage', 'shop', 'suspense']) {
      const tpl = templates[key];
      const story = compileNow(tpl.story, `${lang}-${key}.kitan`);
      const E = new Engine({ ...tpl.config, id: `sc-${lang}-${key}`, story });
      E.start(1);
      assert.ok(E.menu().length > 0, `${lang}/${key} 應至少有一個可用選項`);
    }
    const interactive = INTERACTIVE_BY_LANG[lang];
    const hudStory = compileNow(interactive.story, `hud-${lang}.kitan`);
    const HE = new Engine({ ...interactive.def, story: hudStory });
    HE.start(1);
    assert.ok(HE.menu().length > 0, `${lang} HUD 應至少有一個可用選項`);
  }
});
