# 跟 SugarCube 差在哪

以下是讀 SugarCube 2.38.0-alpha.10（commit `ba17b12`）原始碼的結果，不是照文件或印象寫的。

| | SugarCube | Kitan |
|---|---|---|
| 翻頁 | 把全部變數深拷貝兩次，預設留 40 份 | 只記這一步改了哪些欄位 |
| 內文 | 每次顯示都重新解析原始文字，運算式每次 `eval` | 打包時編譯好，執行時就是 JavaScript |
| 畫面 | 段落元素每次銷毀重建，掛在裡面的元件跟著消失 | 面板常駐，只更新變動的地方 |
| 數值顯示 | `StoryCaption` 要翻頁或手動更新才會變 | 狀態一改，用到的地方就更新 |
| 側欄 | `StoryCaption` 一段，按鈕按了不能退回來 | 標 `[面板]` 的段落要幾塊有幾塊，按鈕算一步，能退能存 |
| 視窗 | `Dialog` 用 JavaScript 開，重新整理就關掉 | `@dialog 段落`，選項算一步，存檔和讀檔後還開著 |
| 版面 | 預設是左側欄加內文；用 `StoryInterface` 可以整頁換成自己的 HTML，全遊戲一種 | `layouts/` 放幾個 HTML 就有幾種版面，玩到一半可以換，會跟著存檔 |
| 圖片和影片 | 要自己處理路徑，做成單檔時要先轉成文字 | 直接寫檔名，打包時處理好；打錯檔名會指出行號 |
| 立繪、場景、NPC | 沒有，要自己寫 | 內建單人立繪、多角色舞台（`@show`／`@hide`／說話變亮）、可點場景熱區（`@click`）與 NPC 排程 |
| 存檔位置 | localStorage，容量小 | IndexedDB |
| 存檔內容 | 讀檔會 `eval` 還原程式碼，別人給的存檔能執行程式 | 只有資料，內文讀進來會先清洗 |
| 多種語言 | 介面文字能換，故事要自己想辦法，通常是每種語言各做一份 | 劇本一份，每種語言一張對照表，玩到一半能換，存檔通用 |
| 模組 | 沒有內建，靠社群的 ModLoader | 內建。能只改一段裡的一小部分，能排順序，衝突會寫出來 |
| 寫錯變數名 | 變成 `undefined` 繼續跑 | `kitan check` 指出是哪一行，並提示最接近的名字 |
| 按鈕 | `<<link>>` `<<button>>` 只管執行，錢夠不夠要自己判斷 | 寫上代價和條件，不夠時自動鎖住並說明原因 |
| 換掉畫面上的字 | `<<replace>>` 改的是網頁，存檔後就沒了 | `@replace` 改的是文字紀錄，讀檔和重新整理後都在 |
| 限時選擇 | 開著存檔視窗時照樣倒數 | 開視窗、切分頁時暫停 |
| 一步執行到一半出錯 | 改到一半的狀態會留著 | 整步還原 |
| 找錯 | 靠自己玩，除錯列能跳到任一步 | `kitan check` 自動亂走劇情；除錯面板能跳到任一步，還有段落地圖 |

## SugarCube 還是比較好的地方

- 教學、範例和現成的 macro 多得多，Kitan 只有這裡的文件。
- 可以用 Twine 的圖形介面排段落，Kitan 只有文字檔。
- 很多玩家和模組作者已經熟悉它的格式。
- 可以直接寫 `$金錢` 印出數值，Kitan 一定要寫 `{$金錢}`。中文沒有空白，`$金錢不夠` 分不出名字到哪裡結束。
- 匯出成檔案的存檔也帶著之前的步驟。Kitan 只有存在瀏覽器裡的格子帶，匯出的檔案和存檔碼只有當下。
- 介面翻譯有六種語言在維護，Kitan 附五種。

## 把現有的遊戲搬過來

```bash
kitan import 舊遊戲.html 新遊戲 --report
```

只看能轉多少，不寫檔。滿意了再拿掉 `--report`，就會多一個 `新遊戲/` 資料夾。來源可以是 Twine 匯出的 HTML、一個 `.twee`，或放著 `.twee` 的資料夾。原本的檔案不會動到，裡面的 JavaScript 也不會執行。

| 原本的 | 變成 |
|---|---|
| 段落、連結、內建的 macro、`<<widget>>` | `story/*.kitan` |
| `StoryInit`、`StoryCaption`、頁首頁尾 | `story/特殊段落.kitan` |
| 遊戲用 `Macro.add` 自己加的 macro | 呼叫的地方照樣轉好，另外留一個空元件在 `story/要自己寫的元件.kitan`。寫好那一個，用到它的地方就全部生效 |
| `setup.名稱`、`window.名稱` 的函式和資料 | 只讀寫變數的搬到 `setup.js`，劇本裡用 `fn.名稱` |
| 其他 JavaScript | `要改寫的程式.js`。Kitan 不會載入，看著它改寫 |
| 圖片、聲音 | `assets/`。寫死的檔名會複製過去；路徑是算出來的，請自己把整個資料夾放進去 |
| 樣式表 | `style.css`。`#passages` 這類 SugarCube 的名稱要自己換 |
| `Setting.add…` | `game.js` 的 `settings` |

