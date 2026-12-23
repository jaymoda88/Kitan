/** 主角「岑」的立繪圖層，128×200。光從左上（吧檯的燈）打來。 */
import { Px, dither } from './px.js';

const [W, H] = [128, 200];
const SKIN = { base: '#e3b592', dark: '#c18a6d', deep: '#99634f', light: '#f3cfae', line: '#5f3a37' };
const HAIR = { base: '#3a3540', dark: '#28242f', light: '#57505f', shine: '#7c7384', line: '#1a1720' };
const KNIT = { base: '#8d9691', dark: '#6b7674', deep: '#505b5c', light: '#aab1a8', line: '#323b3e' };
const PANTS = { base: '#3d4a5c', dark: '#2d3847', light: '#526074', line: '#1d2530' };

const mirror = (points) => points.map(([x, y]) => [128 - x, y]);
const make = (draw) => {
  const p = new Px(W, H);
  draw(p);
  return p;
};

// 手臂：肩 → 肘 → 腕。左右共用一組點。
const ARM = [[36, 80], [31, 90], [29, 106], [28, 122], [27, 138], [28, 151], [36, 152], [39, 138], [41, 122], [43, 106], [46, 92]];
const TORSO = [[54, 71], [44, 75], [36, 80], [37, 94], [42, 108], [45, 122], [44, 138], [41, 150], [40, 160], [88, 160], [87, 150], [84, 138], [83, 122], [86, 108], [91, 94], [92, 80], [84, 75], [74, 71]];

function hand(p, side) {
  const pts = [[28, 150], [26, 157], [27, 165], [30, 171], [34, 171], [37, 165], [37, 157], [36, 150]];
  p.part(SKIN.line, (l) => {
    l.blob(side === 'left' ? pts : mirror(pts), SKIN.base);
    l.inside((c) => {
      const s = side === 'left' ? (x) => x : (x) => 127 - x;
      c.rect(Math.min(s(33), s(37)), 150, 5, 22, SKIN.dark);
      for (const x of [30, 33]) c.line([[s(x), 164], [s(x), 171]], SKIN.deep);
    });
  });
}

export const layers = {
  'hair-back': make((p) =>
    p.part(HAIR.line, (l) => {
      l.blob([[64, 15], [46, 20], [41, 36], [42, 52], [44, 64], [50, 71], [64, 73], [78, 71], [84, 64], [86, 52], [87, 36], [82, 20]], HAIR.dark);
    }),
  ),

  body: make((p) => {
    // 褲子
    p.part(PANTS.line, (l) => {
      l.poly([[41, 154], [38, 170], [38, 200], [62, 200], [64, 176], [66, 200], [90, 200], [90, 170], [87, 154]], PANTS.base);
      l.inside((c) => {
        c.poly([[64, 158], [64, 200], [56, 200], [59, 176]], PANTS.dark);
        c.poly([[82, 154], [92, 154], [92, 200], [81, 200], [83, 176]], PANTS.dark);
        c.line([[44, 166], [43, 200]], PANTS.light);
        c.line([[69, 172], [70, 200]], PANTS.light);
        c.line([[42, 162], [52, 172]], PANTS.line);
        c.line([[86, 162], [76, 172]], PANTS.line);
      });
    });
    // 脖子
    p.part(SKIN.line, (l) => {
      l.poly([[56, 54], [56, 70], [49, 77], [79, 77], [72, 70], [72, 54]], SKIN.base);
      l.inside((c) => c.poly([[56, 60], [64, 66], [73, 59], [73, 70], [66, 73], [56, 68]], SKIN.dark));
    });
    hand(p, 'left');
    hand(p, 'right');
    // 亨利領長袖
    for (const pts of [ARM, mirror(ARM)])
      p.part(KNIT.line, (l) => {
        l.blob(pts, KNIT.base);
        l.inside((c) => {
          const right = pts !== ARM;
          c.poly(right ? [[90, 84], [97, 92], [100, 152], [104, 152], [104, 84]] : [[40, 88], [47, 92], [42, 122], [40, 152], [35, 152], [38, 118]], KNIT.dark);
          c.rect(0, 146, 128, 1, KNIT.deep);
          c.line(right ? [[88, 118], [95, 121]] : [[31, 117], [39, 120]], KNIT.deep);
        });
      });
    p.part(KNIT.line, (l) => {
      l.blob(TORSO, KNIT.base);
      l.inside((c) => {
        c.poly([[80, 74], [93, 80], [90, 96], [84, 112], [82, 130], [88, 162], [72, 162], [75, 130], [77, 108], [84, 94]], KNIT.dark);
        c.line([[47, 100], [54, 104]], KNIT.dark);
        c.line([[43, 84], [44, 98]], KNIT.light);
        c.line([[47, 134], [55, 138]], KNIT.dark);
        c.line([[46, 144], [60, 147]], KNIT.dark);
        c.rect(38, 157, 54, 1, KNIT.deep);
        // 領口與扣子
        c.poly([[54, 70], [64, 82], [74, 70]], SKIN.base);
        c.poly([[64, 70], [64, 82], [74, 70]], SKIN.dark);
        c.line([[53, 71], [63, 83]], KNIT.deep);
        c.line([[75, 71], [65, 83]], KNIT.deep);
        c.rect(64, 83, 1, 13, KNIT.deep);
        for (const y of [86, 91]) c.rect(62, y, 1, 1, '#e8e4d4');
      });
    });
    // 臉
    p.part(SKIN.line, (l) => {
      l.blob([[64, 20], [51, 25], [47, 38], [48, 49], [53, 58], [60, 64], [64, 65], [68, 64], [75, 58], [80, 49], [81, 38], [77, 25]], SKIN.base);
      l.inside((c) => {
        c.poly([[82, 30], [76, 42], [77, 52], [70, 60], [66, 66], [84, 66]], SKIN.dark);
        c.poly([[48, 20], [82, 20], [82, 33], [72, 31], [60, 33], [48, 32]], SKIN.base);
        c.line([[50, 33], [59, 34]], SKIN.dark);
        c.line([[60, 34], [71, 32]], SKIN.dark);
        c.rect(52, 50, 4, 1, '#e3a88a');
        c.rect(72, 50, 4, 1, '#cf9378');
      });
    });
    // 鼻子
    p.dot(65, 49, SKIN.deep);
    p.dot(64, 50, SKIN.deep);
    p.dot(63, 48, SKIN.light);
  }),
};

