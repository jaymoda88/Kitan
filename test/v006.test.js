/** 0.0.6：資料裡的劇本、更多檔案類型、存檔進階、跨周目記憶。畫面上的部分在 test/browser/checks-files.js。 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Engine, Output, Saves, compileNow, memoryBackend } from '../src/core/index.js';
import { unescapeHtml, visibleText } from '../src/core/output.js';
import { filesOf } from '../src/view/preload.js';
import { check } from '../tools/check.js';
import { decode, parseCsv, parseJson, parseYaml } from '../tools/data.js';
import { bundle, loadDefinition, openProject, readData, readStory, toHtml } from '../tools/project.js';

const cli = fileURLToPath(new URL('../tools/cli.js', import.meta.url));
const made = [];
after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));
/** 臨時的遊戲資料夾。files：{ 路徑: 內容 }。 */
async function game(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-006-'));
  made.push(root);
  for (const [file, text] of Object.entries({ 'story/a.kitan': ':: 起\n字\n+ 等 -> 起', ...files })) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
  return openProject(root);
}
const quick = { runs: 8, steps: 30 };

const boot = (story, more = {}) => {
  const E = new Engine({ id: 't', story, ...more });
  E.start(1);
  return E;
};
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
const html = (E, stage) => visibleText(E, stage).html;
const main = (E) => plain(html(E));
const labels = (E, stage) => E.menu(stage).map((item) => `${item.label}${item.locked ? '×' : ''}`);
const pick = (E, label, stage) => {
  const item = E.menu(stage).find((one) => one.label === label);
  assert.ok(item, `沒有「${label}」，有 ${labels(E, stage)}`);
  return E.choose(item.id, stage);
};
const savesOf = (E) => new Saves(E, { backend: memoryBackend() });

// ---- 26. 資料裡的文字也能當劇本 ----

const TEXT = `**天氣**：{$天氣}　{if $錢 > 5}有錢{else}沒錢{/if}

- 一
- 二

[顏 微笑] 你好
{input $名字 阿福} {reveal 信}內容{/reveal}
@if $錢 > 5
| 甲 | {$錢} |
@end
+ 買東西
  @cost $錢 -3
  買了。
* 只有一次 -> 二
@set $錢 += 1`;
const base = { state: { 天氣: '雨', 錢: 10, 名字: '' } };

test('同一段文字寫在 .kitan 和資料裡，印出來一樣，選項也一樣', () => {
  const same = (html) => html.replace(/data-(?:reveal|late)="[^"]*"/g, '');
  const A = boot(`:: 起\n${TEXT}\n\n:: 二\n完`, base);
  const B = boot(':: 起\n{kitan: fn.文}\n\n:: 二\n完', { ...base, helpers: { 文: TEXT } });
  const C = boot(':: 起\n@kitan fn.文\n\n:: 二\n完', { ...base, helpers: { 文: TEXT } });
  for (const E of [B, C]) {
    assert.equal(same(html(E)), same(html(A)));
    assert.deepEqual(labels(E), labels(A));
    assert.deepEqual([E.S.錢, E.S.名字], [11, '阿福']);
  }
  pick(B, '買東西');
  assert.deepEqual([B.S.錢, main(B).endsWith('買了。')], [8, true]);
  pick(B, '只有一次');
  B.go('起');
  assert.deepEqual(labels(B), ['買東西']);
});

test('資料裡的文字：迴圈、句子裡、計時、即時區塊、帶程式的連結', () => {
  const 事件 = [
    { 名: '**風**', 文: '{_i}號{_事.名}\n+ 選{_i}\n  @set $選 = _i' },
    { 名: '雨', 文: '{live: $選}\n@timer 1s\n  @set $到 = true\n@end\n[[走->二][$走 = _i]]' },
  ];
  const E = boot(':: 起\n@for _事, _i of fn.事件\n叫{kitan: _事.名}的\n{kitan: _事.文}\n@end\n\n:: 二\n到了', { state: { 選: -1, 到: false, 走: 0 }, helpers: { 事件 } });
  assert.match(html(E), /<p>叫<strong>風<\/strong>的<\/p>/);
  assert.equal(main(E), '叫 風 的 0號**風** 叫雨的 走 -1');
  pick(E, '選0');
  assert.equal(E.S.選, 0);
  assert.match(main(E), /的 走 0/);
  E.tick(E.S._timers[0].id);
  assert.equal(E.S.到, true);
  const link = unescapeHtml(/data-act="([^"]*)"/.exec(html(E))[1]);
  E.choose(link);
  assert.deepEqual([E.S.走, E.S._passage], [1, '二']);
});

