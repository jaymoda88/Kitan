/**
 * 文字裡的輸入框。值存在狀態裡，畫面跟著狀態走：讀檔、回上一步、別的輸入框改了同一個值，都會更新。
 * 改值不算一步，由 E.put 收進規則裡（min、max、選項、數值自己的上下限）。
 */
import { within } from './patch.js';
import { focused } from './prose.js';

const NUMERIC = new Set(['number', 'range']);

/** 有輸入框的地方都接上。own 給每個輸入框一份自己的 scope。 */
export function wireInputs(root, own, current) {
  for (const node of within(root, '[data-input]')) {
    if (node.closest('.m-reveal > [hidden]')) continue;
    wire(node, own(node), current);
  }
}

function wire(node, { E, effect, signal }, current) {
  const spec = { ...JSON.parse(node.dataset.input) };
  const off = node.disabled; // 作者自己寫了 disabled
  const kind = (spec.kind ??= node.localName === 'select' ? (node.multiple ? 'many' : 'pick') : { checkbox: 'check', number: 'number', range: 'range', radio: 'radio' }[node.type] ?? 'input');
  if (node.type === 'file') return E.warn('檔案選擇框不能綁狀態：選到的檔案存不進存檔。');
  if (kind === 'check') {
    spec.on ??= true;
    spec.off ??= false;
  } else if (kind === 'radio') spec.on ??= node.value;
  else if (NUMERIC.has(kind)) {
    for (const key of ['min', 'max', 'step']) if (spec[key] === undefined && node.getAttribute(key)) spec[key] = Number(node.getAttribute(key));
    if (Number.isNaN(spec.step)) delete spec.step; // step="any"
  }

  /** 狀態 → 畫面 */
  const show = (value) => {
    if (kind === 'check') node.checked = Object.is(value, spec.on);
    else if (kind === 'radio') node.checked = spec.on === value || (typeof spec.on === 'string' && spec.on === String(value));
    else if (kind === 'cycle') node.textContent = E.tr(spec.list.find(([, one]) => Object.is(one, value))?.[0] ?? '');
    else if (spec.list) node.selectedIndex = spec.list.findIndex(([, one]) => Object.is(one, value));
    else if (kind === 'many') for (const option of node.options) option.selected = Array.isArray(value) && value.includes(option.value);
    else {
      const text = String(value ?? '');
      if (node.value !== text) node.value = text;
    }
  };
  /** 畫面 → 狀態。undefined 表示現在的內容還不能用（數字打到一半）。 */
  const read = () => {
    if (kind === 'check') return node.checked ? spec.on : spec.off;
    if (kind === 'radio') return node.checked ? spec.on : undefined;
    if (kind === 'cycle') {
      const next = spec.list.findIndex(([, one]) => Object.is(one, E.read(spec.to))) + 1;
      return spec.list[next] ? spec.list[next][1] : spec.once ? undefined : spec.list[0][1];
    }
    if (spec.list) return spec.list[node.selectedIndex]?.[1];
    if (kind === 'many') return [...node.selectedOptions].map((option) => option.value);
    if (NUMERIC.has(kind)) return node.value === '' || Number.isNaN(node.valueAsNumber) ? undefined : node.valueAsNumber;
    // 原本存的是數字，就繼續存數字
    if (kind === 'pick' && typeof E.read(spec.to) === 'number' && node.value.trim() !== '' && Number.isFinite(Number(node.value))) return Number(node.value);
    return node.value;
  };

  let shown = false;
  effect(() => {
    const active = current();
    node.disabled = off || !active;
    if (!active && shown) return; // 離開這一段之後，停在最後的樣子
    shown = true;
    const value = E.read(spec.to);
    if (!active && value === undefined) return; // 重新整理後，前一段的 _變數 已經不在了
    // 數字打到一半（例如想打 15，先打了 1）時不要搶著改
    if (kind === 'number' && focused() === node && E.fit(spec, node.value) !== value) return;
    show(value);
  });

  const put = (value) => {
    if (value === undefined || !current()) return;
    try {
      E.put(spec, value);
    } catch (error) {
      E.fault(error, `輸入框 $${spec.to.slice(1).join('.')}`);
    }
  };
  // 瀏覽器自己的 autofocus 一頁只作用一次，翻頁之後的要自己來
  if (node.autofocus && current()) queueMicrotask(() => node.isConnected && node.focus({ preventScroll: true }));
  if (kind === 'cycle') return node.addEventListener('click', () => put(read()), { signal });
  node.addEventListener('input', () => {
    const value = read();
    // 打到一半的數字超出範圍時先不收，等打完再夾進範圍
    if (kind !== 'number' || E.fit(spec, value) === value) put(value);
  }, { signal });
  node.addEventListener('change', () => {
    put(read());
    if (current()) show(E.read(spec.to));
  }, { signal });
  if (spec.enter && node.localName === 'input') {
    node.addEventListener('keydown', (event) => {
      // 注音、拼音選字時的 Enter 是在選字，不是送出
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || !current()) return;
      event.preventDefault();
      put(read());
      E.submit(spec.enter, node.closest('dialog[data-key]')?.dataset.key ?? null);
    }, { signal });
  }
  return undefined;
}
