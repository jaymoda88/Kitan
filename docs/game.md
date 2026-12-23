# game.js

```js
import { defineGame } from 'mise-engine';

export default defineGame({
  id: 'my-game',      // 存檔識別，上線後不要改
  version: 1,         // 存檔格式版本
  title: '我的遊戲',
  start: '房間',      // 第一個段落
});
```

完整的例子在 `examples/harbor-inn/`。

## 數值與狀態

```js
stats: {
  體力: { min: 0, max: 100, start: 80, perHour: -4, warn: 25, tiers: [[0, '力竭'], [30, '疲倦'], [70, '有精神']] },
  體溫: { min: 33, max: 37, start: 36.6, format: (v) => `${v.toFixed(1)}°C` },
  準備: { computed: (S) => S.清單.filter((x) => x.好).length, max: 4 },
},
state: { 包包: [], 人: { 顏: { 交情: 2 } } },
shape: { 人: { '*': { 交情: { min: 0, max: 5, int: true } } } },
```

| 欄位 | 作用 |
|---|---|
| `min` `max` | 上下限，可以是函式 |
| `perHour` | 遊戲時間每小時變多少，可以是函式 |
| `tiers` | 數值對應的說法 |
| `warn` | 低於這個值就用警示色 |
| `computed` | 由其他數值算出來，不能直接改 |
| `hidden` `when` `order` `color` `bar` | 左側面板怎麼顯示 |
| `options` `int` | 限制只能是某幾個值、整數 |

`state` 放其他要存檔的東西：數字、字串、布林、陣列、一般物件。`shape` 替巢狀的欄位加規則，`'*'` 是「底下每一個」。

讀寫沒宣告過的名稱會報錯，並提示最接近的名字。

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
| `z` | 前後順序 |
| `when` | 什麼時候顯示 |
| `tint` | 把灰階圖染色，一張圖就能做很多顏色 |
| `mask` | 用另一張圖裁切 |
| `alpha` `blend` `x` `y` | 透明度、混合模式、位移 |
| `frames: { count, fps }` | 橫向排列的逐格動畫 |
| `blink: { src, every, for }` | 眨眼 |
| `sway: { x, y, period }` | 輕微晃動 |
| `draw(ctx, info)` | 自己用 canvas 畫 |

想改用 Live2D、Spine 或 WebGL，把 `layers` 換成 `mount(stage, api)`，整塊交給你畫。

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

- 圖層用 `z` 排前後，NPC 的 `z` 就是腳底的 `y`，所以能走到桌子後面。
- `fx` 有 `rain` `splash` `snow` `dust` `steam`，也能用 `sceneFx` 自己加。
- `spots` 是站位。`exit` 是出入口，NPC 從那裡進出；`via` 是走過去要經過的點。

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

`schedule` 回傳「在哪個場景、站哪、做什麼」，不在就回 `null`。時間一變，畫面上的人會自己走過去。`present('顏')` 和選項的條件讀的是同一份資料。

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

不用每個段落各寫一次。

## 面板

```js
panels: {
  穿著: { region: 'right', order: 20, title: '穿著', mount(el, { E, S, effect, cleanup }) { … } },
},
layout: { columns: '320px 1fr 280px', hide: ['vitals'] },
```

- `region`：`left` `center` `right` `overlay`。
- `effect(() => …)` 裡讀到的狀態一變就會重跑。
- `cleanup(fn)` 在面板卸下時執行。
- 要改狀態請用 `E.act((o) => …)`，這樣算一步，能回上一步，也會存檔。
- `shadow: true` 放進 Shadow DOM，樣式完全隔開。
- 內建面板是 `place` `scene` `vitals` `tools` `log` `choices` `actor`，同名就能換掉。

`mounts` 寫法相同，用來做 `@mount` 放進文字裡的元件。

## 事件

`on: { 'turn:after'({ o }, E) { … } }`

| 事件 | 時機 |
|---|---|
| `turn:before` `turn:after` | 每一步前後。在 `turn:after` 可以用 `o.goto()` 改道 |
| `enter` | 進入段落 |
| `time` | 時間前進 |
| `turn:done` | 這一步確定成立 |
| `load` `back` `saved` `error` | 讀檔、回上一步、存好、出錯 |

任何一步途中出錯，整步都會還原，玩家停在按下去之前的狀態。

## 存檔與改版

存檔在瀏覽器的 IndexedDB，也能匯出成檔案。改了狀態的結構就把 `version` 加一，並補上轉換：

```js
version: 2,
migrations: { 2: (state) => { state.金錢 = state.錢; delete state.錢; } },
```

新增的狀態會自動補預設值，不用寫轉換。
