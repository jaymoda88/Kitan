![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>為文字遊戲與視覺小說打造的現代 HTML 遊戲引擎。</strong><br>
  <em>預編譯 <code>.kitan</code> 劇本、Proxy 差量回退、多角色同框舞台、場景熱區、原生多語與 <code>.zip</code> 模組修補。</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=zh-Hant"><img src="https://img.shields.io/badge/線上_Playground-立即試玩-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="線上 Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_對標-69%25_%E5%AE%8C%E6%95%B4%EF%BC%8F85%25_%E5%90%AB%E9%83%A8%E5%88%86-a78bfa?style=for-the-badge" alt="SugarCube 2 對標: 69% 完整／85% 含部分"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <strong>繁體中文</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **免安裝線上 Showcase 與 Playground（五語系支援）**：直接在瀏覽器編輯 `.kitan` 劇本與 CSS、即時切換 6 套版面與 390px 手機寬度、體驗 React 狀態同步 HUD，還能匯出雙擊可玩的單檔 HTML：**https://jaymoda88.github.io/Kitan/?lang=zh-Hant**

> [!NOTE]
> **從 SugarCube 2 或舊版 Mise 搬過來？** 使用 `kitan import 舊遊戲.html 新遊戲` 可自動轉換並列出對照報告；本引擎 0.1.0 前名為 *Mise*，舊的 `.mise` 劇本、`mise.json`、`{mise: …}`、`mise-engine` 匯入與 `mise:` IndexedDB 存檔皆會自動相容與搬移，不用重寫就能打開。

## 實機畫面展示

同一個引擎，外觀與玩法可以完全不同——從像素風舞台熱區、海報風 React 儀表，到整頁手機聊天視窗：

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=zh-Hant"><img src="../assets/shot-playground.jpg" alt="Kitan 線上 Playground"></a><br>
      <strong>線上 Live Playground</strong> — 左右即時編譯 <code>.kitan</code>／CSS 並匯出單檔遊戲
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="雨港旅店 多角色舞台與熱區"><br>
      <strong>雨港旅店</strong> — 多角色舞台、可點場景熱區、NPC 作息與圖層換裝立繪
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="下潛 海報風格 React UI"><br>
      <strong>下潛（海報版型＋React）</strong> — 面板掛載自訂 React 元件並與引擎即時同步
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="未讀 手機聊天版型"><br>
      <strong>未讀（手機聊天）</strong> — 用自訂 HTML 把整頁換成即時訊息視窗
    </td>
  </tr>
</table>

## 語法與核心特色

```text
:: 廚房
@scene 廚房
@show 林 at=left
@if $體溫 < 35
[林 平靜] 你的手指還在抖。
@end

@group 當下
+ 喝一碗熱湯
  @cost 5m
  @need $金錢 >= 10 :: 錢不夠
  @set $體溫 += 0.7
  @look 微笑
  從喉嚨一路燙到胃裡。

@group 移動
+ 推開木門 -> 大廳
  @click 門
```

- **編譯期查錯＋60 輪亂走測試**：`.kitan` 不用預先宣告變數即可執行；`kitan check` 直接抓出打錯的變數、漏掉的素材、斷掉的連結，並自動亂走 60 輪驗證死路。
- **立繪零空轉＋多角色舞台**：支援圖層差分、染色、遮罩、逐格動畫與眨眼；靜止時重畫為 `0 fps`，圖片快取設 384 MB／128 MB 上限，並內建 `@show`／`@hide`／說話亮暗與多邊形 `@click` 熱區。
- **Proxy 差量 Undo 與交易回滾**：每步只記錄變動欄位（兩百個變數僅約 `0.075 ms`）；中途出錯整步作廢還原，IndexedDB 存檔並附帶最近 10 步壓縮歷史。
- **四階介面自由度**：內建簡潔、三欄、側欄、視覺小說、手機、書頁 6 套版面，支援局部插槽、彈出改寫 HTML，以及 React、WebGL、GSAP、Chart.js 常駐面板。
- **原生多語＋模組修補**：單份劇本搭配 CSV 翻譯表即時換語且存檔通用；玩家直接裝 `.zip` 模組，多個 `[修補]` 改同一段不同位置都能疊加生效。
- **一條指令發布**：`kitan build --itch` 同時產出單檔 HTML 與可上傳 itch.io 的 `.zip`。

## 系統架構

```mermaid
flowchart LR
  subgraph Author["1. 創作層"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI 編譯與檢查"]
    B1["kitan check (靜態與亂走測試)"]
    B2["AOT 編譯 -> JS 模組"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. 瀏覽器執行期"]
    C1["Proxy 差量狀態 (Undo / 回滾)"]
    C2["多角色舞台、立繪與 @click 熱區"]
    C3["常駐面板與 React 掛載"]
    C4["IndexedDB 存檔與 .zip 模組修補"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>快速開始與全部 8 個內建示範（macOS / Linux / Windows）</strong></summary>

需要 Node 20 以上。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

打開 <http://localhost:4173> 即可試玩「下潛」，在上方即時切換四套畫面與共用的 [React 元件](../plugins.md#react)。

| 範例 | 看什麼 | 啟動指令 |
|---|---|---|
| `examples/harbor-inn` | 雨港旅店：多角色舞台、`@click` 熱區、NPC 作息與圖層換裝立繪 | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 下潛：四套畫面即時切換與 React 互動面板 | `npm run demo` |
| `examples/hold-the-line` | 別掛：颱風夜總機懸疑＋WebGL 粒子聲波 | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | 未讀：整頁換成手機聊天視窗與定時訊息 | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | 山與港：試算表驅動商店買賣與隨機事件 | `node tools/cli.js dev examples/market` |
| `examples/duel` | 第十三聲鐘：標題與戰鬥切版＋跨周目二周目線 | `node tools/cli.js dev examples/duel` |
| `examples/letter` | 退潮：零 JS 純文字小說，中英日三語＋模組範例 | `node tools/cli.js dev examples/letter` |
| `examples/libs` | 第三方套件展示間（PixiJS、Chart.js、anime.js、jQuery、animate.css） | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

開自己的遊戲：

```bash
node tools/cli.js new ../我的遊戲
node tools/cli.js dev ../我的遊戲
```

想從上面範例改起可加 `--from 聊天`（或 `商店`、`戰鬥`、`小說`）；要預選版面加 `--ui 視覺小說`。改完劇本保留進度重整，只改 CSS 則不重新整理即時套用。

</details>

<details>
<summary>🛠️ <strong>CLI 指令、專案結構與除錯工具</strong></summary>

| 指令 | 用途 |
|---|---|
| `kitan dev` | 開發伺服器。按 `` ` `` 開除錯面板，`/map` 是段落地圖。`--start 廚房` 直接從該段開始 |
| `kitan import 舊遊戲.html 新遊戲` | [把 SugarCube 遊戲轉成 Kitan 專案](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 檢查斷鏈、打錯的變數、缺漏素材與 `game.js`／資料表，再亂走 60 輪抓錯。[會抓什麼](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | 把內建畫面複製成自己的 HTML 來改 |
| `kitan lang en` | 整理要翻的字成 `lang/en.csv`，再跑一次會補進新句子 |
| `kitan build` | 打包到 `dist/`（素材 12 MB 內為單一 HTML）；加 `--itch` 產出 itch.io 用 `.zip` |
| `kitan mod` | `kitan mod check <模組> [遊戲]` 驗證並乾跑 `[修補]`；`kitan mod pack <資料夾>` 打包成 `.zip` |

```text
我的遊戲/
  story/*.kitan    劇本（也收 .md 與舊名 .mise）。只有這個是必要的
  data/            商品、敵人之類的表格：csv、yaml、json
  game.js          數值條、立繪、NPC、場景、玩家的設定
  layouts/*.html   整頁的版面，不寫就用內建畫面
  assets/          圖片、影片和聲音
  lang/*.csv       其他語言的翻譯，用 kitan lang 產生
  vendor/          傳統的 .js / .css 套件，丟進來就載入
  style.css        自己的樣式，權重一定蓋過 @layer kitan
  shell.html       自己的網頁外殼與載入畫面
  kitan.json       遊戲名稱、介面語言、圖示：{ "title": "我的遊戲", "id": "my-game", "lang": "zh-Hant" }
```

`kitan dev` 時按 `` ` `` 開除錯面板（改變數、時間軸跳步、行內錯誤標記），打開 <http://localhost:4173/map> 可看完整段落地圖並點擊跳轉。

</details>

## 技術棧

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## 文件

- [劇本語法](../story.md)
- [常見的做法](../recipes.md)：原地更新商店、倒數選擇、回顧文字、CG 畫廊與結局收集
- [版面與樣式](../layout.md)
- [game.js：數值、立繪、NPC、場景、面板](../game.md)
- [API：寫面板和外掛時用的](../api.md)
- [外掛、模組與第三方套件](../plugins.md)
- [跟 SugarCube 差在哪](../sugarcube.md)
- [路線圖](../roadmap.md)
- [VS Code 擴充](../../editors/vscode/README.md)（`.kitan` 語法高亮、段落大綱、跳轉與存檔檢查）；[線上五語系 Showcase 與 Playground](https://jaymoda88.github.io/Kitan/?lang=zh-Hant)

## 測試

```bash
npm test              # 511 項自動化單元與壓力測試
npm run parity        # 跟 SugarCube 逐項比對成績
npm run test:browser  # Chromium 瀏覽器驗證（需另裝 playwright-core）
```

## 貢獻者

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## 授權

引擎本身依 [MIT License](../../LICENSE) 授權。`examples/dive/ui/react-bits` 與 `showcase/kit` 裡來自 React Bits 的動畫元件由 David Haz 製作，保留其原有的 [MIT + Commons Clause](../../showcase/kit/LICENSE.md) 授權：可以用於遊戲或網站中，但不可將元件本身單獨轉售或散佈。
