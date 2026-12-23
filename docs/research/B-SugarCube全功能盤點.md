# B：SugarCube 全功能盤點，Mise 還沒做出來的

- **比對對象**：SugarCube 2.38.0-alpha.10（commit `ba17b12`）的原始碼與官方文件；Mise 0.0.2（commit `9744640`）
- **方法**：從 SugarCube 的 `docs/` 和 `src/` 逐項抽出清單，再逐項讀 Mise 的程式。拿不準的用臨時專案實測，畫面部分用無頭瀏覽器實測
- **不含**：SugarCube 已廢棄的項目

## 標記說明

| 標記 | 意思 |
|---|---|
| ✅ | 有。寫法可以不同，但不用自己補程式 |
| 🟡 | 部分。缺一塊，或做得到但**沒寫進文件**（作者不會知道） |
| ❌ | 沒有。包含「可以自己寫 JavaScript 從頭做」的情況，因為 SugarCube 也可以 |
| ➖ | 不需要。每一項都寫了理由 |

證據欄的 `檔名:行號` 是 Mise 的程式，省略了資料夾：`src/core/` 有 lang、engine、builtins、store、save、sanitize、output、random；`src/view/` 有 app、prose、dialogs、settings、audio、images、status、text-fx；`tools/` 有 project、cli、check；`dev.js` 指 `src/view/dev.js`。「實測」是在臨時專案跑過。`parserlib.js`、`serial.js`、`scripting.js`、`special-names.md` 是 SugarCube 的檔案。

## 總表

| 類別 | SugarCube 項數 | ✅ 有 | 🟡 部分 | ❌ 沒有 | ➖ 不需要 | 完整做到 | 至少部分 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1. 標記語法 | 55 | 11 | 7 | 35 | 2 | 21% | 34% |
| 2. 表達式與 TwineScript 運算子 | 22 | 6 | 15 | 1 | 0 | 27% | 95% |
| 3. Macro | 64 | 12 | 13 | 38 | 1 | 19% | 40% |
| 4. 全域函式 | 22 | 4 | 9 | 9 | 0 | 18% | 59% |
| 5. 加在原生型別上的方法 | 49 | 16 | 0 | 30 | 3 | 35% | 35% |
| 6. 特殊段落、特殊標籤、特殊變數 | 46 | 11 | 16 | 18 | 1 | 24% | 60% |
| 7. JavaScript API | 296 | 29 | 77 | 185 | 5 | 10% | 36% |
| 8. 事件 | 18 | 2 | 5 | 10 | 1 | 12% | 41% |
| 9. HTML 結構、CSS 與主題 | 48 | 13 | 13 | 22 | 0 | 27% | 54% |
| 10. 測試模式與除錯 | 9 | 4 | 2 | 3 | 0 | 44% | 67% |
| 11. 在地化 | 6 | 1 | 0 | 5 | 0 | 17% | 17% |
| 12. 可以放進狀態的資料 | 16 | 6 | 1 | 8 | 1 | 40% | 47% |
| 13. 素材、檔案格式、編譯器 | 14 | 5 | 3 | 6 | 0 | 36% | 57% |
| **合計** | **665** | **120** | **161** | **370** | **14** | **18%** | **43%** |
| 扣掉四組聲音 API 的合計 | 567 | 119 | 149 | 285 | 14 | 22% | 48% |

- 比例的分母不算 ➖。
- 四組聲音 API 有 98 項，方法名大量重複，會把 ❌ 拉高，所以另外列一行。
- 同一個功能可能出現在兩類，例如「視窗」在 API、事件、HTML 都有。這是照 SugarCube 文件的分法。
- 項數不等於重要性。真正要補的看最後一節。
- 🟡 裡有 **54 項只是沒寫進文件**，程式已經有了。

## 體量

| | SugarCube | Mise | Mise ÷ SugarCube |
|---|---:|---:|---:|
| 執行期 JavaScript（行） | 26,223（111 檔） | 4,223（25 檔） | 16% |
| CSS（行） | 1,522（15 檔） | 229（1 檔） | 15% |
| 工具（行） | 569，另有模板 215 | 483（不含開新遊戲用的模板） | 85% |
| 測試（行） | 找不到測試檔 | 1,542，共 135 個測試，全部通過 | — |
| 語言檔（行） | 1,736（7 檔，不算過期的） | 0 | 0% |
| 文件（行） | 27,705（41 檔） | 450（5 檔） | 2% |
| 文件（不含空白的字元） | 760,794 | 8,871 | 1% |
| 文件（字數） | 約 97,100 個英文字 | 約 3,100 個中文字，加約 760 個英數詞 | — |
| Macro／指令 | 56，加 8 個子標籤 | 28（16 個語法關鍵字＋12 個內建指令），加 6 種行內標籤 | 約一半 |
| 全域函式 | 22 | 10 | 45% |
| 加在型別上的方法 | 49 | 0 | 0% |
| API 成員（不含設定） | 265 | 程式裡約 76，寫進文件的約 22 | 29%／8% |
| 設定 | 28 | 14（12 個欄位＋存檔 2 個），寫進文件的 5 個 | 50%／18% |
| 事件 | 18 | 16，寫進文件的 9 個 | 89%／50% |
| 內文解析規則 | 28 個解析器 | 約 13 種 | 約一半 |
| 介面字串 | 73 句可換 | 0 句可換 | 0% |

- 行數含空行與註解。不算 vendor、dist、build、node_modules、鎖定檔。SugarCube 的 jQuery 等套件在 vendor，沒有算進去。
- 「約」的數字是人工數的，其他由腳本計算。中英文字數不能直接相比，所以另外給字元數。
- 行數少不全是缺功能。Mise 不用在執行期解析文字、不用 jQuery、不用支援舊瀏覽器。**文件只有 2%，才是最明顯的落差。**

### 反過來，Mise 有而 SugarCube 沒有的

場景與燈光、分層立繪、NPC 作息與走動、遊戲時鐘、數值規則（上下限、每小時變化、分級說法）、選項的代價與鎖住原因、跟著狀態自動更新的畫面、一步出錯整步還原、`mise check` 自動亂走、改檔即時更新、給玩家裝模組的介面。對標時不要為了補齊把這些弄壞。

## 盤點時順手找到的問題

這些不是「缺功能」，是現在就會讓作者踩到的事。都用實測或全專案搜尋確認過。

| 問題 | 後果 | 位置 |
|---|---|---|
| 讀檔、重新整理時，內文會過一次清洗，連自己存的也洗 | `<video>` `<input>` `<textarea>` `<svg>` 和 `onclick` 消失；內嵌的 SVG 圖掉 `src`。開發版每存一次檔就會重整，作者很快會遇到 | `save.js:124`、`sanitize.js:3-16` |
| 內文用 `{E.assets.get('x.png')}` 放圖 | 單檔打包時，整張圖的資料寫進存檔。300 KB 的圖出現 6 次，匯出檔變 1.8 MB | `output.js:24` |
| 行首 `* 蘋果` 當清單寫 | 變成「只能選一次」的按鈕，沒有提示 | `lang.js:24` |
| SugarCube 寫法原樣印出 | `''粗''`、`<<set>>`、`/* */`、裸 `$名字` 直接給玩家看到，`mise check` 不說 | 實測 |
| `story/` 裡的 `.twee` 被默默忽略 | 作者以為有讀進去 | `project.js:39` |
| `@after 2s` 裡的 `@set`、`@goto` 立刻執行 | 名字看起來像計時器。`@goto` 還會留下一個沒關的 `<div>` | `lang.js:501-505` |
| `game.js` 的 `strings` 沒有任何作用 | 收了但沒人讀 | `engine.js:85` |
| `turn:after` 改道時，原本的目的段落會先跑完 | 「死了就去結局」這種寫法，會先執行一遍目的段落的扣數值 | `engine.js:191` |
| HTML 區塊裡空一行 | `<p>` 和外層標籤交錯，版面可能跑掉 | `lang.js:647` |
| `setup(E)` 裡改的狀態沒有效果 | 開始時會重設。要用沒寫進文件的 `start` 事件 | `engine.js:158` |
| `clock` `helpers` `setup` `undo` `strict` `autosave` `saves` 等 13 個欄位沒寫進文件 | 作者只能看範例或原始碼 | `docs/` 全文搜尋 |

## 1. 標記語法

來源：docs/core/markup.md、src/markup/parserlib.js（28 個解析器）

**為什麼這樣設計。** SugarCube 的作者多半不會寫程式，所以常用的排版都給一組「兩個符號夾住」的短寫法，而且同一件事收好幾種寫法（連結有 `|`、`->`、`<-` 三種）。內文在瀏覽器裡才解析（`src/markup/wikifier.js`），看不懂的就原樣印出，不會擋住遊戲。

- **好在哪**：從別的 Twine 格式搬過來，大半直接能用。寫錯一個符號，遊戲照跑。
- **壞在哪**：每次顯示都重新解析。寫錯不報錯，錯字會一路留到玩家眼前。`//` 和網址、`--` 和分隔線常互相打架。
- **對 Mise 的意思**：Mise 打包時就解析完，補短寫法幾乎沒有執行成本，還能多做一件 SugarCube 做不到的事：認出舊寫法並提示。現在的 Mise 兩頭落空：不收這些寫法，也不說該怎麼改。`''粗''` 直接印給玩家看，`[[走|b]]` 只報「找不到段落」。

小計：✅ 11　🟡 7　❌ 35　➖ 2

### 變數

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 裸寫 `$name`、`$a.b`、`$a[0]` | 🟡 | 要寫 `{$name}`。照 SugarCube 裸寫會原樣印出 `$name`，沒有任何警告 | 實測；lang.js:774 |
| `$$` 跳脫 | ➖ | 裸 `$` 在 Mise 是普通字，沒有東西要跳脫。將來若收裸寫，這項要一起做 | 實測 |

### 連結

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `[[段落]]`；`[[文字->段落]]` | ✅ | 寫法相同 | lang.js:705；實測 |
| `[[文字\|段落]]` | ❌ | 整串被當成段落名稱。`mise check` 會報找不到段落 | 實測 |
| `[[段落<-文字]]` | ❌ | 同上 | 實測 |
| `[[…][$a to 1]]` 點了才改變數 | ❌ | 設定式被併進段落名稱。要改用選項加 `@set` | 實測 |
| 連結目標用變數 `[[文字\|$go]]`；連結文字用變數 | ✅ | `[[{$文字}->{$go}]]` | lang.js:473；實測 |
| 連到外部網址 `[[文字\|https://…]]` | ❌ | 做成翻頁按鈕，按下去找不到段落。要自己寫 `<a href>` | 實測；output.js:48 |
| 裸網址自動變連結 | ❌ | 原樣印出 | 實測 |

