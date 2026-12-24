/**
 * 全畫面共用一個動畫迴圈。沒有東西在動就停：手機才不會一直發熱。
 * 分頁看不到、畫布不在畫面上也停；玩家關掉動態時，只在內容改變時重畫。
 */

/** 會一直動的圖層。自己畫的不知道會不會動，當成會。 */
export const lively = (layer) => Boolean(layer.draw || layer.fx || layer.sway || layer.frames?.count > 1);

export class Ticker {
  #stages = new Set();
  #handle = 0;
  #timer = 0;
  #last = 0;
  #eye = null;
  motion = 'full';

  /**
   * draw(t, dt, moving) 回傳接下來要不要再畫：
   * 不回傳是一直畫；false 是不會動，等 invalidate()；數字是幾毫秒之後再畫。
   * 給了 el，它不在畫面上時就不畫。
   */
  add({ draw, fps = 30, el = null }) {
    const stage = { draw, gap: 1000 / fps - 2, last: -Infinity, dirty: true, wait: 0, seen: true };
    this.#stages.add(stage);
    if (el) this.#watch(el, stage);
    this.wake();
    return {
      invalidate: () => {
        stage.dirty = true;
        this.wake();
      },
      stop: () => {
        this.#stages.delete(stage);
        if (el) this.#eye?.unobserve(el);
      },
    };
  }

  #watch(el, stage) {
    if (typeof IntersectionObserver === 'undefined') return;
    const stages = (this.#eye ??= Object.assign(new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const one = this.#eye.stages.get(target);
        if (one.seen === isIntersecting) continue;
        one.seen = isIntersecting;
        one.dirty = true; // 看不到的時候可能變過
        this.wake();
      }
    }), { stages: new WeakMap() })).stages;
    stages.set(el, stage);
    this.#eye.observe(el);
  }

  setMotion(motion) {
    this.motion = motion;
    for (const stage of this.#stages) stage.dirty = true;
    this.wake();
  }

  wake() {
    if (!this.#handle) this.#handle = requestAnimationFrame((now) => this.#frame(now));
  }

  #frame(now) {
    this.#handle = 0;
    clearTimeout(this.#timer);
    const moving = this.motion !== 'off';
    let next = Infinity;
    for (const stage of this.#stages) {
      if (!stage.seen) continue;
      if (stage.dirty || (moving && now >= stage.wait && now - stage.last >= stage.gap)) {
        // 停了一陣子才又動的，從一格開始算，不要一下跳很遠
        const dt = stage.wait ? stage.gap + 2 : Math.min(100, now - Math.max(stage.last, this.#last - 100, 0));
        stage.last = now;
        stage.dirty = false;
        const rest = stage.draw(moving ? now : 0, moving ? dt : 0, moving);
        stage.wait = rest === false ? Infinity : rest > 0 ? now + rest : 0;
      }
      next = Math.min(next, stage.dirty ? 0 : moving ? stage.wait : Infinity);
    }
    this.#last = now;
    if (next <= now) this.wake();
    else if (next < Infinity) this.#timer = setTimeout(() => this.wake(), next - now);
  }
}
