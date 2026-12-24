/** 開場前先把素材載好。載不到、等太久都會跳過，不會卡在載入畫面。 */

const IMAGE = /\.(?:png|jpe?g|webp|avif|gif|svg|bmp|ico)$/i;
const SOUND = /\.(?:mp3|ogg|oga|opus|m4a|aac|flac|wav|mp4|m4v|webm|ogv|mov)$/i;
/** 最多等多久。 */
const LIMIT = 20000;

/** 'hero/*' → 符合的素材。沒有 * 的照原樣。 */
export function filesOf(want, all) {
  const names = [...all];
  if (want === true) return names.filter((name) => IMAGE.test(name));
  return [...new Set([want].flat().flatMap((one) => {
    if (!one.includes('*')) return [one];
    const shape = new RegExp(`^${one.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    return names.filter((name) => shape.test(name));
  }))];
}

function media(url) {
  return new Promise((resolve, reject) => {
    const node = document.createElement('audio');
    node.preload = 'auto';
    node.oncanplaythrough = resolve;
    node.onerror = reject;
    node.src = url;
  });
}

/**
 * want 是 game.js 的 preload：true（全部的圖）、清單（可以用 *）、或函式。
 * 函式可以回傳清單，或一個等得到的東西，例如載入 Live2D 模型。onStep(幾個, 全部) 用來畫進度。
 */
export async function preload(E, images, want, onStep = () => {}, limit = LIMIT) {
  if (!want) return;
  const slow = [];
  const work = async () => {
    const list = typeof want === 'function' ? await want(E) : want;
    if (!list || (list !== true && typeof list !== 'string' && !Array.isArray(list))) return;
    const files = filesOf(list, E.assets.keys());
    let done = 0;
    onStep(0, files.length);
    slow.push(...files);
    await Promise.all(files.map(async (file) => {
      const lost = E.lost(file);
      try {
        if (lost) E.warn(`preload：${lost}`);
        else if (SOUND.test(file)) await media(images.url(file));
        else if (IMAGE.test(file)) await images.load(file);
        else await (await fetch(images.url(file))).arrayBuffer();
      } catch {
        E.warn(`preload：「${file}」載不到，先跳過。`);
      }
      slow.splice(slow.indexOf(file), 1);
      onStep(++done, files.length);
    }));
  };
  let timer;
  const late = new Promise((resolve) => (timer = setTimeout(() => {
    E.warn(`preload：等了 ${limit / 1000} 秒還沒好，先開始遊戲。${slow.length ? `還沒好的：${slow.slice(0, 5).join('、')}` : ''}`);
    resolve();
  }, limit)));
  try {
    await Promise.race([work(), late]);
  } catch (error) {
    E.fault(error, 'preload');
  }
  clearTimeout(timer);
}

/**
 * 載入畫面。shell.html 的 #kitan 裡有放東西就用那個：<progress> 會跟著走，data-percent 會填上百分比。
 * 沒有放就等一下再顯示預設的，載得快的話不會閃。
 */
export function loadingScreen(root, t) {
  const own = ['kitan', 'mise'].includes(root.id) && root.children.length > 0;
  let ratio = 0;
  const paint = () => {
    root.style.setProperty('--m-loaded', String(ratio));
    for (const bar of root.querySelectorAll('progress')) Object.assign(bar, { max: 1, value: ratio });
    for (const node of root.querySelectorAll('[data-percent]')) node.textContent = `${Math.round(ratio * 100)}%`;
  };
  const timer = own ? 0 : setTimeout(() => {
    const box = document.createElement('div');
    box.className = 'm-loading';
    box.setAttribute('role', 'status');
    const label = document.createElement('p');
    label.textContent = t('載入中');
    box.append(label, document.createElement('progress'));
    root.replaceChildren(box);
    paint();
  }, 200);
  return {
    step(done, all) {
      ratio = all ? done / all : 1;
      paint();
    },
    done() {
      clearTimeout(timer);
      root.style.removeProperty('--m-loaded');
    },
  };
}
