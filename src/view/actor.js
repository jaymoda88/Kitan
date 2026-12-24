/**
 * 立繪：把一疊圖層依 z 合成到一張 canvas。
 *
 * 每層可以有：src（字串或候選清單，支援 {變數}）、when、tint、mask、alpha、blend、x、y、
 *            frames（逐格動畫）、blink（眨眼）、sway（呼吸、飄動）、draw（自己畫）。
 * 換差分時舊圖淡出、新圖淡入，不會閃。
 */

import { lively } from './ticker.js';

const FADE = 180;
const call = (value, ...args) => (typeof value === 'function' ? value(...args) : value);

export function actorPanel(el, api) {
  const { E, S, images, effect, cleanup } = api;
  const stage = document.createElement('div');
  stage.className = 'm-actor';
  const caption = document.createElement('div');
  caption.className = 'm-actor-text';
  el.append(stage, caption);

  let view = null;
  let shown = null;
  const swap = (id) => {
    if (shown === id) return;
    view?.stop();
    stage.replaceChildren();
    shown = id;
    const def = E.actors.get(id);
    view = def ? portrait(stage, def, api, () => S._look) : null;
  };

  effect(() => {
    swap(S._actor);
    el.hidden = !shown;
    view?.sync();
  });
  effect(() => {
    const lines = [call(E.actors.get(S._actor)?.describe, S, E) ?? []].flat();
    caption.replaceChildren(
      ...lines.filter(Boolean).map((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        return p;
      }),
    );
    stage.setAttribute('aria-label', lines.join(E.t('，')) || (E.actors.get(S._actor)?.name ?? E.t('立繪')));
  });
  stage.setAttribute('role', 'img');
  cleanup(images.onLoad(() => view?.redraw()));
  cleanup(() => view?.stop());
}

/** 一個人的立繪：{ sync, redraw, stop }。look() 是他現在的差分。右邊那一格和舞台上的每個人都用它。 */
export const portrait = (stage, def, api, look) => (def.mount ? custom(stage, def, api, look) : layered(stage, def, api, look));

/** Live2D、Spine、Three.js 之類的自訂渲染器：給一個 div，剩下都歸它管。 */
function custom(stage, def, api, look) {
  const child = api.child();
  const handle = def.mount(stage, child, look) ?? {};
  return { sync: () => handle.sync?.(), redraw() {}, stop: () => child.dispose() };
}

function layered(stage, def, { E, S, images, ticker }, look) {
  const [w, h] = def.size;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.className = def.pixelated ? 'is-pixelated' : '';
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = !def.pixelated;

  const layers = (def.layers ?? []).map((layer, i) => ({ layer, i, now: null, old: null, since: 0, nextBlink: 0 }));
  layers.sort((a, b) => (a.layer.z ?? 0) - (b.layer.z ?? 0) || a.i - b.i);
  let first = true;

  const pin = () => images.hold(canvas, layers.flatMap(({ now, old }) => [now, old]).filter((one) => one?.path));

  /** 算出每一層現在該長怎樣。讀到的狀態會被追蹤，變了才重算。 */
  function sync() {
    const vars = { ...def.vars?.(S, E), ...look() };
    for (const slot of layers) {
      const { layer } = slot;
      const visible = layer.when ? Boolean(layer.when(S, vars, E)) : true;
      let next = null;
      if (visible && layer.draw) next = { key: 'draw' };
      else if (visible) {
        const label = `立繪圖層「${layer.id ?? slot.i}」`;
        const path = images.resolve(call(layer.src, S, vars), vars, label);
        if (path) {
          const tint = call(layer.tint, S, vars) ?? null;
          const mask = layer.mask ? images.resolve(call(layer.mask, S, vars), vars, `${label}的遮罩`) : null;
          const blink = layer.blink ? images.resolve(layer.blink.src, vars, `${label}的眨眼`) : null;
          next = { path, tint, mask, blink, key: `${path}|${tint}|${mask}` };
        }
      }
      if (next) {
        next.alpha = call(layer.alpha, S, vars) ?? 1;
        next.x = call(layer.x, S, vars) ?? 0;
        next.y = call(layer.y, S, vars) ?? 0;
      }
      if (next?.key !== slot.now?.key) {
        slot.old = first ? null : slot.now;
        slot.since = performance.now();
      }
      slot.now = next;
      slot.vars = vars;
    }
    first = false;
    pin();
    task.invalidate();
  }

  function paint(slot, look, alpha, t, blinking) {
    const { layer } = slot;
    if (!look || alpha <= 0) return true;
    let dx = look.x;
    let dy = look.y;
    if (layer.sway && t) {
      const { x = 0, y = 0, period = 3600, phase = 0 } = layer.sway;
      const wave = Math.sin((t / period + phase) * Math.PI * 2);
      dx += x * wave;
      dy += y * wave;
      if (def.pixelated) [dx, dy] = [Math.round(dx), Math.round(dy)];
    }
    ctx.globalAlpha = look.alpha * alpha;
    ctx.globalCompositeOperation = layer.blend ?? 'source-over';
    if (layer.draw) {
      ctx.save();
      ctx.translate(dx, dy);
      layer.draw(ctx, { t, S, vars: slot.vars, w, h });
      ctx.restore();
      return true;
    }
    const image = images.styled(blinking && look.blink ? look.blink : look.path, look);
    if (!image) return false;
    if (layer.frames) {
      const { count, fps = 8 } = layer.frames;
      const fw = (image.naturalWidth ?? image.width) / count;
      const fh = image.naturalHeight ?? image.height;
      ctx.drawImage(image, Math.floor((t * fps) / 1000) % count * fw, 0, fw, fh, Math.round(dx), Math.round(dy), fw, fh);
    } else ctx.drawImage(image, dx, dy);
    return true;
  }

  function draw(t, dt, moving) {
    const now = performance.now();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    let fading = false;
    let dropped = false;
    let rest = Infinity; // 幾毫秒之後才會再變
    for (const slot of layers) {
      let blinking = false;
      if (slot.now?.blink && moving) {
        const [min, max] = slot.layer.blink.every ?? [2400, 6000];
        const length = slot.layer.blink.for ?? 130;
        if (now > slot.nextBlink + length) slot.nextBlink = now + min + Math.random() * (max - min);
        blinking = now >= slot.nextBlink;
        rest = Math.min(rest, slot.nextBlink + (blinking ? length + 1 : 0) - now);
      }
      if ((slot.now || slot.old) && lively(slot.layer)) rest = 0;
      const progress = moving ? Math.min(1, (now - slot.since) / FADE) : 1;
      if (slot.old && progress < 1) {
        // 舊圖留到新圖淡入完成；兩張都有時舊圖先墊滿，避免中途透出底色。
        fading = true;
        paint(slot, slot.old, slot.now ? 1 : 1 - progress, t, false);
        paint(slot, slot.now, progress, t, blinking);
      } else if (paint(slot, slot.now, 1, t, blinking)) {
        if (slot.old) {
          slot.old = null;
          dropped = true;
        }
      } else paint(slot, slot.old, 1, t, false); // 新圖還沒載完，先沿用舊圖
    }
    ctx.globalAlpha = 1;
    if (dropped) pin();
    if (fading) task.invalidate();
    return rest === Infinity ? false : rest;
  }

  const task = ticker.add({ draw, fps: def.fps ?? 30, el: canvas });
  return { sync, redraw: task.invalidate, stop: () => (images.hold(canvas), task.stop()) };
}
