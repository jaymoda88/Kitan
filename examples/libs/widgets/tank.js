import { Application, Container, Graphics } from 'pixi.js';
import { make } from 'mise-engine';

const [W, H] = [160, 96]; // 用低解析度畫，再由 CSS 放大成像素風
const COLORS = ['#f2b04a', '#e8694f', '#7fd1c0', '#d98fd0'];

/** pixi.js：水族箱。當面板用時跟著 $魚 變；放進文字裡可以指定數量：@mount 魚缸 魚=2 */
export function tank(el, { S, props, ticker, effect, cleanup }) {
  const box = make('div', 'lib-tank');
  box.setAttribute('role', 'img');
  el.append(box);

  const app = new Application();
  let task = null;
  let ready = false;
  let closed = false;
  const destroy = () => app.destroy({ removeView: true }, { children: true });

  // Pixi 的初始化是非同步的，元件可能在它完成之前就被收掉，兩種順序都要處理。
  cleanup(() => {
    closed = true;
    task?.stop();
    if (ready) destroy();
  });

  app
    .init({ width: W, height: H, antialias: false, autoStart: false, sharedTicker: false, preference: ['webgl', 'canvas'] })
    .then(() => {
      ready = true;
      if (closed) return destroy();
      box.append(app.canvas);
      const school = new Container();
      const lamp = new Graphics().rect(0, 0, W, H).fill('#04121a');
      app.stage.addChild(scenery(), school, lamp);

      // 用引擎的共用迴圈，分頁隱藏或玩家關掉動態時會一起停。
      task = ticker.add({
        fps: 30,
        draw(t) {
          for (const [i, fish] of school.children.entries()) swim(fish, i, t);
          app.render();
        },
      });
      effect(() => {
        const count = props.魚 ?? S.魚;
        while (school.children.length < count) school.addChild(drawFish(COLORS[school.children.length % COLORS.length]));
        while (school.children.length > count) school.children.at(-1).destroy();
        lamp.alpha = 0.75 * (1 - S.亮度 / 100);
        box.setAttribute('aria-label', `水族箱，裡面有 ${count} 條魚`);
        task.invalidate();
      });
    })
    .catch((error) => {
      if (closed) return;
      console.error('水族箱打不開', error);
      box.textContent = '這台裝置畫不出水族箱，不影響遊戲進行。';
    });
}

function scenery() {
  const g = new Graphics().rect(0, 0, W, H).fill('#1d5a73').rect(0, 0, W, 3).fill('#6fb4c4').rect(0, H - 10, W, 10).fill('#b99a63');
  for (const [x, h] of [[14, 26], [20, 18], [118, 34], [125, 22], [131, 28]]) {
    for (let y = 0; y < h; y += 4) g.rect(x + (y % 8 ? 1 : 0), H - 10 - y - 4, 3, 4).fill('#3f8f5b');
  }
  return g;
}

function drawFish(color) {
  return new Graphics().rect(-5, -2, 10, 5).fill(color).rect(-3, -3, 6, 7).fill(color).rect(-8, -3, 3, 2).fill(color).rect(-8, 2, 3, 2).fill(color).rect(3, -1, 1, 1).fill('#10191b');
}

function swim(fish, i, t) {
  const lap = 9000 + i * 1700;
  const p = (t / lap + i * 0.29) % 1; // 一半時間往右，一半往左
  const right = p < 0.5;
  fish.scale.x = right ? 1 : -1;
  fish.x = Math.round(12 + (right ? p * 2 : 2 - p * 2) * (W - 24));
  fish.y = Math.round(18 + ((i * 23) % (H - 42)) + Math.sin(t / 700 + i) * 2);
}