test('自己寫的指令用 o.kitan()：選項會出現，再跑一次不會多一份', () => {
  const E = boot(':: 起\n@事件\n+ 再來\n  @事件\n+ 用程式\n  @js o.kitan("程式\\n+ 程式的")', { state: { 次: 0 }, directives: { 事件(o) { o.kitan('事件來了\n+ 處理\n  好'); } } });
  assert.deepEqual(labels(E), ['處理', '再來', '用程式']);
  pick(E, '再來');
  pick(E, '再來');
  assert.deepEqual(labels(E).filter((one) => one === '處理').length, 2);
  pick(E, '用程式');
  pick(E, '用程式');
  assert.equal(labels(E).filter((one) => one === '程式的').length, 1);
  E.act((o) => o.kitan('外面\n+ 外面的'));
  assert.equal(labels(E).at(-1).length > 0 && labels(E).includes('外面的'), true);
  assert.equal(pick(E, '外面的'), true);
});

test('面板、視窗裡也能用；E.view({ text }) 直接畫一段', () => {
  const E = boot(':: 起\n字\n+ 開 -> @dialog 窗\n\n:: 窗\n{kitan: fn.文}\n\n:: 板 [面板:左]\n{kitan: fn.文}', { state: { 錢: 1 }, helpers: { 文: '**錢** {$錢}\n+ 加\n  @set $錢 += 1' } });
  pick(E, '加', { name: '板' });
  assert.equal(plain(E.view('板').html), '錢 2');
  pick(E, '開');
  pick(E, '加', E.S._dialogs[0].key);
  assert.equal(E.S.錢, 3);
  const view = E.view({ text: '共 {$錢}\n+ 減\n  @set $錢 -= 1' });
  assert.deepEqual([plain(view.html), view.items[0].label], ['共 3', '減']);
});

