/**
 * Kitan 的型別。編輯器靠這個檔在 game.js 裡提示有哪些欄位。
 * test/docs.test.js 會拿它跟程式比對：程式多了欄位、這裡沒寫，測試就會失敗。
 */

/** 會存檔的狀態。放什麼由遊戲決定，底線開頭的是引擎自己用的，只讀不寫。 */
export interface State {
  [name: string]: any;
  /** 目前的段落 */
  readonly _passage: string;
  /** 第幾步，從 1 開始 */
  readonly _turn: number;
  /** 上一個段落 */
  readonly _previous: string | null;
  /** 每個段落來過幾次 */
  readonly _visits: Record<string, number>;
  /** 遊戲時間，從第 1 天 00:00 起算的分鐘數 */
  readonly _time: number;
  /** 亂數走到哪裡 */
  readonly _rng: number;
  /** 目前的場景、立繪、版面、主題 */
  readonly _scene: string | null;
  readonly _actor: string | null;
  /** @show 請上舞台的人，照出場順序。at 是 0 到 100，沒指定是 null */
  readonly _stage: Record<string, { at: number | null; look: Record<string, any>; flip: boolean; from: 'left' | 'right' | 'bottom' | 'none' | null }>;
  /** 舞台上正在說話的人 */
  readonly _talk: string | null;
  readonly _layout: string | null;
  readonly _theme: string | null;
  /** 開著的視窗，最後一個在最上面。用程式畫的不算 */
  /** 匯入來的進度：clean 是沒有可疑的文字，risky 是有像程式的字。不是匯入的就是 null */
  readonly _foreign: 'clean' | 'risky' | null;
  readonly _dialogs: { key: string; name: string; title: string | null }[];
}

/** 固定的值，或是一個算出這個值的函式。 */
type OrFn<T, A extends any[]> = T | ((...args: A) => T);
/** 兩個數字。寫在另一個檔案再 import 進來時，編輯器只看得出是一串數字，也要收。 */
type Pair = [x: number, y: number] | number[];
/** 一個動作，或是幾個輪流播，weight 越大越常出現。 */
type Anims = string | (string | { anim: string; weight?: number })[];

// ---- 數值 ------------------------------------------------------------------

export interface Stat {
  /** 畫面上的名字，不寫就用欄位名 */
  label?: string;
  /** 起始值 */
  start?: number | string;
  min?: OrFn<number, [S: State]>;
  max?: OrFn<number, [S: State]>;
  /** 只收整數 */
  int?: boolean;
  /** 只能是這幾個值 */
  options?: (number | string)[];
  /** 遊戲時間每小時變多少 */
  perHour?: OrFn<number, [S: State, E: Engine]>;
  /** 由其他數值算出來，不能直接改 */
  computed?(S: State): any;
  /** 對應的說法，例如 [[0, '力竭'], [30, '疲倦']] */
  tiers?: [from: number, name: string][] | (number | string)[][];
  /** 怎麼印 */
  format?(value: any, S: State): string;
  /** 低於這個值就用警示色；也可以自己判斷 */
  warn?: number | ((value: any, S: State) => boolean);
  /** 不出現在數值面板 */
  hidden?: boolean;
  /** 什麼時候出現在數值面板 */
  when?(S: State, E: Engine): boolean;
  order?: number;
  color?: string;
  /** 要不要畫條。預設有上下限就畫 */
  bar?: boolean;
}

/** 巢狀欄位的規則。'*' 是「底下每一個」。 */
export type Shape = { [key: string]: Stat | Shape };

// ---- 立繪與場景 ------------------------------------------------------------

export interface Sway { x?: number; y?: number; period?: number; phase?: number }
export interface Frames { count: number; fps?: number }

export interface ActorLayer {
  /** 只用在錯誤訊息，方便認 */
  id?: string;
  z?: number;
  /** assets/ 底下的路徑，{名稱} 會換成目前的差分。給清單就用第一個找得到的 */
  src?: OrFn<string | string[], [S: State, vars: Record<string, any>]>;
  when?(S: State, vars: Record<string, any>, E: Engine): any;
  /** 把灰階圖染色 */
  tint?: OrFn<string | null, [S: State, vars: Record<string, any>]>;
  /** 用另一張圖裁切 */
  mask?: OrFn<string, [S: State, vars: Record<string, any>]>;
  alpha?: OrFn<number, [S: State, vars: Record<string, any>]>;
  x?: OrFn<number, [S: State, vars: Record<string, any>]>;
  y?: OrFn<number, [S: State, vars: Record<string, any>]>;
  blend?: GlobalCompositeOperation;
  /** 橫向排列的逐格動畫 */
  frames?: Frames;
  blink?: { src: string; every?: Pair; for?: number };
  sway?: Sway;
  draw?(ctx: CanvasRenderingContext2D, info: { t: number; S: State; vars: Record<string, any>; w: number; h: number }): void;
}

export interface Actor {
  /** 說話時印的名字，也唸給看不到圖的玩家聽。npcs 有同一個人時以 npcs 為準 */
  name?: string;
  /** 說話時名字的顏色 */
  color?: string;
  size?: Pair;
  pixelated?: boolean;
  fps?: number;
  /** 依狀態算出差分 */
  vars?(S: State, E: Engine): Record<string, any>;
  /** @look 用的表情組合 */
  looks?: Record<string, Record<string, any>>;
  layers?: ActorLayer[];
  /** 立繪底下的說明 */
  describe?: OrFn<string | (string | false | null | undefined)[], [S: State, E: Engine]>;
  /** 自己畫：Live2D、Spine、WebGL。狀態變了會叫 sync；look() 是他現在的差分 */
  mount?(stage: HTMLElement, api: Api, look: () => Record<string, any>): void | { sync?(): void };
}

