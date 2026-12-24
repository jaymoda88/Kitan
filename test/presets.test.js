/** UI preset：骨架、只換幾塊、檢查、複製成自己的。畫面的部分在 test/browser/checks-presets.js。 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { Engine } from '../src/core/index.js';
import { PRESET_NAMES, currentLayout, holds, layoutOf, readLayout } from '../src/core/layout.js';
import { check } from '../tools/check.js';
import { eject } from '../tools/eject.js';
import { mapPage } from '../tools/map.js';
import { bundle, openProject, pickFaces } from '../tools/project.js';

const story = ':: 起\n字\n+ 換\n  @layout 手機\n+ 回去\n  @layout default\n\n:: 背包 [面板:左]\n空的\n\n:: 狀態\n還好';
const boot = (layout, more = {}) => {
  const E = new Engine({ id: 't', story, layout, ...more });
  E.start(1);
  return E;
};
const zone = (html, name) => new RegExp(`data-zone="${name}"[^>]*>([\\s\\S]*?)</(?:aside|header|footer|main|section|div)>\\n`).exec(html)?.[1];
const puts = (html) => [...html.matchAll(/data-(panel|passage|region)="([^"]+)"/g)].map((one) => one[2]);

test('preset 每一個都有文字區、選項區，作者標 [面板:左、中、右、上、下] 的都有地方放', () => {
  assert.deepEqual(PRESET_NAMES, ['簡潔', '三欄', '側欄', '視覺小說', '手機', '書頁']);
  for (const preset of PRESET_NAMES) {
    const layout = readLayout(layoutOf(boot({ preset })).html);
    for (const id of ['log', 'choices']) assert.ok(holds(layout, id, 'center'), `${preset} 沒有 ${id}`);
    for (const region of ['left', 'center', 'right', 'top', 'bottom']) assert.ok(holds(layout, '背包', region), `${preset} 收不到 ${region}`);
  }
  assert.ok(!holds(readLayout(layoutOf(boot({ preset: '書頁' })).html), 'vitals', 'left'), '書頁只有文字，內建的數值不該跑出來');
  assert.equal(layoutOf(boot({ preset: 'novel' })).html, layoutOf(boot({ preset: '視覺小說' })).html, '英文代號也行');
});

test('preset 只換幾塊：沒寫到的照舊，關掉的整塊不見', () => {
  const whole = layoutOf(boot({ preset: '側欄' })).html;
  const E = boot({ preset: '側欄', 上: false, 左: ['背包', 'vitals'], 右: '狀態', 下: '<b data-bind="@title"></b>' });
  const { html } = layoutOf(E);
  assert.equal(zone(html, 'top'), undefined);
  assert.deepEqual(puts(zone(html, 'left')), ['背包', 'vitals']);
  assert.match(zone(html, 'right'), /data-passage="狀態"/);
  assert.match(zone(html, 'bottom'), /@title/);
  assert.equal(zone(html, 'center'), zone(whole, 'center'));
  assert.ok(E.panelList().some((one) => one.id === '狀態'), '指名的段落要變成面板');
  assert.ok(!/data-toggle/.test(layoutOf(boot({ preset: '側欄', 左: false })).html), '側欄沒了，開關也不用留');
});

test('preset 把內建面板搬到別塊，原本的位置會空出來，不會放兩次', () => {
  const { html } = layoutOf(boot({ preset: '視覺小說', 右: ['vitals', 'tools'], 背景: false }));
  assert.equal(puts(html).filter((id) => id === 'vitals').length, 1);
  assert.equal(puts(html).filter((id) => id === 'tools').length, 1);
  assert.deepEqual(puts(zone(html, 'right')), ['vitals', 'tools']);
  assert.ok(!puts(html).includes('scene'));
});

test('preset 能用自己的 .html 當零件；玩到一半能換，設定跟著走，能退回去', () => {
  const E = boot({ 上: '抬頭.html' }, { layouts: { 抬頭: '<h1 data-bind="@title"></h1>', 打架: { preset: '書頁', 上: false } } });
  assert.match(zone(layoutOf(E).html, 'top'), /<h1/);
  E.choose(E.menu()[0].id);
  assert.equal(E.S._layout, '手機');
  assert.match(layoutOf(E, '手機').html, /m-phone[\s\S]*<h1/, '換 preset 時，換掉的那一塊還在');
  assert.ok(holds(currentLayout(E), 'choices', 'center'));
  assert.doesNotMatch(layoutOf(E, '打架').html, /<h1/, '另外取名的版面各管各的');
  E.back();
  assert.equal(E.S._layout, null);
});

test('preset 寫錯時不會壞掉：提醒，其他塊照用', () => {
  const E = boot({ preset: '側蘭', 佐: '背包', 左: '貝包', 右: 5, 下: '沒有.html' });
  assert.match(layoutOf(E).html, /m-plain/);
  assert.match(layoutOf(boot({ columns: '1fr 2fr 1fr' })).html, /m-columns/, '只寫了 columns 的要的是三欄');
  for (const want of [/「側蘭」.*側欄/, /「佐」/, /「貝包」.*背包/, /「右」要寫/, /沒有\.html/]) assert.ok(E.warnings.some((text) => want.test(text)), `${want}\n${E.warnings.join('\n')}`);
});

const made = [];
after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));
async function project(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'kitan-preset-'));
  made.push(root);
  for (const [file, text] of Object.entries({ 'story/a.kitan': story, ...files })) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
  return openProject(root);
}
const run = async (files) => check(await project(files), { runs: 4, steps: 20 });

test('preset 沒有 game.js 也能選：寫在 kitan.json', async () => {
  const { errors } = await run({ 'kitan.json': '{ "layout": { "preset": "手機", "左": ["背包", "狀態"] } }' });
  assert.deepEqual(errors, []);
  assert.match((await run({ 'kitan.json': '{ "layout": { "preset": "手雞" } }' })).errors.join(), /手雞.*可以用的有 簡潔/);
});

test('preset 的 kitan check：名稱打錯、放兩次、把別人的面板擠掉、沒有選項區', async () => {
  const at = async (layout) => {
    const { errors, notes } = await run({ 'kitan.json': JSON.stringify({ layout }) });
    return [...errors, ...notes].join('\n');
  };
  assert.match(await at({ 左: '貝包' }), /kitan\.json:1 {2}layout：版面的「左」：找不到面板或段落「貝包」。是不是要用「背包」/);
  assert.match(await at({ 左: ['背包', '狀態'], 右: '狀態' }), /「狀態」放了兩次/);
  assert.match(await at({ 左: '狀態' }), /「背包」要放在「左」，但版面設定（layout）把那一塊換掉或關掉了/);
  assert.match(await at({ 中: 'log' }), /沒有放選項區/);
  const bad = await run({ 'story/a.kitan': story.replace('@layout 手機', '@layout 手雞') });
  assert.match(bad.errors.join('\n'), /a\.kitan:4 .*版面「手雞」/);
  const both = await run({ 'kitan.json': '{ "layout": { "preset": "手機" } }', 'layouts/default.html': '<main data-panel="log"></main><i data-panel="choices"></i><i data-region="左"></i>' });
  assert.deepEqual(both.errors, []);
  assert.match(both.notes.join('\n'), /preset 沒有用到/);
});

test('自己的版面：data-region 能寫中文，data-toggle 要對得上 data-zone', async () => {
  const page = (zoneName) => `<aside data-zone="左" data-region="左"></aside><button data-toggle="${zoneName}">收</button><main data-region="center"></main>`;
  assert.deepEqual((await run({ 'layouts/default.html': page('左') })).errors, []);
  assert.match((await run({ 'layouts/default.html': page('右') })).errors.join(), /data-toggle="右"/);
});

test('kitan layout：骨架和長相都變成自己的，跟引擎脫鉤，不會蓋掉舊檔', async () => {
  const one = await project({ 'kitan.json': '{ "layout": { "preset": "側欄", "右": "狀態" } }', 'style.css': '.舊 { color: red; }\n' });
  const { own } = await eject(one, { preset: null });
  const html = await readFile(path.join(one.root, 'layouts/default.html'), 'utf8');
  const css = await readFile(path.join(one.root, 'style.css'), 'utf8');
  assert.equal(own, 'my-sidebar');
  assert.match(html, /class="m-preset my-sidebar"[\s\S]*data-passage="狀態"/);
  assert.ok(!/data-preset|m-sidebar/.test(html + css), '還連著引擎的樣式');
  assert.match(css, /^\.舊 \{ color: red; \}[\s\S]*\.my-sidebar > \.m-left[\s\S]*\[data-layout='default'\]/);
  assert.equal(css.split('{').length, css.split('}').length, '樣式切壞了');
  await assert.rejects(eject(one, { preset: '手機' }), /不會覆蓋/);
  await eject(one, { preset: '手機', name: '訊息' });
  assert.match(await readFile(path.join(one.root, 'layouts/訊息.html'), 'utf8'), /m-preset 訊息/);
  for (const preset of PRESET_NAMES) await eject(one, { preset, name: `抄${preset}` });
});

test('段落地圖：放進 layout 的段落不算沒人連', async () => {
  const page = await mapPage(await project({ 'kitan.json': '{ "layout": { "右": ["狀態"] } }' }));
  const box = /<button class="([^"]*)"[^>]*data-name="狀態"/.exec(page)[1];
  assert.ok(!box.includes('bad'), box);
});

test('打包只留用得到的字型分片；沒寫範圍的照留', () => {
  const face = (name, range) => `@font-face { font-family: ${name};${range ? ` unicode-range: ${range};` : ''} }`;
  const css = [face('甲', 'U+4E00-4E10,U+61'), face('乙', 'U+5B??'), face('丙', 'U+7000'), face('丁')].join('\n');
  const kept = [...pickFaces(css, ['a', '字'].map((one) => one.codePointAt(0))).matchAll(/font-family: (.)/g)].map((one) => one[1]);
  assert.deepEqual(kept, ['甲', '乙', '丁']);
});

test('"fonts": false 不放預設字型；預設會放，而且只放一部分', async () => {
  const size = async (config) => (await bundle(await project({ 'kitan.json': JSON.stringify(config) }))).css.length;
  const [none, some] = await Promise.all([size({ fonts: false }), size({})]);
  assert.ok(none < 100_000, `不放字型還有 ${none}`);
  assert.ok(some > none + 50_000 && some < 400_000, `放了 ${some}，不放是 ${none}`);
});
