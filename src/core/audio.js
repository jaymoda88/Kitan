/**
 * 聲音：該播什麼記在狀態裡（S._audio），所以讀檔、回上一步都會跟著走。真的發出聲音的是 view/audio.js。
 *
 * S._audio 的鍵是誰在播：'bgm'、'ambient'（@bgm、@ambient），音軌的名稱（@audio），
 * '清單:名稱'（@playlist），':master'（作者控制的總音量）。
 * S._tuned 是沒在播的聲音調好的音量、靜音、循環，下次播的時候用。
 */

import { toRaw } from './store.js';

const CHANNELS = new Set(['bgm', 'ambient']);
const LIST = '清單:';
const MASTER = ':master';
const VERBS = {
  audio: ['play', 'pause', 'stop', 'loop', 'unloop', 'mute', 'unmute', 'load', 'unload'],
  playlist: ['play', 'pause', 'stop', 'skip', 'shuffle', 'unshuffle', 'loop', 'unloop', 'mute', 'unmute', 'load', 'unload'],
  bgm: ['play', 'pause', 'stop', 'loop', 'unloop', 'mute', 'unmute'],
};
const OPTIONS = new Set(['volume', 'fade', 'from', 'time', 'goto', 'channel', 'loop']);
const STATES = {
  all: () => true,
  playing: (one) => !one.paused,
  paused: (one) => Boolean(one.paused),
  muted: (one) => Boolean(one.muted),
  looped: (one, looped) => looped,
};

/** 3、'3s'、'800ms'、'1:30' → 秒。 */
export function seconds(value) {
  if (typeof value === 'number' && value >= 0) return value;
  const text = String(value).trim();
  const clock = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const match = /^(\d+(?:\.\d+)?)(ms|s)?$/.exec(text);
  if (!match) throw new Error(`看不懂時間「${text}」。寫法是 3s、800ms 或 1:30。`);
  return Number(match[1]) / (match[2] === 'ms' ? 1000 : 1);
}

const level = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) throw new Error(`volume 要在 0 到 1 之間，不能是「${value}」。`);
  return number;
};