export interface SceneLayer {
  src?: OrFn<string | string[], [S: State, clock: Clock]>;
  /** 內建 rain splash snow dust steam，或 sceneFx 裡自訂的。其他欄位會原樣交給特效 */
  fx?: string;
  /** 前後順序。NPC 用腳底的 y 來比 */
  z?: number;
  when?(S: State, clock: Clock, E: Engine): any;
  alpha?: OrFn<number, [S: State, clock: Clock]>;
  x?: number;
  y?: number;
  blend?: GlobalCompositeOperation;
  /** 畫在燈光之後，不會被壓暗 */
  glow?: boolean;
  frames?: Frames;
  sway?: Sway;
  draw?(ctx: CanvasRenderingContext2D, info: { t: number; dt: number; S: State; clock: Clock; w: number; h: number }): void;
  [option: string]: any;
}

export interface Spot {
  x: number;
  y: number;
  /** 不寫就用腳底的 y */
  z?: number;
  face?: 'left' | 'right';
  /** NPC 從這裡進出 */
  exit?: boolean;
  /** 走過去要經過的點 */
  via?: Pair[];
}

export interface Light {
  ambient?: string;
  lamps?: { x: number; y: number; r: number; color?: string; flicker?: number }[];
}

export interface Scene {
  name?: string;
  /** 畫布的寬和高，不寫是 [240, 144] */
  size?: Pair;
  pixelated?: boolean;
  layers?: SceneLayer[];
  spots?: Record<string, Spot>;
  /** 可以點的地方，選項用 @click 名稱 連過來。[x, y, 寬, 高]，或多邊形的每一個點 */
  areas?: Record<string, number[] | Pair[]>;
  light?: OrFn<Light | null, [S: State, clock: Clock]>;
  /** 場景底下的說明。不寫就列出在場的人在做什麼 */
  describe?: OrFn<string, [S: State, clock: Clock]>;
}

// ---- NPC 與行動 ------------------------------------------------------------

export interface Whereabouts { at: string; spot?: string; act?: string; mark?: string; label?: string }

export interface Npc {
  name?: string;
  color?: string;
  sprite?: {
    src: OrFn<string, [S: State, E: Engine]>;
    w: number;
    h: number;
    /** 腳底在圖上的位置 */
    foot?: Pair;
    anims?: Record<string, { row?: number; count: number; fps?: number }>;
  };
  /** 沒事做的時候播什麼 */
  idle?: Anims;
  acts?: Record<string, { anim?: Anims; label?: string; mark?: string }>;
  /** 現在在哪、做什麼；不在就回傳 null */
  schedule?(S: State, clock: Clock, E: Engine): Whereabouts | null | undefined;
}

/** 代價：time 是分鐘，其他是數值的名字。負的是扣。 */
export type Cost = Record<string, number>;

export interface Action {
  label?: OrFn<string, [S: State, H: Helpers, E: Engine]>;
  hint?: OrFn<string, [S: State, H: Helpers, E: Engine]>;
  /** 放進選項區的哪一組 */
  group?: string;
  /** 在哪些段落、場景或標籤出現；不寫就是到處都有 */
  where?: string | string[];
  when?(S: State, H: Helpers, E: Engine): any;
  /** 不成立時鎖住，並顯示原因 */
  needs?: [test: (S: State, H: Helpers, E: Engine) => any, reason: OrFn<string, [S: State, H: Helpers, E: Engine]>][];
  cost?: OrFn<Cost | null, [S: State, H: Helpers, E: Engine]>;
  once?: boolean;
  run?(o: Output, S: State, H: Helpers, E: Engine): void;
  goto?: OrFn<string, [S: State, H: Helpers, E: Engine]>;
  /** 點場景的哪裡也能做這件事，和選項底下的 @click 一樣：'窗'、'窗 only' */
  click?: string;
}

// ---- 面板與事件 ------------------------------------------------------------

export interface Panel {
  /** 內建版面有 left center right overlay，也可以是自己版面裡的區 */
  region?: string;
  order?: number;
  title?: string;
  /** 放進 Shadow DOM，樣式互不影響 */
  shadow?: boolean;
  mount?(el: HTMLElement | ShadowRoot, api: Api): any;
}

/** groups.名稱.mount 收到的 props */
export interface GroupProps {
  name: string;
  /** 現在的選項。在 effect 或 useGame 裡叫它，選項變了會通知 */
  items(): { id: string; label: string; html: string; hint: string; costs: string[]; locked: string; key: number | null }[];
  choose(id: string): boolean;
}

/** controls 收到的 props。toggle 的 get 和 set 用 true、false */
export interface ControlProps {
  id: string;
  type: 'toggle' | 'range' | 'list';
  label: string;
  min?: number;
  max?: number;
  step?: number;
  options?: [any, string][];
  get(): any;
  set(value: any): void;
}

