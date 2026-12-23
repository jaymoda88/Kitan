/** 全畫面共用一個動畫迴圈。分頁看不到就停；玩家關掉動態時，只在內容改變時重畫。 */

export class Ticker {
  #stages = new Set();
  #handle = 0;
  #last = 0;
  motion = 'full';

  add({ draw, fps = 30 }) {
    const stage = { draw, gap: 1000 / fps - 2, last: -Infinity, dirty: true };
    this.#stages.add(stage);
    this.wake();
    return {
      invalidate: () => {
        stage.dirty = true;
        this.wake();
      },
      stop: () => this.#stages.delete(stage),
    };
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
    const moving = this.motion !== 'off';
    for (const stage of this.#stages) {
      if (!stage.dirty && (!moving || now - stage.last < stage.gap)) continue;
      const dt = Math.min(100, now - Math.max(stage.last, this.#last - 100, 0));
      stage.last = now;
      stage.dirty = false;
      stage.draw(moving ? now : 0, moving ? dt : 0, moving);
    }
    this.#last = now;
    if (moving && this.#stages.size) this.wake();
  }
}
