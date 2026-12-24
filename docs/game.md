# game.js

```js
import { defineGame } from 'kitan';

export default defineGame({
  id: 'my-game',      // 存檔識別，上線後不要改
  version: 1,         // 存檔格式版本
  title: '我的遊戲',
  start: '房間',      // 第一個段落
});
```

這個檔可以不寫：資料夾裡只有 `.kitan` 也能玩，從第一段開始。要數值條、立繪、場景、自己的設定項時再加。

完整的例子在 `examples/harbor-inn/`。其他幾個樣子完全不同的在 `examples/`：手機聊天、商店、戰鬥、不用 `game.js` 的小說。用 VS Code 之類的編輯器打開，打字時會提示有哪些欄位。

## 整體設定

每一項都可以不寫。

| 欄位 | 作用 | 不寫的話 |
|---|---|---|
| `id` | 存檔識別 | 用 `title` |
| `version` | 存檔格式版本，見[存檔與改版](#存檔與改版) | 0 |
| `title` | 遊戲名稱。可以是函式，跟著劇情變：`(S) => `第${S.章}章`` | `kitan.json` 的 `title` |
| `start` | 第一個段落 | `kitan.json` 的 `start`，再來是第一個檔案的第一段 |
| `flow` | `'page'` 翻頁時清掉舊文字；`'log'` 一直往下接 | `'page'` |
| `undo` | 可以回上一步幾次，`0` 是不能回 | 50 |
| `strict` | `true` 時，讀寫沒宣告過的狀態會報錯 | `false`，[寫過就算宣告](story.md#變數) |
| `autosave` | 每幾步自動存一次，`0` 是不存 | 1 |
| `saves` | 存檔幾格、什麼時候准存，見[存檔](#存檔) | 12 格、自動 5 份 |
| `preload` | 開場前先載好的素材，見[檔案](#開場前先載好) | 用到才載 |
| `clock` | 遊戲時鐘，見下面 | 沒有時鐘 |
| `choice` | 選項的長相，見[選項用自己的 HTML](layout.md#選項用自己的-html) | |
| `groups` | 選項分組的排法：`{ 移動: { order: 9, compact: true } }`。`order` 越大越後面，`compact` 是小一號、排密一點，`quiet` 是選了沒印字就不留下「› 選了什麼」，`mount` 是[整組自己畫](layout.md#整組選項自己畫) | |
| `controls` | 設定視窗的開關和拉桿換成自己的，見[玩家的設定](#玩家的設定) | |
| `layout` | 選一個畫面，再換掉其中幾塊：`{ preset: '側欄', 右: '背包' }`，見[版面](layout.md)。`columns: '320px 1fr 280px'` 改三欄的寬度，`hide: ['vitals']` 藏掉內建面板 | 簡潔 |
| `theme` | 一開始的顏色，內建 `'light'`；也可以是自己在 `style.css` 寫的名稱 | 深色 |
| `helpers` | 自己的函式，劇本裡用 `fn.名稱()` | |
| `setup(E)` | 引擎準備好、還沒開場時執行一次 | |
| `plugins` | 外掛清單，見[外掛](plugins.md) | |
| `blocks` `tags` | 自己的區塊和句中標記，見[外掛](plugins.md#區塊和句中標記) | |
| `lang` | 劇本是用哪種語言寫的，介面也用它，見[介面文字](#介面文字) | `kitan.json` 的 `lang`，再來是繁體中文 |
| `strings` | 換掉介面上的字，見[介面文字](#介面文字) | |
| `settings` | 玩家的設定，見[下面](#玩家的設定) | |
| `dialogs` | 用程式畫的視窗，見[下面](#視窗) | |
| `audio` | 聲音的代號、群組、播放清單，見[聲音](#聲音) | |
| `data` | 用程式給的[資料表](story.md#資料表)，跟 `data/` 合在一起 | |

素材、劇本、版面平常放在資料夾就好。給外掛和模組用的寫法是 `assets: { '圖.png': 網址 }`、`story: ':: 段落\n內文'`、`layouts: { 戰鬥: '<main data-panel="log"></main>' }`。

### 時鐘

```js
clock: { day: 1, start: '19:00', phases: [['05:00', '清晨'], ['08:00', '白天'], ['17:00', '黃昏'], ['19:00', '夜晚']] },
```

`day` 是第幾天開始，`phases` 是一天分成哪幾段（上面寫的就是預設值）。劇本裡用 `clock.text`、`clock.phase`、`clock.between('19:00', '21:00')`，全部欄位見 [API](api.md#時鐘)。

### 自己的函式

```js
helpers: {
  稱呼: (名字) => `${名字}小姐`,
  稅: 0.1,
},
```

劇本裡寫 `{fn.稱呼($名字)}`、`{$價錢 * fn.稅}`。回傳的字不會再當成劇本解析；要輸出標籤請寫 `{html: fn.名片()}`。

## 數值與狀態

```js
stats: {
  體力: { min: 0, max: 100, start: 80, perHour: -4, warn: 25, tiers: [[0, '力竭'], [30, '疲倦'], [70, '有精神']] },
  體溫: { min: 33, max: 37, start: 36.6, format: (v) => `${v.toFixed(1)}°C` },
  準備: { computed: (S) => S.清單.filter((x) => x.好).length, max: 4 },
  天氣: { options: ['晴', '雨'], start: '晴' },
},
state: { 包包: [], 人: { 顏: { 交情: 2 } } },
shape: { 人: { '*': { 交情: { min: 0, max: 5, int: true } } } },
```

| 欄位 | 作用 |
|---|---|
| `label` | 畫面上的名字，不寫就用欄位名 |
| `start` | 起始值 |
| `min` `max` | 上下限，可以是函式 |
| `perHour` | 遊戲時間每小時變多少，可以是函式 |
| `tiers` | 數值對應的說法 |
| `format` | 怎麼印 |
| `warn` | 低於這個值就用警示色，也可以寫函式自己判斷 |
| `computed` | 由其他數值算出來，不能直接改 |
| `options` `int` | 限制只能是某幾個值、整數 |
| `hidden` `when` | 不出現在數值面板；什麼時候才出現 |
| `order` `color` `bar` | 數值面板的順序、顏色、要不要畫條 |

`state` 放其他要存檔的東西：數字、字串、布林、陣列、一般物件。`shape` 替巢狀的欄位加規則，`'*'` 是「底下每一個」。

`state` 也可以是函式：`state: () => ({ 房號: 101 })`。只是幾個起始值的話，寫在劇本標 `[初始]` 的段落也行。要看別的狀態才能決定的起始值，寫在 `start` 事件裡：

```js
on: { start(_, E) { E.S.房號 = 100 + E.H.random(1, 20); } },
```

劇本裡寫過的變數[不用在這裡宣告](story.md#變數)，沒有人寫過的 `kitan check` 會抓出來。想要更嚴格，讓沒宣告的一讀寫就報錯，設 `strict: true`。

- 不管是改一個數值，還是一次寫入整個物件，規則都會套用。
- `int` 配 `perHour` 時，零頭會先存著，滿 1 才動。走十二次五分鐘和走一次一小時，結果一樣。
- 把 `game.js` 裡的物件放進狀態會抄一份，之後怎麼改都不會動到原本的定義。

## 立繪

```js
actor: {
  size: [128, 200],
  pixelated: true,
  vars: (S) => ({ hair: S.濕 >= 45 ? 'wet' : 'dry' }),
  looks: { 微笑: { mouth: 'smile' } },
  layers: [
    { id: '身體', z: 10, src: 'hero/body.png' },
    { id: '雨衣', z: 30, src: 'hero/coat.png', when: (S) => S.穿.雨衣, tint: '#e0b03a' },
    { id: '嘴',   z: 50, src: 'hero/mouth-{mouth}.png' },
  ],
},
```

`src` 裡的 `{mouth}` 會換成目前的差分。圖層欄位：

| 欄位 | 作用 |
|---|---|
| `id` | 只用在錯誤訊息，方便認 |
| `src` | 圖片。給清單就用第一個找得到的；也可以是函式 |
| `z` | 前後順序 |
| `when(S, vars)` | 什麼時候顯示 |
| `tint` | 把灰階圖染色，一張圖就能做很多顏色 |
| `mask` | 用另一張圖裁切 |
| `alpha` `blend` `x` `y` | 透明度、混合模式、位移 |
| `frames: { count, fps }` | 橫向排列的逐格動畫 |
| `blink: { src, every, for }` | 眨眼 |
| `sway: { x, y, period }` | 輕微晃動 |
| `draw(ctx, info)` | 自己用 canvas 畫 |

`tint` `mask` `alpha` `x` `y` 也可以是函式。整張立繪的欄位：

| 欄位 | 作用 |
|---|---|
| `size` | 畫布大小 `[寬, 高]`，不寫是 `[128, 200]` |
| `pixelated` | 像素風，放大不模糊 |
| `fps` | 每秒畫幾次，預設 30 |
| `vars(S)` | 依狀態算出差分 |
| `looks` | `@look` 用的表情組合 |
| `describe` | 立繪底下的說明，可以是函式或清單。看不到圖的玩家也聽得到這一句 |
| `name` | 沒寫 `describe` 時，唸給看不到圖的玩家聽的名字 |
| `color` | 說話時名字的顏色 |

想改用 Live2D、Spine 或 WebGL，把 `layers` 換成 `mount(stage, api, look)`，整塊交給你畫。回傳 `{ sync() {} }`，狀態變了會叫它。

### 好幾個人

不只一個人的立繪寫成 `actors`：

```js
actors: {
  顏: { name: '顏姨', color: '#8fc0ae', size: [128, 200], looks: { 微笑: { mouth: 'smile' } }, layers: [ … ] },
  海: { … },
},
```

- 要同時站在畫面上，用 `@show 顏 at=左`，見[好幾個人同框](story.md#好幾個人同框)。
- 只有右邊那一格、一次一個人，用 `@actor 顏` 換人。
- `actor` 是主角，等於 `actors.hero`。主角可以留在右邊，其他人上舞台，兩邊互不影響。
- 名稱要跟 `npcs` 的、台詞 `[顏]` 的一樣，說話時才認得出是誰。沒寫進 `npcs` 的人，台詞的名字和顏色取自這裡的 `name` `color`。
- `mount(stage, api, look)` 畫的也能上舞台，`look()` 是他現在的差分。

## 場景

```js
scenes: {
  廚房: {
    name: '廚房', size: [240, 144], pixelated: true,
    layers: [{ src: 'scene/kitchen.png', z: 0 }, { fx: 'steam', x: 68, y: 72 }],
    spots: { 灶前: { x: 100, y: 116, face: 'left' }, 門口: { x: 220, y: 101, exit: true } },
    light: { ambient: '#9d9d9b', lamps: [{ x: 42, y: 108, r: 80, color: '#a05a26', flicker: 0.07 }] },
  },
},
```

- `size` 是畫布大小 `[寬, 高]`，不寫是 `[240, 144]`。
- 圖層用 `z` 排前後，NPC 的 `z` 就是腳底的 `y`，所以能走到桌子後面。
- 圖層也有 `when` `alpha` `x` `y` `blend` `frames` `sway` `draw`，用法和立繪一樣。`glow: true` 畫在燈光之後，不會被壓暗。
- `spots` 是站位。`face` 是面向；`exit` 是出入口，NPC 從那裡進出；`via` 是走過去要經過的點；`z` 可以指定前後。
- `areas` 是可以點的地方，見[下面](#可以點的地方)。
- `light` 是燈光：`ambient` 是整體的顏色，`lamps` 是每盞燈的位置、半徑 `r`、`color`、閃爍程度 `flicker`。可以是函式。
- `describe` 是場景底下那句話，可以是函式。不寫就列出在場的人在做什麼。
- `src` `alpha` `light` `describe` 寫成函式時，會拿到 `(S, clock)`。

### 可以點的地方

```js
areas: {
  窗: [58, 26, 46, 32],                              // [x, y, 寬, 高]
  樓梯: [[150, 20], [190, 20], [190, 90], [130, 90]], // 不是方的就寫每一個角
},
```

座標就是場景圖上的像素，用任何看圖軟體都量得到。寫好之後，劇本裡的選項用 `@click 窗` 連過來：

```
+ 看窗外
  @click 窗
  雨還沒停。
```

點窗戶就等於選那個選項，條件、代價、鎖住的原因、回上一步都一樣。NPC 不用寫 `areas`，直接 `@click 顏`，走到哪都點得到。更多寫法見[點場景](story.md#點場景)。

內建的特效 `fx`：

| 名稱 | 效果 | 可以調的 |
|---|---|---|
| `rain` | 雨 | `rect` `count` `color` `slant` `speed` `length` |
| `splash` | 雨滴落地的水花 | `rect` `count` `color` |
| `snow` | 雪 | `rect` `count` `color` `speed` |
| `dust` | 光裡的灰塵 | `rect` `count` `color` |
| `steam` | 往上飄的白煙 | `x` `y` `count` `rise` `color` |

`rect: [x, y, 寬, 高]` 是範圍，不寫就是整個場景。自己加的寫在 `sceneFx`，收到圖層的設定，回傳每一格怎麼畫：

```js
sceneFx: { 螢火蟲: ({ count = 8 }, w, h) => (ctx, t, dt) => { … } },
```

## NPC

```js
npcs: {
  顏: {
    name: '顏姨', color: '#8fc0ae',
    sprite: { src: 'npc/yen.png', w: 32, h: 46, foot: [16, 43], anims: { idle: { row: 0, count: 4, fps: 2 }, walk: { row: 2, count: 4, fps: 7 }, stir: { row: 5, count: 4, fps: 4 } } },
    idle: [{ anim: 'idle', weight: 5 }, { anim: 'look', weight: 1 }],
    acts: { 攪鍋: { anim: 'stir', label: '在顧鍋子' } },
    schedule: (S, clock) => (clock.between('19:50', '20:40') ? { at: '廚房', spot: '灶前', act: '攪鍋' } : null),
  },
},
```

`schedule` 回傳「在哪個場景 `at`、站哪 `spot`、做什麼 `act`」，不在就回 `null`。時間一變，畫面上的人會自己走過去。`present('顏')` 和選項的條件讀的是同一份資料。

- `sprite` 是逐格圖：`w` `h` 是一格的大小，`foot` 是腳底在格子裡的位置，`anims` 的 `row` 是第幾列、`count` 是幾格、`fps` 是速度。
- `acts` 的 `anim` 可以是清單，會輪流播。`mark` 是頭上的符號，有 `!` `?` `…` `♪` `z`；`label` 會出現在場景底下。`schedule` 也能回傳 `mark` 和 `label`。
- `idle` 是沒事做時播的動作，`weight` 越大越常出現。

## 到處都能做的行動

```js
actions: {
  歇一下: {
    label: '坐下來歇一會', group: '當下', where: ['大廳', '廚房'],
    when: (S) => S.體力 < 60, cost: { time: 20 },
    run: (o, S) => { S.體力 += 14; o.w('<p>你坐了一會。</p>'); },
  },
},
```

不用每個段落各寫一次。也可以放進[自己的版面](layout.md)當按鈕：`<button data-action="歇一下"></button>`。

| 欄位 | 作用 |
|---|---|
| `label` `hint` | 選項的字、底下的小字 |
| `group` | 放進哪一組 |
| `where` | 在哪些段落、場景或標籤出現；不寫就是到處都有 |
| `when(S, H)` | 什麼時候出現 |
| `needs` | `[[(S) => S.體力 > 20, '太累了']]`，不成立時鎖住並顯示原因 |
| `cost` | 代價，`time` 是分鐘 |
| `once` | 只能做一次 |
| `run(o, S)` | 做什麼 |
| `goto` | 做完去哪一段 |
| `click` | 點場景的哪裡也能做：`'窗'`，或 `'窗 only'` 不列在選項區 |

`label` `hint` `cost` `goto` 和鎖住的原因都可以是函式。

## 面板

只是要顯示數值、放按鈕，[用劇本寫](story.md#側欄頁首頁尾)就好。要圖表、Canvas 或套件時才用這裡的寫法：

```js
panels: {
  穿著: { region: 'right', order: 20, title: '穿著', mount(el, { E, S, effect, cleanup }) { … } },
},
```

- `region`：`left` `center` `right` `overlay`，或[自己版面](layout.md)裡的區。`overlay` 蓋在整個畫面上，任何版面都有。
- `order`：同一區裡的順序，小的在前。
- `effect(() => …)` 裡讀到的狀態一變就會重跑。
- `cleanup(fn)` 在元件收掉時執行。面板會一直掛著，所以主要是給 `mounts` 用的。
- `signal` 是元件收掉時會觸發的 `AbortSignal`。非同步載入的套件，`await` 回來後先看 `signal.aborted`；收掉後才登記的 `effect` 和 `on` 會自動作廢。
- 要改狀態請用 `E.act((o) => …)`，這樣算一步，能回上一步，也會存檔。
- `shadow: true` 放進 Shadow DOM，外面的樣式進不去，裡面的也出不來。
- 內建面板是 `place` `scene` `vitals` `tools` `log` `choices` `actor`，同名就能換掉，設成 `false` 就是拿掉。

`mount` 收到的工具還有很多，全部列在 [API](api.md#面板的-api)。

`mounts` 用來做 `@mount` 放進文字裡的元件：`mounts: { 骰子(el, { props, effect }) { … } }`，`props` 是 `@mount` 後面寫的 `key=值`。

`textFx` 是自己的文字特效：`textFx: { 滴血(node, { cleanup }) { … } }`，劇本裡寫 `{fx 滴血}字{/fx}`。

## 視窗

用劇本寫的視窗不用登記，直接 [`@dialog 段落`](story.md#視窗和提示框)。要用程式畫的寫在 `dialogs`，一樣用 `@dialog 圖集 頁=3` 開：

```js
dialogs: {
  圖集: {
    title: '看過的圖',
    mount(el, { props, S, effect, close }) { … },  // props.頁 是 3，close() 關掉自己
  },
},
```

- `mount` 收到的工具跟[面板](api.md#面板的-api)一樣，多一個 `close`。視窗關掉時，它開的東西會一起收。
- `title` `class` `close: false` 是預設值，`@dialog` 後面寫的優先。
- 名字叫 `saves` 或 `settings`，就換掉內建的。
- 這種視窗只是打開來看，不算一步，不進存檔，換段落就關。
- 只用一次的不用登記：`api.dialog({ title: '確定嗎', mount(el, { close }) { … } })`。

## 玩家的設定

跟著瀏覽器走，不跟著存檔。寫了就會出現在設定視窗裡，不用自己畫：

```js
settings: {
  難度: { options: ['輕鬆', '普通', '困難'], start: '普通', desc: '隨時可以改' },
  血腥: { type: 'toggle', label: '顯示血腥描寫' },
  字速: { min: 10, max: 100, step: 10, start: 30, onChange: (value, E) => { … } },
},
```

劇本裡用 `setting('難度')` 讀，`{live: setting('難度')}` 會跟著變。程式裡是 `E.settings.get('難度')`。

| 欄位 | 作用 |
|---|---|
| `type` | `toggle` 開關、`list` 清單、`range` 拉桿、`header` 小標題、`value` 只存不顯示。看得出來就不用寫 |
| `label` `desc` | 名字、底下的小字 |
| `start` | 一開始是什麼 |
| `options` | 清單的選項。`{ easy: '輕鬆' }` 是存 `easy`、顯示「輕鬆」 |
| `min` `max` `step` | 拉桿的範圍和每格多少 |
| `on` `off` | 開關兩邊的值，不寫是 `true` 和 `false` |
| `when(S, E)` | 什麼時候顯示 |
| `keep: false` | 關掉網頁就忘記 |
| `onInit(value, E)` `onChange(value, E)` | 開機時、玩家改了之後 |

內建的有 `size` `motion` `theme` `fullscreen`、靜音和四條音量，名稱見 [API](api.md#玩家設定)。只寫要改的地方，設成 `false` 就是拿掉：

```js
settings: {
  size: { max: 2 },
  fullscreen: false,
  theme: { options: { default: '深色', light: '淺色', 血月: '血月' }, start: 'default' },  // 給玩家自己換配色
},
```

玩家選的配色，會被劇本裡的 `@theme` 蓋過。

設定視窗的控制項也能換成自己的。鍵寫類型（`toggle` `range` `list`），或寫某一條設定的名稱：

```js
controls: {
  toggle(el, { props, effect }) {
    const 鈕 = el.appendChild(document.createElement('button'));
    鈕.textContent = props.label;
    鈕.setAttribute('role', 'switch');
    鈕.onclick = () => props.set(!props.get());
    effect(() => 鈕.setAttribute('aria-checked', props.get()));
  },
  'volume.master': react(旋鈕), // React 元件也行
},
```

`props` 有 `id` `type` `label` `get()` `set(值)`，拉桿多 `min` `max` `step`，清單多 `options`。開關的值一律是 `true`、`false`。整列都由你畫，名稱也是；說明文字和 `when` 由引擎處理。

玩家關掉「動態效果」時，套件問瀏覽器 `matchMedia('(prefers-reduced-motion: reduce)')` 也會得到「要減少」，多數動畫套件會自己安靜下來。

## 介面文字

`kitan.json` 寫 `"lang": "en"`，按鈕、存檔視窗、錯誤訊息整套變英文。附的有 `zh-Hant`（預設）、`zh-Hans`、`en`、`ja`、`ko`。日期格式也跟著語言。

只想換幾句，左邊寫畫面上看到的字：

```js
strings: {
  存檔: '寫日記',
  回上一步: '反悔',
  '第 {n} 天': ({ n }) => `離開後第 ${n} 天`,   // 可以是函式
},
```

- `{n}` 是會填進去的東西，要留著。全部的句子列在 [`src/strings/en.js`](../src/strings/en.js)。
- 其他語言：把那個檔整份抄過來翻譯，寫進 `strings`。沒翻的用英文。
- 自己的面板要跟著換語言，用 `E.t('句子')`。

這裡換的是引擎的按鈕和訊息。要讓整個故事有好幾種語言，看下一節。

## 多種語言

劇本只寫一份，每種語言是一張「原文、譯文」的表：

```bash
kitan lang en
```

會把玩家看得到的字整理成 `lang/en.csv`，用試算表打開，填「譯文」那一欄就好：

| 原文 | 譯文 | 類別 | 在哪 | 段落 |
|---|---|---|---|---|
| 湯還在滾。 | The soup is still boiling. | 內文 | 旅店.kitan:12 | |
| 回大廳 | Back to the hall | 選項 | 旅店.kitan:15 | |

`lang/` 裡有檔案，設定視窗就會多一個「語言」。第一次開遊戲時照瀏覽器的語言挑，對不上就用原文。玩到一半可以換，眼前這一頁馬上變成新語言，進度、存檔、打過的字都不變。

- 沒翻的句子顯示原文，所以可以一邊翻一邊玩。
- 劇本改了再跑一次 `kitan lang en`：填過的留著，補上新句子。改過的句子先放舊譯文，備註標 `⚠`；刪掉的移到最後面。
- `kitan check` 會說還有幾句沒翻、哪一句的原文改過、哪一句譯文弄丟了 `{$錢}`，並用每種語言各亂走一次。
- 檔案大可以拆：`lang/en/第一章.csv`、`lang/en/第二章.csv`。`.tsv` 和 `{ "原文": "譯文" }` 的 `.json` 也收。

翻的時候：

- `{$錢}` 這種會填數值的要留著，位置可以搬。`{if}` 的句子可以整個改寫。
- `{select $職業 廚師 水手}` 裡的「廚師」會存進存檔，不能改。要換印出來的字，另外翻「廚師」那一列，類別是「值」。
- 同一句在不同地方要翻得不一樣，複製那一列，在「段落」填段落名稱。
- 條件不用改。狀態裡存的一直是原文，`$天氣 == '晴天'` 在每種語言都成立，印出來才變成 sunny。

圖片上有字的，`招牌.en.png` 就是英文版的 `招牌.png`，劇本照寫 `招牌.png`。影片和聲音也一樣。

字型和排版用 CSS 的 `:lang()` 分開調，中文的字距和首行縮排放在英文上多半不對：

```css
:root:lang(en) { --m-prose: Georgia, serif; }
:lang(en) .m-entry p { text-indent: 1.4em; }
```

自己的 JavaScript：面板上的字用 `E.t('句子')`，要印狀態裡的值用 `E.tr(值)`。用 `+` 接起來的句子翻不到，改用 `E.t('還有 {n} 個', { n })`。劇本裡要看現在是哪種語言，用 `lang()`。

限制：

- 讀取用別種語言存的存檔時，眼前這一頁還是當時的語言，走下一步就換過來。
- 面板裡用程式直接印進文字區的字，換語言後也要走下一步才會變。
- 阿拉伯文這類從右寫到左的語言，引擎的畫面還沒有調整過。

`examples/letter` 有中、英、日三種。

## 事件

`on: { 'turn:after'({ o }, E) { … } }`

| 事件 | 時機 | 拿到的 |
|---|---|---|
| `start` | 開場或重新開始，第一段還沒跑 | |
| `turn:before` | 每一步開始 | `input` `o` |
| `enter` | 進入段落，內文還沒跑。在這裡 `o.goto()` 會改道：原本的段落一個字都不跑，也不算來過 | `passage` `from` `o` |
| `time` | 時間前進 | `from` `to` `minutes` |
| `turn:after` | 每一步快結束。也可以 `o.goto()` 改道；改道後會再檢查一次，`first` 只有第一次是 `true` | `input` `o` `first` |
| `turn:done` | 這一步確定成立 | `input` |
| `render` | 一段新的文字剛放上畫面。讀檔後也會來 | `el` `passage` `cleanup` |
| `leave` | 一段文字要收掉。`wait(動畫)` 播完才真的拿掉 | `el` `passage` `wait` `still` |
| `refused` | 在輸入框按 Enter，但通往那一段的選項鎖著。引擎會跳通知說原因 | `reasons` |
| `choices` | 選項畫好了 | `el` `still`，跟剛才不同批時 `fresh` 是 `true` |
| `layout:leave` `layout` | 要換版面、換好了。前面那個也能 `wait` | `el` `from` `to` `still`，前面那個還有 `wait` |
| `load` `back` `forward` `saved` | 讀檔、回上一步、往前一步、存好 | `load` 有 `save`，`saved` 有 `slot` |
| `dialog:open` `dialog:close` | 視窗打開、關掉 | `name`，打開時還有 `el` |
| `error` `warn` | 出錯、給作者的提醒 | `error` 有 `error` `where` `soft`，`warn` 有 `message` |
| `settings` | 玩家改了設定 | `key` `value` |
| `audio` | 聲音開始、停止之類的 | `what` 是 `play` `pause` `stop` `end`（播完）`faded`（淡完）`error`（放不出來），還有 `name` 檔案或代號、`key` 是誰在播 |
| `effect` `emote` `sfx` | 劇本用了 `@effect` `@emote` `@sfx` | 指令後面寫的東西 |
| `refresh` `dialog` | 整塊文字要重畫、要開一個用程式畫的視窗，通常用不到 | |

`input.type` 是這一步怎麼來的：`choice` 選了選項、`go` 點了連結、`act` 面板做的事、`dialog` 開了視窗、`timer` 計時到了、`start` 開場。

加工剛出現的文字用 `render`，離開那一段時會執行 `cleanup`：

```js
on: {
  render({ el, passage, cleanup }) {
    if (passage !== '地圖') return;
    const map = 套件.建立(el.querySelector('.地圖'));
    cleanup(() => map.destroy());
  },
},
```

禁止進入、改去別的地方用 `enter`：

```js
on: { enter({ passage, o }, E) { if (passage.tags.includes('夜') && E.S.體力 < 5) o.goto('昏倒'); } },
```

自己的事件用 `E.emit('名稱', 資料)` 發，寫在 `on` 裡一樣收得到。

任何一步途中出錯，整步都會還原，玩家停在按下去之前的狀態。`turn:done` 之後才出的錯只會跳通知，不影響進度。

`turn:after` 裡每步只該算一次的事，要看 `first`：`'turn:after'({ o, first }, E) { if (first) E.S.步數++; }`

## 聲音

聲音檔放 `assets/` 就能在[劇本](story.md#聲音)用，不用登記。要取代號、分組、列清單時才寫這裡：

```js
audio: {
  tracks: {
    海浪: ['sea.ogg', 'sea.mp3'],                    // 好幾種格式，用瀏覽器放得出來的
    雨: { src: 'rain.mp3', volume: 0.5, loop: true }, // 這個檔本來就太大聲、每次都要循環
    旁白: { src: 'voice/1.mp3', channel: '對白' },
  },
  groups: { 環境: ['海浪', '雨'] },
  lists: { 旅店: ['爐火.mp3', { src: '夜班.mp3', volume: 0.7 }] },
  fade: '1.5s',
  background: true,
},
settings: { 'volume.對白': { label: '對白', min: 0, max: 1, start: 1 } },
```

| 欄位 | 作用 |
|---|---|
| `tracks` | 代號對應的檔案。`volume` 是這個檔的音量，`loop` 是預設循環，`channel` 是跟著哪一條音量走 |
| `groups` | `@audio :環境` 會控制哪些 |
| `lists` | `@playlist 旅店` 有哪些 |
| `fade` | 沒寫 `fade=` 時淡入淡出多久，預設 `0.9s` |
| `background` | `true` 是切到別的分頁也繼續播。預設會停 |

- `channel` 可以是 `bgm` `ambient` `sfx`，或自己在 `settings` 加的 `volume.名稱`。玩家的設定視窗會多一條拉桿。
- 玩家的設定裡有「靜音」。版面上要放按鈕，寫 `<button data-action="mute">`。
- 在程式裡控制聲音、看播到哪裡，見 [API](api.md#聲音)。

## 檔案

### 能 `import` 的

`game.js` 可以直接 `import` 遊戲資料夾裡的檔案：

| 副檔名 | 拿到的 |
|---|---|
| `.js` `.ts` `.json` | 模組、物件。`.ts` 不用設定，但不檢查型別 |
| `.jsx` `.tsx` | [React 元件](plugins.md#react)，也不用設定 |
| `.csv` `.tsv` `.yaml` `.yml` | 讀好的資料。要原文就寫 `import 表 from './a.csv' with { type: 'text' }` |
| `.txt` `.md` `.html` `.vtt` `.srt` `.glsl` `.vert` `.frag` `.wgsl` | 文字 |
| 圖片、字型、聲音、影片、`.wasm` | 網址，可以直接給 `src` 或 `fetch` |
| `.css` | 樣式，直接生效 |

劇本要用的資料放 [`data/`](story.md#資料表) 就好，不用 `import`。

其他格式掛 esbuild 的外掛，寫在 `kitan.json`。先在遊戲的資料夾 `npm install`：

```json
{ "title": "我的遊戲", "plugins": ["esbuild-sass-plugin", ["./我的外掛.js", { "選項": 1 }]] }
```

`data` 欄位是用程式給資料，外掛和模組也能加：

```js
data: {
  商品: (舊的) => [...舊的, { 名: '傘', 價: 90 }], // 函式：拿舊的改
  難度: { 困難: 2 },                             // 物件：合在一起
  舊表: false,                                  // 拿掉
},
```

### 開場前先載好

圖平常用到才載，第一次會慢一點。要先載好就寫：

```js
preload: true,                       // 全部的圖
preload: ['hero/*', 'bgm/開場.mp3'],  // 只載這些，* 是任何字
preload: async (E) => { await 載入模型(); return ['ui/*']; }, // 自己等別的東西
```

載入時會顯示進度。載不到的會跳過並提醒你，最多等 20 秒，不會卡住。

### 圖示、簡介、自己的外殼

`kitan.json` 的 `icon` 是分頁上的小圖（放在 `assets/`），`description` 是分享連結時的說明。

想改整個網頁檔，在遊戲資料夾放 `shell.html`：

```html
<!doctype html>
<html lang="zh-Hant">
<head>
  <title>{{title}}</title>
  <meta property="og:image" content="https://example.com/封面.png">
</head>
<body>
  <div id="kitan">
    <img src="assets/封面.png" alt="">
    <progress></progress> <b data-percent></b>
  </div>
</body>
</html>
```

- 一定要有 `</head>`、`</body>` 和 `id="kitan"` 的元素，遊戲會放在那裡。
- `#kitan` 裡先放的東西就是載入畫面。`<progress>` 會跟著走，`data-percent` 會填上百分比。
- `{{title}}` 會換成遊戲名稱。

## 存檔

```js
saves: {
  slots: 20, autos: 5,
  allow: (S) => !S.戰鬥中 || '戰鬥中不能存檔',
  note: (S) => `第 ${S.章} 章　${S.名字}`,
  resume: 'ask',
},
```

| 欄位 | 作用 | 不寫的話 |
|---|---|---|
| `slots` `autos` | 手動存檔幾格、自動存檔留幾份 | 12、5 |
| `allow(S, E)` | 現在准不准存。回傳 `true`，或不准的原因。按鈕會變灰，自動存檔會跳過 | 都准 |
| `note(S, E)` | 寫在存檔格上的說明 | 沒有 |
| `history` | 每一格順便留最近幾步，讀檔後還能往回退。`0` 是不留 | 10 |
| `resume` | 關掉再打開時：`'ask'` 問要不要接著玩，`'auto'` 直接接最近的存檔，`false` 連重新整理也從頭 | 只有重新整理會接著玩 |

讀檔、重新整理網頁之後，都還能往回退。狀態很大的遊戲留的步數會少一點；改過 `version` 或狀態欄位有增減，舊存檔就只有當下，不能往回退。匯出的檔案和存檔碼也只有當下。

玩家的存檔視窗裡有匯出一份、全部匯出、匯入，和一串能貼在聊天室的存檔碼。別人給的存檔會先清洗，裡面的程式不會執行。

## 存檔與改版

存檔在瀏覽器的 IndexedDB，也能匯出成檔案。改了狀態的結構就把 `version` 加一，並補上轉換：

```js
version: 2,
migrations: { 2: (state) => { state.金錢 = state.錢; delete state.錢; } },
```

新增的狀態會自動補預設值，不用寫轉換。玩家用掉、刪掉的東西不會被補回來。

要自己做存檔介面，或在存檔裡多記東西，見 [API](api.md#存檔)。

讀檔時也會檢查規則：超出上下限的會收回範圍內，型別不對或選項已經不存在的，那一格改用預設值。

## `kitan check` 會抓什麼

每一條都會指出檔名，大多有行號。有 ✗ 的要修，有 ・ 的看一眼就好。

| 在哪裡 | 抓什麼 |
|---|---|
| 劇本 | 印出 `[object Object]`、斷掉的連結、打錯的指令和變數（`_暫存` 也算）、沒關的標籤和 `@end`、全形符號、少了空格的 `:: 段落`、走不到的段落 |
| 素材 | 找不到的圖片和聲音、空檔案、副檔名和內容不合、`style.css` 和 `shell.html` 裡的路徑 |
| `game.js` | 語法錯、匯入錯、打錯的欄位名稱、立繪和場景的圖、作息表裡不存在的場景、畫在場景外面或沒有選項用到的 `areas` |
| `data/` | 少一格、多逗號、`{kitan: …}` 會用到的那幾欄裡的劇本 |
| `lang/` | 語言代號、翻譯裡寫壞的語法 |
| `layouts/`、`style.css` | 打錯的 `data-` 和樣式變數、從骨架選進面板所以沒有作用的選擇器 |
| 資料夾 | 拼錯的資料夾、放錯地方的檔案、副檔名 `.htm`、不是 UTF-8 的檔 |

最後自動亂走 60 輪，把玩到一半才會出的錯找出來，附上走到那裡的步驟。

`game.js` 在電腦上跑，沒有瀏覽器。最上層就用到 `window`、`document` 時，會先拿假的代替再檢查；要用瀏覽器的東西，寫在 `setup`、`mount` 裡比較穩。

### 給它的提示

亂走測試只會按選項。面板上的按鈕寫在 `probes`，它才會試：

```js
probes: { 換衣服: (E, pick) => E.act(() => { E.S.衣服 = ['乾的', '濕的'][pick(2)]; }) },
```

`pick(n)` 會給 0 到 n−1。

## 以前叫 Mise 的專案

這個引擎 0.1.0 剛發布時叫 Mise，後來改名 Kitan。舊專案不用改就能用：

| 舊的 | 現在 | 舊的還能用嗎 |
|---|---|---|
| `.mise` 劇本 | `.kitan` | 能，兩種可以混著放 |
| `mise.json` | `kitan.json` | 能；兩個都有時用 `kitan.json` |
| `{mise: …}`、`@mise`、`o.mise()` | `{kitan: …}`、`@kitan`、`o.kitan()` | 能 |
| `import … from 'mise-engine'`、`'mise-engine/react'` | `'kitan'`、`'kitan/react'` | 能 |
| 模組裡的 `Mise.mod()`、主控台的 `Mise.engine` | `Kitan.mod()`、`Kitan.engine` | 能 |
| `shell.html` 的 `<div id="mise">` | `<div id="kitan">` | 能 |
| 玩家的存檔、設定、跨周目的記憶 | | 第一次打開新版時自動帶過來，舊的不會刪 |
| 指令 `mise dev`、`mise build` | `kitan dev`、`kitan build` | **不能**，`mise` 是另一個常見工具的名字 |

把 `{mise: …}` 改成 `{kitan: …}` 不會影響已經翻好的譯文、玩家的存檔和別人做的模組，引擎把兩種寫法當成同一句。改用 `import … from 'kitan'` 之後編輯器沒有提示的話，把 `jsconfig.json` 裡的 `mise-engine` 也換成 `kitan`。

自己的 `style.css` 如果寫了 `@layer mise`，要改成 `@layer kitan`。