### 圖片

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `[img[圖]]`；`[img[說明\|圖]]` | ❌ | 被當成角色台詞，印出「img[pic.png」。要寫 `<img src="{E.assets.get('x.png')}">`；直接寫 `<img src="x.png">` 打成單檔後會破圖 | 實測；lang.js:655 |
| `[img[圖][段落]]`；`[img[圖][段落][設定式]]` | ❌ | 沒有圖片連結 | 實測 |
| `[<img[圖]]` 靠左；`[>img[圖]]` 靠右 | ❌ | 同樣被當成台詞 | 實測 |
| 樣式表裡的 `[img[圖]]` | ✅ | `url('./圖.png')`，打包時內嵌 | project.js:79 |

### 文字樣式

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `//斜體//`；`''粗體''` | ✅ | `*斜*`、`**粗**`。SugarCube 的寫法會原樣印出 | lang.js:716；實測 |
| `__底線__`；`==刪除線==`；`^^上標^^`；`~~下標~~` | ❌ | 只能寫 HTML 標籤 `<u>`、`<s>`、`<sup>`、`<sub>` | 實測 |
| `{{{行內程式碼}}}`；`{{{` 整塊程式碼 `}}}` | ❌ | 大括號是運算式，會編譯失敗 | 實測 |
| `@@.類別;字@@`、`@@color:red;字@@` 行內樣式；`@@` 整塊樣式 | ❌ | 只能寫 `<span class>`、`<div style>` | 實測 |

### 區塊排版

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `!` 到 `!!!!!!` 標題 | ❌ | 只能寫 `<h2>` | 實測 |
| `*` 項目清單 | ❌ | **同樣的字在 Mise 是「只能選一次的選項」**，清單會變成按鈕 | 實測；lang.js:24 |
| `#` 編號清單；清單巢狀與混排 | ❌ | 只能寫 `<ol><li>` | 實測 |
| `>` 引用；`<<<` 引用區塊 | ❌ | 只能寫 `<blockquote>` | 實測 |
| `----` 分隔線 | ❌ | 只能寫 `<hr>` | 實測 |
| `\|a\|b\|` 表格（原始碼有，文件沒寫） | ❌ | 只能寫 `<table>` | parserlib.js:1139；實測 |
| `--` 變破折號 | ❌ | 原樣印出 | 實測 |

### 原樣輸出與 HTML

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `"""原樣"""`、`<nowiki>` | ❌ | 裡面的 `{}` 和 `*` 照樣會被解析。只能一個一個加 `\` | 實測；lang.js:696 |
| `<html>原樣 HTML</html>` | 🟡 | HTML 可以直接寫，但裡面的 `{}`、`*` 仍會被解析 | 實測 |
| 一般 HTML 標籤寫在內文 | 🟡 | 第一次顯示正常。**重新整理、讀檔、開發版自動更新之後，`<video>` `<input>` `<textarea>` 等標籤和 `onclick` 會被清洗程式刪掉** | sanitize.js:3-12、save.js:124；瀏覽器實測 |
| `<svg>` 寫在內文 | 🟡 | 同上，讀檔後整個消失。內嵌的 SVG 圖檔也會掉 `src` | sanitize.js:12、sanitize.js:16；瀏覽器實測 |
| `<script>` 寫在內文 | ✅ | 改用 `@js … @end` | lang.js:326 |
| `<style>` 寫在內文 | ❌ | 大括號被當成運算式，編譯失敗。沒有「只在這一段生效」的樣式 | 實測 |
| HTML 實體 `&copy;` | ✅ | 相同 | 實測 |
| `<?xml ?>` 檔頭略過 | ➖ | 只是為了貼 SVG 檔時吃掉檔頭，刪一行就好 | parserlib.js:1445 |

### 屬性

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 屬性指令 `sc-eval:title="…"`、`@title="…"` | ✅ | `title="{…}"` | lang.js:681；實測 |
| `data-passage` 用在 `<a>` `<area>` `<button>` | 🟡 | `<a class="m-link" data-goto="b">` 能用，但沒寫進文件；`data-passage` 沒有作用 | prose.js:45；實測 |
| `data-passage` 用在 `<img>` `<audio>` `<video>` `<source>` | ❌ | HTML 標籤不會去找 `assets/` | 實測 |
| `data-setter` | ❌ | 沒有 | 實測 |

### 註解、換行、模板

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `/* 註解 */`；`/% 註解 %/` | ❌ | 原樣印給玩家看，`/* */` 還會變成斜體。Mise 只認行首的 `//` | lang.js:259；實測 |
| `<!-- 註解 -->` | 🟡 | 會跟著輸出到網頁裡，不是拿掉 | 實測 |
| 單一換行變 `<br>` | ✅ | 相同；空一行是新的一段 | lang.js:647 |
| 行尾、行首 `\` 接續 | ❌ | 印出 `\` 再換行 | 實測 |
| 模板 `?name` | 🟡 | `{fn.name()}`，要寫在 `game.js` 的 `helpers`。回傳的字不會再解析標記 | engine.js:116 |

## 2. 表達式與 TwineScript 運算子

來源：docs/core/twinescript.md、src/markup/scripting.js

**為什麼這樣設計。** SugarCube 不發明新語言，只在 JavaScript 上加一層替換：`to` 換成 `=`、`is` 換成 `===`，換完直接 `eval`。這樣不會寫程式的人能寫 `$n is 3`，會寫的人能直接寫 JavaScript。

- **好在哪**：`=` 和 `==` 搞混是新手最常見的錯，`to`／`is` 剛好避開它。兩種寫法可以混用。
- **壞在哪**：`eval` 每次重跑。變數名打錯變成 `undefined` 繼續跑。
- **對 Mise 的意思**：Mise 打包時就把 `$x` 換成 `S.x`（lang.js:83），多換這 14 個字是同一個步驟，不影響速度，也不影響現有寫法。現在的錯誤訊息是「看不懂…Unexpected identifier」，沒說該怎麼改。

小計：✅ 6　🟡 15　❌ 1　➖ 0

### 變數與運算式

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `$變數`；`_暫存變數`；任意 JavaScript 運算式；屬性與索引 `$a.b[0]` | ✅ | 相同 | lang.js:83；實測 |
| 一行放好幾個運算（`,`、`;`） | ✅ | `@set $a = 1; $b = 2` | 實測 |
| 反引號參數 `` `運算式` `` | ✅ | `@指令 {運算式}` | lang.js:521 |
| 變數不用先宣告 | 🟡 | 預設會報錯並提示相近的名字。有 `strict: false` 可以關，但**文件完全沒提** | engine.js:35；實測 |
| macro 參數直接收連結或圖片標記 `<<link [[A\|B]]>>` | ❌ | 沒有 | lang.js:521 |

### 14 個英文運算子（JavaScript 寫法可用，英文字寫法會編譯失敗）

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `to` | 🟡 | 要寫 `=` | 實測 |
| `eq`；`is`；`neq`；`isnot` | 🟡 | 要寫 `===`、`!==` | 實測 |
| `gt`；`gte`；`lt`；`lte` | 🟡 | 要寫 `>` `>=` `<` `<=` | 實測 |
| `and`；`or`；`not` | 🟡 | 要寫 `&&`、`\|\|`、`!` | 實測 |
| `def`；`ndef` | 🟡 | 要寫 `!== undefined`；沒宣告過的名字連讀都會報錯 | 實測 |

## 3. Macro（56 個未廢棄＋8 個子標籤）

來源：docs/core/macros.md、src/macro/macros/*.js

**為什麼這樣設計。** 所有動態功能都是同一種東西：`<<名稱 參數>>內容<</名稱>>`。內建的 macro 和作者自己寫的，走同一個註冊入口（`Macro.add`）。`<<widget>>` 又讓作者**不碰 JavaScript** 就能在劇本裡做出新 macro。社群累積的大量現成 macro 就是靠這個來的。

- **好在哪**：學會一種寫法就會全部。內容可以巢狀，按鈕裡放計時器、計時器裡放輸入框都行。
- **壞在哪**：互動類 macro 記不住自己的狀態，官方文件自己就警告「重新整理後可能不會還原」（docs/core/macros.md，Interactive Macros 的 Warning）。`<<replace>>` 這類直接改畫面的做法，畫面和資料容易對不上。
- **對 Mise 的意思**：Mise 的 `@指令` 也是同一個註冊入口，但**不能帶內容、不能在行內用、不能在劇本裡定義**。這三個洞補起來，後面一半的 macro 就能用同一套機制做出來。

小計：✅ 12　🟡 13　❌ 38　➖ 1

### 變數

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<capture>>` | ✅ | 不用寫。迴圈裡的選項自動記住當下的值 | 實測（`@for` 裡選第二個，拿到第二個值） |
| `<<set>>` | ✅ | `@set $a = 1` | lang.js:334 |
| `<<unset>>` | ✅ | `@js delete $包.鑰匙` | 實測 |

### 執行程式

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<run>>`；`<<script>>` | ✅ | `@js …`、`@js` … `@end` | lang.js:326 |

### 顯示

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<->>`（跳脫輸出） | ✅ | `{…}` 預設就會跳脫 | output.js:29 |
| `<<=>>`；`<<print>>` | 🟡 | `{html: …}` 可輸出 HTML，但值裡的標記（`**粗**`、`[[連結]]`）不會再解析 | lang.js:773 |
| `<<do>>`；`<<redo>>` | ✅ | `@live` … `@end`、`{live: …}`，數值一變就自動重畫，不用手動通知。限制：不能放在 `@for` 裡，裡面不能放選項 | lang.js:314、:516 |
| `<<include>>` | 🟡 | `@include 段落`。不能包外層元素，不能傳參數 | lang.js:341；實測 |
| `<<nobr>>` | ❌ | 沒有 | 實測 |
| `<<silent>>` | ➖ | 指令行本來就不留空白，沒有要藏的輸出 | 實測 |
| `<<type>>` | 🟡 | `{fx type}`。速度寫死每字 45 毫秒，沒有開始延遲、跳過鍵、游標、播完通知 | mise.css:200、text-fx.js:33 |

### 流程

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<if>>`；子標籤 `<<elseif>>`；子標籤 `<<else>>` | ✅ | `@if`／`{if}` | lang.js:294、:741 |
| `<<for>>` | 🟡 | 只有 `@for _x, _i of 清單`。能跑陣列、數字、字串、物件。沒有條件式迴圈，也沒有 `while` | lang.js:308；實測 |
| `<<break>>`；`<<continue>>` | ❌ | 找不到指令 | 實測 |
| `<<switch>>`；子標籤 `<<case>>`；子標籤 `<<default>>` | ❌ | 要改寫成一串 `@elseif` | 實測 |

### 互動

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<link>>`；`<<button>>` | 🟡 | 選項 `+ 文字 -> 段落` 可帶內容，但只能放在下方選項區。內文裡的 `[[ ]]` 只能翻頁，不能順便改數值 | lang.js:372、:705 |
| `<<linkreplace>>`；`<<linkappend>>`；`<<linkprepend>>` | ❌ | 最接近的是不寫目的地的選項，但字會接在整段最後 | engine.js:300 |
| `<<textbox>>`；`<<textarea>>`；`<<numberbox>>` | ❌ | 沒有輸入框。自己寫 `<input>` 讀檔後會消失 | sanitize.js:3；瀏覽器實測 |
| `<<checkbox>>`；`<<radiobutton>>` | ❌ | 沒有 | 同上 |
| `<<listbox>>`；`<<cycle>>`；子標籤 `<<option>>`；子標籤 `<<optionsfrom>>` | ❌ | 沒有 | 同上 |

### 連結與歷史

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<back>>` | 🟡 | 只有工具列的「回上一步」。寫在劇本裡會報錯「這一步還沒結束」 | app.js:34；實測 |
| `<<return>>` | ❌ | 沒有「回到上一個段落」。引擎不記前一個段落是誰 | 實測 |

### 直接改畫面

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<replace>>`；`<<append>>`；`<<prepend>>`；`<<remove>>`；`<<copy>>` | ❌ | 沒有。`@live` 能處理「跟著數值變」的情況，但不能指定改哪一塊 | builtins.js:3-88 |
| `<<addclass>>`；`<<removeclass>>`；`<<toggleclass>>` | ❌ | 沒有 | 同上 |

### 聲音

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<audio>>` | 🟡 | `@bgm` `@ambient` `@sfx`，只有播放、音量、停止。沒有暫停、跳到幾秒、靜音、自訂淡入淡出、播完跳段落 | builtins.js:76-86 |
| `<<cacheaudio>>` | 🟡 | `assets/` 的檔案自動登記，用路徑叫。不能給代號，不能列多種格式備援 | audio.js:39 |
| `<<masteraudio>>` | 🟡 | 玩家在設定裡能調主音量。作者不能控制 | settings.js:4 |
| `<<createaudiogroup>>`；`<<removeaudiogroup>>`；`<<createplaylist>>`；`<<removeplaylist>>`；`<<playlist>>`；子標籤 `<<track>>` | ❌ | 沒有群組，也沒有播放清單 | audio.js:26 |
| `<<waitforaudio>>` | ❌ | 沒有預載 | audio.js |

### 其他

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `<<goto>>` | ✅ | `@goto`、`->`。比 SugarCube 好：會立刻停止後面的內容 | lang.js:501；實測 |
| `<<done>>` | ❌ | 沒有「畫好之後再做」的寫法 | prose.js:28 |
| `<<timed>>`；子標籤 `<<next>>` | 🟡 | `@after 2s` 只是延後**顯示**。裡面的 `@set` 立刻就執行，`@goto` 也會立刻跳走 | lang.js:505；實測 |
| `<<repeat>>`；`<<stop>>` | ❌ | 沒有 | 實測 |
| `<<widget>>` | ❌ | 只能在 `game.js` 用 JavaScript 寫 `directives`。不能包內容 | output.js:79；實測 |

## 4. 全域函式（22 個）

來源：docs/core/functions.md、src/markup/scripting.js

**為什麼這樣設計。** 把作者最常問的問題做成一個字：來過沒（`visited`）、上一頁是哪（`previous`）、過了多久（`time`）、下一輪還記得嗎（`memorize`／`recall`）。都掛在全域，劇本任何地方都能叫。

- **好在哪**：劇本條件讀起來像句子。
- **壞在哪**：掛在全域會跟作者自己的名字撞。`random()` 預設用 `Math.random`，要另外開 `State.prng.init()` 才能重現。
- **對 Mise 的意思**：Mise 的亂數預設就能重現，這點比較好。但只有 10 個函式，「看歷史」這一類幾乎空白。

小計：✅ 4　🟡 9　❌ 9　➖ 0

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `either()`；`random()` | ✅ | 相同，而且跟著存檔可重現 | random.js:17 |
| `variables()`；`temporary()` | ✅ | `S`、`_名稱` | lang.js:83 |
| `visited()`；`hasVisited()` | 🟡 | `visited('甲')` 只收一個名字，SugarCube 可以一次給好幾個。多的會被默默忽略 | engine.js:410；實測 |
| `passage()`；`turns()` | 🟡 | `{$_passage}`、`{$_turn}` 讀得到，但沒寫進文件 | engine.js:10；實測 |
| `tags()` | 🟡 | `{o.passage.tags}` 只能看目前這一段 | docs/story.md |
| `previous()`；`lastVisited()`；`visitedTags()`；`time()` | ❌ | 沒有。`E.S._visits` 只記次數，不記順序 | 實測 |
| `memorize()`；`recall()`；`forget()` | ❌ | 沒有跨周目記憶。重新開始就全部歸零 | engine.js:158 |
| `randomFloat()` | ❌ | 只給整數 | random.js:18；實測 |
| `clone()` | 🟡 | 狀態是代理物件，瀏覽器內建的 `structuredClone($x)` 會丟錯。淺複本可用 `{...$x}` | 實測 |
| `importScripts()`；`importStyles()` | 🟡 | 打包時處理：`vendor/` 或 `import`。執行中不能從網址載入 | project.js:90、:144 |
| `setPageElement()` | ❌ | 不能把一個段落畫進指定的元素 | app.js:82-130 |
| `triggerEvent()` | 🟡 | `E.emit(名稱, 資料)`，沒寫進文件 | engine.js:123 |

## 5. 加在原生型別上的方法（49 個）

來源：docs/core/methods.md、src/extensions/

**為什麼這樣設計。** 遊戲作者天天在做「從牌堆抽一張」「洗牌」「從背包拿掉一個」。這些用原生 JavaScript 寫很囉嗦，所以直接加到陣列身上。

- **好在哪**：`$牌堆.pluck()` 一看就懂，而且用的是引擎的亂數。
- **壞在哪**：改了內建型別，會跟套件或未來的標準撞名（官方自己已經廢棄了 `Array.delete` 和 `Number.clamp`）。
- **對 Mise 的意思**：不必跟著改原生型別，做成函式就好：`shuffle($牌堆)`、`pluck($牌堆)`。重點不是方便而已：作者自己用 `Math.random` 寫洗牌，同一個存檔重跑會得到不同結果，`mise check` 找到的錯也難重現。

小計：✅ 16　🟡 0　❌ 30　➖ 3

### 陣列 29

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `concat`；`flat`；`flatMap`；`includes`；`pop`；`push`；`shift`；`unshift` | ✅ | 原生 JavaScript | 實測 |
| `first()`；`last()` | ✅ | `$a[0]`、`$a.at(-1)` | 實測 |
| `random()` | ✅ | `either($清單)` | random.js:25 |
| `shuffle`；`toShuffled`；`pluck`；`pluckMany`；`randomMany` | ❌ | 沒有。自己寫容易用到不能重現的 `Math.random` | 實測 |
| `pushUnique`；`unshiftUnique`；`concatUnique`；`toUnique` | ❌ | 沒有捷徑 | 實測 |
| `deleteAll`；`deleteAt`；`deleteFirst`；`deleteLast`；`deleteWith` | ❌ | 要自己寫 `splice` 或 `filter` | 實測 |
| `count`；`countWith`；`includesAll`；`includesAny` | ❌ | 要自己寫 `filter().length`、`every`、`some`。`has()` 只看一個值 | engine.js:403 |

### jQuery 7

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `ariaClick`；`ariaDisabled`；`ariaIsDisabled` | ➖ | 這是在補 `<a>` 當按鈕用的缺陷。Mise 用真正的 `<button>` | prose.js:198 |
| `jQuery.wiki`；`jQuery.wikiPassage`；`.wiki`；`.wikiPassage` | ❌ | **面板和元件裡沒辦法把一段劇本文字或一個段落畫出來**，只能自己拼 HTML | app.js:82-130 |

### 數字、正規式、序列化 4

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `Math.trunc` | ✅ | 原生 | — |
| `Math.clamp` | ❌ | 有規則的數值會自動收回上下限，但一般數字沒有函式 | 實測 |
| `RegExp.escape` | ❌ | 目標瀏覽器還沒有原生版本 | project.js:130 |
| `Serial.createReviver` | ❌ | 狀態不能放類別，所以也沒有還原的方法 | store.js:61 |

### 字串 9

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `first()`；`last()`；`includes()`；`String.format()` | ✅ | `$s[0]`、`$s.at(-1)`、`includes`、樣板字串 | 實測 |
| `count`；`includesAll`；`includesAny`；`toUpperFirst`；`toLocaleUpperFirst` | ❌ | 沒有。中文遊戲用不太到大小寫 | — |

## 6. 特殊段落、特殊標籤、特殊變數（46 個）

來源：docs/core/special-names.md

**為什麼這樣設計。** 用「取對名字」代替設定檔。建一個叫 `StoryMenu` 的段落，選單就出現；叫 `PassageFooter`，每頁底下就多一段。作者全程待在同一個編輯器裡。

- **好在哪**：完全不寫 JavaScript 就能改側欄、頁首頁尾，甚至用 `StoryInterface` 換掉整個版面。
- **壞在哪**：名字打錯就靜靜沒效果。`StorySettings` 這種保留但沒用的名字讓人困惑。
- **對 Mise 的意思**：這是目前「UI 自訂自由度」最大的一塊差距。Mise 要改側欄、頁首、頁尾，**全部要寫 JavaScript**。

小計：✅ 11　🟡 16　❌ 18　➖ 1

### 特殊段落 15

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `Start`；`StoryTitle` | ✅ | `start:`、`title:` | engine.js:82 |
| `StoryInit` | ✅ | `state`、`stats` 宣告起始值。要用程式決定起始值得用 `start` 事件（沒寫進文件）；`setup(E)` 裡改的狀態會在開始時被重設 | engine.js:158；實測 |
| `StoryInterface` | 🟡 | `layout.columns` 只能改三欄寬度。區域固定是左、中、右、浮層，不能換成自己的 HTML | app.js:48-60 |
| `StoryCaption` | 🟡 | `stats` 自動變成面板。自訂內容要用 JavaScript 寫 `panels` | status.js:17、app.js:144 |
| `StoryMenu`；`StoryBanner`；`StorySubtitle`；`StoryAuthor`；`StoryDisplayTitle` | ❌ | 沒有。整塊都要自己寫面板 | app.js:15 |
| `PassageHeader`；`PassageReady` | 🟡 | `on: { enter({ o }) { o.w('…') } }`。要寫 JavaScript，不能用劇本語法 | engine.js:235；實測 |
| `PassageFooter` | 🟡 | `turn:after` 裡 `o.w()`。每一步都會觸發，不是每一段一次 | engine.js:191；實測 |
| `PassageDone` | ❌ | 拿不到畫好之後的時機 | prose.js:28 |
| `StorySettings` | ➖ | SugarCube 自己也沒用，只是保留名字 | special-names.md |

### 特殊標籤 9

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `script`；`stylesheet` | ✅ | `game.js`、`style.css` | project.js:75-85 |
| `init` | 🟡 | 外掛的 `setup(E)`，沒寫進文件 | engine.js:120 |
| `Twine.image`；`Twine.audio` | ✅ | `assets/`，小於 12 MB 自動內嵌 | cli.js:22 |
| `Twine.video` | 🟡 | 檔案會打包，但沒有播放的寫法，自己寫 `<video>` 讀檔後會消失 | project.js:12；瀏覽器實測 |
| `Twine.vtt`（字幕） | ❌ | 沒有 | project.js:10 |
| `widget`；`nobr` | ❌ | 沒有 | 實測 |

### 特殊變數 22

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `State`；`Engine`；`Config`；`Macro` | ✅ | `S`、`E`、`game.js`、`directives` | engine.js:40-121 |
| `setup` | 🟡 | `helpers: { 名稱() {} }`，劇本裡用 `fn.名稱()`。文件只寫了 `fn`，沒寫要放在哪個欄位 | engine.js:116 |
| `$`；`jQuery` | 🟡 | 不內建。可以自己放進 `vendor/` | docs/plugins.md |
| `Passage`；`Story` | 🟡 | `E.passages` 是一般的 Map，沒寫進文件 | engine.js:119 |
| `Save`；`UI`；`settings` | 🟡 | `Mise.saves`、面板的 `open.saves()`、`settings.get()` 都在，都沒寫進文件 | index.js:75、app.js:86 |
| `Template` | 🟡 | `helpers` | engine.js:116 |
| `l10nStrings` | ❌ | `game.js` 收 `strings` 欄位，但**整個程式沒有任何地方讀它** | engine.js:85（全專案搜尋） |
| `_args`；`_contents` | ❌ | 沒有 widget，所以沒有 | — |
| `Dialog`；`Fullscreen`；`LoadScreen`；`Setting`；`SimpleAudio`；`UIBar` | ❌ | 沒有對應的物件 | app.js:82 |

## 7. JavaScript API（296 項）

來源：docs/api/*.md（不含已廢棄的）、src/markup/scripting.js

**為什麼這樣設計。** SugarCube 把引擎拆成二十個左右的全域物件，每個管一件事：`State` 管資料、`Story` 管段落、`Engine` 管翻頁、`Save` 管存檔、`Dialog` 管視窗。內建介面自己也用這些物件做，所以作者能做到的跟引擎一樣多。每個設定都有預設值，想改才改。

- **好在哪**：什麼都能從外面叫，能攔（`isAllowed`、`navigation.override`），能換（`Setting` 做出自己的設定頁）。一個物件一份文件，查得到。
- **壞在哪**：東西多、重複多（同一件事 macro 一套、API 一套）。改名留下很多廢棄項目：光 `Save` 就有 22 個。
- **對 Mise 的意思**：Mise 內部其實已經有不少（`E`、`Saves`、`settings`、面板 `api`），但**沒寫成文件，也沒有「攔」和「換」的位置**。其中一半只要寫文件、加測試就能從 🟡 變 ✅。

小計：✅ 29　🟡 77　❌ 185　➖ 5

### Config 28

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `passages.start`；`saves.id`；`saves.version` | ✅ | `start`、`id`、`version` | engine.js:82 |
| `cleanupWikifierOutput` | ✅ | 一律輸出 `<p>`。小毛病：HTML 區塊裡空一行，`<p>` 會跟外層標籤交錯 | lang.js:647；實測 |
| `enableOptionalDebugging` | ✅ | 嚴格檢查預設就開 | store.js:153 |
| `history.controls` | ✅ | `layout.hide: ['tools']` 或 `undo: 0` | app.js:34、:149 |
| `history.maxStates` | 🟡 | `undo: 50`，沒寫進文件 | engine.js:35 |
| `debug` | 🟡 | 只有 `mise dev` 有開發面板，打包版不能開 | app.js:165 |
| `navigation.override` | 🟡 | `turn:after` 裡 `o.goto()`。原本的目的段落會**先跑完一遍**（內文、扣數值都算數）才改道 | engine.js:191；實測 |
| `audio.pauseOnFadeToZero` | 🟡 | 換曲時淡出後會暫停。音量調到 0 不會 | audio.js:31 |
| `saves.maxSlotSaves`；`saves.maxAutoSaves` | 🟡 | `saves: { slots: 12, autos: 5 }`，沒寫進文件 | save.js:71、index.js:27 |
| `saves.metadata`；`saves.descriptions` | 🟡 | `saves.write(格, { 備註 })` 會存進去，但內建存檔畫面不顯示，自動存檔也沒得掛 | save.js:141；實測 |
| `saves.isAllowed` | ❌ | 不能禁止在戰鬥中存檔 | save.js:141-165 |
| `addVisitedLinkClass`；`passages.displayTitles`；`passages.nobr`；`passages.onProcess`；`passages.transitionOut` | ❌ | 沒有 | engine.js:82 |
| `macros.typeSkipKey`；`macros.typeVisitedPassages`；`audio.preloadMetadata`；`loadDelay` | ❌ | 沒有 | — |
| `ui.stowBarInitially` | ❌ | 側欄不能收合 | app.js:49 |
| `macros.maxLoopIterations` | ➖ | `@for` 只跑有限清單，不會無限迴圈。將來加 `@while` 時要一起加 | lang.js:308 |
| `history.disableDeltas` | ➖ | 內部儲存方式的開關 | store.js:447 |
| `ui.updateStoryElements` | ➖ | 效能開關。Mise 只更新有變的地方 | app.js:94 |

### Dialog 9

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `create`；`open`；`close`；`body`；`append`；`wiki`；`wikiPassage`；`empty`；`isOpen` | ❌ | 引擎裡有 `open(標題, 內容)`，但是私有的，外面叫不到 | dialogs.js:3 |

### Engine 13

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `play`；`restart` | ✅ | `o.goto()`、`@restart` | engine.js:252、builtins.js:55 |
| `backward` | 🟡 | 工具列有按鈕。程式要叫 `E.back()`，沒寫進文件 | engine.js:262 |
| `state`；`isIdle`；`isPlaying`；`isRendering` | 🟡 | 只有 `E.busy` 一個旗標，沒寫進文件 | engine.js:56 |
| `forward`；`go`；`goTo` | ❌ | 只能往回一步一步退，不能前進，不能跳到某一步 | engine.js:262-271 |
| `show`；`lastPlay`；`State`（列舉） | ❌ | 沒有 | 實測（列出全部方法） |

### Fullscreen 10

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `element`；`isEnabled`；`isFullscreen`；`request`；`exit`；`toggle`；`onChange`；`offChange`；`onError`；`offError` | ❌ | 沒有，設定裡也沒有全螢幕按鈕 | dialogs.js:127 |

### LoadScreen 2

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `lock`；`unlock` | ❌ | 沒有載入畫面 | index.js:16 |

### Macro 6

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `add` | 🟡 | `directives: { 名稱(o, 參數, 具名) {} }`。**不能帶內容，不能在行內用** | output.js:79；實測 |
| `delete` | ✅ | 同名設成 `false` 就是拿掉 | engine.js:110；實測 |
| `get`；`has` | 🟡 | `E.directives.get()`、`.has()`，沒寫進文件 | engine.js:103 |
| `tags.get`；`tags.has` | ❌ | 沒有子標籤的概念 | — |

### MacroContext 15

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `args`；`error`；`self` | ✅ | 第二、三個參數；`throw new Error()`；`this` 就是引擎 | output.js:79 |
| `output` | 🟡 | `o.w()` 只能寫字串，拿不到元素 | output.js:24 |
| `shadowHandler` | ➖ | 解決的是「之後才執行時變數已經換人」。Mise 用 `E.act()` 加閉包，沒有這個問題 | engine.js:258 |
| `args.full`；`args.raw`；`name`；`parent`；`parser`；`payload`；`wiki` | ❌ | 沒有。`payload`（內容）和 `wiki`（把字當劇本畫出來）最關鍵 | 實測 |
| `contextFilter`；`contextFind`；`contextSome` | ❌ | 指令不知道自己被誰包著 | — |

### Passage 5

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `name`；`tags` | ✅ | `o.passage.name`、`.tags` | lang.js:874 |
| `id`；`text`；`processText` | ❌ | 打包後沒有原文 | lang.js:874 |

### Save 40

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `browser.auto.save`；`browser.auto.load`；`browser.auto.delete`；`browser.slot.save`；`browser.slot.load`；`browser.slot.delete` | 🟡 | `saves.auto()`、`.write()`、`.read()`、`.remove()` 都能用，沒寫進文件 | save.js:141-177 |
| `browser.auto.size`；`browser.auto.entries`；`browser.auto.has`；`browser.slot.size`；`browser.slot.entries`；`browser.slot.has`；`browser.size`；`browser.newest` | 🟡 | 要自己拿 `await saves.list()` 來算 | save.js:179 |
| `browser.auto.get`；`browser.slot.get` | ❌ | 不能只看內容不讀檔 | save.js:168 |
| `browser.continue` | ❌ | **關掉分頁再回來會從頭開始**，要自己進存檔畫面找自動存檔 | index.js:44-63 |
| `browser.clear`；`browser.auto.clear`；`browser.slot.clear`；`browser.isEnabled`；`browser.auto.isEnabled`；`browser.slot.isEnabled` | ❌ | 沒有 | 實測 |
| `disk.save`；`disk.load`；`base64.save`；`base64.load` | 🟡 | `saves.export()`、`.import(文字)`。一次一份，內容是 JSON。沒寫進文件 | save.js:186 |
| `disk.export`；`disk.import`；`base64.export`；`base64.import` | ❌ | 不能把全部存檔打成一包帶走 | save.js:186 |
| `onLoad.add` | ✅ | `on: { load }`、`migrations` | engine.js:117 |
| `onLoad.delete` | 🟡 | `E.on()` 會回傳取消用的函式，沒寫進文件 | engine.js:123 |
| `onSave.add`；`onSave.delete` | 🟡 | `saved` 事件在存完之後才來，改不了內容 | save.js:147 |
| `onLoad.size`；`onLoad.clear`；`onSave.size`；`onSave.clear`；`Type`（列舉） | ❌ | 沒有 | — |

### Scripting 3（原始碼有，官方文件沒列）

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `evalJavaScript` | ✅ | 原生 | — |
| `evalTwineScript` | ❌ | 面板裡不能執行一小句 Mise 運算式。`compileNow` 只能編譯整個段落 | lang.js:880 |
| `desugar` | ➖ | 內部轉換步驟 | scripting.js |

### Setting 11

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `addToggle`；`addList`；`addRange`；`addHeader`；`addValue`；`reset` | ❌ | **作者不能加自己的設定**。設定畫面的欄位寫死 | dialogs.js:127-201、settings.js:1 |
| `load`；`save` | ✅ | 自動讀寫 | settings.js:17、:30 |
| `getValue`；`setValue`；`settings` 物件 | 🟡 | 面板的 `settings.get()`、`.set()`，沒寫進文件 | settings.js:23 |

### SimpleAudio 23

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `volume`；`stop`；`muteOnHidden`；`tracks.add`；`tracks.has` | 🟡 | 總音量在玩家設定；`@bgm stop`；切走分頁一定會停，不能關；`assets/` 自動登記 | audio.js:9、:67、builtins.js:91 |
| `load`；`loadWithScreen`；`unload`；`mute`；`select` | ❌ | 沒有 | audio.js |
| `tracks.clear`；`tracks.delete`；`tracks.get` | ❌ | 拿不到正在播的那一首 | audio.js:6 |
| `groups.add`；`groups.clear`；`groups.delete`；`groups.get`；`groups.has` | ❌ | 沒有群組 | audio.js |
| `lists.add`；`lists.clear`；`lists.delete`；`lists.get`；`lists.has` | ❌ | 沒有播放清單 | audio.js |

### AudioTrack 35

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `playWhenAllowed` | ✅ | 第一次點擊後自動開始 | audio.js:52 |
| `play`；`stop`；`volume`；`loop`；`fade`；`fadeIn`；`fadeOut` | 🟡 | 經由 `@bgm`。淡入淡出固定 0.9 秒，背景音樂一定循環，音效一定不循環 | audio.js:3、:40 |
| `pause`；`time`；`mute`；`remaining`；`duration`；`fadeStop`；`clone` | ❌ | 沒有 | audio.js |
| `load`；`unload`；`hasData`；`hasMetadata`；`hasNoData`；`hasSomeData`；`hasSource` | ❌ | 沒有 | audio.js |
| `isEnded`；`isFading`；`isFailed`；`isLoading`；`isPaused`；`isPlaying`；`isSeeking`；`isStopped`；`isUnavailable`；`isUnloaded` | ❌ | 沒有 | audio.js |
| `on`；`one`；`off` | ❌ | 沒有「播完」通知 | audio.js |

### AudioRunner 17（一次操作好幾首）

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `play`；`playWhenAllowed`；`pause`；`stop`；`load`；`unload`；`volume`；`mute`；`loop`；`time`；`fade`；`fadeIn`；`fadeOut`；`fadeStop`；`on`；`one`；`off` | ❌ | 沒有 | audio.js |

### AudioList 23（播放清單）

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `play`；`playWhenAllowed`；`pause`；`stop`；`skip`；`shuffle`；`loop`；`volume`；`mute`；`time`；`remaining`；`duration`；`load`；`unload`；`fade`；`fadeIn`；`fadeOut`；`fadeStop`；`isEnded`；`isFading`；`isPaused`；`isPlaying`；`isStopped` | ❌ | 沒有 | audio.js |

### State 30

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `variables`；`active`；`temporary`；`getVar`；`setVar`；`hasPlayed`；`prng.isEnabled` | ✅ | `S`、`_名稱`、`S[名稱]`、`visited()`；亂數預設就能重現 | engine.js:403 |
| `passage`；`turns`；`length`；`size`；`has`；`isEmpty` | 🟡 | `S._passage`、`S._turn`、`E.store.steps`、`S._visits`，都沒寫進文件 | engine.js:9 |
| `random`；`prng.init`；`prng.seed` | 🟡 | `E.roll()`、`E.start(種子)`、`S._rng`，沒寫進文件 | engine.js:158、:397 |
| `metadata.set`；`metadata.get`；`metadata.has`；`metadata.delete`；`metadata.clear`；`metadata.keys`；`metadata.entries`；`metadata.size` | ❌ | 沒有跨周目資料 | — |
| `current`；`top`；`bottom`；`index`；`peek`；`prng.pull` | ❌ | 歷史只存「改了什麼」，不能翻看以前的樣子 | store.js:447 |

### Story 9

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `id`；`name` | ✅ | `id`、`title` | engine.js:82 |
| `get`；`has`；`find`；`filter`；`add`；`delete` | 🟡 | `E.passages` 是 Map，操作得到（執行中加段落實測可用），沒寫進文件 | engine.js:119；實測 |
| `ifId` | ❌ | 沒有。上架到互動小說資料庫才用得到 | — |

### Template 5

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `add`；`get`；`has`；`delete`；`size` | 🟡 | `helpers` 變成 `fn`，是一般物件 | engine.js:116 |

### UI 5

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `update` | ✅ | 自動 | app.js:94 |
| `alert`；`saves`；`settings` | 🟡 | 面板的 `notify()`（角落小訊息，不是視窗）、`open.saves()`、`open.settings()`，沒寫進文件 | app.js:68、:137 |
| `restart` | 🟡 | 按鈕在存檔畫面裡，不能從外面開 | dialogs.js:61 |

### UIBar 7

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `stow`；`unstow`；`isStowed`；`show`；`hide`；`isHidden`；`destroy` | ❌ | 側欄固定。寬度不到 1024 時改成直排 | app.js:49、mise.css:216 |

## 8. 事件（18 個）

來源：docs/core/events.md

**為什麼這樣設計。** 一次翻頁拆成五個時間點：開始前、開始、內文畫好但還沒放上去、已經放上去、全部結束。每個點都給外掛一個插入的位置，並把**正要顯示的元素**交出去，外掛可以直接改。

- **好在哪**：不用改引擎就能做出翻譯、朗讀、特效、成就系統。
- **壞在哪**：順序細，新手常掛錯點。事件處理器出錯時，前面已經改掉的狀態不會還原。
- **對 Mise 的意思**：Mise 程式裡有 16 個事件，寫進文件的 9 個。跟「資料」有關的比 SugarCube 好（出錯會整步還原）。跟「畫面」有關的一個都沒有。

小計：✅ 2　🟡 5　❌ 10　➖ 1

### 翻頁 5

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `:passagestart`；`:passageend` | ✅ | `enter`、`turn:done` | engine.js:235 |
| `:passageinit`；`:passagerender`；`:passagedisplay` | 🟡 | `turn:before`、`turn:after` 時間點接近，但拿不到畫面元素 | engine.js:175-220 |

### 視窗 4

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `:dialogopening`；`:dialogopened`；`:dialogclosing`；`:dialogclosed` | ❌ | 沒有 | dialogs.js:3 |

### 聲音 3

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `:fading`；`:faded`；`:stopped` | ❌ | 沒有 | audio.js |

### 打字 3

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `:typingstart`；`:typingstop`；`:typingcomplete` | ❌ | 沒有 | text-fx.js:33 |

### 系統 3

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `:storyready`；`:enginerestart` | 🟡 | `setup(E)`、`start` 事件，都沒寫進文件 | engine.js:120、:163 |
| `:uiupdate` | ➖ | 畫面自動更新 | app.js:94 |

## 9. HTML 結構、CSS 與主題

來源：docs/core/html.md、docs/core/css.md、src/css/

**為什麼這樣設計。** 全部用固定的 ID（`#ui-bar`、`#story-caption`、`#passages`），再把**目前段落的名稱和標籤**寫到 `<html>`、`<body>` 和段落元素上。於是只寫 CSS 就能做到「夜晚的段落背景變黑」「地牢換字型」。

- **好在哪**：不寫程式也能換整套外觀。固定的 ID 讓別人的樣式表可以直接套。
- **壞在哪**：ID 的優先權太高，覆寫常要加 `!important`。版面改名就會弄壞所有舊樣式。
- **對 Mise 的意思**：Mise 用 CSS 變數、圖層、`m-` 開頭的類別，覆寫比 SugarCube 容易，手機版也做好了。但段落名稱和標籤**完全沒有出現在 HTML 上**，最常用的那一招做不到。

小計：✅ 13　🟡 13　❌ 22　➖ 0

### 結構

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| `#story`；`#passages`；`.passage` 元素 | ✅ | `.m-center`、`.m-log`、`.m-entry` | prose.js:28、app.js:49 |
| `#ui-dialog`；`#ui-dialog-titlebar`；`#ui-dialog-title`；`#ui-dialog-close`；`#ui-dialog-body`；`#ui-overlay` | 🟡 | `.m-dialog` 有樣式掛勾，只用在內建的存檔和設定 | dialogs.js:3 |
| `#ui-bar`；`#ui-bar-tray`；`#ui-bar-body` | 🟡 | 左右兩欄，不能收合 | app.js:49 |
| `#ui-bar-toggle` | ❌ | 沒有收合按鈕 | app.js:25 |
| `#ui-bar-history`；`#history-backward` | ✅ | 工具列「回上一步」 | app.js:35 |
| `#history-jumpto`；`#history-forward` | ❌ | 沒有 | app.js:25 |
| `#title`；`#story-title`；`#story-banner`；`#story-subtitle`；`#story-title-separator`；`#story-author` | ❌ | 畫面上沒有遊戲標題的位置，只有分頁名稱 | app.js:15、index.js:76 |
| `#story-caption` | 🟡 | 數值面板 | status.js:17 |
| `#menu`；`#menu-core`；`#menu-item-saves`；`#menu-item-settings` | ✅ | 工具列 | app.js:41 |
| `#menu-item-restart` | 🟡 | 藏在存檔畫面裡 | dialogs.js:61 |
| `#menu-story`；`#menu-item-continue` | ❌ | 沒有 | app.js:25 |
| `#init-screen` | ❌ | 沒有載入畫面 | index.js:16 |

### 掛勾

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 段落名稱變成 ID；被 include 的段落名稱變成類別 | ❌ | `.m-entry` 上沒有任何段落資訊 | prose.js:28；瀏覽器實測 |
| 段落標籤變成 `data-tags`；段落標籤變成類別（段落、`<body>`、`<html>`） | ❌ | 同上，`<html>` 和 `<body>` 都是空的 | prose.js:28；瀏覽器實測 |
| `.link-internal`；`.link-disabled` | 🟡 | `.m-link`、`:disabled` | prose.js:40 |
| `.link-external`；`.link-broken`；`.link-visited` | ❌ | 沒有 | output.js:48 |
| 每個 macro 自己的類別 | ✅ | `.m-choice`、`.m-live`、`.m-fx`、`.m-after` 等 | mise.css |

### 外觀

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 進場動畫 | ✅ | `m-in` | mise.css:113 |
| 離場動畫 `.passage-out` | ❌ | 舊段落直接拿掉 | prose.js:21 |
| 內建圖示字型 | ❌ | 沒有 | mise.css |
| 主題切換（官方範例：`Setting.addList` 加 `<html>` 類別） | ❌ | 只有深色。能改 CSS 變數，但沒有給玩家切換的地方 | mise.css:32-47 |
| 多個樣式表；指定順序 | ✅ | `style.css` 裡 `@import`，圖層固定順序 | project.js:82、mise.css:5 |

## 10. 測試模式與除錯

來源：docs/guides/guide-test-mode.md、src/debugbar.js、src/lib/debugview.js

**為什麼這樣設計。** 作者在 Twine 裡按「測試」就能玩，不會開瀏覽器的開發工具。所以把除錯工具做進頁面：每個 macro 外面包一層看得到原始碼的框，底下一條工具列可以盯變數、跳回任何一步。錯誤直接顯示在**出錯的位置**，附上那段原始碼。

- **好在哪**：看畫面就知道哪一行出錯。能跳回第 12 步重試。
- **壞在哪**：包框會弄壞版面。只能發現自己走到的錯。沒有自動測試，SugarCube 專案本身也沒有測試檔。
- **對 Mise 的意思**：這一類 Mise 整體比較強（自動亂走、改檔即時更新、可直接改狀態）。缺的是「跳回第幾步」和「錯在畫面上哪裡」。

小計：✅ 4　🟡 2　❌ 3　➖ 0

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 變數監看；監看全部變數 | ✅ | 開發面板列出所有狀態，還能直接改 | dev.js:23-40 |
| 播放指定段落 | ✅ | 開發面板下拉選單 | dev.js:7 |
| 跳到歷史任一步 | ❌ | 只有「回上一步」 | dev.js |
| 除錯框：顯示每個 macro、連結、圖片的原始碼；開關除錯框 | ❌ | 沒有 | dev.js |
| 錯誤顯示在出錯的位置，可展開看原始碼 | 🟡 | 角落通知，寫明檔名、行號、段落名 | app.js:132 |
| 從某個段落開始測試 | 🟡 | 開機後再跳過去，不能一開始就在那裡 | dev.js:9 |
| 由編譯器自動開啟測試模式（Tweego `-t`、Twine「測試」） | ✅ | `mise dev` | dev.js（tools） |

## 11. 在地化

來源：docs/guides/guide-localization.md、src/l10n/、locale/

**為什麼這樣設計。** 介面上每一句話都放在 `l10nStrings` 這張表裡，共 73 句。換語言就是用另一份檔案蓋掉這張表。句子裡可以引用別的句子（`{textIdentity}`），所以「遊戲」改成「故事」只要改一個地方。

- **好在哪**：翻譯的人不用碰程式。作者也能拿它改按鈕上的字，例如把「存檔」改成「寫日記」。
- **壞在哪**：沒有單複數、沒有依玩家語言自動切換。改版多了新句子，舊翻譯檔就缺句。13 份舊語言檔因此過期（locale/outdated）。
- **對 Mise 的意思**：Mise 的介面文字全部寫死在程式裡，而且只有繁體中文。`game.js` 收 `strings` 欄位卻沒有用到，是個半成品。

小計：✅ 1　🟡 0　❌ 5　➖ 0

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 介面字串表（73 句）；句子互相引用 | ❌ | 字寫死在 `dialogs.js`、`app.js`、`engine.js`。`strings` 欄位沒有任何程式讀它 | engine.js:85、dialogs.js:6、app.js:35 |
| 現成的語言包（6 種有維護、13 種過期） | ❌ | 只有繁體中文 | — |
| 日期格式跟著語言 | ❌ | 寫死 `zh-TW` | dialogs.js:59 |
| 網頁語言屬性 `lang` | ✅ | `mise.json` 的 `lang` | project.js:157 |
| 錯誤與警告訊息可翻譯 | ❌ | 寫死中文 | engine.js、store.js、save.js |

## 12. 可以放進狀態的資料

來源：docs/guides/guide-non-generic-object-types.md、src/util/clone.js、src/lib/serial.js

**為什麼這樣設計。** 每一步都要複製整份狀態，還要能寫進存檔再讀回來。所以 SugarCube 替每一種內建型別寫了複製和還原的方法，並讓作者的類別自己提供 `.clone()` 和 `.toJSON()`。

- **好在哪**：會寫程式的人可以放 `new Player()`，讀檔後方法還在。
- **壞在哪**：還原靠 `eval`（src/lib/serial.js:96），所以**別人給的存檔能執行程式**。類別改版後舊存檔容易壞。
- **對 Mise 的意思**：Mise 只收純資料，換到了安全和快速。但可以不走 `eval`：讓作者在 `game.js` 登記類別，存檔只記「類別名＋資料」。這樣兩邊的好處都有。

小計：✅ 6　🟡 1　❌ 8　➖ 1

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 布林；有限數字；字串；`null`；陣列；一般物件 | ✅ | 相同 | store.js:46 |
| `undefined` | 🟡 | 可以放，但陣列裡的會變成 `null`，欄位匯出成 JSON 後會消失 | 實測 |
| `NaN`；`Infinity` | ❌ | 直接報錯。擋 `NaN` 是好事；`Infinity`（無限次數）是合理用途 | store.js:50；實測 |
| `Date`；`Map`；`Set` | ❌ | 報錯「不能放 Map 的實體」。連 `_暫存` 變數也不行 | store.js:61；實測 |
| 函式；正規式 | ❌ | 報錯 | store.js:53；實測 |
| 自訂類別（`clone`／`toJSON`） | ❌ | 報錯 | store.js:61；實測 |
| 互相繞圈的參照 | ➖ | 兩邊都不支援 | store.js:46 |

## 13. 素材、檔案格式、編譯器

來源：docs/guides/guide-media-passages.md、guide-installation.md、template/

**為什麼這樣設計。** SugarCube 是「故事格式」：一包可以塞進任何 Twine 編譯器的執行檔。它自己不讀檔案，只讀編譯器放進網頁的 `<tw-storydata>`。媒體可以先轉成文字存成段落，這樣整個遊戲就是一個 HTML 檔。

- **好在哪**：編輯器、命令列工具、編輯器外掛都由社群提供。作者不用裝任何東西就能開始。
- **壞在哪**：沒有自己的打包流程。素材要手動處理，拼錯檔名只能靠玩。
- **對 Mise 的意思**：Mise 有自己的打包工具，素材、npm 套件、TypeScript、JSON 都吃，這邊其實比 SugarCube 寬。缺的是**讀別人的格式**（Twee、Twine 匯出檔）和表格類資料。

小計：✅ 5　🟡 3　❌ 6　➖ 0

### 素材

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| 圖片（png、jpg、webp、gif、avif、svg）；字型 | ✅ | `assets/` 或 `import` | project.js:10、:79 |
| 聲音（mp3、ogg、wav、m4a） | ✅ | 相同 | project.js:10 |
| 聲音（weba、flac、opus、aac） | 🟡 | 能打包，但型別會標成一般檔案，部分瀏覽器可能不播（推測，沒實測） | project.js:15 |
| 影片（mp4、webm） | 🟡 | 能打包，但沒有播放寫法 | project.js:12 |
| 字幕（vtt） | ❌ | 沒有 | project.js:10 |
| 單一 HTML 內含所有素材 | ✅ | 預設就是 | cli.js:42 |
| 用網址引用外部素材 | ✅ | 相同 | images.js:40 |

### 格式與編譯器

| SugarCube | 狀態 | Mise 現況 | 證據 |
|---|:-:|---|---|
| Twee 3（`.twee`、`.tw`） | ❌ | 放進 `story/` 會被**默默忽略**，沒有提示 | project.js:39；實測 |
| Twine 2 故事檔（`<tw-storydata>`）；Twine 1 故事檔 | ❌ | 不能匯入 | project.js:39 |
| Twine 圖形編輯器；Tweego | ❌ | 只有文字檔 | docs/sugarcube.md |
| TypeScript 型別 | 🟡 | `game.js` 可以 `import` `.ts`，但引擎沒有型別檔，編輯器不會提示欄位 | 實測；src/ 沒有 .d.ts |

## 真正該補的 25 項

依重要性排。前 12 項直接對應使用者說的三個缺口：UI 自訂自由度、能吃的檔案類型、寬容與格式寬廣度。

難度只看改動範圍：小＝一兩個檔案；中＝新增一個模組並接上語法；大＝要動編譯器或核心資料結構。

表中檔案省略 `Mise/`。每一項都要連同 `docs/` 和 `test/` 一起交，不另外列。

### 1. 內文裡的影片、輸入框、SVG 讀檔後要還在；圖片直接寫檔名

- **對應**：HTML 標籤、`[img[…]]`、`data-passage` 媒體、`Twine.video`
- **為什麼排第一**：這是會弄丟內容的錯，不是缺功能。而且後面好幾項都要靠它
- **建議寫法**

```
<img src="廚房.png" alt="廚房">
<video src="開場.mp4" controls></video>
```

- **做法**：紀錄裡只存檔名，畫到畫面時才換成真正的網址。自己存的檔不清洗，只清洗從檔案匯入的存檔。白名單補 `video` `audio` `source` `track` `picture`
- **要動**：`src/core/save.js`、`src/core/sanitize.js`、`src/index.js`、`src/view/prose.js`、`tools/check.js`
- **難度**：中
- **驗收**：放一張圖、一段影片、一個 `<input>`、一個 `<svg>`。重新整理、存讀檔、匯出匯入之後，元素數量不變。單檔與素材分開兩種打包都看得到圖。原本擋惡意存檔的測試全部照過。缺圖時 `mise check` 指到行號

### 2. 輸入元件，直接綁變數

- **對應**：`textbox` `textarea` `numberbox` `checkbox` `radiobutton` `listbox` `cycle` `option` `optionsfrom`
- **建議寫法**

```
你叫什麼名字？{input $名字 placeholder="兩個字以上"}
{check $帶傘} 帶傘
{radio $職業 "廚師"} 廚師　{radio $職業 "水手"} 水手
{select $房間 of $空房}　{cycle $心情 "開心" "普通" "難過"}
賭多少？{number $賭注 min=1 max={$金錢}}
```

- **做法**：用現有的掛載機制做，佔位存在紀錄裡，讀檔後自己復活。寫入走 `E.act`，才能回上一步
- **要動**：`src/core/lang.js`、新增 `src/view/inputs.js`、`src/view/prose.js`、`src/style/mise.css`、`tools/check.js`
- **難度**：中
- **驗收**：SugarCube 文件裡這七個 macro 的範例都能改寫並運作。能綁 `$人.顏.名字`、`$清單[0]`。回上一步會還原。數字鍵選選項時，輸入框裡打數字不會誤觸。`mise check` 亂走時會隨機填值

### 3. 整頁版面可以自己寫

- **對應**：`StoryInterface`、`data-passage`、`UIBar`、`Config.ui.stowBarInitially`
- **建議寫法**（專案裡放 `layout.html`）

```html
<header data-panel="標題"></header>
<nav data-panel="tools" data-collapse="800"></nav>
<main data-panel="log choices"></main>
<footer data-story="頁尾"></footer>
```

- **做法**：有 `layout.html` 就用它取代四個固定區域。`data-panel` 放面板，`data-story` 放段落。面板的 `region` 可以填自訂名稱。`data-collapse` 可收合
- **要動**：`src/view/app.js`、`tools/project.js`、`tools/check.js`、`src/style/mise.css`
- **難度**：中
- **驗收**：做三個版面範例：單欄小說、上圖下文的視覺小說、手機聊天。三個都不寫 JavaScript。漏放 `log` 或 `choices` 時，`mise check` 會說

### 4. 用劇本語法寫側欄、選單、頁首、頁尾

- **對應**：`StoryCaption` `StoryMenu` `StoryBanner` `StorySubtitle` `StoryAuthor` `PassageHeader` `PassageFooter` `jQuery.wiki` `wikiPassage` `setPageElement`
- **建議寫法**

```
:: 頁首 [每段之前]
{if clock.between('19:00','05:00')}夜深了。{/if}

:: 背包欄 [面板 left 20]
**背包**　{$包包.length} 件
[[整理->整理背包]]
```

JavaScript 裡也能畫：`api.render(元素, '**粗體** {$體力}')`、`api.renderPassage(元素, '背包欄')`

- **做法**：面板型段落整塊當成 `@live`，數值一變就更新
- **要動**：`src/core/engine.js`、`src/core/lang.js`、`src/view/app.js`、`src/view/prose.js`
- **難度**：中
- **驗收**：不寫 JavaScript 做出有標題、作者、選單、數值的側欄。改數值時側欄立刻更新，輸入框不會失去焦點

### 5. 劇本裡自己做元件；指令能帶內容、能放行內

- **對應**：`<<widget>>`、`container`、`_args`、`_contents`、`MacroContext.payload`、`Macro.tags`
- **建議寫法**

```
:: 卡片 [元件 _名字 _價錢=10]
<div class="card">**{_名字}**　{_價錢} 元
{內容}</div>

:: 市場
@卡片 "鮮魚" 價錢=35
今天早上剛到。
@end
一條只要 {@價格 "鮮魚"}。
```

`game.js` 的指令多一個參數：`卡片(o, 參數, 具名, 內容) { 內容(); }`

- **要動**：`src/core/lang.js`、`src/core/output.js`、`src/core/engine.js`、`tools/check.js`
- **難度**：大
- **驗收**：元件裡可以再用元件、選項、`@if`。元件的 `_變數` 不會改到外面。沒給必填參數時報行號。舊的指令一個字都不用改

### 6. 連結補齊

- **對應**：`[[A|B]]`、`[[B<-A]]`、設定式、外部網址、圖片連結、`data-setter`、`link` 與 `button` 放在內文
- **建議寫法**

```
[[走進去|大廳]]　[[大廳<-走進去]]
[[買一條->市場][$金錢 -= 35]]
[[官方網站->https://example.com]]
[[<img src="門.png">->大廳]]
```

- **要動**：`src/core/lang.js`、`src/core/output.js`、`src/view/prose.js`
- **難度**：中
- **驗收**：官方文件「Link」「Image」兩節的每一種形式都有對應測試。設定式在**點下去**時才執行，也能回上一步。外部網址開新分頁，`mise check` 不誤報

### 7. 文字排版短寫法

- **對應**：標題、清單、編號、引用、分隔線、表格、程式碼、底線、刪除線、上下標、`@@樣式@@`、`"""原樣"""`、`\` 接續、`/* */`、`<<nobr>>`
- **建議寫法**：以多數人會的 Markdown 為主

```
# 標題
- 項目　　　1. 編號
> 引用
| 品項 | 價錢 |
---
~~刪除~~　__底線__　`原樣 {$x}`　@@.警告;小心@@
/* 不會印出來 */
```

- **注意**：行首 `* ` 已經是選項，清單一律用 `- `
- **要動**：`src/core/lang.js`、`src/style/mise.css`
- **難度**：中
- **驗收**：官方文件「Markup」16 節逐節對照，每節一個測試。示範遊戲重新打包後，畫面文字和改之前一模一樣

### 8. 寬容：英文運算子、免宣告變數、看懂舊寫法並提示

- **對應**：14 個英文運算子、裸寫 `$變數`、未宣告變數
- **建議寫法**

```
@if $體力 gte 20 and not $受傷
@set $金錢 to 40
```

`game.js`：`tolerant: true`。沒宣告的變數當場建立，裸寫 `$名字` 也會印出

- **做法**：運算子一律接受，不用開關。看到 `<<set …>>`、`[[A|B]]`、`''粗''`、`!標題` 時，`mise check` 說明對應的 Mise 寫法
- **要動**：`src/core/lang.js`、`src/core/store.js`、`src/core/engine.js`、`tools/check.js`
- **難度**：小
- **驗收**：字串和屬性名裡的 `is`、`to` 不會被換掉。`tolerant` 關著時，打錯變數名照樣報錯。貼一段 SugarCube 劇本，每一行舊寫法都有提示

### 9. 更多檔案類型

- **對應**：`cacheaudio` 多格式、`Twine.vtt`、`importScripts`、`importStyles`、媒體段落
- **建議寫法**

```
data/物品.csv　data/對話.yaml　data/說明.md　→　劇本裡 {data.物品[0].名稱}
story/ 收 .mise .md .twee
```

- **做法**：全部在打包時轉成 JSON，執行期維持零相依。補 `vtt` `weba` `opus` `flac` `aac` `ogv` 的型別。認不得的檔案要說出來，不要默默忽略
- **要動**：`tools/project.js`、`tools/check.js`、`tools/dev.js`、`src/core/engine.js`
- **難度**：中
- **驗收**：每種副檔名一個測試檔。改 CSV 後開發版自動更新。格式錯時指到檔名和行號

### 10. 段落名稱和標籤出現在 HTML 上；連結狀態；主題

- **對應**：段落與標籤轉 ID／類別、`data-tags`、`link-visited` `link-external` `link-broken`、`Config.passages.transitionOut`、主題切換
- **建議寫法**

```css
[data-tags~="夜"] { --m-bg: #05080c; }
[data-passage="地牢"] .m-choice { font-family: monospace; }
.m-link.is-visited { opacity: .6; }
:root[data-theme="light"] { … }
```

- **要動**：`src/view/prose.js`、`src/view/app.js`、`src/core/output.js`、`src/style/mise.css`、`src/view/settings.js`
- **難度**：小
- **驗收**：不寫 JavaScript 做到「夜晚段落變暗」。內建深色、淺色兩套，玩家能切換。離場動畫可以用 CSS 指定

### 11. 自己開視窗

- **對應**：`Dialog` 九個方法、`UI.alert`、四個 `:dialog…` 事件
- **建議寫法**：`@dialog 背包 "隨身物品"`；JavaScript 用 `api.dialog({ title, passage: '背包', onClose })`
- **要動**：`src/view/dialogs.js`、`src/view/app.js`、`src/core/builtins.js`
- **難度**：小
- **驗收**：視窗裡的連結、輸入框、即時數值都能用。按 Esc 可關。關掉後焦點回到原處

### 12. 作者自訂設定

- **對應**：`Setting` 全部、`settings` 物件
- **建議寫法**

```js
settings: {
  難度:   { type: 'list', label: '難度', options: ['簡單', '普通'], default: '普通' },
  成人內容: { type: 'toggle', label: '顯示成人內容' },
  字距:   { type: 'range', min: 0, max: 5, onChange: (v, api) => {} },
},
```

劇本裡用 `{if settings.難度 === '簡單'}`

- **要動**：`src/view/settings.js`、`src/view/dialogs.js`、`src/core/engine.js`、`src/core/lang.js`
- **難度**：小
- **驗收**：官方文件的 `addToggle`、`addList`、`addRange` 範例都做得出來。內建欄位能藏、能排序。有「全部還原」

### 13. 原地替換、追加、移除

- **對應**：`replace` `append` `prepend` `remove` `copy` `addclass` `removeclass` `toggleclass` `linkreplace` `linkappend` `linkprepend`
- **建議寫法**

```
我喜歡 {slot 蛋}綠色的蛋{/slot}。
+ 換一個
  @replace 蛋
  鬆餅
  @end
牆上有一張{more 紙條}紙條，寫著「快走」{/more}。
```

- **做法**：改的是紀錄裡的那一塊，不是只改畫面，所以重新整理後還在
- **要動**：`src/core/lang.js`、`src/core/output.js`、`src/core/engine.js`、`src/view/prose.js`
- **難度**：中
- **驗收**：替換後重新整理、回上一步、存讀檔都正確。`{more}` 點過就不能再點

### 14. 真正的計時，加上打字機選項

- **對應**：`timed` `next` `repeat` `stop` `type`、三個 `:typing…` 事件、`typeSkipKey` `typeVisitedPassages`
- **建議寫法**

```
@timed 4s
  @set $選擇 = '沉默'
@next 3s
  -> 他走了
@end

@repeat 1s
  @set $倒數 -= 1
  @if $倒數 <= 0
    @stop
  @end
@end

{type 30ms start=1s}走廊盡頭有聲音。{/type}
```

- **注意**：現有的 `@after` 只延後顯示，內容立刻執行。要寫進文件，或改名成 `@show`
- **要動**：`src/core/lang.js`、`src/core/engine.js`、新增 `src/view/timers.js`、`src/view/text-fx.js`、`tools/check.js`
- **難度**：中
- **驗收**：離開段落計時就停。讀檔後從頭計時。每次觸發算一步。關掉動態時打字機直接顯示全文。`mise check` 用假時鐘跑完所有計時

### 15. 存檔：繼續、說明、條件、整包帶走

- **對應**：`browser.continue`、`saves.isAllowed`、`descriptions`、`metadata`、`disk.export/import`、`base64`、`onSave`、`clear`
- **建議寫法**

```js
saves: {
  slots: 12, autos: 5,
  allow: (S, 種類) => 種類 === 'auto' || !S.戰鬥中,
  note:  (S) => `${S.名字}　金錢 ${S.金錢}`,
},
on: { saving({ save }) { save.版本名 = '第二章'; } },
```

- **要動**：`src/core/save.js`、`src/view/dialogs.js`、`src/index.js`
- **難度**：中
- **驗收**：關掉分頁再開，第一眼就有「繼續」。不准存檔時按鈕變灰並說原因。整包匯出後在另一個瀏覽器匯入，格數和內容相同

### 16. 記得走過的路

- **對應**：`previous` `lastVisited` `visitedTags` `hasVisited`、`visited` 多個名字、`<<return>>` `<<back>>`、`tags()` `turns()` `time()`、`Engine.forward/goTo`、歷史跳轉、除錯列的回合選單
- **建議寫法**：`{if previous() === '市場'}`、`lastVisited('廚房') > 5`、`visitedTags('夜')`、`+ 返回 -> {previous()}`
- **做法**：狀態裡加一份短的路徑紀錄。「往前一步」和開發面板的「跳到第幾步」一起做
- **要動**：`src/core/engine.js`、`src/core/store.js`、`src/core/lang.js`、`src/view/app.js`、`src/view/dev.js`
- **難度**：中
- **驗收**：官方文件這幾個函式的範例都有對應測試。回上一步後再往前，狀態完全相同

### 17. 跨周目記憶

- **對應**：`memorize` `recall` `forget`、`State.metadata` 八個方法
- **建議寫法**：`@js remember('看過結局甲', true)`、`{if recall('看過結局甲')}新的選項{/if}`
- **要動**：`src/core/engine.js`、`src/core/lang.js`、`src/index.js`、`src/view/dialogs.js`
- **難度**：小
- **驗收**：重新開始、讀舊檔、回上一步都不會動到它。設定裡能清除

### 18. 流程控制補齊

- **對應**：`switch` `case` `default`、條件式 `for`、`break` `continue`、`maxLoopIterations`
- **建議寫法**

```
@switch $髮色
@case '紅' '赭'
  火一樣的頭髮。
@default
  看不清楚。
@end
@while $體力 > 0
  @if $逃掉
    @break
  @end
@end
```

- **要動**：`src/core/lang.js`
- **難度**：小
- **驗收**：`@while` 超過 1000 圈會停下來報行號。`@case` 重複的值在編譯時警告

### 19. 聲音

- **對應**：九個聲音 macro、`SimpleAudio`、`AudioTrack`、`AudioRunner`、`AudioList`、三個聲音事件
- **建議寫法**

```
@audio 海浪 play loop fade=3s volume=0.4
@audio :環境 pause
@playlist 旅店 play shuffle
```

```js
audio: {
  tracks: { 海浪: ['sea.ogg', 'sea.mp3'] },
  groups: { 環境: ['海浪', '雨'] },
  lists:  { 旅店: ['爐火', '夜班'] },
},
```

- **做法**：`@bgm` `@ambient` `@sfx` 保留，改成底下這套的捷徑
- **要動**：`src/view/audio.js`、`src/core/builtins.js`、`src/core/engine.js`、`tools/check.js`
- **難度**：大
- **驗收**：`<<audio>>` 的 16 個動作都有對應。讀檔後正在播的曲子、清單位置都接得回來。有靜音按鈕

### 20. 把已經有的能力寫成文件，並附型別檔

- **對應**：這份盤點裡有 54 項 🟡 只差一句文件
- **內容**：`clock` `undo` `strict` `autosave` `flow` `groups` `saves` `helpers` `setup` `textFx` `actors` `probes`；`Mise.saves` 全部方法；面板 `api` 全部成員；`start` 等 7 個事件；`{$_passage}` `{$_turn}`
- **要動**：`docs/game.md`、`docs/plugins.md`、新增 `docs/api.md`、新增 `src/index.d.ts`、`package.json`
- **難度**：小
- **驗收**：寫一支測試，把 `#install` 認得的欄位、面板 `api` 的成員、`emit` 的事件逐一跟文件比對，少一個就失敗。編輯器打 `defineGame({` 會提示欄位

### 21. 介面文字可以換

- **對應**：`l10nStrings` 73 句、語言包、日期格式
- **建議寫法**：`game.js` 寫 `strings: { 存檔: '寫日記', 回上一步: '反悔' }`；`mise.json` 寫 `"lang": "en"`
- **做法**：寫死的字全部搬到 `src/strings/zh-Hant.js`。先附繁中、簡中、英文
- **要動**：`src/view/dialogs.js`、`src/view/app.js`、`src/view/status.js`、`src/core/engine.js`、`src/core/store.js`、`src/core/save.js`
- **難度**：中
- **驗收**：掃描原始碼，畫面用的字串不再有寫死的中文。切成英文後走一遍示範遊戲，介面沒有漏字

### 22. 匯入 Twee 3 與 Twine 遊戲

- **對應**：`<tw-storydata>`、Twee 3、Tweego 與 Twine 的使用者
- **建議寫法**：`mise import 遊戲.html`、`mise import story.twee`
- **做法**：先轉「有把握的」：段落、標籤、連結、`set` `if` `for` `print`、排版。其他 macro 保留原文，並列一張待辦表
- **要動**：新增 `tools/import.js`、`tools/cli.js`、`tools/project.js`
- **難度**：大
- **前置**：第 5 到 8、13、18 項做完，轉換率才會高
- **驗收**：用自己寫的一份 30 段測試故事，連結和條件全部轉對。沒轉成的每一處都有檔名行號

### 23. 狀態可以放更多種資料

- **對應**：`Map` `Set` `Date` `Infinity`、自訂類別、`Serial.createReviver`、`clone()`
- **建議寫法**

```js
classes: { 玩家: class { constructor(data) { Object.assign(this, data); } get 倒下() { return this.體力 <= 0; } } },
state: { 主角: { $class: '玩家', 體力: 30 } },
```

- **做法**：存檔只記類別名稱和資料，還原時查 `game.js` 登記的類別。不用 `eval`
- **要動**：`src/core/store.js`、`src/core/save.js`、`src/core/sanitize.js`
- **難度**：大
- **驗收**：`Map` 的增刪能回上一步。存檔裡寫沒登記的類別會被拒絕，不會執行任何東西。現有 135 個測試照過，耗時不超過現在的 1.2 倍

### 24. 遊戲常用的小函式

- **對應**：陣列和字串方法裡的 18＋5 項、`randomFloat` `Math.clamp` `time()` `clone()`
- **建議寫法**：`shuffle($牌堆)`、`pluck($牌堆)`、`pick($牌堆, 3)`、`count($包包, '魚')`、`removeOne($包包, '魚')`、`clamp($x, 0, 10)`、`randomFloat(1)`、`copy($人)`
- **要動**：`src/core/random.js`、`src/core/engine.js`、`src/core/lang.js`
- **難度**：小
- **驗收**：全部走種子亂數，同一個存檔重跑結果相同。都能回上一步

### 25. 載入畫面、全螢幕、畫好之後的事件、除錯定位

- **對應**：`LoadScreen` `Fullscreen` `waitforaudio` `<<done>>` `PassageDone` `:passagedisplay` `:passagerender`、除錯框、`Config.debug`
- **建議寫法**

```js
preload: ['scene/*.png', 'bgm/旅店.ogg'],
on: { shown({ el, passage }, E) { /* el 是剛畫好的元素 */ } },
```

設定裡加「全螢幕」開關。開發版的錯誤除了通知，也標在出錯的那一行文字上，點了看劇本原文

- **要動**：`src/index.js`、`src/view/app.js`、`src/view/prose.js`、`src/view/dev.js`、`src/view/images.js`
- **難度**：中
- **驗收**：斷線時載入畫面不會卡死，會列出載不到的檔案。`shown` 每段只來一次，讀檔後也會來

### 建議分批

| 批次 | 項目 | 做完之後 |
|---|---|---|
| 一：不掉東西、看得懂 | 1、6、7、8、20 | 內文寫法對齊，舊作者看得懂錯誤訊息 |
| 二：介面自由 | 2、3、4、10、11、12 | 不寫 JavaScript 也能做出自己的介面 |
| 三：動態與擴充 | 5、13、14、16、17、18、24 | 大多數 macro 有對應 |
| 四：體量 | 9、15、19、21、22、23、25 | 可以談「對標」 |

## 沒能驗證的事

- **瀏覽器只測了 Chromium 無頭版**，而且關掉了 IndexedDB（單行程模式下打不開），存檔走的是 localStorage。讀檔後元素消失的結果跟儲存位置無關，因為清洗發生在 `apply()`。Safari、Firefox、手機沒測。
- **SugarCube 沒有實際執行**，全部來自原始碼與官方文件。
- **聲音沒有實際播放**，只讀了 `audio.js`。`weba` `flac` `opus` 能不能播是推測。
- **「約」的數字是人工數的**：Mise 的 API 成員、解析規則、寫進文件的數量。
- **難度是讀程式後的判斷**，沒有試做。
- 沒有讀社群的 macro 合集，也沒有查實際遊戲最常用哪些功能，所以重要性是依使用者說的三個缺口和功能依賴關係排的。