/** 面板、元件、文字特效拿到的工具。收掉時，它開的東西會一起收。 */
export interface Api {
  E: Engine;
  S: State;
  H: Helpers;
  /** @mount 後面寫的 key=值 */
  props: Record<string, any>;
  /** 讀到的狀態一變就重跑 */
  effect(run: () => void): void;
  on<K extends keyof Events>(name: K, listener: (payload: Events[K], E: Engine) => void): void;
  on(name: string, listener: (payload: any, E: Engine) => void): void;
  /** 收掉時要做的事 */
  cleanup(run: () => void): void;
  /** 收掉時觸發，可以交給 fetch 或 addEventListener */
  signal: AbortSignal;
  /** 素材的網址；找不到就原樣還你 */
  asset(path: string): string;
  /** 角落的小訊息 */
  notify(text: string, isError?: boolean, detail?: string): void;
  /** 把一段劇本畫在 el 裡，跟著數值更新，裡面的按鈕也能按。第三個是給它的參數 */
  passage(el: HTMLElement | ShadowRoot, name: string | { text: string }, params?: { args?: any[]; [name: string]: any }): void;
  /** 開視窗。給段落或視窗的名稱，跟 @dialog 一樣 */
  dialog(name: string, look?: WindowLook): boolean;
  /** 當場畫一個視窗。回傳關掉它的函式 */
  dialog(what: Dialog | Dialog['mount'], look?: WindowLook): () => void;
  /** 打開內建視窗 */
  open: { saves(): void; settings(): void };
  settings: Settings;
  images: Images;
  /** 共用的動畫迴圈 */
  ticker: Ticker;
  /** 現在是開場、讀檔或回上一步，不要播過場 */
  isCut(): boolean;
  /** 開一份子工具，可以單獨收掉 */
  child(): Api;
  dispose(): void;
}

export interface Images {
  /** 已載入就回傳圖片，否則開始載入並回傳 null */
  get(path: string): HTMLImageElement | null;
  url(path: string): string;
  /** 等到載好；載不到會丟出錯誤 */
  load(path: string): Promise<any>;
  /** 染色、裁切過的圖 */
  styled(path: string, look?: { tint?: string; mask?: string }): CanvasImageSource | null;
  resolve(source: string | string[], vars?: Record<string, any>, label?: string): string | null;
  /** 登記 owner 正在用的圖（每次給完整的一份），記憶體滿了也不會丟；給空的就是不用了 */
  hold(owner: object, looks?: { path?: string | null; tint?: string | null; mask?: string | null; blink?: string | null }[]): void;
  /** 快取佔了多少位元組 */
  readonly memory: { loaded: number; styled: number };
  /** 有圖載完就通知；回傳取消用的函式 */
  onLoad(listener: () => void): () => void;
}

export interface Ticker {
  /**
   * draw 的 moving 是 false 時，代表玩家關掉了動態效果。
   * 回傳 false：不會再動，等 invalidate()。回傳數字：幾毫秒後再畫。不回傳：一直畫。
   * 給了 el，它不在畫面上時就不畫。
   */
  add(stage: { draw(t: number, dt: number, moving: boolean): void | false | number; fps?: number; el?: Element }): { invalidate(): void; stop(): void };
  readonly motion: 'full' | 'off';
}

export interface Settings {
  get(key: 'motion'): 'full' | 'off';
  get(key: 'volume.mute'): boolean;
  get(key: 'size' | 'volume.master' | 'volume.bgm' | 'volume.ambient' | 'volume.sfx'): number;
  get(key: 'fullscreen'): boolean;
  get(key: 'theme'): string | null;
  get(key: string): any;
  /** 值不合規則會丟錯誤，例如選項裡沒有這個 */
  set(key: string, value: any): void;
  /** 回到預設值；不給名稱就是全部 */
  reset(key?: string): void;
  /** 有哪些設定，順序就是畫面上的順序 */
  readonly rules: Map<string, Setting>;
  readonly values: Record<string, any>;
}

/** 玩家的設定。寫在 game.js 的 settings，會自動出現在設定視窗裡。 */
export interface Setting {
  /** 看得出來就不用寫：有 options 是 list，有 min 是 range，start 是 true 或 false 就是 toggle */
  type?: 'toggle' | 'list' | 'range' | 'header' | 'value';
  /** 畫面上的名字，不寫就用欄位名 */
  label?: string;
  /** 底下的小字 */
  desc?: string;
  /** 一開始是什麼 */
  start?: any;
  /** list 的選項：['輕鬆', '普通']，或 { 存起來的值: '顯示的字' } */
  options?: any[] | Record<string, string>;
  min?: number;
  max?: number;
  step?: number;
  /** toggle 打開和關掉時的值，不寫是 true 和 false */
  on?: any;
  off?: any;
  /** 什麼時候出現在畫面上 */
  when?(S: State, E: Engine): any;
  /** false：關掉網頁就忘記 */
  keep?: boolean;
  /** 開機時拿到現在的值 */
  onInit?(value: any, E: Engine): void;
  /** 玩家改了 */
  onChange?(value: any, E: Engine): void;
}

/** 視窗的樣子。其他欄位是給那一段的參數。 */
export interface WindowLook {
  title?: string | null;
  /** 加在視窗上的 CSS class */
  class?: string | null;
  /** false：沒有關閉按鈕，Esc 也關不掉，只能靠裡面的選項離開 */
  close?: boolean;
  args?: any[];
  [param: string]: any;
}

/** 用程式畫的視窗。mount 的 api 多一個 close()；props 是開它的時候給的參數。 */
export interface Dialog {
  title?: string;
  class?: string;
  close?: boolean;
  mount(el: HTMLElement, api: Api & { close(): void }): any;
}

export type TurnInput = { type: 'start' | 'go' | 'act' | 'choice' | 'dialog' | 'timer'; id?: string; name?: string; label?: string };

/** GSAP、anime.js 的動畫、element.animate() 或 Promise 都收。最多等 5 秒。 */
type Wait = (work: PromiseLike<any> | { finished: PromiseLike<any> } | { then: (...args: any[]) => any }) => void;