// ---- 表情 --------------------------------------------------------------

const eye = (p, cx, kind) => {
  const lash = '#2a1f28';
  const [x0, x1] = [cx - 4, cx + 4];
  if (kind === 'closed') return void p.line([[x0, 42], [cx - 1, 44], [cx + 1, 44], [x1, 42]], lash);
  const top = kind === 'half' ? 41 : 39;
  p.rect(x0 + 1, top, 7, 45 - top, '#f1ece0');
  const shift = kind === 'side' ? -2 : 0;
  p.rect(cx - 1 + shift, top, 4, 45 - top, '#5b7a76');
  p.rect(cx + shift, top, 2, 45 - top, '#223434');
  p.dot(cx - 1 + shift, top + 1, '#ffffff');
  p.rect(x0 + 1, top - 1, 7, 1, lash);
  p.dot(x0, top, lash);
  p.dot(x1, top, lash);
  p.rect(x0 + 2, 45, 5, 1, SKIN.deep);
};
for (const kind of ['open', 'half', 'closed', 'side']) layers[`eyes-${kind}`] = make((p) => [56, 72].forEach((cx) => eye(p, cx, kind)));

const BROWS = {
  calm: [[[51, 36], [54, 34], [60, 35]], [[68, 35], [74, 34], [77, 36]]],
  worry: [[[51, 36], [56, 34], [60, 32]], [[68, 32], [72, 34], [77, 36]]],
  firm: [[[51, 34], [56, 35], [60, 37]], [[68, 37], [72, 35], [77, 34]]],
  up: [[[51, 33], [55, 31], [60, 32]], [[68, 32], [73, 31], [77, 33]]],
};
for (const [name, pair] of Object.entries(BROWS))
  layers[`brow-${name}`] = make((p) => pair.forEach((line) => (p.line(line, HAIR.line), p.line(line.slice(0, 2).map(([x, y]) => [x + 1, y + 1]), HAIR.base))));

const LIP = '#a14f4a';
layers['mouth-flat'] = make((p) => (p.line([[60, 57], [68, 57]], LIP), p.rect(62, 59, 4, 1, SKIN.dark)));
layers['mouth-smile'] = make((p) => (p.line([[59, 55], [61, 57], [67, 57], [69, 55]], LIP), p.rect(62, 59, 4, 1, SKIN.dark)));
layers['mouth-open'] = make((p) => (p.oval(64, 57.5, 4, 2.6, '#6d2c30'), p.rect(62, 55, 5, 1, '#f1ece0'), p.rect(62, 59, 4, 1, '#c06a62')));
layers['mouth-frown'] = make((p) => (p.line([[60, 58], [62, 56], [66, 56], [68, 58]], LIP), p.rect(62, 59, 4, 1, SKIN.dark)));

