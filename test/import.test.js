/** 0.0.7：kitan import，把 SugarCube 遊戲轉成 Kitan 專案。 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { Engine, compileNow } from '../src/core/index.js';
import { check } from '../tools/check.js';
import { convertGame, outline, readGame, writeGame } from '../tools/import.js';
import { openProject } from '../tools/project.js';
import { convertCode, splitScript } from '../tools/twine-code.js';
import { parseMarkup, readArgs, readStoryFile } from '../tools/twee.js';

const dirs = [];
const folder = async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kitan-import-'));
  dirs.push(dir);
  return dir;
};
after(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

/** 只轉一段。 */
const turn = (text, { more = [], script = '', tags = [], name = 'Start' } = {}) => convertGame({ story: { passages: [{ name, tags, text }, ...more], script, style: '' } });
const body = (text, options) => {
  const result = turn(text, options);
  return { ...result.done[0], text: result.done[0].lines.join('\n'), result };
};
const same = (from, to, options) => {
  const { text, todos } = body(from, options);
  assert.deepEqual(todos, [], from);
  assert.equal(text, to, from);
};
const live = (result, { start = 'Start', ...more } = {}) => {
  const story = [...result.files].filter(([file]) => file.startsWith('story/')).map(([file, text]) => compileNow(text, file));
  const E = new Engine({ id: 't', start, ...more }, { plugins: [{ story }] });
  E.start(1);
  return E;
};
const page = (E) => E.S._log.map(({ html }) => html).join('').replace(/<!--.*?-->/g, '').replace(/<\/(?:p|div|li)>/g, ' ').replace(/<[^>]*>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const press = (E, label) => E.choose(E.menu().find((one) => one.label === label).id);

test('24 讀 .twee：標籤、位置、跳脫的名稱、程式和樣式段落', () => {
  const story = readStoryFile(':: StoryTitle\n舊旅店\n\n:: StoryData\n{"ifid":"A-1","format":"SugarCube","start":"門口 [左]"}\n\n:: 門口 \\[左\\] [室內 夜] {"position":"1,2"}\n內文\n第二行\n\n\n:: 程式 [script]\nsetup.a = 1;\n:: 樣子 [stylesheet]\nb { color: red }\n');
  assert.deepEqual([story.title, story.ifid, story.start, story.format], ['舊旅店', 'A-1', '門口 [左]', 'SugarCube']);
  assert.deepEqual(story.passages.map(({ name, tags, text }) => ({ name, tags, text })), [{ name: '門口 [左]', tags: ['室內', '夜'], text: '內文\n第二行' }]);
  assert.deepEqual([story.script, story.style], ['setup.a = 1;\n', 'b { color: red }\n'].map((one) => one.trimEnd()));
});

test('24 讀 Twine 匯出的 HTML；不是 SugarCube 的會說', async () => {
  const html = (format) => `<html><tw-storydata name="A &amp; B" startnode="2" format="${format}" format-version="2.36.1" ifid="X"><style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">i{}</style><script role="script" id="twine-user-script" type="text/twine-javascript">setup.x = 1 < 2;</script><tw-passagedata pid="1" name="甲" tags="a b" position="1,1">&lt;&lt;set $x to &quot;q&quot;&gt;&gt;</tw-passagedata><tw-passagedata pid="2" name="乙" tags="">hi</tw-passagedata></tw-storydata></html>`;
  const story = readStoryFile(html('SugarCube'));
  assert.deepEqual([story.title, story.start, story.passages[0].text, story.passages[0].tags, story.style], ['A & B', '乙', '<<set $x to "q">>', ['a', 'b'], 'i{}']);
  assert.match(story.script, /1 < 2/);
  const dir = await folder();
  await writeFile(path.join(dir, 'h.html'), html('Harlowe'));
  await assert.rejects(readGame(path.join(dir, 'h.html')), /Harlowe 的故事/);
  await writeFile(path.join(dir, 'n.html'), '<p>沒有故事</p>');
  await assert.rejects(readGame(path.join(dir, 'n.html')), /找不到段落/);
  await assert.rejects(readGame(path.join(dir, '沒有.html')), /找不到/);
});

test('24 macro 的參數怎麼切，照 SugarCube 的規則', () => {
  assert.deepEqual(readArgs('"a b" $x.y `1 + 2` 3 true foo [[去|門口]]').map(({ kind, value }) => [kind, value]), [
    ['text', 'a b'], ['code', '$x.y'], ['code', '1 + 2'], ['number', '3'], ['boolean', 'true'], ['text', 'foo'], ['link', '[[去|門口]]'],
  ]);
  const { nodes, problems } = parseMarkup('<<if $a is ">>">>甲<<else>>乙<</if>><<自>>');
  assert.deepEqual([nodes[0].args, nodes[0].body[0].s, nodes[0].clauses.length, problems], ['$a is ">>"', '甲', 1, []]);
  assert.deepEqual(parseMarkup('<<if 1>>沒關').problems, ['<<if>> 沒有收尾']);
});

test('24 內文的記號', () => {
  same("''粗'' //斜// __底__ ==刪== ~~下~~ ^^上^^ {{{原 樣}}}", '**粗** *斜* <u>底</u> ~~刪~~ <sub>下</sub> <sup>上</sup> `原 樣`');
  same('! 標題\n* 一\n** 二\n# 三\n----', '# 標題\n- 一\n  - 二\n1. 三\n---');
  same('$名 _x $a.b[0]。$$x', '\\$名 _x {$a.b[0]}。\\$x'); // SugarCube 的變數只認英文，$名 就是字
  same('[img[圖|a.png]] [img[a.png][門口]] [[門口]] [[去|門口]] [[去->門口]] [[門口<-去]] [[去|門口][$a to 1]]', '![圖](a.png) [[![](a.png)->門口]] [[門口->門口]] [[去->門口]] [[去->門口]] [[去->門口]] [[去->門口][$a to 1]]');
  same('@@.red.big;字@@ @@color:red;字@@ @@#spot;@@', '<span class="red big">字</span> <span style="color:red;">字</span> <span id="spot"></span>');
  same('+ 不是選項\n- 不是清單\n{大括號} `x` *星* <3 @人', '\\+ 不是選項\n\\- 不是清單\n\\{大括號} \\`x\\` \\*星\\* <3 @人');
  same('甲\\\n乙 /* 註 */ 丙', '甲乙 /* 註 */ 丙');
  same('<a data-passage="門口">去</a> <i @class="$c">x</i> <b class="q <<if $a is "k">>c<</if>>">y</b>', `<a data-goto="門口">去</a> <i class="{$c}">x</i> <b class="q {($a is 'k') ? 'c' : ''}">y</b>`);
});

test('24 常用的 macro', () => {
  same('<<set $a to 1, $b to "x">><<run $c.push(3)>><<unset $d>>', '@set $a to 1, $b to "x"\n@do $c.push(3)\n@set $d = null');
  same('你<<if $a gt 1>>贏<<elseif $a>>平<<else>>輸<</if>>了', '你{if $a gt 1}贏{elseif $a}平{else}輸{/if}了');
  same('<<if $a>>\n甲\n\n乙\n<</if>>', '@if $a\n甲\n\n乙\n@end');
  same('<<nobr>>\n甲\n<<if $a>>\n乙\n<</if>>\n<</nobr>>丙', '甲 {if $a}乙{/if}丙');
  same('<<switch $a>><<case 1 "二 三">>甲<<default>>乙<</switch>>', '@switch $a\n@case 1 "二 三"\n甲\n@default\n乙\n@end');
  same('<<for _i to 0; _i lt $list.length; _i++>>\n* _i\n<</for>>', '@for _i of $list.length\n- {_i}\n@end');
  same('<<for _k, _v range $list>>\n_k _v\n<</for>>', '@for _v, _k of $list\n{_k} {_v}\n@end');
  same('<<for _i to 1; _i lte 5; _i += 2>>\n_i\n<</for>>', '@for _i of fn.range(1, 6, 2)\n{_i}\n@end');
  same('<<for $n lt 3>><<set $n++>><</for>>', '@while $n lt 3\n@set $n++\n@end');
  same('<<link "睡" "門口">><<set $a to 1>><</link>>', '[[睡->門口][$a to 1]]');
  same('<<link "睡">><<set $a to 1>><<goto "門口">><</link>>', '+ 睡 -> 門口\n  @set $a to 1');
  same('左 <<button "按">><<set $a++>><</button>> 右', '左 {+ 按} 右\n+ 按\n  @set $a++');
  same('<<linkreplace "看">>一隻貓<</linkreplace>><<linkappend "再">>，又一隻<</linkappend>>', '{reveal 看}一隻貓{/reveal}{reveal 再}再，又一隻{/reveal}');
  same('門是<span id="門">關的</span>\n<<link "開">><<replace "#門">>開的<</replace>><</link>>', '門是<span id="門">{slot 門}關的{/slot}</span>\n+ 開\n  @replace 門 開的');
  same('<<timed 2s>>甲<<next>>乙<</timed>>', '@after 2s\n甲\n@end\n@after 4s\n乙\n@end');
  same('<<repeat 1s>><<set $a++>><<if $a gt 3>><<stop>><</if>><</repeat>>', '@every 1s\n@set $a++\n@if $a gt 3\n@stop\n@end\n@end');
  same('<<checkbox "$a" false true checked>> <<radiobutton "$b" "甲">> <<textbox "$c" "x">> <<numberbox "$d" 5>>', '@set $a = true\n@set $d = 5\n{check $a} {radio $b 甲} {input $c x} {number $d}');
  same('<<listbox "$a">><<option "甲">><<option "乙" selected>><</listbox>> <<cycle "$b">><<optionsfrom $list>><</cycle>>', '@set $a = "乙"\n{select $a 甲 乙} {cycle $b of $list}');
  same('<<back>> <<return "走">> <<type 40ms start 1s>>字<</type>> <<do>>$a<</do>>', '[[Back->@back]] [[走->@return]] {fx type speed=40ms delay=1000ms}字{/fx} {live: $a}');
  same('<<audio "雨" volume 0.5 loop play>>\n<<audio ":playing:not(:ui)" fadeoverto 3 0>>', '@audio 雨 play loop volume=0.5\n@audio :playing:not(:ui) pause fade=3s');
  same('<<script>>State.variables.a = 1;<</script>>', '@js\n$a = 1;\n@end');
});

test('24 常見的程式寫法', () => {
  const pairs = {
    '$a.random()': 'pick($a)',
    'random(9)': 'random(0, 9)',
    '$a.b.includesAny("x")': 'fn.includesAny($a.b, "x")',
    'State.variables.x + settings.y': "$x + setting('y')",
    'setup.f($a).last()': 'fn.f($a).at(-1)',
    'hasVisited("甲") and turns() gt 3': '(visited("甲") > 0) and $_turn gt 3',
    '$a !== undefined && typeof $b === "undefined"': '$a != null && $b == null',
    '`${State.variables.a}`': '`${$a}`',
  };
  for (const [from, to] of Object.entries(pairs)) assert.equal(convertCode(from), to);
  for (const code of ['$("#a").hide()', 'Dialog.close()', 'Story.get("a")', 'myThing.go()', 'window.foo(1)']) assert.throws(() => convertCode(code), /用到/, code);
});

test('24 轉不了的留下原文和原因，不假裝轉好了', () => {
  const { text, todos, result } = body('好的。\n<<addclass "#a" "b">>\n<<back "回" "甲">>\n<<run $(document).trigger("x")>>');
  assert.match(text, /^好的。\n\/\* 要自己轉：<<addclass "#a" "b">> \*\//);
  assert.deepEqual(todos.map(({ why }) => why), ['要換長相，請用 {if} 決定印哪個 class', '退回到某一段。Kitan 的 @back 只退一步', '用到 jQuery']);
  assert.deepEqual([result.stats.good, result.stats.look], [0, 1]);
  const report = result.files.get('import-report.txt');
  assert.match(report, /story\/劇情\.kitan:1　Start\n {2}第 3 行　<<addclass "#a" "b">>\n {6}要換長相/);
});

test('24 整段編不過的，原文收在註解裡，連結還在，算沒成功', () => {
  const { text, failed, result } = body('<<if $a b c>>甲<</if>> [[走->乙]] 註解的收尾 */', { more: [{ name: '乙', tags: [], text: '到了' }] });
  if (failed) assert.match(text, /這一段沒有轉成功[\s\S]*<<if \$a b c>>[\s\S]*\[\[走->乙\]\]$/);
  else assert.match(text, /要自己轉：/);
  assert.equal(result.stats.good, 1);
  live(result);
});

test('24 遊戲自己的 JavaScript：能搬的搬，不能的留給作者，兩邊都不執行', () => {
  globalThis.碰過 = false;
  const { code, rest, moved, missing, broken, globals } = splitScript(`
    window.setup = window.setup || {};
    globalThis.碰過 = true;
    (function () {
      setup.價 = { 麵包: 3 };
      function twice(n) { return n * 2; }
      setup.pay = function (n) { State.variables.gold -= twice(n); return [1, 2].random(); };
    })();
    window.rest = function () { State.variables.hp = 10; };
    setup.show = () => $("#a").show();
    setup.both = () => setup.show();
    Macro.add("hi", { handler() {} });
  `);
  assert.equal(globalThis.碰過, false);
  delete globalThis.碰過;
  assert.match(code, /setup\.pay = function \(n\) \{ E\.S\.gold -= twice\(n\); return E\.H\.pick\(\[1, 2\]\); \}/);
  assert.match(code, /function twice/);
  assert.deepEqual([[...moved], [...missing], [...broken], [...globals]], [['價', 'pay', 'rest', 'both'], [['show', '用到 jQuery']], [['both', 'show']], ['rest']]);
  assert.match(rest, /Macro\.add/);
});

test('24 遊戲自己加的 macro：呼叫的地方照樣轉好，只要寫一個元件', () => {
  const result = turn('<<hp 5>> 和 <<hp $a>>\n\n<<box "甲">>裡面<</box>>');
  assert.deepEqual([result.stats.good, result.stats.wait, result.stats.look], [0, 1, 0]);
  assert.match(result.files.get('story/劇情.kitan'), /\{#hp 5\} 和 \{#hp \$a\}\n\n@box 甲\n裡面\n@\/box/);
  assert.match(outline(result), /2 種各留了一個空元件/);
  assert.match(page(live(result, { state: { a: 7 } })), /裡面/);
  const mine = result.files.get('story/要自己寫的元件.kitan').replace(/(:: hp \[元件\]\n).*\n@content/, '$1血 {_args[0]}');
  result.files.set('story/要自己寫的元件.kitan', mine);
  assert.match(page(live(result, { state: { a: 7 } })), /血 5 和 血 7/);
});

test('24 變數裡存著 SugarCube 的語法，印的時候照樣會動', () => {
  const E = live(turn('<<set $name to "安">><<set $all to ["嗨 <<print $name>>", "{不是程式}"]>>\n<<for _one range $all>>\n_one\n<</for>>'));
  assert.equal(page(E), '嗨 安 {不是程式}');
});

test('24 官方文件 101 段含 macro 的程式碼', async () => {
  const text = await readFile(new URL('./fixtures/sugarcube-macros.txt', import.meta.url), 'utf8');
  const samples = text.split(/^===== \d+\n/m).slice(1);
  assert.equal(samples.length, 101);
  const count = { 一樣: 0, 有差別: 0, 要手改: 0, 失敗: 0 };
  for (const sample of samples) {
    const { stats, files, done } = turn(sample);
    for (const [file, one] of files) if (file.startsWith('story/')) compileNow(one, file); // 不管轉成怎樣，都要編得過
    count[stats.failed ? '失敗' : stats.look ? '要手改' : done.some(({ notes }) => notes.length) ? '有差別' : '一樣']++;
  }
  console.log(`官方範例：${Object.entries(count).map(([name, times]) => `${name} ${times} 段`).join('、')}`);
  assert.deepEqual(count, { 一樣: 79, 有差別: 11, 要手改: 11, 失敗: 0 });
});

/** 編得過不算數：意思要跟著過來，過不來的要說。[原文, 轉出來要有的, 報告要有的] */
const MEANING = [
  ['<<button "熊" "森林" class "bear" id "b">><</button>>', '<span class="bear" id="b">[[熊->森林]]</span>', /外面包的一層/],
  ['<<link "選單" id "m">><<set $a to 1>><</link>>', '<span id="m">{+ 選單}</span>\n+ 選單\n  @set $a to 1', /外面包的一層/],
  ['<<type 40ms class "甲" id "乙" element "div">>字<</type>>', '<div class="甲" id="乙">{fx type speed=40ms}字{/fx}</div>', /外面包的一層/],
  ['<<type 40ms keep skipkey "Control">>字<</type>>', '{fx type speed=40ms}字{/fx}', /游標和跳過鍵/],
  ['<<audio "雨" volume 0.25 fadeto 0.75>>', '@audio 雨 play fade=5s from=0.25 volume=0.75', null],
  ['<<audio "雨" volume 0 fadein>>', '@audio 雨 play fade=5s from=0 volume=1', null],
  ['<<audio "雨" volume 0.75 fadeout>>', '@audio 雨 pause fade=5s from=0.75', null],
  ['<<audio ":all:not(:ui)" volume 0.4>>', '@audio :all:not(:ui) volume=0.4', null],
  ['<<masteraudio load>>', '@audio :all load', null],
  ['<<masteraudio muteonhide>>', '', /本來就會先停掉/],
  ['<<removeaudiogroup ":ui">>', '', /不用拆掉/],
  ['<<repeat 40ms>><<set $a += 1>><</repeat>>', '@every 100ms\n@set $a += 1\n@end', /0\.1 秒/],
  ['<<do tag "甲x">><<= ["a", "b"].random()>><</do>><<link "重">><<redo "甲x">><</link>>', '{live: ($redo__x, pick(["a", "b"]))}{+ 重}\n+ 重\n  @set $redo__x += 1', /計數變數/],
  ['<<do>>$a<</do>><<link "加">><<set $a += 1>><<redo>><</link>>', '{live: $a}{+ 加}\n+ 加\n  @set $a += 1', /自己更新/],
];

test('24 轉換不會默默丟東西：class、淡入淡出、重擲都帶過來，帶不過來的寫進報告', () => {
  for (const [source, want, told] of MEANING) {
    const result = turn(source);
    assert.equal(result.files.get('story/劇情.kitan').replace(/^:: .*\n/, '').trim(), want, source);
    const notes = result.done.flatMap((one) => one.notes).join('\n');
    if (told) assert.match(notes, told, source);
    else assert.equal(notes, '', source);
  }
});

test('24 <<waitforaudio>> 前面登記的聲音，開場前先載好；nomuteonhide 切走也繼續播', () => {
  const game = turn('<<cacheaudio "a" "a.mp3" "a.ogg">>\n<<waitforaudio>>\n<<cacheaudio "b" "b.mp3">>\n<<masteraudio nomuteonhide>>').files.get('game.js');
  assert.match(game, /preload: \["a\.mp3"\]/);
  assert.match(game, /"background": true/);
});

const OLD = `:: StoryTitle
Old Inn

:: StoryData
{"ifid":"D674C58C-DEFA-4F70-B7A2-27742230C0FC","format":"SugarCube","format-version":"2.36.1","start":"Front Door"}

:: StoryInit
<<set $gold to 10, $inv to ["lamp"], $name to "Ann", $after to $before + "!">>
<<cacheaudio "rain" "snd/rain.mp3">>

:: Before [init]
<<set $before to "ready">>

:: StoryCaption
Gold: $gold

:: PassageHeader
<<set _hour to 3>>

:: widgets [widget nobr]
<<widget "say">><b>_args[0]</b>: "_args[1]"<</widget>>
<<widget "box" container>><div class="box">_contents</div><</widget>>

:: Front Door [inn header]
''Hello'' $name. It's _hour o'clock.
[img[img/door 1.png]] [img[../secret.png]]
<<say "Bob" "Don't panic">>
<<box>>
Inside the ''box''.
<</box>>
<<audio "rain" loop play>>
You have $inv.length thing<<if $inv.length neq 1>>s<</if>>.
<<link "Pay 3 gold">><<set $gold -= 3>><<replace "#door">>open<</replace>><</link>>
The door is <span id="door">closed</span>.
<<linkreplace "Don't look">>A cat.<</linkreplace>>
<<for _i to 0; _i lt $inv.length; _i++>>
* $inv[_i]
<</for>>
<<link "Map">><<run Dialog.setup("The map")>><<run Dialog.wiki("North: [[Hall]]")>><<run Dialog.open()>><</link>>
[[Go in|Hall][$gold -= 1]]

:: Hall
<<set $inv.push(setup.pickItem())>>
<<nobr>>
You are
<<if $gold gt 5>>
rich
<<else>>
poor
<</if>>
now.
<</nobr>>
Bag: <<= $inv.join(", ")>>. Mood: <<= settings.mood>>.
<<if $never !== undefined>>Impossible.<</if>>
<<button "Out" "Front Door">><<set $inv.pushUnique("coin")>><</button>>

:: Code [script]
setup.items = ["rope", "key"];
setup.pickItem = function () { return setup.items[State.variables.gold > 100 ? 1 : 0]; };
Setting.addList("mood", { label : "Mood", list : ["calm", "angry"], default : "angry" });

:: Look [stylesheet]
.box { border: 1px solid; }
`;

test('24 整個遊戲轉過去真的能玩', async () => {
  const from = await folder();
  const to = path.join(await folder(), '新的');
  await mkdir(path.join(from, 'game/img'), { recursive: true });
  await mkdir(path.join(from, 'game/snd'), { recursive: true });
  await Promise.all([['game/old.twee', OLD], ['game/img/door 1.png', Buffer.from([0x89, 0x50, 0x4e, 0x47])], ['game/snd/rain.mp3', 'mp3'], ['secret.png', '不能拿']].map(([file, text]) => writeFile(path.join(from, file), text)));
  const game = await readGame(path.join(from, 'game'));
  const result = convertGame(game);
  assert.deepEqual(result.done.flatMap(({ todos }) => todos), []);
  const { copied, missing } = await writeGame(result, game.base, to);
  assert.deepEqual([copied, missing], [2, ['../secret.png']], '不跟著 ../ 走出遊戲資料夾');
  assert.ok(existsSync(path.join(to, 'assets/img/door 1.png')));
  assert.match(await readFile(path.join(to, 'import-report.txt'), 'utf8'), /找不到這些素材[\s\S]*secret\.png/);
  assert.match(await readFile(path.join(to, 'story/old.kitan'), 'utf8'), /^:: Front Door \[inn header_\]/m);
  assert.match(await readFile(path.join(to, 'style.css'), 'utf8'), /\.box \{ border/);

  // 拿掉那張拿不到的圖，檢查器要走得完
  const file = path.join(to, 'story/old.kitan');
  await writeFile(file, (await readFile(file, 'utf8')).replace(' ![](../secret.png)', ''));
  const project = await openProject(to);
  assert.deepEqual([project.title, project.config.lang], ['Old Inn', 'en'], '英文遊戲，介面就用英文');
  const { errors, stats } = await check(project, { runs: 8, steps: 30 });
  assert.deepEqual(errors, []);
  assert.ok(stats.visited >= 2);

  const { loadDefinition, listAssets } = await import('../tools/project.js');
  const files = Object.fromEntries((await listAssets(project)).map((one) => [one, one]));
  const story = await Promise.all(['old', '特殊段落', '元件', '劇情'].map((one) => path.join(to, `story/${one}.kitan`)).filter(existsSync).map(async (one) => compileNow(await readFile(one, 'utf8'), one)));
  const E = new Engine(await loadDefinition(project), { plugins: [{ story, assets: files }] });
  E.start(1);
  assert.equal(E.S._passage, 'Front Door');
  assert.equal(E.S.after, 'ready!', '標 init 的先跑，再跑 StoryInit');
  assert.match(page(E), /Hello Ann\. It's 3 o'clock\..*Bob: "Don't panic".*Inside the box\..*You have 1 thing\..*The door is closed\..*lamp/);
  press(E, 'Pay 3 gold');
  assert.equal(E.S.gold, 7);
  assert.match(page(E), /The door is open\./);
  press(E, 'Map');
  assert.match(JSON.stringify(E.S._dialogs ?? E.S), /North/);
});
