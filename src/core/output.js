/** 段落執行時的輸出端。劇本編譯後的程式只跟這個物件說話。 */

import { joinBlocks } from './markup.js';
import { runsCode } from './sanitize.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
export const unescapeHtml = (value) => Object.entries(ENTITIES).reduceRight((text, [plain, entity]) => text.replaceAll(entity, plain), String(value));

/** [[文字->網址]]：不是段落，是站外的連結。 */
export const isExternal = (target) => /^(?:https?:\/\/|mailto:)/i.test(target);

/** -> @dialog 地圖：目標是開視窗。回傳視窗的名稱；不是就回傳 null。 */
export const dialogOf = (target) => /^@dialog\s+(.+)$/s.exec(target)?.[1].trim() ?? null;

/** 視窗裡的 _變數 放在 _local 的這個開頭底下；path 的第一個是它，就表示在視窗裡。 */
export const WINDOW = '@視窗:';
export const windowOf = (path) => (path[0]?.startsWith(WINDOW) ? path[0] : null);

/** 資料裡的文字當劇本印時，它的名稱是這個開頭加上原文。 */
export const TEXT = '@文:';

/** 不改狀態、但真的會做一件事的指令：只能顯示的地方不能用。 */
const ACTS = new Set(['restart', 'sfx', 'emote', 'effect']);

/** 這一段文字還能不能操作：是目前的段落，而且是這一次進來之後才印的。連續模式會走回同一段。 */
export const isCurrent = (S, entry) => entry.passage === S._passage && entry.turn >= (S._seen[S._passage] ?? 0);

const INCLUDE_LIMIT = 40;

/** 數 @include 和元件疊了幾層；互相引用時給看得懂的錯誤。 */
export function deeper(host, name) {
  if (++host.depth > INCLUDE_LIMIT) throw new Error(`@include 和元件疊了超過 ${INCLUDE_LIMIT} 層，「${name}」可能和別的段落互相引用。`);
}

/** 按鈕和它在文字裡的位置，靠這個代號對上。path 是它在哪幾層 @include、元件裡。 */
export const placeKey = (path, id) => JSON.stringify([...path, id]);

/** 引擎自己記在 _變數 旁邊的東西，不會帶進 @include。 */
const isMark = (id) => /^[?@]/.test(id);

export class Output {
  /**
   * base：_變數 放在哪裡。平常是狀態裡的 _local；面板會一直重畫，用自己的一份，不進存檔。
   * H：擲骰子之類的函式。會重畫的地方要給結果固定的那一種。
   */
  constructor(engine, { base = null, H = engine.H } = {}) {
    this.E = engine;
    this.base = base;
    this.H = H;
    this.html = '';
    this.line = 0;
    /** 正在印的網址從哪裡開始，見 url()。 */
    this.from = 0;
    this.dest = null;
    this.passage = null;
    /** 目前在哪幾層 @include 裡，見 Engine.local()。 */
    this.path = [];
    this.depth = 0;
    /** 即時區塊裡不能寫狀態，元件的參數暫時放在這裡。 */
    this.given = null;
    /** 正在跑哪些元件，以及使用它的人包在裡面的內容。 */
    this.frames = [];
    /** 這一次輸出裡第幾個可以點開的東西。 */
    this.nth = 0;
    this.quiet = false;
    this.talk = null; // 舞台上最後說話的人
    this.moods = new Map(); // 舞台上的人 → 台詞裡寫的表情
    /** 這一步要開的視窗，等段落換完才開。 */
    this.dialogs = [];
    /** 剛印的字要寫進哪一個視窗；null 是主要的文字區。 */
    this.stage = null;
    /** 正在跑哪一個自訂指令：{ key, n }。它用 o.kitan() 印的文字靠這個記位置。 */
    this.spot = null;
    /** 資料裡的文字是誰印的，報錯時用。 */
    this.host = '';
    /** 不能寫狀態時，輸入框本來想補上的起始值。 */
    this.wants = [];
  }

  /** 現在連 _變數 都不能寫：@live 裡面。 */
  get fixed() {
    return this.E.store.locked && !this.base;
  }

  /** 原樣輸出（作者寫的 HTML）。 */
  w(html) {
    this.html += html;
  }

