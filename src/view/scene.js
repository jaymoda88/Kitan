/**
 * 場景：左側的小劇場。可以點的地方由 areas.js 疊在上面。
 * 背景圖層、天氣、燈光，加上依照狀態自己走位、做事的 NPC。
 */

import { areaLayer } from './areas.js';
import { SCENE_FX } from './scene-fx.js';
import { lively } from './ticker.js';

const SPEED = 38; // 每秒像素
const call = (value, ...args) => (typeof value === 'function' ? value(...args) : value);

/** 頭上的符號，5×7 點陣。 */
const MARKS = {
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  '…': ['.....', '.....', '.....', '.....', '.....', '.....', '#.#.#'],
  '♪': ['..##.', '..#.#', '..#..', '..#..', '.##..', '###..', '.#...'],
  z: ['.....', '.....', '####.', '...#.', '..#..', '.#...', '####.'],
};

export function scenePanel(el, api) {
  const { E, S, images, ticker, effect, cleanup } = api;
  const canvas = document.createElement('canvas');
  canvas.className = 'm-scene';
  canvas.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('p');
  caption.className = 'm-scene-text';
  el.append(canvas, caption);
  const ctx = canvas.getContext('2d');
  const shade = document.createElement('canvas');
  const shadeCtx = shade.getContext('2d');

  let def = null;
  let layers = [];
  let light = null;
  const people = new Map();
  let areas = null;

  function open(id) {
    def = E.scenes.get(id) ?? null;
    people.clear();
    layers = [];
    if (!def) return;
    const [w, h] = def.size;
    canvas.width = shade.width = w;
    canvas.height = shade.height = h;
    canvas.classList.toggle('is-pixelated', Boolean(def.pixelated));
    ctx.imageSmoothingEnabled = !def.pixelated;
    layers = (def.layers ?? []).map((layer) => {
      const make = layer.fx && (E.sceneFx.get(layer.fx) ?? SCENE_FX[layer.fx]);
      if (layer.fx && !make) E.warn(E.unknown('場景特效', layer.fx, [...E.sceneFx.keys(), ...Object.keys(SCENE_FX)]));
      return { layer, fx: make?.(layer, w, h) ?? null, path: null, visible: true };
    });
  }

  function sync(cut) {
    if (!def) return;
    for (const slot of layers) {
      const { layer } = slot;
      slot.visible = layer.when ? Boolean(layer.when(S, E.clock, E)) : true;
      slot.path = slot.visible && layer.src ? images.resolve(call(layer.src, S, E.clock), { ...S._look }, `場景「${def.id}」`) : null;
      slot.alpha = call(layer.alpha, S, E.clock) ?? 1;
    }
    light = call(def.light, S, E.clock) ?? null;

    const here = E.present();
    for (const who of here) {
      const spot = spotOf(who.spot);
      const known = people.get(who.id);
      const person = known ?? { id: who.id, x: spot.x, y: spot.y, spot, path: [], face: spot.face ?? 'right', at: 0 };
      person.who = who;
      person.leaving = false;
      person.src = images.resolve(call(who.def.sprite?.src, S, E), {}, `NPC「${who.id}」`);
      if (!known) {
        people.set(who.id, person);
        const exit = Object.values(def.spots ?? {}).find((s) => s.exit);
        if (!cut && exit) {
          Object.assign(person, { x: exit.x, y: exit.y, spot: exit });
          walk(person, spot);
        }
      } else if (person.spot !== spot) walk(person, spot);
      if (person.act !== who.act) {
        person.act = who.act;
        person.anim = null;
      }
    }
    for (const person of people.values()) {
      if (here.some((who) => who.id === person.id) || person.leaving) continue;
      const exit = Object.values(def.spots ?? {}).find((s) => s.exit);
      if (cut || !exit) people.delete(person.id);
      else {
        person.leaving = true;
        walk(person, exit);
      }
    }
    images.hold(canvas, [...layers.map(({ path }) => ({ path })), ...[...people.values()].map(({ src }) => ({ path: src }))]);
    task.invalidate();
  }

  const spotOf = (name) => def.spots?.[name] ?? { x: Math.round(def.size[0] / 2), y: def.size[1] - 10 };

  /** via 是「從站位走出來」會經過的點，進出都共用，NPC 才不會穿過吧檯。 */
  function walk(person, to) {
    const out = person.path.length ? [] : (person.spot.via ?? []);
    person.path = [...out, ...[...(to.via ?? [])].reverse(), [to.x, to.y]];
    person.spot = to;
  }

  function step(person, t, dt, moving) {
    let budget = (SPEED * dt) / 1000;
    if (!moving && person.path.length) {
      [person.x, person.y] = person.path.at(-1);
      person.path = [];
    }
    while (person.path.length && budget > 0) {
      const [tx, ty] = person.path[0];
      const [dx, dy] = [tx - person.x, ty - person.y];
      const distance = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.5) person.face = dx > 0 ? 'right' : 'left';
      if (distance <= budget) {
        [person.x, person.y] = [tx, ty];
        person.path.shift();
        budget -= distance;
      } else {
        person.x += (dx / distance) * budget;
        person.y += (dy / distance) * budget;
        budget = 0;
      }
    }
    if (person.path.length) return play(person, 'walk', t);
    if (person.leaving) return people.delete(person.id);
    person.face = person.spot.face ?? person.face;

    // 站定之後照目前的行為播放；一輪播完再抽下一個，待機才不會整齊得像機器。
    const { anims } = person.who.def.sprite ?? {};
    const pool = poolOf(person).map((a) => (typeof a === 'string' ? { anim: a, weight: 1 } : a));
    const current = anims?.[person.anim];
    const inPool = pool.some((option) => option.anim === person.anim);
    const finished = current && t - person.at >= (current.count / (current.fps ?? 4)) * 1000;
    if (!inPool || finished) {
      let roll = Math.random() * pool.reduce((sum, option) => sum + (option.weight ?? 1), 0);
      const next = pool.find((option) => (roll -= option.weight ?? 1) < 0) ?? pool[0];
      play(person, next.anim, t, finished);
    }
    return true;
  }

  function play(person, name, t, restart = false) {
    if (person.anim === name && !restart) return true;
    person.anim = name;
    person.at = t;
    return true;
  }

  const animOf = ({ who: { def: { sprite } }, anim }) => sprite?.anims?.[anim] ?? sprite?.anims?.idle ?? { row: 0, count: 1 };
  const poolOf = ({ who: { def: one }, act }) => [one.acts?.[act]?.anim ?? one.acts?.[act]?.anims ?? one.idle ?? 'idle'].flat();
  const flashOf = (person, t) => (person.flash && t < person.flash.until ? person.flash.mark : null);

  /** 走路、播動作、頭上有符號，都要一直畫。 */
  const busy = (person, t) => person.path.length > 0 || animOf(person).count > 1 || poolOf(person).length > 1 || Boolean(MARKS[flashOf(person, t) ?? person.who.mark]);

  function drawPerson(person, t) {
    const { sprite } = person.who.def;
    const image = images.get(person.src);
    if (!sprite || !image) return;
    const anim = animOf(person);
    const frame = Math.floor(((t - person.at) * (anim.fps ?? 4)) / 1000) % anim.count;
    const { w, h } = sprite;
    const [fx, fy] = sprite.foot ?? [w / 2, h];
    const x = Math.round(person.x);
    const y = Math.round(person.y);
    ctx.save();
    ctx.translate(x, y);
    if (person.face === 'left') ctx.scale(-1, 1);
    ctx.drawImage(image, Math.max(0, frame) * w, (anim.row ?? 0) * h, w, h, -fx, -fy, w, h);
    ctx.restore();
  }

  function drawMark(person, t) {
    const pattern = MARKS[flashOf(person, t) ?? person.who.mark];
    if (!pattern || person.path.length) return;
    const { sprite } = person.who.def;
    const lift = Math.round(Math.sin(t / 260));
    const x = Math.round(person.x) - 2;
    const y = Math.round(person.y) - (sprite?.foot?.[1] ?? sprite?.h ?? 40) - 10 + lift;
    for (const [color, ox, oy] of [['#0c1214', 1, 1], [person.who.def.color ?? '#f3d27a', 0, 0]]) {
      ctx.fillStyle = color;
      pattern.forEach((row, j) => [...row].forEach((dot, i) => dot === '#' && ctx.fillRect(x + i + ox, y + j + oy, 1, 1)));
    }
  }

  function drawLight(t) {
    const { ambient = '#ffffff', lamps = [] } = light;
    const [w, h] = def.size;
    shadeCtx.globalCompositeOperation = 'source-over';
    shadeCtx.fillStyle = ambient;
    shadeCtx.fillRect(0, 0, w, h);
    shadeCtx.globalCompositeOperation = 'lighter';
    lamps.forEach(({ x, y, r, color = '#ffd9a0', flicker = 0 }, i) => {
      const wobble = 1 + flicker * (Math.sin(t / 90 + i * 2) * 0.5 + Math.sin(t / 37 + i) * 0.5);
      const glow = shadeCtx.createRadialGradient(x, y, 0, x, y, Math.max(1, r * wobble));
      glow.addColorStop(0, color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      shadeCtx.fillStyle = glow;
      shadeCtx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(shade, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLayer({ layer, fx, path, alpha }, t, dt) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = layer.blend ?? 'source-over';
    if (fx) fx(ctx, t, dt);
    else if (layer.draw) layer.draw(ctx, { t, dt, S, clock: E.clock, w: def.size[0], h: def.size[1] });
    else {
      const image = images.get(path);
      if (image) {
        const sway = layer.sway ? Math.sin((t / (layer.sway.period ?? 4000)) * Math.PI * 2) : 0;
        const x = Math.round((layer.x ?? 0) + (layer.sway?.x ?? 0) * sway);
        const y = Math.round((layer.y ?? 0) + (layer.sway?.y ?? 0) * sway);
        if (layer.frames) {
          const { count, fps = 6 } = layer.frames;
          const w = image.naturalWidth / count;
          ctx.drawImage(image, (Math.floor((t * fps) / 1000) % count) * w, 0, w, image.naturalHeight, x, y, w, image.naturalHeight);
        } else ctx.drawImage(image, x, y);
      }
    }
    ctx.restore();
  }

  function draw(t, dt, moving) {
    if (!def) return false;
    for (const person of [...people.values()]) step(person, t, dt, moving);
    areas.place();
    ctx.clearRect(0, 0, ...def.size);
    // z 用「腳踩在哪一條線」來比，前景桌椅設成自己的底線就會正確遮住人。
    const items = [
      ...layers.filter((slot) => slot.visible && !slot.layer.glow).map((slot) => ({ z: slot.layer.z ?? 0, draw: () => drawLayer(slot, t, dt) })),
      ...[...people.values()].map((person) => ({ z: person.spot.z ?? person.y, draw: () => drawPerson(person, t) })),
    ].sort((a, b) => a.z - b.z);
    for (const item of items) item.draw();
    if (light) drawLight(t);
    for (const slot of layers) if (slot.visible && slot.layer.glow) drawLayer(slot, t, dt);
    for (const person of people.values()) drawMark(person, t);
    if (light?.lamps?.some(({ flicker }) => flicker) || layers.some((slot) => slot.visible && lively(slot.layer)) || [...people.values()].some((person) => busy(person, t))) return undefined;
    return false;
  }

  /** 可以點的地方：場景的 areas，或正在場景裡的 NPC。 */
  function find(name) {
    if (!def) return null;
    if (Object.hasOwn(def.areas ?? {}, name)) return def.areas[name];
    const person = people.get(name);
    const { sprite } = person?.who.def ?? {};
    if (!sprite || person.leaving || !images.get(person.src)) return null;
    const { w, h } = sprite;
    const [fx, fy] = sprite.foot ?? [w / 2, h];
    return [Math.round(person.x) - (person.face === 'left' ? w - fx : fx), Math.round(person.y) - fy, w, h];
  }

  areas = areaLayer(el, canvas, api, { find, size: () => def?.size ?? [1, 1] });
  const task = ticker.add({ draw, fps: 30, el: canvas });
  let shown;
  effect(() => {
    const cut = shown !== S._scene || api.isCut();
    if (cut) {
      shown = S._scene;
      open(shown);
    }
    el.hidden = !def;
    sync(cut);
    if (cut) areas.measure();
  });
  effect(() => {
    const scene = E.scenes.get(S._scene);
    const doing = E.present().filter((who) => who.label).map((who) => E.t('{誰}{在做什麼}', { 誰: who.name, 在做什麼: who.label }));
    caption.textContent = call(scene?.describe, S, E.clock) ?? (doing.length ? E.t('{句子}。', { 句子: doing.join(E.t('，')) }) : '');
  });

  cleanup(images.onLoad(task.invalidate));
  cleanup(task.stop);
  cleanup(() => images.hold(canvas));
  cleanup(
    E.on('emote', ({ id, mark }) => {
      const person = people.get(id);
      if (person) person.flash = { mark, until: performance.now() + 1800 };
      task.invalidate();
    }),
  );
}
