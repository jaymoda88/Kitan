![Kitan 綺譚](../assets/banner.jpg)

# Kitan 綺譚

[English](../../README.md) | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md) | **日本語** | [한국어](README.ko.md) | [Français](README.fr.md) | [Español](README.es.md) | [Italiano](README.it.md) | [Deutsch](README.de.md) | [Português (BR)](README.pt-BR.md)

テキスト中心の HTML ゲームエンジン。シーンアニメーション、パラメータ管理、立ち絵、自由なレイアウト設計を標準で備えています。

> **5言語対応 UI/UX ショーケース & インストール不要 Playground**：<https://jaymoda88.github.io/Kitan/?lang=ja>

- スクリプトはプレーンテキストの `.kitan` で記述し、ビルド時に JavaScript へ事前コンパイルされます。`.kitan` ファイル 1 つだけでも動作し、変数の事前宣言は不要です。
- ボタン、入力欄、タイマー、カスタムコンポーネントをスクリプト内に直接記述できます（JS 不要）。
- 立ち絵はレイヤー合成・表情差分・色変え・マスク・コマ送り・まばたきに対応。
- 複数キャラの同時表示ステージ（`@show` / `@hide` / 話者ハイライト）やクリック可能な背景ホットスポット（`@click`）を標準搭載。
- NPC はスケジュール表に従って自動で移動・行動・待機します。
- ステータスを一度宣言すれば、サイドバー表示・上下限クランプ・消費コスト判定・セーブ保存まで自動処理されます。
- サイドバー、メニュー、所持品、ヘッダー／フッター、モーダル、ツールチップまでスクリプトだけで記述可能です。
- 6 種類のプリセットレイアウト（シンプル・3カラム・サイドバー・ノベル・モバイル・ブック）を搭載し、一部スロット差し替え・HTML 取り出し・全面カスタムに対応。
- フォント・文字サイズ・配色・角丸・再生速度を CSS 変数で公開。選択肢の独自 HTML や縦書き、プレイ中のレイアウト切替にも対応します。
- GSAP や anime.js などのアニメーションライブラリを遷移フックに接続でき、完了を待ってから画面を切り替えます。
- プレイヤー設定は 1 行で追加可能。標準 UI は繁中・簡中・英語・日本語・韓国語に対応し、すべての文言を上書きできます。
- 単一スクリプト＋多言語 CSV 対訳表により、セーブデータを共有したままプレイ中に言語を切り替えられます。
- `.zip` 形式の MOD に標準対応。複数 MOD が同じパッセージの別箇所を `[修補]` パッチしても両立します。
- 画像・動画・SVG・テーブルをそのまま本文に埋め込め、セーブ／ロード後も失われません。
- アイテムやイベントは CSV / YAML / JSON で管理でき、データ内の文字列もスクリプトとして解釈できます。
- BGM・環境音・プレイリストのフェードと、ロード後の途中復帰に対応。
- 周回メモリ（`@remember`）、コンティニュー、セーブコード、一括エクスポート／インポートを搭載。
- React や WebGL など任意の JS / CSS ライブラリを常駐パネルとして組み込め、ページ送りで破棄されません。
- ゲーム全体をダブルクリック起動可能な単体 HTML にビルドでき、`kitan build --itch` で itch.io 用 `.zip` も生成できます。
- 既存の SugarCube 2 ゲームをプロジェクトへ自動変換し、手動修正が必要な箇所のファイル名・行番号・理由を出力します。

## はじめに

Node.js 20 以上が必要です。

```bash
npm install
npm install --prefix examples/dive
npm run demo
```

<http://localhost:4173> を開くとサンプルゲーム『Dive（下潜）』が起動します。同じスクリプトのまま上部バーから 4 種類の全く異なる画面構成を切り替えられ、共有された [React コンポーネント](../plugins.md#react) が連動します。

| サンプル | 見どころ |
|---|---|
| `examples/hold-the-line` | 台風停電の夜、3本の電話線と残りわずかな電池。WebGL パーティクルで音の手がかりを描画 |
| `examples/harbor-inn` | 港宿。背景アニメ、スケジュール巡回 NPC、着せ替え立ち絵、ステージ＆ホットスポット |
| `examples/phone-chat` | スマホチャット UI。画面全体をスマートフォン風チャットへ置き換え |
| `examples/market` | 港の商店街。スプレッドシート駆動の商品価格・イベント |
| `examples/duel` | タイトル画面と戦闘レイアウトの途中切替、2 周目限定ルート |
| `examples/letter` | 純粋なノベル作品（`game.js` ゼロ行）。中／英／日の 3 言語と `examples/mods` の MOD 例付き |

```bash
node tools/cli.js dev examples/duel
```

自分のプロジェクトを作る：

```bash
node tools/cli.js new ../my-game
node tools/cli.js dev ../my-game
```

| コマンド | 用途 |
|---|---|
| `kitan dev` | 開発サーバー。`` ` `` キーでデバッグパネル、`/map` でパッセージ相関図を表示（`--start 段落名` 対応） |
| `kitan import old.html new-game` | [SugarCube ゲームを Kitan プロジェクトへ変換](../sugarcube.md#把現有的遊戲搬過來) |
| `kitan check` | リンク切れ・変数誤記・素材不足・データ誤りを静的検証し、さらに 60 回のランダム自動探索を実行。[検証項目](../game.md#kitan-check-會抓什麼) |
| `kitan layout 側欄` | プリセットレイアウトを `layouts/` へコピーして自由に編集 |
| `kitan lang ja` | 翻訳対象の文を `lang/ja.csv` へ書き出し・更新 |
| `kitan build` | `dist/` へビルド（12 MB 以下は単体 HTML）。`--itch` で itch.io 投稿用 `.zip` を出力 |
| `kitan mod` | `kitan mod check <mod> [game]` で MOD 検証・パッチ試運転、`kitan mod pack <dir>` で `.zip` 化 |

## プロジェクト構成

```
my-game/
  story/*.kitan    スクリプト（.md も可）。このフォルダのみ必須
  data/            商品・敵などのテーブル（csv / yaml / json）
  game.js          ステータス、立ち絵、NPC、背景、プレイヤー設定
  layouts/*.html   独自ページレイアウト（省略時は標準プリセットを使用）
  assets/          画像・動画・音声
  lang/*.csv       kitan lang で生成する翻訳対照表
  vendor/          既存の .js / .css ライブラリ
  style.css        独自スタイルシート（エンジン標準より優先）
  shell.html       外枠 HTML とロード画面
  kitan.json       タイトル、ID、既定言語、アイコン
```

```
:: Kitchen
@scene kitchen
{if $temp < 35}指先がまだ震えている。{/if}

@group Actions
+ 温かいスープを飲む
  @cost 5m
  @need $gold >= 10 :: お金が足りない
  @set $temp += 0.7
  @look 微笑
  喉から胃の奥まで一気に温まった。

@group Move
+ ロビーへ戻る -> Lobby
```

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
npm test
npm run test:browser
npm run parity
```

## ライセンス

Kitan は [MIT ライセンス](../../LICENSE)です。`examples/dive/ui/react-bits` と `showcase/kit` にある React Bits のコンポーネントは David Haz の作品で、独自の [MIT + Commons Clause ライセンス](../../showcase/kit/LICENSE.md)に従います。ゲームやサイトで使うことはできますが、コンポーネント自体の販売や再配布はできません。
