/** NPC 小人的動作表。每列一個動作、每格 32×46，腳底在 (16, 43)。一律面向右，向左由引擎翻面。 */
import { Px } from './px.js';

const [W, H] = [32, 46];
const LINE = '#1b1a20';

const LOOKS = {
  yen: { skin: '#dcb08c', skinD: '#b98468', hair: '#9aa0a0', hairD: '#6f7678', top: '#3f6b60', topD: '#2c4e48', legs: '#4a3f49', legsD: '#352d36', boots: '#2a2529', apron: '#d9d2bd', apronD: '#b3ab97', bun: true },
  chen: { skin: '#c9966f', skinD: '#a06f52', hair: '#d9d6cc', hairD: '#a9a79f', top: '#c98f2e', topD: '#97681f', legs: '#38444f', legsD: '#28313a', boots: '#22262b', beard: true, cap: '#2f4a55' },
  yu: { skin: '#e6bd97', skinD: '#c08f70', hair: '#5a3b2c', hairD: '#3e281f', top: '#33527a', topD: '#243b5a', legs: '#5c5348', legsD: '#443d35', boots: '#2b2320', bag: '#8a5a36', cap: '#2a4468' },
};

function limb(p, points, width, color, dark) {
  const stroke = (c, w, off) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [[x1, y1], [x2, y2]] = [points[i], points[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2));
      for (let k = 0; k <= n; k++) p.rect(Math.round(x1 + ((x2 - x1) * k) / n - w / 2 + off), Math.round(y1 + ((y2 - y1) * k) / n - w / 2), w, w, c);
    }
  };
  stroke(color, width, 0);
  if (dark) p.inside(() => stroke(dark, 1, -Math.floor(width / 2)));
}

/** 姿勢參數：bob 上身起伏、lean 前傾、sit 坐著、near/far 兩隻手的位置（相對肩膀）、legs 兩腳前後。 */
function figure(look, { bob = 0, lean = 0, sit = false, near = [0, 11], far = [2, 11], legs = [0, 0], lift = [0, 0], eyes = 'open', nod = 0, turn = false, item } = {}) {
  const p = new Px(W, H);
  const base = 43;
  const hip = sit ? base - 9 : base - 14;
  const x = 15;
  const shoulder = hip - 13 + bob;
  const top = x + lean;

  p.part(LINE, (l) => {
    // 遠側的手
    limb(l, [[top + 2, shoulder + 2], [top + 2 + far[0] * 0.4, shoulder + 2 + far[1] * 0.6], [top + 2 + far[0], shoulder + far[1]]], 3, look.topD);
    l.rect(Math.round(top + 1 + far[0]), Math.round(shoulder + far[1]), 3, 3, look.skinD);
    // 腿
    if (sit) {
      limb(l, [[x + 1, hip + 1], [x + 8, hip + 1], [x + 8, base - 2]], 4, look.legsD);
      limb(l, [[x - 1, hip + 1], [x + 6, hip + 2], [x + 6, base - 2]], 4, look.legs);
      l.rect(x + 6, base - 2, 6, 2, look.boots).rect(x + 4, base - 2, 5, 2, look.boots);
    } else {
      [[1, look.legsD], [0, look.legs]].forEach(([i, color]) => {
        const foot = x + (i ? 3 : -2) + legs[i];
        limb(l, [[x + (i ? 2 : -1), hip], [(x + foot) / 2 + (legs[i] > 0 ? 1 : 0), (hip + base) / 2 - lift[i]], [foot, base - 3 - lift[i]]], 4, color);
        l.rect(Math.round(foot) - 2, base - 3 - lift[i], 6, 3, look.boots);
      });
    }
    // 身體
    l.poly([[top - 5, shoulder], [top + 5, shoulder], [x + 6, hip + 3], [x - 5, hip + 3]], look.top);
    l.inside((c) => c.poly([[top - 6, shoulder], [top - 2, shoulder], [x - 1, hip + 4], [x - 7, hip + 4]], look.topD));
    if (look.apron) {
      l.poly([[top + 1, shoulder + 3], [top + 6, shoulder + 3], [x + 7, sit ? hip + 3 : hip + 8], [x, sit ? hip + 3 : hip + 8]], look.apron);
      l.line([[top + 1, shoulder + 4], [x, hip + 6]], look.apronD);
    }
    if (look.bag) {
      l.line([[top + 4, shoulder], [x - 5, hip - 1]], look.bag);
      l.rect(x - 8, hip - 3, 7, 6, look.bag).rect(x - 8, hip - 3, 7, 2, '#a87447');
    }
  });

  // 頭：永遠朝右畫，轉頭就整顆鏡射
  const hx = top + 1 + (nod ? 1 : 0);
  const hy = shoulder - 6 + nod;
  const head = new Px(W, H);
  head.part(LINE, (l) => {
    l.rect(hx - 2, hy + 4, 4, 3, look.skinD);
    l.oval(hx + 0.5, hy, 5.4, 5.6, look.skin);
    l.inside((c) => c.rect(hx - 6, hy - 6, 3, 12, look.skinD));
    if (look.bun) l.oval(hx - 5, hy - 4, 2.6, 2.6, look.hairD);
    l.poly([[hx - 6, hy + 3], [hx - 6, hy - 4], [hx - 2, hy - 7], [hx + 4, hy - 7], [hx + 7, hy - 3], [hx + 7, hy - 1], [hx + 4, hy - 2], [hx - 2, hy - 2], [hx - 3, hy + 3]], look.hair);
    l.line([[hx - 3, hy - 5], [hx + 3, hy - 5]], look.hairD);
    if (look.cap) l.rect(hx - 5, hy - 7, 12, 4, look.cap).rect(hx + 4, hy - 4, 5, 1, look.cap);
    if (look.beard) {
      l.poly([[hx - 3, hy + 1], [hx + 6, hy + 1], [hx + 4, hy + 7], [hx, hy + 7]], look.hair);
      l.rect(hx + 2, hy + 3, 3, 1, look.skinD);
    }
    if (eyes === 'open') l.rect(hx + 2, hy - 1, 1, 2, LINE).rect(hx + 5, hy - 1, 1, 2, LINE);
    else l.rect(hx + 1, hy, 2, 1, look.skinD).rect(hx + 4, hy, 2, 1, look.skinD);
  });
  p.paste(head, turn ? 2 * hx - W + 1 : 0, 0, turn);

  // 近側的手與手上的東西
  const px = Math.round(top - 1 + near[0]);
  const py = Math.round(shoulder + 1 + near[1]);
  item?.(p, px, py);
  p.part(LINE, (l) => {
    limb(l, [[top - 1, shoulder + 3], [top - 1 + near[0] * 0.35, shoulder + 2 + near[1] * 0.65], [px, py]], 4, look.top, look.topD);
    l.rect(px - 1, py, 3, 3, look.skin);
  });
  return p;
}