/** 事件名稱 → 監聽時拿到的東西。 */
export interface Events {
  'start': {};
  'turn:before': { input: TurnInput; o: Output };
  'turn:after': { input: TurnInput; o: Output; first: boolean };
  'turn:done': { input: TurnInput };
  'enter': { passage: Passage; from: string | null; o: Output };
  'render': { el: HTMLElement; passage: string | null; cleanup(run: () => void): void };
  /** 一段文字要收掉了。wait() 收動畫或 Promise，做完才真的拿掉；still 是玩家關了動態 */
  'leave': { el: HTMLElement; passage: string; still: boolean; wait: Wait };
  /** 選項畫好了。fresh 是跟剛才不是同一批 */
  'choices': { el: HTMLElement; fresh: boolean; still: boolean };
  /** 玩家在輸入框按 Enter，但通往那一段的選項鎖住了 */
  'refused': { reasons: string[] };
  /** 要換版面了，做完 wait() 的才換 */
  'layout:leave': { el: HTMLElement; from: string; to: string; still: boolean; wait: Wait };
  'layout': { el: HTMLElement; from: string | null; to: string; still: boolean };
  'time': { from: number; to: number; minutes: number };
  'load': { save: Save };
  'back': {};
  'forward': {};
  'saved': { slot: string };
  'settings': { key: string; value: any };
  'dialog': { name: string; args: any[]; named: Record<string, any>; title?: string | null; class?: string | null; close?: boolean };
  'dialog:open': { name: string; el: HTMLElement };
  'dialog:close': { name: string };
  'refresh': {};
  'effect': { name: string; target: string; [option: string]: any };
  'emote': { id: string; mark: string };
  'sfx': { src: string; volume: number };
  'audio': { what: 'play' | 'pause' | 'stop' | 'end' | 'faded' | 'error'; name: string; key: string };
  'warn': { message: string };
  'error': { error: Error; where: string; input?: TurnInput; soft?: boolean };
}

type Listeners = { [K in keyof Events]?: (payload: Events[K], E: Engine) => void } & { [custom: string]: ((payload: any, E: Engine) => void) | undefined };

// ---- 遊戲定義 --------------------------------------------------------------

/** 遊戲、外掛、模組都是這個形狀。後面的蓋掉前面的，設成 false 就是拿掉。 */
export interface Definition {
  /** 存檔用的識別，上線後不要改 */
  id?: string;
  /** 存檔格式的版本 */
  version?: number;
  /** 遊戲的名字；可以是函式，跟著劇情變 */
  title?: OrFn<string, [S: State, E: Engine]>;
  /** 第一個段落 */
  start?: string;
  /** page：翻頁清掉舊文字。log：一直往下接 */
  flow?: 'page' | 'log';
  /** 可以回上一步幾次；0 是不能回 */
  undo?: number;
  /** true：讀寫沒宣告過的狀態會報錯。不寫就是寫過就算宣告 */
  strict?: boolean;
  /** 每幾步自動存一次；0 是不存 */
  autosave?: number;
  clock?: { day?: number; start?: string; phases?: string[][] };
  layout?: Layout;
  /** 選項的長相：一段 HTML、layouts/ 裡的檔名，或函式。標 data-part="label"（key、cost、hint）的地方會填進去；回傳 null 照原本的 */
  choice?: string | ((item: any, E: Engine) => string | null | undefined);
  /** 選項分組的順序和樣子 */
  groups?: Record<string, {
    order?: number;
    compact?: boolean;
    /** 選了沒有印字的選項，不在文字區留下「› 選了什麼」 */
    quiet?: boolean;
    /** 整組交給自己的元件畫。api.props 是 GroupProps */
    mount?(el: HTMLElement, api: Api & { props: GroupProps }): any;
  }>;
  /** 設定視窗裡的控制項換成自己的。鍵是類型（toggle、range、list）或某一條設定的名稱。api.props 是 ControlProps */
  controls?: Record<string, (el: HTMLElement, api: Api & { props: ControlProps }) => any>;
  /** 一開始的顏色，內建 light；不寫就是深色 */
  theme?: string;
  /** 劇本是用哪種語言寫的，介面也用它：zh-Hant、zh-Hans、en、ja、ko。平常寫在 kitan.json */
  lang?: string;
  /** 換掉介面上的字。左邊寫畫面上看到的那一句 */
  strings?: Record<string, string | ((values: Record<string, any>) => string)>;
  /** 玩家的設定。同名的改內建的，false 拿掉 */
  settings?: Record<string, Setting | false>;
  /** 存檔畫面有幾格、自動存檔留幾份 */
  saves?: {
    slots?: number;
    autos?: number;
    /** 現在准不准存：true，或不准的原因 */
    allow?(S: State, E: Engine): boolean | string;
    /** 寫在存檔格上的說明 */
    note?(S: State, E: Engine): any;
    /** 每一格順便留最近幾步，讀檔後還能往回退。0 是不留。預設 10 */
    history?: number;
    /** 關掉再打開時：ask 先問，auto 直接接最近的存檔，false 連重新整理也從頭 */
    resume?: 'ask' | 'auto' | false;
  };
  /** 聲音的代號、群組、播放清單。檔案放 assets/ 就能用，不一定要寫 */
  audio?: AudioDefinition;
  /** 開場前先載好的素材：true 是全部的圖；清單可以用 *；函式可以等別的東西 */
  preload?: boolean | string | string[] | ((E: Engine) => any);
  /** 劇本裡的 data。平常放 data/ 就好。函式會收到舊的，false 是拿掉 */
  data?: Record<string, any>;

  stats?: Record<string, Stat>;
  shape?: Shape;
  state?: Record<string, any> | (() => Record<string, any>);

