![Kitan 綺譚](../assets/banner.jpg)

<p align="center">
  <strong>テキスト中心のノベル＆インタラクティブフィクション向け最新 HTML ゲームエンジン。</strong><br>
  <em>事前コンパイル済み <code>.kitan</code> スクリプト、Proxy 差分 Undo、マルチキャラ舞台、背景ホットスポット、多言語 CSV、<code>.zip</code> MOD パッチ対応。</em>
</p>

<p align="center">
  <a href="https://jaymoda88.github.io/Kitan/?lang=ja"><img src="https://img.shields.io/badge/Live_Playground-今すぐ試す-e8a85c?style=for-the-badge&logo=googlechrome&logoColor=090a0d" alt="Live Playground"></a>
  <img src="https://img.shields.io/badge/version-0.1.0-5ec2d8?style=for-the-badge" alt="Version 0.1.0">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4ade80?style=for-the-badge" alt="License MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node >=20">
  <img src="https://img.shields.io/badge/tests-511_passing-22c55e?style=for-the-badge" alt="511 Tests Passing">
  <a href="../sugarcube.md"><img src="https://img.shields.io/badge/SugarCube_2_互換度-69%25_%E5%AE%8C%E5%85%A8%EF%BC%8F85%25_%E9%83%A8%E5%88%86%E5%AF%BE%E5%BF%9C%E8%BE%BC%E3%81%BF-a78bfa?style=for-the-badge" alt="SugarCube 2 互換度: 69% 完全／85% 部分対応込み"></a>
  <a href="https://github.com/jaymoda88/Kitan/stargazers"><img src="https://img.shields.io/github/stars/jaymoda88/Kitan?style=for-the-badge&color=facc15" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>日本語</strong> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.pt-BR.md">Português (BR)</a>
</p>

> [!TIP]
> **インストール不要・5言語対応ライブ Playground**：ブラウザ上で `.kitan` と CSS を編集して即時実行し、6 つのレイアウト切替や 390px スマホ表示、React HUD 状態同期を体験して単体 HTML を書き出せます → **https://jaymoda88.github.io/Kitan/?lang=ja**

> [!NOTE]
> **SugarCube 2 や旧名 Mise からの移行**：`kitan import old.html new-game` で自動変換＋詳細レポートを生成します。また旧名 *Mise* 時代の `.mise`、`mise.json`、`{mise: …}`、`mise-engine` インポート、`mise:` IndexedDB セーブデータはそのまま互換・自動移行されます。

## スクリーンショット集

同じエンジンでありながら、ビジュアル・構成・UI は完全に自由です：

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://jaymoda88.github.io/Kitan/?lang=ja"><img src="../assets/shot-playground.jpg" alt="Kitan Live Playground"></a><br>
      <strong>ライブ Web Playground</strong> — <code>.kitan</code> と CSS を左右並べて即時コンパイル＆書き出し
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-harbor.jpg" alt="港宿 マルチキャラ舞台とホットスポット"><br>
      <strong>雨夜の港宿</strong> — 複数立ち絵ステージ、背景クリック、<code>@click</code>・NPC スケジュール・着せ替え
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="../assets/shot-dive.jpg" alt="Dive ポスター風 React UI"><br>
      <strong>Dive（ポスターUI＋React）</strong> — 常駐パネルに React コンポーネントを統合
    </td>
    <td width="50%" align="center">
      <img src="../assets/shot-phone.jpg" alt="スマホチャットUI"><br>
      <strong>未読（スマホチャット）</strong> — ページ全体をスマートフォン風メッセージUIに置換
    </td>
  </tr>
</table>

## 記法と主な特徴

```text
:: Kitchen
@scene kitchen
@show lin at=left
@if $temp < 35
[lin calm] 指先がまだ震えている。
@end

@group Actions
+ 温かいスープを飲む
  @cost 5m
  @need $gold >= 10 :: お金が足りない
  @set $temp += 0.7
  @look smile
  喉から胃の奥まで一気に温まった。

@group Move
+ 木戸を開ける -> Lobby
  @click door
```

- **事前コンパイル＆60回自動探索チェック**：変数の事前宣言なしに `.kitan` を記述でき、`kitan check` が誤字・素材不足・リンク切れと 60 回のランダム探索バグを検出。
- **静止時 0fps 立ち絵＆ステージ演出**：差分・色変え・マスク・まばたき・`@show`/`@hide`/話者ハイライト/`@click` 多角形ホットスポットを標準搭載。
- **Proxy 差分 Undo＋トランザクション**：変更差分のみ記録（200 変数で約 `0.075 ms`）。エラー時はターン全体をロールバックし、ロード後も直近 10 手を戻せます。
- **4 段階の UI カスタム**：6 つの標準プリセットから始められ、一部パネル差し替え、`kitan layout` での HTML 抽出、React/WebGL/GSAP 連携まで対応。
- **多言語 CSV＆部分パッチ MOD**：プレイ中の言語切替＋共通セーブ、`.zip` MOD の `[修補]` 差し込み両立に対応。
- **ワンコマンド書き出し**：`kitan build --itch` で単体 HTML と itch.io 投稿用 `.zip` を同時生成。

