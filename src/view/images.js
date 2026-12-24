/** 圖片：路徑比對資產清單、延遲載入、染色與遮罩的快取。 */

/** 快取最多佔多少記憶體。超過就從最久沒用到的開始丟，畫面上正在用的不丟。 */
export const LIMITS = { loaded: 384e6, styled: 128e6 };
/** 解開之後每個點 4 個位元組，跟檔案多大無關。 */
const weigh = (image) => (image.naturalWidth || image.width || 0) * (image.naturalHeight || image.height || 0) * 4;
const styleKey = (path, tint, mask) => `${path}|${tint ?? ''}|${mask ?? ''}`;

const isUrl = (path) => /^(data:|blob:|https?:|\.\.\/|\/)/.test(path);

/** 把 'hero/top-{top}.png' 填好。任何一個變數是空的就回傳 null，代表這層不畫。 */
export function fillPath(template, vars) {
  let missing = false;
  const path = template.replace(/\{([^}]+)\}/g, (_, key) => {
    const value = vars[key];
    if (value === undefined || value === null || value === false || value === '') missing = true;
    return value;
  });
  return missing ? null : path;
}

export class Images {
  #loaded = new Map();
  #tinted = new Map();
  #listeners = new Set();
  #held = new Map();

  constructor(engine) {
    this.E = engine;
  }

  onLoad(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /**
   * 依序試每個候選路徑，用第一個真的存在的。
   * 清單在打包時就確定了，所以缺圖不會發出 404，也不會閃一下。
   */
  resolve(source, vars = {}, label = '圖層') {
    if (!source) return null;
    const tried = [];
    for (const template of [source].flat()) {
      const path = fillPath(template, vars);
      if (path === null) continue;
      if (isUrl(path) || this.E.asset(path) !== null) return path;
      tried.push(path);
    }
    if (tried.length) this.E.warn(`${label}找不到圖片：${tried.join(' → ')}`);
    return null;
  }

  url(path) {
    return this.E.asset(path) ?? path;
  }

  /** 已載入就回傳圖片，否則開始載入並回傳 null；載完會通知重畫。 */
  get(path) {
    if (!path) return null;
    const entry = this.#entry(path);
    return entry.ready ? entry.image : null;
  }

  /** 等到圖片載好。載不到會丟錯誤。 */
  load(path) {
    return this.#entry(path).loaded;
  }

  /**
   * 記下誰正在用哪些圖，每次給的是完整的一份。這些不會被丟掉，換表情時才不會閃。
   * looks 的每一項是 { path, tint, mask, blink }；給空的就是不用了。
   */
  hold(owner, looks = []) {
    if (!looks.length) return void this.#held.delete(owner);
    const keys = new Set();
    for (const { path, tint, mask, blink } of looks) {
      for (const one of [path, blink]) if (one) keys.add(one).add(styleKey(one, tint, mask));
      if (mask) keys.add(mask);
    }
    this.#held.set(owner, keys);
  }

  /** 目前佔了多少位元組。 */
  get memory() {
    const sum = (cache) => [...cache.values()].reduce((total, { size }) => total + size, 0);
    return { loaded: sum(this.#loaded), styled: sum(this.#tinted) };
  }

  /** Map 照放進去的順序排，用到就搬到最後面，所以最前面的就是最久沒用的。 */
  #touch(cache, key) {
    const entry = cache.get(key);
    if (!entry) return undefined;
    cache.delete(key);
    cache.set(key, entry);
    return entry;
  }

  #trim(cache, limit) {
    let total = [...cache.values()].reduce((sum, { size }) => sum + size, 0);
    if (total <= limit) return;
    const newest = [...cache.keys()].at(-1);
    for (const [key, entry] of cache) {
      if (total <= limit) return;
      // 還在載的（大小是 0）、剛做好的、正在用的都留著
      if (!entry.size || key === newest || [...this.#held.values()].some((keys) => keys.has(key))) continue;
      if (entry.canvas) entry.canvas.width = entry.canvas.height = 0; // Safari 離屏畫布不歸零不會立刻放掉記憶體
      cache.delete(key);
      total -= entry.size;
    }
  }

  #entry(path) {
    let entry = this.#touch(this.#loaded, path);
    if (entry) return entry;
    const image = new Image();
    entry = { image, ready: false, loaded: null, size: 0 };
    this.#loaded.set(path, entry);
    entry.loaded = new Promise((resolve, reject) => {
      image.onload = () => {
        entry.ready = true;
        entry.size = weigh(image);
        this.#trim(this.#loaded, LIMITS.loaded);
        resolve(image);
        for (const listener of this.#listeners) listener();
      };
      image.onerror = () => {
        this.E.warn(`圖片載入失敗：${path}`);
        reject(new Error(path));
      };
    });
    entry.loaded.catch(() => {}); // 沒有人在等的時候，不要變成沒接住的錯誤
    image.src = this.url(path);
    return entry;
  }

  /** 染色（正片疊底，保留明暗）與遮罩。結果會快取。 */
  styled(path, { tint, mask } = {}) {
    const image = this.get(path);
    if (!image || (!tint && !mask)) return image;
    const maskImage = mask ? this.get(mask) : null;
    if (mask && !maskImage) return null;
    const key = styleKey(path, tint, mask);
    const done = this.#touch(this.#tinted, key);
    if (done) return done.canvas;

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    if (tint) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(image, 0, 0);
    }
    if (maskImage) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(maskImage, 0, 0);
    }
    this.#tinted.set(key, { canvas, size: weigh(canvas) });
    this.#trim(this.#tinted, LIMITS.styled);
    return canvas;
  }
}