  /** 主角的立繪，等於 actors.hero */
  actor?: Actor;
  actors?: Record<string, Actor | false>;
  scenes?: Record<string, Scene | false>;
  npcs?: Record<string, Npc | false>;
  actions?: Record<string, Action | false>;
  panels?: Record<string, Panel | false>;
  /** 用程式畫的視窗。叫 saves 或 settings 就是換掉內建的 */
  dialogs?: Record<string, Dialog | Dialog['mount'] | false>;
  /** 版面名稱 → HTML。平常放 layouts/ 就好，模組要加版面時才用得到 */
  layouts?: Record<string, string | Layout | false>;
  /** @mount 用的元件 */
  mounts?: Record<string, ((el: HTMLElement, api: Api) => any) | false>;
  /** 劇本裡的 @名稱。this 是引擎 */
  directives?: Record<string, ((this: Engine, o: Output, args: any[], named: Record<string, any>) => void) | false>;
  /** 包住內容的 @名稱 … @/名稱。content() 印出包在裡面的東西 */
  blocks?: Record<string, Block | { body: Block } | false>;
  /** 句子裡的 {#名稱 參數} */
  tags?: Record<string, ((this: Engine, o: Output, args: any[], named: Record<string, any>) => void) | false>;
  /** 劇本裡的 fn.名稱() */
  helpers?: Record<string, any>;
  sceneFx?: Record<string, ((layer: SceneLayer, w: number, h: number) => (ctx: CanvasRenderingContext2D, t: number, dt: number) => void) | false>;
  textFx?: Record<string, ((node: HTMLElement, api: Api) => any) | false>;
  /** 路徑 → 網址。平常放 assets/ 就好 */
  assets?: Record<string, string | false>;

  /** 舊存檔怎麼升級 */
  migrations?: Record<number, (state: Record<string, any>, E: Engine) => void>;
  on?: Listeners;
  /** 引擎準備好、還沒開場時執行一次 */
  setup?(E: Engine): void;
  /** 選單以外的操作，給 kitan check 亂走時用。pick(n) 會給 0 到 n-1 */
  probes?: Record<string, ((E: Engine, pick: (count: number) => number) => void) | false>;
  plugins?: (Definition | ((E: Engine) => Definition))[];
  /** 用文字直接加段落。平常放 story/ 就好 */
  story?: string | Passage[];
  /** 改掉已經有的東西：拿到原本的，回傳改好的。給模組用。{ npcs: { 顏: (old) => ({ ...old, color: 'red' }) } } */
  change?: Record<string, Record<string, (old: any) => any>>;
}

// ---- 引擎 ------------------------------------------------------------------

export type Block = (this: Engine, o: Output, args: any[], named: Record<string, any>, content: () => void) => void;

export interface Passage {
  readonly name: string;
  readonly tags: string[];
  readonly file: string;
  readonly line: number;
}

export interface Clock {
  readonly day: number;
  readonly h: number;
  readonly m: number;
  /** 今天過了幾分鐘 */
  readonly minutes: number;
  /** 從第 1 天 00:00 起算的分鐘數 */
  readonly total: number;
  /** 例如 08:15 */
  readonly text: string;
  /** 清晨、白天、黃昏、夜晚，或 clock.phases 自訂的 */
  readonly phase: string;
  between(from: string, to: string): boolean;
  /** 跟 text 一樣，所以劇本裡能直接寫 {clock} */
  toString(): string;
}

/** 劇本裡不用加前綴就能叫的函式。 */
export interface Helpers {
  random(min?: number, max?: number): number;
  randomFloat(min?: number, max?: number): number;
  chance(percent: number): boolean;
  either<T>(...items: T[]): T;
  /** 抽，清單不變。沒寫 count 就回傳一個，不是清單 */
  pick<T>(list: T[]): T;
  pick<T>(list: T[], count: number): T[];
  /** 抽走，清單會少掉 */
  pluck<T>(list: T[]): T;
  pluck<T>(list: T[], count: number): T[];
  /** 洗好的新清單 */
  shuffle<T>(list: T[]): T[];
  /** 來過幾次；給好幾個就回傳最少的那個 */
  visited(...passages: string[]): number;
  /** 上一個段落的名稱，沒有就是空字串 */
  previous(): string;
  /** 幾步之前去過；沒去過是 -1 */
  lastVisited(...passages: string[]): number;
  /** 同時有這些標籤的段落一共來過幾次 */
  visitedTags(...tags: string[]): number;
  /** 目前段落的名稱 */
  passage(): string;
  /** 段落的標籤；不給名稱就是目前這一段 */
  tags(...passages: string[]): string[];
  /** 玩家的設定 */
  setting(name: string): any;
  /** 現在是哪種語言，例如 'en' */
  lang(): string;
  /** data/ 裡的資料表，唯讀 */
  readonly data: Record<string, any>;
  /** 找出第一欄（或 by 那一欄）是 value 的那一列；寫了 column 就只拿那一欄。找不到會丟出錯誤 */
  lookup(table: any, value: any, column?: string, by?: string): any;
  /** 跨周目記憶 */
  recall(name: string, fallback?: any): any;
  readonly clock: Clock;
  npc(id: string): Whereabouts | null;
  present(): Whereabouts[];
  present(id: string): boolean;
  has(list: any, item: any): boolean;
  count<T>(list: T[], item: T | ((one: T) => boolean)): number;
  /** 拿掉第一個符合的；有拿到就是 true */
  removeOne<T>(list: T[], item: T | ((one: T) => boolean)): boolean;
  clamp(value: number, min: number, max: number): number;
  copy<T>(value: T): T;
  num(value: number, digits?: number): string;
  readonly fn: Record<string, any>;
}