  /** 輸出數值，一律跳脫。玩家輸入的名字不會變成標籤。inTag 表示印在標籤的屬性裡。 */
  v(value, inTag = false) {
    if (value === undefined || value === null) {
      if (this.quiet) return;
      const text = `${this.where()} 這裡的表達式沒有值${value === undefined ? '（undefined），可能還沒寫入過，或名稱打錯' : '（null）'}，畫面會留空。`;
      this.E.warn(text);
      if (this.E.dev && !inTag) this.html += `<span class="m-flag" data-at="${escapeHtml(this.at())}" title="${escapeHtml(text)}">?</span>`;
      return;
    }
    this.html += escapeHtml(this.E.tr(value));
  }

  /** 台詞。speaker 是 NPC 的 id；沒登記過就直接當名字顯示。 */
  say(speaker, mood, text) {
    const cast = this.E.actors.get(String(speaker));
    const who = this.E.npcs.get(String(speaker)) ?? cast;
    const color = who?.color ? ` style="--who:${escapeHtml(who.color)}"` : '';
    this.html += `<p class="m-say" data-who="${escapeHtml(speaker)}"${color}><b class="m-who">${escapeHtml(who?.name ?? this.E.tr(speaker))}</b>`;
    const actor = Object.hasOwn(this.E.S._stage, speaker) ? cast : null;
    if (actor) this.talk = String(speaker);
    const posed = Boolean(mood && actor?.looks && Object.hasOwn(actor.looks, mood)); // 表情畫得出來，就不用再印字
    if (posed) this.moods.set(String(speaker), mood);
    if (mood) this.html += `<i class="m-mood${posed ? ' is-posed' : ''}">${escapeHtml(this.E.tr(mood))}</i>`;
    this.html += '<span class="m-line">';
    text();
    this.html += '</span></p>';
  }

  /** 檢查剛印完的網址（從 from 開始）。變數裡如果是 javascript: 之類會執行程式的，就整個拿掉。 */
  url() {
    const url = this.html.slice(this.from);
    if (!runsCode(url)) return;
    this.E.warn(`${this.where()} 這個網址會執行程式，已經拿掉：${url.slice(0, 40)}`);
    this.html = this.html.slice(0, this.from);
  }

  /** 連到段落；寫網址就是連到站外，開新分頁。 */
  link(target, label) {
    if (isExternal(target)) {
      this.html += `<a class="m-link is-external" href="${escapeHtml(target)}" target="_blank" rel="noopener noreferrer">`;
      label();
      this.html += '</a>';
      return;
    }
    this.html += `<button type="button" class="m-link" data-goto="${escapeHtml(target)}">`;
    label();
    this.html += '</button>';
  }

  /** [[文字->段落][程式]]：點下去時，先做那件事再走。要做什麼寫在選單裡，靠代號找到它。 */
  act(id, target, label) {
    this.html += `<button type="button" class="m-link" data-goto="${escapeHtml(target)}" data-act="${escapeHtml(placeKey(this.path, id))}">`;
    label();
    this.html += '</button>';
  }

  /** [[文字??說明]]：target 是段落的名稱；用引號寫的說明直接印好藏在裡面。 */
  tip(target, label, about) {
    this.html += `<span class="m-tip" tabindex="0"${target === null ? '' : ` data-tip="${escapeHtml(target)}"`}>`;
    label();
    if (about) {
      this.html += '<span class="m-tip-text" hidden>';
      about();
      this.html += '</span>';
    }
    this.html += '</span>';
  }

  /** {+ 選項}：留一個洞，畫面層把選項的按鈕放進來。先印上文字，離開這一段之後看得到原本是什麼。 */
  hole(id, label) {
    this.html += `<span class="m-hole" data-hole="${escapeHtml(placeKey(this.path, id))}">`;
    const { html, quiet } = this;
    this.quiet = true;
    try {
      label();
    } catch {
      this.html = html; // 選項的文字要用到後面才設的變數，先留空
    }
    this.quiet = quiet;
    this.html += '</span>';
  }

  /** {#名稱 參數}：外掛的句中標記，或是放在句子裡的元件。 */
  tag(name, args = [], named = {}, key = null) {
    const { E } = this;
    const run = E.tags.get(name);
    if (run) return this.#at(key, () => run.call(E, this, args, named));
    const widget = E.widgets.get(name);
    if (!widget) throw new Error(E.unknownTag(name));
    this.#inside(() => this.#widget(widget, args, named, key), () => `元件「${name}」裡有整塊的東西，放在句子裡會把段落切斷。請自己站一行，寫 @${name}。`);
  }

