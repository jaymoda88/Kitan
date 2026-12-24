# 路線圖：從 0.0.2 到 0.1.0

2026-12-23。依據是 [`research/`](research/) 裡的四份文檔：

- [A：差距與自由度](research/A-差距與自由度.md)
- [B：SugarCube 全功能盤點](research/B-SugarCube全功能盤點.md)
- [C：與 AGY 討論，差距與自由度](research/C-與AGY討論-差距與自由度.md)
- [D：與 AGY 討論，SugarCube 設計](research/D-與AGY討論-SugarCube設計.md)

**28 項都做完了**，寫法以[文件](../README.md#文件)為準，下面的範例是當初預定的寫法。難度只看改動範圍：小是一兩個檔，中是跨編譯器和畫面，大是新的子系統。每一項都要連同測試和文件一起交。

## 現在差多少

B 把 SugarCube 拆成 665 項逐一比對。比例不算「不需要」的 14 項。

| | SugarCube | Mise 0.0.2 | Mise 0.0.3 | Mise 0.0.4 | Mise 0.0.5 | Mise 0.0.6 | Mise 0.0.7 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 完整做到 | 665 項 | 118 項（18%） | 207 項（32%） | 287 項（44%） | 346 項（53%） | 370 項（57%） | 455 項（70%） |
| 至少做到一部分 | | 281 項（43%） | 309 項（47%） | 373 項（57%） | 426 項（65%） | 456 項（70%） | 552 項（85%） |
| 執行期 JavaScript | 26,223 行 | 4,223 行 | 5,323 行 | 7,524 行 | 9,130 行 | 10,012 行 | 12,484 行 |
| 文件 | 27,705 行 | 450 行 | 1,030 行 | 1,438 行 | 1,664 行 | 1,884 行 | 3,071 行 |
| 可以換掉的介面文字 | 73 句 | 0 句 | 0 句 | 0 句 | 78 句 | 97 句 | 126 句 |

A 統計了六款大型 SugarCube 遊戲。五款有 28% 到 51% 的 macro 呼叫是作者自訂的，六款都用劇本語法寫側欄。所以「作者能不能自己加東西」比「內建多少東西」重要。

## 總表

| 版本 | # | 項目 | 難度 | 要先做 |
|---|---:|---|:---:|---|
| **0.0.3** 不掉東西，打開版面（完成） | 1 | 讀檔後內文一樣不少 | 中 | |
| | 2 | 圖片和影片路徑自動對 | 中 | 1 |
| | 3 | 修掉跑錯順序的地方 | 小 | |
| | 4 | HTML 包得住整段，表格能用迴圈 | 中 | |
| | 5 | 整頁版面自己寫，玩到一半能換 | 大 | |
| | 6 | 樣式和程式的掛勾 | 小 | |
| | 7 | 文件、型別檔、對標計分表 | 中 | |
| **0.0.4** 劇本語言（完成） | 8 | 外掛能加區塊指令和句中標記 | 中 | |
| | 9 | 劇本裡自己做元件 | 大 | 8 |
| | 10 | 按鈕放在內文任何地方 | 中 | 1、4 |
| | 11 | 輸入元件 | 中 | 1 |
| | 12 | 不宣告就能用 | 中 | |
| | 13 | 排版短寫法，看懂舊寫法 | 中 | 4 |
| | 14 | 流程控制和常用函式 | 小 | |
| | 15 | 原地替換、計時、打字機 | 中 | 8 |
| **0.0.5** 介面全部能自訂（完成） | 16 | 用劇本寫側欄、頁首、頁尾 | 中 | 5、10 |
| | 17 | 自己的視窗、提示框、設定項 | 中 | 6、10 |
| | 18 | 介面文字可換，附英文 | 中 | |
| | 19 | 除錯工具 | 中 | |
| **0.0.6** 檔案、存檔、示範（完成） | 20 | 更多檔案類型，外殼能改 | 中 | |
| | 21 | 存檔補強，跨周目記憶 | 中 | |
| | 26 | 資料裡的文字也能當劇本 | 中 | 20 |
| | 25 | 長得完全不同的示範，先做四個 | 中 | 20、21、26 |
| **0.0.7** 體量和收尾（完成） | 22 | 聲音（完成） | 大 | |
| | 27 | UI preset，每個都能只換幾塊（完成） | 大 | 5、16 |
| | 23 | 模組能只改一小段（完成） | 中 | 9 |
| | 28 | 一份劇本，多種語言（完成） | 大 | 18 |
| | 24 | 匯入 SugarCube 遊戲（完成） | 大 | 8 到 15、26 |
| | 25 | 第五個示範（完成） | 小 | 22、23 |

0.0.5 做完後交給 AGY 審查，順序改過一次：示範提前，早點撞出缺口；聲音延後，工作量最大卻最不急；多一項 26，是原本漏掉的。

---

## 0.0.3：不掉東西，打開版面

七項都做完了。逐項成績用 `npm run parity` 印，每一個「有」都附測試。

- 在 Chromium 和 macOS 的 WebKit 裡各跑 28 條檢查，全部通過。Firefox 還沒驗。
- 內文的 SVG、影片、輸入框，存讀檔和匯出匯入後一個不少。輸入框裡打的字還不會存，那是第 11 項。
- 版面寫在 `layouts/`，用 HTML。用劇本語法寫側欄是第 16 項。

下面是當初的規劃。

### 1. 讀檔後內文一樣不少

- **現況**：內文的 `<video>` `<svg>` `<canvas>` `<input>` `<select>` 和 `id`，讀檔、匯入、重新整理後全部消失。原因是 `save.js` 對每一份存檔都清洗，連自己存的也洗。
- **要改的**
  - 從瀏覽器自己的存檔庫讀回來時不清洗，只有匯入檔案才清洗。
  - 清洗白名單加上影音、輸入元件、`id` 和 SVG 的繪圖標籤。`on…` 屬性、SVG 裡的程式和外部引用照樣拿掉。
  - 補一個安全洞：`<a href="{$網址}">` 現在會原樣印出 `javascript:`。`href` `src` 裡用到變數時，印出前先檢查。
- **檔案**：`src/core/save.js` `src/core/sanitize.js` `src/core/output.js` `src/core/lang.js`
- **驗收**：同一段放影片、SVG、輸入框。存讀檔、重新整理、匯出再匯入之後，元素一個不少。現有 20 種攻擊測試全過，另加 SVG 和 `javascript:` 的案例。

### 2. 圖片和影片路徑自動對

- **現況**：`<img src="廚房.png">` 打包後破圖。改寫成 `{E.assets.get()}` 會把整張圖寫進存檔，B 測到 300 KB 的圖讓匯出檔變成 1.8 MB。

```
<img src="hero/{$服裝}.png">
<video src="雨.mp4" autoplay loop muted></video>
![雨夜的碼頭](cg/碼頭.png)
```

- **要改的**：文字紀錄只存短路徑，畫到畫面時才查素材表。`src` `poster` `srcset` 都算。
- **檔案**：`src/core/lang.js` `src/view/prose.js` `src/index.js` `tools/check.js`
- **驗收**：單一檔和分開放兩種打包都看得到。存檔裡沒有 base64 圖片。檔名打錯時，`mise check` 指出行號。

### 3. 修掉跑錯順序的地方

都已重現。

| 現況 | 改成 |
|---|---|
| 在 `enter` 裡改道，原本的段落仍會整段跑完，錢照拿 | 改道後原段落一個字都不跑，也不算來過。「血量歸零就去結局」寫在 `enter` 就對了 |
| 同一段 `@include` 兩次，兩個按鈕都變成「買酒」 | 每次引入各記各的 `_變數` |
| 面板指到不存在的區，遊戲開不起來，`mise check` 卻說沒錯 | 檢查時就報錯，執行時給看得懂的訊息 |
| `story/` 裡不是 `.mise` 的檔案被安靜跳過 | 每個指令都提醒 |
| `@else if` 報錯 | 接受 |

- **檔案**：`src/core/engine.js` `src/core/lang.js` `src/view/app.js` `tools/project.js` `tools/check.js`
- **驗收**：上面每一列一個回歸測試。

### 4. HTML 包得住整段，表格能用迴圈

- **現況**：`<table>` 裡用 `@for`，每一列外面會多一個 `<p>`，瀏覽器會把它丟到表格外。`<div>` 裡空一行，標籤就會交錯。

```
<table>
@for _貨 of $貨
<tr><td>{_貨.名}</td><td>{_貨.價} 元</td></tr>
@end
</table>
```

- **要改的**：編譯時記住還沒關的標籤。在表格、清單、`<select>`、`<svg>` 裡不加 `<p>`。整段結束還沒關就報錯，並說是哪一行開的。
- **檔案**：`src/core/lang.js` `src/core/output.js`
- **驗收**：上面的表格沒有多餘的 `<p>`。一個 `<div>` 包兩段文字，得到一個 `div`、兩個 `p`。

### 5. 整頁版面自己寫，玩到一半能換

使用者第一個點名的缺口。SugarCube 的 `StoryInterface` 只在開機時讀一次，不能中途換，這裡要超過它。

```html
<!-- layouts/戰鬥.html -->
<div class="fight">
  <header>體力 <b data-bind="體力"></b>
    <button data-action="saves">存檔</button></header>
  <section data-panel="敵人"></section>
  <main data-panel="log"></main>
  <footer data-panel="choices"></footer>
</div>
```

```
:: 遇敵
@layout 戰鬥
```

- **要改的**
  - `layouts/` 裡每個 HTML 是一個版面。`default.html` 取代預設三欄。沒有這個資料夾就維持現狀。
  - `data-panel` 放面板，`data-bind` 顯示數值，`data-action` 接存檔、設定、回上一步。
  - 目前的版面存在狀態裡，所以回上一步和讀檔會跟著回去。
- **做法**：面板留在原地不動，只換外面的骨架（Shadow DOM 的 `<slot>`）。我在 Chromium 試過：換骨架時捲動位置、輸入焦點、iframe 都不變；用搬的則捲動歸零、焦點掉了、iframe 重載。C 建議的 `moveBefore()` 能避開這些，但 [Safari 還不支援](https://caniuse.com/mdn-api_element_movebefore)。
- **代價**：骨架在 Shadow DOM 裡，`style.css` 要由引擎同時套進去，作者才不用管這件事。
- **檔案**：`src/view/app.js` `src/view/dialogs.js` `src/view/prose.js` `src/style/mise.css` `src/core/builtins.js` `tools/project.js` `tools/check.js`
- **驗收**：同一份劇本在三種版面間來回切，pixi.js 面板不重建，捲動位置不變。漏放 `choices` 時 `mise check` 會說。錯誤通知在任何版面都看得到。Chromium、Safari、Firefox 都要過。

### 6. 樣式和程式的掛勾

```css
[data-tags~="夜"] { --m-bg: #05080c; }
.m-link.is-visited { opacity: .6; }
```

```js
on: { render({ el, passage, cleanup }) { /* 加工剛出現的文字 */ } }
```

- **要改的**：最外層放 `data-passage` `data-tags` `data-scene` `data-phase`。新事件 `render` 給剛畫好的元素。連結標出去過、站外、斷掉三種狀態。`@theme 名稱` 換一組顏色。離場動畫可以用 CSS 指定。
- **檔案**：`src/view/app.js` `src/view/prose.js` `src/core/builtins.js` `src/style/mise.css`
- **驗收**：只用 CSS 做到「夜晚段落變暗」。內建深色、淺色兩套。`render` 每段只來一次，讀檔後也會來。

### 7. 文件、型別檔、對標計分表

- **現況**：B 找到 54 項功能已經做好，只是沒寫進文件。`clock` `helpers` `setup` `undo` 等 13 個欄位只能看原始碼才知道。
- **要改的**
  - 新增 `docs/api.md` 和 `src/index.d.ts`，編輯器打字時會提示欄位。
  - 加一支測試，拿程式認得的欄位、事件、API 跟文件比對，少一個就失敗。
  - 把 B 的 665 項做成 `docs/parity.json`，`npm run parity` 印出目前做到幾項。**標「有」的必須附上測試名稱**，不能自己說了算。
- **檔案**：`docs/` `src/index.d.ts` `tools/parity.js` `test/`
- **驗收**：54 項補齊。之後每一版的更新說明都附計分表的數字。

---

## 0.0.4：劇本語言

八項都做完了。跟下面規劃不一樣的地方：

- 元件也能放在句子裡：`{#稱呼 顏}`。規劃裡沒有這一項，做計分表時才發現 SugarCube 的 widget 最常這樣用。
- `@need` 會跟著輸入框即時解鎖。
- 自己按的步數和計時分開算：倒數跑了二十秒，按一次「回上一步」還是退到上一個選擇。
- `strict` 的預設從 `true` 改成 `false`。0.0.3 的遊戲想維持原樣，在 `game.js` 加 `strict: true`。
- 在 Chromium 和 macOS 的 WebKit 裡各跑 43 條檢查，全部通過。Firefox 還沒驗。
- 還沒做到的：元件放在 `@live` 裡不能有選項；`<<copy>>` 沒有對應；行首的 `\` 不認。

下面是當初的規劃。

### 8. 外掛能加區塊指令和句中標記

```
@box 桌上筆記
目前體力 {live: $體力}
+ 撕下這一頁
@/box
```

```js
blocks: { box: { body(o, [標題], 具名, 內容) { o.w('<aside class="box">'); 內容(); o.w('</aside>'); } } },
tags:   { icon: (o, [名]) => o.w(`<i class="icon-${名}"></i>`) },   // 句子裡寫 {#icon 鑰匙}
```

- **要改的**：自訂區塊用 `@名稱 … @/名稱` 收尾。編譯器看到 `@/box` 就知道配對，不必先執行外掛。內建的 `@if` `@for` 仍然用 `@end`。
- **檔案**：`src/core/lang.js` `src/core/output.js` `src/core/engine.js` `tools/check.js`
- **驗收**：不碰引擎，用外掛做出「分頁籤」和「提示框」。沒配對的 `@/box` 編譯時報錯，漏寫結尾 `mise check` 報錯。外掛沒裝時，說清楚是哪個指令沒人認得。

### 9. 劇本裡自己做元件

對應 `<<widget>>`。A 的統計裡，這是大型遊戲最依賴的功能。

```
:: 商品 [元件]
@args _名, _價 = 10
<div class="card">**{_名}** {_價} 元
@content
</div>
+ 買{_名}
  @cost $金錢 -_價

:: 市場
@商品 鮮魚 35
今天早上剛到。
@/商品
@商品 海帶
```

- **檔案**：`src/core/lang.js` `src/core/engine.js` `src/core/output.js` `tools/check.js`
- **驗收**：同一段放兩個商品，按鈕文字、扣的錢都對得上，讀檔後也對。元件裡能再用元件。參數不會改到外面的變數。少給參數時指出行號。全程不寫 JavaScript。

### 10. 按鈕放在內文任何地方

商店每一列一個「買」、背包點了就用，都靠它。

```
<table>
@for _貨 of $貨
<tr><td>{_貨.名}</td><td>{+ 買}</td></tr>
+ 買
  @cost $金錢 -_貨.價
  @js $包包.push(_貨.名)
@end
</table>

[[推開門->走廊][$門開 = true]]　[[官方網站->https://example.com]]
```

- **要改的**：`{+ 名稱}` 是一個洞，同一段裡叫這個名字的選項會出現在洞裡。代價、鎖住原因、回上一步、`mise check` 全部照舊能用，SugarCube 的按鈕沒有這些。`[[ ]]` 能帶一小段程式，點下去才執行，也認得 `[[文字|段落]]`、`[[段落<-文字]]` 和外部網址。
- **檔案**：`src/core/lang.js` `src/core/output.js` `src/view/prose.js` `tools/check.js`
- **驗收**：表格每列一個按鈕，錢不夠的那列鎖住並說明原因。讀檔後還能按。只用鍵盤也按得到。

### 11. 輸入元件

```
你叫什麼名字？{input $名字 placeholder="不寫就叫阿福"}
{check $帶傘} 帶傘　{radio $職業 廚師} 廚師　{radio $職業 水手} 水手
{select $房間 of $空房}　{cycle $心情 開心 普通 難過}
{number $賭注 min=1 max=$金錢}　{range $音量 0 10}　{textarea $日記}
<input type="color" bind="$髮色">
```

- **要改的**：前面幾種是常用寫法。任何 HTML 輸入框加上 `bind` 也能綁變數，樣式完全自己來。改值不算一步，時間不動，回上一步時跟著上一步一起退。
- **檔案**：`src/core/lang.js` `src/view/inputs.js`（新） `src/view/prose.js` `src/core/engine.js` `src/style/mise.css`
- **驗收**：SugarCube 七個輸入 macro 的官方範例都能改寫並運作。守 `min` `max` `options`。讀檔後值還在。打數字不會誤觸選項。`mise check` 亂走時會隨機填值。

### 12. 不宣告就能用

```
@set $線索 to 1
@if $線索 gte 1 and not $受傷
  你想通了。
@end
```

- **要改的**
  - 寫過就算宣告。編譯時收集所有 `@set $名稱 =`，推得出型別才給初值，推不出來就報錯，不偷偷補 0。
  - `mise check` 改抓「有人讀，但沒有任何地方寫過」，並提示最接近的名字。這才是真的錯字。
  - 新專案預設這樣，想要現在的嚴格行為寫 `strict: true`。現在的 `strict: false` 遊戲能跑、檢查卻不給過，一起修掉。
  - 接受 `to is isnot gt gte lt lte and or not def ndef` 等英文運算子。
  - 沒有 `game.js` 也能開。標 `[初始]` 的段落在開場前先跑，對應 `StoryInit`。
- **檔案**：`src/core/lang.js` `src/core/store.js` `src/core/engine.js` `tools/check.js` `tools/project.js`
- **驗收**：空資料夾只放一個 `.mise`，`mise dev` 就能玩、能存檔。把 `$線索` 打成 `$線所`，檢查指到那一行。字串和屬性名裡的 `is` `to` 不會被換掉。

### 13. 排版短寫法，看懂舊寫法

```
# 菜單
- 熱湯
1. 先洗手
> 信上寫著
| 品項 | 價錢 |
---
~~刪除~~　`原樣 {$x}`　/* 不會印出來 */
```

- **現況**：`[img[a.png]]` 會變成一個叫「img[a.png」的角色在說話，`/* */` 會變斜體，`<<set>>` 直接印給玩家看，檢查都不說。
- **要改的**：支援上面的寫法。`<<…>>` `''粗''` `[img[ ]]` `! 標題`、裸寫的 `$名字`，由 `mise check` 指出行號並告訴作者 Mise 的寫法。裸寫的 `$名字` 不自動印，因為中文沒有空白，`$金錢不夠` 分不出名字到哪裡。
- **注意**：行首 `*` 已經是「只能選一次」的選項，清單一律用 `-`。
- **檔案**：`src/core/lang.js` `src/style/mise.css` `tools/check.js`
- **驗收**：SugarCube 官方文件「Markup」每一節都有對應測試。貼一段 SugarCube 劇本，每一行舊寫法都有提示。兩個現有範例的畫面文字一個字不變。

### 14. 流程控制和常用函式

```
@switch $髮色
@case '紅' '赭'
  像火一樣。
@default
  看不清楚。
@end

{if previous() === '市場'}你剛從市場回來。{/if}
+ 返回 -> @return
```

- **要改的**：加 `@switch` `@while` `@break` `@continue`，迴圈有上限。加 `previous()` `lastVisited()` `visitedTags()` 和 `@return`（保留狀態回到上一段，跟「回上一步」不同）。加 `shuffle` `pluck` `pick` `count` `removeOne` `clamp` `randomFloat` `copy`，都走存檔裡的亂數種子。
- **檔案**：`src/core/lang.js` `src/core/engine.js` `src/core/random.js`
- **驗收**：`@while` 停不下來時報行號。從任何段落進「說明」再返回，會回到原處，中間改的狀態留著。同一個存檔重跑，抽到的牌一樣。

### 15. 原地替換、計時、打字機

```
桌上有{reveal 一封信}信紙發黃，字跡很急。{/reveal}。
{slot 門口}門關著。{/slot}
+ 敲門
  @replace 門口 有人應聲。

@timer 3s
  -> 他走了
@end
@every 1s
  @set $倒數 -= 1
@end
{fx type speed=30ms}走廊盡頭有聲音。{/fx}
```

- **現況**：`@after 2s` 只是文字晚出現，裡面的 `@set` 和跳轉會立刻執行。
- **要改的**：`@timer` `@every` `@stop` 是真的計時，每次觸發算一步。`@replace` `@append` `@remove` 改的是文字紀錄，所以重新整理後還在。`@after` 裡寫 `@set` 或跳轉時，`mise check` 會提醒改用 `@timer`。
- **檔案**：`src/core/lang.js` `src/core/engine.js` `src/core/output.js` `src/view/timers.js`（新） `src/view/text-fx.js`
- **驗收**：三秒沒選就自動跳走，換段落自動取消。打字機按一下跳完，關閉動態時直接顯示全文。`mise check` 用假時鐘跑完所有計時。

---

## 0.0.5：介面全部能自訂

四項都做完了。跟下面規劃不一樣的地方：

- `mise new` 建出來的遊戲不再有 `game.js`。標題、選單、背包側欄全部是劇本。
- 用劇本做的視窗會進存檔，讀檔後還開著。SugarCube 的不會。
- 內建的存檔、設定視窗拆成零件（`{#saves}`、`{#setting 名稱}`），可以自己拼。
- 沒有立繪時，右邊那一欄自動讓給文字。
- 在 Chromium 跑 66 條檢查、macOS 的 WebKit 跑 65 條，全部通過。Firefox 還沒驗。
- 還沒做到的：側欄沒有收合按鈕（0.0.7 的「側欄」preset 有了）；沒有給玩家看的「回到哪一步」清單，要用 `E.history()` 自己做；讀檔後不能馬上回上一步，這放在第 21 項。

下面是當初的規劃。

### 16. 用劇本寫側欄、頁首、頁尾

A 統計的六款遊戲全部用 `StoryCaption` 寫側欄。Mise 現在只能用 JavaScript 寫面板。

```
:: 背包 [面板:左]
**背包**（{$包包.length}／8）
@for _物, _i of $包包
{_物} {+ 丟掉}
+ 丟掉
  @js $包包.splice(_i, 1)
@end

:: 夜色 [頁首]
{if clock.between('19:00', '05:00')}夜深了。{/if}
```

- **要改的**：標 `[面板:左]` 的段落變成面板，數值一變就更新。`[頁首]` `[頁尾]` 每段都會跑。版面 HTML 可以用 `data-passage="背包"` 指定位置。JavaScript 也能用 `api.passage(元素, '背包')` 畫。
- **檔案**：`src/core/lang.js` `src/core/engine.js` `src/view/app.js` `src/view/prose.js` `tools/check.js`
- **驗收**：範本專案不寫 JavaScript，就有標題、選單和會更新的背包側欄。面板裡的按鈕算一步，能退能存。更新時輸入框不會失去焦點。

### 17. 自己的視窗、提示框、設定項

```
+ 看地圖
  @dialog 地圖 title=港區
這把[[鑰匙??鑰匙說明]]有點生鏽。
{if setting('難度') === '輕鬆'}……{/if}
```

```js
settings: {
  難度: { type: 'list', options: ['輕鬆', '普通'], start: '普通' },
  血腥: { type: 'toggle', label: '顯示血腥描寫' },
},
dialogs: { settings: 我的設定視窗 },
```

- **要改的**：任何段落都能開成視窗。內建的存檔、設定視窗也走同一條路，同名就能換掉。設定項跟著瀏覽器，不跟著存檔。內建設定加上「全螢幕」。
- **檔案**：`src/view/dialogs.js` `src/view/settings.js` `src/view/app.js` `src/core/builtins.js` `src/core/lang.js`
- **驗收**：視窗裡能放按鈕和輸入框，按選項算一步，跳段落時自動關閉。Esc 關掉後焦點回到原處。SugarCube `addToggle` `addList` `addRange` 的官方範例都做得出來。

### 18. 介面文字可換，附英文

- **現況**：`strings` 設定收了但沒有任何地方讀，英文遊戲的按鈕仍是中文。C 粗略數到約 124 處寫死的中文字串。

```js
strings: { 存檔: '寫日記', 回上一步: '反悔' },   // mise.json 的 "lang": "en" 換整套
```

- **要改的**：寫死的字全部搬進 `src/strings/`，先附繁中、簡中、英文。日期格式跟著語言走。
- **檔案**：`src/strings/`（新） `src/view/*.js` `src/core/engine.js` `src/core/store.js` `src/core/save.js` `src/core/clock.js`
- **驗收**：一支測試掃描原始碼，玩家看得到的字不准寫死。切成英文走完示範遊戲，畫面沒有漏字。

### 19. 除錯工具

- **要改的**
  - 開發面板能搜尋和釘選變數，能往前一步、跳到任一步。
  - 從指定段落開始測試：`mise dev --start 廚房`。
  - 錯誤標在出錯的那一行文字上，點了看劇本原文。
  - `mise dev` 的 `/map` 頁面畫出段落地圖，標出死路和斷掉的連結。
- **檔案**：`src/view/dev.js` `src/core/store.js` `tools/dev.js` `tools/check.js`
- **驗收**：回上一步後再往前，狀態完全相同。地圖點一下就跳到那一段。

---

## 0.0.6：檔案、存檔、示範

### 20. 更多檔案類型，外殼能改

```
data/商品.csv　data/對話.yaml　data/設定.json   →  劇本裡 data.商品[0].名
story/ 收 .mise 和 .md
shell.html                                      →  自己的分享縮圖、圖示、載入畫面
```

- **要改的**：`data/` 在打包時轉好，執行期維持零相依。`import` 支援 `.html` `.md` `.csv` `.yaml` `.vtt` `.mp3` `.mp4` `.glsl` `.wasm`。`.scss` `.vue` 用 `mise.json` 掛 esbuild 外掛。`preload` 列出要先載好的素材，有載入畫面。
- **檔案**：`tools/project.js` `tools/dev.js` `tools/check.js` `src/index.js`
- **驗收**：每種副檔名一個測試檔。改 CSV 後開發版自動更新。格式錯時指到檔名和行號。素材載不到時，載入畫面不會卡死。
- **做法**：YAML 自己寫一個小的解析器，只收清單、對照表、引號、多行文字，遇到不支援的寫法就報錯，不裝套件。CSV 不是 UTF-8 時改用 Big5 或 GBK 讀，Excel 存的檔才不會變亂碼。劇本用 `data.商品` 讀，名稱打錯會報錯。

### 21. 存檔補強，跨周目記憶

```js
saves: {
  slots: 20, autos: 5,
  allow: (S) => !S.戰鬥中 || '戰鬥中不能存檔',
  note: (S) => `第 ${S.章} 章　${S.名字}`,
},
```

```
@remember 破關 = true
{if recall('破關')}你好像來過這裡。{/if}
```

- **要改的**：加上條件、說明文字、「繼續遊戲」、整包匯出匯入、文字存檔碼。重新整理後還能退最近 10 步。跨周目記憶獨立存放，附清除按鈕。
- **檔案**：`src/core/save.js` `src/core/engine.js` `src/view/dialogs.js` `src/index.js`
- **驗收**：不准存時按鈕變灰並說原因。整包匯出後在另一個瀏覽器匯入，格數和內容相同。重新開始、讀舊檔、回上一步都不會動到跨周目記憶。
- **做法**：跨周目記憶放 `localStorage`，這一步成功才寫進去。整包匯入的每一格都記成「別人給的」，讀取時照樣清洗。重新整理前，把最近 10 步各自改了哪些欄位一起留在 `sessionStorage`。

### 26. 資料裡的文字也能當劇本

- **現況**：商品說明、隨機事件寫在 `data/` 或 `game.js` 裡時，裡面的 `**粗體**`、`[[連結]]`、`{$名字}` 只會原樣印出來。SugarCube 的 `<<print>>` 和 `$.wiki` 可以。

```
{mise: data.事件[_i].內文}
```

- **要改的**：內文、面板、視窗、自己寫的指令都能用。裡面的選項和輸入框照常能按，存讀檔後還在。
- **安全**：這等於執行文字裡的程式。別人給的存檔裡夾帶的文字不能這樣跑，所以匯入的存檔只認得遊戲自己附的資料。
- **驗收**：同一段文字寫在 `.mise` 和 `data/`，印出來一模一樣。惡意存檔裡的程式不會執行。
- **做法**
  - 文字編成一個沒有名字的段落，名稱是 `@文:` 加上原文，其他地方照 `@include` 走，選項、計時、存讀檔就不用另外處理。選項的代號用原文的雜湊。
  - `{mise: …}` 自己站一行時當整塊印，放在句子裡時拿掉外層的 `<p>`。自己寫的指令用 `o.mise(文字)`。
  - 匯入別人的存檔後，狀態記下 `_foreign`。之後從存檔裡的名稱找回來的文字，只有遊戲附的資料，或這次開啟後由劇本印過的，才會編譯，其他一律當普通字印。`data-live` 裡的名稱也走同一道檢查。

---

## 0.0.7：體量和收尾

### 22. 聲音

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

- **說明**：A 的六款遊戲只有一款用到音訊 macro，所以排在後面。但 SugarCube 這塊有 98 項 API，要對標體量就不能跳過。`@bgm` `@ambient` `@sfx` 保留，變成捷徑。
- **檔案**：`src/view/audio.js` `src/core/builtins.js` `src/core/engine.js` `tools/check.js`
- **驗收**：`<<audio>>` 的每個動作都有對應。雨聲和爐火能同時播、分開停。讀檔後接回同一首、同一個清單位置。淡入淡出時間能設，有靜音按鈕。

### 27. UI preset（完成）

使用者 2026-12-24 補的方向：引擎提供幾個 UI preset，但畫面 50% 到 75% 仍然能自己訂。排在 23、24 前面。

- **做了什麼**：簡潔（預設）、三欄、側欄、視覺小說、手機、書頁六個 preset，都切成同樣的六塊，每一塊可以單獨換掉或關掉。`mise layout` 把整個 preset 複製成作者的檔案。
- **檔案**：`src/core/presets.js` `src/style/presets.css` `src/core/layout.js` `src/view/layout.js` `tools/eject.js` `test/browser/presets/`
- **第一版示範被退回**：只搬區塊、共用同一張皮，看不出作者能改什麼。所以加了字級和形狀變數、預設字型、選項模板、`leave`／`layout:leave` 的 `wait()`、直排捲動，並用 `examples/dive` 把同一份劇本做成好幾套。
- **第二版預設也被退回**：薄荷綠大字那套「太有風格」，預設應該簡潔實用。預設改成 `簡潔`，參考 Linear 和 Resend 的黑白灰、細框線、小圓角；原本那套搬進 `examples/dive` 當自訂的例子。

### React（計畫外加的，完成）

- `mise-engine/react`：`react()` 把元件變成 `mount`，`useGame()` 讀狀態。React 由遊戲自己裝，引擎預設不帶。
- 為了讓元件換得掉更多地方，加了 `controls`（設定的控制項）、`groups.名稱.mount`（整組選項）、`groups.名稱.quiet`。沒有 React 也能用。
- 遊戲裡的「動態效果」會回答 `prefers-reduced-motion`，套件跟著安靜。
- `examples/dive` 接了十個 React Bits 的元件。授權（MIT + Commons Clause）准許放進遊戲，不准散佈元件本身，所以不放進引擎和範本。
- **驗收**：同一份劇本套每個 preset，每個都能只換一半的區塊，不用重寫整頁。電腦和手機尺寸都沒有橫向捲軸，選項都按得到。

### 23. 模組能只改一小段（完成）

- **現況**：A 看了收藏裡的 31 個模組，24 個是「找到這段文字，換成那段」。Mise 只能整段蓋掉，兩個模組改同一段時，先裝的會失效而且不說。

```js
Mise.mod({
  name: '廚房加菜', after: ['介面美化'],
  patch: { 廚房: [{ before: '+ 回大廳', insert: '+ 偷吃一口\n  真香。' }] },
});
```

- **要改的**：打包時附上壓縮過的原文，有模組要改才解開重編。能指定先後順序。設定裡列出衝突。玩家可以直接裝 `.zip` 和 `.css`。
- **檔案**：`src/view/mods.js` `src/core/engine.js` `src/index.js` `tools/project.js` `src/view/dialogs.js`
- **驗收**：兩個模組改同一段的不同地方，都生效。找不到要改的文字時，說出是哪個模組、哪一段。壞掉的 `.zip` 只跳過它自己。
- **做完多了什麼**：不寫程式也能修補（劇本裡標 `[修補]`）、`change` 能改 NPC 和函式、模組能帶翻譯。

### 28. 一份劇本，多種語言（完成）

使用者 2026-12-24 補的要求，跟 23 一起做，因為兩件事都要在玩家的瀏覽器裡重新編譯劇本。

- **做了什麼**：`mise lang` 整理出要翻的字，一種語言一張表。玩家在設定裡換，眼前這一頁用新語言重講一次，進度不變。介面多附日文、韓文。
- **為什麼用對照表，不是每種語言各寫一份劇本**：劇情改了只改一個地方；選項和狀態的代號都是原文，存檔不分語言；翻到一半也能玩。
- **檔案**：`src/core/words.js` `src/core/mix.js` `src/core/retell.js` `tools/words.js` `test/mods.test.js` `test/browser/lang/`
- **還沒做**：從右寫到左的語言。

### 24. 匯入 SugarCube 遊戲（完成）

```
$ mise import 舊遊戲.html 新遊戲/
轉好 5,102 段，185 段要自己看。清單在 import-report.txt
```

- **要改的**：讀 Twine 匯出的 HTML 和 `.twee`，轉成一般的 Mise 專案。A 的統計裡，前 20 名內建 macro 佔內建呼叫的 99.1%，先轉這些。轉不了的保留原文、標上行號，不假裝轉好了。`--report` 只印統計不轉檔。
- **限制**：作者自己寫的 JavaScript 不能自動轉。六款遊戲的 JS 從 206 KB 到 5.9 MB，所以大型遊戲不可能一鍵搬完。
- **檔案**：`tools/import.js`（新） `tools/cli.js`
- **驗收**：拿 SugarCube 官方文件裡 101 段含 macro 的程式碼去轉，印出成功、要手改、失敗各幾段。這個數字就是劇本語法對標了多少。
- **結果**：轉好 90 段，要手改 11 段，失敗 0 段。另外拿五款大型遊戲量，數字在[跟 SugarCube 差在哪](sugarcube.md#能轉多少)。
- **比原本多做的**：遊戲自訂的 macro 各留一個空元件，呼叫的地方先轉好；`setup` 裡只讀寫變數的函式自動搬。原本以為 JavaScript 完全不能轉。
- **還沒做**：Twine 1 的檔只寫了讀法，沒有拿真的遊戲試過；`Macro.add` 要自己改寫成元件或指令。

### 25. 五個長得完全不同的示範

五個都做完了。前四個在 0.0.6 做，第五個是 `examples/dive`。原本要做的「英文遊戲加一個模組」併進小說那個：三種語言，加上 `examples/mods` 的模組。

| 示範 | 展示 |
|---|---|
| 手機聊天 | 整頁換版面、計時出現的訊息、輸入框 |
| 商店與背包 | 表格裡的按鈕、試算表資料、自訂元件 |
| 標題畫面與戰鬥 | 玩到一半換版面、視窗、跨周目 |
| 純文字小說，沒有 `game.js` | 不宣告就能用，一行程式都不寫 |
| 同一份劇本換五種畫面（原本是英文遊戲加模組） | UI preset、只換幾塊 |

- **檔案**：`examples/` `tools/template/`（`mise new` 可以選範本）
- **驗收**：五個都通過 `mise check`。截圖並排時看不出是同一個引擎。**示範裡不准碰引擎內部**，一碰就代表引擎還不夠自由，要回頭補。

---

## 四份文檔意見不同，我這樣定

| 題目 | 各自的主張 | 決定和理由 |
|---|---|---|
| 要不要直接跑 SugarCube 遊戲 | A、B、D 做轉換工具；C 先只做盤點報告；AGY 最後也同意要轉換 | 做轉換工具，放最後。直接跑等於同時養兩套引擎，整步還原和自動檢查都管不到 |
| 先修底子還是先做版面 | AGY 要先修底子，C 要並行 | 並行，都放 0.0.3。兩邊互不依賴，而版面是使用者第一個點名的 |
| JS 區塊指令要不要延後 | AGY 要延後，A、C、D 要做 | 做。AGY 擔心編譯前要先執行外掛，用 `@/名稱` 收尾就不用 |
| 區塊怎麼收尾 | A 用 `@@卡片 … @end`，B 用 `@end`，C、D 用 `@/卡片` | 用 `@/卡片`。漏寫時查得出是哪一個。這是以後最難改的決定 |
| 英文運算子 `to` `gte` | A、B 接受，D 和 AGY 不學 | 接受。A 數到一款遊戲就用了 18 萬多次，擋掉它談不上寬容 |
| YAML | A、B、D 要，C 不要 | 要。只在打包時用一個套件，執行期不受影響 |
| 存檔放 `Map` `Date`、自訂類別 | B 要，A、D、AGY 反對 | 不做。SugarCube 為此要在讀檔時執行程式碼，這正是 Mise 要避開的 |

## 做完 28 項還是沒有的

- 狀態裡放 `Map` `Set` `Date`、函式、自訂類別。
- 現成的 SugarCube 遊戲原封不動就能跑。`mise import` 能轉劇本，遊戲自己的 JavaScript 要改寫。
- Twine 那種用滑鼠拉線排段落的編輯器。19 的段落地圖只能看，不能編輯。
- 不裝 Node 就能開始寫。
- SugarCube 多年累積的社群、教學和現成 macro。

## 0.1.0 的門檻

28 項都做完，並且通過下面六條，我才會來問。**升不升由使用者決定。**

1. **換皮**：不改引擎，只用 `layouts/` 和 `style.css`，做出沒有側欄的視覺小說。
2. **不寫 JavaScript**：寫得出商店迴圈、角色設定頁、三秒限時選擇、視窗吃藥並反悔、二周目才有的選項。
3. **單一檔案**：圖片、SVG、兩層環境音、輸入框放同一段，打包後重新整理，全部都在。
4. **換語言**：整個介面換成英文，沒有漏字。
5. **擋錯**：放錯檔案、讀了沒人寫過的變數，`mise check` 都指到檔名和行號。
6. **對標有數字**：SugarCube 56 個 macro，每個都有對應寫法和測試，或寫明不做的理由。計分表和 101 段範例的轉換結果一起附上。

## 還沒查證的

- 版面用 `<slot>` 的做法只在 Chromium 試過。做第 5 項時先在 Safari 和 Firefox 驗。
- 難度是讀程式後的判斷，沒有試做。
- 六款遊戲的統計用正規表示式算，可能差幾個百分點。
- 四份文檔都沒有在手機上測。
