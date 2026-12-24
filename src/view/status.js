import { make } from './prose.js';
import { isStat } from '../core/store.js';

/** 左上：地點與時間。 */
export function placePanel(el, { E, S, effect }) {
  el.classList.add('m-place');
  const name = make('h1');
  const clock = make('p', 'm-clock');
  el.append(name, clock);
  effect(() => {
    name.textContent = E.scenes.get(S._scene)?.name ?? E.title;
    clock.textContent = E.config.clock ? `${E.t('第 {n} 天', { n: E.clock.day })}${E.t('　')}${E.clock.text}` : '';
  });
}

/** 數值列：宣告過的 stats 自動出現。有上下限就畫條，有分級就寫出來。 */
export function vitalsPanel(el, { E, S, effect, on }) {
  const list = make('dl', 'm-vitals');
  el.append(list);
  const rows = new Map();

  const rules = Object.values(E.schema).filter((rule) => isStat(rule) && rule.hidden !== true);
  rules.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const rule of rules) {
    const row = make('div', 'm-vital');
    if (rule.color) row.style.setProperty('--m-stat', rule.color);
    const value = make('dd');
    const number = make('span', 'm-value');
    value.append(number);
    const hasBar = rule.bar ?? (rule.min !== undefined && rule.max !== undefined);
    const bar = hasBar ? make('span', 'm-bar') : null;
    const tier = make('span', 'm-tier');
    row.append(make('dt', '', rule.label), value);
    if (bar) row.append(bar);
    value.append(tier);
    list.append(row);
    rows.set(rule.id, row);

    effect(() => {
      row.hidden = rule.when ? !rule.when(S, E) : false;
      if (row.hidden) return;
      const current = S[rule.id];
      number.textContent = E.format(rule, current);
      tier.textContent = E.tier(rule.id) ?? '';
      if (!bar) return;
      const [min, max] = [rule.min ?? 0, rule.max ?? 100].map((bound) => (typeof bound === 'function' ? bound(S) : bound));
      const ratio = max > min ? (current - min) / (max - min) : 0;
      bar.style.setProperty('--ratio', Math.min(1, Math.max(0, ratio)));
      const warn = typeof rule.warn === 'function' ? rule.warn(current, S) : current <= rule.warn;
      row.classList.toggle('is-low', Boolean(warn));
    });
  }

  on('turn:done', () => {
    for (const [id, { rule, change }] of E.deltas) {
      const row = rows.get(id);
      const rounded = Math.round(change * 10) / 10;
      if (!row || !rounded) continue;
      row.querySelector('.m-delta')?.remove();
      const delta = make('span', `m-delta ${rounded > 0 ? 'is-up' : 'is-down'}`, `${rounded > 0 ? '+' : '−'}${E.format({ ...rule, format: null }, Math.abs(rounded))}`);
      row.querySelector('.m-value').after(delta);
      delta.addEventListener('animationend', () => delta.remove());
    }
  });
}
