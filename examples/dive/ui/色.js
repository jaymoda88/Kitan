import { useLayoutEffect, useState } from 'react';

const 要的 = ['bg', 'raise', 'raise-2', 'line', 'text', 'muted', 'accent', 'on-accent'];

/** 畫布和著色器吃不了 var(--m-accent)，要算好的顏色。換配色、換畫面時會再算一次。 */
export function use色(ref) {
  const [色, 換] = useState(null);
  useLayoutEffect(() => {
    const 算 = () => {
      const 樣 = getComputedStyle(ref.current);
      const 新 = Object.fromEntries(要的.map((名) => [名, 樣.getPropertyValue(`--m-${名}`).trim()]));
      換((舊) => (JSON.stringify(舊) === JSON.stringify(新) ? 舊 : 新));
    };
    算();
    const 看 = new MutationObserver(算);
    for (const 點 of new Set([document.documentElement, ref.current.closest('[data-layout]')])) if (點) 看.observe(點, { attributes: true, attributeFilter: ['data-layout', 'data-theme'] });
    return () => 看.disconnect();
  }, [ref]);
  return 色;
}

/** 底是不是淺色。#rrggbb 才算得出來。 */
export const 淺 = (色) => {
  const n = parseInt(色.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 128;
};
