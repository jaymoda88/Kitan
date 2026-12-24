/**
 * 場景上可以點的地方。選項底下寫了 @click 窗，點場景裡的窗就等於選那個選項：
 * 條件、代價、鎖住的原因、回上一步都跟平常一樣。名字是場景的 areas，或場景裡某個 NPC（框會跟著他走）。
 */

import { draw } from './draw.js';

/** 引擎 → 現在場景上真的點得到哪些選項。選項區要看這個，@click … only 的才知道要不要列出來。 */
const live = new WeakMap();
const boardOf = (E) => {
  if (!live.has(E)) live.set(E, { ids: new Set() });
  return live.get(E);
};

/** 這個選項是不是只要點場景就好，不用再列一次。場景沒顯示、那個人不在時，還是要列，玩家才不會卡住。 */
export function onlyInScene(E, item) {
  const board = boardOf(E);
  E.store.track(board, 'ids');
  return Boolean(item.click?.only) && board.ids.has(item.id);
}

/** 畫布的內容在元素裡的位置和縮放，照 object-fit 算。 */
export function fitOf(canvas, [w, h]) {
  const { clientWidth: W, clientHeight: H } = canvas;
  const { objectFit, objectPosition } = getComputedStyle(canvas);
  if (objectFit === 'fill' || !W || !H) return { x: 0, y: 0, sx: W / w, sy: H / h };
  const scale = objectFit === 'cover' ? Math.max(W / w, H / h) : Math.min(W / w, H / h);
  const [px, py = px] = objectPosition.split(' ').map((one) => (one.endsWith('%') ? parseFloat(one) / 100 : 0.5));
  return { x: (W - w * scale) * px, y: (H - h * scale) * py, sx: scale, sy: scale };
}

/** 點是不是落在正規化多邊形（0..1）裡面。 */
export function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 被對話框、面板或別的熱區蓋住，露出來的不到四分之一。捲到畫面外的不算，被容器本身裁掉的算蓋住。 */
export function covered(node, points = null) {
  const { left, top, width, height } = node.getBoundingClientRect();
  if (width <= 0 || height <= 0) return true;
  const clip = node.parentElement?.getBoundingClientRect?.();
  const visible = (px, py) => !clip || (px >= clip.left && px <= clip.right && py >= clip.top && py <= clip.bottom);
  let open = 0;
  let total = 0;
  for (let i = 0; i < 36; i++) {
    const gx = ((i % 6) + 0.5) / 6;
    const gy = (Math.floor(i / 6) + 0.5) / 6;
    if (points && !insidePolygon(gx, gy, points)) continue;
    total++;
    const [px, py] = [left + gx * width, top + gy * height];
    if (!visible(px, py)) continue;
    const hit = document.elementFromPoint(px, py);
    if (hit === null || hit === node) open++;
  }
  if (!total && points?.length) {
    const [cx, cy] = points.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0]).map((v) => v / points.length);
    const [px, py] = [left + cx * width, top + cy * height];
    if (!visible(px, py)) return true;
    const hit = document.elementFromPoint(px, py);
    return !(hit === null || hit === node);
  }
  return total > 0 && open < total / 4;
}

/** 一塊區域 → 外框和形狀。[x, y, 寬, 高] 是方的，[[x, y], …] 是多邊形。 */
export function shapeOf(area) {
  if (!Array.isArray(area[0])) return { box: area, points: null };
  const [xs, ys] = [0, 1].map((i) => area.map((point) => point[i]));
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { box: [x, y, Math.max(...xs) - x, Math.max(...ys) - y], points: area };
}

