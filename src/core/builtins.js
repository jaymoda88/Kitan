import { PRESET_NAMES, hasLayout } from './layout.js';

/** 內建的指令和設定。寫法和外掛完全相同，不喜歡就用同名的蓋掉。 */

export const builtins = {
  /** 玩家的設定。作者可以改（只寫不一樣的地方）、設成 false 拿掉，或加自己的，寫法相同。 */
  settings: {
    閱讀: { type: 'header' },
    size: { label: '文字大小', type: 'range', min: 0.85, max: 1.4, step: 0.05, start: 1 },
    motion: { label: '動態效果', type: 'toggle', on: 'full', off: 'off', start: 'full' },
    theme: { label: '配色', type: 'value', start: null }, // 作者寫了 options 才會出現
    fullscreen: { label: '全螢幕', type: 'toggle', keep: false },
    聲音: { type: 'header' },
    'volume.mute': { label: '靜音', type: 'toggle', start: false },
    'volume.master': { label: '主音量', type: 'range', min: 0, max: 1, step: 0.05, start: 0.7 },
    'volume.bgm': { label: '音樂', type: 'range', min: 0, max: 1, step: 0.05, start: 0.8 },
    'volume.ambient': { label: '環境音', type: 'range', min: 0, max: 1, step: 0.05, start: 0.8 },
    'volume.sfx': { label: '音效', type: 'range', min: 0, max: 1, step: 0.05, start: 1 },
  },

  tags: {
    /** {#setting 難度}：放一條設定的控制項；{#setting} 是全部。自己做設定視窗時用。 */
    setting(o, [id = null]) {
      if (id !== null && !this.settings.rules.has(id)) throw new Error(this.unknown('設定', id, this.settings.rules.keys()));
      o.mount('@setting', { id }, 'span');
    },
    /** {#saves}：存檔清單，還有匯出、匯入、重新開始 */
    saves(o) {
      o.mount('@saves', {}, 'span');
    },
    /** {#continue}、{#continue 接著玩}：讀最近的存檔。還沒有存檔時按不下去 */
    continue(o, [label = null]) {
      o.mount('@continue', { label }, 'span');
    },
    /** {#log}：之前看過的文字，只能看不能按 */
    log(o) {
      o.mount('@log', {}, 'div');
    },
    /** {#mods}：玩家安裝的模組 */
    mods(o) {
      o.mount('@mods', {}, 'span');
    },
  },

  directives: {
    /** @dialog 地圖 title=港區 ／ @dialog close ／ @dialog close all */
    dialog(o, [name, ...args], { title, class: className, close, ...named }) {
      if (name === undefined) throw new Error('@dialog 後面要有段落的名稱，例如 @dialog 地圖。');
      if (name === 'close') return o.close(args[0] === 'all');
      return o.dialog(String(name), { args, named, title: title ?? null, class: className ?? null, close });
    },

    /** @scene 大廳 */
    scene(o, [id]) {
      if (id !== 'none' && !this.scenes.has(id)) throw new Error(this.unknown('場景', id, this.scenes.keys()));
      const next = id === 'none' ? null : id;
      if (this.S._scene === next) return;
      this.S._scene = next;
      this.S._cast = {}; // 換場景後，臨時指定的站位就不算數了。
    },

    /** @cast 顏 spot=吧檯 act=擦吧檯 mark=! ／ @cast 顏 out ／ @cast 顏 auto */
    cast(o, [id, mode], named) {
      if (!this.npcs.has(id)) throw new Error(this.unknown('NPC', id, this.npcs.keys()));
      if (mode === 'auto') delete this.S._cast[id];
      else if (mode === 'out') this.S._cast[id] = { out: true };
      else {
        const { spot, act, mark, label } = named;
        const now = this.whereabouts(id);
        const here = now?.at === this.S._scene ? now : null;
        const next = { spot: spot ?? here?.spot ?? null, act: act ?? here?.act ?? 'idle' };
        if (mark) next.mark = mark;
        if (label) next.label = label;
        this.S._cast[id] = next;
      }
    },

    /** @look 微笑 ／ @look mouth=open ／ @look reset */
    look(o, [preset], named) {
      const looks = this.actors.get(this.S._actor)?.looks ?? {};
      this.posed = true;
      if (preset === 'reset') this.S._look = {};
      else if (preset) {
        if (!looks[preset]) throw new Error(this.unknown('表情組合', preset, Object.keys(looks)));
        this.S._look = { ...looks[preset] };
      }
      Object.assign(this.S._look, named);
    },

    /** @actor 顏：右側換成另一個角色的立繪 */
    actor(o, [id]) {
      if (!this.actors.has(id)) throw new Error(this.unknown('立繪', id, this.actors.keys()));
      this.S._actor = id;
      this.S._look = {};
    },

    /** @layout 戰鬥：整頁換成 layouts/戰鬥.html；@layout default 換回來 */
    layout(o, [name = 'default']) {
      if (!hasLayout(this, name)) throw new Error(this.unknown('版面', name, [...this.layouts.keys(), ...PRESET_NAMES]));
      this.S._layout = name === 'default' ? null : name;
    },

    /** @theme light：換一組顏色，寫在 style.css 的 [data-theme="名稱"]；@theme default 換回來 */
    theme(o, [name = 'default']) {
      this.S._theme = name === 'default' ? null : name;
    },

    /** @advance 30：時間前進 30 分鐘 */
    advance(o, [minutes]) {
      this.advance(Number(minutes));
    },

    /** @restart：這一步結束後從頭開始 */
    restart() {
      this.again = true;
    },

    /** @mount 元件名 key=value …：把登記在 mounts 的元件放進文字裡 */
    mount(o, [name], named) {
      if (!this.mounts.has(name)) throw new Error(this.unknown('元件', name, this.mounts.keys()));
      o.mount(name, named);
    },

    /** @emote 顏 !：頭上冒一下符號（不存檔） */
    emote(o, [id, mark = '!']) {
      this.emit('emote', { id, mark });
    },

    /** @effect shake：整個舞台的瞬間效果（不存檔） */
    effect(o, [name, target = 'app'], named) {
      this.emit('effect', { name, target, ...named });
    },

    /** @bgm 檔案 volume=0.5 fade=3s ／ @bgm pause ／ @bgm stop；@ambient 同理 */
    bgm(o, args, named) {
      this.audio.channel('bgm', args, named);
    },
    ambient(o, args, named) {
      this.audio.channel('ambient', args, named);
    },

    /** @sfx 檔案 volume=0.8 ／ @sfx stop */
    sfx(o, [src], named) {
      this.audio.effect(src, named);
    },

    /** @audio 海浪 play loop fade=3s volume=0.4 ／ @audio :環境 pause */
    audio(o, args, named) {
      this.audio.run(args, [], named);
    },

    /** @playlist 旅店 play shuffle ／ @playlist 旅店 skip */
    playlist(o, [name, ...actions], named) {
      this.audio.playlist(name, actions, named);
    },
  },
};