## アーキテクチャ構成

```mermaid
flowchart LR
  subgraph Author["1. オーサリング"]
    A1["story/*.kitan / .md"]
    A2["game.js & data/*.csv|yaml|json"]
    A3["layouts/*.html & style.css"]
    A4["lang/*.csv & assets/"]
  end

  subgraph Build["2. CLI ビルド＆検証"]
    B1["kitan check (静的検査 + 60回探索)"]
    B2["AOT コンパイル -> JS モジュール"]
    B3["kitan build / --itch (.zip)"]
  end

  subgraph Runtime["3. ブラウザランタイム"]
    C1["Proxy 差分ストア (Undo / ロールバック)"]
    C2["マルチキャラ舞台・@click ホットスポット"]
    C3["常駐サイドバー＆React マウント"]
    C4["IndexedDB セーブ＆.zip パッチ MOD"]
  end

  A1 & A2 --> B1 --> B2 --> B3
  A3 & A4 --> B3
  B3 --> C1 & C2 & C3 & C4
```

<details>
<summary>📦 <strong>クイックスタート＆8つの同梱サンプル（macOS / Linux / Windows）</strong></summary>

Node.js 20 以上が必要です。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

| サンプル | 特徴 | 起動コマンド |
|---|---|---|
| `examples/harbor-inn` | 港宿：マルチキャラ舞台・`@click`・NPC・着せ替え | `node tools/cli.js dev examples/harbor-inn` |
| `examples/dive` | 4種類の画面切替＋共有 [React コンポーネント](../plugins.md#react) | `npm run demo` |
| `examples/hold-the-line` | 台風停電サスペンス＋WebGL パーティクル音響 | `npm install --prefix examples/hold-the-line && node tools/cli.js dev examples/hold-the-line` |
| `examples/phone-chat` | スマホ風リアルタイムチャットUI | `node tools/cli.js dev examples/phone-chat` |
| `examples/market` | CSV/YAML 駆動の商店＆ランダムイベント | `node tools/cli.js dev examples/market` |
| `examples/duel` | タイトル・戦闘のレイアウト切替＋2周目分岐 | `node tools/cli.js dev examples/duel` |
| `examples/letter` | `game.js` ゼロ行の3言語ノベル＋`.zip` MOD 例 | `node tools/cli.js dev examples/letter` |
| `examples/libs` | 外部ライブラリ連携（PixiJS / Chart.js / anime.js / jQuery） | `npm install --prefix examples/libs && node tools/cli.js dev examples/libs` |

</details>

<details>
<summary>🛠️ <strong>主な CLI コマンドとプロジェクト構成</strong></summary>

| コマンド | 用途 |
|---|---|
| `kitan dev` | 開発サーバー（`` ` `` でデバッグ、`/map` で相関図） |
| `kitan import old.html new-game` | [SugarCube ゲームを Kitan へ自動変換](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | 静的チェック＋60回自動プレイ検証。[検証項目](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | プリセット HTML を `layouts/` へ抽出 |
| `kitan lang ja` | 翻訳対訳表 `lang/ja.csv` を生成／更新 |
| `kitan build` | `dist/` へビルド（`--itch` で itch.io 用 `.zip` 出力） |
| `kitan mod` | `kitan mod check` / `kitan mod pack` |

</details>

## 技術スタック

<p>
  <a href="https://skillicons.dev">
    <img src="https://skillicons.dev/icons?i=js,ts,html,css,nodejs,react,vscode,githubactions&perline=8" alt="Tech Stack">
  </a>
</p>

## ドキュメント

> 詳細なリファレンス文書は現在、繁体字中国語で管理されています：

- [スクリプト構文](../story.md)
- [よくあるレシピ](../recipes.md)：動的ショップ、時限選択、既読ログ、CG ギャラリー＆エンディング回収
- [レイアウトとスタイル](../layout.md)
- [game.js リファレンス](../game.md)
- [API リファレンス](../api.md)
- [プラグイン・MOD・外部ライブラリ連携](../plugins.md)
- [SugarCube 2 との比較](../sugarcube.md)
- [ロードマップ](../roadmap.md)
- [VS Code 拡張](../../editors/vscode/README.md)（シンタックスハイライト、アウトライン、定義ジャンプ、保存時チェック）；[オンライン 5言語 Showcase & Playground](https://jaymoda88.github.io/Kitan/?lang=ja)

## テスト

```bash
npm test              # 511 件の自動テスト＆負荷テスト
npm run parity        # SugarCube 2 互換スコア出力
npm run test:browser  # Chromium ブラウザ自動検証
```

## コントリビューター

<a href="https://github.com/jaymoda88/Kitan/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jaymoda88/Kitan" alt="Contributors">
</a>

## ライセンス

エンジン本体は [MIT License](../../LICENSE) で公開されています。`examples/dive/ui/react-bits` および `showcase/kit` に含まれる React Bits コンポーネントは David Haz 氏によるものであり、元の [MIT + Commons Clause ライセンス](../../showcase/kit/LICENSE.md) が適用されます（ゲームやサイトへの組み込みは商用を含め可能ですが、コンポーネント単体の再販・再配布は禁止されています）。
