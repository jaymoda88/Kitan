import { windowOf } from '../core/output.js';

/**
 * @timer、@every：替引擎看時間。分頁藏起來時停住，玩家去查存檔不會被偷走時間。
 * 有視窗開著的時候，只有最上面那個視窗自己的計時在走。
 */
const STEP = 50;
/** 一次最多算過了幾毫秒。瀏覽器忙的時候會慢到一秒一次；再久就是電腦睡著了，那段時間不算。 */
const MOST = 1500;

export function timerSystem({ E, S, effect, cleanup }) {
  const waiting = new Map(); // 計時的代號 → 還剩幾毫秒
  const broken = new Set(); // 出過錯的不再叫，免得每秒跳一次通知
  let loop = 0;
  let last = 0;

  const paused = () => document.hidden || E.busy;

  const step = () => {
    const now = performance.now();
    const passed = Math.min(now - last, MOST);
    last = now;
    if (paused()) return;
    const top = [...document.querySelectorAll('dialog[open]')].at(-1);
    const front = S._dialogs.at(-1)?.key ?? null;
    if (top && top.dataset.key !== front) return; // 最上面是存檔、設定之類的
    for (const [id, left] of [...waiting]) {
      if (!waiting.has(id)) continue; // 前一個計時換了段落，這個已經取消
      const timer = S._timers.find((one) => one.id === id);
      if (timer && windowOf(timer.path) !== front) continue;
      const rest = left - passed;
      if (rest > 0) {
        waiting.set(id, rest);
        continue;
      }
      // 電腦睡醒之類的，不要一次補好幾下
      if (timer?.every) waiting.set(id, Math.max(rest + timer.ms, 0));
      else waiting.delete(id);
      if (timer && !E.tick(id) && S._timers.some((one) => one.id === id)) {
        broken.add(id);
        waiting.delete(id);
      }
    }
  };

  effect(() => {
    const ids = new Map([...S._timers].map(({ id, ms }) => [id, ms]));
    for (const id of [...waiting.keys()]) if (!ids.has(id)) waiting.delete(id);
    for (const id of [...broken]) if (!ids.has(id)) broken.delete(id);
    for (const [id, ms] of ids) if (!waiting.has(id) && !broken.has(id)) waiting.set(id, ms);
    if (waiting.size && !loop) {
      last = performance.now();
      loop = setInterval(step, STEP);
    } else if (!waiting.size && loop) {
      clearInterval(loop);
      loop = 0;
    }
  });
  cleanup(() => clearInterval(loop));
}
