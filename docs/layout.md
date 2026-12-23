# 版面與樣式

三件事可以改：整頁怎麼排、長什麼樣子、什麼時候換。都不用寫 JavaScript。

只想在旁邊多一塊東西，不用換版面，寫一段[標 `[面板:左]` 的劇本](story.md#側欄頁首頁尾)就好。

## 換掉整頁

在遊戲資料夾建 `layouts/default.html`，寫自己的 HTML，用 `data-panel` 指出每塊面板放哪：

```html
<main class="直式">
  <header>
    <b data-bind="@title"></b>
    <span data-bind="@clock"></span>
    <button data-action="saves">存檔</button>
  </header>
  <div data-panel="scene"></div>
  <div data-panel="log"></div>
  <div data-panel="choices"></div>
</main>
```

樣子寫在 `style.css`：

```css
.直式 { display: grid; grid-template-rows: auto auto 1fr auto; max-width: 480px; margin: auto; }
.直式 [data-panel="log"] { overflow-y: auto; }
```

| 寫法 | 作用 |
|---|---|
| `data-panel="log"` | 這裡放哪一塊面板。內建的有 `place`（地點時間）`scene`（場景）`vitals`（數值）`tools`（工具列）`log`（文字）`choices`（選項）`actor`（立繪），自己在 `panels` 寫的、標 `[面板]` 的段落也可以 |
| `data-passage="背包"` | 這裡放一段劇本，數值一變就更新，裡面的選項能按。寫法見[側欄](story.md#側欄頁首頁尾)，這裡指名的不用標 `[面板]` |
| `data-region="left"` | 這裡放所有 `region` 是 `left` 的面板，和標 `[面板:左]` 的段落。區的名字可以自己取，劇本裡就寫 `[面板:名字]` |
| `data-bind="體力"` | 印出狀態，數值一變就更新。巢狀的寫 `人.顏.交情` |
| `data-action="saves"` | 按下去做一件事：`saves` 存檔、`settings` 設定、`back` 回上一步、`forward` 往前一步、`fullscreen` 全螢幕、`continue` 讀最近的存檔（沒有存檔時變灰）、`restart` 重新開始（要按兩下），或 `actions` 裡任何一個行動 |
| `data-goto="背包"` | 按下去到那一段。寫 `@dialog 地圖` 就是開視窗，寫 `@return` 是回到上一段 |

- `data-bind` 還能印 `@title` 遊戲名稱、`@place` 場景名稱、`@passage` 段落名稱、`@clock` 時間、`@day` 第幾天。
- 寫在 `<progress data-bind="體力">` 或 `<meter>` 上會變成長條，上下限照 `stats` 的設定。
- `data-action` 的按鈕裡面不寫字，就會用那個行動的 `label`；做不到時會自動變灰，滑過去看得到原因。做成按鈕的行動不會在選項區再出現一次。
- 用 `<button>` 以外的標籤也行，鍵盤一樣能按。不能按的時候會有 `aria-disabled="true"`，灰掉的樣子要自己在 `style.css` 寫。
- 圖片直接寫 `<img src="邊框.png">`，檔案放 `assets/`。
- 最外層只放一個元素時，它會撐滿整頁。
- 版面沒放到的面板就不會顯示，但還活著，換回來時一切照舊。`region` 是 `overlay` 的面板不受版面影響，永遠蓋在最上面。
- 版面裡不能放 `<script>`。要用程式的東西做成[面板](game.md#面板)。

`mise check` 會檢查名字有沒有寫錯，也會提醒你漏放了選項區。

沒有 `layouts/default.html` 就用內建的三欄；沒有立繪、右邊也沒放面板時，自動變成兩欄。只想改寬度，在 `game.js` 寫 `layout: { columns: '320px 1fr 280px' }` 就好。

## 玩到一半換版面

檔名就是版面名稱。`layouts/戰鬥.html` 在劇本裡這樣換：

```
@layout 戰鬥
@layout default
```

換版面時面板不會重做：打到一半的字、捲動位置、播放中的影片、WebGL 畫面都留著。版面記在狀態裡，回上一步、讀檔都會跟著回去。

## 顏色

`style.css` 一定蓋得過引擎，不用加 `!important`。改顏色只要換變數：

```css
:root { --m-bg: #1a1420; --m-accent: #d98cff; }
```

| 變數 | 用在哪 |
|---|---|
| `--m-bg` `--m-raise` `--m-raise-2` | 底色、浮起來一層、再高一層 |
| `--m-line` | 框線 |
| `--m-text` `--m-muted` | 文字、次要文字 |
| `--m-accent` `--m-calm` `--m-warn` | 強調、平穩、警示 |
| `--m-prose` `--m-ui` | 內文字型、介面字型 |
| `--m-columns` `--m-gap` | 三欄的寬度、中間欄左右的留白 |

內建深色和淺色兩套。`game.js` 寫 `theme: 'light'` 就用淺色，角色名字太亮的顏色會自動壓暗。自己的主題取個名字寫進 `style.css`，劇本裡用 `@theme` 換：

```css
[data-theme="血月"] { --m-bg: #2a0d10; --m-accent: #ff6b5e; }
```

```
@theme 血月
@theme default
```

## 跟著劇情變

最外層的元素帶著目前的狀況，只寫 CSS 就能反應：

| 屬性 | 內容 |
|---|---|
| `data-passage` | 段落名稱 |
| `data-tags` | 段落的標籤，用空白隔開 |
| `data-scene` | 場景 |
| `data-phase` | 清晨、白天、黃昏、夜晚 |
| `data-layout` `data-theme` | 版面、主題 |
| `data-motion` | 玩家關掉動態效果時是 `off` |

```css
[data-tags~="夜"] { --m-bg: #070b14; }
[data-layout="戰鬥"] .m-choice { border-color: crimson; }
[data-passage="結局"] .m-log { font-size: 1.3em; }
```

常用的 class：

| class | 是什麼 |
|---|---|
| `.m-log` `.m-entry` | 文字區、裡面的每一段。`.m-entry` 帶 `data-from="段落名"`，舊的多一個 `.is-old` |
| `.m-choice` `.m-group` `.m-locked` | 選項、一組選項、鎖住的選項 |
| `.m-cost` `.m-hint` | 選項的代價、小字 |
| `.m-link` | 內文連結。去過的多一個 `.is-visited`，站外的 `.is-external`，指到不存在段落的 `.is-broken`，不能按的是 `:disabled` |
| `.m-inline` | 放進文字裡的選項按鈕。鎖住的是 `:disabled`，原因在旁邊的 `.m-locked-why` |
| `.m-input` | 輸入框。種類是 `.is-input` `.is-textarea` `.is-number` `.is-range` `.is-check` `.is-radio` `.is-select` `.is-cycle`。包著 `label=` 文字的是 `.m-ask` |
| `.m-list` `.m-table` `.m-quote` `.m-raw` | 短寫法排出來的清單、表格、引用、原樣區塊。自己寫的 HTML 標籤不帶這些 |
| `.m-revealed` `.m-part` | 點開的內容、`{slot}`。剛換上來時多一個 `.is-fresh` |
| `.m-say` `.m-who` `.m-line` `.m-mood` | 台詞、名字、說的話、表情（預設藏起來）。`.m-say` 帶 `data-who="顏"`，可以讓每個人的泡泡不一樣 |
| `.m-vital` `.m-bar` `.m-delta` | 一條數值、長條、變化的數字。太低時多一個 `.is-low` |
| `.m-button` `.m-tools` | 介面按鈕、工具列 |
| `.m-dialog` `.m-dialog-body` | 視窗。帶 `data-dialog="名稱"`，外面變暗的地方是 `.m-dialog::backdrop` |
| `.m-field` `.m-note` | 設定裡的一條、小字說明 |
| `.m-tip` `.m-tooltip` | 有提示框的字、跳出來的小框 |
| `.m-passage` | 用劇本寫的面板。`data-panel` 是段落的名稱 |
| `.m-header` `.m-footer` | `[頁首]` `[頁尾]` 印出來的部分 |
| `.m-notice` | 角落的小訊息 |
| `.m-slot` `.m-slot-note` | 存檔視窗裡的一格、作者寫的說明 |
| `.m-panel` `.m-panel-title` | 每塊面板、它的標題。面板帶 `data-panel="名字"` |
| `.m-left` `.m-center` `.m-right` | 內建三欄 |

### 換段的動畫

新的一段用 `.m-entry` 的動畫進場。舊的那一段離開時會加上 `.is-leaving`，寫了動畫就播完才收掉，沒寫就馬上收：

```css
.m-entry.is-leaving { animation: 淡出 .3s both; }
.m-entry[data-from="夢"].is-leaving { animation: 溶掉 1s both; }
@keyframes 淡出 { to { opacity: 0; } }
```

## 兩個要注意的地方

版面的骨架（你寫在 `layouts/` 裡的標籤）和面板的內容是分開的兩層：

- 選擇器不能從骨架跨進面板。`.直式 .m-choice` 沒有作用，要寫 `[data-layout="直式"] .m-choice` 或直接寫 `.m-choice`。
- `[data-panel="log"]` 會同時選到骨架裡的外框和面板自己。只想改外框，替它加個 class。

骨架在 Shadow DOM 裡，所以 `document.querySelector('.m-left')` 找不到。面板還是照常找得到。
