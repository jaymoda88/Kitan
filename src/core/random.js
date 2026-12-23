/** 可重現的亂數：種子放在狀態裡，讀檔、回上一步都會得到同樣的結果。 */

export function step(seed) {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [next, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h | 0;
}

/** 由一個「給我 0~1」的函式做出整組好用的工具。 */
export function dice(next) {
  const random = (a = 1, b) => {
    if (b === undefined) [a, b] = [0, a];
    return Math.floor(next() * (b - a + 1)) + a;
  };
  return {
    random,
    chance: (percent) => next() * 100 < percent,
    either: (...items) => {
      const pool = items.length === 1 && Array.isArray(items[0]) ? items[0] : items;
      return pool[Math.floor(next() * pool.length)];
    },
  };
}
