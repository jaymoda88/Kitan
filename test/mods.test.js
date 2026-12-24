/** 路線圖第 23 項：模組只改一小段。多語系也走同一條路，一起測。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { CompileError, Engine, Saves, compileNow, memoryBackend } from '../src/core/index.js';
import { mix, sortMods, spokenAssets } from '../src/core/mix.js';
import { split } from '../src/core/parse.js';
import { applyStep, readPatch, stepsOf } from '../src/core/patching.js';
import { rewrite } from '../src/core/retell.js';
import { nameOfLang, pickLang, translator } from '../src/core/text.js';
import { Words, readCells, readWords } from '../src/core/words.js';
import { unpack, unzip } from '../src/core/zip.js';
import { en } from '../src/strings/en.js';
import { collect, damage, isStale, isWordy, merge } from '../tools/words.js';

const KITCHEN = `:: 廚房
湯還在滾。
[老陳] 別碰，那是明天的。
+ 偷喝一口
  真香。
  -> 廚房
+ 回大廳 -> 大廳
:: 大廳
爐火很旺。
* 坐下
  -> 廚房`;

const mod = (id, story, more = {}) => {
  const all = split(story ?? '', id);
  const patches = all.filter((one) => one.tags.includes('修補')).map((one) => ({ passage: one.name, steps: readPatch(one) }));
  return { id, name: id, pieces: all.filter((one) => !one.tags.includes('修補')), patches, parts: [], assets: {}, ...more };
};
const t = translator();
const blend = (mods, { story = KITCHEN, files = [['a.kitan', story]], ...more } = {}) => mix({ story: compileNow(story, 'a.kitan'), files, mods, t, ...more });
const play = (mixed, more = {}, definition = {}) => {
  const E = new Engine({ id: 't', ...definition }, { plugins: [{ story: mixed.story }], mods: mixed.mods, ...more });
  E.start(1);
  return E;
};
const text = (E) => E.S._log.map((one) => one.html).join('\n').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const labels = (E) => E.menu().map((one) => one.label);
const step = (how, find, added, all = false) => ({ how, find, text: added, all });

test('兩個模組改同一段的不同地方，都生效', () => {
  const a = mod('甲', ':: 廚房 [修補]\n=== 找\n別碰，那是明天的。\n=== 換成\n喝吧，今天煮多了。');
  const b = mod('乙', ':: 廚房 [修補]\n=== 找\n+ 回大廳\n=== 前面加\n+ 加鹽\n  太鹹了。');
  for (const order of [[a, b], [b, a]]) {
    const mixed = blend(order);
    const E = play(mixed);
    assert.match(text(E), /喝吧，今天煮多了/);
    assert.deepEqual(labels(E), ['偷喝一口', '加鹽', '回大廳']);
    assert.equal(mixed.notes.size, 0);
  }
});

test('整段換掉的和只改一小段的可以並存，不管誰先誰後', () => {
  const whole = mod('整段', ':: 廚房\n新的廚房。\n+ 回大廳 -> 大廳');
  const small = mod('小改', ':: 廚房 [修補]\n=== 找\n+ 回大廳\n=== 前面加\n+ 開窗');
  for (const order of [[whole, small], [small, whole]]) {
    const E = play(blend(order));
    assert.match(text(E), /新的廚房/);
    assert.deepEqual(labels(E), ['開窗', '回大廳']);
  }
});

test('找不到要改的字：說出是哪一段、誰先改過，其他的照樣生效', () => {
  const a = mod('甲', ':: 廚房 [修補]\n=== 找\n湯還在滾。\n=== 換成\n湯冷了。');
  const b = mod('乙', ':: 廚房 [修補]\n=== 找\n湯還在滾。\n=== 換成\n湯燒乾了。\n=== 找\n真香。\n=== 換成\n好燙。');
  const mixed = blend([a, b]);
  assert.deepEqual(mixed.notes.get('乙'), [{ text: '「廚房」裡找不到「湯還在滾。」，這一處沒有改。這一段先被「甲」改過。', bad: true }]);
  const E = play(mixed);
  E.choose(E.menu()[0].id);
  assert.match(text(E), /好燙.*湯冷了/);
});

test('不知道要改哪一個、段落不存在、遊戲沒附原文、改完壞掉：都說清楚，遊戲照常', () => {
  const said = (story, more) => {
    const mixed = blend([mod('甲', story)], more);
    assert.match(text(play(mixed)), /湯還在滾/);
    return mixed.notes.get('甲')[0].text;
  };
  const twice = KITCHEN.replace('真香。', '湯還在滾。');
  assert.equal(said(':: 廚房 [修補]\n=== 找\n湯還在滾。\n=== 換成\n沒了', { story: twice }), '「廚房」裡有 2 個地方都是「湯還在滾。」，不知道要改哪一個。');
  assert.equal(said(':: 廚方 [修補]\n=== 最前面\n字'), '找不到要改的段落「廚方」。是不是「廚房」？');
  assert.equal(said(':: 廚房 [修補]\n=== 最前面\n字', { files: null }), '改不了「廚房」：這個遊戲沒有附原文。');
  assert.match(said(':: 廚房 [修補]\n=== 最前面\n@if $a'), /^改了「廚房」之後劇本壞掉，這一段沒有改：/);
});

test('兩個模組換掉同一個東西：用後面的，並且說出來', () => {
  const mixed = blend([mod('甲', ':: 大廳\n甲的大廳。\n-> 廚房', { assets: { '圖.png': 'a' } }), mod('乙', ':: 大廳\n乙的大廳。\n-> 廚房', { assets: { '圖.png': 'b' } })]);
  assert.deepEqual(mixed.notes.get('乙').map((one) => one.text), ['「甲」也換掉了整段「大廳」，用的是這一個。', '「甲」也換掉了素材「圖.png」，用的是這一個。']);
  assert.equal(play(mixed).asset('圖.png'), 'b');
});

test('修補的各種寫法', () => {
  const lines = '甲\n  + 開門\n    走進去。\n\n    關上。\n  + 離開\n乙';
  assert.equal(applyStep(lines, step('after', '+ 開門', '+ 敲門\n  沒人。')), '甲\n  + 開門\n    走進去。\n\n    關上。\n  + 敲門\n    沒人。\n  + 離開\n乙', '加在選項後面，不會插進它的內容中間');
  assert.equal(applyStep(lines, step('before', '+ 離開', '+ 等')), '甲\n  + 開門\n    走進去。\n\n    關上。\n  + 等\n  + 離開\n乙');
  assert.equal(applyStep(lines, step('replace', '+ 開門\n  走進去。', '+ 推門\n  撞到頭。')), '甲\n  + 推門\n    撞到頭。\n\n    關上。\n  + 離開\n乙', '縮排不一樣也找得到，換上去的跟著縮排');
  assert.equal(applyStep('紅的紅的', step('replace', '紅', '藍', true)), '藍的藍的');
  assert.equal(applyStep('要付 30 元', step('replace', /付 (\d+)/, '給 $1$1')), '要給 3030 元');
  assert.equal(applyStep('要付 30 元', step('replace', '30', '$&')), '要付 $& 元', '一般文字裡的 $ 不會被當成記號');
  assert.equal(applyStep('甲\n乙\n丙', step('replace', '乙', '')), '甲\n\n丙');
  assert.equal(applyStep('甲', step('top', null, '零')), '零\n甲');
  assert.equal(applyStep('甲\n', step('bottom', null, '乙')), '甲\n乙');
  assert.deepEqual(stepsOf({ before: '甲', insert: '乙' }), [{ how: 'before', find: '甲', all: false, text: '乙' }]);
  assert.throws(() => stepsOf([{ find: '甲' }]), /patch 的寫法/);
  const bad = (body) => () => readPatch(split(`:: a [修補]\n${body}`, 'm.kitan')[0]);
  assert.throws(bad('=== 找\n甲'), /m\.kitan:2 {2}=== 找 後面要接/);
  assert.throws(bad('=== 換成\n甲'), /前面要先寫 === 找/);
  assert.throws(bad('=== 刪\n甲'), /看不懂「=== 刪」/);
  assert.throws(bad('直接寫字'), /要先寫 === 找/);
  assert.throws(() => compileNow(':: a [修補]\n=== 最前面\n字'), (error) => error instanceof CompileError && /只有模組能用/.test(error.message));
});

test('先後順序：after、before、needs，互相矛盾也不會卡住', () => {
  const names = ({ list }) => list.map((one) => one.name).join('');
  assert.equal(names(sortMods([{ name: '甲', after: ['乙'] }, { name: '乙' }, { name: '丙', before: ['乙'] }])), '丙乙甲');
  assert.equal(names(sortMods([{ name: '甲' }, { name: '乙' }, { name: '丙', after: ['沒裝的'] }])), '甲乙丙');
  const { list, lost } = sortMods([{ name: '甲', needs: ['乙'] }, { name: '乙', needs: ['丙'] }, { name: '丁' }]);
  assert.deepEqual([list.map((one) => one.name), lost.map((one) => [one.mod.name, one.needs])], [['丁'], [['乙', ['丙']], ['甲', ['乙']]]]);
  const round = sortMods([{ name: '甲', after: ['乙'] }, { name: '乙', after: ['甲'] }]);
  assert.deepEqual([names(round), round.circle], ['甲乙', ['甲', '乙']]);
});

test('change 拿到原本的、回傳改好的；模組裝到一半出錯只壞它自己；改不了遊戲的身分', () => {
  const game = { version: 2, npcs: { 顏: { name: '顏姨', color: 'red' } }, helpers: { 傷害: (n) => n }, stats: { hp: { max: 10, start: 5 } } };
  const mods = [
    { id: 'a', name: '甲', parts: [{ version: '9', id: 'x', change: { npcs: { 顏: (old) => ({ ...old, color: 'blue' }) }, helpers: { 傷害: (old) => (n) => old(n) * 2 } } }] },
    { id: 'b', name: '乙', parts: [{ change: { npcs: { 嚴: (old) => old } } }] },
    { id: 'c', name: '丙', parts: [{ setup: () => { throw new Error('壞了'); } }] },
  ];
  const E = play(blend([]), { mods }, game);
  assert.deepEqual([E.npcs.get('顏').name, E.npcs.get('顏').color, E.fn.傷害(3)], ['顏姨', 'blue', 6]);
  assert.deepEqual([E.config.id, E.config.version], ['t', 2]);
  assert.deepEqual(E.broken.map(({ mod: { name }, error }) => [name, error.message]), [['乙', '找不到npcs 裡的「嚴」。是不是要用「顏」？'], ['丙', '壞了']]);
});

// ---- 多語系 ---------------------------------------------------------------

const rows = [
  ['湯還在滾。', 'The soup is still boiling.'], ['別碰，那是明天的。', 'Hands off. That’s for tomorrow.'], ['偷喝一口', 'Steal a sip'], ['真香。', 'Delicious.'],
  ['回大廳', 'Back to the hall'], ['坐下', 'Sit down'], ['老陳', 'Old Chen'],
];
const speak = (list = rows, more = {}) => {
  const words = new Words(list);
  return [blend(more.mods ?? [], { words, ...more }), { table: words, lang: 'en', words: en, langs: ['zh-Hant', 'en'] }];
};

test('換語言：印出來的是譯文，代號、段落、存檔都是原文，沒翻的用原文', () => {
  const E = play(...speak());
  assert.match(text(E), /The soup is still boiling\. Old Chen Hands off/);
  assert.deepEqual(labels(E), ['Steal a sip', 'Back to the hall']);
  const zh = play(blend([]));
  assert.deepEqual(E.menu().map((one) => one.id), zh.menu().map((one) => one.id));
  E.choose(E.menu()[1].id);
  assert.match(text(E), /爐火很旺/);
  E.choose(E.menu()[0].id); // * 坐下，只能選一次
  const save = E.store.snapshot();
  zh.store.replace(save, zh.initialState());
  zh.choose(zh.menu()[1].id);
  assert.deepEqual(labels(zh), [], '英文時選過的一次性選項，換回中文也算選過');
  assert.equal(zh.H.lang(), 'zh-Hant');
  assert.equal(E.H.lang(), 'en');
});

test('同一句在不同段落可以有不同的譯法；整行可以連說話的人一起翻', () => {
  const story = ':: 甲\n開\n[門房 笑] 請進。\n-> 乙\n:: 乙\n開\n+ 開 -> 甲';
  const E = play(...speak([['開', 'Open'], ['開', 'On', '乙'], ['[門房 笑] 請進。', '[Porter smiling] Come in.']], { story }));
  assert.match(text(E), /On/);
  assert.deepEqual(labels(E), ['On']);
  E.config.flow = 'scroll';
  E.choose(E.menu()[0].id);
  assert.match(text(E), /Open Porter smiling Come in\. On/);
});

test('狀態裡存的一直是原文：條件不用改，印出來才換', () => {
  const story = ":: 甲\n@set $天氣 = '晴天'\n今天{$天氣}。\n@if $天氣 == '晴天'\n出門。\n@end\n{select $職業 廚師 水手} {radio $房 樓上 label=樓上的房間}\n[[走->乙][$職業 = '水手']]\n+ {$天氣}真好 -> 乙\n:: 乙\n{$職業}\n+ 回 -> 甲";
  const list = [['晴天', 'sunny'], ['今天{$天氣}。', 'It is {$天氣} today.'], ['出門。', 'Go out.'], ['廚師', 'cook'], ['水手', 'sailor'], ['樓上的房間', 'Upstairs room'], ["[[走->乙][$職業 = '水手']]", "[[Go now->乙][$職業 = '水手']]"], ['{$天氣}真好', 'Such a {$天氣} day']];
  const E = play(...speak(list, { story }));
  assert.match(text(E), /It is sunny today\..*Go out\..*cook sailor.*Upstairs room.*Go now/);
  assert.deepEqual([E.S.天氣, E.S.職業, labels(E)], ['晴天', '廚師', ['Such a sunny day']]);
  const zh = play(blend([], { story }));
  const act = (engine) => /data-act="([^"]+)"/.exec(engine.S._log.map((one) => one.html).join(''))[1].replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&#39;', "'");
  assert.equal(act(E), act(zh), '連結的代號不跟著語言變');
  assert.ok(E.choose(act(E)));
  assert.deepEqual([E.S.職業, text(E)], ['水手', 'sailor']);
});

test('名字、數值、版面、設定、當劇本印的文字、介面都換', () => {
  const definition = {
    title: '旅店', npcs: { 顏: { name: '顏姨' } }, stats: { 體力: { min: 0, max: 9, start: 3, tiers: [[0, '累']] } }, strings: { 存檔: '寫日記', 設定: '調整' },
    scenes: { 廳: { name: '大廳', mount() {} } }, data: { 事件: '門開了。\n+ 進去\n  進去了。' }, layouts: { 頁: '<main title="旅店"><h2>大廳</h2><b class="大廳">{x}</b></main>' },
    clock: { phases: [['00:00', '半夜']] },
  };
  const list = [['旅店', 'The Inn'], ['顏姨', 'Aunt Yan'], ['體力', 'Stamina'], ['累', 'tired'], ['大廳', 'Hall'], ['門開了。', 'The door opens.'], ['進去', 'Go in'], ['寫日記', 'Write'], ['半夜', 'midnight']];
  const [mixed, more] = speak(list, { story: ':: 甲\n[顏] 嗯\n{clock.phase}\n@kitan data.事件' });
  const E = play(mixed, more, definition);
  assert.deepEqual([E.title, E.npcs.get('顏').name, E.schema.體力.label, E.tier('體力'), E.scenes.get('廳').name], ['The Inn', 'Aunt Yan', 'Stamina', 'tired', 'Hall']);
  assert.match(text(E), /Aunt Yan 嗯 midnight The door opens\./);
  assert.deepEqual(labels(E), ['Go in']);
  assert.equal(E.layouts.get('頁'), '<main title="The Inn"><h2>Hall</h2><b class="大廳">{x}</b></main>');
  assert.deepEqual([E.t('存檔'), E.t('設定'), E.t('讀取'), E.t('累')], ['Write', 'Settings', 'Load', 'tired'], '作者改過又有翻的用它，沒翻的用英文語言包');
});

test('譯文寫壞了就用原文，並且回報', () => {
  const faults = [];
  const [mixed, more] = speak([['湯還在滾。', 'Soup {if}'], ['偷喝一口', 'Sip']], { fault: (error) => faults.push(error.message) });
  assert.match(text(play(mixed, more)), /湯還在滾/);
  assert.equal(faults.length, 1);
});

test('模組加的字也能翻：模組改過的段落照樣換語言', () => {
  const small = mod('甲', ':: 廚房 [修補]\n=== 找\n+ 回大廳\n=== 前面加\n+ 加鹽');
  const [mixed, more] = speak([...rows, ['加鹽', 'Add salt']], { mods: [small] });
  assert.deepEqual(labels(play(mixed, more)), ['Steal a sip', 'Add salt', 'Back to the hall']);
});

test('切換語言時，畫面上的字也換過去；數值、骰子、打過的字、點開的地方都不變', async () => {
  const story = ":: 甲\n擲到 {random(1, 999)}。{reveal 看}裡面{/reveal}\n@slot 處\n舊的\n@end\n+ 喝\n  @replace 處 新的\n  你喝了。\n+ 換 -> 乙\n:: 乙\n到了。{random(1, 999)}\n+ 回 -> 甲";
  const list = [['擲到 {random(1, 999)}。{reveal 看}裡面{/reveal}', 'Rolled {random(1, 999)}. {reveal Look}Inside{/reveal}'], ['舊的', 'Old'], ['新的', 'New'], ['你喝了。', 'You drink.'], ['到了。{random(1, 999)}', 'Here. {random(1, 999)}'], ['喝', 'Drink']];
  const zh = play(blend([], { story }), {}, { state: { 名字: '' } });
  zh.reveal(/data-reveal="([^"]+)"/.exec(zh.S._log[0].html)[1]);
  zh.choose(zh.menu()[0].id);
  zh.put({ to: ['S', '名字'], kind: 'input' }, '阿岑');
  const said = text(zh);
  const saves = (E) => new Saves(E, { backend: memoryBackend() });
  const kept = saves(zh).keep();
  const [mixed, more] = speak(list, { story });
  const E = play(mixed, more, { state: { 名字: '' } });
  const save = JSON.parse(kept);
  assert.equal(save.lang, 'zh-Hant');
  rewrite(E, saves(E), kept, save);
  saves(E).resume(JSON.stringify(save));
  const number = /擲到 (\d+)/.exec(said)[1];
  assert.equal(text(E), `Rolled ${number}. Inside New You drink.`);
  assert.deepEqual([E.S.名字, E.S._rng, E.S._turn], ['阿岑', zh.S._rng, zh.S._turn]);
  assert.match(E.S._log.at(-1).label, /Drink/);
  assert.ok(E.back());
});

test('挑語言：照瀏覽器想要的順序，對不上就用原文', () => {
  const have = ['zh-Hant', 'en', 'zh-Hans'];
  assert.deepEqual([['en-US'], ['zh-TW'], ['zh-CN'], ['fr', 'en-GB'], ['ja'], ['zh-HK']].map((wants) => pickLang(wants, have)), ['en', 'zh-Hant', 'zh-Hans', 'en', null, 'zh-Hant']);
  assert.equal(pickLang(['zh-CN'], ['en', 'zh-Hant']), 'zh-Hant', '沒有簡中就給繁中，比英文好');
  assert.deepEqual(['en', 'ja', 'zh-Hans', 'zh-Hant'].map(nameOfLang), ['English', '日本語', '简体中文', '繁體中文']);
  assert.deepEqual(spokenAssets({ '門/招牌.png': 'a', '門/招牌.en.png': 'b', '門/招牌.ja.png': 'c', 'en.png': 'd' }, 'en'), { '門/招牌.png': 'b' });
});

// ---- 檔案 -----------------------------------------------------------------

test('翻譯檔：Excel 存的 CSV、TSV、JSON 都讀得懂', () => {
  assert.deepEqual(readCells('\uFEFF原文,譯文\r\n"甲,乙","A ""B"""\r\n007,\r\n'), [['原文', '譯文'], ['甲,乙', 'A "B"'], ['007', '']]);
  assert.deepEqual(readWords('en.csv', '譯文;段落;原文\nOpen;門口;開\n'), [['開', 'Open', '門口']]);
  assert.deepEqual(readWords('en.tsv', 'source\ttarget\n甲\tA'), [['甲', 'A', '']]);
  assert.deepEqual(readWords('en.json', '{"甲":"A"}'), [['甲', 'A']]);
  assert.throws(() => readWords('en.csv', '甲,乙'), /第一列要有「原文」和「譯文」/);
  assert.throws(() => readWords('en.csv', '原文,譯文\n甲,乙,A'), /「甲」這一列多了一格/);
  assert.throws(() => readCells('原文,譯文\n"沒關'), /第 2 行的引號/);
});

test('抽字：看得到的都抽，只有圖片和數值的不抽', () => {
  const wordy = ['你好', '{if $a}你好{/if}', "{either('晴', '雨')}", '[[門->廳]]', '{reveal 看}x{/reveal}'];
  const not = ['<img src="圖.png">', '{$名字}', '{$a} / {$b}', "{if $a == '晴'}{$b}{/if}", '{+ 開門}', '……', '{slot 處}{/slot}'];
  assert.deepEqual([wordy.filter((one) => !isWordy(one)), not.filter(isWordy)], [[], []]);
  const story = ":: 甲\n[顏 笑] 坐吧。\n@look 微笑\n@set $天氣 = '晴天'\n+ 走\n  @hint 很遠\n  @need $a :: 走不動\n  好累。\n{select $職 廚師 水手}";
  const found = collect({ sources: [['a.kitan', story]], E: new Engine({ id: 't', state: { a: 1 }, npcs: { 顏: { name: '顏姨' } }, story }) });
  assert.deepEqual(found.map((one) => `${one.kind} ${one.text}`), ['台詞 坐吧。', '選項 走', '選項 很遠', '選項 走不動', '內文 好累。', '值 廚師', '值 水手', '值 晴天', '名字 顏姨']);
  assert.equal(found[0].where, 'a.kitan:2 顏姨');
});

test('再抽一次：填過的留著，原文改過的先放舊譯文並標出來，拿掉的留在最後面', () => {
  const units = ['湯還在滾，冒著煙。', '新的一句', '真香。'].map((one) => ({ text: one, kind: '內文', where: 'a:1' }));
  const old = [{ 原文: '湯還在滾。', 譯文: 'Soup boils.' }, { 原文: '真香。', 譯文: 'Yum.', 備註: '我的筆記' }, { 原文: '真香。', 譯文: 'Tasty.', 段落: '大廳' }, { 原文: '完全不一樣', 譯文: 'Other' }, { 原文: '沒翻過的', 譯文: '' }];
  const next = merge(units, old);
  assert.deepEqual(next.rows.map((row) => [row[0], row[1], row[4]]), [['湯還在滾，冒著煙。', 'Soup boils.', ''], ['新的一句', '', ''], ['真香。', 'Yum.', ''], ['真香。', 'Tasty.', '大廳'], ['完全不一樣', 'Other', '']]);
  assert.ok(isStale(next.rows[0][5]));
  assert.equal(next.rows[2][5], '我的筆記');
  assert.deepEqual([next.fresh, next.changed, next.gone], [2, 1, 1]);
});

test('譯文動到不該動的：說得出是哪裡', () => {
  assert.equal(damage('你有 {$錢} 元', 'You have {$錢}'), null);
  assert.equal(damage("{if $a}甲{else}乙{/if}", 'A or B'), null, '條件可以改寫');
  assert.equal(damage('你有 {$錢} 元', 'You have {$money}'), '譯文少了 {$錢}。');
  assert.equal(damage('甲', 'A {$錢}'), '譯文多了 {$錢}，原文沒有。');
  assert.match(damage('{select $職 廚師 水手}', '{select $職 cook sailor}'), /存進存檔的值，不能翻/);
  assert.equal(damage('{input $名 label=名字}', '{input $名 label="Your name"}'), null);
  assert.match(damage("[[走->乙][$a = 1]]", '[[Go->乙]]'), /連結少了/);
});

test('解壓縮：打包工具壓的原文，和玩家給的 .zip', async () => {
  assert.deepEqual(await unpack(gzipSync(JSON.stringify([['a', '字']])).toString('base64')), [['a', '字']]);
  const files = [['包/mod.json', '{"name":"包"}', true], ['包/圖.png', 'xyz', false]];
  const parts = [];
  const list = [];
  let at = 0;
  for (const [name, body, squeeze] of files) {
    const [path, plain] = [Buffer.from(name), Buffer.from(body)];
    const data = squeeze ? deflateRawSync(plain) : plain;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(path.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(squeeze ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(plain.length, 24);
    entry.writeUInt16LE(path.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(head, path, data);
    list.push(entry, path);
    at += 30 + path.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(at, 16);
  const found = await unzip(new Uint8Array(Buffer.concat([...parts, ...list, end])));
  assert.deepEqual(found.map(({ path, bytes }) => [path, new TextDecoder().decode(bytes)]), files.map(([name, body]) => [name, body]));
  await assert.rejects(unzip(new Uint8Array(50)));
  await assert.rejects(unzip(new Uint8Array(Buffer.concat([...parts, ...list, end]).subarray(40))));
});
