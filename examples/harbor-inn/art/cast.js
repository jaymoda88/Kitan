/** 配角的半身立繪，128×200，和主角同一套光線。每人一張身體，表情另外疊：眉、眼、嘴。 */
import { Px } from './px.js';

const [W, H] = [128, 200];
const make = (draw) => {
  const p = new Px(W, H);
  draw(p);
  return p;
};
const flip = (points) => points.map(([x, y]) => [128 - x, y]);

const LASH = '#2a1f28';
const LIP = '#9a5148';

/** 眼、眉、嘴。y 是眼睛的高度，gap 是兩眼離中線多遠。 */
function faces({ y, gap, iris, brow, brows, lidded = false }) {
  const out = {};
  const both = (draw) => make((p) => [-1, 1].forEach((side) => draw(p, 64 + side * gap, side)));
  const eye = (top) => (p, cx) => {
    p.rect(cx - 3, top, 7, y + 5 - top, '#ece5d6').rect(cx - 1, top, 4, y + 5 - top, iris).rect(cx, top, 2, y + 5 - top, '#1e2626');
    p.dot(cx - 1, top + 1, '#ffffff');
    p.rect(cx - 4, top - 1, 9, 1, LASH);
  };
  out['eyes-open'] = both(eye(y + (lidded ? 1 : 0)));
  out['eyes-narrow'] = both(eye(y + 2));
  out['eyes-closed'] = both((p, cx) => p.line([[cx - 4, y + 2], [cx - 1, y + 4], [cx + 1, y + 4], [cx + 4, y + 2]], LASH));
  // 眉毛：內側、外側各抬高多少
  for (const [name, [inner, outer]] of Object.entries(brows)) {
    out[`brow-${name}`] = both((p, cx, side) => {
      const line = [[cx - side * 5, y - 5 + inner], [cx, y - 6 + (inner + outer) / 2], [cx + side * 5, y - 5 + outer]];
      p.line(line, brow).line(line.map(([x, at]) => [x, at + 1]), brow);
    });
  }
  return out;
}

// ---- 顏姨：旅店的老闆娘，六十出頭 ----------------------------------------------

const YEN = { skin: '#dcb08c', dark: '#b98468', deep: '#8f5f4e', light: '#edc9a6', line: '#573631' };
const GREY = { base: '#9aa0a0', dark: '#6f7678', light: '#c3c8c5', line: '#33393d' };
const WOOL = { base: '#3f6b60', dark: '#2c4e48', light: '#568578', line: '#172b2a' };
const LINEN = { base: '#d9d2bd', dark: '#b3ab97', light: '#efe9d8', line: '#4e4a40' };

