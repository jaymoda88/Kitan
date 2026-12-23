/** 迷你點陣畫工具：多邊形、曲線、裁切上色、描邊、PNG 輸出。只給示範美術用。 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const rgba = (hex) => {
  const h = hex.slice(1);
  return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255));
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Px {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.clip = null;
  }
  alpha(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y * this.w + x) * 4 + 3];
  }
  color(x, y) {
    const i = (y * this.w + x) * 4;
    return `#${[...this.data.slice(i, i + 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  dot(x, y, hex) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (this.clip && !this.clip[y * this.w + x]) return;
    const i = (y * this.w + x) * 4;
    if (hex === null) return void this.data.fill(0, i, i + 4);
    const [r, g, b, a] = rgba(hex);
    if (a === 255) this.data.set([r, g, b, 255], i);
    else {
      const k = a / 255;
      const base = this.data[i + 3] / 255;
      const out = k + base * (1 - k);
      [r, g, b].forEach((v, c) => (this.data[i + c] = (v * k + this.data[i + c] * base * (1 - k)) / out));
      this.data[i + 3] = out * 255;
    }
  }
  rect(x, y, w, h, hex) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, hex);
    return this;
  }
  /** 掃描線填滿。以像素中心判斷，所以沒有反鋸齒。 */
  poly(points, hex) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const cuts = [];
      points.forEach(([x1, y1], i) => {
        const [x2, y2] = points[(i + 1) % points.length];
        const cy = y + 0.5;
        if (y1 <= cy !== y2 <= cy) cuts.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
      });
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.ceil(cuts[i] - 0.5); x < cuts[i + 1] - 0.5; x++) this.dot(x, y, typeof hex === 'function' ? hex(x, y) : hex);
    }
    return this;
  }
  /** 平滑封閉曲線。 */
  blob(points, hex) {
    return this.poly(smooth(points, true), hex);
  }
  oval(cx, cy, rx, ry, hex) {
    return this.poly(Array.from({ length: 48 }, (_, i) => [cx + Math.cos((i / 48) * 2 * Math.PI) * rx, cy + Math.sin((i / 48) * 2 * Math.PI) * ry]), hex);
  }
  line(points, hex, curved = false) {
    const path = curved ? smooth(points, false) : points;
    for (let i = 0; i + 1 < path.length; i++) {
      const [[x1, y1], [x2, y2]] = [path[i], path[i + 1]];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))));
      for (let k = 0; k <= n; k++) this.dot(Math.round(x1 + ((x2 - x1) * k) / n), Math.round(y1 + ((y2 - y1) * k) / n), hex);
    }
    return this;
  }
  /** 只在目前已經有顏色的地方作畫（上陰影、花紋）。 */
  inside(draw) {
    const outer = this.clip;
    this.clip = Array.from({ length: this.w * this.h }, (_, i) => this.data[i * 4 + 3] > 0 && (!outer || outer[i]));
    draw(this);
    this.clip = outer;
    return this;
  }
  /** 把某一塊當成獨立圖層畫，再描邊、疊回來。 */
  part(edge, draw) {
    const layer = new Px(this.w, this.h);
    draw(layer);
    if (edge) layer.edge(edge);
    return this.paste(layer);
  }
  edge(hex) {
    const hits = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (!this.alpha(x, y)) continue;
        const open = (dx, dy) => x + dx >= 0 && x + dx < this.w && y + dy < this.h && y + dy >= 0 && !this.alpha(x + dx, y + dy);
        if (open(1, 0) || open(-1, 0) || open(0, 1) || open(0, -1)) hits.push([x, y]);
      }
    for (const [x, y] of hits) this.dot(x, y, hex);
    return this;
  }
  paste(other, dx = 0, dy = 0, flip = false) {
    for (let y = 0; y < other.h; y++)
      for (let x = 0; x < other.w; x++) {
        const a = other.alpha(x, y);
        if (a) this.dot(dx + (flip ? other.w - 1 - x : x), dy + y, other.color(x, y) + a.toString(16).padStart(2, '0'));
      }
    return this;
  }
  png(file) {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) Buffer.from(this.data.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    const chunk = (type, body) => {
      const out = Buffer.alloc(body.length + 12);
      out.writeUInt32BE(body.length, 0);
      out.write(type, 4, 'latin1');
      body.copy(out, 8);
      out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8);
      return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(this.w, 0);
    head.writeUInt32BE(this.h, 4);
    head.set([8, 6, 0, 0, 0], 8);
    writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
    return this;
  }
}

/** 兩色之間的有序抖動，t 介於 0~1。 */
export const dither = (a, b, t) => (x, y) => ((typeof t === 'function' ? t(x, y) : t) * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5 ? b : a);

export function smooth(p, closed) {
  const out = [];
  const n = p.length;
  const at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}

let table;
function crc(buffer) {
  table ??= Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  let c = 0xffffffff;
  for (const byte of buffer) c = table[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