  /** 把 run 印的東西放進句子裡。 */
  #inside(run, warning) {
    const { html } = this;
    this.html = '';
    run();
    const fresh = inlined(this.finish());
    if (BLOCKS.test(fresh) && html.lastIndexOf('<p>') > html.lastIndexOf('</p>')) this.E.warn(`${this.where()} ${warning()}`);
    this.html = html + fresh;
  }

  /** 跑一個自訂指令。它上次用 o.kitan() 印的先忘掉，再按一次才不會多出一份選項。 */
  #at(key, run) {
    const { spot } = this;
    this.spot = key ? { key, n: 0 } : null;
    if (key && !this.fixed) for (const id of Object.keys(this.scope)) if (id.startsWith(`${key}:文`)) delete this.scope[id];
    run();
    this.spot = spot;
  }

  /**
   * 把一段文字當成劇本印出來：資料表裡的說明、隨機事件。寫法跟 .kitan 段落的內容一樣。
   * inline 表示放在句子裡。key 由編譯器給；自己寫的指令不用給。
   */
  kitan(text, key = null, given = {}, inline = false) {
    if (text === undefined || text === null) return this.v(text);
    const { E, spot, host } = this;
    const here = this.where();
    const piece = E.script(text, here);
    const { line } = this;
    key ??= spot ? `${spot.key}:文${++spot.n}` : TEXT + piece.id;
    this.spot = null;
    this.host = here;
    const run = () => {
      this.insert(piece, key, given);
      this.line = line;
    };
    if (inline) this.#inside(run, () => '這段文字裡有整塊的東西，放在句子裡會把段落切斷。請讓 {kitan: …} 自己站一行。');
    else run();
    this.spot = spot;
    this.host = host;
  }

  /** 舊名字。以前寫的外掛和模組還在叫它。 */
  mise(...args) {
    return this.kitan(...args);
  }

  /** {fx 名稱 設定=值}：沒有設定的由編譯器直接寫好。 */
  fx(name, props) {
    this.html += `<span class="m-fx" data-fx="${escapeHtml(name)}" data-props="${escapeHtml(JSON.stringify(props))}">`;
  }

  /**
   * {reveal 文字}內容{/reveal}：先只印文字，點了才算內容，見 Engine.reveal()。
   * held 是內容會用到的迴圈變數；holes 是內容裡的 {+ 選項}，點開前不要跑到選項區。
   */
  reveal(label, index, held = {}, holes = []) {
    this.#lasting('{reveal}');
    const id = `${this.nest ?? this.E.S._turn}-${++this.nth}`;
    if (Object.keys(held).length) this.scope[`@開:${id}`] = held;
    const at = JSON.stringify([this.passage.name, index, this.path]);
    this.html += `<span class="m-reveal" data-reveal="${escapeHtml(id)}" data-late="${escapeHtml(at)}"><button type="button" class="m-link">`;
    label();
    this.html += '</button>';
    for (const hole of holes) this.html += `<i hidden data-hole="${escapeHtml(placeKey(this.path, hole))}"></i>`;
    this.html += '</span>';
  }

  /** 選項、連結在迴圈裡時，把 _變數 當下的值留給它。見 Engine.kept()。 */
  keep(key, values) {
    if (!this.fixed) this.scope[key] = values;
  }

  /** {slot 名稱}：之後可以用 @replace 換掉裡面的東西。 */
  slot(name, tag) {
    this.#lasting('{slot}');
    this.html += `<${tag} class="m-part" data-slot="${escapeHtml(name)}">`;
  }

  #lasting(what) {
    if (this.E.store.locked) throw new Error(`${what} 不能放在 @live 或面板裡面：那一塊會一直重畫，改過的地方留不住。`);
  }

  /** @replace @append @prepend @remove：改已經印出來的文字。改的是文字紀錄，所以重新整理後還在。 */
  swap(how, name, write) {
    const { html } = this;
    this.html = '';
    write?.();
    const fresh = this.finish();
    this.html = html;
    const next = swapSlot(this.html, how, name, fresh);
    if (next !== null) this.html = next;
    else if (!this.E.retouch((text) => swapSlot(text, how, name, fresh))) this.E.warn(`${this.where()} 畫面上現在沒有叫「${name}」的 {slot}，@${how} 沒有作用。`);
  }

  /** 輸入框。to 是要改哪裡：["S","人物","名字"]；_變數 是 ["T",…]。 */
  field(kind, to, args, named, of, own = null) {
    const { E } = this;
    const { label, enter, text, value: saved, once, ...attrs } = named;
    const spec = { to: this.#place(to), kind };
    const { locked } = E.store;
    /** 補上起始值。這裡不能寫的話先記著，由引擎在這一步結束前補。 */
    const give = (value) => void (locked ? this.wants.push([spec.to, value]) : E.write(spec.to, value));
    for (const flag of args.filter((arg) => FLAGS.has(arg))) attrs[flag] = true;
    args = args.filter((arg) => !FLAGS.has(arg));
    if (kind === 'select' || kind === 'cycle') {
      if (of instanceof Map) of = Object.fromEntries(of);
      // own 是直接寫在後面的選項，照寫的順序：[顯示的字, 值]，沒寫名稱的就是值本身
      const pairs = own ? own.filter(([, value]) => !FLAGS.has(value)).map(([name, value]) => [name ?? String(value), value]) : of && typeof of === 'object' && typeof of[Symbol.iterator] !== 'function' ? Object.entries(of) : [...(of ?? args)].map((value) => {
        if (value === null || typeof value !== 'object') return [String(value), value];
        if (!text || !saved) throw new Error(`選項是物件時，要寫顯示哪個欄位、存哪個欄位：{${kind} $名稱 of 清單 text=名 value=編號}`);
        return [String(value[text]), value[saved]];
      });
      spec.list = pairs;
      if (once) spec.once = true;
      if (!pairs.length) E.warn(`${this.where()} {${kind}} 一個選項都沒有。`);
      else if (!pairs.some(([, value]) => Object.is(value, E.read(spec.to)))) give(pairs[0][1]);
    } else if (kind === 'input' || kind === 'textarea') {
      if (args.length && (E.read(spec.to) ?? '') === '') give(String(E.tr(args[0])));
    } else if (kind === 'check') {
      if (args.length === 1) throw new Error(`{check} 要嘛不寫值（存 true、false），要嘛寫兩個：{check $名稱 沒勾的值 勾了的值}`);
      spec.off = args.length > 1 ? args[0] : false;
      spec.on = args.length > 1 ? args[1] : true;
      // 畫面上是沒勾，狀態就要是沒勾的值
      if (![spec.on, spec.off].some((one) => Object.is(one, E.read(spec.to)))) give(spec.off);
    } else if (kind === 'radio') spec.on = args[0];
    else if (kind === 'number' || kind === 'range') {
      [attrs.min = attrs.min, attrs.max = attrs.max, attrs.step = attrs.step] = args;
      for (const key of ['min', 'max', 'step']) {
        if (attrs[key] === undefined) delete attrs[key];
        else spec[key] = attrs[key] = Number(attrs[key]);
      }
      const now = E.read(spec.to);
      const fit = E.fit(spec, now ?? spec.min ?? 0);
      if (fit !== now) give(fit);
    }
    if (enter) spec.enter = String(enter);

    const type = { input: 'text', number: 'number', range: 'range', check: 'checkbox', radio: 'radio' }[kind];
    const className = `m-input is-${kind}${attrs.class ? ` ${attrs.class}` : ''}`;
    delete attrs.class;
    if (kind === 'radio') attrs.name = placeKey([], spec.to.join('.'));
    const list = Object.entries(attrs).map(([name, value]) => {
      if (/^on/i.test(name)) throw new Error(`輸入框不能寫 ${name}=，要接程式請用面板或元件。`);
      return value === false || value === null || value === undefined ? '' : ` ${escapeHtml(name)}="${value === true ? '' : escapeHtml(name === 'placeholder' || name === 'title' ? E.tr(value) : value)}"`;
    }).join('');
    const head = `class="${escapeHtml(className)}"${list} data-input="${escapeHtml(JSON.stringify(spec))}"`;
    // 會重畫的地方不印目前選了哪個，由畫面層補上：印了的話，每選一次整個選單都會被換掉。
    const now = locked ? -1 : spec.list?.findIndex(([, value]) => Object.is(value, E.read(spec.to)));
    const html =
      kind === 'textarea' ? `<textarea ${head}></textarea>`
      : kind === 'cycle' ? `<button type="button" ${head}>${escapeHtml(E.tr(spec.list[now]?.[0] ?? ''))}</button>`
      : kind === 'select' ? `<select ${head}>${spec.list.map(([name], i) => `<option value="${i}"${i === now ? ' selected' : ''}>${escapeHtml(E.tr(name))}</option>`).join('')}</select>`
      : `<input type="${type}" ${head}>`;
    if (label === undefined) this.html += html;
    else this.html += `<label class="m-ask">${kind === 'check' || kind === 'radio' ? `${html} ${escapeHtml(E.tr(label))}` : `${escapeHtml(E.tr(label))} ${html}`}</label>`;
  }

  /** <input bind="$名稱">：作者自己寫的輸入框，種類由畫面層看標籤決定。 */
  bind(to) {
    this.html += ` data-input="${escapeHtml(JSON.stringify({ to: this.#place(to) }))}"`;
  }

  #place([root, ...keys]) {
    if (root === 'T' && this.base) throw new Error(`面板會一直重畫，_變數 留不住。輸入框請綁 $名稱，不要綁 _${keys[0]}。`);
    return root === 'T' ? ['T', ...this.path, ...keys] : ['S', ...keys];
  }

  /** @timer、@every：時間到了，畫面層會叫引擎跑一步。換段落就全部取消。 */
  timer(ms, every, index, label = null) {
    this.E.S._timers.push({ id: `${this.E.S._turn}-${++this.nth}`, at: this.passage.name, index, path: [...this.path], ms, every, label });
  }

  /** @stop：停掉這一段所有的計時，或只停叫這個名字的。 */
  stop(label = null) {
    const { S } = this.E;
    const here = windowOf(this.path);
    S._timers = S._timers.filter((one) => windowOf(one.path) !== here || (label !== null && one.label !== label));
  }

  /** @remember：記住一件事，下一輪也記得。 */
  remember(name, value) {
    this.#only('@remember');
    this.E.memory.set(name, value);
  }

  /** @forget 名稱；null 是全部忘掉。 */
  forget(name = null) {
    this.#only('@forget');
    if (name === null) this.E.memory.clear();
    else this.E.memory.delete(name);
  }

  #only(what) {
    if (this.E.store.locked) throw new Error(`${what} 不能寫在面板、提示框和 @live 裡，那裡會一直重畫。請放在選項底下。`);
  }

  endless(line, limit) {
    this.line = line;
    throw new Error(`@while 轉了 ${limit} 圈還沒停。條件裡用到的數值，迴圈裡有沒有改到？`);
  }

  /** 即時區塊只留一個佔位，內容由畫面層接手並持續更新。讀檔後也是靠這個佔位復活。 */
  live(passage, index, tag) {
    if (this.given || this.base) {
      // 元件放在 @live 裡，或是在面板裡：外面那一塊本來就會整塊重算，這裡直接印。
      this.html += `<${tag}>`;
      this.E.piece(passage).lives[index](this.E, this.E.S, this.scope, this.H, this);
      this.html += `</${tag}>`;
      return;
    }
    const scope = this.path.length ? ` data-scope="${escapeHtml(JSON.stringify(this.path))}"` : '';
    this.html += `<${tag} class="m-live" data-live="${escapeHtml(passage)}|${index}"${scope}></${tag}>`;
  }

  /** 掛載點：畫面層會把登記在 mounts 的元件放進來。 */
  /** tag 是外面那一層用什麼標籤；放在句子裡要用 span。 */
  mount(name, props = {}, tag = 'div') {
    this.html += `<${tag} class="m-mount" data-mount="${escapeHtml(name)}" data-props="${escapeHtml(JSON.stringify(props))}"></${tag}>`;
  }

  goto(name) {
    const target = String(name);
    const dialog = dialogOf(target);
    if (dialog !== null) this.dialog(dialog);
    else if (target === '@close') this.close();
    else if (target === '@back') throw new Error('-> @back 會整步退回去，不能跟別的事一起做。請單獨寫在一個選項或連結上。');
    else this.dest = target === '@return' ? this.E.returning() : target;
  }

  /** 把一段開成視窗。args、named 是給它的參數：一般段落用 _args 和 _名稱 讀，元件照 @args。 */
  dialog(name, { args = [], named = {}, title = null, class: className = null, close = true } = {}) {
    if (this.E.store.locked) throw new Error('這裡只能顯示，不能開視窗。請放在選項底下。');
    this.E.window(name); // 沒有這個視窗就在這裡報錯，行號才對
    this.dialogs.push({ name, args, named, title, class: className, close: close !== false });
  }

  /** 關掉最上面的視窗；all 是全部。 */
  close(all = false) {
    this.E.shut(all);
  }

  /**
   * 把另一段併進來。它拿到一份自己的 _變數：看得到外面的，也看得到外面 @for 的（given）；
   * 它改過的會帶回外面。留著那一份，之後重算選項時才不會用到別次引入的值。
   */
  include(name, key, given = {}) {
    this.insert(this.E.passage(name), key, given);
  }

  /** keep：它改過的 _變數 要不要帶回外面。 */
  insert(piece, key, given = {}, keep = true) {
    const { E, passage, path } = this;
    const { name } = piece;
    const outer = this.scope;
    let own = outer;
    if (key && !this.fixed) {
      outer[key] = { ...Object.fromEntries(Object.entries(outer).filter(([id]) => !isMark(id))), ...given, '?of': name };
      this.path = [...path, key];
      own = outer[key];
    }
    this.passage = piece;
    deeper(this, name);
    piece.body(E, E.S, own, this.H, this);
    this.depth--;
    this.passage = passage;
    this.path = path;
    if (own === outer || !keep) return;
    for (const [id, value] of Object.entries(own)) if (!isMark(id) && !(id in given) && outer[id] !== value) outer[id] = value;
  }

  /** 目前的 _變數。 */
  get scope() {
    return this.given ?? this.E.local(this.path, this.base ?? undefined);
  }

  /** @名稱。依序找：指令、外掛的區塊、劇本裡的元件。content 是包在 @名稱 和 @/名稱 中間的內容。 */
  call(name, args, named, key, content) {
    const { E } = this;
    const run = E.directives.get(name);
    if (ACTS.has(name) && E.store.locked) throw new Error(`@${name} 不能寫在面板、提示框和 @live 裡，那裡會一直重畫。請放在選項底下。`);
    if (run && !content) return this.#at(key, () => run.call(E, this, args, named));
    const block = E.blocks.get(name);
    if (block) {
      if (!content) throw new Error(`@${name} 是一整塊的，要用 @/${name} 收尾。`);
      return this.#at(key, () => (block.body ?? block).call(E, this, args, named, () => {
        if (this.dest !== null) return;
        // 內容真的印出來過，裡面的選項才算數。
        if (!this.fixed) this.scope[`?${key}`] = true;
        content();
      }));
    }
    const widget = E.widgets.get(name);
    if (widget) return this.#widget(widget, args, named, key, content);
    if (run) throw new Error(`@${name} 不能包內容，後面不用寫 @/${name}。`);
    const known = [...E.directives.keys(), ...E.blocks.keys(), ...E.widgets.keys()].map((id) => `@${id}`);
    throw new Error(`${E.unknown('指令', `@${name}`, known)}${content ? '它有自己的收尾，可能是外掛的區塊，少裝了外掛？' : ''}`);
  }

  /** 元件的參數 → 它自己的那一份 _變數。沒有寫 @args 的一般段落，給什麼就有什麼。 */
  params(widget, args = [], named = {}) {
    const { E } = this;
    if (!widget.params) return { ...Object.fromEntries(Object.entries(named).map(([id, value]) => [id.replace(/^_/, ''), value])), args, '?of': widget.name };
    const own = { args, '?of': widget.name };
    const params = widget.params ?? [];
    const names = params.map(([id]) => id);
    for (const id of Object.keys(named)) if (!names.includes(id.replace(/^_/, ''))) throw new Error(`元件 @${widget.name} 沒有叫「${id}」的參數。${names.length ? `它有：${names.join('、')}。` : '它沒有寫 @args。'}`);
    for (const [i, [id, fallback]] of params.entries()) {
      if (id in named || `_${id}` in named) own[id] = named[id] ?? named[`_${id}`];
      else if (i < args.length) own[id] = args[i];
      else if (fallback) own[id] = fallback(E, E.S, own, this.H);
      else throw new Error(`元件 @${widget.name} 少了參數 _${id}。`);
    }
    // 一次性選項用「哪個元件、給了什麼」來認，跟放在第幾個無關。
    own['?id'] = `(${args.map((value) => (value !== null && typeof value === 'object' ? '' : String(value))).join()})`;
    return own;
  }

  /** 元件有自己的一份 _變數，只看得到參數；改了不會影響外面。 */
  #widget(widget, args, named, key, content) {
    const { E, passage, path, line, given } = this;
    const own = this.params(widget, args, named);
    if (this.fixed || key === null) this.given = own;
    else {
      this.scope[key] = own;
      this.path = [...path, key];
    }
    this.frames.push({ content, passage, path, given, line });
    this.passage = widget;
    deeper(this, widget.name);
    widget.body(E, E.S, this.scope, this.H, this);
    this.depth--;
    this.frames.pop();
    this.passage = passage;
    this.path = path;
    this.given = given;
    this.line = line;
  }

  /** @content：放進使用元件的人包在裡面的內容。內容看到的是他那邊的變數。 */
  content() {
    const frame = this.frames.pop();
    if (frame?.content) {
      const { passage, path, given, line } = this;
      Object.assign(this, { passage: frame.passage, path: frame.path, given: frame.given, line: frame.line });
      frame.content();
      Object.assign(this, { passage, path, given, line });
    }
    if (frame) this.frames.push(frame);
  }

  where() {
    return whereIs(this.passage, this.line, this.host);
  }

  /** 檔名:行號。開發面板靠它找原文。 */
  at() {
    const { file } = this.passage ?? {};
    return file ? `${file}${this.line ? `:${this.line}` : ''}` : '';
  }

  /** 收成一段 HTML，順便拿掉條件不成立而留下的空段落。 */
  finish() {
    return joinBlocks(this.html.replace(/<p>(?:\s|<br>)*<\/p>/g, ''));
  }
}

