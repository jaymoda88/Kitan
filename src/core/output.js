/** 段落執行時的輸出端。劇本編譯後的程式只跟這個物件說話。 */

import { runsCode } from './sanitize.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
export const unescapeHtml = (value) => Object.entries(ENTITIES).reduceRight((text, [plain, entity]) => text.replaceAll(entity, plain), String(value));

/** [[文字->網址]]：不是段落，是站外的連結。 */
export const isExternal = (target) => /^(?:https?:\/\/|mailto:)/i.test(target);

const INCLUDE_LIMIT = 40;

/** 數 @include 疊了幾層；互相引用時給看得懂的錯誤。 */
export function deeper(host, name) {
  if (++host.depth > INCLUDE_LIMIT) throw new Error(`@include 疊了超過 ${INCLUDE_LIMIT} 層，「${name}」可能和別的段落互相引用。`);
}

export class Output {
  constructor(engine) {
    this.E = engine;
    this.html = '';
    this.line = 0;
    /** 正在印的網址從哪裡開始，見 url()。 */
    this.from = 0;
    this.dest = null;
    this.passage = null;
    /** 目前在哪幾層 @include 裡，見 Engine.local()。 */
    this.path = [];
    this.depth = 0;
  }

  /** 原樣輸出（作者寫的 HTML）。 */
  w(html) {
    this.html += html;
  }

  /** 輸出數值，一律跳脫。玩家輸入的名字不會變成標籤。 */
  v(value) {
    if (value === undefined || value === null) {
      this.E.warn(`${this.where()} 這裡的表達式沒有值，畫面會留空。`);
      return;
    }
    this.html += escapeHtml(value);
  }

  /** 台詞。speaker 是 NPC 的 id；沒登記過就直接當名字顯示。 */
  say(speaker, mood, text) {
    const who = this.E.npcs.get(speaker);
    const color = who?.color ? ` style="--who:${escapeHtml(who.color)}"` : '';
    this.html += `<p class="m-say"${color}><b class="m-who">${escapeHtml(who?.name ?? speaker)}</b>`;
    if (mood) this.html += `<i class="m-mood">${escapeHtml(mood)}</i>`;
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

  /** 即時區塊只留一個佔位，內容由畫面層接手並持續更新。讀檔後也是靠這個佔位復活。 */
  live(passage, index, tag) {
    const scope = this.path.length ? ` data-scope="${escapeHtml(JSON.stringify(this.path))}"` : '';
    this.html += `<${tag} class="m-live" data-live="${escapeHtml(passage)}|${index}"${scope}></${tag}>`;
  }

  /** 掛載點：畫面層會把登記在 mounts 的元件放進來。 */
  mount(name, props = {}) {
    this.html += `<div class="m-mount" data-mount="${escapeHtml(name)}" data-props="${escapeHtml(JSON.stringify(props))}"></div>`;
  }

  goto(name) {
    this.dest = String(name);
  }

  /**
   * 把另一段併進來。它拿到一份自己的 _變數：看得到外面的，也看得到外面 @for 的（given）；
   * 它改過的會帶回外面。留著那一份，之後重算選項時才不會用到別次引入的值。
   */
  include(name, key, given = {}) {
    const { E, passage, path } = this;
    const outer = E.local(path);
    let own = outer;
    if (key && !E.store.locked) {
      outer[key] = { ...Object.fromEntries(Object.entries(outer).filter(([id]) => !/^[?@]/.test(id))), ...given };
      this.path = [...path, key];
      own = outer[key];
    }
    this.passage = E.passage(name);
    deeper(this, name);
    this.passage.body(E, E.S, own, E.H, this);
    this.depth--;
    this.passage = passage;
    this.path = path;
    if (own === outer) return;
    for (const [id, value] of Object.entries(own)) if (!/^[?@]/.test(id) && !(id in given) && outer[id] !== value) outer[id] = value;
  }

  call(name, args, named) {
    const run = this.E.directives.get(name);
    if (!run) throw new Error(this.E.unknown('指令', `@${name}`, [...this.E.directives.keys()].map((k) => `@${k}`)));
    run.call(this.E, this, args, named);
  }

  where() {
    const { file, name } = this.passage ?? {};
    if (!file) return name ?? '（程式碼）';
    return `${file}${this.line ? `:${this.line}` : ''}（${name}）`;
  }

  /** 收成一段 HTML，順便拿掉條件不成立而留下的空段落。 */
  finish() {
    return this.html.replace(/<p>(?:\s|<br>)*<\/p>/g, '');
  }
}

/**
 * 重算一個即時區塊。node 是它的佔位：live 是「段落|第幾個」，scope 是它在哪一層 @include 裡。
 * 找不到對應的段落（改版後拿掉了）回傳 null。
 */
export function renderLive(engine, { live, scope }) {
  const at = live.lastIndexOf('|');
  const passage = engine.passages.get(live.slice(0, at));
  const render = passage?.lives[Number(live.slice(at + 1))];
  if (!render) return null;
  const o = new Output(engine);
  o.passage = passage;
  o.path = scope ? JSON.parse(scope) : [];
  engine.store.readonly(() => render(engine, engine.S, engine.local(o.path), engine.H, o));
  return o.finish();
}
