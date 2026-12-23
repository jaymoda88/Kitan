# Mise

以文字為主的 HTML 遊戲引擎。左邊是場景動畫和數值，中間是文字和選項，右邊是主角立繪。

- 劇本用 `.mise` 純文字寫，先編譯成 JavaScript 再執行。
- 立繪由圖層組成，可以做差分、染色、遮罩、逐格動畫、眨眼。
- NPC 依作息表自己走動、做事、待機。
- 數值宣告一次，左側面板、上下限、代價檢查、存檔就都會處理。
- 面板裡可以放任何 JS／CSS 套件，翻頁不會被清掉。
- 整款遊戲可以打包成一個 HTML，雙擊就能玩。

## 開始

需要 Node 20 以上。

```bash
npm install
npm run demo
```

打開 <http://localhost:4173>，就是示範遊戲「雨港旅店」。

另一個範例示範怎麼放第三方套件，第一次要先裝：

```bash
npm install --prefix examples/libs
node tools/cli.js dev examples/libs
```

開自己的遊戲：

```bash
node tools/cli.js new ../我的遊戲
node tools/cli.js dev ../我的遊戲
```

存檔後網頁會自己更新，玩到一半的進度會留著。

| 指令 | 用途 |
|---|---|
| `mise dev` | 開發伺服器。按 `` ` `` 開除錯面板 |
| `mise check` | 檢查斷掉的連結、沒宣告的變數、缺少的素材，再自動亂走劇情找錯 |
| `mise build` | 打包到 `dist/`。素材在 12 MB 以內會做成單一 HTML，超過就分開放 |

沒有全域安裝時，把 `mise` 換成 `node tools/cli.js`。

## 遊戲長什麼樣

```
我的遊戲/
  game.js          數值、立繪、NPC、場景、面板
  story/*.mise     劇本
  assets/          圖片和聲音
  vendor/          傳統的 .js / .css 套件，丟進來就會載入
  style.css        自己的樣式，一定蓋得過引擎
  mise.json        標題等打包設定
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

## 文件

- [劇本語法](docs/story.md)
- [game.js：數值、立繪、NPC、場景、面板](docs/game.md)
- [外掛、模組與第三方套件](docs/plugins.md)
- [跟 SugarCube 差在哪](docs/sugarcube.md)

## 測試

```bash
npm test
```