轉不了的留在原地，寫成 `/* 要自己轉：原文 */`。每一處在哪個檔、第幾行、為什麼，都在 `import-report.txt`。

轉完用 `kitan check` 檢查，再用 `kitan dev` 玩玩看。照舊的寫法繼續寫也行，`kitan check` 會指出行號和 Kitan 的寫法。

### 能轉多少

SugarCube 官方文件裡 101 段含 macro 的程式碼：

| | 段 | 意思 |
|---|---:|---|
| 轉好，做的事一樣 | 79 | |
| 轉好，但有一點不同 | 11 | 差在哪寫在報告裡，例如按鈕的 class 改成包在外面一層 |
| 要手改 | 11 | 原文留在原地，標了行號 |
| 失敗 | 0 | |

要手改的是 `<<addclass>>` 這類直接改網頁的、`<<back>>` 指定段落的、`<<copy>>`、時間寫成變數的 `<<timed>>`，還有範例本身沒寫完整的。

五款現成的大型遊戲（跟[差距研究](research/A-差距與自由度.md)用的不完全一樣，編號另外排）：

| | 段落 | 轉好 | 只差自訂 macro | 要自己看 | 沒成功 | 自訂 macro |
|---|---:|---:|---:|---:|---:|---:|
| 一 | 20,713 | 2,920 | 14,937 | 2,853 | 3 | 571 種 |
| 二 | 7,421 | 1,286 | 6,041 | 91 | 3 | 7 種 |
| 三 | 5,287 | 1,072 | 4,134 | 81 | 0 | 8 種 |
| 四 | 1,622 | 868 | 487 | 267 | 0 | 36 種 |
| 五 | 764 | 289 | 40 | 434 | 1 | 24 種 |

「轉好」是劇本編譯得過，不是整款遊戲已經能玩。難搬的是 JavaScript：第五款自己寫了 3.4 MB，所以要看的特別多。大型遊戲還是要花時間改寫，小型、少用 JavaScript 的遊戲通常轉完就能玩。

## 寫法對照

