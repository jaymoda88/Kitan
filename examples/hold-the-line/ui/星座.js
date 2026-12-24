import { 圖形 } from './圖形.js';

const 顏色 = { 紫: '#8052ff', 淡紫: '#b49aff', 黃: '#ffb829', 橘: '#ff7a3d', 青: '#1fb898', 深青: '#15846e', 桃: '#f0479b', 藍: '#3f7dff', 灰: '#9a9a9a' };
const 色組 = { 全: ['紫', '紫', '淡紫', '黃', '橘', '青', '深青', '桃', '藍'], 紫: ['紫', '紫', '淡紫', '桃'], 黃: ['黃', '黃', '橘'], 青: ['青', '青', '深青', '藍'], 暖: ['橘', '黃', '桃', '紫'], 冷: ['藍', '青', '深青', '紫'], 灰: ['灰'] };
const rgb = Object.fromEntries(Object.entries(顏色).map(([名, 值]) => [名, [1, 3, 5].map((i) => parseInt(值.slice(i, i + 2), 16) / 255)]));

const 頂點 = `
attribute vec4 a, b; attribute vec3 ca, cb; attribute vec4 s;
uniform float t, time, power, sway, beat; uniform mediump float dpr; uniform vec2 view, center, mouse; uniform float scale;
varying vec4 c; varying float turn, size;
void main() {
  float k = clamp((t - s.x * .38) / .62, 0., 1.); k = 1. - pow(1. - k, 4.);
  vec4 p = mix(a, b, k);
  float loose = smoothstep(.75, .2, p.w);                       // 1 是在外面飄的
  float arc = sin(k * 3.1416) * .16;
  p.xy += arc * vec2(cos(s.y * 6.28), sin(s.y * 6.28));
  p.xy += vec2(sin(time * .35 + s.y * 40.), cos(time * .29 + s.z * 40.)) * mix(.0045, .03, loose);
  p.xy *= 1. + beat * .05 * s.z * (1. - loose);
  float r = sway * (1. - loose * .7);
  p.x = p.x * cos(r) + p.z * sin(r);
  vec2 px = center + p.xy * scale * vec2(1., 1.);
  vec2 away = px - mouse; float d = length(away);
  px += away / max(d, 1.) * 26. * smoothstep(120., 0., d) * s.w;
  gl_Position = vec4(px.x / view.x * 2. - 1., 1. - px.y / view.y * 2., 0., 1.);
  size = mix(6., 10.5, s.y * s.y) * (1. + p.z * .8);
  gl_PointSize = size * dpr; size *= dpr;
  turn = s.z * 6.28 + time * (s.y - .5) * .5;
  c = vec4(mix(ca, cb, k), p.w * power * mix(.72, 1., s.w));
}`;
const 片段 = `
precision mediump float; varying vec4 c; varying float turn, size; uniform float dpr;
void main() {
  vec2 p = (gl_PointCoord - .5) * 2.; p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
  float e = max(abs(p.x) * .866 + p.y * .5, -p.y) - .46;         // 三角形的邊
  float w = 1.15 * dpr / size, f = 1.1 / size;
  float k = smoothstep(w + f, w - f, abs(e));
  gl_FragColor = vec4(c.rgb * c.a * k, c.a * k);
}`;