test('資料裡的文字寫錯了，說得出是誰印的、第幾行', () => {
  const E = boot(':: 起\n字\n+ 壞\n  {kitan: fn.壞}\n+ 炸\n  {kitan: fn.炸}\n+ 空\n  {kitan: fn.空}', { helpers: { 壞: '一\n{if', 炸: '一\n二 {fn.沒有()}' }, on: { error: () => {} } });
  const report = (label) => {
    let got;
    const off = E.on('error', (one) => (got = one));
    pick(E, label);
    off();
    return got;
  };
  assert.match(report('壞').error.message, /「一 \{if」第 2 行看不懂：有 \{/);
  const { where } = report('炸');
  assert.match(where, /模組\.kitan:6（起） 印的文字「一 二 \{fn\.沒有\(\)\}」第 2 行/);
  pick(E, '空');
  assert.match(E.warnings.join(), /沒有值/);
  assert.throws(() => compileNow(':: a\n{kitan: }'), /空/);
  assert.throws(() => compileNow(':: a\n@kitan'), /後面要有/);
});

// 別人給的存檔：裡面的文字不能當程式跑。
const EVIL = '{globalThis.被駭 = true}';
const shop = { story: ':: 起\n{kitan: $說明}\n+ 看 -> 起\n\n:: 物\n{kitan: fn.物}\n+ 回 -> 起', state: { 說明: '**好**的\n+ 買\n  買了' }, helpers: { 物: '一把{"刀"}\n+ 拿\n  拿了' } };

test('匯入的存檔：竄改過的文字照原樣印，程式不會跑', () => {
  delete globalThis.被駭;
  const E = boot(shop.story, shop);
  const save = savesOf(E).pack();
  const evil = structuredClone(save);
  evil.state.說明 = EVIL;
  const key = Object.keys(evil.state._local).find((id) => evil.state._local[id]['?of']);
  evil.state._local[key]['?of'] = `@文:${EVIL}\n+ ${EVIL}`;
  evil.state._timers = [{ id: '1-1', at: `@文:@timer 1s\n${EVIL}\n@end`, index: 0, path: [], ms: 1, every: false, label: null }];
  evil.state._log[0].html += `<span data-live="@文:{live: globalThis.被駭 = true}|0"></span>`;
  evil.state._dialogs = [{ key: '@視窗:1-0', name: `@文:${EVIL}`, title: null, class: null, close: true, log: [] }];
  evil.state._foreign = null; // 自己宣稱很乾淨也沒用
  const F = boot(shop.story, shop);
  savesOf(F).import(JSON.stringify(evil));
  assert.equal(F.S._foreign, 'risky');
  F.menu();
  F.menu('@視窗:1-0');
  html(F);
  F.view({ text: EVIL });
  F.tick('1-1');
  F.close(true);
  F.go('起');
  assert.match(html(F), /\{globalThis\.被駭 = true\}/);
  assert.equal(globalThis.被駭, undefined);
  // 遊戲寫在程式裡、又有特殊符號的文字，這時也不認；起始值和 data 裡有的照認
  F.go('物');
  assert.deepEqual(labels(F), ['回']);
  // 重新開始就乾淨了
  F.start(1);
  assert.deepEqual([F.S._foreign, labels(F)[0]], [null, '買']);
});

test('匯入的存檔：沒被動過的一切照舊', () => {
  const E = boot(shop.story, shop);
  const F = boot(shop.story, shop);
  savesOf(F).import(savesOf(E).export());
  assert.equal(F.S._foreign, 'clean');
  assert.deepEqual(labels(F), labels(E));
  pick(F, '買');
  F.go('物');
  assert.deepEqual(labels(F), ['拿', '回']);
});

test('輸出端也認得資料裡的文字的位置', () => {
  const E = boot(':: 起\n字');
  const o = new Output(E);
  o.passage = E.script('一\n二');
  o.line = 2;
  assert.equal(o.where(), '資料裡的文字「一 二」第 2 行');
});

// ---- 20. 更多檔案類型 ----

test('CSV：標題、數字、引號、換行、開頭有 0 的', () => {
  assert.deepEqual(parseCsv('名,價,有\n繩子,12,TRUE\n"刀,大",007,\n\n"多\n行 ""引""",-1.5,false\n'), [
    { 名: '繩子', 價: 12, 有: true },
    { 名: '刀,大', 價: '007', 有: '' },
    { 名: '多\n行 "引"', 價: -1.5, 有: false },
  ]);
  assert.deepEqual([parseCsv('a;b\r\n1;"2"\r\n'), parseCsv('a\tb\n1\t2'), parseCsv(''), parseCsv('a,b')], [[{ a: 1, b: '2' }], [{ a: 1, b: 2 }], [], []]);
  for (const [text, line, reason] of [['a,b\n1,2\n1,2,3', 3, /第 3 欄/], ['a,a\n1,2', 1, /兩欄/], ['a\nx\n"y', 3, /沒有關/], ['a\n"x"y', 2, /引號/]]) assert.throws(() => parseCsv(text), (error) => error.line === line && reason.test(error.message));
});

test('YAML：清單、對照表、引號、多行文字、註解', () => {
  const text = `# 事件
- 名: 風   # 尾巴
  次數: 3
  標籤: [長, "軟, 的", 2]
  內文: |
    **粗** {$名}
    + 買
      @cost $錢 -3

    完
  短: >-
    一二三
    四五
- 名: '雨''天'
  空:
  表: { a: 1, "b c": [true, null] }
  網址: https://a.b/c#d
- - 1
  - 2
`;
  assert.deepEqual(parseYaml(text), [
    { 名: '風', 次數: 3, 標籤: ['長', '軟, 的', 2], 內文: '**粗** {$名}\n+ 買\n  @cost $錢 -3\n\n完\n', 短: '一二三 四五' },
    { 名: "雨'天", 空: null, 表: { a: 1, 'b c': [true, null] }, 網址: 'https://a.b/c#d' },
    [1, 2],
  ]);
  assert.deepEqual(parseYaml('---\n甲:\n- 1\n- 2\n乙: "a\\n\\u4e00"'), { 甲: [1, 2], 乙: 'a\n一' });
  assert.equal(parseYaml('# 空的\n'), null);
  const wrong = { 'a: *粗*': [1, /引號/], 'a: {$名}來了': [1, /引號/], 'a: @if': [1, /引號/], 'a: &x 1': [1, /引號/], 'a: 1\na: 2': [2, /兩次/], 'a:\n\tb: 1': [2, /tab/], 'a: 1\n  b: 2': [2, /已經有值/], 'a: "x': [1, /沒有關/], 'a: 1\n---\nb: 1': [2, /一份/], 'a: 1\n看不懂': [2, /看不懂/], '- 1\nb: 2': [2, /縮排/] };
  for (const [source, [line, reason]] of Object.entries(wrong)) assert.throws(() => parseYaml(source), (error) => error.line === line && reason.test(error.message), source);
});

test('JSON 寫錯時說得出行號；檔案不是 UTF-8 也讀得懂', () => {
  const long = Array.from({ length: 60 }, (_, i) => `  "k${i}": ${i},`);
  assert.throws(() => parseJson(`{\n${long.join('\n')}\n  "壞": ,\n  "後": 1\n}`), (error) => error.line === 62);
  assert.throws(() => parseJson('{\n"a": 1,\n}'), (error) => error.line === 2); // 指到多出來的逗號那一行
  const big5 = Buffer.from([0xa4, 0xa4, 0xa4, 0xe5]); // 中文
  const gbk = Buffer.from([0xd6, 0xd0, 0xce, 0xc4]);
  assert.deepEqual(decode(big5), { text: '中文', encoding: 'Big5' });
  assert.deepEqual(decode(gbk, 'zh-Hans'), { text: '中文', encoding: 'GBK' });
  assert.deepEqual(decode(Buffer.from('\ufeff中', 'utf16le')), { text: '中', encoding: 'UTF-16' });
  assert.equal(decode(Buffer.from('中文')).encoding, null);
});

const FILES = {
  'game.js': `import 價目 from './價目.csv'; import 原文 from './價目.csv' with { type: 'text' }; import 設定 from './設定.yaml';
import 頁 from './頁.html'; import 說明 from './說明.md'; import 著色 from './a.glsl'; import 字幕 from './a.vtt';
import 音 from './a.opus'; import 片 from './a.mp4'; import 算 from './a.wasm';
export default { helpers: { 全: { 價目, 原文, 設定, 頁, 說明, 著色, 字幕, 音, 片, 算 } } };`,
  '價目.csv': '名,價\n甲,1', '設定.yaml': 'a: [1, 2]', '頁.html': '<b>x</b>', '說明.md': '# 題', 'a.glsl': 'void main(){}', 'a.vtt': 'WEBVTT', 'a.opus': 'x', 'a.mp4': 'x', 'a.wasm': 'x',
};

test('game.js 能 import 的每一種檔案', async () => {
  const project = await game(FILES);
  const { 全 } = (await loadDefinition(project)).helpers;
  assert.deepEqual(全, {
    價目: [{ 名: '甲', 價: 1 }], 原文: '名,價\n甲,1', 設定: { a: [1, 2] }, 頁: '<b>x</b>', 說明: '# 題', 著色: 'void main(){}', 字幕: 'WEBVTT',
    音: 'data:audio/ogg;base64,eA==', 片: 'data:video/mp4;base64,eA==', 算: 'data:application/wasm;base64,eA==',
  });
  await bundle(project, { inline: true });
  const bad = await game({ ...FILES, '設定.yaml': 'a: 1\na: 2' });
  await assert.rejects(bundle(bad), /設定\.yaml:2 .*兩次/);
});

test('data/：資料夾是一層，劇本用 data.名稱 讀；改不了；打錯會說', async () => {
  const project = await game({
    'game.js': `export default { data: { 設定: { 加: 2 }, 清單: ['新'], 商品: (old) => [...old, { 名: '刀', 價: 5 }], 廢: false } };`,
    'data/商品.csv': '名,價\n繩子,12', 'data/店/魚.yml': '- 鯖', 'data/設定.json': '{"原":1,"加":1}', 'data/清單.json': '["舊"]', 'data/信.txt': '親愛的\n', 'data/廢.json': '1', 'data/圖.xls': 'x',
    'story/a.kitan': ':: 起\n{lookup(data.商品, "刀").價}{data.店.魚[0]}{data.設定.原}{data.設定.加}{data.清單[0]}{data.信}{kitan: data.信}\n@set $買 = data.商品[0]\n@set $買.價 = 1\n+ 等 -> 起',
  });
  const { data, notes, errors } = await readData(project);
  assert.deepEqual([errors, notes.length], [[], 1]);
  const E = boot((await import('node:fs')).readFileSync(path.join(project.root, 'story/a.kitan'), 'utf8'), { ...(await loadDefinition(project)), plugins: [{ data }] });
  assert.equal(main(E), '5鯖12新親愛的親愛的');
  assert.deepEqual([E.S.買.價, E.data.商品[0].價], [1, 12]);
  assert.throws(() => E.data.商品.push(1), TypeError);
  assert.throws(() => E.data.商店, /找不到資料「data\.商店」。是不是要用「data\.商品」/);
  assert.throws(() => E.H.lookup(E.data.商品, '繩'), /「名」這一欄找不到「繩」。是不是要用「繩子」/);
  assert.throws(() => E.H.lookup(E.data.商品, '刀', '價錢'), /找不到欄位「價錢」/);
  assert.deepEqual([E.H.lookup(E.data.商品, 12, '名', '價'), E.H.lookup(E.data.設定, '加')], ['繩子', 2]);
  const good = await check(project, quick);
  assert.deepEqual(good.errors, []);
});

test('data/ 寫錯：check 和打包都指到檔名和行號，一次列完', async () => {
  const files = { 'data/a.csv': '名\n"x', 'data/b.yaml': 'a: 1\na: 2', 'data/c.json': '{', 'data/d.csv': 'x\n1', 'data/d.json': '1' };
  const project = await game(files);
  const { errors } = await check(project, quick);
  assert.deepEqual(errors.map((one) => one.split('  ')[0]), ['data/a.csv:2', 'data/b.yaml:2', 'data/c.json:1', 'data/d.json:1']);
  await assert.rejects(bundle(project), /data\/b\.yaml:2/);
  const typo = await check(await game({ 'data/商品.csv': '名\n繩', 'story/a.kitan': ':: 起\n檔案叫 data.txt\n{data.商店.length}\n+ 等 -> 起' }), quick);
  assert.deepEqual(typo.errors.length, 1);
  assert.match(typo.errors[0], /^a\.kitan:3 .*「data\.商品」/);
});

test('story/ 也收 .md；沒有 :: 的當成筆記', async () => {
  const project = await game({ 'story/a.kitan': ':: 起\n+ 去 -> 二', 'story/二.md': ':: 二\n到了。\n+ 回 -> 起', 'story/README.md': '# 筆記' });
  const story = await readStory(project);
  assert.deepEqual([story.errors, story.passages.map(({ name, file }) => `${file}/${name}`)], [[], ['a.kitan/起', '二.md/二']]);
  assert.match(story.notes.join(), /README\.md/);
});

test('shell.html、icon、description', async () => {
  const png = Buffer.from('x');
  const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>{{title}}</title><link rel="preload" href="assets/圖.png"></head><body><div id="kitan"><img src="assets/圖.png"><progress></progress></div></body></html>`;
  const project = await game({ 'kitan.json': '{"title":"A&B","icon":"圖.png","description":"說\\"明"}', 'assets/圖.png': png, 'shell.html': page });
  const html = toHtml(project, await bundle(project, { inline: true }));
  assert.match(html, /<title>A&amp;B<\/title>/);
  assert.match(html, /<meta name="description" content="說&quot;明">/);
  assert.match(html, /<link rel="icon" href="data:image\/png;base64,eA==">/);
  assert.match(html, /<div id="kitan"><img src="data:image\/png;base64,eA=="><progress>/);
  assert.ok(html.indexOf('<style data-kitan>') < html.indexOf('</head>') && html.lastIndexOf('<script>') < html.lastIndexOf('</body>'));
  const apart = toHtml(project, await bundle(project, { inline: false }));
  assert.match(apart, /<img src="assets\/%E5%9C%96\.png">/);
  const plainPage = toHtml(project, { js: '', css: '', vendor: [], icon: 'i.png' });
  assert.match(plainPage, /rel="icon" href="i\.png"/);
  const fails = async (files, reason) => assert.rejects(game(files).then((one) => bundle(one)), reason);
  await fails({ 'shell.html': '<html><body><div id="kitan"></div></body></html>' }, /<\/head>/);
  await fails({ 'shell.html': '<html><head></head><body></body></html>' }, /id="kitan"/);
  await fails({ 'shell.html': '<head></head>\n<body><div id="kitan"></div><img src="assets/無.png"></body>' }, /shell\.html:2 .*無\.png/);
  await fails({ 'kitan.json': '{"icon":"無.png"}' }, /icon/);
  await assert.rejects(game({ 'kitan.json': '{\n"a" 1}' }), /kitan\.json:2/);
});

test('kitan.json 的 plugins：掛 esbuild 外掛', async () => {
  const files = {
    'kitan.json': '{"plugins":[["./tool.mjs",{"字":"好"}]]}',
    'tool.mjs': `export const shout = ({ 字 }) => ({ name: 'shout', setup(b) { b.onLoad({ filter: /\\.shout$/ }, () => ({ contents: 'export default ' + JSON.stringify(字) })); } });`,
    'game.js': `import a from './a.shout'; export default { title: a };`, 'a.shout': 'x',
  };
  assert.equal((await loadDefinition(await game(files))).title, '好');
  await assert.rejects(game({ ...files, 'kitan.json': '{"plugins":["沒有這個"]}' }).then((one) => bundle(one)), /npm install/);
  await assert.rejects(game({ ...files, 'kitan.json': '{"plugins":["./tool.mjs"]}', 'tool.mjs': 'export default 1' }).then((one) => bundle(one)), /不是 esbuild 的外掛/);
});

test('preload 的寫法：全部、*、清單；check 會對檔名', async () => {
  const all = ['hero/a.png', 'hero/b.webp', 'x.mp3', 'c.json'];
  assert.deepEqual([filesOf(true, all), filesOf('hero/*', all), filesOf(['x.mp3', '*.png', 'x.mp3'], all)], [['hero/a.png', 'hero/b.webp'], ['hero/a.png', 'hero/b.webp'], ['x.mp3', 'hero/a.png']]);
  const { errors } = await check(await game({ 'game.js': "export default { preload: ['a.png', 'b/*'] };", 'assets/a.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]) }), quick);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /b\/\*/);
});

// ---- 21. 存檔進階、跨周目記憶 ----

const storage = () => {
  let text = null;
  return { get: () => text, set: (value) => void (text = value), peek: () => JSON.parse(text) };
};

test('跨周目記憶：重新開始、讀檔、回上一步都不動它；那一步失敗就不記', () => {
  const shelf = storage();
  const story = ':: 起\n{if recall("破關")}又見面了，第 {recall("次", 0) + 1} 次{else}初次見面{/if}\n+ 破關\n  @remember 破關 = true\n  @remember 次 += 1\n+ 炸\n  @remember 炸過 = true\n  @do fn.炸()\n+ 忘一個\n  @forget 次\n+ 全忘\n  @forget all\n\n:: 板 [面板:左]\n{recall("次", 0)}';
  const more = { on: { error() {} }, helpers: { 炸() { throw new Error('x'); } } };
  const E = boot(story, more);
  E.memory.attach(shelf);
  const save = savesOf(E).pack();
  pick(E, '破關');
  assert.equal(E.view('板').html, '<p>1</p>');
  E.back();
  savesOf(E).apply(save);
  pick(E, '炸');
  assert.deepEqual([E.memory.all(), shelf.peek()], [{ 破關: true, 次: 1 }, { 破關: true, 次: 1 }]);
  E.start(2);
  assert.equal(main(E), '又見面了，第 2 次');
  const F = boot(story, more); // 另一個分頁
  F.memory.attach(shelf);
  F.memory.set('別處', [1]);
  pick(E, '忘一個');
  assert.deepEqual(shelf.peek(), { 破關: true, 別處: [1] });
  pick(E, '全忘');
  assert.deepEqual([shelf.peek(), E.memory.size], [{}, 0]);
  assert.throws(() => E.memory.set('__proto__', 1));
  assert.throws(() => E.memory.set('f', () => 1), /純資料/);
  for (const text of ['[1]', '壞', null]) E.memory.attach({ get: () => text, set() {} });
  assert.deepEqual(E.memory.all(), {});
});

test('記憶寫在只能顯示的地方會報錯；寫法不對也說得出來', () => {
  assert.throws(() => compileNow(':: 板 [面板]\n@remember a = 1'), /面板會一直重畫/);
  assert.throws(() => compileNow(':: a\n@remember a'), /寫法是 @remember/);
  assert.throws(() => compileNow(':: a\n@remember a == 1'), /寫法是 @remember/);
  assert.throws(() => compileNow(':: a\n@forget'), /寫法是 @forget/);
});

test('kitan check：recall 的名字打錯會說；第二輪才有的段落走得到', async () => {
  const story = ':: 起\n{if recall("破關")}[[密室]]{/if}\n+ 走 -> 結尾\n\n:: 結尾\n@remember 破關 = true\n+ 再來\n  @restart\n\n:: 密室\n好\n+ 回 -> 起';
  const good = await check(await game({ 'story/a.kitan': story }), quick);
  assert.deepEqual([good.errors, good.notes, good.stats.visited], [[], [], 3]);
  const bad = await check(await game({ 'story/a.kitan': story.replace('recall("破關")', 'recall("破关")') }), quick);
  assert.match(bad.errors.join(), /a\.kitan:2 .*是不是要用「破關」/);
});

test('kitan check：版面裡的段落中途壞掉，會說是哪一行，不會自己當掉', async () => {
  const dir = await game({
    'story/a.kitan': ':: 起\n@set $層 = 0\n+ 走\n  @set $層 += 1\n\n:: 牌\n{["甲"][$層].length}',
    'layouts/default.html': '<main><b data-passage="牌"></b><div data-panel="log"></div><div data-panel="choices"></div></main>',
  });
  assert.match((await check(dir, quick)).errors.join(), /a\.kitan:7/);
});

test('存檔的條件和說明：不准存就丟出原因，自動存檔跳過', async () => {
  const E = boot(':: 起\n+ 打\n  @set $戰 = true', { state: { 戰: false, 章: 3 } });
  const saves = new Saves(E, { backend: memoryBackend(), allow: (S) => !S.戰 || '戰鬥中不能存檔', note: (S) => `第 ${S.章} 章` });
  assert.equal(saves.blocked, null);
  await saves.write('slot-1');
  assert.equal((await saves.list())[0].note, '第 3 章');
  pick(E, '打');
  assert.equal(saves.blocked, '戰鬥中不能存檔');
  await assert.rejects(saves.write('slot-2'), /戰鬥中/);
  assert.throws(() => saves.export(), /戰鬥中/);
  await assert.rejects(saves.code(), /戰鬥中/);
  assert.equal(await saves.auto(), null);
  assert.ok(saves.keep(), '重新整理時還是要留得住');
  assert.equal(new Saves(E, { backend: memoryBackend(), allow: () => false }).blocked, '現在不能存檔。');
});

test('繼續、清空、看一格', async () => {
  const E = boot(':: 起\n+ 走 -> 二\n\n:: 二\n完');
  const saves = savesOf(E);
  assert.deepEqual([await saves.continue(), await saves.newest(), await saves.get('slot-1')], [false, null, null]);
  await saves.write('slot-1');
  pick(E, '走');
  await saves.auto();
  E.start(1);
  assert.equal(await saves.continue(), true);
  assert.deepEqual([E.S._passage, (await saves.get('slot-1')).state._passage], ['二', '起']);
  await saves.clear();
  assert.deepEqual(await saves.list(), []);
});

test('整包匯出再匯入：格數、內容一樣，讀的時候當成別人給的', async () => {
  const story = ':: 起\n{$名}\n+ 走 -> 二\n\n:: 二\n完';
  const E = boot(story, { state: { 名: '福' } });
  const saves = savesOf(E);
  await saves.write('slot-1');
  pick(E, '走');
  await saves.write('slot-3');
  await saves.auto();
  E.memory.set('破關', true);
  E.memory.set('壞', '{alert(1)}');
  const text = await saves.exportAll();
  const F = boot(story, { state: { 名: '' } });
  const other = savesOf(F);
  await other.write('slot-1');
  assert.deepEqual(await other.importAll(text, { check: true }), { slots: ['slot-1', 'slot-3', 'auto-0'], taken: ['slot-1'] });
  assert.equal((await other.get('slot-3')), null);
  await other.importAll(text);
  assert.deepEqual((await other.list()).map(({ slot }) => slot).sort(), ['auto-0', 'slot-1', 'slot-3']);
  assert.deepEqual(F.memory.all(), { 破關: true });
  await other.read('slot-1');
  assert.deepEqual([main(F), F.S._foreign], ['福', 'clean']);
  await other.write('slot-2');
  assert.equal((await other.get('slot-2')).foreign, undefined);
  await assert.rejects(other.importAll('{"format":1,"kind":"all","game":"別的","slots":{}}'), /另一款/);
  await assert.rejects(other.importAll('{"format":1,"kind":"all","game":"t","slots":{"slot-99":{}}}'), /沒有可以匯入/);
  await assert.rejects(other.importAll('{"format":1,"kind":"all","game":"t","slots":{"slot-1":{}}}'), /不是這個引擎/);
  await assert.rejects(other.importAll('壞'), /讀不出來/);
});

test('存檔碼：貼上就接著玩；缺一截、亂寫都說得出來', async () => {
  const E = boot(':: 起\n+ 走 -> 二\n\n:: 二\n{$_turn}');
  pick(E, '走');
  const code = await savesOf(E).code();
  assert.match(code, /^M1:[\w-]+$/);
  assert.ok(code.length < savesOf(E).export().length);
  const F = boot(':: 起\n+ 走 -> 二\n\n:: 二\n{$_turn}');
  await savesOf(F).readCode(` ${code.slice(0, 40)}\n${code.slice(40)} `);
  assert.deepEqual([F.S._passage, main(F), F.S._foreign], ['二', '2', 'clean']);
  await savesOf(F).readCode(`M0:${Buffer.from(savesOf(E).export()).toString('base64url')}`);
  for (const bad of [code.slice(0, -20), 'M1:abc', 'hello', '']) await assert.rejects(savesOf(F).readCode(bad), /存檔碼讀不出來/, bad);
});

test('重新整理之後還能往回退，最多 10 步，退到底再走回來都一樣', () => {
  const story = ':: 起\n@set _格 = $次\n{$次}\n+ 加\n  @set $次 += 1\n  @do $清單.push({ n: $次 })\n  加了\n+ 走 -> 二\n+ 丟\n  @do delete $物.a\n\n:: 二\n{$次}\n+ 回 -> 起';
  const more = { state: { 次: 0, 清單: [], 物: { a: 1 } } };
  const E = boot(story, more);
  for (let i = 0; i < 8; i++) pick(E, i === 3 ? '丟' : '加');
  for (const label of ['走', '回', '加', '加']) pick(E, label);
  E.back();
  const before = E.store.snapshot();
  const text = savesOf(E).keep();
  assert.deepEqual([E.store.snapshot(), E.canForward], [before, true], '留一份不能動到現在的狀態');
  const F = boot(story, more);
  savesOf(F).resume(text);
  const states = (G) => {
    const all = [G.store.snapshot()];
    while (all.length < 11 && G.back()) all.push(JSON.parse(JSON.stringify(G.store.snapshot())));
    return all;
  };
  assert.equal(F.history().length, 11);
  assert.deepEqual(F.history().slice(1).map(({ label }) => label), E.history().slice(-11, -1).map(({ label }) => label));
  assert.deepEqual(states(F), states(E).map((one) => JSON.parse(JSON.stringify(one))));
  assert.equal(F.canBack, false);
  while (F.forward());
  assert.deepEqual(F.store.snapshot(), before);
  pick(F, '走');
  F.back();
  assert.deepEqual(F.store.snapshot(), before);
});

test('重新整理之後：段落被刪掉的那幾步不留；舊格式也接得回來', () => {
  const E = boot(':: 起\n+ 走 -> 二\n\n:: 二\n+ 走 -> 三\n\n:: 三\n+ 等');
  pick(E, '走');
  pick(E, '走');
  pick(E, '等');
  const text = savesOf(E).keep();
  const F = boot(':: 起\n字\n\n:: 三\n+ 等');
  savesOf(F).resume(text);
  assert.deepEqual([F.S._passage, F.back(), F.back(), F.S._passage], ['三', true, false, '三']);
  const { past, ...old } = JSON.parse(text);
  savesOf(F).resume(JSON.stringify(old));
  assert.equal(F.canBack, false);
  assert.equal(past.steps.length, 3);
});

// ---- 25. 示範 ----

const DEMOS = { 聊天: 'phone-chat', 商店: 'market', 戰鬥: 'duel', 小說: 'letter' };

for (const [label, folder] of Object.entries(DEMOS)) {
  test(`示範「${label}」：檢查沒有錯，沒有碰引擎內部，也能當 kitan new 的範本`, async () => {
    const root = fileURLToPath(new URL(`../examples/${folder}`, import.meta.url));
    const { errors } = await check(await openProject(root), { runs: 12, steps: 80 });
    assert.deepEqual(errors, []);
    for (const file of await readdir(root, { recursive: true })) {
      if (/^(dist|node_modules)/.test(file) || !/\.(js|kitan|md|html)$/.test(file)) continue;
      const text = await readFile(path.join(root, file), 'utf8');
      assert.doesNotMatch(text, /src\/(core|view)|Kitan\.|E\.store|\$_\w|S\._(?!passage\b)/, `${file} 用到引擎內部`);
    }
    const target = path.join(await mkdtemp(path.join(tmpdir(), 'kitan-006-')), '我的');
    made.push(path.dirname(target));
    await promisify(execFile)(process.execPath, [cli, 'new', target, '--from', label]);
    const fresh = await openProject(target);
    assert.deepEqual([fresh.config.id, fresh.config.title, existsSync(path.join(target, 'dist'))], ['我的', '我的', false]);
    const definition = await loadDefinition(fresh);
    assert.deepEqual([definition.id, definition.title], ['我的', '我的']);
  });
}

test('kitan new --from 沒有的範本：說有哪些，不會留下空資料夾', async () => {
  const target = path.join(tmpdir(), `kitan-006-none-${process.pid}`);
  await assert.rejects(promisify(execFile)(process.execPath, [cli, 'new', target, '--from', '射擊']), (error) => /聊天、商店、戰鬥、小說/.test(error.stderr));
  assert.equal(existsSync(target), false);
});
