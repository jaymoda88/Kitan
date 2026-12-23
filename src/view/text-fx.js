/** 文字特效：{fx wave}……{/fx}。想加新的就寫進 textFx。動態由 CSS 負責，這裡只負責拆字。 */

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

export const TEXT_FX = {
  wave: (node) => letters(node, 'fx-wave'),
  shake: (node) => letters(node, 'fx-shake'),
  type: (node) => letters(node, 'fx-type'),
  glow: (node) => node.classList.add('fx-glow'),
  whisper: (node) => node.classList.add('fx-whisper'),
  blur: (node) => node.classList.add('fx-blur'),
};
