import { useEffect, useRef, useState } from 'react';
import { useApi, useGame } from 'mise-engine/react';

globalThis.seen = { 畫: 0, 掛: 0, 收: 0 };

function 名單() {
  const 包 = useGame((S) => S.包);
  return <ul className="名單">{包.map((one) => <li key={one.名}>{one.名}×{one.數}</li>)}</ul>;
}

export function 計數({ 標題 = '計數', 固定 = '' }) {
  const { E } = useApi();
  const 次 = useGame((S) => S.次);
  const [自己, 加] = useState(0);
  globalThis.seen.畫++;
  useEffect(() => {
    globalThis.seen.掛++;
    return () => void globalThis.seen.收++;
  }, []);
  return (
    <div className="計數" data-extra={固定}>
      <b>{標題}</b><output>{次}</output>
      <button className="加" onClick={() => E.act(() => { E.S.次 += 1; })}>加</button>
      <button className="自己" onClick={() => 加(自己 + 1)}>{自己}</button>
      <名單 />
    </div>
  );
}

export const 字 = ({ text }) => <i className="大寫">{text.toUpperCase()}</i>;

export function 內層壞掉() {
  if (useGame((S) => S.次) > 0) throw new Error('故意的');
  return <p className="好的">好的</p>;
}

export function 開關({ label, get, set }) {
  const on = useGame(get);
  return <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)}>{label}</button>;
}

export function 清單({ items, choose, name }) {
  const list = useGame(items);
  const born = useRef(Math.random());
  return (
    <div className="清單" data-born={born.current} data-name={name}>
      {list.map((one) => <button key={one.label.slice(2)} data-key={one.key} disabled={Boolean(one.locked)} title={one.locked} onClick={() => choose(one.id)}>{one.label}</button>)}
    </div>
  );
}

export function 靜() {
  const [靜, 改] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const 問 = matchMedia('(prefers-reduced-motion: reduce)');
    const 聽 = (event) => 改(event.matches);
    問.addEventListener('change', 聽);
    return () => 問.removeEventListener('change', 聽);
  }, []);
  return <p className="靜">{String(靜)}</p>;
}
