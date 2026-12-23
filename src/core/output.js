/** 段落執行時的輸出端。劇本編譯後的程式只跟這個物件說話。 */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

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
    this.dest = null;
    this.passage = null;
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

  link(target, label) {
    this.html += `<button type="button" class="m-link" data-goto="${escapeHtml(target)}">`;
    label();
    this.html += '</button>';
  }

  /** 即時區塊只留一個佔位，內容由畫面層接手並持續更新。讀檔後也是靠這個佔位復活。 */
  live(passage, index, inline) {
    const tag = inline ? 'span' : 'div';
    this.html += `<${tag} class="m-live" data-live="${escapeHtml(passage)}|${index}"></${tag}>`;
  }

  /** 掛載點：畫面層會把登記在 mounts 的元件放進來。 */
  mount(name, props = {}) {
    this.html += `<div class="m-mount" data-mount="${escapeHtml(name)}" data-props="${escapeHtml(JSON.stringify(props))}"></div>`;
  }

  goto(name) {
    this.dest = String(name);
  }

  include(name) {
    const passage = this.E.passage(name);
    const outer = this.passage;
    this.passage = passage;
    deeper(this, name);
    passage.body(this.E, this.E.S, this.E.S._local, this.E.H, this);
    this.depth--;
    this.passage = outer;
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