/** 段落的哪一行，給人看的。host 是印出這段文字的地方。 */
export function whereIs(passage, line, host = '') {
  const { file, name } = passage ?? {};
  if (name?.startsWith(TEXT)) return `${host}${host ? ' 印的' : '資料裡的'}文字「${brief(name.slice(TEXT.length))}」第 ${line || 1} 行`;
  if (!file) return name ?? '（程式碼）';
  return `${file}${line ? `:${line}` : ''}（${name}）`;
}

export const brief = (text, limit = 16) => {
  const flat = text.trim().replace(/\s+/g, ' ');
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
};

/** 輸入框後面單獨寫的這幾個字，是開關，不是值。 */
const FLAGS = new Set(['autofocus', 'required', 'disabled', 'readonly']);

/** 這些寫在 {select} 後面時是屬性，其他的 名字=值 是選項。 */
export const FIELD_ATTRS = /^(?:id|class|title|style|disabled|required|size|autofocus|aria-.+|data-.+)$/;

// ---------------------------------------------------------------------------
// 改已經印出來的文字
// ---------------------------------------------------------------------------

/** 不能放進 <p> 的標籤。 */
const BLOCKS = /<(?:div|p|h[1-6]|[uod]l|table|blockquote|pre|hr|section|article|aside|figure|form|details|header|footer|main|nav|fieldset)\b/i;
const ATTRS = `(?:"[^"]*"|'[^']*'|[^>"'])*`;

