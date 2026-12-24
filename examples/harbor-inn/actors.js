/** 顏姨和老陳的立繪。身體一張，表情疊上去；名字和顏色在 npcs.js。 */
const person = (dir, looks) => ({
  size: [128, 200],
  pixelated: true,
  vars: () => ({ eyes: 'open', brow: 'calm', mouth: 'flat' }),
  looks,
  layers: [
    { id: '身體', z: 0, src: `cast/${dir}/body.png` },
    { id: '眼睛', z: 10, src: `cast/${dir}/eyes-{eyes}.png`, blink: { src: `cast/${dir}/eyes-closed.png` } },
    { id: '嘴', z: 11, src: `cast/${dir}/mouth-{mouth}.png` },
    { id: '眉', z: 12, src: `cast/${dir}/brow-{brow}.png` },
  ],
});

export const actors = {
  顏: person('yen', { 微笑: { mouth: 'smile', eyes: 'narrow' }, 交代: { brow: 'firm' }, 擔心: { brow: 'worry', mouth: 'open' }, 瞪: { brow: 'firm', eyes: 'narrow', mouth: 'frown' } }),
  老陳: person('chen', { 笑: { mouth: 'smile', eyes: 'narrow' }, 大聲: { brow: 'firm', mouth: 'open' }, 無辜: { brow: 'up' } }),
};