const cloth = (p, x, y) => p.rect(x - 1, y + 1, 6, 3, '#e6e2d4').rect(x - 1, y + 3, 6, 1, '#a9a79f');
const pen = (p, x, y) => p.line([[x + 2, y + 2], [x + 4, y - 3]], '#e6e2d4');
const ladle = (p, x, y) => p.line([[x + 1, y], [x + 3, y + 7]], '#b9bfc0');
const letter = (p, x, y) => p.rect(x - 1, y - 6, 8, 8, LINE).rect(x, y - 5, 6, 6, '#efe9d8').rect(x + 1, y - 4, 4, 1, '#97917f').rect(x + 1, y - 2, 3, 1, '#97917f');
const bowl = (p, x, y) => p.rect(x + 1, y - 1, 8, 4, LINE).rect(x + 2, y - 1, 6, 3, '#d8cdb4').rect(x + 2, y - 1, 6, 1, '#b5683c');
const rope = (p, x, y) => p.line([[x + 1, y + 1], [31, y + 5]], '#c8ab76').line([[x + 1, y + 2], [31, y + 6]], '#8f7548');

const ACTIONS = {
  idle: [{}, {}, { bob: 1 }, { bob: 1 }],
  look: [{ turn: true }, { turn: true }, { turn: true, bob: 1 }, { turn: true, eyes: 'closed' }],
  walk: [
    { legs: [5, -4], lift: [0, 1], near: [-4, 10], far: [5, 10] },
    { legs: [1, 0], lift: [0, 3], bob: -1, near: [0, 11] },
    { legs: [-5, 5], lift: [1, 0], near: [4, 10], far: [-3, 10] },
    { legs: [0, 1], lift: [3, 0], bob: -1, near: [0, 11] },
  ],
  wipe: [[6, 8], [9, 8], [11, 8], [8, 9]].map((near, i) => ({ near, lean: i === 2 ? 2 : 1, item: cloth, nod: 1 })),
  count: [[7, 8], [8, 9], [9, 8], [8, 8]].map((near) => ({ near, far: [7, 9], nod: 1, item: pen, lean: 1 })),
  stir: [[8, 5], [10, 6], [9, 7], [7, 6]].map((near) => ({ near, item: ladle, lean: 1, nod: 1 })),
  soup: [{ near: [6, 7] }, { near: [6, 4], nod: 1 }, { near: [6, 3], nod: 1, eyes: 'closed' }, { near: [6, 7] }].map((pose) => ({ ...pose, far: [9, 8], sit: true, item: bowl })),
  rope: [
    { lean: 2, near: [10, 6], far: [11, 7], legs: [-3, 3] },
    { lean: 1, near: [8, 6], far: [9, 7], legs: [-3, 3] },
    { lean: -1, near: [6, 7], far: [8, 8], legs: [-3, 3], eyes: 'closed' },
    { lean: 0, near: [8, 6], far: [9, 7], legs: [-3, 3] },
  ].map((pose) => ({ ...pose, item: rope })),
  read: [{}, {}, { bob: 1 }, { eyes: 'closed' }].map((pose) => ({ ...pose, near: [6, 6], far: [8, 7], nod: 1, item: letter })),
  doze: [{ nod: 1 }, { nod: 2 }, { nod: 3 }, { nod: 2 }].map((pose) => ({ ...pose, sit: true, eyes: 'closed', near: [4, 9], far: [6, 9] })),
};

const PEOPLE = {
  yen: ['idle', 'look', 'walk', 'wipe', 'count', 'stir'],
  chen: ['idle', 'look', 'walk', 'soup', 'rope'],
  yu: ['idle', 'look', 'walk', 'read', 'doze'],
};

export const sheets = Object.fromEntries(
  Object.entries(PEOPLE).map(([id, rows]) => {
    const sheet = new Px(W * 4, H * rows.length);
    rows.forEach((name, row) => ACTIONS[name].forEach((pose, col) => sheet.paste(figure(LOOKS[id], pose), col * W, row * H)));
    return [id, sheet];
  }),
);
