import { defineGame } from 'mise-engine';
import { react } from 'mise-engine/react';
import { 內層壞掉, 字, 清單, 計數, 開關, 靜 } from './parts.jsx';

export default defineGame({
  id: 'mise-react-checks',
  start: '頭',
  state: { 包: [{ 名: '繩', 數: 1 }], 次: 0, 無關: 0 },
  settings: { 燈: { type: 'toggle', on: '亮', off: '暗' }, 等級: { min: 0, max: 5 }, 難度: { options: { a: '輕鬆', b: '困難' }, desc: '說明文字' } },
  controls: { toggle: react(開關), 等級: (el, { props, effect }) => effect(() => (el.textContent = `${props.label}＝${props.get()}／${props.max}`)) },
  mounts: { 計數: react(計數, { 固定: '固定值' }), 內層壞掉: react(內層壞掉), 靜: react(靜) },
  textFx: { 大寫: react(字) },
  panels: { 計數板: { region: 'right', mount: react(計數) } },
  dialogs: { 視窗: { title: '視窗', mount: react(計數) } },
  groups: {
    裝備: { mount: react(清單) },
    會壞: { mount: () => { throw new Error('故意的'); } },
    晚點壞: { mount: async () => { throw new Error('故意的'); } },
  },
});
