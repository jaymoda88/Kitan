/** 只留下白名單裡的標籤與屬性。用在存檔裡的文字：那是別人可以改的東西。 */

const TAGS = new Set(
  ('a abbr b blockquote br button caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s ' +
    'section small span strong sub summary sup table tbody td tfoot th thead time tr u ul').split(' '),
);
const ATTRS = new Set('class style title alt width height lang dir role colspan rowspan type open src href'.split(' '));
const DROP_WHOLE = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'svg', 'math', 'noscript', 'link', 'meta', 'base']);

const safeUrl = (url, isImage) => {
  const value = url.replace(/[\u0000-\u0020]/g, '').toLowerCase();
  if (/^data:/.test(value)) return isImage && /^data:image\/(png|jpe?g|gif|webp|avif);/.test(value);
  return !/^[a-z][a-z0-9+.-]*:/.test(value) || /^(https?|blob|file|mailto):/.test(value);
};

export function cleanHtml(html) {
  if (!/[<&]/.test(html)) return html;
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, ''); // 沒有 DOM 的環境只留文字
  const doc = new DOMParser().parseFromString(`<body>${html}`, 'text/html');
  const visit = (parent) => {
    for (const node of [...parent.children]) {
      const tag = node.localName;
      if (DROP_WHOLE.has(tag)) {
        node.remove();
        continue;
      }
      visit(node);
      if (!TAGS.has(tag)) {
        node.replaceWith(...node.childNodes);
        continue;
      }
      for (const { name, value } of [...node.attributes]) {
        const known = ATTRS.has(name) || name.startsWith('data-') || name.startsWith('aria-');
        const isUrl = name === 'src' || name === 'href';
        if (!known || (isUrl && !safeUrl(value, name === 'src'))) node.removeAttribute(name);
      }
    }
  };
  visit(doc.body);
  return doc.body.innerHTML;
}
