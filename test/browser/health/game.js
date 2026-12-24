/** 數每塊畫布被重畫幾次。立繪、場景開始畫之前就要裝好。 */
const count = (globalThis.drawn = new Map());
const { clearRect } = CanvasRenderingContext2D.prototype;
CanvasRenderingContext2D.prototype.clearRect = function (...area) {
  count.set(this.canvas, (count.get(this.canvas) ?? 0) + 1);
  return clearRect.apply(this, area);
};

export default {
  id: 'kitan-health-checks',
  title: '體質檢查',
  start: '起',
  clock: { start: '08:00' },
  state: { 錢: 0, 衣: '紅', 搖: false, 眨: false, 在: false },
  actor: {
    size: [40, 60],
    layers: [
      { id: '身', src: (S) => `${S.衣}.svg` },
      { id: '搖', src: '眼.svg', when: (S) => S.搖, sway: { x: 4 } },
      { id: '眨', src: '紅.svg', when: (S) => S.眨, blink: { src: '眼.svg', every: [200, 200], for: 60 } },
    ],
  },
  scenes: { 屋: { name: '小屋', size: [160, 90], layers: [{ src: '藍.svg' }], spots: { 門: { x: 10, y: 80, exit: true }, 桌: { x: 40, y: 80 } } } },
  npcs: { 明: { name: '阿明', sprite: { src: '人.svg', w: 40, h: 60, anims: { idle: { row: 0, count: 1 } } }, schedule: (S) => (S.在 ? { at: '屋', spot: '桌' } : null) } },
};
