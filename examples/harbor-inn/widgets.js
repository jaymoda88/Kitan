import { make } from 'mise-engine';

/** 右側的自訂面板：換穿著。每次換都算一步，所以能回上一步，也會進存檔。 */
export function wardrobe(el, { E, S, effect }) {
  const row = make('div', 'inn-wardrobe');
  el.append(row);
  for (const item of Object.keys(S.穿)) {
    const button = make('button', 'inn-toggle', item);
    button.type = 'button';
    button.addEventListener('click', () => E.act(() => (S.穿[item] = !S.穿[item])));
    row.append(button);
    effect(() => {
      button.setAttribute('aria-pressed', S.穿[item]);
      button.disabled = E.passages.get(S._passage)?.tags.includes('結局') ?? false;
    });
  }
}

/** 放進文字裡的自訂元件：@mount 登記簿。跟著狀態更新，讀檔後會自己重建。 */
export function ledger(el, { E, S, effect }) {
  const JOB_TEXT = { 沙包: '門口沙包', 湯: '今晚的湯', 纜繩: '船纜加固', 燈: '燈塔的燈' };
  const table = make('table', 'inn-ledger');
  el.append(table);
  effect(() => {
    table.replaceChildren(
      ...Object.entries(JOB_TEXT).map(([job, text]) => {
        const tr = make('tr', S.完成[job] ? 'is-done' : '');
        tr.append(make('td', '', text), make('td', '', S.完成[job] ? '完成' : '還沒'));
        return tr;
      }),
    );
  });
}
