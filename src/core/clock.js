/** 遊戲內時間。狀態裡只存一個數字：從第 1 天 00:00 起算的分鐘數。 */

export const DAY = 1440;

export function parseTime(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) throw new Error(`時間「${text}」要寫成 08:15 這種格式。`);
  return Number(match[1]) * 60 + Number(match[2]);
}

const pad = (n) => String(n).padStart(2, '0');

export function readClock(minutes, phases) {
  const total = Math.floor(minutes);
  const inDay = total % DAY;
  const h = Math.floor(inDay / 60);
  const m = inDay % 60;
  let phase = phases.at(-1)[1];
  for (const [from, name] of phases) if (inDay >= parseTime(from)) phase = name;
  return {
    total,
    day: Math.floor(total / DAY) + 1,
    h,
    m,
    minutes: inDay,
    text: `${pad(h)}:${pad(m)}`,
    phase,
    /** 劇本裡直接寫 {clock} 就是印時間。 */
    toString() {
      return this.text;
    },
    /** clock.between('20:00', '02:00') 可以跨午夜。 */
    between(from, to) {
      const a = parseTime(from);
      const b = parseTime(to);
      return a <= b ? inDay >= a && inDay < b : inDay >= a || inDay < b;
    },
  };
}

export const PHASES = [['05:00', '清晨'], ['08:00', '白天'], ['17:00', '黃昏'], ['19:00', '夜晚']];

export function duration(minutes, t = (text, { n }) => text.replace('{n}', n)) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h ? t('{n} 小時', { n: h }) : '', m || !h ? t('{n} 分', { n: m }) : ''].filter(Boolean).join(' ');
}