const yen = make((p) => {
  // 髮髻在後腦上方
  p.part(GREY.line, (l) => {
    l.oval(70, 14, 13, 10, GREY.dark);
    l.inside((c) => c.line([[60, 12], [68, 7], [78, 9]], GREY.base, true).line([[62, 17], [70, 13], [80, 15]], GREY.base, true));
  });
  p.part(GREY.line, (l) => l.blob([[64, 18], [45, 25], [41, 42], [45, 58], [83, 58], [87, 42], [83, 25]], GREY.dark));
  // 裙子
  p.part('#241d24', (l) => {
    l.poly([[42, 148], [35, 200], [93, 200], [86, 148]], '#4a3f49');
    l.inside((c) => c.poly([[80, 148], [95, 148], [97, 200], [82, 200]], '#352d36'));
  });
  p.part(YEN.line, (l) => {
    l.poly([[57, 58], [57, 72], [50, 78], [78, 78], [71, 72], [71, 58]], YEN.skin);
    l.inside((c) => c.poly([[57, 63], [65, 69], [72, 62], [72, 72], [65, 75], [57, 70]], YEN.dark));
  });
  // 身體：肩膀窄、微微駝
  p.part(WOOL.line, (l) => {
    l.blob([[53, 73], [42, 78], [37, 88], [39, 110], [42, 130], [40, 152], [88, 152], [86, 130], [89, 110], [91, 88], [86, 78], [75, 73]], WOOL.base);
    l.inside((c) => {
      c.poly([[80, 74], [94, 84], [90, 116], [88, 154], [76, 154], [80, 120], [82, 96]], WOOL.dark);
      c.line([[42, 88], [43, 108]], WOOL.light);
      for (let y = 144; y < 153; y += 3) c.rect(38, y, 52, 1, WOOL.dark);
    });
  });
  // 開襟裡面的襯衫
  p.part(LINEN.line, (l) => {
    l.poly([[55, 73], [64, 84], [73, 73], [77, 78], [70, 100], [58, 100], [51, 78]], LINEN.light);
    l.inside((c) => c.poly([[64, 84], [77, 74], [77, 100], [66, 100]], LINEN.base).line([[64, 85], [64, 99]], LINEN.dark));
  });
  p.poly([[56, 73], [64, 83], [72, 73]], YEN.skin).poly([[64, 73], [64, 83], [72, 73]], YEN.dark);
  // 圍裙
  p.part(LINEN.line, (l) => {
    l.poly([[50, 98], [78, 98], [80, 128], [87, 134], [90, 194], [38, 194], [41, 134], [48, 128]], LINEN.base);
    l.inside((c) => {
      c.poly([[76, 98], [82, 98], [83, 130], [92, 134], [92, 194], [80, 194], [78, 136]], LINEN.dark);
      c.rect(38, 129, 54, 3, LINEN.dark).rect(38, 129, 54, 1, LINEN.light);
      c.line([[47, 140], [45, 192]], LINEN.light).line([[60, 140], [58, 192]], LINEN.dark).line([[70, 140], [71, 192]], LINEN.dark);
    });
  });
  // 兩手交握在圍裙前面
  const sleeve = [[42, 80], [36, 92], [33, 110], [35, 126], [46, 137], [57, 142], [60, 135], [50, 128], [44, 116], [46, 98]];
  for (const pts of [flip(sleeve), sleeve])
    p.part(WOOL.line, (l) => {
      l.blob(pts, pts === sleeve ? WOOL.base : WOOL.dark);
      l.inside((c) => (pts === sleeve ? c.line([[39, 92], [36, 110]], WOOL.light).line([[37, 124], [45, 120]], WOOL.dark).line([[50, 134], [55, 129]], WOOL.dark) : c.line([[90, 122], [83, 119]], WOOL.line)));
    });
  p.part(YEN.line, (l) => {
    l.blob([[56, 134], [53, 140], [57, 147], [66, 149], [74, 146], [76, 139], [72, 134], [64, 133]], YEN.skin);
    l.inside((c) => {
      c.poly([[66, 134], [78, 134], [78, 150], [64, 150]], YEN.dark);
      c.line([[58, 139], [67, 142]], YEN.deep).line([[58, 143], [66, 146]], YEN.deep).line([[70, 137], [66, 142]], YEN.deep);
    });
  });
  // 臉：圓、下巴短
  p.part(YEN.line, (l) => {
    l.blob([[64, 23], [51, 27], [46, 40], [47, 51], [53, 61], [64, 66], [75, 61], [81, 51], [82, 40], [77, 27]], YEN.skin);
    l.inside((c) => {
      c.poly([[83, 32], [77, 44], [77, 54], [70, 62], [66, 68], [86, 68]], YEN.dark);
      c.poly([[45, 22], [84, 22], [84, 32], [70, 30], [58, 32], [45, 34]], YEN.dark);
      // 眼尾、法令紋、臉頰
      c.line([[49, 47], [47, 49]], YEN.dark).line([[79, 47], [81, 49]], YEN.deep);
      c.line([[58, 52], [56, 57]], YEN.dark).line([[70, 52], [72, 57]], YEN.deep);
      c.rect(50, 52, 5, 2, '#e09c80').rect(74, 52, 4, 2, '#c98068');
    });
  });
  p.dot(65, 50, YEN.deep);
  p.dot(64, 51, YEN.deep);
  p.dot(63, 49, YEN.light);
  // 前髮：中分往後梳
  p.part(GREY.line, (l) => {
    l.poly([[64, 17], [50, 21], [43, 32], [43, 47], [47, 44], [50, 35], [57, 29], [65, 26], [73, 29], [79, 35], [81, 44], [85, 47], [86, 32], [78, 21]], GREY.base);
    l.inside((c) => {
      c.poly([[74, 18], [88, 28], [88, 48], [80, 44], [78, 33], [70, 26]], GREY.dark);
      c.line([[64, 18], [54, 25], [47, 36]], GREY.light, true).line([[62, 22], [53, 30], [47, 41]], GREY.dark, true).line([[67, 19], [76, 26], [82, 36]], GREY.base, true);
    });
  });
});

// ---- 老陳：跑船的，七十歲 --------------------------------------------------------