export interface Choice {
  id: string;
  label: string;
  group: string | null;
  hint: string | null;
  costs: string[];
  /** 鎖住的原因；可以選就是 null */
  locked: string[] | null;
  /** 已經用 {+ 名稱} 放進文字裡了 */
  placed?: boolean;
  /** 場景上的哪裡也點得到；only 是不用再列在選項區 */
  click?: { at: string; only: boolean };
}

/** 段落執行時的輸出端：directives、事件、E.act 裡的 o。 */
export interface Output {
  /** 印出 HTML */
  w(html: string): void;
  /** 印出一個值，會跳脫 */
  v(value: any): void;
  /** 去另一個段落 */
  goto(passage: string): void;
  /** 這一步結束時開一個視窗 */
  dialog(name: string, look?: { args?: any[]; named?: Record<string, any>; title?: string | null; class?: string | null; close?: boolean }): void;
  /** 關掉最上面的視窗；true 是全部 */
  close(all?: boolean): void;
  /** 印出連結；label 裡用 o.v 或 o.w 印文字 */
  link(target: string, label: () => void): void;
  /** 放一個 mounts 裡的元件 */
  mount(name: string, props?: Record<string, any>): void;
  /** 印出台詞；text 裡用 o.v 或 o.w 印內容 */
  say(speaker: string, mood: string | null, text: () => void): void;
  /** 執行另一個指令 */
  call(name: string, args: any[], named?: Record<string, any>): void;
  /** 印出 {#名稱}：外掛的句中標記，或劇本元件 */
  tag(name: string, args?: any[], named?: Record<string, any>): void;
  /** 把一段文字當成劇本印出來。不要給玩家打的字 */
  kitan(text: any): void;
  /** @deprecated 舊名字，跟 kitan() 一樣 */
  mise(text: any): void;
  /** 記住一件事，下一輪也記得 */
  remember(name: string, value: any): void;
  /** 忘掉；不給名稱是全部 */
  forget(name?: string | null): void;
  readonly passage: Passage;
  /** 正要去的段落；沒有要換段落就是 null */
  readonly dest: string | null;
}

/** 遊戲自己的翻譯：原文 → 譯文。 */
export interface WordTable {
  readonly size: number;
  /** 沒翻的是 undefined。給段落名稱時，先找只給那一段用的譯法 */
  look(text: string, passage?: string): string | undefined;
}

export class Engine {
  constructor(definition: Definition, options?: { plugins?: Definition[]; mods?: (Definition | { id: string; name: string; parts: (Definition | ((E: Engine) => Definition))[] })[]; dev?: boolean; words?: Record<string, string>; lang?: string; table?: WordTable | null; langs?: string[] });

  readonly S: State;
  readonly H: Helpers;
  /** 就是劇本裡的 fn */
  readonly fn: Record<string, any>;
  readonly config: Definition;
  readonly clock: Clock;
  readonly dev: boolean;
  /** 正在執行一步 */
  readonly busy: boolean;
  /** 能不能回上一步 */
  readonly canBack: boolean;
  /** 退回來之後，能不能再往前 */
  readonly canForward: boolean;
  /** 遊戲的名字 */
  readonly title: string;
  readonly settings: Settings;
  /** 發生過的警告 */
  readonly warnings: string[];
  /** 有哪些語言，第一個是原文 */
  readonly langs: string[];
  /** 目前語言的翻譯；玩原文時是 null */
  readonly table: WordTable | null;
  /** 沒裝成功的模組 */
  readonly broken: { mod: any; error: Error }[];
  /** 這一步裡有規則的數值變了多少 */
  readonly deltas: Map<string, { rule: Stat; change: number }>;
  readonly store: Store;
  /** 就是劇本裡的 data，唯讀 */
  readonly data: Record<string, any>;
  /** 跨周目記憶 */
  readonly memory: Memory;
  /** 聲音 */
  readonly audio: Sound;

  readonly passages: Map<string, Passage>;
  readonly actions: Map<string, Action>;
  readonly npcs: Map<string, Npc>;
  readonly scenes: Map<string, Scene>;
  readonly actors: Map<string, Actor>;
  readonly directives: Map<string, Function>;
  readonly blocks: Map<string, Function | { body: Function }>;
  readonly tags: Map<string, Function>;
  /** 劇本裡標了 [元件] 的段落 */
  readonly widgets: Map<string, Passage>;
  /** 標了 [面板] 的段落 */
  readonly boards: Map<string, Passage>;
  /** 標了 [頁首] 或 [頁尾] 的段落 */
  readonly edges: Map<string, Passage>;
  readonly panels: Map<string, Panel | false>;
  readonly dialogs: Map<string, Dialog>;
  readonly mounts: Map<string, Function>;
  readonly sceneFx: Map<string, Function>;
  readonly textFx: Map<string, Function>;
  readonly assets: Map<string, string>;
  readonly layouts: Map<string, string | Layout>;
  readonly probes: Map<string, Function>;
  readonly migrations: Map<number, Function>;

