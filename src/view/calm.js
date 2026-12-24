/**
 * 很多套件會自己問瀏覽器「玩家要不要少一點動態」。玩家在遊戲設定裡的選擇也要算數，
 * 所以這一題由遊戲的設定回答；其他的 matchMedia 照舊。
 */

const ASKED = /^\s*\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)\s*$/i;

export function answerMotion({ E, effect, cleanup }) {
  const { settings } = E;
  if (!settings.rules.has('motion')) return; // 作者拿掉這條設定：聽系統的
  const real = globalThis.matchMedia;
  let calm = E.store.untracked(() => settings.get('motion')) !== 'full';
  const answers = new Map(); // 同一題給同一個物件，元件問幾次都不會越積越多

  class Answer extends EventTarget {
    constructor(media, wants) {
      super();
      Object.assign(this, { media, wants, onchange: null });
    }
    get matches() {
      return calm === this.wants;
    }
    addListener(run) {
      if (run) this.addEventListener('change', run);
    }
    removeListener(run) {
      this.removeEventListener('change', run);
    }
  }

  globalThis.matchMedia = function matchMedia(query) {
    const asked = ASKED.exec(query);
    if (!asked) return real.call(globalThis, query);
    const wants = asked[1]?.toLowerCase() !== 'no-preference';
    if (!answers.has(wants)) answers.set(wants, new Answer(`(prefers-reduced-motion: ${wants ? 'reduce' : 'no-preference'})`, wants));
    return answers.get(wants);
  };
  cleanup(() => (globalThis.matchMedia = real));

  effect(() => {
    const next = settings.get('motion') !== 'full';
    if (next === calm) return;
    calm = next;
    for (const answer of answers.values()) {
      const event = Object.assign(new Event('change'), { matches: answer.matches, media: answer.media });
      answer.onchange?.(event);
      answer.dispatchEvent(event);
    }
  });
}