/** find(名字) 回傳那塊區域現在在哪，不在場景裡就是 null。size() 是場景的大小。 */
export function areaLayer(el, canvas, api, { find, size }) {
  const { E, S, effect, cleanup } = api;
  const box = document.createElement('div');
  box.className = 'm-areas';
  const tip = document.createElement('div');
  tip.className = 'm-area-tip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  box.append(tip);
  el.append(box);
  const nodes = new Map(); // 選項代號 → { node, at, covered }
  let items = [];

  const board = boardOf(E);
  const publish = (ids) => {
    if (ids.size === board.ids.size && [...ids].every((id) => board.ids.has(id))) return;
    board.ids = ids;
    E.store.trigger(board, 'ids');
  };

  function show(node) {
    const { item } = [...nodes.values()].find((one) => one.node === node) ?? {};
    if (!item) return void (tip.hidden = true);
    tip.replaceChildren(draw(E, item.label));
    const more = item.locked ? item.locked.join(E.t('；')) : (item.hint ?? '');
    if (more) {
      const small = document.createElement('small');
      small.append(draw(E, more));
      tip.append(small);
    }
    tip.classList.toggle('is-locked', Boolean(item.locked));
    tip.hidden = false;
    // 放在那一塊的上面；放不下就放下面。左右不超出場景
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = node;
    const [tw, th] = [tip.offsetWidth, tip.offsetHeight];
    tip.style.left = `${Math.max(0, Math.min(box.clientWidth - tw, x + w / 2 - tw / 2))}px`;
    tip.style.top = `${y - th - 6 >= 0 ? y - th - 6 : Math.min(box.clientHeight - th, y + h + 6)}px`;
  }

  /** 畫布現在多大、內容怎麼縮放。要問瀏覽器，比較慢，所以大小變了、換了場景或選項才量。 */
  let fit = null;
  function measure() {
    fit = nodes.size && canvas.clientWidth > 0 && getComputedStyle(box).display !== 'none' ? fitOf(canvas, size()) : null;
    if (fit) Object.assign(box.style, { left: `${canvas.offsetLeft}px`, top: `${canvas.offsetTop}px`, width: `${canvas.clientWidth}px`, height: `${canvas.clientHeight}px` });
    place();
    // 選項和文字排好之後才看得出有沒有蓋住。一回合只看一次，列出來之後版面再變也不會跳來跳去
    cancelAnimationFrame(frame);
    if (fit && items.some((item) => item.click.only)) frame = requestAnimationFrame(look);
  }

  let frame = 0;
  function look() {
    if (document.querySelector('dialog[open]')) return;
    for (const one of nodes.values()) one.covered = !one.node.hidden && one.item.click.only && covered(one.node, one.points);
    place(true);
  }

  /** 把框擺到位。NPC 在走路時每一格都會叫，沒變就不碰。 */
  function place(checking = false) {
    const ids = new Set();
    const { x: ox, y: oy, sx, sy } = fit ?? {};
    let revealed = false;
    for (const [id, one] of nodes) {
      const area = fit ? find(one.item.click.at) : null;
      const wasHidden = one.node.hidden;
      one.node.hidden = !area;
      if (!area) continue;
      if (wasHidden && !checking && one.item.click.only) revealed = true;
      if (!one.covered) ids.add(id);
      const { box: [x, y, w, h], points } = shapeOf(area);
      const at = [ox + x * sx, oy + y * sy, w * sx, h * sy].map((n) => Math.round(n * 10) / 10);
      const key = `${at.join()}|${points ? JSON.stringify(points) : ''}`;
      if (one.at === key) continue;
      one.at = key;
      one.points = points ? points.map(([px, py]) => [w ? (px - x) / w : 0.5, h ? (py - y) / h : 0.5]) : null;
      Object.assign(one.node.style, { left: `${at[0]}px`, top: `${at[1]}px`, width: `${at[2]}px`, height: `${at[3]}px`, clipPath: points ? `polygon(${points.map(([px, py]) => `${((px - x) / w) * 100}% ${((py - y) / h) * 100}%`)})` : '' });
    }
    publish(ids);
    if (revealed && !checking) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    }
  }

  effect(() => {
    void [S._turn, S._scene, S._layout];
    // 同一個地方有好幾個選項時，第一個能選的算數，其他的留在選項區
    const best = new Map();
    for (const item of E.menu()) {
      if (!item.click) continue;
      const now = best.get(item.click.at);
      if (!now || (now.locked && !item.locked)) best.set(item.click.at, item);
    }
    items = [...best.values()];
    for (const [id, { node }] of nodes) {
      if (items.some((item) => item.id === id)) continue;
      node.remove();
      nodes.delete(id);
    }
    for (const item of items) {
      if (!nodes.has(item.id)) {
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'm-area';
        nodes.set(item.id, { node, at: null, points: null, covered: false });
        box.append(node);
      }
      const one = nodes.get(item.id);
      one.item = item;
      const { node } = one;
      node.dataset.id = item.id;
      node.dataset.area = item.click.at;
      node.classList.toggle('is-locked', Boolean(item.locked));
      node.setAttribute('aria-disabled', String(Boolean(item.locked)));
      const words = [item.label, ...(item.locked ?? [])].map((html) => draw(E, html).textContent).join(E.t('，'));
      node.setAttribute('aria-label', words);
      // 選項區也有的，鍵盤和報讀軟體走那一邊就好，不要唸兩次
      node.tabIndex = item.click.only ? 0 : -1;
      node.toggleAttribute('data-only', item.click.only);
      if (item.click.only) node.removeAttribute('aria-hidden');
      else node.setAttribute('aria-hidden', 'true');
    }
    if (!items.length) tip.hidden = true;
    measure();
  });

  const areaOf = (event) => event.target.closest?.('.m-area');
  box.addEventListener('click', (event) => {
    const node = areaOf(event);
    if (!node) return;
    tip.hidden = true;
    if (node.getAttribute('aria-disabled') === 'true') show(node); // 觸控沒有滑過去，點了要看得到原因
    else E.choose(node.dataset.id);
  });
  for (const name of ['pointerover', 'focusin']) box.addEventListener(name, (event) => areaOf(event) && event.pointerType !== 'touch' && show(areaOf(event)));
  for (const name of ['pointerout', 'focusout']) box.addEventListener(name, (event) => event.pointerType !== 'touch' && void (tip.hidden = true));

  const watch = new ResizeObserver(() => measure());
  watch.observe(canvas);
  watch.observe(el);
  cleanup(() => (watch.disconnect(), cancelAnimationFrame(frame), publish(new Set())));
  return { place, measure };
}