  /** 監聽事件；回傳取消用的函式 */
  on<K extends keyof Events>(name: K, listener: (payload: Events[K], E: Engine) => void): () => void;
  on(name: string, listener: (payload: any, E: Engine) => void): () => void;
  emit(name: string, payload?: any): void;
  /** 從頭開始。給同一個種子，亂數就會一樣 */
  start(seed?: number): boolean;
  /** 前往某個段落，算一步 */
  go(passage: string): boolean;
  /** 做一件算一步的事 */
  act(run: (o: Output) => void, label?: string): boolean;
  back(): boolean;
  /** 退回來之後再往前一步 */
  forward(): boolean;
  /** 一次走好幾步，-3 是退三步 */
  jump(count: number): boolean;
  /** 走過的每一步。at 是 0 的是現在，-1 是上一步 */
  history(): Step[];
  /** 開視窗：段落、dialogs 裡的，或內建的 saves、settings */
  open(name: string, look?: { args?: any[]; named?: Record<string, any>; title?: string | null; class?: string | null; close?: boolean }): boolean;
  /** 關掉最上面的視窗；給 _dialogs 裡的 key 就關那一個，true 是全部 */
  close(which?: string | boolean): boolean;
  /** 現在有哪些選項。視窗裡的要給它的 key */
  menu(key?: string | null): Choice[];
  choose(id: string, key?: string | null): boolean;
  /** 把一段當成面板算一次：現在該顯示什麼、有哪些選項。不改狀態 */
  view(name: string | { text: string } | { name: string; args?: any[]; named?: Record<string, any> }): { html: string; items: Choice[] };
  /** 介面上的字，跟著語言走 */
  t(text: string, values?: Record<string, any>): string;
  /** 狀態或資料裡的字換成目前的語言；沒翻的、不是字的，原樣還你 */
  tr<T>(value: T): T;
  /** 時間前進幾分鐘。只能在一步裡面用 */
  advance(minutes: number): void;
  /** 某個 NPC 現在在哪；不在就是 null */
  whereabouts(id: string): Whereabouts | null;
  /** 目前場景裡有哪些 NPC */
  present(): Whereabouts[];
  /** 素材的網址；外部網址或找不到就是 null */
  asset(path: string): string | null;
  /** 一個 0 到 1 的亂數，跟著存檔走 */
  roll(): number;
  /** 數值照規則印出來的樣子 */
  format(rule: Stat | null, value: any): string;
  /** 數值落在 tiers 的哪一級 */
  tier(id: string): string | null;
  /** 付得起嗎？回傳付不起的原因 */
  shortfalls(cost: Cost | null): string[];
  pay(cost: Cost | null): void;
  /** 給作者看的提醒，玩家看不到 */
  warn(message: string): void;
  /** 回報一個不影響進度的錯誤 */
  fault(error: Error, where: string): void;
}

/** E.history() 的每一項。 */
/** 版面的一塊：面板、段落、layouts/ 裡的 .html 檔名、直接寫的 HTML，或它們的清單。false 是不要這一塊。 */
export type Zone = string | string[] | boolean;

/** 選一個 UI preset，再換掉其中幾塊。沒寫到的照 preset。 */
export interface Layout {
  preset?: '簡潔' | '三欄' | '側欄' | '視覺小說' | '手機' | '書頁' | 'plain' | 'columns' | 'sidebar' | 'novel' | 'phone' | 'book';
  背景?: Zone;
  上?: Zone;
  左?: Zone;
  中?: Zone;
  右?: Zone;
  下?: Zone;
  back?: Zone;
  top?: Zone;
  left?: Zone;
  center?: Zone;
  right?: Zone;
  bottom?: Zone;
  /** 三欄的寬度 */
  columns?: string;
  /** 藏掉哪些內建面板 */
  hide?: string[];
}

export type Track = string | string[] | { src: string | string[]; volume?: number; loop?: boolean; channel?: string };

export interface AudioDefinition {
  tracks?: Record<string, Track | false>;
  groups?: Record<string, string[] | false>;
  lists?: Record<string, (string | { src?: string; name?: string; volume?: number })[] | false>;
  /** 沒寫 fade 時淡入淡出多久：秒數，或 '1.5s' */
  fade?: number | string;
  /** true：切到別的分頁也繼續播 */
  background?: boolean;
}

export interface AudioOptions {
  volume?: number;
  fade?: number | string;
  /** 從多大聲開始變，0 到 1 */
  from?: number;
  time?: number | string;
  loop?: boolean;
  goto?: string;
  channel?: string;
}

export interface AudioInfo {
  name: string;
  playing: boolean;
  paused: boolean;
  muted: boolean;
  loop: boolean;
  volume: number;
  channel: string;
  /** 播到第幾秒 */
  time: number;
  duration: number;
  remaining: number;
  fading: boolean;
  loading: boolean;
  failed: boolean;
}

/** 聲音。寫法跟劇本的 @audio、@playlist 一樣。 */
export interface Sound {
  readonly tracks: Map<string, { sources: string[]; volume: number; loop: boolean; channel: string | null }>;
  readonly groups: Map<string, string[]>;
  readonly lists: Map<string, { name: string; volume: number }[]>;
  run(target: string | string[], actions?: string | string[], options?: AudioOptions): void;
  playlist(name: string, actions?: string | string[], options?: AudioOptions): void;
  /** 沒在播就是 null */
  info(key: string): AudioInfo | null;
  track(name: string): { sources: string[]; volume: number; loop: boolean; channel: string | null } | null;
  install(definition: AudioDefinition): void;
  load(name: string): void;
  unload(name: string): void;
}

/** 跨周目記憶：跟著瀏覽器走，不跟著存檔。劇本的 @remember 和 recall() 就是用它。 */
export interface Memory {
  get(name: string, fallback?: any): any;
  set(name: string, value: any): void;
  delete(name: string): void;
  clear(): void;
  /** 全部的內容，是一份複本 */
  all(): Record<string, any>;
  readonly size: number;
}

export interface Step {
  at: number;
  turn: number;
  type: TurnInput['type'] | 'load';
  /** 選了什麼、點了哪裡 */
  label: string | null;
  passage: string;
}