const CHEN = { skin: '#c9966f', dark: '#a06f52', deep: '#784c3b', light: '#dcae86', line: '#472c26' };
const WHITE = { base: '#d9d6cc', dark: '#a9a79f', light: '#f0eee6', line: '#45433f' };
const OIL = { base: '#c98f2e', dark: '#97681f', light: '#e3ae4f', deep: '#6f4b18', line: '#33230f' };
const CAP = { base: '#2f4a55', dark: '#20343d', light: '#456673', line: '#101b20' };

const chen = make((p) => {
  // 褲子
  p.part('#141a20', (l) => {
    l.poly([[40, 160], [38, 200], [62, 200], [64, 180], [66, 200], [92, 200], [90, 160]], '#38444f');
    l.inside((c) => c.poly([[80, 160], [94, 160], [94, 200], [82, 200]], '#28313a'));
  });
  // 高領毛衣
  p.part(CAP.line, (l) => {
    l.poly([[53, 62], [51, 82], [77, 82], [75, 62]], CAP.base);
    l.inside((c) => (c.poly([[68, 60], [78, 60], [78, 84], [70, 84]], CAP.dark), c.rect(50, 74, 30, 1, CAP.dark)));
  });
  // 油布外套：肩膀很寬
  p.part(OIL.line, (l) => {
    l.poly([[52, 74], [38, 79], [29, 88], [33, 112], [36, 140], [33, 172], [95, 172], [92, 140], [95, 112], [99, 88], [90, 79], [76, 74], [69, 84], [59, 84]], OIL.base);
    l.inside((c) => {
      c.poly([[86, 76], [101, 88], [97, 114], [93, 142], [97, 174], [80, 174], [82, 138], [84, 104]], OIL.dark);
      c.poly([[62, 84], [68, 84], [70, 174], [62, 174]], OIL.dark).rect(63, 84, 1, 90, OIL.deep);
      c.line([[38, 90], [41, 114], [43, 140], [39, 168]], OIL.light).line([[72, 90], [73, 168]], OIL.light);
      for (const y of [96, 114, 132, 150]) c.rect(65, y, 3, 3, OIL.line).rect(65, y, 2, 1, '#d8d2c0');
      for (const x of [41, 74]) c.rect(x, 146, 15, 1, OIL.line).rect(x, 147, 15, 2, OIL.deep);
    });
  });
  // 領子翻起來
  p.part(OIL.line, (l) => {
    l.poly([[52, 68], [44, 76], [50, 92], [61, 86], [57, 78]], OIL.light);
    l.poly([[76, 68], [84, 76], [78, 92], [67, 86], [71, 78]], OIL.dark);
  });
  // 手臂；左手拎著一捲繩子
  const arm = [[36, 82], [27, 92], [23, 110], [22, 130], [21, 150], [22, 160], [37, 161], [40, 144], [42, 124], [45, 102]];
  for (const pts of [flip(arm), arm])
    p.part(OIL.line, (l) => {
      const near = pts === arm;
      l.blob(pts, near ? OIL.base : OIL.dark);
      l.inside((c) => {
        c.rect(0, 152, 128, 1, OIL.deep).rect(0, 153, 128, 1, near ? OIL.light : OIL.base);
        c.line(near ? [[25, 122], [37, 126]] : [[88, 124], [101, 121]], OIL.deep);
        if (near) c.line([[29, 94], [25, 114], [23, 140]], OIL.light).poly([[43, 92], [47, 104], [42, 130], [40, 160], [35, 160], [38, 124]], OIL.dark);
      });
    });
  for (const [cx, dark] of [[29, false], [99, true]])
    p.part(CHEN.line, (l) => {
      l.blob([[cx - 6, 159], [cx - 8, 166], [cx - 6, 174], [cx - 1, 179], [cx + 4, 177], [cx + 7, 169], [cx + 6, 159]], dark ? CHEN.dark : CHEN.skin);
      l.inside((c) => {
        for (const x of [-3, 0, 3]) c.line([[cx + x, 170], [cx + x, 178]], CHEN.deep);
        if (!dark) c.rect(cx + 4, 158, 4, 20, CHEN.dark);
      });
    });
  const rope = ['#c8ab76', '#8f7548', '#5c4a2c'];
  p.part(rope[2], (l) => {
    for (let i = 0; i < 4; i++) {
      l.line([[93 - i, 172], [86 + i, 184 + i], [90 + i, 196], [99, 199 - i], [107 - i, 194], [109 - i, 182], [104 - i, 172]], rope[i % 2], true);
    }
    l.rect(94, 170, 9, 4, rope[1]).rect(94, 170, 9, 1, rope[0]);
  });
  // 臉：方，顴骨高
  p.part(CHEN.line, (l) => {
    l.blob([[64, 22], [50, 26], [45, 38], [46, 52], [51, 63], [64, 69], [77, 63], [82, 52], [83, 38], [78, 26]], CHEN.skin);
    l.inside((c) => {
      c.poly([[85, 30], [78, 42], [78, 54], [70, 62], [66, 70], [88, 70]], CHEN.dark);
      c.poly([[44, 22], [84, 22], [84, 34], [44, 35]], CHEN.dark);
      c.line([[48, 46], [46, 48]], CHEN.deep).line([[48, 48], [46, 51]], CHEN.dark).line([[80, 46], [82, 48]], CHEN.deep);
      c.rect(51, 49, 7, 1, CHEN.dark).rect(70, 49, 7, 1, CHEN.deep);
      c.line([[50, 51], [55, 54]], CHEN.light);
    });
  });
  // 鼻子大
  p.poly([[63, 42], [61, 51], [64, 54], [68, 51], [66, 42]], CHEN.light);
  p.line([[67, 43], [69, 51], [65, 54], [61, 52]], CHEN.deep);
  // 鬍子：從鬢角連到下巴
  p.part(WHITE.line, (l) => {
    l.blob([[46, 42], [45, 54], [48, 66], [55, 76], [64, 80], [73, 76], [80, 66], [83, 54], [82, 42], [79, 52], [73, 56], [64, 55], [55, 56], [49, 52]], WHITE.base);
    l.inside((c) => {
      c.poly([[76, 50], [86, 44], [84, 70], [70, 82], [65, 80], [72, 66]], WHITE.dark);
      for (const [x, y] of [[51, 60], [55, 67], [60, 72], [66, 73]]) c.line([[x, y], [x + 1, y + 5]], WHITE.dark);
      c.line([[48, 54], [51, 66], [58, 75]], WHITE.light, true);
    });
  });
  // 毛線帽
  p.part(CAP.line, (l) => {
    l.blob([[64, 6], [49, 11], [43, 24], [43, 33], [85, 33], [85, 24], [79, 11]], CAP.base);
    l.inside((c) => {
      c.poly([[74, 6], [88, 18], [88, 34], [77, 34], [78, 20]], CAP.dark);
      for (let x = 48; x < 84; x += 5) c.line([[64 + (x - 64) * 0.7, 9], [x, 25]], CAP.dark);
      c.line([[50, 15], [46, 24]], CAP.light);
    });
    l.poly([[42, 25], [86, 25], [87, 35], [41, 35]], CAP.light);
    l.inside((c) => {
      c.poly([[76, 25], [88, 25], [88, 36], [77, 36]], CAP.base);
      for (let x = 44; x < 87; x += 3) c.rect(x, 26, 1, 8, CAP.base);
    });
  });
});

