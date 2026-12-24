/**
 * 認出 SugarCube 的舊寫法，告訴作者 Kitan 怎麼寫。只有工具會用到，不會打包進遊戲。
 */
import { stripComments, FENCE } from './markup.js';

/** <<名稱 其餘>> → Kitan 的寫法。 */
const MACROS = {
  set: (rest) => `@set ${rest || '$名稱 to 值'}`,
  unset: (rest) => `@set ${rest || '$名稱'} = null`,
  run: (rest) => `@do ${rest || '程式'}`,
  print: (rest) => `{${rest || '$名稱'}}`,
  '=': (rest) => `{${rest || '$名稱'}}`,
  '-': (rest) => `{${rest || '$名稱'}}`,
  if: (rest) => `@if ${rest || '條件'}（句子裡用 {if ${rest || '條件'}}…{/if}）`,
  elseif: (rest) => `@elseif ${rest || '條件'}`,
  else: () => '@else',
  switch: (rest) => `@switch ${rest || '$名稱'}`,
  case: (rest) => `@case ${rest || '值'}`,
  default: () => '@default',
  for: () => '@for _項 of 清單，或 @while 條件',
  break: () => '@break',
  continue: () => '@continue',
  link: () => '[[文字->段落][點下去做的事]]，或一行「+ 文字」的選項',
  button: () => '一行「+ 文字」的選項，要放在句子裡就寫 {+ 文字}',
  linkreplace: () => '{reveal 文字}內容{/reveal}',
  linkappend: () => '{reveal 文字}文字，內容{/reveal}',
  linkprepend: () => '{reveal 文字}內容，文字{/reveal}',
  click: () => '一行「+ 文字」的選項',
  choice: () => '一行「* 文字 -> 段落」的選項，只能選一次',
  actions: () => '一行「* 文字 -> 段落」的選項，只能選一次',
  back: () => '+ 返回 -> @return',
  return: () => '+ 返回 -> @return',
  goto: (rest) => `-> ${rest.replace(/^(["'])(.*)\1$/, '$2') || '段落'}`,
  include: (rest) => `@include ${rest.replace(/^(["'])(.*)\1.*$/, '$2') || '段落'}`,
  display: (rest) => `@include ${rest.replace(/^(["'])(.*)\1.*$/, '$2') || '段落'}`,
  widget: () => '在段落名稱後面加 [元件]，第一行寫 @args _名',
  contents: () => '@content',
  textbox: (rest) => `{input ${bound(rest)}}`,
  textarea: (rest) => `{textarea ${bound(rest)}}`,
  numberbox: (rest) => `{number ${bound(rest)}}`,
  checkbox: (rest) => `{check ${bound(rest)}}`,
  radiobutton: (rest) => `{radio ${bound(rest)} 值}`,
  listbox: (rest) => `{select ${bound(rest)} 甲 乙}`,
  cycle: (rest) => `{cycle ${bound(rest)} 甲 乙}`,
  option: () => '{select $名稱 甲 乙}，選項直接寫在後面',
  optionsfrom: () => '{select $名稱 of 清單}',
  replace: () => '{slot 名稱}…{/slot} 配 @replace 名稱',
  append: () => '{slot 名稱}…{/slot} 配 @append 名稱',
  prepend: () => '{slot 名稱}…{/slot} 配 @prepend 名稱',
  remove: () => '{slot 名稱}…{/slot} 配 @remove 名稱',
  copy: () => '{slot 名稱}…{/slot} 配 @replace 名稱',
  timed: () => '@timer 2s … @end',
  next: () => '再寫一個 @timer',
  repeat: () => '@every 1s … @end',
  stop: () => '@stop',
  type: () => '{fx type speed=30ms}…{/fx}',
  silently: () => '@set 或 @do，它們本來就不會印字',
  silent: () => '@set 或 @do，它們本來就不會印字',
  nobr: () => '行尾加 \\，下一行就直接接上來',
  script: () => '@js … @end',
  capture: () => '不用寫，@for 每一圈的 _變數 本來就是各自一份',
  do: () => '@live … @end，會自己更新',
  redo: () => '不用寫，@live 會自己更新',
  audio: (rest) => sound('audio', rest || '"檔名" play'),
  playlist: (rest) => sound('playlist', rest || '"清單" play'),
  masteraudio: (rest) => sound('audio', `:master ${rest || 'stop'}`),
  cacheaudio: () => '不用寫，放進 assets/ 就能用。要取代號，寫在 game.js 的 audio.tracks',
  createaudiogroup: () => 'game.js 的 audio.groups',
  createplaylist: () => 'game.js 的 audio.lists',
  waitforaudio: () => 'game.js 的 preload，把要先載好的列進去',
  addclass: () => '用 {if} 決定要印哪個 class，放在 @live 裡會自己更新',
  toggleclass: () => '用 {if} 決定要印哪個 class，放在 @live 裡會自己更新',
  removeclass: () => '用 {if} 決定要印哪個 class，放在 @live 裡會自己更新',
};

