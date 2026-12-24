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

玩家在「設定 → 模組」安裝，可以是單檔，也可以是資料夾：

| 檔案 | 效果 |
|---|---|
| `.mise` `.md` | 新增段落，或蓋掉同名段落 |
| `data/….json` | 換掉或加上[資料表](story.md#資料表)。`data/商店/魚.json` 就是 `data.商店.魚` |
| `.js` | `Mise.mod({ … })`，內容和外掛相同。要換版面就寫 `layouts: { default: '<main>…</main>' }` |
| 圖片、聲音 | 路徑和原本相同就直接取代，做美化包不用寫程式 |

一個模組壞掉只會跳過它自己，並告訴玩家是哪一個。

模組裡的 `.js` 能做網頁能做的任何事，沒有沙箱。介面上有提醒玩家只裝信得過的來源。
