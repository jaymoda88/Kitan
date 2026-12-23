/**
 * 文字特效：{fx wave}……{/fx}。想加新的就寫進 textFx。動態由 CSS 負責，這裡只負責拆字。
 * 第二個參數的 props 是寫在名稱後面的設定，例如 {fx type speed=30ms}。
 */


function letters(node, className) {
  // 只拆文字節點，保留裡面的標籤；朗讀器讀到的仍是完整的句子。
  node.classList.add(className);
  const label = node.textContent;
  let i = 0;
  const walk = (parent) => {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE) walk(child);
      if (child.nodeType !== Node.TEXT_NODE) continue;
      child.replaceWith(
        ...[...child.textContent].map((letter) => {
          const span = document.createElement('span');
          span.textContent = letter;
          span.style.setProperty('--i', i++);
          span.setAttribute('aria-hidden', 'true');
          return span;
        }),
      );
    }
  };
  walk(node);
  const spoken = document.createElement('span');
  spoken.className = 'm-sr';
  spoken.textContent = label;
  node.append(spoken);
}

/** '30ms'、'1.5s'、30 → 毫秒 */
const msOf = (value, fallback) => {
  const match = /^([\d.]+)(ms|s)?$/.exec(String(value ?? '').trim());
  return match ? Number(match[1]) * (match[2] === 's' ? 1000 : 1) : fallback;
};

/** 打字機：一個字一個字出來。同一段裡有好幾個就照順序打；按一下，或按任何鍵，全部跳完。 */
function type(node, { props, signal }) {
  letters(node, 'fx-type');
  const speed = msOf(props.speed, 45);
  const before = [...(node.closest('.m-entry')?.querySelectorAll('.fx-type:not(.is-done)') ?? [])].filter((one) => one !== node && one.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
  const start = Math.max(0, ...before.map((one) => Number(one.dataset.until) || 0)) + msOf(props.delay, 0);
  const count = node.querySelectorAll(':scope span:not(.m-sr)').length;
  node.dataset.until = start + count * speed;
  node.style.setProperty('--speed', `${speed}ms`);
  node.style.setProperty('--start', `${start}ms`);
  const done = new AbortController();
  const finish = () => {
    node.classList.add('is-done');
    done.abort();
  };
  const timer = setTimeout(finish, start + count * speed);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    done.abort();
  });
  for (const name of ['pointerdown', 'keydown']) document.addEventListener(name, finish, { signal: done.signal });
}

export const TEXT_FX = {
  wave: (node) => letters(node, 'fx-wave'),
  shake: (node) => letters(node, 'fx-shake'),
  type,
  glow: (node) => node.classList.add('fx-glow'),
  whisper: (node) => node.classList.add('fx-whisper'),
  blur: (node) => node.classList.add('fx-blur'),
};