/** "sea" fadein 3 loop → @audio sea play fade=3s loop */
function sound(name, rest) {
  const text = rest
    .replace(/["']/g, '')
    .replace(/\bfadeoverto\s+(\S+)\s+(\S+)/g, 'volume=$2 fade=$1s')
    .replace(/\bfadeto\s+(\S+)/g, 'volume=$1 fade=1s')
    .replace(/\bfadein\b/g, 'play fade=1s')
    .replace(/\bfadeout\b/g, 'pause fade=1s')
    .replace(/\b(volume|time|goto)\s+(?!=)(\S+)/g, '$1=$2');
  return `@${name} ${text}`;
}

const bound = (rest) => /["']?([$_][^\s"']+)/.exec(rest)?.[1] ?? '$名稱';

/** 一行裡面的舊寫法。sure 是一定寫錯，其他可能只是巧合，提醒就好。 */
const PATTERNS = [
  {
    find: /<<(\/?)([a-z][\w-]*|[=-])(?:\s+((?:"[^"]*"|'[^']*'|[^"'>]|>(?!>))*))?>>/gi,
    sure: ([, , name]) => Object.hasOwn(MACROS, name.toLowerCase()),
    say([whole, close, name, rest = '']) {
      const to = Object.hasOwn(MACROS, name.toLowerCase()) && MACROS[name.toLowerCase()];
      if (close || /^end/i.test(name)) return `${whole} 是 SugarCube 的收尾。Kitan 寫 @end（句子裡是 {/if}）。`;
      if (to) return `${whole} 是 SugarCube 的寫法。Kitan 寫 ${to(rest.trim())}`;
      return `${whole} 是 SugarCube 的 macro，Kitan 沒有同名的東西。自己做的 widget 請改成 [元件] 段落，自己站一行寫 @${name}，放在句子裡寫 {#${name}}。`;
    },
  },
  { find: /\[(?:img|<img|>img)\s*\[(?:[^\]|]*\|)?([^\]]*)\]/gi, sure: () => true, say: ([whole, file]) => `${whole}] 是 SugarCube 的寫法。Kitan 寫 ![說明](${file || '檔名.png'})` },
  { find: /\{\{\{(.*?)\}\}\}/g, say: ([whole, text]) => `${whole} 是 SugarCube 的原樣輸出。Kitan 寫 \`${text}\`` },
  { find: /(?<!\S)\/%.*?(?:%\/|$)/g, say: () => '/% %/ 是 SugarCube 的註解。Kitan 寫 /* … */ 或整行 //' },
  { find: /@@([^;:@]*(?::[^;@]*)?;)?(.*?)@@/g, say: ([whole]) => `${whole} 是 SugarCube 的樣式標記。Kitan 直接寫 HTML：<span class="名稱">…</span>` },
  { find: /<nowiki>(.*?)<\/nowiki>|"""(.*?)"""/gi, say: ([whole, a, b]) => `${whole} 是 SugarCube 的原樣輸出。Kitan 寫 \`${a ?? b}\`` },
  { find: /''([^']+)''/g, text: true, say: ([whole, text]) => `${whole} 在 Kitan 裡會原樣印出來。粗體寫 **${text}**` },
  { find: /^\s*(!{1,6})\s*([^\s!！？?[].*)$/g, say: ([, marks, text]) => `行首的 ! 在 Kitan 裡會原樣印出來。標題寫 ${'#'.repeat(marks.length)} ${text}` },
  { find: /^\s*\/\/([^/].*?)\/\/\s*$/g, whole: true, say: ([, text]) => `這一行會被當成註解，玩家看不到。斜體寫 *${text}*` },
];

/** 掃一個檔案的原文。回傳 [{ line, text, sure }]，一次列完。 */
export function legacy(source) {
  const found = [];
  const original = source.replace(/\r\n?/g, '\n').split('\n');
  // 註解沒關好時編譯器會報錯，這裡照掃
  const lines = stripComments(original.map((text, line) => ({ text, line })), () => {}).map(({ text }) => text);
  let raw = false;
  let code = false;
  for (const [i, text] of lines.entries()) {
    const trimmed = text.trim();
    if (!code && FENCE.test(trimmed)) raw = !raw;
    else if (!raw && trimmed === '@js') code = true;
    else if (code && trimmed === '@end') code = false;
    if (raw || code || FENCE.test(trimmed)) continue;
    // `原樣` 和跳脫過的字不算
    const plain = text.replace(/`[^`\n]*`/g, (part) => ' '.repeat(part.length)).replace(/\\./g, '  ');
    const comment = original[i].trim().startsWith('//');
    for (const { find: pattern, sure = () => false, whole = false, text: prose = false, say } of PATTERNS) {
      if (comment !== whole || (prose && trimmed.startsWith('@'))) continue; // @set $甲 = '', $乙 = '' 的 '' 是空字串
      for (const match of (comment ? original[i] : plain).matchAll(pattern)) found.push({ line: i + 1, text: say(match), sure: sure(match) });
    }
  }
  return found;
}

/** 編譯失敗的檔案，用掃的找出裸寫的 $名稱。 */
export function bareNames(source) {
  const found = [];
  for (const [i, text] of source.split('\n').entries()) {
    if (/^\s*(?:@|\/\/|->)/.test(text)) continue;
    for (let at = 0; at < text.length; at++) {
      if (text[at] === '\\') at++;
      else if (text.startsWith('<<', at)) at = Math.max(at, text.indexOf('>>', at));
      else if (text[at] === '{' || text.startsWith('[[', at)) {
        const end = text.indexOf(text[at] === '{' ? '}' : ']]', at);
        if (end > 0) at = end;
      } else if (text[at] === '$') {
        const name = /^\$([\p{ID_Start}_][\p{ID_Continue}]*)/u.exec(text.slice(at))?.[1];
        if (name) found.push({ name, line: i + 1 });
      }
    }
  }
  return found;
}