| SugarCube | Kitan |
|---|---|
| `$gold`、`<<print $gold>>` | `{$gold}` |
| `<<set $gold to 5>>` | `@set $gold to 5` |
| `<<run …>>`、`<<script>>` | `@do …`、`@js` … `@end` |
| `<<if $gold gte 3>>…<</if>>` | `{if $gold gte 3}…{/if}`，或 `@if` … `@end` |
| `<<switch $x>>` `<<case "a" "b">>` | `@switch $x` `@case 'a' 'b'` |
| `<<for _i to 0; _i lt 5; _i++>>` | `@for _i of 5` |
| `<<for _i, _v range $list>>` | `@for _v, _i of $list`。物件是 `@for _k of $obj`，值用 `$obj[_k]` |
| `[[文字\|段落]]`、`[[文字\|段落][$x to 1]]` | 一樣 |
| `<<link "文字" "段落">>…<</link>>` | `[[文字->段落][程式]]`，或一行 `+ 文字 -> 段落` |
| `<<button "買">>…<</button>>` | 一行 `+ 買`，在句子裡放 `{+ 買}` |
| `<<return>>`、`<<goto "段落">>` | `-> @return`、`-> 段落` |
| `<<include "段落">>` | `@include 段落` |
| `<<widget "名字">>`，`_args[0]`、`_contents` | `:: 名字 [元件]`，`@args _甲`、`@content` |
| `<<名字 參數>>` | 自己站一行 `@名字 參數`，在句子裡 `{#名字 參數}` |
| `<<textbox "$x" "預設" "段落">>` | `{input $x 預設 enter=段落}` |
| `<<checkbox "$x" false true>>` | `{check $x}` |
| `<<listbox "$x">><<optionsfrom $list>>` | `{select $x of $list}` |
| `<<cycle "$x">><<option "甲">>` | `{cycle $x 甲 乙}` |
| `<<linkreplace "信">>…<</linkreplace>>` | `{reveal 信}…{/reveal}` |
| `<span id="門">…</span>`、`<<replace "#門">>` | `{slot 門}…{/slot}`、`@replace 門` |
| `<<timed 2s>>`、`<<repeat 1s>>`、`<<stop>>` | `@timer 2s`、`@every 1s`、`@stop` |
| `<<type 30ms>>…<</type>>` | `{fx type speed=30ms}…{/fx}` |
| `<<audio "a" loop volume 0.5 play>>` | `@audio a.mp3 play loop volume=0.5` |
| `<<audio "a" fadeoverto 5 0.2>>` | `@audio a.mp3 play volume=0.2 fade=5s` |
| `<<audio "a" volume 0.25 fadeto 0.75>>` | `@audio a.mp3 play from=0.25 volume=0.75 fade=5s` |
| `<<audio ":ui:not(a)" stop>>` | `@audio :ui:not(a) stop` |
| `<<playlist "b" shuffle play>>` | `@playlist b play shuffle` |
| `<<masteraudio volume 0.5>>`、`<<masteraudio load>>` | `@audio :master volume=0.5`、`@audio :all load` |
| `<<cacheaudio>>`、`<<createaudiogroup>>`、`<<createplaylist>>` | `game.js` 的 [`audio`](game.md#聲音) |
| `<<waitforaudio>>` | [`preload`](game.md#開場前先載好) |
| `''粗''`、`//斜//`、`==刪除==` | `**粗**`、`*斜*`、`~~刪除~~` |
| `! 標題`、`* 清單`、`# 編號` | `# 標題`、`- 清單`、`1. 編號` |
| `{{{原樣}}}`、`/% 註解 %/` | `` `原樣` ``、`/* 註解 */` |
| `[img[圖.png]]`、`[img[圖.png][段落]]` | `![說明](圖.png)`、`[[![說明](圖.png)->段落]]` |
| `StoryInit` | 標 `[初始]` 的段落 |
| `StoryInterface` | [`layouts/default.html`](layout.md#選一個畫面) |
| `StoryCaption`、`StoryMenu` | 標 [`[面板:左]`](story.md#側欄頁首頁尾) 的段落 |
| `PassageHeader`、`PassageFooter` | 標 `[頁首]`、`[頁尾]` 的段落 |
| `<<back>>` | `-> @back`、`[[反悔->@back]]` |
| `Dialog.create("標題").wikiPassage("段落").open()` | `@dialog 段落 title=標題` |
| `Setting.addToggle`、`addList`、`addRange` | `game.js` 的 [`settings`](game.md#玩家的設定) |
| `settings.難度` | `setting('難度')` |
| `l10nStrings` | [`strings`](game.md#介面文字) |
| `memorize('破關', true)`、`recall('破關', false)`、`forget('破關')` | `@remember 破關 = true`、`recall('破關', false)`、`@forget 破關` |
| `$.wiki(文字)`、`<<= 文字>>` 裡的語法 | `{kitan: 文字}`，程式裡是 `o.kitan(文字)` |
| `Config.saves.isAllowed`、`saves.descriptions` | `game.js` 的 [`saves`](game.md#存檔)：`allow`、`note` |
| `Save.browser.continue()` | `{#continue}`，或版面的 `data-action="continue"` |
| `Engine.forward()`、`Engine.go(-3)` | `E.forward()`、`E.jump(-3)` |
| `setPageElement("位置", "段落")` | 版面裡寫 `data-passage="段落"`，或 `api.passage(el, '段落')` |

## 逐項計分

SugarCube 的功能拆成 665 項，每一項 Kitan 做到沒有，記在 [`parity.json`](parity.json)。印出來看：

```bash
npm run parity
```

0.1.0 完整做到 451 項，佔 69%；連同「部分」是 85%。這一版達成 0.1.0 門檻，補齊發布與開發工具鏈（`--itch`、`kitan mod`、VS Code 擴充、自動播放／快轉已讀）以及五語系線上 Showcase／Playground，沒有新增 SugarCube 既有的對標項目。0.0.7 寫的 455 項有幾項算得太寬，重看之後降下來了。要自己再寫一段程式才有的、或做得到但有限制的，算「部分」。差最多的是給程式呼叫的 API。比例不算 14 項「不需要」的。

標「有」的每一項，還有 macro 的每一個「部分」，都附了測試的名稱，測試不在了就會失敗，不能自己說了算。項目怎麼來的，見[盤點](research/B-SugarCube全功能盤點.md)。

## Kitan 目前的限制

- 讀檔、重新整理網頁後，預設最多往回退 10 步，`saves.history` 可以改。改過 `version` 或狀態欄位有增減的舊存檔、別人給的存檔，都不能往回退。
- 匯入別人的存檔後，用程式接起來的文字不會當成劇本。放在 `data/` 的不受影響。
- 同一個物件放在狀態的兩個地方，匯出再匯入後會變成兩份各自獨立的物件。請存編號。
- 狀態裡不能放函式、Map 或自訂類別。
- 從檔案匯入存檔時，內文裡會執行程式的東西都會清掉，例如 `<iframe>` 和 `onclick`。存在瀏覽器裡的不受影響。
- 直接雙擊開啟「素材分開放」的版本時，瀏覽器會擋住部分圖片處理。要雙擊就玩，請用 `--inline` 打包。
