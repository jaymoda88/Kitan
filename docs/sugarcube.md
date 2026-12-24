# 跟 SugarCube 差在哪

以下是讀 SugarCube 2.38.0-alpha.10（commit `ba17b12`）原始碼的結果，不是照文件或印象寫的。

| | SugarCube | Mise |
|---|---|---|
| 翻頁 | 把全部變數深拷貝兩次，預設留 40 份 | 只記這一步改了哪些欄位 |
| 內文 | 每次顯示都重新解析原始文字，運算式每次 `eval` | 打包時編譯好，執行時就是 JavaScript |
| 畫面 | 段落元素每次銷毀重建，掛在裡面的元件跟著消失 | 面板常駐，只更新變動的地方 |
| 數值顯示 | `StoryCaption` 要翻頁或手動更新才會變 | 狀態一改，用到的地方就更新 |
| 側欄 | `StoryCaption` 一段，按鈕按了不能退回來 | 標 `[面板]` 的段落要幾塊有幾塊，按鈕算一步，能退能存 |
| 視窗 | `Dialog` 用 JavaScript 開，重新整理就關掉 | `@dialog 段落`，選項算一步，存檔和讀檔後還開著 |
| 版面 | 預設是左側欄加內文；用 `StoryInterface` 可以整頁換成自己的 HTML，全遊戲一種 | `layouts/` 放幾個 HTML 就有幾種版面，玩到一半可以換，會跟著存檔 |
| 圖片和影片 | 要自己處理路徑，做成單檔時要先轉成文字 | 直接寫檔名，打包時處理好；打錯檔名會指出行號 |
| 立繪、場景、NPC | 沒有，要自己寫 | 內建 |
| 存檔位置 | localStorage，容量小 | IndexedDB |
| 存檔內容 | 讀檔會 `eval` 還原程式碼，別人給的存檔能執行程式 | 只有資料，內文讀進來會先清洗 |
| 寫錯變數名 | 變成 `undefined` 繼續跑 | `mise check` 指出是哪一行，並提示最接近的名字 |
| 按鈕 | `<<link>>` `<<button>>` 只管執行，錢夠不夠要自己判斷 | 寫上代價和條件，不夠時自動鎖住並說明原因 |
| 換掉畫面上的字 | `<<replace>>` 改的是網頁，存檔後就沒了 | `@replace` 改的是文字紀錄，讀檔和重新整理後都在 |
| 限時選擇 | 開著存檔視窗時照樣倒數 | 開視窗、切分頁時暫停 |
| 一步執行到一半出錯 | 改到一半的狀態會留著 | 整步還原 |
| 找錯 | 靠自己玩，除錯列能跳到任一步 | `mise check` 自動亂走劇情；除錯面板能跳到任一步，還有段落地圖 |

## SugarCube 還是比較好的地方

- 教學、範例和現成的 macro 多得多，Mise 只有這裡的文件。
- 可以用 Twine 的圖形介面排段落，Mise 只有文字檔。
- 很多玩家和模組作者已經熟悉它的格式。
- 可以直接寫 `$金錢` 印出數值，Mise 一定要寫 `{$金錢}`。中文沒有空白，`$金錢不夠` 分不出名字到哪裡結束。
- 存檔會連之前的步驟一起存，讀檔後還能回上一步。Mise 的存檔只有當下的狀態，讀檔後要再走一步才能退；只有重新整理網頁會留著最近 10 步。
- 側欄有收合的按鈕，Mise 沒有。
- 介面翻譯有六種語言在維護，Mise 只附三種。

現有的 SugarCube 遊戲不能直接搬過來，劇本語法不同，也還沒有轉換工具。照舊的寫法寫，`mise check` 會指出行號和 Mise 的寫法。

## 寫法對照

| SugarCube | Mise |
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
| `<<audio "a" fadeoverto 5 0.2>>` | `@audio a.mp3 volume=0.2 fade=5s` |
| `<<audio ":ui:not(a)" stop>>` | `@audio :ui:not(a) stop` |
| `<<playlist "b" shuffle play>>` | `@playlist b play shuffle` |
| `<<masteraudio volume 0.5>>` | `@audio :master volume=0.5` |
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
| `$.wiki(文字)`、`<<= 文字>>` 裡的語法 | `{mise: 文字}`，程式裡是 `o.mise(文字)` |
| `Config.saves.isAllowed`、`saves.descriptions` | `game.js` 的 [`saves`](game.md#存檔)：`allow`、`note` |
| `Save.browser.continue()` | `{#continue}`，或版面的 `data-action="continue"` |
| `Engine.forward()`、`Engine.go(-3)` | `E.forward()`、`E.jump(-3)` |
| `setPageElement("位置", "段落")` | 版面裡寫 `data-passage="段落"`，或 `api.passage(el, '段落')` |

## 逐項計分

SugarCube 的功能拆成 665 項，每一項 Mise 做到沒有，記在 [`parity.json`](parity.json)。印出來看：

```bash
npm run parity
```

0.0.7 做到一半，目前完整做到 455 項，佔 70%；0.0.6 是 370 項，佔 57%。要自己再寫一段程式才有的、或做得到但有限制的，算「部分」。差最多的是給程式呼叫的 API。比例不算 14 項「不需要」的。

標「有」的每一項都附了測試的名稱，測試不在了就會失敗，不能自己說了算。項目怎麼來的，見[盤點](research/B-SugarCube全功能盤點.md)。

## Mise 目前的限制

- 重新整理網頁後，最多只能往回退 10 步。讀存檔後不能往回退。
- 匯入別人的存檔後，用程式接起來的文字不會當成劇本。放在 `data/` 的不受影響。
- 同一個物件放在狀態的兩個地方，匯出再匯入後會變成兩份各自獨立的物件。請存編號。
- 狀態裡不能放函式、Map 或自訂類別。
- 從檔案匯入存檔時，內文裡會執行程式的東西都會清掉，例如 `<iframe>` 和 `onclick`。存在瀏覽器裡的不受影響。
- 直接雙擊開啟「素材分開放」的版本時，瀏覽器會擋住部分圖片處理。要雙擊就玩，請用 `--inline` 打包。
