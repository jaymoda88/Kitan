/** 圖片：路徑比對資產清單、延遲載入、染色與遮罩的快取。 */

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

  #entry(path) {
    let entry = this.#loaded.get(path);
    if (entry) return entry;
    const image = new Image();
    entry = { image, ready: false, loaded: null };
    this.#loaded.set(path, entry);
    entry.loaded = new Promise((resolve, reject) => {
      image.onload = () => {
        entry.ready = true;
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
    const key = `${path}|${tint ?? ''}|${mask ?? ''}`;
    let canvas = this.#tinted.get(key);
    if (canvas) return canvas;

    canvas = document.createElement('canvas');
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
    if (this.#tinted.size > 200) this.#tinted.delete(this.#tinted.keys().next().value);
    this.#tinted.set(key, canvas);
    return canvas;
  }
}