/** html[from] 是一個開頭標籤，回傳 { inner, end }：內容從哪裡開始、整個標籤到哪裡結束。 */
export function element(html, from) {
  const name = /^<([\w-]+)/.exec(html.slice(from, from + 40))[1];
  const tags = new RegExp(`<(/?)${name}\\b${ATTRS}>`, 'gi');
  tags.lastIndex = from;
  let depth = 0;
  let inner = from;
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    if (match.index === from) inner = tags.lastIndex;
    depth += match[1] ? -1 : 1;
    if (depth === 0) return { inner, close: match.index, end: tags.lastIndex };
  }
  return { inner, close: html.length, end: html.length };
}

/** 換掉所有叫 name 的 {slot}。一個都沒有就回傳 null。 */
export function swapSlot(html, how, name, fresh) {
  const mark = `data-slot="${escapeHtml(name)}"`;
  let found = false;
  for (let at = html.indexOf(mark); at >= 0; at = html.indexOf(mark, at)) {
    found = true;
    const from = html.lastIndexOf('<', at);
    const { inner, close, end } = element(html, from);
    if (how === 'remove') {
      html = html.slice(0, from) + html.slice(end);
      at = from;
      continue;
    }
    const text = html.startsWith('<span', from) ? inlined(fresh) : fresh;
    const old = html.slice(inner, close);
    const next = how === 'append' ? old + text : how === 'prepend' ? text + old : text;
    html = html.slice(0, inner) + next + html.slice(close);
    at = inner + next.length;
  }
  return found ? html : null;
}

