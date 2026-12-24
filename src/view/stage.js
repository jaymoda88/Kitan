/**
 * 舞台：好幾個人的立繪站在一起。誰在台上、站哪、什麼表情，都是劇本用 @show、@hide 排的（S._stage）。
 * 每個人各自一張畫布，走位、進退場、變暗交給 CSS，所以人不動的時候一樣不重畫。
 */

import { portrait } from './actor.js';
import { isStill } from './layout.js';

const call = (value, ...args) => (typeof value === 'function' ? value(...args) : value);
const TIME = 280;
/** 從哪一邊進來、往哪一邊離開，單位是這個人的寬度。 */
const OFFSET = { left: ['-45%', '0'], right: ['45%', '0'], bottom: ['0', '18%'], none: ['0', '0'] };

/** 沒寫 at 的人平均分開站：一個在中間，兩個在三分之一處，人越多越靠邊。 */
export function spread(people) {
  const n = people.length;
  const margin = n <= 1 ? 50 : n === 2 ? 28 : 50 / n;
  return people.map(({ at }, i) => at ?? (n <= 1 ? 50 : margin + ((100 - margin * 2) * i) / (n - 1)));
}

export function stagePanel(el, api) {
  const { E, S, images, effect, cleanup } = api;
  const box = document.createElement('div');
  box.className = 'm-stage';
  el.append(box);
  const people = new Map(); // 名稱 → { node, view, look, x, from }

  /** 進退場：從近的那一邊滑進來。讀檔、回上一步、關掉動態時直接就位。 */
  function slide(node, { x, from }, leaving) {
    const [dx, dy] = OFFSET[from ?? (x < 40 ? 'left' : x > 60 ? 'right' : 'none')];
    const away = { opacity: 0, translate: `calc(-50% + ${dx}) ${dy}` };
    return node.animate(leaving ? [{}, away] : [away, {}], { duration: TIME, easing: leaving ? 'ease-in' : 'ease-out', fill: leaving ? 'forwards' : 'none' });
  }

  function leave(id, cut) {
    const one = people.get(id);
    people.delete(id);
    const done = () => {
      one.view.stop();
      one.node.remove();
    };
    if (cut) return done();
    one.node.classList.add('is-leaving');
    slide(one.node, one, true).finished.then(done, done);
  }

  function enter(id, def) {
    const node = document.createElement('div');
    node.className = 'm-person';
    node.dataset.who = id;
    node.setAttribute('role', 'img');
    const one = { node, look: {}, x: 50, from: null, view: null };
    one.view = portrait(node, def, api, () => one.look);
    people.set(id, one);
    return one;
  }

  effect(() => {
    const cut = api.isCut() || isStill();
    const cast = Object.entries(S._stage).filter(([id]) => E.actors.has(id));
    const talk = S._talk !== null && cast.some(([id]) => id === S._talk) ? S._talk : null;
    for (const id of [...people.keys()]) if (!cast.some(([name]) => name === id)) leave(id, cut);
    const xs = spread(cast.map(([, one]) => one));
    el.hidden = !cast.length;
    box.style.setProperty('--n', Math.max(1, cast.length));
    box.toggleAttribute('data-talk', talk !== null);
    cast.forEach(([id, { look, flip, from }], i) => {
      const def = E.actors.get(id);
      const fresh = !people.has(id);
      const one = people.get(id) ?? enter(id, def);
      one.look = { ...look };
      Object.assign(one, { x: xs[i], from });
      const { node } = one;
      node.style.setProperty('--x', xs[i]);
      node.classList.toggle('is-flipped', Boolean(flip));
      node.classList.toggle('is-talking', id === talk);
      node.classList.toggle('is-dim', talk !== null && id !== talk);
      const words = [call(def.describe, S, E) ?? []].flat().filter(Boolean).join(E.t('，'));
      node.setAttribute('aria-label', words || (def.name ?? E.npcs.get(id)?.name ?? id));
      if (box.children[i] !== node && fresh) box.append(node);
      one.view.sync();
      if (fresh && !cut) slide(node, one, false);
    });
  });
  cleanup(images.onLoad(() => people.forEach(({ view }) => view.redraw())));
  cleanup(() => people.forEach(({ view }) => view.stop()));
}
