import { isTyping, make } from './prose.js';

/** 開發面板（只有 mise dev 會載入）：按 ` 開關。看狀態、改狀態、跳段落、讀警告。 */
export function devPanel(app, { E, S, effect, notify }) {
  const box = make('aside', 'm-dev');
  box.hidden = true;
  const jump = make('select');
  jump.append(new Option('跳到段落…', ''), ...[...E.passages.keys()].map((name) => new Option(name)));
  jump.addEventListener('change', () => {
    if (jump.value) E.go(jump.value);
    jump.value = '';
  });
  const info = make('p', 'm-note');
  const warnings = make('ul', 'm-dev-warnings');
  const list = make('div', 'm-dev-state');
  box.append(jump, info, warnings, list);
  app.append(box);

  effect(() => {
    info.textContent = `第 ${S._turn} 步・可退 ${E.store.steps}・這步改了 ${E.store.lastStepSize} 個欄位・段落 ${S._passage}`;
    warnings.replaceChildren(...E.warnings.map((text) => make('li', '', text)));
  });
  const rows = new Set();
  // 變數不用宣告就能用，所以玩到一半也會多出新的
  effect(() => {
    for (const key of Object.keys(S)) if (!rows.has(key)) E.store.untracked(() => addRow(key));
  });
  function addRow(key) {
    rows.add(key);
    const input = make('textarea');
    input.rows = 1;
    input.spellcheck = false;
    const row = make('label');
    row.append(make('span', '', key), input);
    list.append(row);
    effect(() => {
      const text = JSON.stringify(S[key]) ?? '';
      if (document.activeElement !== input) input.value = text;
    });
    input.addEventListener('change', () => {
      try {
        S[key] = JSON.parse(input.value);
      } catch (error) {
        notify(error.message, true);
      }
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== '`' || isTyping(event)) return;
    box.hidden = !box.hidden;
  });
}