/** 放進句子裡的內容不能有 <p>，換成換行。 */
function inlined(html) {
  const open = [];
  return html.trim().replace(/<\/p>\s*<p>/g, '<br>').replace(/<p(\s[^>]*)?>|<\/p>/g, (tag, attrs) => {
    if (tag === '</p>') return open.pop() ? '</span>' : '';
    open.push(attrs);
    return attrs ? `<span${attrs}>` : '';
  });
}

/** 這段 HTML 裡叫 id 的 {reveal} 要印哪一段的第幾個內容：[段落, 第幾個, 位置]。舊存檔的內容直接藏在 HTML 裡，沒有這個。 */
export function lateReveal(html, id) {
  const late = new RegExp(`data-reveal="${escapeHtml(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" data-late="([^"]*)"`).exec(html)?.[1];
  return late === undefined ? null : JSON.parse(unescapeHtml(late));
}

/** 點開 {reveal}：換成內容。fresh 是剛算好的；不給就用藏在 HTML 裡的。找不到就回傳 null。 */
export function openReveal(html, id, fresh = null) {
  const at = html.indexOf(`data-reveal="${escapeHtml(id)}"`);
  if (at < 0) return null;
  const from = html.lastIndexOf('<', at);
  const whole = element(html, from);
  if (fresh === null) {
    const hidden = html.indexOf('<span hidden>', element(html, whole.inner).end);
    if (hidden < 0 || hidden > whole.end) return null;
    const { inner, close } = element(html, hidden);
    fresh = html.slice(inner, close);
  } else fresh = inlined(fresh);
  return `${html.slice(0, from)}<span class="m-revealed" data-revealed="${escapeHtml(id)}">${fresh}</span>${html.slice(whole.end)}`;
}

