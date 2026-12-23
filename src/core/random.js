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
  const index = (list) => Math.floor(next() * list.length);
  const either = (...items) => {
    const pool = items.length === 1 && Array.isArray(items[0]) ? items[0] : items;
    return pool[index(pool)];
  };
  /** 拿走 n 個。沒寫 n 就拿一個，直接回傳它。 */
  const take = (list, n) => {
    const one = () => list.splice(index(list), 1)[0];
    if (n === undefined) return list.length ? one() : undefined;
    return Array.from({ length: Math.min(n, list.length) }, one);
  };
  return {
    random,
    randomFloat: (a = 1, b) => (b === undefined ? next() * a : a + next() * (b - a)),
    chance: (percent) => next() * 100 < percent,
    either,
    /** 抽，但不拿走。 */
    pick: (list, n) => take([...list], n),
    /** 抽走：清單真的會少掉。 */
    pluck: (list, n) => take(list, n),
    /** 洗好的一份新清單，原來的不動。 */
    shuffle: (list) => take([...list], list.length),
  };
}
