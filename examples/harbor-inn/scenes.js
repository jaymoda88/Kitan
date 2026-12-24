/** 場景：圖層＋天氣＋燈光＋站位。站位的 via 是「從那裡走出來」會經過的點。 */
const scene = (dir, def) => ({ size: [240, 144], pixelated: true, ...def, layers: def.layers.map((l) => (typeof l.src === 'string' ? { ...l, src: `scene/${dir}-${l.src}.png` } : l)) });

export const scenes = {
  大廳: scene('lobby', {
    name: '旅店大廳',
    layers: [
      { src: 'back', z: 0 },
      { fx: 'rain', z: 1, rect: [58, 26, 46, 32], count: 26, length: 5 },
      { src: 'bars', z: 2 },
      { src: 'sandbags', z: 3, when: (S) => S.完成.沙包 },
      { src: 'bench', z: 100 },
      { src: 'stool', z: 118 },
      { src: 'table', z: 128 },
      { src: 'counter', z: 122 },
      { fx: 'dust', rect: [60, 24, 160, 60], glow: true, count: 12 },
      { src: 'lamps', glow: true },
    ],
    areas: { 門: [8, 34, 32, 64], 登記簿: [146, 73, 22, 13] },
    spots: {
      門口: { x: 24, y: 103, exit: true, face: 'right' },
      門邊: { x: 48, y: 106, face: 'left' },
      吧檯: { x: 184, y: 99, face: 'left', via: [[132, 101], [132, 108]] },
      帳本: { x: 164, y: 99, face: 'left', via: [[132, 101], [132, 108]] },
      桌邊: { x: 68, y: 125, face: 'right' },
      長椅前: { x: 116, y: 112, face: 'left' },
      長椅: { x: 118, y: 117, face: 'right' },
    },
    light: { ambient: '#96979c', lamps: [{ x: 88, y: 26, r: 92, color: '#8a6a40', flicker: 0.015 }, { x: 188, y: 26, r: 96, color: '#8a6a40', flicker: 0.015 }, { x: 100, y: 102, r: 34, color: '#5a3c1c', flicker: 0.08 }] },
  }),

  廚房: scene('kitchen', {
    name: '廚房',
    layers: [
      { src: 'back', z: 0 },
      { fx: 'rain', z: 1, rect: [150, 10, 40, 24], count: 20, length: 5 },
      { src: 'bars', z: 2 },
      { src: 'pot', z: 3 },
      { src: 'table', z: 136 },
      { src: 'fire', x: 30, y: 99, frames: { count: 4, fps: 8 }, glow: true },
      { fx: 'steam', x: 68, y: 72, glow: true, when: (S) => S.料備好 },
    ],
    areas: { 鍋子: [50, 72, 40, 20], 櫃子: [107, 11, 36, 17] },
    spots: { 門口: { x: 220, y: 101, exit: true, face: 'left' }, 灶前: { x: 100, y: 116, face: 'left' } },
    light: { ambient: '#9d9d9b', lamps: [{ x: 42, y: 108, r: 80, color: '#a05a26', flicker: 0.07 }, { x: 150, y: 30, r: 110, color: '#6a5c44' }] },
  }),

  碼頭: scene('dock', {
    name: '碼頭',
    layers: [
      { src: 'sky', z: 0 },
      { draw: sea, z: 1 },
      { draw: ferry, z: 2, when: (S) => S.渡輪 },
      { src: 'boat', z: 3, sway: { y: 2, x: 1, period: 3400 } },
      { src: 'pier', z: 4 },
      { src: 'post', z: 119 },
      { src: 'crates', z: 131 },
      { fx: 'splash', z: 5, rect: [0, 108, 240, 34], count: 20 },
      { draw: beam, glow: true, when: (S) => S.完成.燈 },
      { src: 'postLit', glow: true },
      { fx: 'rain', glow: true, count: 110, slant: 0.42, speed: 300, length: 9 },
    ],
    areas: { 船: [22, 50, 62, 48] },
    spots: { 岸邊: { x: 236, y: 126, exit: true }, 船邊: { x: 122, y: 124, face: 'left' } },
    light: (S) => ({ ambient: S.完成.燈 ? '#8a949c' : '#7d868e', lamps: [{ x: 152, y: 44, r: 84, color: '#8a6a3c', flicker: 0.03 }] }),
  }),

  燈室: scene('lamp', {
    name: '燈塔　燈室',
    layers: [
      { src: 'back', z: 0 },
      { fx: 'rain', z: 1, rect: [0, 14, 240, 86], count: 80, slant: 0.42, speed: 300, length: 8 },
      { src: 'frame', z: 2 },
      { src: 'lens', z: 3 },
      { src: 'bench', z: 130 },
      { draw: sweep, glow: true, when: (S) => S.完成.燈 },
      { src: 'lensLit', glow: true, when: (S) => S.完成.燈 },
    ],
    areas: { 透鏡: [93, 20, 54, 78] },
    spots: { 樓梯: { x: 20, y: 134, exit: true } },
    light: (S) => (S.完成.燈 ? { ambient: '#a9a48f', lamps: [{ x: 120, y: 60, r: 150, color: '#8f7a48' }] } : { ambient: '#6a747d', lamps: S.穿.提燈 ? [{ x: 66, y: 118, r: 86, color: '#a86e30', flicker: 0.06 }] : [] }),
    describe: (S) => (S.完成.燈 ? '燈在轉，光掃過海面。' : '透鏡是暗的。'),
  }),
};

