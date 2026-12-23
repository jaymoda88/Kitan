const DEFAULTS = {
  size: 1,
  motion: 'full', // full｜off
  'volume.master': 0.7,
  'volume.bgm': 0.8,
  'volume.ambient': 0.8,
  'volume.sfx': 1,
};

/** 玩家偏好。跟存檔分開放，換存檔不會改掉字體大小。 */
export class Settings {
  constructor(id) {
    this.key = `mise:settings:${id}`;
    this.values = { ...DEFAULTS };
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.values.motion = 'off';
    try {
      Object.assign(this.values, JSON.parse(localStorage.getItem(this.key)));
    } catch {
      // 無痕模式或被停用時就用預設值。
    }
  }

  get(key) {
    return this.values[key];
  }

  set(key, value) {
    this.values[key] = value;
    try {
      localStorage.setItem(this.key, JSON.stringify(this.values));
    } catch {
      // 存不進去也照樣生效，只是下次要重設。
    }
    this.onChange?.(key, value);
  }
}