// ---- 頭髮：乾／濕 ---------------------------------------------------------

layers['hair-dry'] = make((p) =>
  p.part(HAIR.line, (l) => {
    l.blob([[66, 12], [52, 15], [43, 25], [41, 40], [43, 54], [48, 61], [50, 50], [51, 38], [56, 31], [62, 27], [68, 33], [76, 36], [78, 46], [79, 58], [84, 54], [87, 40], [85, 25], [78, 15]], HAIR.base);
    l.inside((c) => {
      c.blob([[80, 16], [88, 28], [88, 46], [82, 60], [78, 58], [80, 42], [76, 30]], HAIR.dark);
      c.line([[62, 27], [54, 32], [49, 42], [48, 56]], HAIR.dark, true);
      c.line([[64, 25], [72, 32], [77, 36]], HAIR.dark, true);
      c.line([[46, 27], [53, 21], [61, 19]], HAIR.shine, true);
      c.line([[46, 29], [54, 23], [63, 21]], HAIR.light, true);
      c.line([[69, 19], [76, 23], [80, 30]], HAIR.light, true);
      c.line([[44, 40], [45, 50]], HAIR.light);
    });
  }),
);
layers['hair-wet'] = make((p) =>
  p.part(HAIR.line, (l) => {
    l.blob([[65, 14], [53, 17], [46, 26], [44, 40], [45, 56], [47, 70], [51, 72], [51, 56], [52, 42], [55, 33], [59, 42], [61, 31], [66, 28], [69, 40], [73, 32], [77, 44], [77, 60], [79, 73], [83, 70], [84, 52], [85, 38], [83, 25], [76, 16]], HAIR.dark);
    l.inside((c) => {
      c.line([[50, 25], [56, 20], [63, 19]], HAIR.shine, true);
      c.line([[72, 20], [78, 26]], HAIR.light, true);
      c.line([[47, 40], [48, 62]], HAIR.base);
      c.line([[81, 40], [80, 64]], HAIR.base);
      c.line([[55, 24], [53, 40]], HAIR.line);
      c.line([[72, 22], [75, 34]], HAIR.line);
    });
  }),
);

// ---- 服裝 ---------------------------------------------------------------

/** 毛衣與雨衣畫成灰階，實際顏色由引擎染上去：一張圖就能換很多色。 */
const GREY = { base: '#dcdcdc', dark: '#b2b2b2', deep: '#8a8a8a', light: '#f7f7f7', line: '#4a4a4a' };

layers.coat = make((p) => {
  const sleeve = [[35, 78], [27, 90], [24, 108], [22, 126], [21, 146], [22, 156], [38, 157], [41, 140], [43, 122], [46, 100]];
  for (const pts of [sleeve, mirror(sleeve)])
    p.part(GREY.line, (l) => {
      l.blob(pts, GREY.base);
      l.inside((c) => {
        const right = pts !== sleeve;
        c.poly(right ? [[90, 88], [98, 96], [101, 158], [110, 158], [110, 84]] : [[42, 90], [48, 100], [43, 128], [40, 158], [34, 158], [37, 122]], GREY.dark);
        c.rect(0, 150, 128, 1, GREY.deep);
        c.line(right ? [[86, 120], [96, 124]] : [[26, 119], [38, 123]], GREY.deep);
        if (!right) c.line([[29, 92], [26, 112], [24, 140]], GREY.light);
      });
    });
  p.part(GREY.line, (l) => {
    l.poly([[52, 70], [40, 75], [33, 82], [36, 104], [39, 126], [35, 156], [31, 190], [61, 192], [63, 100], [65, 100], [67, 192], [97, 190], [93, 156], [89, 126], [92, 104], [95, 82], [88, 75], [76, 70], [64, 92]], GREY.base);
    l.inside((c) => {
      c.poly([[84, 74], [98, 82], [94, 104], [90, 126], [98, 192], [82, 192], [80, 130], [83, 100]], GREY.dark);
      c.poly([[57, 104], [64, 100], [64, 194], [55, 194]], GREY.dark);
      c.line([[39, 86], [41, 108], [43, 126], [38, 160], [36, 188]], GREY.light);
      c.line([[69, 104], [70, 188]], GREY.light);
      c.line([[42, 128], [56, 132]], GREY.deep);
      c.line([[86, 128], [72, 132]], GREY.deep);
      for (const [x, y] of [[42, 150], [72, 150]]) c.rect(x, y, 14, 1, GREY.line).rect(x, y + 1, 14, 2, GREY.dark);
      for (const y of [110, 126, 142, 158]) c.rect(59, y, 3, 2, GREY.line).rect(59, y, 2, 1, GREY.light);
    });
  });
  // 帽子攤在肩後
  p.part(GREY.line, (l) => {
    l.blob([[50, 68], [40, 73], [42, 81], [54, 84], [63, 94], [65, 94], [74, 84], [86, 81], [88, 73], [78, 68], [73, 75], [64, 86], [55, 75]], GREY.base);
    l.inside((c) => (c.poly([[74, 72], [90, 70], [88, 84], [74, 86], [65, 95], [64, 86]], GREY.dark), c.line([[45, 73], [52, 79]], GREY.light)));
  });
});

