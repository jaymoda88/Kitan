# 版面與樣式

從動得最少到最多：

1. 選一個現成的畫面。
2. 只換其中幾塊，其他照用。
3. 把現成的複製成自己的檔案，隨便改。
4. 整頁自己寫 HTML。

都不用寫 JavaScript。只想在旁邊多一塊東西，寫一段[標 `[面板:左]` 的劇本](story.md#側欄頁首頁尾)就好。

## 選一個畫面

在 `game.js` 寫：

```js
layout: { preset: '視覺小說' },
```

沒有 `game.js` 就寫在 `kitan.json`：`"layout": { "preset": "視覺小說" }`。開新遊戲時可以直接選：`kitan new 我的遊戲 --ui 視覺小說`。

| preset | 樣子 | 手機上 |
|---|---|---|
| `簡潔` | 中間文字，左邊一條安靜的資訊欄，右邊立繪。黑白灰、細框線，不搶你的圖。沒寫就是這個 | 資訊縮在上面，立繪站旁邊 |
| `三欄` | 左邊場景和數值，中間文字，右邊立繪，三塊一樣重 | 場景和立繪排在上面，整頁一起捲 |
| `側欄` | 左邊一條放選單、數值、立繪，其餘都是文字。可以收起來 | 左邊變成抽屜 |
| `視覺小說` | 場景鋪滿整頁，立繪站中間，對話框在下面 | 數值在左，人站右邊 |
| `手機` | 直的一欄，選項固定在最下面 | 一樣 |
| `書頁` | 只有文字，不放場景、數值、立繪 | 一樣 |

`examples/dive` 是同一份劇本做成四套：預設的 `簡潔`，加上自己做的規格、直排、海報。字體、版面、顏色、動畫全部不同，玩的時候可以直接切換，要改成自己的就從那裡抄。

## 只換幾塊

每個 preset 都切成同樣的六塊：`背景` `上` `左` `中` `右` `下`。寫到的換掉，沒寫到的照 preset：

```js
layout: {
  preset: '側欄',
  上: '頭條',                       // 劇本裡的一段
  左: ['名牌.html', '背包', 'tools'], // 好幾樣照順序排
  右: 'actor',                      // 內建面板搬過來，原本的位置會空出來
  下: false,                        // 不要這一塊
},
```

一塊裡可以放：

| 寫什麼 | 是什麼 |
|---|---|
| `'背包'` | 劇本裡的一段，跟著數值更新，裡面的按鈕能按 |
| `'vitals'` | [內建面板](#整頁自己寫)，或自己在 `panels` 寫的 |
| `'名牌.html'` | `layouts/名牌.html`，寫法跟整頁的版面一樣 |
| `'<b data-bind="@title"></b>'` | 直接寫 HTML |

- 文字和選項在 `中`；`視覺小說` 的在 `下`，立繪在 `中`；`手機` 的選項在 `下`。換掉那一塊時，要自己把 `log` 和 `choices` 放回來，漏了 `kitan check` 會說。
- 換掉 `左` 之後，標 `[面板:左]` 的段落也要列進去才看得到。漏了 `kitan check` 會說。
- 空的那一塊會自己收起來，把位置讓給別塊。
- 每個 preset 的六塊名稱都一樣，所以換 preset 時，換掉的那幾塊還在。

寬度和高度在 `style.css` 改：

```css
:root { --m-left: 320px; --m-width: 640px; }
```

| 變數 | 是什麼 |
|---|---|
| `--m-left` `--m-right` | 左、右那一塊多寬 |
| `--m-width` | 文字最寬多寬。`視覺小說` 是對話框，`手機` 是整支手機 |
| `--m-box` | `視覺小說` 的對話框、`手機` 的選項區，最高多高 |
| `--m-portrait` | 立繪最高多高 |
| `--m-stage` | 舞台多高，見[好幾個人同框](story.md#好幾個人同框) |
| `--m-back` | 背景的透明度，0 到 1。`視覺小說` 是 1，其他是 0.25 |

## 複製成自己的

```bash
kitan layout 側欄
```

骨架寫進 `layouts/default.html`，樣式接在 `style.css` 後面，之後跟引擎無關，想怎麼改都行。換過的那幾塊會一起帶過去。不寫名稱就是複製目前用的那個。

已經有 `layouts/default.html` 就不會覆蓋。想多做一個版面，加 `--as 戰鬥`。

## 整頁自己寫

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
| `data-panel="log"` | 這裡放哪一塊面板。內建的有 `place`（地點時間）`scene`（場景）`vitals`（數值）`tools`（工具列）`log`（文字）`choices`（選項）`actor`（主角立繪）`stage`（`@show` 請上來的人，沒人時不佔位置），自己在 `panels` 寫的、標 `[面板]` 的段落也可以 |
| `data-passage="背包"` | 這裡放一段劇本，數值一變就更新，裡面的選項能按。寫法見[側欄](story.md#側欄頁首頁尾)，這裡指名的不用標 `[面板]` |
| `data-region="left"` | 這裡放所有 `region` 是 `left` 的面板，和標 `[面板:左]` 的段落。區的名字可以自己取，劇本裡就寫 `[面板:名字]`。再加 `data-own` 就只收你自己加的，不收內建的 |
| `data-bind="體力"` | 印出狀態，數值一變就更新。巢狀的寫 `人.顏.交情` |
| `data-action="saves"` | 按下去做一件事：`saves` 存檔、`settings` 設定、`back` 回上一步、`forward` 往前一步、`fullscreen` 全螢幕、`mute` 靜音（按下去時有 `aria-pressed="true"`）、`auto` 自動播放、`skip` 快轉已讀（啟用時同樣有 `aria-pressed="true"`；遇到分支、視窗或繞回走過的段落會停，快轉遇到未讀的也停；只會按「會到別段」或只能用一次的選項，買東西那種能一直按的留給玩家；按住 `Ctrl` 也會暫時快轉）、`continue` 讀最近的存檔（沒有存檔時變灰）、`restart` 重新開始（要按兩下），或 `actions` 裡任何一個行動 |
| `data-toggle="左"` | 按下去收起或打開標 `data-zone="左"` 的那一塊。那一塊會帶 `data-open="yes"` 或 `"no"`，怎麼藏在 `style.css` 寫：`display: none`、移到畫面外、寬度變 0 都行。按鈕沒有字時，會自動加上「收起或打開側欄」的說明 |
| `data-goto="背包"` | 按下去到那一段。寫 `@dialog 地圖` 就是開視窗，寫 `@return` 是回到上一段 |

- `data-bind` 還能印 `@title` 遊戲名稱、`@place` 場景名稱、`@passage` 段落名稱、`@clock` 時間、`@day` 第幾天。
- 寫在 `<progress data-bind="體力">` 或 `<meter>` 上會變成長條，上下限照 `stats` 的設定。
- `data-action` 的按鈕裡面不寫字，就會用那個行動的 `label`；做不到時會自動變灰，滑過去看得到原因。做成按鈕的行動不會在選項區再出現一次。
- 用 `<button>` 以外的標籤也行，鍵盤一樣能按。不能按的時候會有 `aria-disabled="true"`，灰掉的樣子要自己在 `style.css` 寫。
- 圖片直接寫 `<img src="邊框.png">`，檔案放 `assets/`。
- 最外層只放一個元素時，它會撐滿整頁。
- 版面沒放到的面板就不會顯示，但還活著，換回來時一切照舊。`region` 是 `overlay` 的面板不受版面影響，永遠蓋在最上面。
- 版面裡不能放 `<script>`。要用程式的東西做成[面板](game.md#面板)。

`kitan check` 會檢查名字有沒有寫錯，也會提醒你漏放了選項區。

有 `layouts/default.html` 時，`game.js` 選的 preset 就不會用到。

網頁最上面有固定不動的橫條時，在捲動的那一層寫 `scroll-padding-top`，新的文字才不會捲到它底下。

## 玩到一半換版面

檔名就是版面名稱，preset 的名稱也能直接用：

```
@layout 戰鬥
@layout 視覺小說
@layout default
```

不想整頁寫 HTML，也可以在 `game.js` 替 preset 的另一種換法取名字：

```js
layouts: { 戰鬥: { preset: '視覺小說', 右: '敵人' } },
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
| `--m-accent` `--m-on-accent` | 主色、放在主色上的字。預設是黑白的，要有自己的顏色就改這個 |
| `--m-calm` `--m-warn` | 平穩、警示 |
| `--m-display` `--m-display-weight` `--m-display-width` | 標題和大數字的字體、粗細、寬窄 |
| `--m-prose` `--m-leading` | 內文的字體、行距 |
| `--m-ui` | 按鈕和小字的字體 |
| `--m-base` | 字級。改這一個，全部一起變大變小 |
| `--m-t1` `--m-t2` `--m-t3` `--m-t4` `--m-t5` `--m-t6` | 由小到大六級，內文是 `--m-t4`。照 `--m-base` 算，也能單獨改 |
| `--m-radius` | 圓角 |
| `--m-gap` | 中間欄左右的留白 |
| `--m-speed` `--m-ease` | 按鈕、色塊變化的速度和快慢曲線 |

內建深色和淺色兩套。`game.js` 寫 `theme: 'light'` 就用淺色，角色名字太亮的顏色會自動壓暗。自己的主題取個名字寫進 `style.css`，劇本裡用 `@theme` 換：

```css
[data-theme="血月"] { --m-bg: #2a0d10; --m-accent: #ff6b5e; }
```

```
@theme 血月
@theme default
```

## 字體

英文和數字預設用 Inter，來自 [Fontsource](https://fontsource.org)，SIL OFL 1.1 授權，可以跟遊戲一起發布。中文用玩家電腦內建的黑體，所以檔案不會變大，但每台電腦看到的字會有點不同。

換成別的，在遊戲的資料夾裝好再 `import`：

```bash
npm install @fontsource-variable/noto-serif-tc
```

```js
import '@fontsource-variable/noto-serif-tc'; // game.js
```

```css
:root { --m-prose: 'Noto Serif TC Variable', serif; }
```

Fontsource 的中文字型切成一百多片，打包時只放劇本用得到的那幾片，一套大約多 1 到 2 MB。

自己的字型檔放 `assets/`，在 `style.css` 寫 `@font-face`，`src: url('assets/字.woff2')`。

- 不要 Inter，在 `kitan.json` 寫 `"fonts": false`。
- 玩家自己打的字、之後裝的模組，可能用到沒放進去的字，那些會改用電腦上的字型。要全部放進去就寫 `"fonts": "all"`。

直排在放文字的那一塊寫 `writing-mode: vertical-rl; overflow: auto hidden;`，捲動、滾輪、換段都會跟著轉方向。

## 選項用自己的 HTML

```js
choice: '<b data-part="label"></b><small data-part="hint"></small>',
```

寫在 `game.js`。也能寫 `'選項.html'`，用 `layouts/選項.html`；或寫函式，一個一個決定：

```js
choice: (item, E) => (item.group === '移動' ? '<i>→</i><b data-part="label"></b>' : null), // null 是照原本的
```

- `data-part` 有 `label`（文字）、`hint`（小字）、`cost`（代價）、`key`（數字鍵）。沒有內容的會整個拿掉。
- 外面那顆按鈕由引擎負責，所以鍵盤、報讀軟體、按下去的行為都照常。
- 按鈕上有 `data-id`、`data-group` 和 `--i`（第幾個），`style.css` 可以指名哪一顆放哪裡。

### 整組選項自己畫

想把一組選項變成打勾清單、轉盤、長按的按鈕，用 `groups` 的 `mount`。劇本照舊寫 `@group 零件` 和 `+ 選項`：

```js
groups: {
  零件: {
    mount(el, { props, effect }) {
      effect(() => el.replaceChildren(...props.items().map((項) => {
        const 鈕 = document.createElement('button');
        鈕.textContent = 項.locked ? `${項.label}（${項.locked}）` : 項.label;
        鈕.disabled = Boolean(項.locked);
        鈕.onclick = () => props.choose(項.id);
        return 鈕;
      })));
    },
  },
},
```

- 每一項有 `id`、`label`（純文字）、`html`（含格式）、`hint`、`costs`、`locked`（不能選的原因，可以選是空字串）、`key`（數字鍵，沒有是 `null`）。
- 選項變了元件不會重掛，動畫接得上。數字鍵、回上一步、`kitan check` 都照常。
- 元件出錯時會改用一般的選項，玩家不會卡住。

## 跟著劇情變

最外層的元素帶著目前的狀況，只寫 CSS 就能反應：

| 屬性 | 內容 |
|---|---|
| `data-passage` | 段落名稱 |
| `data-tags` | 段落的標籤，用空白隔開 |
| `data-scene` | 場景 |
| `data-phase` | 清晨、白天、黃昏、夜晚 |
| `data-layout` `data-preset` `data-theme` | 版面、用的是哪個 preset、主題 |
| `data-motion` | 玩家關掉動態效果時是 `off` |

```css
[data-tags~="夜"] { --m-bg: #070b14; }
[data-layout="戰鬥"] .m-choice { border-color: crimson; }
[data-passage="結局"] .m-log { font-size: 1.3em; }
```

前面寫 `html`、`body`、`:root` 也可以，包在 `:is()`、`:not()` 裡也認得：`:not([data-tags~="夜"]) .外框`。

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
| `.m-past` | `{#log}` 印出來的舊文字 |
| `.m-passage` | 用劇本寫的面板。`data-panel` 是段落的名稱 |
| `.m-header` `.m-footer` | `[頁首]` `[頁尾]` 印出來的部分 |
| `.m-notice` | 角落的小訊息 |
| `.m-slot` `.m-slot-note` | 存檔視窗裡的一格、作者寫的說明 |
| `.m-panel` `.m-panel-title` | 每塊面板、它的標題。面板帶 `data-panel="名字"` |
| `.m-top` `.m-left` `.m-center` `.m-right` `.m-bottom` | preset 的五塊 |

背景那一塊是 `.m-back`，有放東西才會出現。

### 換段的動畫

新的一段用 `.m-entry` 的動畫進場。舊的那一段離開時會加上 `.is-leaving`，寫了動畫就播完才收掉，沒寫就馬上收：

```css
.m-entry.is-leaving { animation: 淡出 .3s both; }
.m-entry[data-from="夢"].is-leaving { animation: 溶掉 1s both; }
@keyframes 淡出 { to { opacity: 0; } }
```

要用 GSAP、anime.js 之類的套件，接在事件上。`wait()` 收下動畫，播完引擎才繼續：

```js
on: {
  render({ el }) { gsap.from(el, { opacity: 0, y: 20 }); },
  leave({ el, wait }) { wait(gsap.to(el, { x: -400, rotation: -6 })); },
  'layout:leave'({ el, wait }) { wait(gsap.to(el, { opacity: 0 })); },
  layout({ el }) { gsap.to(el, { opacity: 1 }); },
  choices({ el, fresh }) { if (fresh) gsap.from(el.querySelectorAll('.m-choice'), { x: 40, stagger: 0.05 }); },
},
```

玩家把動態關掉時，`still` 是 `true`，引擎也不會等。忘了結束的動畫最多等 5 秒。

## 兩個要注意的地方

版面的骨架（你寫在 `layouts/` 裡的標籤）和面板的內容是分開的兩層：

- 選擇器不能從骨架跨進面板。`.直式 .m-choice` 沒有作用，要寫 `[data-layout="直式"] .m-choice` 或直接寫 `.m-choice`。`kitan check` 會指出是哪一行。
- `[data-panel="log"]` 會同時選到骨架裡的外框和面板自己。只想改外框，替它加個 class。

骨架在 Shadow DOM 裡，所以 `document.querySelector('.m-left')` 找不到。面板還是照常找得到。

套件或程式後來才加進 `<head>` 的 `<style>`，骨架也吃得到。只有用 `insertRule` 一條一條加的進不去骨架，面板不受影響。