const mouthsYen = {
  flat: (p) => p.line([[60, 58], [68, 58]], LIP),
  smile: (p) => p.line([[58, 56], [61, 58], [67, 58], [70, 56]], LIP).rect(62, 60, 4, 1, YEN.dark),
  open: (p) => p.oval(64, 58.5, 4, 2.4, '#6a2d2f').rect(62, 57, 5, 1, '#ece5d6'),
  frown: (p) => p.line([[59, 60], [62, 58], [66, 58], [69, 60]], LIP),
};
/** 老陳的嘴在鬍子裡，只露出一條。 */
const mouthsChen = {
  flat: (p) => p.line([[59, 61], [69, 61]], '#5b3c34'),
  smile: (p) => p.line([[57, 59], [60, 61], [68, 61], [71, 59]], '#5b3c34').rect(61, 62, 7, 1, '#8c4b43'),
  open: (p) => p.oval(64, 62, 5, 3, '#4d2426').rect(61, 60, 6, 1, '#e4ddcb'),
};
const mouths = (set) => Object.fromEntries(Object.entries(set).map(([name, draw]) => [`mouth-${name}`, make(draw)]));

export const cast = {
  yen: { body: yen, ...faces({ y: 42, gap: 9, iris: '#5d5240', brow: GREY.dark, brows: { calm: [0, 1], firm: [2, -1], worry: [-2, 1], up: [-3, -2] } }), ...mouths(mouthsYen) },
  chen: { body: chen, ...faces({ y: 42, gap: 9, iris: '#4a6470', brow: WHITE.base, brows: { calm: [0, 1], firm: [3, -1], up: [-2, -2] }, lidded: true }), ...mouths(mouthsChen) },
};
