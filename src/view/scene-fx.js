/** 場景裡的天氣與微粒。每個工廠回傳 (ctx, t, dt) => 畫一格。想加新的就寫進 sceneFx。 */

const rand = (a, b) => a + Math.random() * (b - a);

function clipped(rect, w, h) {
  const [x, y, rw, rh] = rect ?? [0, 0, w, h];
  return { x, y, w: rw, h: rh, begin: (ctx) => (ctx.beginPath(), ctx.rect(x, y, rw, rh), ctx.clip()) };
}

export const SCENE_FX = {
  rain({ rect, count = 60, color = 'rgba(190,214,220,.55)', slant = 0.25, speed = 230, length = 7 }, w, h) {
    const area = clipped(rect, w, h);
    const drops = Array.from({ length: count }, () => ({ x: rand(-area.h * slant, area.w), y: rand(0, area.h), v: rand(0.7, 1.25) }));
    return (ctx, t, dt) => {
      area.begin(ctx);
      ctx.fillStyle = color;
      for (const drop of drops) {
        drop.y += (speed * drop.v * dt) / 1000;
        if (drop.y > area.h) Object.assign(drop, { y: rand(-length, 0), x: rand(-area.h * slant, area.w) });
        const size = Math.round(length * drop.v);
        for (let i = 0; i < size; i++) {
          const y = drop.y - i;
          ctx.fillRect(Math.round(area.x + drop.x + y * slant), Math.round(area.y + y), 1, 1);
        }
      }
    };
  },

  /** 雨點打在地面上的小水花。 */
  splash({ rect, count = 14, color = 'rgba(200,220,224,.6)' }, w, h) {
    const area = clipped(rect, w, h);
    const spots = Array.from({ length: count }, () => ({ x: rand(0, area.w), y: rand(0, area.h), at: rand(0, 600) }));
    return (ctx, t, dt) => {
      ctx.fillStyle = color;
      for (const spot of spots) {
        spot.at += dt;
        if (spot.at > 600) Object.assign(spot, { at: rand(-300, 0), x: rand(0, area.w), y: rand(0, area.h) });
        if (spot.at < 0) continue;
        const r = Math.floor(spot.at / 130);
        const [x, y] = [Math.round(area.x + spot.x), Math.round(area.y + spot.y)];
        ctx.globalAlpha = 1 - spot.at / 700;
        ctx.fillRect(x - r, y, 1, 1);
        ctx.fillRect(x + r, y, 1, 1);
        if (r < 2) ctx.fillRect(x, y - 1 - r, 1, 1);
      }
    };
  },

  snow({ rect, count = 40, color = '#eef3f2', speed = 18 }, w, h) {
    const area = clipped(rect, w, h);
    const flakes = Array.from({ length: count }, () => ({ x: rand(0, area.w), y: rand(0, area.h), v: rand(0.5, 1.4), p: rand(0, 6) }));
    return (ctx, t, dt) => {
      area.begin(ctx);
      ctx.fillStyle = color;
      for (const flake of flakes) {
        flake.y = (flake.y + (speed * flake.v * dt) / 1000) % area.h;
        ctx.fillRect(Math.round(area.x + flake.x + Math.sin(t / 900 + flake.p) * 4), Math.round(area.y + flake.y), 1, 1);
      }
    };
  },

  dust({ rect, count = 14, color = 'rgba(255,232,190,.5)' }, w, h) {
    const area = clipped(rect, w, h);
    const motes = Array.from({ length: count }, () => ({ x: rand(0, area.w), y: rand(0, area.h), p: rand(0, 6), v: rand(2, 5) }));
    return (ctx, t, dt) => {
      ctx.fillStyle = color;
      for (const mote of motes) {
        mote.x = (mote.x + (mote.v * dt) / 1000) % area.w;
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t / 700 + mote.p);
        ctx.fillRect(Math.round(area.x + mote.x), Math.round(area.y + mote.y + Math.sin(t / 1100 + mote.p) * 3), 1, 1);
      }
    };
  },

  /** 熱湯、煙囪的白煙。 */
  steam({ x, y, count = 9, rise = 22, color = '#dfe6e2' }) {
    const puffs = Array.from({ length: count }, (_, i) => ({ life: i / count, dx: rand(-3, 3) }));
    return (ctx, t, dt) => {
      ctx.fillStyle = color;
      for (const puff of puffs) {
        puff.life += dt / 2200;
        if (puff.life > 1) Object.assign(puff, { life: 0, dx: rand(-3, 3) });
        ctx.globalAlpha = 0.35 * Math.sin(puff.life * Math.PI);
        const size = 1 + Math.round(puff.life * 3);
        ctx.fillRect(Math.round(x + puff.dx + Math.sin(puff.life * 7 + puff.dx) * 2), Math.round(y - puff.life * rise), size, size);
      }
    };
  },
};
