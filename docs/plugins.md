# 外掛、模組與第三方套件

## 第三方套件

**npm 套件**：在遊戲資料夾 `npm install`，然後在 `game.js` 直接 `import`。CSS 也可以 `import`，其他能 `import` 的檔案見 [game.js](game.md#檔案)。

**傳統的 script**：把 `.js` 和 `.css` 丟進 `vendor/`，會依檔名順序先載入，掛在 `window` 上。jQuery 和它的外掛可以這樣用。

```js
import Chart from 'chart.js/auto';

panels: {
  圖表: {
    region: 'right',
    mount(el, { S, effect, cleanup }) {
      const canvas = el.appendChild(document.createElement('canvas'));
      const chart = new Chart(canvas, { type: 'line', data: … });
      effect(() => { chart.data.datasets[0].data = [...S.紀錄]; chart.update(); }); // 給複本
      cleanup(() => chart.destroy());
    },
  },
}
```

面板在遊戲開始時掛上，翻頁不會重建，所以 WebGL 畫面和計時器都能一直活著。

狀態裡的陣列和物件請給套件複本（`[...S.紀錄]`）。有些套件會直接改寫收到的陣列，那些改動回上一步時救不回來。

一個元件掛載失敗，只有它自己不見，同一段的其他東西照常，玩家會看到通知。

套件要加工內文（標註、提示框、放大圖片），用 [`render` 事件](game.md#事件)，拿到的是剛放上畫面的那一段。

`examples/libs` 有 pixi.js、chart.js、anime.js、jQuery 和 animate.css 的實際寫法。

第三方 CSS 會自動放進優先權較低的一層，順序是：套件 < 引擎 < 你的 `style.css`。它改了全域的 `button`、`h1` 或 `body`，也不會弄壞介面；它自己的元件在你的面板裡則照常顯示。

兩種情況擋不住：

- 套件的 CSS 用了 `!important`。
- 套件在執行時自己往網頁塞 `<style>`。

這時請在 `style.css` 把被改掉的地方寫回來（對付 `!important` 要一樣加上 `!important`）。`shadow: true` 只保護那塊面板裡面，救不了外面的介面。

### React

在遊戲資料夾 `npm install react react-dom`，元件寫成 `.jsx`，不用設定打包工具：

```jsx
// 聲納.jsx
import { useGame } from 'mise-engine/react';

export function 聲納({ 範圍, api }) {
  const 深度 = useGame((S) => S.深度);       // 變了就重畫
  return <button onClick={() => api.E.act(() => { api.S.深度 += 範圍; })}>{深度} 公尺</button>;
}
```

```js
// game.js
import { react } from 'mise-engine/react';
import { 聲納 } from './聲納.jsx';

mounts: { 聲納: react(聲納) },                // 劇本裡寫 @mount 聲納 範圍=3
```

`react(元件)` 做出來的就是 `mount`，所以這些地方都能放：`mounts`、面板、[視窗](game.md#視窗)、`textFx`、[設定的控制項](game.md#玩家的設定)、[整組選項](layout.md#整組選項自己畫)。

| | |
|---|---|
| `react(元件, { 固定的: 'props' })` | 元件收到固定的 props、`api.props` 和 `api`。包著字的（`textFx`）多一個 `text` |
| `useGame((S, E) => S.深度)` | 讀狀態，變了就重畫。拿到的是複本，陣列和物件可以放心交給套件。只拿用得到的 |
| `useApi()` | 在裡層的元件拿 `api`，不用一層一層傳 |

- 改狀態要包在 `api.E.act()` 裡，或用 `api.E.choose()` 選一個選項，才能回上一步。
- 元件自己的 `useState` 不會進存檔。要記得的東西放進狀態。
- 讀檔、回上一步時不想重播進場動畫，掛上的時候看 `api.isCut()`。
- 引擎本身不帶 React，沒用到的遊戲不會變大。用了大約多 200 KB，再加上動畫套件。
- React Bits 這類網站的元件可以直接貼進來用，但先看授權：很多准你放進遊戲，不准你把元件本身拿去散佈。

`examples/dive/ui` 有十個實際接好的。

## 外掛

外掛就是一塊遊戲定義，可以帶數值、指令、面板、劇本：

```js
export const hunger = (options) => ({
  stats: { 飢餓: { min: 0, max: 100, start: 20, perHour: options.rate } },
  directives: {
    // 劇本裡就能寫 @eat 30
    eat(o, [amount]) { this.S.飢餓 -= Number(amount); },
  },
});

defineGame({ plugins: [hunger({ rate: 6 })], … });
```

同名的東西，後面的蓋掉前面的；設成 `false` 就是拿掉。內建的指令和面板也適用。

### 區塊和句中標記

`directives` 只能印一行。要包住一整塊內容用 `blocks`，要放在句子裡用 `tags`：

```js
export const boxes = {
  blocks: {
    提示(o, [標題], { 顏色 = '黃' }, content) {
      o.w(`<aside class="提示 ${顏色}">`);
      if (標題) { o.w('<b>'); o.v(標題); o.w('</b>'); }
      content();                 // 印出包在裡面的內容。不叫它，裡面的東西就不會出現
      o.w('</aside>');
    },
  },
  tags: {
    圖示: (o, [名稱], { size = 16 }) => { o.w(`<i class="圖示" style="--s:${Number(size)}">`); o.v(名稱); o.w('</i>'); },
  },
};
```

```
@提示 小心 顏色=紅
地板很滑{#圖示 水 size=24}
+ 擦乾
  擦好了。
@/提示
```

- 用 `@/名稱` 收尾，漏寫或寫錯名字時 `mise check` 會指出行號。
- 裡面可以放任何東西，包括選項和別的區塊。
- `content` 可以叫好幾次，也可以不叫。不叫時，裡面的選項也不會出現。
- 名字可以用中文。`this` 是引擎，跟 `directives` 一樣。

不需要 JavaScript 的話，[寫成劇本元件](story.md#自己做元件)更簡單。

外掛要在開場前做準備，寫 `setup(E) { … }`；要跟著遊戲走，寫 `on: { … }`。能用的東西全在 [API](api.md)。外掛也可以是函式：`(E) => ({ … })`。

## 給玩家裝的模組

玩家在「設定 → 模組」安裝。可以是一個檔案、一個資料夾，或一個 `.zip`：

| 檔案 | 效果 |
|---|---|
| `.mise` `.md` | 新增段落，或蓋掉同名段落。標 `[修補]` 的[只改一小段](#只改一小段) |
| `data/….json` | 換掉或加上[資料表](story.md#資料表)。`data/商店/魚.json` 就是 `data.商店.魚` |
| `lang/en.csv` | [翻譯](game.md#多種語言)。可以補模組自己的句子，也可以幫遊戲加一種新語言 |
| `.css` | 接在遊戲的樣式後面。`url(圖.png)` 先找模組自己的圖，再找遊戲的 |
| `.js` | `Mise.mod({ … })`，內容和外掛相同，多幾個[模組專用的欄位](#用-javascript-寫) |
| `mod.json` | 名稱、版本、[先後順序](#先後順序) |
| 圖片、聲音 | 路徑和原本相同就直接取代，做美化包不用寫程式 |

`examples/mods/多一個結局` 是一個完整的模組，給 `examples/letter` 用：改兩個地方、多一個結局、帶英文和日文、換成深色。

### 只改一小段

段落名稱後面標 `[修補]`，寫要找哪些字、換成什麼。其他地方照原本的，所以兩個模組可以改同一段：

```
:: 廚房 [修補]
=== 找
+ 回大廳
=== 前面加
+ 偷吃一口
  真香。

=== 找
別碰，那是明天的。
=== 換成
喝吧，今天煮多了。
```

| 寫法 | 英文 | 作用 |
|---|---|---|
| `=== 找` | `=== find` | 要找的字，可以好幾行。只能有一個地方符合 |
| `=== 找全部` | `=== find all` | 每一個符合的地方都改 |
| `=== 換成` | `=== replace` | 換掉找到的字。底下空著就是刪掉 |
| `=== 前面加` `=== 後面加` | `=== before` `=== after` | 在那一行的前面、後面加。加在選項後面時，會跳過選項底下的內容 |
| `=== 最前面` `=== 最後面` | `=== top` `=== bottom` | 加在整段的開頭、結尾，不用找 |

- 找的是劇本原文，不是畫面上的字。在主控台打 `await Mise.source('廚房')` 可以看某一段的原文，不給名稱是全部。
- 縮排不一樣也找得到，加進去的會自己對齊。
- 換掉整段的模組先套，修補的後套，所以兩種可以一起裝。
- 找不到、不只一個、改完編譯不過，都只略過那一處，並在模組清單裡寫出原因。

### 用 JavaScript 寫

```js
Mise.mod({
  name: '廚房加菜', version: '1.2', after: ['介面美化'],
  patch: {
    廚房: [
      { before: '+ 回大廳', insert: '+ 偷吃一口\n  真香。' },
      { find: /付 (\d+) 元/, replace: '付 $1 枚銅板', all: true },
    ],
  },
  change: {
    npcs: { 顏: (old) => ({ ...old, color: '#c96' }) },
    helpers: { 傷害: (old) => (n) => old(n) * 2 },
  },
});
```

| 欄位 | 作用 |
|---|---|
| `patch` | 跟 `[修補]` 一樣。一件事是 `{ find, replace }`、`{ before, insert }`、`{ after, insert }`、`{ top }` 或 `{ bottom }`，加 `all: true` 是全部都改。要找的可以是正規表示式 |
| `change` | 拿到原本的定義，回傳改好的。`npcs`、`scenes`、`stats`、`panels`、`actions`、`helpers` 這些有名稱的都可以 |
| `langs` | 翻譯：`{ en: { 偷吃一口: 'Sneak a bite' } }` |
| `name` `version` `after` `before` `needs` | 跟 `mod.json` 一樣 |

其他欄位和[外掛](#外掛)相同，要換版面就寫 `layouts: { default: '<main>…</main>' }`。模組改不了遊戲的 `id`、`version` 和 `lang`，免得存檔認不得。

### 先後順序

兩個模組改到同一個地方時，用排在後面的。玩家可以在清單按 ↑ ↓ 調整；模組也可以自己寫在 `mod.json`：

```json
{ "name": "廚房加菜", "version": "1.2", "after": ["介面美化"], "needs": ["共用元件"], "gameVersion": ">=1 <3" }
```

- `after` `before`：排在誰後面、前面。對方沒裝就不管。
- `needs`：要先裝誰。沒裝就不載入，並告訴玩家缺哪一個。
- `gameVersion`：要求的遊戲版本（如 `1`、`">=1"`、`">=1 <3"`）。對不上時會在模組清單提醒可能不相容。
- 不寫 `name` 就用資料夾或檔案的名字。同名的再裝一次是更新，順序不變。
- 兩個模組換掉同一段、同一張圖或同一個 NPC 時，清單裡會寫出用了哪一個。

一個模組壞掉只會跳過它自己，並告訴玩家是哪一個、為什麼。

### 檢查與打包模組

```bash
mise mod check 我的模組.zip ../我的遊戲
mise mod pack 我的模組/
```

- `mise mod check` 檢查 `mod.json`、劇本、修補語法、資料與翻譯檔；加上目標遊戲資料夾時，會一併乾跑 `[修補]` 並檢查 `gameVersion`。
- `mise mod pack` 把模組資料夾壓成標準 `.zip`。

### 限制

- 模組裡的 `.js` 能做網頁能做的任何事，沒有沙箱。介面上有提醒玩家只裝信得過的來源。
- 能修補是因為打包時附了一份壓縮過的劇本原文，懂的人看得到。不想附就在 `mise.json` 寫 `"mods": false`：模組還是能裝，只是不能用 `[修補]`。有翻譯的遊戲一定會附，換語言要用。
- SugarCube ModLoader 的模組格式不同，裝不進來，會直接說。