layers.apron = make((p) =>
  p.part('#3c2f2b', (l) => {
    const A = { base: '#a9523c', dark: '#863d30', light: '#c46c50' };
    l.poly([[52, 92], [76, 92], [79, 124], [86, 130], [88, 186], [40, 186], [42, 130], [49, 124]], A.base);
    l.poly([[52, 93], [49, 74], [51, 73], [55, 93]], A.dark);
    l.poly([[76, 93], [79, 74], [77, 73], [73, 93]], A.dark);
    l.inside((c) => {
      c.poly([[74, 92], [80, 92], [82, 126], [90, 130], [90, 188], [77, 188], [76, 134]], A.dark);
      c.rect(40, 126, 50, 3, A.dark).rect(40, 126, 50, 1, A.light);
      c.rect(50, 146, 28, 1, '#5e2b24').rect(50, 146, 1, 18, '#5e2b24').rect(77, 146, 1, 18, '#5e2b24').rect(50, 163, 28, 1, '#5e2b24').rect(64, 147, 1, 16, A.dark);
      c.line([[45, 134], [44, 184]], A.light);
      // 口袋裡的抹布
      c.rect(54, 142, 8, 5, '#e6e2d4').rect(60, 142, 2, 5, '#b9b9ae');
    });
  }),
);

layers.scarf = make((p) =>
  p.part(GREY.line, (l) => {
    l.poly([[70, 78], [80, 80], [82, 116], [72, 118]], GREY.base);
    l.blob([[49, 66], [47, 74], [53, 82], [64, 85], [75, 82], [81, 74], [79, 66], [72, 71], [64, 73], [56, 71]], GREY.base);
    l.inside((c) => {
      c.poly([[74, 66], [84, 66], [82, 80], [70, 86], [66, 78]], GREY.dark);
      c.line([[51, 74], [58, 79], [66, 80]], GREY.deep, true);
      c.line([[52, 69], [58, 74], [68, 75]], GREY.light, true);
      for (const y of [100, 104, 108]) c.rect(70, y, 14, 2, GREY.deep);
      for (let x = 72; x < 83; x += 2) c.rect(x, 114, 1, 5, GREY.line);
    });
  }),
);

/** 提燈：四格火苗。拿在畫面右手邊。 */
layers.lantern = (() => {
  const sheet = new Px(W * 4, H);
  for (let i = 0; i < 4; i++) {
    const p = make((l) => {
      const x = 95;
      l.line([[x - 6, 176], [x - 5, 170], [x, 168], [x + 5, 170], [x + 6, 176]], '#8b7f63', true);
      l.rect(x - 5, 175, 11, 2, '#6d624a').rect(x - 3, 173, 7, 2, '#8b7f63');
      l.rect(x - 6, 177, 13, 15, '#f3b65a');
      l.rect(x - 6, 177, 1, 15, '#6d624a').rect(x + 6, 177, 1, 15, '#6d624a').rect(x, 177, 1, 3, '#6d624a');
      l.rect(x - 5, 177, 2, 15, '#ffd98a');
      const h = [6, 8, 7, 5][i];
      const lean = [0, 1, 0, -1][i];
      l.poly([[x - 2, 190], [x + 3, 190], [x + 1 + lean, 190 - h]], '#fff6d0');
      l.rect(x - 1, 188, 3, 2, '#ee8148');
      l.rect(x - 7, 192, 15, 3, '#6d624a').rect(x - 7, 192, 15, 1, '#8b7f63');
    });
    sheet.paste(p, W * i, 0);
  }
  return sheet;
})();
