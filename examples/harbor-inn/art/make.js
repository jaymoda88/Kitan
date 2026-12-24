/** node art/make.js：重新產生示範用的全部素材。 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { layers } from './hero.js';
import { cast } from './cast.js';
import { sheets } from './npc.js';
import * as scenes from './scenes.js';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets');
for (const dir of ['hero', 'npc', 'scene', 'sound', ...Object.keys(cast).map((name) => `cast/${name}`)]) mkdirSync(path.join(assets, dir), { recursive: true });
let count = 0;
const save = (dir, set, prefix = '') => {
  for (const [name, image] of Object.entries(set)) {
    image.png(path.join(assets, dir, `${prefix}${name}.png`));
    count++;
  }
};
save('hero', layers);
save('npc', sheets);
for (const [name, set] of Object.entries(cast)) save(`cast/${name}`, set);
for (const [name, set] of Object.entries(scenes)) save('scene', set, `${name}-`);

/** 雨聲：濾過的雜訊，頭尾交疊，循環時聽不出接縫。 */
function rain(seconds, rate) {
  const length = seconds * rate;
  const blend = Math.floor(rate * 0.8);
  const raw = new Float32Array(length + blend);
  let [low, high] = [0, 0];
  let seed = 20;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32); // 固定種子，重跑結果相同
  for (let i = 0; i < raw.length; i++) {
    const white = random() * 2 - 1;
    low += (white - low) * 0.22;
    high += (low - high) * 0.012;
    raw[i] = (low - high) * (0.72 + 0.1 * Math.sin((i / raw.length) * Math.PI * 6)) + (random() < 0.0009 ? white * 0.35 : 0);
  }
  const out = Buffer.alloc(44 + length);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + length, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate, 28);
  out.writeUInt16LE(1, 32);
  out.writeUInt16LE(8, 34);
  out.write('data', 36);
  out.writeUInt32LE(length, 40);
  for (let i = 0; i < length; i++) {
    const t = i < blend ? i / blend : 1;
    out[44 + i] = Math.max(0, Math.min(255, 128 + 150 * (raw[i] * Math.sqrt(t) + (t < 1 ? raw[length + i] * Math.sqrt(1 - t) : 0))));
  }
  return out;
}
writeFileSync(path.join(assets, 'sound/rain.wav'), rain(8, 16000));
console.log(`${count} 張圖、1 段聲音`);
