/** 只留下白名單裡的標籤與屬性。用在存檔裡的文字：那是別人可以改的東西。 */

const TAGS = new Set(
  ('a abbr b blockquote br button caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s ' +
    'section small span strong sub summary sup table tbody td tfoot th thead time tr u ul').split(' '),
);
const ATTRS = new Set('class style title alt width height lang dir role colspan rowspan type open src href'.split(' '));
/**
 * 連內容一起丟掉的標籤。form 也在裡面：它會讓 <input name="children"> 之類的子元素
 * 蓋掉自己的同名屬性，檢查的程式讀到的就不是真的內容。
 */
const DROP = 'script,style,iframe,object,embed,template,svg,math,noscript,link,meta,base,form';

const safeUrl = (url, isImage) => {
  const value = url.replace(/[\u0000-\u0020]/g, '').toLowerCase();
  if (/^data:/.test(value)) return isImage && /^data:image\/(png|jpe?g|gif|webp|avif);/.test(value);
  return !/^[a-z][a-z0-9+.-]*:/.test(value) || /^(https?|blob|file|mailto):/.test(value);
};

export function cleanHtml(html) {
  if (!/[<&]/.test(html)) return html;
  if (typeof document === 'undefined') return html.replace(/<[^>]*>/g, ''); // 沒有 DOM 的環境只留文字
  // 放進 <template> 解析：裡面的圖片不會載入、程式不會執行，也不能用 name 蓋掉 document 的方法。
  const box = document.createElement('template');
  box.innerHTML = html;
  for (const node of box.content.querySelectorAll(DROP)) Element.prototype.remove.call(node);
  const visit = (parent) => {
    for (const node of [...parent.children]) {
      visit(node);
      if (!TAGS.has(node.localName)) {
        node.replaceWith(...node.childNodes);
        continue;
      }
      for (const { name, value } of [...node.attributes]) {
        const known = ATTRS.has(name) || name.startsWith('data-') || name.startsWith('aria-');
        const isUrl = name === 'src' || name === 'href';
        if (!known || (isUrl && !safeUrl(value, name === 'src'))) node.removeAttribute(name);
      }
      // 脫離版面的定位可以蓋住整個畫面、假冒按鈕。
      if (!['', 'static', 'relative', 'absolute'].includes(node.style?.position ?? '')) node.style.removeProperty('position');
    }
  };
  visit(box.content);
  return box.innerHTML;
}

/**
 * 清洗整份狀態裡的字串。劇本可以用 {html: $x} 原樣印出狀態，所以從檔案匯入時要先檢查。
 * 沒有危險內容的字串一個字都不動，「1 < 2」還是「1 < 2」。
 */
export function cleanStrings(value) {
  if (typeof value === 'string') {
    if (!/<[a-z!/?]/i.test(value)) return value;
    const cleaned = cleanHtml(value);
    return cleaned === normal(value) ? value : cleaned;
  }
  if (value === null || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) value[key] = cleanStrings(value[key]);
  return value;
}

/** 同一段 HTML 只經過瀏覽器解析、沒有清洗的樣子，用來判斷清洗有沒有拿掉東西。 */
function normal(html) {
  if (typeof document === 'undefined') return html;
  const box = document.createElement('template');
  box.innerHTML = html;
  return box.innerHTML;
}
