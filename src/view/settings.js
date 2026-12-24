/** 設定的畫面。有哪些設定、值怎麼存，在 core/settings.js。 */

import { builtins } from '../core/builtins.js';
import { attach, confirmButton, make } from './prose.js';

/** 這台裝置做得到、而且有東西可以調的才列出來。 */
const usable = ({ id, type }) => type !== 'value' && (id !== 'fullscreen' || document.fullscreenEnabled);

/** 一條設定的控制項。值被別的地方改了，這裡也會跟著變。 */
export function settingControl(el, api, id) {
  const { E, S, effect } = api;
  const { settings, t } = E;
  const rule = settings.rules.get(id);
  if (rule.type === 'header') {
    el.append(make('h3', '', t(rule.label)));
    if (rule.desc) el.append(make('p', 'm-note', t(rule.desc)));
    return;
  }
  // 作者自己的控制項：整列都是它的，名稱也由它寫。先看有沒有指定這一條，再看類型。
  const own = E.config.controls?.[id] ?? E.config.controls?.[rule.type];
  if (own) {
    const row = make('div', 'm-field is-own');
    row.dataset.setting = id;
    const box = row.appendChild(make('div', 'm-own'));
    if (rule.desc) row.append(make('span', 'm-note', t(rule.desc)));
    el.append(row);
    const flips = rule.type === 'toggle';
    const props = {
      id, type: rule.type, label: t(rule.label), min: rule.min, max: rule.max, step: rule.step,
      options: rule.options?.map(([value, text]) => [value, t(text)]),
      get: () => (flips ? settings.get(id) === rule.on : settings.get(id)),
      set: (value) => settings.set(id, flips ? (value ? rule.on : rule.off) : value),
    };
    const scope = api.child();
    attach(E, scope, `設定「${id}」的控制項`, () => own(box, { ...scope, props }));
    effect(() => void (row.hidden = rule.when ? !rule.when(S, E) : false));
    return;
  }
  const row = make('label', 'm-field');
  const control = make(rule.type === 'list' ? 'select' : 'input');
  if (rule.type === 'list') control.append(...rule.options.map(([, text]) => new Option(t(text))));
  else if (rule.type === 'toggle') control.type = 'checkbox';
  else Object.assign(control, { type: 'range', min: rule.min, max: rule.max, step: rule.step });
  row.append(make('span', '', t(rule.label)), control);
  if (rule.desc) row.append(make('span', 'm-note', t(rule.desc)));
  el.append(row);

  const read = () => {
    if (rule.type === 'list') return rule.options[control.selectedIndex][0];
    return rule.type === 'toggle' ? (control.checked ? rule.on : rule.off) : Number(control.value);
  };
  control.addEventListener(rule.type === 'range' ? 'input' : 'change', () => settings.set(id, read()));
  effect(() => {
    const value = settings.get(id);
    if (rule.type === 'list') control.selectedIndex = rule.options.findIndex(([one]) => one === value);
    else if (rule.type === 'toggle') control.checked = value === rule.on;
    else if (Number(control.value) !== value) control.value = value;
  });
  effect(() => void (row.hidden = rule.when ? !rule.when(S, E) : false));
}

/** 全部的設定。遊戲自己的排在前面，沒有寫標題的話就叫「遊戲」。 */
export function settingsForm(el, api) {
  const { settings } = api.E;
  const all = [...settings.rules.values()].filter(usable);
  const isOwn = ({ id }) => !(id in builtins.settings) && id !== 'language';
  // 語言放最上面：看不懂現在的語言時，也要找得到
  if (settings.rules.has('language')) settingControl(el, api, 'language');
  const own = all.filter(isOwn);
  if (own.length && own[0].type !== 'header') el.append(make('h3', '', api.E.t('遊戲')));
  const list = [...own, ...all.filter((rule) => !isOwn(rule) && rule.id !== 'language')];
  list.forEach((rule, i) => {
    if (rule.type === 'header' && (list[i + 1]?.type ?? 'header') === 'header') return; // 底下沒有東西的標題
    settingControl(el, api, rule.id);
  });
  const row = make('div', 'm-row');
  row.append(confirmButton(api.E.t('全部回復預設值'), api.E.t('確定回復'), () => settings.reset()));
  el.append(row);
}

/** 設定改了，畫面跟著變。 */
export function applySettings(app, api) {
  const { E, effect, ticker, signal } = api;
  const { settings } = E;
  effect(() => {
    const motion = settings.get('motion') ?? 'full'; // 作者拿掉這條設定時，就一直開著
    for (const node of [app, document.documentElement]) node.dataset.motion = motion;
    ticker.setMotion(motion);
  });
  effect(() => app.style.setProperty('--m-size', settings.get('size') ?? 1));

  // 全螢幕只能在玩家按下去的當下切換，所以直接聽事件，不等畫面更新。玩家按 Esc 離開時，設定也要跟著關。
  E.on('settings', ({ key, value }) => {
    if (key !== 'fullscreen' || Boolean(document.fullscreenElement) === value) return;
    const done = value ? document.documentElement.requestFullscreen() : document.exitFullscreen();
    done.catch(() => settings.set('fullscreen', Boolean(document.fullscreenElement)));
  });
  document.addEventListener('fullscreenchange', () => settings.rules.has('fullscreen') && settings.set('fullscreen', Boolean(document.fullscreenElement)), { signal });

  for (const { id, onInit } of settings.rules.values()) onInit?.(settings.get(id), E);
}
