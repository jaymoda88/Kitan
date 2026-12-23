/**
 * 只留下白名單裡的標籤與屬性。用在從檔案匯入的存檔：那是別人可以改的東西。
 * 瀏覽器自己的存檔庫不經過這裡，所以作者寫的東西讀檔後一樣不少。
 */

const set = (names) => new Set(names.split(/\s+/));

const TAGS = set(`a abbr address article aside audio b bdi bdo blockquote br button canvas caption cite code col colgroup data datalist dd del details dfn div dl dt
  em fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img input ins kbd label legend li main mark menu meter nav ol optgroup option output
  p picture pre progress q rp rt ruby s samp section select small source span strong sub summary sup table tbody td textarea tfoot th thead time tr track u ul var video wbr`);
const ATTRS = set(`class id style title alt width height lang dir role hidden tabindex colspan rowspan scope span type open start reversed value datetime cite
  href target rel download src srcset sizes poster controls autoplay loop muted playsinline preload media kind srclang default loading decoding
  for list label placeholder checked selected disabled readonly required multiple size min max low high optimum step maxlength minlength pattern rows cols inputmode autocomplete`);
/** 只有這些能帶 name。<img name="querySelector"> 會蓋掉 document 的同名方法。 */
const NAMED = set('input select textarea button fieldset output');

const SVG_TAGS = set(`svg g defs symbol use a path circle ellipse line polyline polygon rect text tspan textPath image title desc
  linearGradient radialGradient stop pattern clipPath mask marker filter animate animateTransform animateMotion mpath
  feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood
  feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence`);
const SVG = 'http://www.w3.org/2000/svg';

/**
 * 連內容一起丟掉的標籤。form 也在裡面：它會讓 <input name="children"> 之類的子元素
 * 蓋掉自己的同名屬性，檢查的程式讀到的就不是真的內容。
 */
const DROP = 'script,style,iframe,object,embed,template,math,noscript,link,meta,base,form,foreignObject,set';

const squeeze = (url) => url.replace(/[\u0000-\u0020]/g, '').toLowerCase();

/** 這個網址會不會執行程式。印出變數時用這個擋。 */
export const runsCode = (url) => /^(?:javascript|vbscript):|^data:(?!image\/|audio\/|video\/|font\/)/.test(squeeze(url));

/** 匯入檔案時用的，比較嚴：只准一般網址和點陣圖、影音。 */
function safeUrl(url, isMedia) {
  const value = squeeze(url);
  if (/^data:/.test(value)) return isMedia && /^data:(?:image\/(?:png|jpe?g|gif|webp|avif)|audio\/[\w.+-]+|video\/[\w.+-]+);/.test(value);
  return !/^[a-z][a-z0-9+.-]*:/.test(value) || /^(https?|blob|file|mailto):/.test(value);
}

/** srcset 裡的每一項：[網址, 尺寸]。data: 網址本身有逗號，所以只切尺寸後面的逗號。 */
export const candidates = (srcset) =>
  srcset.split(/,\s+|(?<=\s[\d.]+[wx]),/).map((part) => part.trim().split(/\s+/)).filter(([url]) => url);

function allowed(node, name, value) {
  const attr = name.toLowerCase();
  if (attr.startsWith('on')) return false;
  if (node.namespaceURI === SVG) {
    if (attr === 'href' || attr === 'xlink:href') {
      // 只有連結和圖片可以指到外面；<use> 之類只能指向同一份文件裡的東西。
      return node.localName === 'a' ? safeUrl(value) : node.localName === 'image' ? safeUrl(value, true) : value.trim().startsWith('#');
    }
    // <animate attributeName="href"> 可以事後把連結換成 javascript:。
    if (attr === 'attributename') return !/href|^on|^style$/i.test(value.trim());
    return !/javascript:/.test(squeeze(value)) && !/url\(\s*["']?(?!["'#])/i.test(value);
  }
  if (attr === 'href') return safeUrl(value);
  if (attr === 'src' || attr === 'poster') return safeUrl(value, true);
  if (attr === 'srcset') return candidates(value).every(([url]) => safeUrl(url, true));
  if (attr === 'name') return NAMED.has(node.localName);
  return ATTRS.has(attr) || attr.startsWith('data-') || attr.startsWith('aria-');
}

function sweep(html) {
  // 放進 <template> 解析：裡面的圖片不會載入、程式不會執行，也不能用 name 蓋掉 document 的方法。
  const box = document.createElement('template');
  box.innerHTML = html;
  for (const node of box.content.querySelectorAll(DROP)) Element.prototype.remove.call(node);
  const visit = (parent) => {
    for (const node of [...parent.children]) {
      visit(node);
      if (!(node.namespaceURI === SVG ? SVG_TAGS : TAGS).has(node.localName)) {
        node.replaceWith(...node.childNodes);
        continue;
      }
      for (const { name, value } of [...node.attributes]) if (!allowed(node, name, value)) node.removeAttribute(name);
      // 脫離版面的定位可以蓋住整個畫面、假冒按鈕。
      if (!['', 'static', 'relative', 'absolute'].includes(node.style?.position ?? '')) node.style.removeProperty('position');
    }
  };
  visit(box.content);
  return box.innerHTML;
}

export function cleanHtml(html) {
  if (!/[<&]/.test(html)) return html;
  if (typeof document === 'undefined') return html.replace(/<[^>]*>/g, ''); // 沒有 DOM 的環境只留文字
  // 拿掉一層標籤後，剩下的重新解析可能變成別的意思，所以洗到不再變為止。
  for (let round = 0; round < 8; round++) {
    const cleaned = sweep(html);
    if (cleaned === html) return html;
    html = cleaned;
  }
  return html.replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;'));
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
