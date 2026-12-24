# API

寫 `game.js`、面板、外掛時會用到的東西。只寫劇本不用看這一頁。

| 名字 | 是什麼 | 哪裡拿得到 |
|---|---|---|
| `E` | 引擎 | 幾乎每個函式的最後一個參數；網頁主控台是 `Kitan.engine` |
| `S` | 狀態，劇本裡的 `$名稱` 就是 `S.名稱` | 同上，`E.S` |
| `H` | 骰子之類的工具，`E.H` | `actions`、面板 |
| `o` | 這一步的輸出，用來印字、換段落 | 指令、事件、`E.act` |
| `api` | 面板專用的工具 | `mount(el, api)` |
| `Kitan.saves` | 存檔 | 網頁裡任何地方，開機後才有 |
| `Kitan.settings` | 玩家的設定 | 同上；面板裡是 `settings` |

## 狀態

直接讀寫 `S.體力`、`S.人.顏.交情`。請在一步裡面改，才能回上一步、也才會自動存檔。指令、事件、`actions` 的 `run` 本來就在一步裡面；面板要包在 `E.act()` 裡。

引擎自己的欄位用底線開頭，可以讀，不要改。劇本裡也讀得到，例如 `{$_passage}`、`{$_turn}`：

| 欄位 | 內容 |
|---|---|
| `_passage` | 目前的段落 |
| `_turn` | 第幾步 |
| `_previous` | 上一個段落 |
| `_visits` | 每個段落來過幾次 |
| `_scene` `_actor` `_layout` `_theme` | 目前的場景、立繪、版面、主題 |
| `_stage` `_talk` | 舞台上有誰（`{ 顏: { at, look, flip, from } }`）、正在說話的是誰 |
| `_time` | 遊戲時間，從第 1 天 00:00 起算的分鐘數 |
| `_rng` | 亂數走到哪裡 |
| `_dialogs` | 開著的視窗，最後一個在最上面。每個有 `key` `name` `title` |
| `_foreign` | 這一份進度是不是匯入來的：`null` 不是，`'clean'` 是、但沒有可疑的文字，`'risky'` 裡面有像程式的字，那些字不會當劇本跑 |

## `E`：引擎

### 推進遊戲

| 寫法 | 作用 |
|---|---|
| `E.go('段落')` | 前往某一段，算一步。`E.go('@return')` 是回到上一個段落 |
| `E.act((o) => { … }, '說明')` | 做一件算一步的事，能回上一步，也會自動存檔。說明會像選過的選項一樣留在文字上方，可以不寫 |
| `E.choose(id)` | 選一個選項，面板和視窗裡的也可以 |
| `E.menu()` | 現在有哪些選項。每個有 `id` `label` `group` `hint` `costs` `locked`。`placed` 是已經用 `{+ 名稱}` 放進文字裡了，自己畫選單時要跳過 |
| `E.back()` `E.forward()` | 回上一步、再往前一步。`E.canBack` `E.canForward` 是能不能，`E.store.steps` `E.store.ahead` 是還有幾步 |
| `E.jump(-3)` | 一次走好幾步 |
| `E.history()` | 走過的每一步：`at` `turn` `label` `passage`。`at` 是 0 的是現在，拿去給 `E.jump()` |
| `E.open('地圖', { title: '港區' })` | 開視窗。也收 `dialogs` 裡的、`saves`、`settings`。參數寫 `args: ['羅盤']` 或 `named: { 價: 9 }` |
| `E.close()` | 關掉最上面的視窗，`E.close(true)` 是全部。不算一步 |
| `E.start()` | 從頭開始。給同一個種子 `E.start(42)`，亂數就會一樣 |
| `E.advance(30)` | 時間前進 30 分鐘。只能在一步裡面用 |
| `E.busy` | 正在執行一步。這時不能再叫 `go` `act` `back` `start` |

做事的這幾個，成功會回傳 `true`。

### 查東西

