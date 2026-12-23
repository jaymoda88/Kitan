/**
 * 文字改了一小塊時，只換那一小塊：旁邊正在打字的輸入框、播到一半的影片、掛著的元件都不會動。
 *
 * 做法是留一份剛印出來時的樣子（底稿），新的跟底稿比，不跟畫面比：
 * 畫面上的東西可能被外掛改過，底稿不會。
 */

/** 裡面的內容由別人接手，不能只換一部分。 */
const SEALED = '.m-mount, .m-fx, .m-live, .m-hole, [data-input], .m-reveal';

export class Painted {
  #host;
  #base; // 底稿
  #live = new WeakMap(); // 底稿的節點 → 畫面上的節點

  constructor(host, fragment) {
    this.#host = host;
    this.reset(fragment);
  }

  /** 整塊重畫。 */
  reset(fragment) {
    this.#base = fragment.cloneNode(true);
    this.#pair(this.#base, fragment);
    this.#live.set(this.#base, this.#host);
    this.#host.replaceChildren(fragment);
  }

  #pair(base, live) {
    this.#live.set(base, live);
    for (let a = base.firstChild, b = live.firstChild; a; a = a.nextSibling, b = b.nextSibling) this.#pair(a, b);
  }

  /**
   * 換成新的內容。added 是新放進去的節點，removed 是拿掉的，都是畫面上的。
   * 畫面被外掛改得對不起來時，整塊重畫。
   */
  update(fragment) {
    const changes = { added: [], removed: [] };
    const plan = [];
    if (this.#compare(this.#base, fragment, plan)) {
      for (const run of plan) run(changes);
      return changes;
    }
    changes.removed.push(...this.#host.childNodes);
    changes.added.push(...fragment.childNodes);
    this.reset(fragment);
    return changes;
  }

  /** 先比完再動手：中途才發現對不起來，就還沒有改到任何東西。 */
  #compare(base, next, plan) {
    const old = [...base.childNodes];
    const fresh = [...next.childNodes];
    let [a, b] = [0, 0];
    for (const [i, j] of [...align(old, fresh), [old.length, fresh.length]]) {
      if ((i > a || j > b) && !this.#swap(base, old.slice(a, i), fresh.slice(b, j), old[i] ?? null, plan)) return false;
      [a, b] = [i + 1, j + 1];
    }
    return true;
  }

  /** gone 換成 come，放在 after 前面。都是底稿的節點。 */
  #swap(base, gone, come, after, plan) {
    // 標籤和屬性都沒變，只有裡面不一樣：往裡面找
    if (gone.length === come.length && gone.every((node, i) => sameShell(node, come[i]))) return gone.every((node, i) => this.#compare(node, come[i], plan));

    const host = this.#live.get(base);
    const live = gone.map((node) => this.#live.get(node));
    if (live.some((node) => node.parentNode !== host)) return false;
    const anchor = after && this.#live.get(after);
    if (anchor && anchor.parentNode !== host) return false;
    plan.push((changes) => {
      const copies = come.map((node) => node.cloneNode(true));
      copies.forEach((copy, i) => this.#pair(copy, come[i]));
      const spot = anchor ?? live.at(-1)?.nextSibling ?? null;
      for (const node of come) host.insertBefore(node, spot);
      for (const node of live) node.remove();
      for (const node of copies) base.insertBefore(node, after);
      for (const node of gone) node.remove();
      changes.added.push(...come);
      changes.removed.push(...live);
    });
    return true;
  }
}

/** 兩排節點裡一樣的有哪些：[[舊的第幾個, 新的第幾個], …]。中間少了一個，後面的還是對得起來。 */
function align(old, fresh) {
  const pairs = [];
  let head = 0;
  while (head < old.length && head < fresh.length && old[head].isEqualNode(fresh[head])) pairs.push([head, head++]);
  let tail = 0;
  while (tail < old.length - head && tail < fresh.length - head && old.at(-1 - tail).isEqualNode(fresh.at(-1 - tail))) tail++;
  const [m, n] = [old.length - tail - head, fresh.length - tail - head];
  if (m && n && m * n <= 40000) {
    // 最長共同子序列。先換成文字再比，不然每一格都要走訪一次節點
    const key = (node) => node.outerHTML ?? `${node.nodeType}${node.data}`;
    const [x, y] = [old.slice(head, head + m).map(key), fresh.slice(head, head + n).map(key)];
    const best = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) best[i][j] = x[i] === y[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    for (let i = 0, j = 0; i < m && j < n; ) {
      if (x[i] === y[j]) pairs.push([head + i++, head + j++]);
      else if (best[i + 1][j] >= best[i][j + 1]) i++;
      else j++;
    }
  }
  for (let i = tail; i > 0; i--) pairs.push([old.length - i, fresh.length - i]);
  return pairs;
}

const sameShell = (a, b) => a.nodeType === 1 && b.nodeType === 1 && !a.matches(SEALED) && a.cloneNode(false).isEqualNode(b.cloneNode(false));

/** root 自己和裡面所有符合的元素。 */
export const within = (root, selector) => (root.nodeType === 1 || root.nodeType === 11 ? [...(root.matches?.(selector) ? [root] : []), ...root.querySelectorAll(selector)] : []);
