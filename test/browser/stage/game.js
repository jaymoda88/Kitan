export default {
  id: 'kitan-stage-checks',
  title: '舞台檢查',
  start: '起',
  state: { 在: true, 鑰匙: false, 拿: 0 },
  actors: {
    顏: { name: '顏姨', size: [40, 80], vars: () => ({ 色: '紅' }), looks: { 生氣: { 色: '藍' } }, layers: [{ src: '{色}.svg' }] },
    陳: { name: '老陳', size: [40, 80], layers: [{ src: '綠.svg' }] },
    偶: {
      name: '人偶',
      mount(el, { S }, look) {
        const node = document.createElement('p');
        node.className = '偶';
        el.append(node);
        return { sync: () => void (node.textContent = `${look().手 ?? '放下'}${S.拿}`) };
      },
    },
  },
  scenes: {
    房: {
      name: '房間',
      size: [200, 100],
      layers: [{ src: '牆.svg' }],
      areas: { 窗: [20, 10, 40, 30], 門: [[150, 20], [190, 20], [190, 90], [150, 90]], 斜: [[88, 0], [100, 0], [22, 50], [10, 50]] },
      spots: { 門口: { x: 10, y: 90, exit: true }, 桌: { x: 100, y: 90 } },
    },
  },
  npcs: { 明: { name: '阿明', sprite: { src: '人.svg', w: 20, h: 40, foot: [10, 40], anims: { idle: { row: 0, count: 1 } } }, schedule: (S) => (S.在 ? { at: '房', spot: '桌' } : null) } },
};