export interface Store {
  /** 可以退幾步 */
  readonly steps: number;
  /** 退回來之後，還能往前幾步 */
  readonly ahead: number;
  /** 最近一步改了哪些欄位 */
  readonly changes: { path: string; old: any; now: any }[];
  /** 讀一個欄位，路徑用點分開，例如 人.顏.交情 */
  get(path: string): any;
  set(path: string, value: any): void;
  has(name: string): boolean;
  /** 這個欄位的規則 */
  rule(path: string): Stat | null;
  /** 整份狀態的純資料複本 */
  snapshot(): Record<string, any>;
}

// ---- 存檔 ------------------------------------------------------------------

export interface SaveInfo {
  slot: string;
  version: number;
  /** 什麼時候存的（毫秒） */
  when: number;
  place: string;
  clock: string | null;
  turn: number;
  /** write 或 auto 時自己加的欄位 */
  [extra: string]: any;
}
export type Save = Omit<SaveInfo, 'slot'> & { state: Record<string, any> };

/** 在瀏覽器裡是 Kitan.saves。格子的名字是 slot-1、slot-2…… 和 auto-0、auto-1…… */
export class Saves {
  constructor(engine: Engine, options?: { slots?: number; autos?: number; allow?: ((S: State, E: Engine) => boolean | string) | null; note?: ((S: State, E: Engine) => any) | null; history?: number; backend?: any });
  readonly slots: number;
  readonly history: number;
  readonly autos: number;
  readonly rules: { allow: Function | null; note: Function | null };
  /** 現在為什麼不能存；可以存就是 null */
  readonly blocked: string | null;
  /** 等存檔庫打開；kind 是 indexeddb、localstorage 或 memory */
  readonly ready: Promise<{ kind: string }>;
  write(slot: string, extra?: Record<string, any>): Promise<Save>;
  /** 現在不准存就跳過，回傳 null */
  auto(extra?: Record<string, any>): Promise<Save | null>;
  read(slot: string): Promise<void>;
  /** 只看內容，不讀檔 */
  get(slot: string): Promise<Save | null>;
  remove(slot: string): Promise<void>;
  clear(): Promise<void>;
  newest(): Promise<SaveInfo | null>;
  /** 讀最近的那一格；沒有存檔就是 false */
  continue(): Promise<boolean>;
  /** 全部的格子和跨周目記憶 */
  exportAll(): Promise<string>;
  importAll(text: string, options?: { check?: boolean }): Promise<{ slots: string[]; taken: string[] }>;
  /** 可以貼在聊天室的一串字 */
  code(): Promise<string>;
  readCode(text: string): Promise<void>;
  /** 重新整理網頁時用的那一份，一定留著最近幾步 */
  keep(): string;
  resume(text: string): void;
  list(): Promise<SaveInfo[]>;
  /** 目前進度變成一段文字 */
  export(): string;
  /** 讀進一段文字。trusted 只給自己剛匯出的用：不清洗 HTML */
  import(text: string, options?: { trusted?: boolean }): void;
  /** 目前進度變成一個物件，還沒寫進任何地方 */
  pack(extra?: Record<string, any>): Save;
  apply(save: Save, options?: { trusted?: boolean }): void;
}

// ---- 匯出的函式 ------------------------------------------------------------

/** 原樣回傳，只是讓編輯器知道這是遊戲定義。 */
export function defineGame<T extends Definition>(definition: T): T;
/** 標記成有規則的數值。寫在 stats 裡的不用自己加。 */
export function stat(rule?: Stat): Stat;
export function escapeHtml(value: any): string;
/** 建一個 HTML 元素 */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K];
/** 開機。打包工具會自動呼叫 */
export function boot(definition: Definition, options?: { target?: HTMLElement; dev?: boolean; story?: Passage[]; assets?: Record<string, string>; layouts?: Record<string, string>; data?: Record<string, any>; lang?: string; start?: { passage: string; run: string } | null }): Promise<Engine>;

/** 修補劇本的一件事。 */
export type Patch =
  | { find: string | RegExp; replace: string; all?: boolean }
  | { before: string | RegExp; insert: string; all?: boolean }
  | { after: string | RegExp; insert: string; all?: boolean }
  | { top: string }
  | { bottom: string };

export interface ModDefinition extends Omit<Definition, 'version'> {
  name?: string;
  version?: string | number;
  /** 排在這些模組後面、前面 */
  after?: string | string[];
  before?: string | string[];
  /** 沒裝這些就不載入 */
  needs?: string | string[];
  /** 只改某一段的一小部分：{ 廚房: [{ before: '+ 回大廳', insert: '+ 偷吃一口' }] } */
  patch?: Record<string, Patch | Patch[]>;
  /** 翻譯：{ en: { 原文: '譯文' } } */
  langs?: Record<string, Record<string, string>>;
}

/** 玩家裝的模組檔（.js）裡，Kitan 是這個。 */
export interface ModKit {
  /** 把一份定義加進遊戲，寫法和外掛一樣，多幾個模組才有的欄位 */
  mod(definition: ModDefinition | ((E: Engine) => Definition)): void;
  stat: typeof stat;
  escapeHtml: typeof escapeHtml;
  make: typeof make;
}

declare global {
  /** 給主控台和 vendor/ 的傳統 script 用的入口。開機後才有。 */
  var Kitan: {
    engine: Engine;
    saves: Saves;
    settings: Settings;
    /** 玩家裝的模組 */
    mods: any;
    /** 劇本原文；不給名稱是全部，沒有附就是 null */
    source(passage?: string): Promise<string | null>;
  };
  /** @deprecated 舊名字，跟 Kitan 是同一個東西 */
  var Mise: typeof Kitan;
}