/** 固定的亂數：同一張圖每次長得一樣。 */
const 亂數 = (n) => () => { n = (n + 0x6d2b79f5) | 0; let x = Math.imul(n ^ (n >>> 15), 1 | n); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

const 樣本 = new Map();
/** 把一塊圖畫在看不見的畫布上，再從有顏色的地方抽點。 */
function 抽點(名, i, 塊) {
  const 鑰 = `${名}${i}`;
  if (樣本.has(鑰)) return 樣本.get(鑰);
  const 邊 = 300;
  const 布 = Object.assign(document.createElement('canvas'), { width: 邊, height: 邊 });
  const c = 布.getContext('2d', { willReadFrequently: true });
  c.scale(邊 / 100, 邊 / 100);
  c.fillStyle = c.strokeStyle = '#fff';
  塊.畫(c);
  const { data } = c.getImageData(0, 0, 邊, 邊);
  const 點 = [];
  const r = 亂數(i * 97 + 名.charCodeAt(0));
  for (let y = 0; y < 邊; y++) for (let x = 0; x < 邊; x++) {
    const 濃 = data[(y * 邊 + x) * 4 + 3] / 255;
    if (濃 > 0.05 && r() < 濃 ** 1.6) 點.push(x / 邊 - 0.5, y / 邊 - 0.5);
  }
  樣本.set(鑰, 點);
  return 點;
}

const 擺 = (寬, 高) => (寬 < 1024 ? { x: 寬 * 0.5, y: 高 * 0.215, 倍: Math.min(寬 * 0.8, 高 * 0.29) } : { x: 寬 * 0.725, y: 高 * 0.5, 倍: Math.min(寬 * 0.46, 高 * 0.8) });

/** 沒有 WebGL 的電腦：同樣的圖，不會動。圖就是線索，不能不見。 */
function 平面(布) {
  let 上次 = null;
  const 畫 = () => {
    if (!上次) return;
    const 寬 = (布.width = 布.clientWidth), 高 = (布.height = 布.clientHeight), c = 布.getContext('2d'), { x, y, 倍 } = 擺(寬, 高);
    const 塊們 = 圖形[上次.名] ?? [], 總 = 塊們.reduce((和, 塊) => 和 + 塊.重, 0);
    塊們.forEach((塊, n) => {
      const 點 = !塊.看 || 塊.看(上次.S) ? 抽點(上次.名, n, 塊) : [];
      const q = 亂數(n * 31 + 5), 組 = 色組[塊.色 ?? '全'];
      for (let i = 點.length ? Math.floor((2600 * 塊.重) / 總) : 0; i > 0; i--) {
        const 哪 = Math.floor((q() * 點.length) / 2) * 2, 大 = 2 + q() * 2.4, 角 = q() * 6.283;
        c.strokeStyle = 顏色[組[Math.floor(q() * 組.length)]];
        c.beginPath();
        for (const k of [0, 1, 2]) c.lineTo(x + 點[哪] * 倍 + Math.cos(角 + k * 2.094) * 大, y + 點[哪 + 1] * 倍 + Math.sin(角 + k * 2.094) * 大);
        c.closePath();
        c.stroke();
      }
    });
  };
  const 聽 = new AbortController();
  addEventListener('resize', 畫, { signal: 聽.signal });
  return { 換(名, S) { 上次 = { 名, S }; 塊讀(名, S); requestAnimationFrame(畫); }, 電(多) { 布.style.opacity = String(0.42 + 0.58 * Math.min(1, 多)); }, 跳() {}, 收() { 聽.abort(); } };
}
/** 先把條件讀過一次，狀態變了面板才知道要重畫。 */
const 塊讀 = (名, S) => (圖形[名] ?? []).map((塊) => (塊.看 ? Boolean(塊.看(S)) : true));

/** 星座(畫布, { still })：still 是玩家不要動畫。回傳 { 換(名稱, 狀態), 電(0–1), 跳(), 收() }。 */
export function 星座(布, { still = () => false } = {}) {
  const gl = 布.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return 平面(布);
  const 多少 = innerWidth < 760 ? 3000 : 6400;
  const 做 = (種類, 碼) => { const x = gl.createShader(種類); gl.shaderSource(x, 碼); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const 式 = gl.createProgram();
  gl.attachShader(式, 做(gl.VERTEX_SHADER, 頂點));
  gl.attachShader(式, 做(gl.FRAGMENT_SHADER, 片段));
  gl.linkProgram(式);
  if (!gl.getProgramParameter(式, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(式));
  gl.useProgram(式);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const 位 = Object.fromEntries(['t', 'time', 'power', 'dpr', 'sway', 'beat', 'view', 'center', 'mouse', 'scale'].map((名) => [名, gl.getUniformLocation(式, 名)]));

  const r = 亂數(7);
  const 陣 = { a: new Float32Array(多少 * 4), b: new Float32Array(多少 * 4), ca: new Float32Array(多少 * 3), cb: new Float32Array(多少 * 3), s: new Float32Array(多少 * 4) };
  const 飄 = new Float32Array(多少 * 4);
  const 飄色 = new Float32Array(多少 * 3);
  for (let i = 0; i < 多少; i++) {
    const 遠 = 0.35 + 1.15 * Math.sqrt(r()), 角 = r() * 6.283;
    // 沒聽到的只看得見一部分，其他的躲起來，畫面才會黑
    飄.set([Math.cos(角) * 遠 * 1.25 - 0.3, Math.sin(角) * 遠 * 0.62, r() - 0.5, r() < 0.13 ? 0.12 + r() * 0.3 : 0], i * 4);
    飄色.set(rgb[色組.全[Math.floor(r() * 9)]], i * 3);
    陣.s.set([r(), r(), r(), r()], i * 4);
  }
  陣.b.set(飄); 陣.a.set(飄); 陣.cb.set(飄色); 陣.ca.set(飄色);
  const 緩衝 = {};
  for (const [名, 值] of Object.entries(陣)) {
    緩衝[名] = gl.createBuffer();
    const 點 = gl.getAttribLocation(式, 名);
    gl.bindBuffer(gl.ARRAY_BUFFER, 緩衝[名]);
    gl.bufferData(gl.ARRAY_BUFFER, 值, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(點);
    gl.vertexAttribPointer(點, 值.length / 多少, gl.FLOAT, false, 0, 0);
  }
  const 送 = (名) => { gl.bindBuffer(gl.ARRAY_BUFFER, 緩衝[名]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, 陣[名]); };

  const 長 = 1700;
  let 起 = -1e9, 現 = '', 亮 = 1, 亮到 = 1, 拍 = 0, 框 = 0, 收了 = false;
  const 鼠 = { x: -999, y: -999, sx: -999, sy: -999, 轉: 0, 轉到: 0 };

  function 換(名, S) {
    const 塊們 = 圖形[名] ?? [];
    const 看 = 塊讀(名, S);
    const 鑰 = 名 + 看.map(Number).join('');
    if (鑰 === 現) return;
    現 = 鑰;
    // 從現在的位置出發，換到一半再換也不會跳
    const t = Math.min(1, (performance.now() - 起) / 長);
    for (let i = 0; i < 多少; i++) {
      const k = 1 - (1 - Math.min(1, Math.max(0, (t - 陣.s[i * 4] * 0.38) / 0.62))) ** 4;
      for (let j = 0; j < 4; j++) 陣.a[i * 4 + j] += (陣.b[i * 4 + j] - 陣.a[i * 4 + j]) * k;
      for (let j = 0; j < 3; j++) 陣.ca[i * 3 + j] += (陣.cb[i * 3 + j] - 陣.ca[i * 3 + j]) * k;
    }
    陣.b.set(飄); 陣.cb.set(飄色);
    // 每一塊分到的粒子固定，所以多聽到一塊時，別塊不會亂動
    const 總 = 塊們.reduce((和, 塊) => 和 + 塊.重, 0);
    const 用 = Math.floor(多少 * 0.86);
    let 從 = 0;
    塊們.forEach((塊, n) => {
      const 到 = 從 + Math.floor((用 * 塊.重) / 總);
      const 點 = 看[n] ? 抽點(名, n, 塊) : [];
      if (點.length) {
        const q = 亂數(n * 31 + 5), 組 = 色組[塊.色 ?? '全'];
        for (let i = 從; i < 到; i++) {
          const 哪 = Math.floor((q() * 點.length) / 2) * 2;
          const 散 = q() < 0.07 ? 0.05 : 0.005;
          陣.b.set([點[哪] + (q() - 0.5) * 散, 點[哪 + 1] + (q() - 0.5) * 散, (q() - 0.5) * 0.12, 0.86 + q() * 0.14], i * 4);
          陣.cb.set(rgb[組[Math.floor(q() * 組.length)]], i * 3);
        }
      }
      從 = 到;
    });
    ['a', 'b', 'ca', 'cb'].forEach(送);
    起 = still() ? -1e9 : performance.now();
    if (still()) 畫();
  }

  function 量() {
    const 密 = Math.min(devicePixelRatio || 1, 2);
    const 寬 = 布.clientWidth, 高 = 布.clientHeight;
    if (布.width !== Math.round(寬 * 密) || 布.height !== Math.round(高 * 密)) { 布.width = Math.round(寬 * 密); 布.height = Math.round(高 * 密); gl.viewport(0, 0, 布.width, 布.height); }
    const { x, y, 倍 } = 擺(寬, 高);
    gl.uniform1f(位.dpr, 密);
    gl.uniform2f(位.view, 寬, 高);
    gl.uniform2f(位.center, x, y);
    gl.uniform1f(位.scale, 倍);
  }

  function 畫() {
    if (收了) return;
    const 停 = still(), 時 = performance.now();
    量();
    亮 += (亮到 - 亮) * (停 ? 1 : 0.04);
    拍 *= 0.94;
    鼠.sx += (鼠.x - 鼠.sx) * 0.14; 鼠.sy += (鼠.y - 鼠.sy) * 0.14; 鼠.轉 += (鼠.轉到 - 鼠.轉) * 0.05;
    gl.uniform1f(位.t, Math.min(1, (時 - 起) / 長));
    gl.uniform1f(位.time, 停 ? 0 : (時 / 1000) % 3600);
    gl.uniform1f(位.power, 亮);
    gl.uniform1f(位.sway, 停 ? 0 : Math.sin(時 / 4200) * 0.2 + 鼠.轉);
    gl.uniform1f(位.beat, 停 ? 0 : 拍);
    gl.uniform2f(位.mouse, 停 ? -999 : 鼠.sx, 停 ? -999 : 鼠.sy);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, 多少);
  }
  function 轉() { 框 = 0; 畫(); 排(); }
  function 排() { if (!收了 && !框 && !document.hidden && !still()) 框 = requestAnimationFrame(轉); }
  const 聽 = new AbortController();
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (鼠.x < 0) { 鼠.sx = e.clientX; 鼠.sy = e.clientY; } 鼠.x = e.clientX; 鼠.y = e.clientY; 鼠.轉到 = (e.clientX / innerWidth - 0.5) * 0.35; }, { passive: true, signal: 聽.signal });
  addEventListener('resize', () => 畫(), { signal: 聽.signal });
  document.addEventListener('visibilitychange', 排, { signal: 聽.signal });
  排();
  return {
    換(名, S) { 換(名, S); 排(); },
    電(多) { 亮到 = 0.42 + 0.58 * Math.min(1, 多); if (still()) 畫(); },
    跳() { 拍 = 1; },
    收() { 收了 = true; cancelAnimationFrame(框); 聽.abort(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
