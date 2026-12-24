![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | **繁體中文** | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

以文字為主的 HTML 遊戲引擎。內建場景動畫、數值、主角立繪，畫面怎麼排由你決定。

> **線上五語系 UI/UX 演示與免安裝 Playground**：<https://jaymoda88.github.io/Kitan/?lang=zh-Hant>

- 劇本用 `.kitan` 純文字寫，先編譯成 JavaScript 再執行。只有一個 `.kitan` 也能玩，變數不用先宣告。
- 按鈕、輸入框、計時、自己做的元件都寫在劇本裡，不用 JavaScript。
- 立繪由圖層組成，可以做差分、染色、遮罩、逐格動畫、眨眼。
- 內建多角色同框舞台（`@show`／`@hide`／說話變亮）與可點擊場景熱區（`@click`）。
- NPC 依作息表自己走動、做事、待機。
- 數值宣告一次，左側面板、上下限、代價檢查、存檔就都會處理。
- 側欄、選單、背包、頁首頁尾、視窗、提示框都用劇本寫，也不用 JavaScript。
- 有六種現成的畫面：簡潔、三欄、側欄、視覺小說、手機、書頁。每一種都能只換其中幾塊，也能複製成自己的來改，或整頁自己寫 HTML。
- 字體、字級、顏色、圓角、速度都是 CSS 變數；選項能用自己的 HTML；直排也行。玩到一半可以整套換掉。
- GSAP、anime.js 之類的動畫套件能接在換段、換畫面的時機上，引擎會等它播完。
- 玩家的設定寫一行就有。介面有繁中、簡中、英文、日文、韓文，每一句都能換。
- 一份劇本可以有好幾種語言，玩到一半能換，存檔通用。
- 玩家可以裝模組，`.zip` 丟進去就好。兩個模組改同一段的不同地方，都會生效。
- 圖片、影片、SVG、表格直接寫在劇本裡，存檔讀檔都不會掉。
- 商品、事件用 CSV、YAML、JSON 寫，裡面的文字也能當劇本。
- 背景音樂、環境音、播放清單都能淡入淡出，讀檔後會接回來。
- 跨周目記憶、繼續遊戲、存檔碼、整包匯出都有。
- 面板裡可以放任何 JS／CSS 套件，翻頁不會被清掉。
- 整款遊戲可以打包成一個 HTML，雙擊就能玩，也支援 `kitan build --itch`。
- 現有的 SugarCube 遊戲可以轉過來，轉不了的地方會列出檔名、行號和原因。

## 開始

需要 Node 20 以上。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

打開 <http://localhost:4173>，就是示範遊戲「下潛」。同一份劇本有四套畫面，上面直接切換：一套是引擎預設的，另外三套示範字體、排版、色彩、動畫能改到什麼程度。清單、長按的按鈕、聲納、壓載艙、設定的開關是 [React 元件](../plugins.md#react)，四套畫面共用。

同一個引擎，樣子可以完全不同：

| 範例 | 看什麼 |
|---|---|
| `examples/hold-the-line` | 別掛。停電的颱風夜，三條線，一顆電池。粒子拼出你從電話裡聽到的東西，問得越多越完整 |
| `examples/harbor-inn` | 雨港旅店。場景動畫、會走動的 NPC、能換衣服的立繪與多角色舞台熱區 |
| `examples/phone-chat` | 手機聊天。整頁換成一支手機，訊息一則一則冒出來 |
| `examples/market` | 買賣。貨物和事件都在試算表裡 |
| `examples/duel` | 標題畫面與戰鬥。兩種版面來回換，二周目多一條路 |
| `examples/letter` | 純文字小說。沒有 `game.js`，一行程式都不寫。有中、英、日三種語言，`examples/mods` 有一個給它用的模組 |

```bash
node tools/cli.js dev examples/duel
```

「別掛」和放第三方套件的 `examples/libs`，第一次要先裝：

```bash
npm install --prefix examples/hold-the-line
node tools/cli.js dev examples/hold-the-line

npm install --prefix examples/libs
node tools/cli.js dev examples/libs
```

開自己的遊戲：

```bash
node tools/cli.js new ../我的遊戲
node tools/cli.js dev ../我的遊戲
```

`new` 建出來的遊戲有標題、選單和背包側欄，全部是劇本，從那裡改起。想從上面的範例改起，加 `--from 聊天`（或 `商店`、`戰鬥`、`小說`）；想選一種畫面，加 `--ui 視覺小說`。存檔後網頁會自己更新，玩到一半的進度會留著；只改 CSS 的話直接換上，連重新整理都不用。

| 指令 | 用途 |
|---|---|
| `kitan dev` | 開發伺服器。按 `` ` `` 開除錯面板，`/map` 是段落地圖。`--start 廚房` 直接從那一段開始 |
| `kitan import 舊遊戲.html 新遊戲` | [把 SugarCube 遊戲轉成 Kitan 專案](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 檢查斷掉的連結、打錯的變數、缺少的素材、`game.js` 和資料表的錯，指出檔名和行號，再自動亂走劇情找錯。[會抓什麼](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | 把那種畫面複製成自己的檔案，之後隨便改 |
| `kitan lang en` | 把要翻的字整理成 `lang/en.csv`，填好就多一種語言。再跑一次會補上新句子 |
| `kitan build` | 打包到 `dist/`。素材在 12 MB 以內會做成單一 HTML，超過就分開放；加 `--itch` 產出可直接上傳 itch.io 的 `.zip` |
| `kitan mod` | `kitan mod check <模組> [遊戲]` 檢查模組並乾跑 `[修補]`；`kitan mod pack <資料夾>` 壓成 `.zip` |

沒有全域安裝時，把 `kitan` 換成 `node tools/cli.js`。

## 遊戲長什麼樣

```
我的遊戲/
  story/*.kitan    劇本，也收 .md。只有這個是必要的
  data/            商品、敵人之類的表格：csv、yaml、json
  game.js          數值條、立繪、NPC、場景、玩家的設定
  layouts/*.html   整頁的版面，不寫就用內建的畫面
  assets/          圖片、影片和聲音
  lang/*.csv       其他語言的翻譯，用 kitan lang 產生
  vendor/          傳統的 .js / .css 套件，丟進來就會載入
  style.css        自己的樣式，一定蓋得過引擎
  shell.html       自己的網頁外殼和載入畫面，不寫就用內建的
  kitan.json       遊戲名稱、介面語言、圖示：{ "title": "我的遊戲", "id": "my-game", "lang": "zh-Hant" }
```

```
:: 廚房
@scene 廚房
{if $體溫 < 35}你的手指還在抖。{/if}

@group 當下
+ 喝一碗熱湯
  @cost 5m
  @need $金錢 >= 10 :: 錢不夠
  @set $體溫 += 0.7
  @look 微笑
  從喉嚨一路燙到胃裡。

@group 移動
+ 回大廳 -> 大廳
```

## 找錯

`kitan dev` 時按 `` ` `` 打開除錯面板：

- 找變數、釘住常看的、直接改。
- 列出走過的每一步，點一下就跳回去，也能再往前。看得到最近一步改了哪些數值。
- 出錯或沒有值的那一行旁邊有記號，點了看劇本原文。

打開 <http://localhost:4173/map> 是段落地圖。斷掉的連結、沒有出路、沒人連過去的段落會標出來，點一格遊戲就跳到那裡。

## 文件

- [劇本語法](../story.md)
- [常見的做法](../recipes.md)：原地更新的商店、看得到倒數的選擇、看之前的文字、CG 畫廊與結局收集
- [版面與樣式](../layout.md)
- [game.js：數值、立繪、NPC、場景、面板](../game.md)
- [API：寫面板和外掛時用的](../api.md)
- [外掛、模組與第三方套件](../plugins.md)
- [跟 SugarCube 差在哪](../sugarcube.md)
- [路線圖](../roadmap.md)
- [VS Code 擴充](../../editors/vscode/README.md)（`.kitan` 語法高亮、段落大綱、跳轉與存檔檢查）；[線上五語系 Showcase 與 Playground](https://jaymoda88.github.io/Kitan/?lang=zh-Hant)（本機 `npm run showcase:build` 產出 `showcase/dist/index.html`）

## 測試

```bash
npm test
```

瀏覽器裡的檢查要多裝一個 `playwright-core`：

```bash
npm install --no-save playwright-core
npm run test:browser
```

跟 SugarCube 逐項比對的成績：

```bash
npm run parity
```

## 授權

Kitan 用 [MIT 授權](../../LICENSE)。`examples/dive/ui/react-bits` 和 `showcase/kit` 裡的 React Bits 元件是 David Haz 的作品，照它們自己的 [MIT + Commons Clause 授權](../../showcase/kit/LICENSE.md)：可以用在遊戲或網站裡，不能把元件本身拿去賣或散佈。