| 寫法 | 作用 |
|---|---|
| `E.passages` | 全部段落。`E.passages.has('廚房')`、`E.passages.get('廚房').tags` |
| `E.fn` | `helpers` 裡的函式。`E.fn.名稱 = …` 可以再加，`delete E.fn.名稱` 可以拿掉 |
| `E.clock` | 現在的時間，見[時鐘](#時鐘) |
| `E.whereabouts('顏')` | 這個人在哪、在做什麼；不在就是 `null` |
| `E.present()` | 目前場景裡有哪些人 |
| `E.asset('圖.png')` | 素材的網址；找不到或本來就是外部網址時是 `null` |
| `E.tier('體力')` | 數值落在 `tiers` 的哪一級 |
| `E.format(E.store.rule('體力'), 5)` | 照規則印出來的樣子 |
| `E.shortfalls({ 體力: -18 })` | 付不起的原因；付得起是空的。`E.pay()` 真的扣掉 |
| `E.roll()` | 0 到 1 的亂數，跟著存檔走。請用它，不要用 `Math.random()`，否則讀檔重來會不一樣 |
| `E.view('背包')` | 把一段當面板算一次，不改狀態。回傳 `html` 和 `items`（選項）。`E.view({ text: '**字**' })` 是把一段文字當劇本 |
| `E.settings` | 玩家的設定，見[下面](#玩家設定) |
| `E.t('存檔')` | 介面上的字，跟著語言走。`E.t('第 {n} 天', { n: 3 })` 會填空。遊戲自己的[翻譯](game.md#多種語言)也查得到 |
| `E.tr(值)` | 把狀態或資料裡的字換成目前的語言，沒翻的原樣還你。`E.tr(S.天氣)` |
| `E.langs` | 這款遊戲有哪些語言，第一個是原文。現在用的是 `E.config.lang` |
| `E.table` | 目前語言的翻譯表，玩原文時是 `null`。平常用 `E.t()` 和 `E.tr()` 就好 |
| `E.broken` | 這次沒裝成功的模組：`[{ mod, error }]` |
| `E.data` | [資料表](story.md#資料表)，唯讀 |
| `E.title` | 遊戲的名字 |
| `E.config` | 整體設定，例如 `E.config.flow` |
| `E.deltas` | 這一步裡每個數值變了多少 |
| `E.dev` | 是不是 `kitan dev` |

`E.actions` `E.npcs` `E.scenes` `E.actors` `E.directives` `E.blocks` `E.tags` `E.widgets`（劇本裡做的元件）`E.boards`（標 `[面板]` 的段落）`E.edges`（標 `[頁首]` `[頁尾]` 的）`E.dialogs` `E.panels` `E.mounts` `E.sceneFx` `E.textFx` `E.assets` `E.layouts` `E.probes` `E.migrations` 和 `E.passages` 一樣，都是 JavaScript 的 `Map`：用 `.get()` `.has()` `.set()` `.delete()`，要篩選就寫 `[...E.passages.values()].filter((p) => p.tags.includes('夜'))`。

遊戲進行中加段落：

```js
import { compileNow } from 'kitan/core';
for (const passage of compileNow(':: 新房間\n剛剛才蓋好。')) E.passages.set(passage.name, passage);
```

### 事件與回報

| 寫法 | 作用 |
|---|---|
| `E.on('time', (資料, E) => { … })` | 監聽事件，回傳取消用的函式。有哪些事件見 [game.js](game.md#事件) |
| `E.emit('名稱', 資料)` | 發一個自己的事件 |
| `E.warn('說明')` | 給作者看的提醒，出現在開發面板和 `kitan check`。全部的在 `E.warnings` |
| `E.fault(錯誤, '在哪裡')` | 回報不影響進度的錯誤，玩家會看到通知 |

### `E.memory`：跨周目記憶

劇本的 `@remember` 和 `recall()` 就是用它。跟著瀏覽器走，不跟著存檔。

| 寫法 | 作用 |
|---|---|
| `E.memory.get('破關', false)` | 讀。沒記過就是第二個值 |
| `E.memory.set('破關', true)` | 記。只能放純資料 |
| `E.memory.delete('破關')` `E.memory.clear()` | 忘掉一項、全部忘掉 |
| `E.memory.all()` `E.memory.size` | 全部的內容（複本）、有幾項 |

在一步裡面記的，整步成功才算數。

### 聲音

`E.audio`。寫法跟[劇本](story.md#聲音)的 `@audio`、`@playlist` 一樣，只是分成三格：對象、動作、設定。

```js
E.audio.run('海浪', 'play loop', { fade: 3, volume: 0.4 });
E.audio.run(':環境', 'pause');
E.audio.playlist('旅店', 'play shuffle');
const { time, duration } = E.audio.info('海浪');
```

| 寫法 | 作用 |
|---|---|
| `E.audio.run(對象, 動作, 設定)` | 就是 `@audio`。對象可以是代號、檔名、`':群組'`，或它們的清單 |
| `E.audio.playlist(名稱, 動作, 設定)` | 就是 `@playlist` |
| `E.audio.info('海浪')` | 現在的狀況，沒在播就是 `null`。有 `name` `playing` `paused` `muted` `loop` `volume` `channel` `time` `duration` `remaining` `fading` `loading` `failed`。背景音樂是 `'bgm'`，清單是 `'清單:旅店'` |
| `E.audio.load('海浪')` `E.audio.unload('海浪')` | 先載好、不要了（正在播就停掉） |
| `E.audio.tracks` `E.audio.groups` `E.audio.lists` | 登記過的，都是 `Map` |
| `E.audio.track('海浪')` | 一個聲音的設定；`assets/` 裡的檔名也行。沒有就是 `null` |
| `E.audio.install({ tracks, groups, lists })` | 遊戲進行中再登記，寫法跟 `game.js` 的 `audio` 一樣 |

- 在 `E.act` 裡面叫，回上一步會跟著退。在外面叫也可以，不算一步，適合做播放器的按鈕。
- 播完要做事，聽 `audio` 事件：`E.on('audio', ({ what, name }) => { if (what === 'end') … })`。
- `info` 裡的時間不會自己更新畫面，要顯示進度就用 `ticker` 一直讀。

### `E.store`：狀態庫

用路徑讀寫：`E.store.get('人.顏.交情')`、`E.store.set('人.顏.交情', 3)`。`E.store.has('體力')` 是有沒有這個狀態，`E.store.rule('體力')` 是它的規則，`E.store.snapshot()` 是整份狀態的複本，`E.store.changes` 是最近一步改了哪些欄位，每個有 `path` `old` `now`。

## `o`：輸出

| 寫法 | 作用 |
|---|---|
| `o.w('<p>字</p>')` | 印出 HTML |
| `o.v(值)` | 印出一個值，會跳脫。玩家輸入的東西一律用這個 |
| `o.goto('段落')` | 去另一段。`o.dest` 是正要去的那一段，沒有就是 `null` |
| `o.dialog('地圖', { title: '港區' })` | 這一步結束時開視窗。參數寫 `args` `named` |
| `o.close()` | 關掉視窗，`o.close(true)` 是全部 |
| `o.link('段落', () => o.w('字'))` | 印出連結 |
| `o.mount('元件', { 大小: 3 })` | 放一個 `mounts` 裡的元件 |
| `o.say('顏', '微笑', () => o.w('你來了。'))` | 印出台詞 |
| `o.call('scene', ['廚房'])` | 執行另一個指令。具名的寫在第三個：`o.call('bgm', ['雨.mp3'], { volume: 0.5 })` |
| `o.tag('圖示', ['鑰匙'], { size: 24 })` | 印出外掛的句中標記，或劇本元件 |
| `o.kitan(文字)` | 把一段文字當劇本印出來，選項也會出現。不要給玩家打的字。舊名字 `mise` 也能用 |
| `o.remember('破關', true)` `o.forget('破關')` | 跨周目記憶。`o.forget()` 是全部忘掉 |
| `o.passage` | 目前的段落，有 `name` 和 `tags` |

自己的指令：

```js
directives: {
  // @獎勵 金錢 30 原因=掃地
  獎勵(o, [名稱, 數量], { 原因 }) {
    if (!this.store.has(名稱)) throw new Error(`沒有「${名稱}」這個數值`);
    this.S[名稱] += Number(數量);
    o.w(`<p class="獎勵">因為${原因}，${名稱} +${數量}</p>`);
  },
},
```

`this` 就是 `E`。丟出錯誤會讓整步還原，並指出劇本第幾行。

## 面板的 `api`

`mount(el, api)` 的第二個參數，文字特效也收得到。面板收掉時，它開的東西會一起收。

| 成員 | 作用 |
|---|---|
| `E` `S` `H` | 引擎、狀態、工具 |
| `props` | `@mount` 後面寫的 `key=值`。文字特效拿到的是 `{fx 名稱 key=值}` 的設定 |
| `effect(() => { … })` | 裡面讀到的狀態一變就重跑 |
| `on('事件', …)` | 和 `E.on` 一樣，但會自動取消 |
| `cleanup(() => { … })` | 收掉時要做的事 |
| `signal` | 收掉時觸發的 `AbortSignal` |
| `asset('圖.png')` | 素材的網址；找不到就原樣還你 |
| `notify('文字')` | 角落的小訊息。第二個參數給 `true` 是錯誤的樣子，第三個是詳細內容 |
| `passage(el, '背包', { 件數: 8 })` | 把一段劇本畫在 `el` 裡，跟著數值更新，裡面的按鈕也能按。第三個是給它的參數。`passage(el, { text: '**字**' })` 是把一段文字當劇本 |
| `dialog('地圖', { title: '港區' })` | 開視窗，其他欄位是給它的參數 |
| `dialog({ title, mount(el, { close }) { … } })` | 當場畫一個視窗。回傳關掉它的函式 |
| `open.saves()` `open.settings()` | 打開存檔、設定視窗 |
| `settings` | 玩家的設定，見下面 |
| `images` | 圖片工具：`get(路徑)` 載好了就給圖、沒載好給 `null`，`styled(路徑, { tint, mask })` 是染色過的，`resolve([路徑, 備用])` 找第一個存在的，`url(路徑)` 是網址，`load(路徑)` 等到載好，`onLoad(…)` 有圖載完就通知。快取滿了會丟掉最久沒用的；一直要用的圖用 `hold(自己, [{ path, tint, mask }])` 登記，每次給完整的一份，不用了就 `hold(自己)`。`memory` 是目前佔幾個位元組 |
| `ticker` | 共用的動畫迴圈：`ticker.add({ fps: 30, draw(t, dt, moving) { … } })`，回傳 `invalidate()` 和 `stop()`。`draw` 回傳 `false` 是不會再動，等 `invalidate()` 才畫；回傳數字是幾毫秒後再畫；不回傳就一直畫。加上 `el: 畫布`，它不在畫面上時就不畫。分頁看不到時會停；玩家關掉動態效果時 `moving` 是 `false` |
| `isCut()` | 現在是開場、讀檔或回上一步，不要播過場 |
| `child()` `dispose()` | 開一份可以單獨收掉的工具、把它收掉 |

## 時鐘

`E.clock` 和劇本裡的 `clock` 一樣：

| 欄位 | 內容 |
|---|---|
| `day` | 第幾天 |
| `h` `m` | 幾點、幾分 |
| `text` `toString()` | `08:15`。劇本裡直接寫 `{clock}` 也是印這個 |
| `phase` | 清晨、白天、黃昏、夜晚 |
| `minutes` | 今天過了幾分鐘 |
| `total` | 從第 1 天 00:00 起算的分鐘數 |
| `between('20:00', '02:00')` | 現在在不在這段時間裡，可以跨午夜 |

## 存檔

`Kitan.saves`。格子的名字是 `slot-1`、`slot-2`……（手動）和 `auto-0`、`auto-1`……（自動）。

| 寫法 | 作用 |
|---|---|
| `await saves.write('slot-1', { 備註: '決戰前' })` | 存檔。第二個可以不寫，寫了會一起存，`list()` 看得到 |
| `await saves.auto()` | 存一份自動存檔，輪流蓋掉最舊的。現在不准存就跳過，回傳 `null` |
| `await saves.read('slot-1')` | 讀檔 |
| `await saves.get('slot-1')` | 只看內容，不讀檔。空的就是 `null` |
| `await saves.newest()` | 最近存的那一格的摘要，沒有就是 `null` |
| `await saves.continue()` | 讀最近的那一格。沒有存檔就回傳 `false` |
| `await saves.remove('slot-1')` `await saves.clear()` | 刪掉一格、全部刪掉 |
| `await saves.list()` | 全部存檔的摘要：`slot` `when` `place` `clock` `turn` `version`，加上自己存的備註 |
| `saves.export()` | 目前進度變成一段文字 |
| `saves.import(文字)` | 讀進一段文字。裡面的 HTML 會先清洗；`saves.import(文字, { trusted: true })` 不清洗，只能用在自己剛匯出的 |
| `saves.pack()` `saves.apply(存檔)` | 和上面兩個一樣，但用物件，不是文字 |
| `await saves.exportAll()` | 全部的格子和跨周目記憶包成一段文字 |
| `await saves.importAll(文字)` | 讀進整包，回傳寫了哪幾格 `slots`、蓋掉哪幾格 `taken`。第二個給 `{ check: true }` 就只看不寫 |
| `await saves.code()` `await saves.readCode(文字)` | 目前進度變成一串可以貼上的字、讀進那串字 |
| `saves.blocked` | 現在為什麼不能存，可以存就是 `null`。`saves.rules` 是 `game.js` 寫的 `allow` 和 `note` |
| `saves.keep()` `saves.resume(文字)` | 重新整理網頁時用的那一份，一定留著最近幾步。只能讀自己剛留的。平常存進格子的步數看 `saves.history` |
| `saves.slots` `saves.autos` | 手動有幾格、自動留幾份 |
| `(await saves.ready).kind` | 存在哪：`indexeddb` `localstorage`，或 `memory`（這個瀏覽器不讓存，關掉就沒了） |

常用的組合：

```js
const list = await Kitan.saves.list();
const 有沒有 = list.some((save) => save.slot === 'slot-1');
const 自動有幾份 = list.filter((save) => save.slot.startsWith('auto')).length;
```

## 玩家設定

`settings.get('size')`、`settings.set('size', 1.2)`、`settings.reset('size')`。改了會立刻生效並記住，跟存檔分開。`reset()` 不給名稱是全部回復預設。`settings.rules` 是有哪些設定，`settings.values` 是現在的值。

| 名稱 | 內容 |
|---|---|
| `size` | 文字大小，1 是原本 |
| `motion` | `full` 或 `off` |
| `theme` | 玩家選的配色，沒選是 `null` |
| `language` | 玩家選的語言。改了會重新載入網頁，回到同一頁 |
| `fullscreen` | 是不是全螢幕。只能在玩家按下去的當下改，瀏覽器才會答應 |
| `volume.mute` | 靜音 |
| `volume.master` `volume.bgm` `volume.ambient` `volume.sfx` | 音量，0 到 1 |

自己的設定寫在 [`game.js`](game.md#玩家的設定)，會出現在設定視窗。沒宣告的名稱也能存，只是玩家看不到。改了會發出 `settings` 事件。

## 從 `kitan` 匯入

| 名稱 | 作用 |
|---|---|
| `defineGame` | 原樣回傳，只是讓編輯器提示欄位 |
| `make('div', 'class', '文字')` | 建一個 HTML 元素 |
| `escapeHtml(字)` | 把 `<` `>` 之類的跳脫 |
| `stat({ min: 0 })` | 標記成有規則的數值。寫在 `stats` 裡的不用自己加 |
| `boot(定義, { target })` | 開機。不給 `target` 就放進 `id="kitan"` 的元素，沒有就放進 `<body>`。打包工具會自動呼叫，要嵌進別的網頁才會用到 |
| `Engine` `Saves` | 引擎本體，寫測試時可以不開網頁直接用 |

玩家裝的模組檔不能 `import`，改用 `Kitan.mod()`、`Kitan.make()`、`Kitan.escapeHtml()`、`Kitan.stat()`。

瀏覽器的主控台裡，`Kitan.engine` 是引擎，`Kitan.saves`、`Kitan.settings`、`Kitan.mods` 是存檔、設定、模組。`await Kitan.source('廚房')` 印出那一段的劇本原文。
