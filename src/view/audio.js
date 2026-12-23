/** 聲音：bgm、ambient 兩條循環軌道跟著狀態走（讀檔會接回來），sfx 放完就算。 */

const FADE = 900;

export function audioSystem({ E, S, effect, on, settings }) {
  const playing = new Map();
  let unlocked = false;

  const level = (channel, volume) => settings.get('volume.master') * settings.get(`volume.${channel}`) * volume;

  function fade(track, to, done) {
    clearInterval(track.timer);
    const from = track.audio.volume;
    const start = performance.now();
    track.timer = setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / FADE);
      track.audio.volume = Math.min(1, Math.max(0, from + (to - from) * p));
      if (p === 1) {
        clearInterval(track.timer);
        done?.();
      }
    }, 40);
  }

  function sync() {
    for (const channel of ['bgm', 'ambient']) {
      const want = S._audio[channel];
      const now = playing.get(channel);
      if (now && now.src !== want?.src) {
        playing.delete(channel);
        fade(now, 0, () => now.audio.pause());
      }
      if (!want) continue;
      const volume = level(channel, want.volume);
      if (now?.src === want.src) {
        fade(now, volume);
        continue;
      }
      const audio = new Audio(E.assets.get(want.src) ?? want.src);
      audio.loop = true;
      audio.volume = 0;
      const track = { src: want.src, audio };
      playing.set(channel, track);
      if (unlocked) audio.play().then(() => fade(track, volume), () => {});
    }
  }

  effect(sync);
  on('settings', sync);

  // 瀏覽器規定要先有一次點擊或按鍵才能出聲。
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    for (const [channel, track] of playing) {
      track.audio.play().then(() => fade(track, level(channel, S._audio[channel]?.volume ?? 1)), () => {});
    }
  };
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, unlock, { once: true });

  on('sfx', ({ src, volume }) => {
    if (!unlocked) return;
    const audio = new Audio(E.assets.get(src) ?? src);
    audio.volume = Math.min(1, level('sfx', volume));
    audio.play().catch(() => E.warn(`音效放不出來：${src}`));
  });
  document.addEventListener('visibilitychange', () => {
    for (const { audio } of playing.values()) document.hidden ? audio.pause() : unlocked && audio.play().catch(() => {});
  });
}