/** 同一個種子洗出來永遠一樣，所以狀態裡只要記種子，不用記整份順序。 */
function shuffled(count, seed) {
  const list = Array.from({ length: count }, (_, i) => i);
  let x = seed >>> 0;
  for (let i = count - 1; i > 0; i--) {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const j = ((t ^ (t >>> 14)) >>> 0) % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export class Sound {
  #E;
  #fades = new Map(); // 這次的變化要花幾秒。只給畫面層看，不進存檔
  #froms = new Map(); // 這次的變化從多大聲開始
  #count = 0;
  /** 發出聲音的那一邊，由 view/audio.js 接上：{ info(鍵), load(名稱), unload(名稱) } */
  driver = null;

  constructor(engine) {
    this.#E = engine;
    /** 音軌：名稱 → { sources, volume, channel, loop }。檔案可以直接用，不用登記。 */
    this.tracks = new Map();
    /** 群組：名稱 → 音軌的名稱 */
    this.groups = new Map();
    /** 播放清單：名稱 → [{ name, volume }] */
    this.lists = new Map();
    /** 沒寫 fade 時，循環的聲音淡入淡出幾秒。 */
    this.fade = 0.9;
    /** true：切到別的分頁也繼續播。 */
    this.background = false;
  }

  /** game.js、外掛、模組的 audio。 */
  install({ tracks = {}, groups = {}, lists = {}, fade, background } = {}) {
    if (fade !== undefined) this.fade = seconds(fade);
    if (background !== undefined) this.background = Boolean(background);
    const put = (map, name, value, make) => {
      if (value === false) return void map.delete(name);
      if (CHANNELS.has(name) || /^(?:清單)?:|\s/.test(name) || name === '__proto__' || VERBS.playlist.includes(name) || (map === this.groups && Object.hasOwn(STATES, name)) || name === 'master') throw new Error(`audio 裡的「${name}」不能當名稱，換一個。`);
      return void map.set(name, make(value));
    };
    for (const [name, value] of Object.entries(tracks)) {
      put(this.tracks, name, value, (def) => {
        const { src, volume = 1, channel = null, loop = false } = typeof def === 'string' || Array.isArray(def) ? { src: def } : def;
        if (!src?.length) throw new Error(`audio.tracks 的「${name}」要寫檔案：'海浪.mp3' 或 { src: '海浪.mp3' }。`);
        return { sources: [src].flat(), volume: level(volume), channel, loop: Boolean(loop) };
      });
    }
    for (const [name, value] of Object.entries(groups)) put(this.groups, name, value, (list) => [list].flat());
    for (const [name, value] of Object.entries(lists)) {
      put(this.lists, name, value, (list) => {
        if (!Array.isArray(list) || !list.length) throw new Error(`audio.lists 的「${name}」要寫成清單，例如 ['爐火', '夜班.mp3']。`);
        return list.map((one) => (typeof one === 'string' ? { name: one, volume: 1 } : { name: one.name ?? one.src, volume: level(one.volume ?? 1) }));
      });
    }
  }

  /** 音軌的設定。登記過的，或 assets/ 裡的檔案，或外部網址；都不是就回傳 null。 */
  track(name) {
    if (this.tracks.has(name)) return this.tracks.get(name);
    if (typeof name !== 'string' || (!this.#E.assets.has(name) && !/^(?:https?:|data:|blob:)/.test(name))) return null;
    return { sources: [name], volume: 1, channel: null, loop: false };
  }

  /** 前面多寫 assets/ 也認得，跟圖片一樣。 */
  #plain(word) {
    const short = word.replace(/^(?:\.\/)?assets\//, '');
    return short !== word && !this.tracks.has(word) && this.#E.assets.has(short) ? short : word;
  }

  /** 聲音可以叫的名字，打錯字時拿來提示。 */
  names() {
    return [...this.tracks.keys(), ...[...this.#E.assets.keys()].filter((name) => /\.(?:mp3|ogg|oga|opus|m4a|aac|flac|wav|weba|webm|mp4)$/i.test(name))];
  }

  // ---- 看懂指令 -----------------------------------------------------------

  /**
   * 把指令後面的字分成對象和動作。看不懂就丟出錯誤，檢查工具也用這個。
   * 檢查工具會多給：unsure 是 {變數}，要跑起來才知道；known 是劇本裡當場列出來的清單。
   */
  parse(kind, words, { unsure = () => false, known = null } = {}) {
    const verbs = VERBS[kind];
    const rest = words.map((word) => this.#plain(String(word)));
    const targets = [];
    const actions = [];
    const lost = (word) => new Error(this.#E.unknown(kind === 'audio' ? '聲音或動作' : '動作或聲音', word, [...this.names(), ...verbs, ...(kind === 'audio' ? this.#groupNames() : [])]));
    if (kind === 'playlist') {
      const name = rest.shift();
      if (!name) throw new Error('@playlist 後面要有清單的名稱，例如 @playlist 旅店 play。');
      targets.push(name);
      const tracks = [];
      for (const word of rest) {
        if (verbs.includes(word)) actions.push(word);
        else if (this.track(word) || unsure(word)) tracks.push(word);
        else throw lost(word);
      }
      // 當場列出來的清單，停掉之後引擎就不認得它了，所以執行時只有要播才報錯
      const there = this.lists.has(name) || (known ? known.has(name) : LIST + name in this.#E.S._audio || !actions.includes('play'));
      if (!tracks.length && !unsure(name) && !there) throw new Error(`${this.#E.unknown('播放清單', name, this.lists.keys())}可以寫在 game.js 的 audio.lists，或直接列出來：@playlist ${name} 甲.mp3 乙.mp3 play`);
      return { targets, actions, tracks };
    }
    for (const word of rest) {
      if (targets.length && verbs.includes(word)) actions.push(word);
      else if (unsure(word) || this.track(word)) targets.push(word);
      else if (word.startsWith(':')) {
        this.#pick(word);
        targets.push(word);
      } else throw lost(word);
    }
    if (!targets.length) throw new Error('@audio 後面要有聲音的名稱，例如 @audio 海浪.mp3 play loop。');
    return { targets, actions };
  }

  #groupNames() {
    const channels = ['sfx', ...CHANNELS, ...[...this.tracks.values()].map(({ channel }) => channel).filter(Boolean)];
    return [...new Set([...Object.keys(STATES), 'master', ...channels, ...this.groups.keys()])].map((name) => `:${name}`);
  }

  /** ':環境:not(雨)' → 判斷某一個鍵算不算在裡面的函式，和群組列出的音軌。 */
  #pick(text) {
    const match = /^:([^:\s()]+)(?::not\(([^)]*)\))?$/.exec(text);
    if (!match || !this.#groupNames().includes(`:${match[1]}`)) throw new Error(this.#E.unknown('聲音的群組', text, this.#groupNames()));
    const [, name, not] = match;
    const except = (not ?? '').split(/[\s,、]+/).filter(Boolean).map((one) => (one.startsWith(':') ? this.#pick(one) : { has: (key) => key === one }));
    const members = this.groups.get(name) ?? null;
    const has = (key) => {
      const one = this.#E.S._audio[key];
      const inside = Object.hasOwn(STATES, name) ? Boolean(one && STATES[name](one, this.#loops(key, one))) : members ? members.includes(key) : Boolean(one && this.#channel(key, one) === name);
      return inside && !except.some((other) => other.has(key));
    };
    const left = (keys) => keys.filter((key) => !except.some((other) => other.has(key)));
    // every：登記過的每一個，不管有沒有在播。先調音量、先載好時用
    return { has, members: members && left(members), every: name === 'all' ? left([...this.tracks.keys()]) : [] };
  }

  // ---- 動作 ---------------------------------------------------------------

  /** @audio。target 是音軌、檔案、':群組'，或它們的清單；actions 是 'play loop' 這樣的字。 */
  run(target, actions = '', options = {}) {
    const words = [target, typeof actions === 'string' ? actions.split(/\s+/).filter(Boolean) : actions].flat();
    const { targets, actions: verbs } = this.parse('audio', words);
    const given = this.#given(options, verbs, 'audio');
    for (const one of targets) {
      if (one === MASTER) {
        this.#master(verbs, given);
        continue;
      }
      const group = one.startsWith(':') ? this.#pick(one) : null;
      const active = Object.keys(this.#E.S._audio).filter((key) => key !== MASTER);
      // :all play 只接著播已經開始的，不會把登記過的全部放出來
      const keys = !group ? [one] : [...new Set([...(group.members ?? []), ...(verbs.includes('play') ? [] : group.every), ...active.filter(group.has)])];
      for (const key of keys) this.#act(key, verbs, given, CHANNELS.has(key) || key.startsWith(LIST) ? null : key);
    }
  }

  /** @bgm、@ambient：同時只有一首，換歌時舊的淡出、新的淡入。 */
  channel(key, words, options = {}) {
    words = words.map((word) => this.#plain(String(word)));
    const verbs = words.filter((word) => VERBS.bgm.includes(word) && !this.track(word));
    const [name] = words.filter((word) => !verbs.includes(String(word)));
    const given = this.#given(options, verbs, key);
    if (name === undefined) {
      if (!verbs.length && !Object.keys(options).length) throw new Error(`@${key} 後面要有聲音檔，或 stop。`);
      return this.#act(key, verbs, given, null);
    }
    return this.#act(key, ['play', ...verbs.filter((verb) => verb !== 'play')], given, String(name));
  }

  /** @playlist。 */
  playlist(name, actions = '', options = {}) {
    const words = [name, typeof actions === 'string' ? actions.split(/\s+/).filter(Boolean) : actions].flat();
    const { actions: verbs, tracks } = this.parse('playlist', words);
    const given = this.#given(options, verbs, 'playlist');
    const { S } = this.#E;
    const key = LIST + name;
    const old = S._audio[key] ? structuredClone(toRaw(S._audio[key])) : null;
    if (given.fade !== null) this.#fades.set(key, given.fade);
    if (given.from !== null) this.#froms.set(key, given.from);
    if (verbs.includes('stop')) return this.#end(key);
    const names = tracks.length ? tracks : (old?.tracks ?? this.lists.get(name)?.map((one) => one.name) ?? []);
    for (const verb of ['load', 'unload']) if (verbs.includes(verb)) for (const one of names) this.driver?.[verb](one);
    if (verbs.includes('unload')) return this.#end(key, true);
    if (!old && !verbs.includes('play')) return this.#tune(key, verbs, given, true);
    const fresh = !old || (tracks.length && JSON.stringify(old.tracks) !== JSON.stringify(tracks));
    const next = fresh ? { list: name, ...(tracks.length ? { tracks } : {}), i: 0, volume: 1, ...this.#tuned(key) } : old;
    if (verbs.includes('shuffle') && next.seed === undefined) {
      if (!fresh) next.first = this.#order(next).at(next.i % names.length); // 正在播的這首不要斷
      Object.assign(next, { seed: Math.floor(this.#E.roll() * 2 ** 31), i: 0 });
    }
    if (verbs.includes('unshuffle') && next.seed !== undefined) {
      next.i = this.#order(next, Math.floor(next.i / names.length)).at(next.i % names.length);
      delete next.seed;
      delete next.first;
    }
    this.#adjust(next, verbs, given, true);
    if (verbs.includes('skip') && !this.#advance(next)) return this.#end(key);
    S._audio[key] = next;
    return undefined;
  }

  /** @sfx：放完就算，不進狀態。 */
  effect(name, options = {}) {
    if (name === undefined) throw new Error('@sfx 後面要有聲音檔。');
    const track = this.track(name);
    this.#E.emit('sfx', { src: name, volume: level(options.volume ?? 1) * (track?.volume ?? 1) });
  }

  #given(options, verbs, kind) {
    for (const name of Object.keys(options)) if (!OPTIONS.has(name)) throw new Error(this.#E.unknown(`@${kind} 的設定`, name, OPTIONS));
    const has = (name) => options[name] !== undefined && options[name] !== null;
    return {
      volume: has('volume') ? level(options.volume) : null,
      fade: has('fade') ? seconds(options.fade) : null,
      from: has('from') ? level(options.from) : null,
      time: has('time') ? seconds(options.time) : null,
      goto: has('goto') ? String(options.goto) : null,
      channel: has('channel') ? String(options.channel) : null,
      loop: has('loop') ? Boolean(options.loop) : verbs.includes('loop') ? true : verbs.includes('unloop') ? false : null,
    };
  }

  /** 循環、音量、靜音、暫停：每一種聲音都一樣。normal 是沒寫時會不會循環。 */
  #adjust(one, verbs, given, normal) {
    if (given.loop !== null) {
      if (given.loop === normal) delete one.loop;
      else one.loop = given.loop;
    }
    if (given.volume !== null) one.volume = given.volume;
    if (given.channel !== null) one.channel = given.channel;
    if (given.goto !== null) Object.assign(one, { goto: given.goto, from: this.#E.S._passage, ...(normal ? { loop: false } : {}) });
    if (verbs.includes('mute')) one.muted = true;
    if (verbs.includes('unmute')) delete one.muted;
    if (verbs.includes('play')) delete one.paused;
    if (verbs.includes('pause')) one.paused = true;
  }

  /** 停掉。音量、靜音、循環留著，下次再播還是一樣。now 是馬上停，不淡出。 */
  #end(key, now = false) {
    const { S } = this.#E;
    const one = S._audio[key];
    if (now) this.#fades.set(key, 0);
    if (!one) return;
    if (!CHANNELS.has(key)) this.#remember(key, one);
    delete S._audio[key];
  }

  #remember(key, one) {
    const { S } = this.#E;
    const keep = Object.fromEntries(['volume', 'muted', 'loop', 'channel'].filter((id) => one[id] !== undefined && !(id === 'volume' && one[id] === 1)).map((id) => [id, one[id]]));
    if (one.goto !== undefined) delete keep.loop; // 為了播完換段落才不循環的
    if (Object.keys(keep).length) S._tuned[key] = keep;
    else delete S._tuned[key];
  }

  /** 還沒播就先調。 */
  #tune(key, verbs, given, normal) {
    const one = { volume: 1, ...this.#tuned(key) };
    this.#adjust(one, verbs, { ...given, goto: null }, normal);
    this.#remember(key, one);
  }

  #tuned(key) {
    const one = this.#E.S._tuned[key];
    return one && typeof one === 'object' && (one.volume === undefined || Number.isFinite(one.volume)) ? structuredClone(toRaw(one)) : {};
  }

  #act(key, verbs, given, name) {
    const { S } = this.#E;
    if (given.channel !== null && !this.#E.settings.rules.has(`volume.${given.channel}`)) throw new Error(`沒有「${given.channel}」這種音量。可以用的有 ${this.#channels().join('、')}。要自己加，在 game.js 的 settings 寫 'volume.${given.channel}'。`);
    // 沒在播的沒有東西可淡，不要留到下次播才用掉
    if (S._audio[key] || verbs.includes('play')) {
      if (given.fade !== null) this.#fades.set(key, given.fade);
      if (given.from !== null) this.#froms.set(key, given.from);
    }
    if (name !== null) for (const verb of ['load', 'unload']) if (verbs.includes(verb)) this.driver?.[verb](name);
    if (verbs.includes('stop')) this.#end(key);
    if (verbs.includes('unload')) this.#end(key, true);
    if ((verbs.includes('stop') || verbs.includes('unload')) && !verbs.includes('play')) return;
    const old = S._audio[key] ? structuredClone(toRaw(S._audio[key])) : null;
    if (!old && !(verbs.includes('play') && name !== null)) {
      if (name !== null) this.#tune(key, verbs, given, Boolean(this.track(name)?.loop));
      return;
    }
    const fixed = CHANNELS.has(key);
    const fresh = !old || (name !== null && fixed && old.src !== name);
    const next = fresh ? { src: name, volume: 1, ...(fixed ? {} : this.#tuned(key)) } : old;
    if (fixed && verbs.includes('play') && name !== null && given.volume === null) next.volume = 1; // @bgm 檔名 每次都是完整的寫法
    const normal = fixed || next.list !== undefined || Boolean(this.track(next.src)?.loop);
    const resumed = Boolean(old?.paused);
    if (given.goto !== null && !normal) next.loop = false;
    this.#adjust(next, verbs, given, normal);
    // 不循環的再叫一次就是再響一次；指定了秒數就跳過去
    const again = verbs.includes('play') && !resumed && !this.#loops(key, next);
    if (given.time !== null) next.at = given.time;
    else if (again) delete next.at;
    if (given.time !== null || (again && !(fixed && fresh))) next.n = `${S._turn}-${(this.#count += 1)}`;
    S._audio[key] = next;
  }

  #master(verbs, given) {
    const { S } = this.#E;
    if (given.fade !== null) for (const key of Object.keys(S._audio)) this.#fades.set(key, given.fade);
    if (verbs.includes('stop')) for (const key of Object.keys(S._audio)) if (key !== MASTER) this.#end(key);
    const next = { volume: given.volume ?? S._audio[MASTER]?.volume ?? 1 };
    if (verbs.includes('mute') || (S._audio[MASTER]?.muted && !verbs.includes('unmute'))) next.muted = true;
    if (next.volume === 1 && !next.muted) delete S._audio[MASTER];
    else S._audio[MASTER] = next;
  }

  #channels() {
    return [...this.#E.settings.rules.keys()].filter((id) => id.startsWith('volume.') && !['volume.master', 'volume.mute'].includes(id)).map((id) => id.slice(7));
  }

  // ---- 播放清單 -----------------------------------------------------------

  #items(one) {
    return one.tracks?.map((name) => ({ name, volume: 1 })) ?? this.lists.get(one.list) ?? [];
  }

  /** 第幾輪的順序。隨機播放時每一輪都重洗，而且不會連播兩次同一首。 */
  #order(one, round = 0) {
    const count = this.#items(one).length;
    const plain = shuffled(count, 0).sort((a, b) => a - b);
    if (one.seed === undefined || count < 3) return plain;
    const list = shuffled(count, one.seed + round * 7919);
    if (round === 0 && one.first !== undefined) return [one.first, ...list.filter((i) => i !== one.first)];
    if (round > 0 && list[0] === this.#order(one, round - 1).at(-1)) [list[0], list[1]] = [list[1], list[0]];
    return list;
  }

  /** 下一首。播完了又不循環就回傳 false。 */
  #advance(one) {
    const count = this.#items(one).length;
    one.i += 1;
    if (one.i < count || one.loop !== false) return count > 0;
    return false;
  }

  // ---- 給畫面層 -----------------------------------------------------------

  #loops(key, one) {
    return one.loop ?? (CHANNELS.has(key) || one.list !== undefined || Boolean(this.track(one.src)?.loop));
  }

  #channel(key, one) {
    const own = one.channel ?? (one.list === undefined ? this.track(one.src)?.channel : null);
    if (own) return own;
    if (CHANNELS.has(key)) return key;
    if (one.list !== undefined) return 'bgm';
    return this.#loops(key, one) ? 'ambient' : 'sfx';
  }

  /** 現在該播的每一個。volume 還沒有乘上玩家的設定。 */
  wanted() {
    const { S } = this.#E;
    const { volume: master = 1, muted: silent = false } = S._audio[MASTER] ?? {};
    return Object.keys(S._audio).filter((key) => key !== MASTER).flatMap((key) => {
      const one = S._audio[key];
      if (!this.#sane(one)) return [];
      const items = one.list === undefined ? null : this.#items(one);
      if (items && !items.length) return [];
      const item = items ? items[this.#order(one, Math.floor(one.i / items.length)).at(one.i % items.length)] : { name: one.src, volume: 1 };
      return [{
        key,
        name: item.name,
        list: one.list ?? null,
        n: items ? `${one.i}` : (one.n ?? null),
        at: one.at ?? 0,
        loop: !items && this.#loops(key, one),
        lasting: Boolean(items) || this.#loops(key, one),
        channel: this.#channel(key, one),
        volume: one.volume * item.volume * (this.track(item.name)?.volume ?? 1) * master,
        scale: item.volume * (this.track(item.name)?.volume ?? 1) * master,
        muted: silent || Boolean(one.muted),
        paused: Boolean(one.paused),
      }];
    });
  }

  /** 匯入的存檔可能被改過：格式不對的不播，也不替它去抓外面的網址。 */
  #sane(one) {
    if (one === null || typeof one !== 'object' || !Number.isFinite(one.volume)) return false;
    if (one.list !== undefined && (!Number.isInteger(one.i) || one.i < 0 || (one.tracks !== undefined && !Array.isArray(one.tracks)))) return false;
    if (!this.#E.S._foreign) return true;
    const own = (name) => this.tracks.has(name) || this.#E.assets.has(name);
    return one.list === undefined ? own(one.src) : (one.tracks ?? []).every(own);
  }

  /** 這次的變化要花幾秒；沒有指定就是 null。拿過就沒了。 */
  takeFade(key) {
    const fade = this.#fades.get(key) ?? null;
    this.#fades.delete(key);
    return fade;
  }

  /** 這次的變化從多大聲開始；沒有指定就是 null。拿過就沒了。 */
  takeFrom(key) {
    const from = this.#froms.get(key) ?? null;
    this.#froms.delete(key);
    return from;
  }

  /** 播完要換段落的那些。人已經不在那一段就不算。 */
  cues() {
    const { S } = this.#E;
    return Object.keys(S._audio).filter((key) => S._audio[key].goto && S._audio[key].from === S._passage && !S._audio[key].paused);
  }

  /** 播完了，由畫面層通知。清單換下一首，其他的收掉；有寫 goto 就換段落。 */
  ended(key, { failed = false } = {}) {
    const { S } = this.#E;
    if (!S._audio[key] || this.#E.busy) return false;
    const one = structuredClone(toRaw(S._audio[key]));
    if (one.list !== undefined && this.#advance(one)) {
      if (!failed) this.#fades.set(key, 0);
      S._audio[key] = one;
      return true;
    }
    const jump = this.cues().includes(key) ? one.goto : null;
    if (jump === null) {
      this.#end(key);
      return true;
    }
    return this.#E.turn({ type: 'timer', name: null, from: S._passage }, (o) => {
      this.#end(key);
      o.goto(jump);
    });
  }

  /**
   * 現在的狀況。給音軌的名稱、'bgm'、'ambient' 或 '清單:名稱'；沒有在播就是 null。
   * 沒有接上瀏覽器時（測試、檢查工具），time 和 duration 是 0。
   */
  info(key) {
    const one = this.wanted().find((want) => want.key === key);
    if (!one) return null;
    const { name, loop, channel, volume, muted, paused } = one;
    const now = { time: 0, duration: 0, fading: false, loading: false, failed: false, ...this.driver?.info(key) };
    return { name, loop, channel, volume, muted, paused, playing: !paused && !now.loading && !now.failed, ...now, remaining: Math.max(0, now.duration - now.time) };
  }

  /** 先載好，等一下播才不會慢半拍。 */
  load(name) {
    this.driver?.load(name);
  }

  /** 不要了：正在播就停掉，先載好的也丟掉。 */
  unload(name) {
    this.#end(name, true);
    this.driver?.unload(name);
  }
}