/**
 * 重算一個即時區塊。node 是它的佔位：live 是「段落|第幾個」，scope 是它在哪一層 @include 裡。
 * 找不到對應的段落（改版後拿掉了）回傳 null。
 */
export function renderLive(engine, { live, scope }) {
  const at = live.lastIndexOf('|');
  const passage = engine.piece(live.slice(0, at));
  const render = passage?.lives[Number(live.slice(at + 1))];
  if (!render) return null;
  const o = new Output(engine, { H: engine.steady(live) });
  o.passage = passage;
  o.path = scope ? JSON.parse(scope) : [];
  try {
    engine.store.readonly(() => render(engine, engine.S, engine.local(o.path), o.H, o));
  } catch (error) {
    error.where ??= o.where();
    throw error;
  }
  return o.finish();
}

/**
 * 目前這一段看得到的文字，即時區塊也算進去。stage 是視窗的 key；不給就是主要的文字區。
 * 即時區塊平常由畫面層執行；要知道「洞」在不在畫面上，或檢查工具要看全文時，就在這裡跑一遍。
 */
export function visibleText(engine, stage = null) {
  const { S } = engine;
  let html = '';
  let broken = null;
  const add = (text) => {
    html += text;
    for (const [, live, scope] of text.matchAll(/data-live="([^"]+)"(?: data-scope="([^"]+)")?/g)) {
      try {
        add(renderLive(engine, { live: unescapeHtml(live), scope: scope && unescapeHtml(scope) }) ?? '');
      } catch (error) {
        broken = error;
      }
    }
  };
  if (stage) for (const entry of S._dialogs.find((one) => one.key === stage)?.log ?? []) add(entry.html);
  else for (const entry of S._log) if (isCurrent(S, entry)) add(entry.html);
  return { html, broken };
}
