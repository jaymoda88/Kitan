# 外掛、模組與第三方套件

## 第三方套件

**npm 套件**：在遊戲資料夾 `npm install`，然後在 `game.js` 直接 `import`。CSS 也可以 `import`。

**傳統的 script**：把 `.js` 和 `.css` 丟進 `vendor/`，會依檔名順序先載入，掛在 `window` 上。jQuery 和它的外掛可以這樣用。

```js
import Chart from 'chart.js/auto';

panels: {
  圖表: {
    region: 'right',
    mount(el, { S, effect, cleanup }) {
      const canvas = el.appendChild(document.createElement('canvas'));
      const chart = new Chart(canvas, { type: 'line', data: … });
      effect(() => { chart.data.datasets[0].data = [...S.紀錄]; chart.update(); });
      cleanup(() => chart.destroy());
    },
  },
}
```

面板在遊戲開始時掛上，翻頁不會重建，所以 WebGL 畫面和計時器都能一直活著。

第三方 CSS 會自動放進優先權最低的一層，順序是：套件 < 引擎 < 你的 `style.css`。它改了全域的 `button` 或 `body`，也不會弄壞介面。例外是 `!important`，那個仍然會贏，遇到時請用 `shadow: true` 把套件關在自己的面板裡。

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

## 給玩家裝的模組

玩家在「設定 → 模組」安裝，可以是單檔，也可以是資料夾：

| 檔案 | 效果 |
|---|---|
| `.mise` | 新增段落，或蓋掉同名段落 |
| `.js` | `Mise.mod({ … })`，內容和外掛相同 |
| 圖片、聲音 | 路徑和原本相同就直接取代，做美化包不用寫程式 |

一個模組壞掉只會跳過它自己，並告訴玩家是哪一個。

模組裡的 `.js` 能做網頁能做的任何事，沒有沙箱。介面上有提醒玩家只裝信得過的來源。
