const sprite = (id, rows) => ({
  src: `npc/${id}.png`,
  w: 32,
  h: 46,
  foot: [16, 43],
  anims: Object.fromEntries(rows.map((name, row) => [name, { row, count: 4, fps: { idle: 2, look: 1.5, walk: 7, read: 1.2, doze: 1.2, soup: 1.6, count: 3 }[name] ?? 4 }])),
});
const HOURS = (clock, table) => table.find(([from, to]) => clock.between(from, to))?.[2] ?? null;

/** 作息表回傳「在哪、站哪、做什麼」。時間一過，左側的人就會自己走過去。 */
export const npcs = {
  顏: {
    name: '顏姨',
    color: '#8fc0ae',
    sprite: sprite('yen', ['idle', 'look', 'walk', 'wipe', 'count', 'stir']),
    idle: [{ anim: 'idle', weight: 5 }, { anim: 'look', weight: 1 }],
    acts: {
      擦: { anim: [{ anim: 'wipe', weight: 4 }, { anim: 'idle', weight: 1 }], label: '在擦吧檯' },
      算帳: { anim: [{ anim: 'count', weight: 4 }, { anim: 'look', weight: 1 }], label: '在對帳' },
      攪鍋: { anim: 'stir', label: '在顧鍋子' },
      張望: { anim: [{ anim: 'idle', weight: 2 }, { anim: 'look', weight: 1 }], label: '站在門邊往外看' },
    },
    schedule: (S, clock) =>
      HOURS(clock, [
        ['19:00', '19:50', { at: '大廳', spot: '吧檯', act: '擦' }],
        ['19:50', '20:40', { at: '廚房', spot: '灶前', act: '攪鍋' }],
        ['20:40', '21:20', { at: '大廳', spot: '帳本', act: '算帳' }],
        ['21:20', '23:59', { at: '大廳', spot: '門邊', act: '張望' }],
      ]),
  },
  老陳: {
    name: '老陳',
    color: '#e0ad4f',
    sprite: sprite('chen', ['idle', 'look', 'walk', 'soup', 'rope']),
    idle: [{ anim: 'idle', weight: 4 }, { anim: 'look', weight: 1 }],
    acts: {
      喝湯: { anim: 'soup', label: '在桌邊喝湯' },
      拉繩: { anim: [{ anim: 'rope', weight: 5 }, { anim: 'idle', weight: 1 }], label: '在收纜繩' },
      看海: { anim: [{ anim: 'idle', weight: 3 }, { anim: 'look', weight: 1 }], label: '在看海' },
    },
    schedule: (S, clock) =>
      HOURS(clock, [
        ['19:00', '20:00', { at: '大廳', spot: '桌邊', act: '喝湯' }],
        ['20:00', '23:59', { at: '碼頭', spot: '船邊', act: S.完成.纜繩 ? '看海' : '拉繩' }],
      ]),
  },
  郁生: {
    name: '郁生',
    color: '#8fb0dc',
    sprite: sprite('yu', ['idle', 'look', 'walk', 'read', 'doze']),
    idle: [{ anim: 'idle', weight: 4 }, { anim: 'look', weight: 2 }],
    acts: {
      看信: { anim: 'read', label: '在看一封信' },
      打盹: { anim: 'doze', mark: 'z', label: '靠著牆睡著了' },
    },
    schedule: (S, clock) =>
      HOURS(clock, [
        ['19:20', '21:00', { at: '大廳', spot: '長椅前', act: '看信' }],
        ['21:00', '23:59', { at: '大廳', spot: '長椅', act: '打盹' }],
      ]),
  },
};
