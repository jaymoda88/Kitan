export const SHOWCASE_LANGS = ['zh-Hant', 'en', 'zh-Hans', 'ja', 'ko'];

export const LANG_OPTIONS = [
  { code: 'zh-Hant', label: '繁體中文' },
  { code: 'en', label: 'English' },
  { code: 'zh-Hans', label: '简体中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
];

export function normalizeShowcaseLang(code) {
  if (!code || typeof code !== 'string') return null;
  const lower = code.trim().toLowerCase();
  if (!lower) return null;
  if (/^zh(?:-(?:cn|sg|hans))(?:-|$)/.test(lower)) return 'zh-Hans';
  if (/^zh(?:-|$)/.test(lower)) return 'zh-Hant';
  if (/^ja(?:-|$)/.test(lower)) return 'ja';
  if (/^ko(?:-|$)/.test(lower)) return 'ko';
  if (/^en(?:-|$)/.test(lower)) return 'en';
  return null;
}

export function detectShowcaseLang({ search = '', saved = '', languages = [] } = {}) {
  try {
    const query = new URLSearchParams(search).get('lang');
    const fromQuery = normalizeShowcaseLang(query);
    if (fromQuery) return fromQuery;
  } catch {}
  const fromSaved = normalizeShowcaseLang(saved);
  if (fromSaved) return fromSaved;
  for (const item of languages) {
    const detected = normalizeShowcaseLang(item);
    if (detected) return detected;
  }
  return 'en';
}

export const SHOWCASE_COPY = {
  'zh-Hant': {
    pageTitle: 'Kitan Engine 0.1.0 — UI/UX 演示與線上 Playground',
    langLabel: '切換介面語言',
    nav: {
      playground: '線上 Playground',
      reactHud: 'React × 狀態同步',
      presets: '6 大版面',
      compare: '核心優勢',
      github: 'GitHub',
    },
    hero: {
      eyebrow: 'HTML INTERACTIVE FICTION & VISUAL NOVEL ENGINE',
      flapWords: ['KITAN 0.1.0', 'STAGE READY', '5 LANGUAGES'],
      title: '為文字遊戲與視覺小說打造的現代引擎',
      sub: '預編譯劇本、Proxy 差量回退、多角色同框舞台、場景點擊熱區、原生多語與 .zip 模組修補。免安裝 Node，現在就在這頁試寫並匯出單檔遊戲。',
      ctaPlayground: '打開線上 Playground',
      ctaHud: '試玩 React 狀態同步',
      metrics: [
        'Node 自動化與壓力測試',
        'SugarCube 2 功能覆蓋（含部分）',
        '200 變數每步推進耗時',
        '靜止立繪與場景重畫次數',
      ],
    },
    playground: {
      title: '零安裝線上 Playground',
      desc: '左邊改寫劇本或 CSS，右邊即時編譯執行；支援 6 種內建版面熱切換與手機寬度預覽，長按按鈕即可匯出雙擊可玩的單檔 HTML。',
      holdExport: '按住匯出單檔 HTML',
      holdDone: '已下載 HTML',
      mobileBtn: '手機 390px',
      desktopBtn: '桌面寬度',
      restartBtn: '重開',
      liveCompile: '即時編譯',
      tabStoryAria: '劇本編輯器',
      tabCssAria: '樣式編輯器',
      iframeTitle: 'Kitan 線上預覽',
      presetLabels: {
        簡潔: '簡潔',
        三欄: '三欄',
        側欄: '側欄',
        視覺小說: '視覺小說',
        手機: '手機',
        書頁: '書頁',
      },
    },
    hud: {
      title: 'React 套件 × Kitan 雙向狀態同步',
      desc: '面板常駐不隨翻頁重建。左邊是基於 React Bits 元件打造的液體儀表與訊號球，右邊是真實運作的 Kitan Engine；按下 Undo，所有元件會同步回退。',
      panelEyebrow: 'REACT TELEMETRY PANEL',
      runtimeEyebrow: 'KITAN ENGINE RUNTIME',
      lowPowerWarn: '低電量警告',
      alarmWarn: '聲納高載警報',
      coreClockPrefix: '核心時間',
      powerLabel: '電力',
      tempLabel: '核心溫度',
      tempAria: '核心溫度比例',
      undoBtn: '← 回上一步（Undo）',
      forwardBtn: '往前一步 →',
      resetBtn: '重置示範',
    },
    presets: {
      title: '6 套內建版面 × 4 階客製自由度',
      desc: '從零設定選一套開工、只替換 6 區中的幾塊、`kitan layout` 彈出成自己的 HTML，到劇本用 `@layout` 隨劇情熱切換。點任一張卡片立即在 Playground 套用。',
      cards: [
        { id: '簡潔', tag: 'Default', name: '簡潔', desc: '黑白灰、細框線、不搶立繪與劇本的安靜三欄。' },
        { id: '三欄', tag: 'RPG / Sim', name: '三欄', desc: '左側場景與數值、中間文字、右側主角立繪。' },
        { id: '側欄', tag: 'Drawer', name: '側欄', desc: '可收合左側工具與背包面板，窄螢幕自動變抽屜。' },
        { id: '視覺小說', tag: 'Visual Novel', name: '視覺小說', desc: '場景鋪滿整頁、多角色同框站在對話框後方，背景熱區直接可點。' },
        { id: '手機', tag: 'Mobile First', name: '手機', desc: '直式單欄，選項固定在底部拇指區。' },
        { id: '書頁', tag: 'Pure Prose', name: '書頁', desc: '純淨紙頁閱讀感，隱藏側欄與立繪專注長文。' },
      ],
    },
    compare: {
      title: '為什麼從 SugarCube 2 轉向 Kitan 0.1.0',
      desc: '不只是複製語法，而是從執行期效能、除錯體驗、美術表現到玩家 Mod 生態的全面重設計。',
      highlights: [
        { title: 'Proxy 差量 Undo ＋ 交易回滾', body: '只記錄該步變更欄位，萬段劇本實測 0.075ms／步；任何指令或 JS 拋錯整步回滾，絕不留下半殘存檔。' },
        { title: '靜止 0 重畫 ＋ 圖片記憶體 LRU', body: '立繪與場景不動時每秒重畫 0 次；原圖 384MB、染色圖 128MB 上限，滿了只淘汰最久未用，畫面中圖層鎖定不閃。' },
        { title: '原生多角色舞台 ＋ 場景熱區', body: '@show／@hide 自動走位與說話亮暗；@click 掛在選項上，自動繼承代價、條件與遮擋退回選單保護。' },
        { title: '讀檔後可回上一步 ＋ 跨周目記憶', body: 'IndexedDB 存檔與最近 10 步壓縮歷史一起保存；@remember 獨立紀錄結局與 CG 收集，重開不洗掉。' },
        { title: '原生多語 ＋ 片段修補模組', body: '單一劇本配 CSV 對照表即時換語言且存檔通用；玩家直接安裝 .zip 模組，支援 [修補] 局部插入與 gameVersion 檢查。' },
        { title: '完整工具鏈與現代前端橋接', body: '內建 kitan check 靜態＋亂走測試、kitan build --itch、VS Code 擴充，並可無痛接入 React、GSAP、WebGL。' },
      ],
    },
    footer: {
      left: 'Kitan Engine v0.1.0 — 本頁由 esbuild 打包為離線單檔 HTML，內建真實 Kitan 編譯器與執行期',
      right: 'React 19 + React Bits 動畫元件',
      githubLabel: 'GitHub 倉庫',
    },
  },

  en: {
    pageTitle: 'Kitan Engine 0.1.0 — Interactive UI/UX Showcase & Live Playground',
    langLabel: 'Switch interface language',
    nav: {
      playground: 'Live Playground',
      reactHud: 'React × State Sync',
      presets: '6 Presets',
      compare: 'Why Kitan',
      github: 'GitHub',
    },
    hero: {
      eyebrow: 'HTML INTERACTIVE FICTION & VISUAL NOVEL ENGINE',
      flapWords: ['KITAN 0.1.0', 'STAGE READY', '5 LANGUAGES'],
      title: 'A modern engine for interactive fiction and visual novels',
      sub: 'Pre-compiled scripts, Proxy delta Undo, multi-character stage, clickable scene hotspots, built-in i18n, and .zip patch mods. Write and export a standalone playable game right here without installing Node.',
      ctaPlayground: 'Open Live Playground',
      ctaHud: 'Try React State Sync',
      metrics: [
        'Automated Node & stress tests',
        'SugarCube 2 feature coverage',
        'Step cost with 200 state vars',
        'Idle portrait & scene redraws',
      ],
    },
    playground: {
      title: 'Zero-Setup Live Playground',
      desc: 'Edit script or CSS on the left and run live on the right. Switch between 6 built-in layouts or 390px mobile preview, and hold to export a standalone playable HTML file.',
      holdExport: 'Hold to Export HTML',
      holdDone: 'HTML Downloaded',
      mobileBtn: 'Mobile 390px',
      desktopBtn: 'Desktop Width',
      restartBtn: 'Restart',
      liveCompile: 'Live Compile',
      tabStoryAria: 'Story script editor',
      tabCssAria: 'Stylesheet editor',
      iframeTitle: 'Kitan live preview',
      presetLabels: {
        簡潔: 'Minimal',
        三欄: 'Three-Col',
        側欄: 'Sidebar',
        視覺小說: 'Visual Novel',
        手機: 'Mobile',
        書頁: 'Book Page',
      },
    },
    hud: {
      title: 'React Components × Kitan State Sync',
      desc: 'Sidebars stay mounted across passage turns. On the left, slosh gauges and a signal orb bind directly to Kitan Engine on the right; press Undo and every component rolls back in sync.',
      panelEyebrow: 'REACT TELEMETRY PANEL',
      runtimeEyebrow: 'KITAN ENGINE RUNTIME',
      lowPowerWarn: 'LOW POWER ALERT',
      alarmWarn: 'SONAR OVERLOAD',
      coreClockPrefix: 'Core Time',
      powerLabel: 'Power',
      tempLabel: 'Core Temp',
      tempAria: 'Core temperature ratio',
      undoBtn: '← Undo',
      forwardBtn: 'Forward →',
      resetBtn: 'Reset Demo',
    },
    presets: {
      title: '6 Built-in Layouts × 4 Customization Tiers',
      desc: 'Start zero-config with a preset, swap individual panels, eject HTML templates via `kitan layout`, or hot-swap `@layout` mid-story. Click any card to preview it in the Playground.',
      cards: [
        { id: '簡潔', tag: 'Default', name: 'Minimal', desc: 'Quiet monochrome three-column layout that keeps the focus on prose and portraits.' },
        { id: '三欄', tag: 'RPG / Sim', name: 'Three-Column', desc: 'Left scene & stats panel, center story log, right hero portrait.' },
        { id: '側欄', tag: 'Drawer', name: 'Sidebar Drawer', desc: 'Collapsible tool & inventory panel that turns into a drawer on narrow screens.' },
        { id: '視覺小說', tag: 'Visual Novel', name: 'Visual Novel', desc: 'Full-bleed scene background, multi-actor stage behind the textbox, clickable hotspots.' },
        { id: '手機', tag: 'Mobile First', name: 'Mobile', desc: 'Single-column portrait flow with thumb-friendly choices pinned at the bottom.' },
        { id: '書頁', tag: 'Pure Prose', name: 'Book Page', desc: 'Clean editorial reading flow hiding sidebars and portraits for long-form prose.' },
      ],
    },
    compare: {
      title: 'Why move from SugarCube 2 to Kitan 0.1.0',
      desc: 'More than syntax compatibility—redesigned around runtime speed, authoring safety, visual presentation, and player modding.',
      highlights: [
        { title: 'Proxy Delta Undo + Rollback', body: 'Records only mutated keys (~0.075ms per step on large games). Any script or JS error rolls back the entire turn cleanly.' },
        { title: '0-FPS Idle Redraw + LRU Cache', body: 'Static scenes and portraits use 0% redraw CPU; 384MB source and 128MB tinted image LRU limits never evict active layers.' },
        { title: 'Multi-Actor Stage + Hotspots', body: '@show/@hide auto-position characters and dim non-speakers; @click attaches directly to choices with locks and fallback protection.' },
        { title: 'Undo After Load + Cross-Run Memory', body: 'IndexedDB save slots preserve up to 10 compressed undo steps; @remember tracks endings and CG unlocks across playthroughs.' },
        { title: 'Built-in i18n + Patch Mods', body: 'One script + CSV translation tables switch mid-game with shared saves; players drop .zip mods with [patch] blocks and gameVersion checks.' },
        { title: 'Full Toolchain + Modern Frontend', body: 'Includes kitan check static + fuzz testing, kitan build --itch, VS Code extension, and smooth hooks for React, GSAP, and WebGL.' },
      ],
    },
    footer: {
      left: 'Kitan Engine v0.1.0 — Bundled offline with esbuild, running the real Kitan compiler & runtime',
      right: 'React 19 + React Bits UI Components',
      githubLabel: 'GitHub Repository',
    },
  },

  'zh-Hans': {
    pageTitle: 'Kitan Engine 0.1.0 — UI/UX 演示与在线 Playground',
    langLabel: '切换界面语言',
    nav: {
      playground: '在线 Playground',
      reactHud: 'React × 状态同步',
      presets: '6 大版面',
      compare: '核心优势',
      github: 'GitHub',
    },
    hero: {
      eyebrow: 'HTML INTERACTIVE FICTION & VISUAL NOVEL ENGINE',
      flapWords: ['KITAN 0.1.0', 'STAGE READY', '5 LANGUAGES'],
      title: '为文字游戏与视觉小说打造的现代引擎',
      sub: '预编译剧本、Proxy 差量回退、多角色同框舞台、场景点击热区、原生多语与 .zip 模组修补。免安装 Node，现在就在本页试写并导出单文件游戏。',
      ctaPlayground: '打开在线 Playground',
      ctaHud: '试玩 React 状态同步',
      metrics: [
        'Node 自动化与压力测试',
        'SugarCube 2 功能覆盖（含部分）',
        '200 变量每步推进耗时',
        '静止立绘与场景重绘次数',
      ],
    },
    playground: {
      title: '零安装在线 Playground',
      desc: '左侧改写剧本或 CSS，右侧实时编译运行；支持 6 种内置版面热切换与手机宽度预览，长按按钮即可导出双击可玩的单文件 HTML。',
      holdExport: '长按导出单文件 HTML',
      holdDone: '已下载 HTML',
      mobileBtn: '手机 390px',
      desktopBtn: '桌面宽度',
      restartBtn: '重开',
      liveCompile: '实时编译',
      tabStoryAria: '剧本编辑器',
      tabCssAria: '样式编辑器',
      iframeTitle: 'Kitan 在线预览',
      presetLabels: {
        簡潔: '简洁',
        三欄: '三栏',
        側欄: '侧栏',
        視覺小說: '视觉小说',
        手機: '手机',
        書頁: '书页',
      },
    },
    hud: {
      title: 'React 组件 × Kitan 双向状态同步',
      desc: '面板常驻不随翻页重建。左侧是直接接入的液体仪表与信号球，右侧是真实运行的 Kitan Engine；按下 Undo，所有组件会同步回退。',
      panelEyebrow: 'REACT TELEMETRY PANEL',
      runtimeEyebrow: 'KITAN ENGINE RUNTIME',
      lowPowerWarn: '低电量警告',
      alarmWarn: '声呐高载警报',
      coreClockPrefix: '核心时间',
      powerLabel: '电力',
      tempLabel: '核心温度',
      tempAria: '核心温度比例',
      undoBtn: '← 回上一步（Undo）',
      forwardBtn: '往前一步 →',
      resetBtn: '重置演示',
    },
    presets: {
      title: '6 套内置版面 × 4 阶定制自由度',
      desc: '零配置选一套开写、只替换 6 区中的几块、`kitan layout` 弹出为自己的 HTML，或用 `@layout` 随剧情热切换。点击卡片即可在 Playground 预览。',
      cards: [
        { id: '簡潔', tag: 'Default', name: '简洁', desc: '黑白灰、细边框、不抢立绘与剧本的安静三栏。' },
        { id: '三欄', tag: 'RPG / Sim', name: '三栏', desc: '左侧场景与数值、中间文本、右侧主角立绘。' },
        { id: '側欄', tag: 'Drawer', name: '侧栏', desc: '可收合左侧工具与背包面板，窄屏自动变为抽屉。' },
        { id: '視覺小說', tag: 'Visual Novel', name: '视觉小说', desc: '场景铺满整页、多角色同框站在对话框后方，背景热区直接可点。' },
        { id: '手機', tag: 'Mobile First', name: '手机', desc: '竖屏单栏，选项固定在底部拇指区。' },
        { id: '書頁', tag: 'Pure Prose', name: '书页', desc: '纯净书页阅读感，隐藏侧栏与立绘专注长文。' },
      ],
    },
    compare: {
      title: '为什么从 SugarCube 2 转向 Kitan 0.1.0',
      desc: '不仅是语法兼容，而是从运行性能、调试体验、美术表现到玩家 Mod 生态的全面重构。',
      highlights: [
        { title: 'Proxy 差量 Undo ＋ 事务回滚', body: '只记录本步变更字段，万段剧本实测 0.075ms／步；任何指令或 JS 报错整步回滚，不留半残存档。' },
        { title: '静止 0 重绘 ＋ 图片内存 LRU', body: '立绘与场景不动时每秒重绘 0 次；原图 384MB、染色图 128MB 上限，满额只淘汰最久未用图层。' },
        { title: '原生多角色舞台 ＋ 场景热区', body: '@show／@hide 自动走位与说话亮暗；@click 挂在选项上，自动继承代价、条件与遮挡回退保护。' },
        { title: '读档后可回上一步 ＋ 跨周目记忆', body: 'IndexedDB 存档与最近 10 步压缩历史一起保存；@remember 独立记录结局与 CG 收集，重开不清空。' },
        { title: '原生多语 ＋ 片段修补模组', body: '单一剧本配 CSV 对照表即时切换语言且存档通用；玩家直接安装 .zip 模组，支持 [修补] 与 gameVersion 检查。' },
        { title: '完整工具链与现代前端桥接', body: '内置 kitan check 静态＋随机漫步测试、kitan build --itch、VS Code 扩展，并可接入 React、GSAP、WebGL。' },
      ],
    },
    footer: {
      left: 'Kitan Engine v0.1.0 — 本页由 esbuild 打包为离线单文件 HTML，内置真实 Kitan 编译器与运行时',
      right: 'React 19 + React Bits 动画组件',
      githubLabel: 'GitHub 仓库',
    },
  },

  ja: {
    pageTitle: 'Kitan Engine 0.1.0 — UI/UX ショーケース & ライブ Playground',
    langLabel: '表示言語を切り替え',
    nav: {
      playground: 'Playground',
      reactHud: 'React × 状態同期',
      presets: '6つのレイアウト',
      compare: '主な特徴',
      github: 'GitHub',
    },
    hero: {
      eyebrow: 'HTML INTERACTIVE FICTION & VISUAL NOVEL ENGINE',
      flapWords: ['KITAN 0.1.0', 'STAGE READY', '5 LANGUAGES'],
      title: 'テキストゲームとビジュアルノベルのための最新エンジン',
      sub: '事前コンパイル、Proxy 差分アンドゥ、複数キャラのステージ演出、クリック可能な背景ホットスポット、多言語 CSV と .zip MOD パッチを標準装備。Node 不要でこのページ上で試作・HTML 書き出しができます。',
      ctaPlayground: 'Playground を開く',
      ctaHud: 'React 状態同期を試す',
      metrics: [
        'Node 自動テスト・負荷テスト',
        'SugarCube 2 機能互換率（一部含む）',
        '200 変数時の 1 ステップ処理時間',
        '静止立ち絵・背景の再描画回数',
      ],
    },
    playground: {
      title: 'インストール不要のライブ Playground',
      desc: '左でスクリプトや CSS を編集し、右で即時コンパイル実行。6 つのレイアウト切替やスマホ幅プレビューに対応し、長押しで単体 HTML を書き出せます。',
      holdExport: '長押しで HTML を書き出す',
      holdDone: 'ダウンロード完了',
      mobileBtn: 'スマホ 390px',
      desktopBtn: 'デスクトップ幅',
      restartBtn: 'やり直す',
      liveCompile: '即時コンパイル',
      tabStoryAria: 'スクリプトエディタ',
      tabCssAria: 'CSS エディタ',
      iframeTitle: 'Kitan ライブプレビュー',
      presetLabels: {
        簡潔: 'シンプル',
        三欄: '3カラム',
        側欄: 'サイドバー',
        視覺小說: 'ノベル',
        手機: 'モバイル',
        書頁: 'ブック',
      },
    },
    hud: {
      title: 'React コンポーネント × Kitan 双方向状態同期',
      desc: 'パネルはページ遷移で破棄されません。左の液体ゲージやシグナル球は右の実動 Kitan エンジンと直結しており、戻る（Undo）を押すと表示も同期して巻き戻ります。',
      panelEyebrow: 'REACT TELEMETRY PANEL',
      runtimeEyebrow: 'KITAN ENGINE RUNTIME',
      lowPowerWarn: '電力低下アラート',
      alarmWarn: 'ソナー過負荷警報',
      coreClockPrefix: '現在時刻',
      powerLabel: '電力',
      tempLabel: '炉心温度',
      tempAria: '炉心温度ゲージ',
      undoBtn: '← 一つ戻る（Undo）',
      forwardBtn: '一つ進む →',
      resetBtn: 'リセット',
    },
    presets: {
      title: '6 つの標準レイアウト × 4 段階の拡張性',
      desc: '設定ゼロですぐ始める、特定パネルだけ差し替える、`kitan layout` で HTML を取り出す、あるいは `@layout` でプレイ中に切り替えることも可能です。',
      cards: [
        { id: '簡潔', tag: 'Default', name: 'シンプル', desc: '本文と立ち絵を邪魔しないモノクロ基調の 3 カラム構成。' },
        { id: '三欄', tag: 'RPG / Sim', name: '3カラム', desc: '左に背景とステータス、中央に本文、右に主人公立ち絵を配置。' },
        { id: '側欄', tag: 'Drawer', name: 'サイドバー', desc: '開閉式の左パネルを備え、狭い画面では自動でドロワーに変化。' },
        { id: '視覺小說', tag: 'Visual Novel', name: 'ノベル', desc: '画面いっぱいの背景と複数キャラの立ち位置、背景のホットスポットに対応。' },
        { id: '手機', tag: 'Mobile First', name: 'モバイル', desc: '縦持ち 1 カラムで選択肢を画面下部の親指エリアに固定。' },
        { id: '書頁', tag: 'Pure Prose', name: 'ブック', desc: 'サイドバーや立ち絵を隠して長文の読書体験に集中するレイアウト。' },
      ],
    },
    compare: {
      title: 'SugarCube 2 から Kitan 0.1.0 へ移行する理由',
      desc: '単なる互換にとどまらず、実行性能・静的チェック・演出表現・MOD 生態系まで一から再設計しました。',
      highlights: [
        { title: 'Proxy 差分 Undo ＋ トランザクション', body: '変更された変数だけを記録（大規模でも約 0.075ms/手）。途中でエラーが起きてもそのターン全体を綺麗に巻き戻します。' },
        { title: '静止時 0 再描画 ＋ 画像 LRU キャッシュ', body: '動かない立ち絵や背景は再描画 0 回。元画像 384MB・色変え 128MB の上限管理で表示中の画像は破棄しません。' },
        { title: 'マルチキャラ舞台 ＋ 背景クリック', body: '@show／@hide で立ち位置と話し手ハイライトを自動制御。@click 選択肢はコストやロック理由、重なり時の代替表示も自動処理。' },
        { title: 'ロード後アンドゥ ＋ 周回メモリ', body: 'IndexedDB セーブに直近 10 ステップの履歴を同梱。@remember でエンディングや CG 回収状況を周回をまたいで保持します。' },
        { title: '標準多言語対応 ＋ 部分パッチ MOD', body: '単一スクリプトと CSV 翻訳表でプレイ中に言語を切替可能。.zip MOD の [修補] 差し込みと gameVersion 照合にも対応。' },
        { title: '開発ツール群 ＋ モダン UI 連携', body: 'kitan check の静的＋ランダム探索検証、kitan build --itch、VS Code 拡張、React／GSAP／WebGL 連携を同梱。' },
      ],
    },
    footer: {
      left: 'Kitan Engine v0.1.0 — esbuild による完全オフライン HTML（実コンパイラ＆ランタイム内蔵）',
      right: 'React 19 + React Bits コンポーネント',
      githubLabel: 'GitHub リポジトリ',
    },
  },

  ko: {
    pageTitle: 'Kitan Engine 0.1.0 — UI/UX 쇼케이스 & 라이브 Playground',
    langLabel: '인터페이스 언어 전환',
    nav: {
      playground: 'Playground',
      reactHud: 'React × 상태 동기화',
      presets: '6가지 레이아웃',
      compare: '핵심 강점',
      github: 'GitHub',
    },
    hero: {
      eyebrow: 'HTML INTERACTIVE FICTION & VISUAL NOVEL ENGINE',
      flapWords: ['KITAN 0.1.0', 'STAGE READY', '5 LANGUAGES'],
      title: '텍스트 게임과 비주얼 노벨을 위한 차세대 엔진',
      sub: '사전 컴파일, Proxy 차분 되돌리기, 다중 캐릭터 무대, 클릭형 배경 핫스팟, 내장 다국어 및 .zip 모드 패치 지원. Node 설치 없이 이 페이지에서 바로 작성하고 단일 HTML로 내보내 보세요.',
      ctaPlayground: 'Playground 열기',
      ctaHud: 'React 상태 동기화 체험',
      metrics: [
        'Node 자동화·스트레스 테스트',
        'SugarCube 2 기능 커버리지(일부 포함)',
        '200개 변수 기준 1스텝 처리 시간',
        '정지 스탠딩·배경 재렌더링 횟수',
      ],
    },
    playground: {
      title: '설치 없는 라이브 Playground',
      desc: '왼쪽에서 대본이나 CSS를 고치면 오른쪽에서 즉시 컴파일·실행됩니다. 6가지 내장 레이아웃과 390px 모바일 화면 전환, 길게 눌러 단일 HTML 내보내기를 지원합니다.',
      holdExport: '길게 눌러 HTML 내보내기',
      holdDone: '다운로드 완료',
      mobileBtn: '모바일 390px',
      desktopBtn: '데스크톱 너비',
      restartBtn: '다시 시작',
      liveCompile: '실시간 컴파일',
      tabStoryAria: '대본 편집기',
      tabCssAria: '스타일 편집기',
      iframeTitle: 'Kitan 라이브 미리보기',
      presetLabels: {
        簡潔: '심플',
        三欄: '3단',
        側欄: '사이드바',
        視覺小說: '비주얼 노벨',
        手機: '모바일',
        書頁: '책 페이지',
      },
    },
    hud: {
      title: 'React 컴포넌트 × Kitan 양방향 상태 동기화',
      desc: '패널은 페이지를 넘겨도 유지됩니다. 왼쪽의 액체 게이지와 신호 오브는 오른쪽 실제 Kitan 엔진과 연결되어, 되돌리기(Undo)를 누르면 화면도 함께 이전 상태로 돌아갑니다.',
      panelEyebrow: 'REACT TELEMETRY PANEL',
      runtimeEyebrow: 'KITAN ENGINE RUNTIME',
      lowPowerWarn: '저전력 경고',
      alarmWarn: '소나 과부하 경보',
      coreClockPrefix: '코어 시각',
      powerLabel: '전력',
      tempLabel: '코어 온도',
      tempAria: '코어 온도 비율',
      undoBtn: '← 한 단계 뒤로 (Undo)',
      forwardBtn: '한 단계 앞으로 →',
      resetBtn: '데모 초기화',
    },
    presets: {
      title: '6가지 내장 레이아웃 × 4단계 커스터마이징',
      desc: '설정 없이 프리셋으로 시작하거나 일부 패널만 교체하고, `kitan layout`으로 HTML을 추출하거나 `@layout`으로 진행 중 실시간 전환할 수 있습니다. 카드를 누르면 Playground에 바로 적용됩니다.',
      cards: [
        { id: '簡潔', tag: 'Default', name: '심플', desc: '대본과 캐릭터에 집중할 수 있는 차분한 모노톤 3단 구성.' },
        { id: '三欄', tag: 'RPG / Sim', name: '3단 레이아웃', desc: '왼쪽 배경·수치, 가운데 본문, 오른쪽 주인공 스탠딩 배치.' },
        { id: '側欄', tag: 'Drawer', name: '사이드바', desc: '접고 펼 수 있는 왼쪽 패널이며 좁은 화면에서는 서랍형으로 전환.' },
        { id: '視覺小說', tag: 'Visual Novel', name: '비주얼 노벨', desc: '전체 화면 배경, 대화창 뒤 다중 캐릭터 무대, 클릭 가능한 배경 핫스팟 지원.' },
        { id: '手機', tag: 'Mobile First', name: '모바일', desc: '세로 단일 열 구조로 하단 엄지 영역에 선택지를 고정.' },
        { id: '書頁', tag: 'Pure Prose', name: '책 페이지', desc: '사이드바와 스탠딩을 숨기고 장문 읽기에 집중하는 레이아웃.' },
      ],
    },
    compare: {
      title: 'SugarCube 2에서 Kitan 0.1.0으로 옮기는 이유',
      desc: '단순 문법 호환을 넘어 실행 성능, 디버깅 안전성, 비주얼 연출, 플레이어 모드 생태계까지 새롭게 설계했습니다.',
      highlights: [
        { title: 'Proxy 차분 Undo + 트랜잭션 롤백', body: '변경된 필드만 기록해 대형 프로젝트도 스텝당 0.075ms. 오류 시 턴 전체를 안전하게 되돌립니다.' },
        { title: '정지 시 0 재렌더링 + 이미지 LRU 캐시', body: '정적인 배경과 스탠딩은 0fps 유지. 원본 384MB·틴트 128MB 상한으로 화면의 레이어를 보호합니다.' },
        { title: '다중 캐릭터 무대 + 배경 핫스팟', body: '@show/@hide로 위치·화자 강조를 자동 제어하며 @click은 비용·잠금·가림 대체 선택지까지 지원합니다.' },
        { title: '불러오기 후 Undo + 다회차 메모리', body: 'IndexedDB 저장 슬롯이 최근 10스텝을 함께 보관하며 @remember로 엔딩과 CG 수집을 회차 간 유지합니다.' },
        { title: '내장 다국어 + 부분 패치 MOD', body: '단일 대본과 CSV 번역표로 플레이 중 언어 전환 및 세이브 공유. .zip 모드와 gameVersion 검증을 지원합니다.' },
        { title: '완전한 툴체인 + 모던 프론트엔드 연동', body: 'kitan check 정적+랜덤 탐색 검증, kitan build --itch, VS Code 확장, React·GSAP·WebGL 브리지를 제공합니다.' },
      ],
    },
    footer: {
      left: 'Kitan Engine v0.1.0 — esbuild로 번들링된 완전 오프라인 단일 HTML (실제 Kitan 컴파일러·런타임 내장)',
      right: 'React 19 + React Bits 컴포넌트',
      githubLabel: 'GitHub 저장소',
    },
  },
};