function sea(ctx, { t, w }) {
  ctx.fillStyle = '#13262e';
  ctx.fillRect(0, 78, w, 28);
  for (let row = 0; row < 9; row++) {
    const y = 79 + row * 3;
    ctx.fillStyle = row % 3 ? '#1f3a44' : '#33565f';
    for (let x = -20; x < w; x += 13 + row * 2) {
      const drift = ((t / (90 - row * 6) + row * 37) % (13 + row * 2)) | 0;
      ctx.fillRect(x + drift + ((row * 7) % 11), y + Math.round(Math.sin(t / 700 + x * 0.4 + row)), 4 + row, 1);
    }
  }
}

/** 燈塔的光束：繞著燈轉，轉到背面時變窄變淡。 */
function beam(ctx, { t }) {
  const turn = (t / 6000) * Math.PI * 2;
  const reach = Math.cos(turn);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255, 226, 160, ${0.1 + 0.16 * Math.abs(reach)})`;
  ctx.beginPath();
  ctx.moveTo(212, 18);
  ctx.lineTo(212 + reach * 260, 18 + 34 - 26 * Math.abs(Math.sin(turn)));
  ctx.lineTo(212 + reach * 260, 18 - 14);
  ctx.fill();
  ctx.fillStyle = '#fff3cc';
  ctx.fillRect(209, 15, 6, 7);
}

function sweep(ctx, { t, w }) {
  const x = 120 + Math.cos((t / 6000) * Math.PI * 2) * 210;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255, 232, 176, .2)';
  ctx.beginPath();
  ctx.moveTo(120, 60);
  ctx.lineTo(x - 40, 0);
  ctx.lineTo(x + 40, 0);
  ctx.lineTo(x + 40 > w ? w + 60 : x + 60, 100);
  ctx.fill();
}

function ferry(ctx, { t, S }) {
  const y = Math.round(Math.sin(t / 900));
  const x = S.完成.燈 ? 104 : 12;
  ctx.fillStyle = '#0d1517';
  ctx.fillRect(x, 72 + y, 58, 9);
  ctx.fillRect(x + 10, 64 + y, 38, 8);
  ctx.fillRect(x + 36, 57 + y, 6, 8);
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i < 6; i++) ctx.fillRect(x + 13 + i * 6, 67 + y, 3, 2);
  ctx.fillStyle = '#ee8148';
  ctx.fillRect(x + 2, 70 + y, 2, 2);
}
