/** 自己畫的小圖示，24×24 的線條。 */
const 線 = {
  勾: 'M5 13l4.5 4.5L19 7',
  下: 'M6 9l6 6 6-6',
  驚: 'M12 4v10M12 18.5v.5',
  轉: 'M12 3a9 9 0 1 0 9 9',
  重: 'M20 5v5h-5M20 10a8 8 0 1 0 0 5',
};

export const 勾的線 = 線.勾;

export const 圖示 = ({ 名, size = 16, strokeWidth = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={線[名]} />
  </svg>
);
