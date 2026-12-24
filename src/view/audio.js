/** 真的發出聲音的地方：照著 E.audio.wanted() 播。該播什麼、播到清單第幾首，都在 core/audio.js。 */

const TYPES = { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg; codecs=opus', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', weba: 'audio/webm', webm: 'audio/webm', mp4: 'audio/mp4' };
const STEP = 40;

export function audioSystem({ E, effect, on, settings, signal, cleanup, notify }) {
  const { audio: sound } = E;
  const voices = new Map(); // 鍵 → 正在播的
  const leaving = new Set(); // 正在淡出、播完就丟的
  const effects = new Set(); // @sfx
  const pool = new Map(); // 先載好的：名稱 → <audio>
  const misses = new Map(); // 清單連續幾首放不出來
  let back = false; // 剛接回進度：瀏覽器擋住聲音時要說一聲，不然玩家以為壞了
  let quiet = false; // 讀檔、回上一步：不循環的聲音不要再響一次

  const get = (id, normal) => settings.get(id) ?? normal; // 作者可能把那一條設定拿掉
  const loudness = (channel, volume, muted = false) => (muted || get('volume.mute', false) ? 0 : Math.min(1, get('volume.master', 1) * get(`volume.${channel}`, 1) * volume));
  const tell = (what, voice) => E.emit('audio', { what, name: voice.name, key: voice.key });

  /** 這個瀏覽器放得出來的排前面。 */
  const urls = (name) => {
    const can = (file) => {
      const type = TYPES[/\.(\w+)(?:[?#].*)?$/.exec(file)?.[1]?.toLowerCase()];
      return !type || new Audio().canPlayType(type) !== '';
    };
    const sources = sound.track(name)?.sources ?? [name];
    return [...sources.filter(can), ...sources.filter((file) => !can(file))].map((file) => E.asset(file) ?? file);
  };

  /** iPhone 不讓網頁改音量，至少要能靜音。 */
  function setVolume(audio, value) {
    audio.volume = Math.max(0, Math.min(1, value));
    audio.muted = value === 0;
  }

  function ramp(voice, to, time, done) {
    clearInterval(voice.timer);
    voice.timer = 0;
    voice.to = to;
    voice.ramps = (voice.ramps ?? 0) + 1;
    const { audio } = voice;
    const from = audio.muted ? 0 : audio.volume;
    if (!(time > 0) || Math.abs(from - to) < 0.001) {
      setVolume(audio, to);
      return void done?.();
    }
    const start = performance.now();
    voice.timer = setInterval(() => {
      const part = Math.min(1, (performance.now() - start) / (time * 1000));
      setVolume(audio, from + (to - from) * part);
      if (part < 1) return;
      clearInterval(voice.timer);
      voice.timer = 0;
      if (!voice.gone) tell('faded', voice);
      done?.();
    }, STEP);
    return undefined;
  }

  function close(voice) {
    clearInterval(voice.timer);
    leaving.delete(voice);
    voice.gone = true;
    voice.audio.pause();
    voice.audio.removeAttribute('src');
    voice.audio.load();
  }

  function drop(voice, time) {
    voices.delete(voice.key);
    voice.gone = true;
    tell('stop', voice);
    leaving.add(voice);
    if (voice.audio.paused) close(voice);
    else ramp(voice, 0, time, () => close(voice));
  }

  /** 開始出聲，再淡入。瀏覽器要玩家先點過一下才准，不准就等下一次點擊。 */
  function play(voice, time) {
    voice.waiting = false;
    voice.stopping = false;
    if (document.hidden && !sound.background) return;
    const { ramps } = voice;
    voice.audio.play().then(
      () => {
        if (voice.gone || voice.stopping) return;
        misses.delete(voice.key);
        tell('play', voice);
        if (voice.ramps === ramps) ramp(voice, voice.to, time); // 等瀏覽器答應的時候又調過音量，就照新的
      },
      (error) => {
        if (error.name !== 'NotAllowedError') return;
        Object.assign(voice, { waiting: true, time });
        if (back && voice.lasting && voice.to > 0) notify(E.t('點一下畫面，聲音就會繼續'));
        back = false;
      },
    );
  }

  function seek(audio, at) {
    if (audio.readyState > 0) audio.currentTime = at;
    else if (at > 0) audio.addEventListener('loadedmetadata', () => void (audio.currentTime = at), { once: true });
  }

  function open(want, to, time, start) {
    const list = urls(want.name);
    const audio = pool.get(want.name) ?? new Audio();
    pool.delete(want.name);
    const voice = { key: want.key, name: want.name, n: want.n, audio, to, timer: 0, paused: want.paused, waiting: false, failed: false, gone: false, lasting: want.lasting, list };
    voices.set(want.key, voice);
    audio.loop = want.loop;
    setVolume(audio, time > 0 ? (start ?? 0) : to);
    audio.addEventListener('ended', () => finish(voice));
    audio.addEventListener('error', () => {
      if (voice.gone) return;
      list.shift();
      if (list.length) {
        [audio.src] = list;
        if (!voice.paused) play(voice, time);
        return;
      }
      voice.failed = true;
      E.warn(`聲音放不出來：${voice.name}`);
      tell('error', voice);
      const count = (misses.get(voice.key) ?? 0) + 1;
      misses.set(voice.key, count);
      // 清單裡的壞檔跳過去；連續太多首都壞就停，不要一直轉
      if (want.list !== null && count > 20) return;
      if (want.list !== null || sound.cues().includes(voice.key)) setTimeout(() => finish(voice, true), 200);
    });
    if (!audio.src) [audio.src] = list;
    if (want.at) seek(audio, want.at);
    if (!want.paused) play(voice, time);
  }

  /** 播完了。有視窗開著時，要換段落的先等等，跟計時一樣。 */
  function finish(voice, failed = false) {
    if (voice.gone || voices.get(voice.key) !== voice || signal.aborted) return;
    if (E.busy || (sound.cues().includes(voice.key) && document.querySelector('dialog[open]'))) return void setTimeout(() => finish(voice, failed), 200);
    voice.over = true;
    if (!failed) tell('end', voice);
    if (!voice.gone) sound.ended(voice.key, { failed });
  }

  function sync() {
    const wants = new Map(sound.wanted().map((want) => [want.key, want]));
    for (const [key, voice] of [...voices]) {
      if (wants.has(key)) continue;
      const time = sound.takeFade(key) ?? (voice.lasting ? sound.fade : 0);
      drop(voice, voice.over ? 0 : time);
    }
    for (const [key, want] of wants) {
      const given = sound.takeFade(key);
      const time = given ?? (want.lasting ? sound.fade : 0);
      const to = loudness(want.channel, want.volume, want.muted);
      const from = sound.takeFrom(key);
      const start = from === null ? null : loudness(want.channel, from * want.scale, want.muted);
      let voice = voices.get(key);
      if (voice && (voice.name !== want.name || (want.list !== null && voice.n !== want.n))) {
        drop(voice, voice.over ? 0 : time);
        voice = null;
      }
      if (!voice) {
        // 一次性的聲音不補播：讀檔、回上一步時早就響過了
        if (want.lasting || !quiet) open(want, to, time, start);
        continue;
      }
      voice.audio.loop = want.loop;
      if (start !== null) setVolume(voice.audio, start);
      if (voice.n !== want.n) {
        voice.n = want.n;
        if (!quiet) {
          voice.over = false;
          seek(voice.audio, want.at);
          if (!want.paused && voice.audio.paused) play(voice, time);
        }
      }
      if (want.paused !== voice.paused) {
        voice.paused = want.paused;
        if (want.paused) {
          voice.stopping = true;
          voice.waiting = false;
          tell('pause', voice);
          ramp(voice, 0, given ?? 0.15, () => voice.audio.pause());
        } else {
          voice.to = to;
          play(voice, given ?? 0.15);
        }
        continue;
      }
      if (want.paused) voice.to = to;
      else if (Math.abs(voice.to - to) > 0.001 || start !== null) {
        if (voice.waiting || voice.audio.paused) voice.to = to;
        else ramp(voice, to, given ?? (quick ? 0.1 : time));
      }
    }
    quiet = false;
  }
  let quick = false; // 玩家正在拉音量：馬上跟上，不要慢慢淡

  effect(sync);
  on('settings', ({ key }) => {
    if (!key.startsWith('volume.')) return;
    quick = true;
    sync();
    quick = false;
    for (const one of effects) setVolume(one.audio, loudness('sfx', one.volume));
  });
  for (const name of ['load', 'back', 'forward']) on(name, () => void (quiet = true));
  on('load', () => void (back = true));
  on('turn:before', () => void (quiet = back = false));

  // 瀏覽器規定要先有一次點擊或按鍵才能出聲
  for (const type of ['pointerdown', 'pointerup', 'keydown']) {
    document.addEventListener(type, () => {
      for (const voice of voices.values()) if (voice.waiting && !voice.paused) play(voice, voice.time);
    }, { signal });
  }

  on('sfx', ({ src, volume }) => {
    if (src === 'stop') {
      for (const { audio } of effects) audio.pause();
      effects.clear();
      return;
    }
    const one = { audio: new Audio(), volume };
    const list = urls(src);
    const done = () => void effects.delete(one);
    one.audio.addEventListener('ended', done);
    one.audio.addEventListener('error', () => {
      list.shift();
      if (list.length) {
        [one.audio.src] = list;
        one.audio.play().catch(() => {});
        return;
      }
      done();
      E.warn(`音效放不出來：${src}`);
    });
    setVolume(one.audio, loudness('sfx', volume));
    effects.add(one);
    [one.audio.src] = list;
    one.audio.play().catch((error) => error.name === 'NotAllowedError' && done());
  });

  document.addEventListener('visibilitychange', () => {
    if (sound.background) return;
    for (const voice of voices.values()) {
      if (document.hidden) voice.audio.pause();
      else if (!voice.paused && !voice.over && !voice.failed) play(voice, 0.3);
    }
  }, { signal });

  sound.driver = {
    info(key) {
      const voice = voices.get(key);
      if (!voice) return {};
      const { audio, failed, waiting, timer } = voice;
      return { time: audio.currentTime || 0, duration: Number.isFinite(audio.duration) ? audio.duration : 0, fading: timer !== 0, loading: !failed && (waiting || (audio.paused && !voice.paused) || audio.readyState < 2), failed };
    },
    load(name) {
      if (pool.has(name) || [...voices.values()].some((voice) => voice.name === name)) return;
      const audio = new Audio();
      audio.preload = 'auto';
      [audio.src] = urls(name);
      audio.load();
      pool.set(name, audio);
    },
    unload(name) {
      const audio = pool.get(name);
      pool.delete(name);
      audio?.removeAttribute('src');
      audio?.load();
    },
  };

  cleanup(() => {
    sound.driver = null;
    for (const voice of [...voices.values(), ...leaving]) close(voice);
    voices.clear();
    for (const { audio } of effects) audio.pause();
  });
}
