/**
 * 把紀錄裡的 HTML 變成畫面。圖片和影片在這時才換成真正的網址，所以存檔裡只有短路徑：
 * 改了打包方式、模組換了圖，舊存檔讀回來一樣看得到。
 */

import { candidates } from '../core/sanitize.js';

const SVG = 'http://www.w3.org/2000/svg';
const LINKS = ['src', 'poster', 'href', 'xlink:href', 'data'];

/** host 是要放進去的元素；放在 <svg> 裡時，要用 SVG 的規則解析。 */
export function draw(E, html, host) {
  // 先在 <template> 裡解析：這時候圖片還不會載入，換好網址才放進畫面，不會先抓一次錯的。
  const box = document.createElement('template');
  const inSvg = host?.namespaceURI === SVG;
  box.innerHTML = inSvg ? `<svg>${html}</svg>` : html;
  const root = inSvg ? box.content.firstChild : box.content;
  if (/(?:src|srcset|poster|href|data)\s*=|url\(/i.test(html)) for (const node of root.querySelectorAll('*')) point(E, node);
  if (!inSvg) return root;
  const part = document.createDocumentFragment();
  part.append(...root.childNodes);
  return part;
}

function point(E, node) {
  for (const name of LINKS) {
    const value = node.getAttribute(name);
    if (value === null) continue;
    const url = E.asset(value);
    if (url !== null) node.setAttribute(name, url);
    else if (name === 'src' || name === 'poster') missing(E, node, value);
  }
  const several = node.getAttribute('srcset');
  if (several !== null) {
    node.setAttribute('srcset', candidates(several).map(([path, ...size]) => [E.asset(path) ?? path, ...size].join(' ')).join(', '));
  }
  const style = node.getAttribute('style');
  if (style?.includes('url(')) {
    node.setAttribute('style', style.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (whole, _, path) => {
      const url = E.asset(path);
      return url === null ? whole : `url("${url}")`;
    }));
  }
}

function missing(E, node, path) {
  if (!['img', 'video', 'audio', 'source', 'track'].includes(node.localName)) return;
  const lost = E.lost(path);
  if (lost) E.warn(lost);
}
