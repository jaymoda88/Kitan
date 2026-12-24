/** 內建的存檔清單和模組清單。視窗、{#saves}、{#mods} 用的是同一份。 */

import { isBundle } from '../core/save.js';
import { tell } from '../core/text.js';
import { button, confirmButton, focused, make } from './prose.js';

function pick(accept, onFiles, directory = false) {
  const input = make('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = directory;
  if (directory) input.webkitdirectory = true;
  input.addEventListener('change', () => input.files.length && onFiles([...input.files]));
  input.click();
}

/** 日期照遊戲的語言寫。 */
function when(time, lang) {
  const parts = { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  try {
    return new Date(time).toLocaleString(lang, parts);
  } catch {
    return new Date(time).toLocaleString(undefined, parts); // 語言代號寫錯了
  }
}

/** 有沒有存檔可以接著玩；存了、刪了就再問一次。 */
export function hasSaves({ on, signal }, saves, answer) {
  const ask = async () => {
    const newest = await saves.newest().catch(() => null);
    if (!signal.aborted) answer(newest !== null);
  };
  answer(false);
  on('saved', ask);
  ask();
}

/** 「繼續遊戲」：讀最近的存檔。 */
export function continueButton(el, api, saves, label) {
  const { E, notify } = api;
  const node = button(label ?? E.t('繼續遊戲'), () => saves.continue().then((ok) => ok && notify(E.t('已讀取')), (error) => notify(tell(error, E.t), true)));
  hasSaves(api, saves, (yes) => void (node.disabled = !yes));
  el.append(node);
}

/** 一格存檔的說明：在哪裡、遊戲時間、什麼時候存的、作者寫的說明。 */
export function slotText(E, save) {
  const text = make('div');
  text.append(make('b', '', save.place), make('span', '', [save.clock, when(save.when, E.config.lang)].filter(Boolean).join(E.t('　'))));
  if (save.note) text.append(make('span', 'm-slot-note', save.note));
  return text;
}

function download(text, name) {
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** done 在讀檔、匯入、重新開始之後呼叫，用來關掉視窗。 */
export async function savesList(body, { E, notify, signal, effect }, { saves, restart, done = () => {} }) {
  const { t } = E;
  const area = make('div', 'm-save-area'); // 存檔碼、確認要不要蓋掉
  const attempt = async (work, message) => {
    try {
      await work();
      if (message) notify(message);
      return true;
    } catch (error) {
      notify(tell(error, t), true);
      return false;
    }
  };
  const load = (slot) => attempt(() => saves.read(slot), t('已讀取')).then((ok) => ok && done());

  const shut = () => {
    delete area.dataset.show;
    area.replaceChildren();
  };

  /** 存檔碼：上面是目前的，也可以貼上別的。 */
  async function showCode() {
    const box = make('textarea', 'm-save-code');
    box.rows = 4;
    box.spellcheck = false;
    box.setAttribute('aria-label', t('存檔碼'));
    const row = make('div', 'm-row');
    const copy = button(t('複製'), async () => {
      box.select();
      try {
        await navigator.clipboard.writeText(box.value);
      } catch {
        document.execCommand('copy'); // 直接打開的檔案沒有剪貼簿權限
      }
      notify(t('已複製'));
    });
    if (saves.blocked === null && !(await attempt(async () => void (box.value = await saves.code())))) return;
    lock(copy, saves.blocked);
    row.append(copy, button(t('讀取這串存檔碼'), () => attempt(() => saves.readCode(box.value), t('已讀取')).then((ok) => ok && done())));
    area.dataset.show = 'code';
    area.replaceChildren(make('p', 'm-note', t('複製這串字就能留著進度，貼上別的存檔碼再按讀取也行。')), box, row);
    box.focus({ preventScroll: true });
  }

  /** 匯入整包。會蓋掉東西時先問。 */
  async function bring(text) {
    let found;
    if (!(await attempt(async () => void (found = await saves.importAll(text, { check: true }))))) return;
    const write = () => attempt(() => saves.importAll(text), t('已匯入 {n} 格', { n: found.slots.length })).then(() => {
      shut();
      render();
    });
    if (!found.taken.length) return void write();
    const isAuto = (slot) => slot.startsWith('auto');
    const names = [...found.taken].sort((a, b) => isAuto(a) - isAuto(b) || a.slice(5) - b.slice(5)).map((slot) => (isAuto(slot) ? t('自動') : slot.slice(5)));
    const row = make('div', 'm-row');
    row.append(button(t('確定覆蓋'), write), button(t('取消'), shut));
    area.dataset.show = 'bring';
    area.replaceChildren(make('p', 'm-warning', t('這幾格已經有東西，會被蓋掉：{格}', { 格: [...new Set(names)].join(t('、')) })), row);
  }

  const render = async () => {
    const list = new Map((await saves.list()).map((save) => [save.slot, save]));
    const { kind } = await saves.ready;
    if (signal.aborted) return;
    const { blocked } = saves;
    const row = (slot, title) => {
      const save = list.get(slot);
      const node = make('li', `m-slot${save ? '' : ' is-empty'}`);
      node.dataset.slot = slot;
      const text = save ? slotText(E, save) : make('div');
      if (!save) text.append(make('b', '', title), make('span', '', t('空的')));
      node.append(make('span', 'm-slot-no', title), text);
      const tools = make('div', 'm-slot-tools');
      if (save) tools.append(button(t('讀取'), () => load(slot)));
      if (!slot.startsWith('auto')) {
        const write = () => attempt(() => saves.write(slot), t('已存檔')).then(render);
        const put = save ? confirmButton(t('覆蓋'), t('確定覆蓋'), write) : button(t('存在這裡'), write);
        put.dataset.write = '';
        lock(put, blocked);
        tools.append(put);
        if (save) tools.append(confirmButton(t('刪除'), t('確定刪除'), () => attempt(() => saves.remove(slot)).then(render)));
      }
      node.append(tools);
      return node;
    };
    const manual = make('ul', 'm-slots');
    for (let i = 1; i <= saves.slots; i++) manual.append(row(`slot-${i}`, String(i)));
    const autos = [...list.values()].filter((save) => save.slot.startsWith('auto')).sort((a, b) => b.when - a.when);
    const auto = make('ul', 'm-slots');
    for (const save of autos) auto.append(row(save.slot, t('自動')));

    const files = make('div', 'm-row');
    const file = button(t('匯出成檔案'), () => attempt(() => download(saves.export(), `${E.title || 'kitan'}-${E.S._turn}.save.json`)));
    lock(file, blocked);
    files.append(
      file,
      button(t('全部匯出'), () => attempt(async () => download(await saves.exportAll(), `${E.title || 'kitan'}.saves.json`))),
      button(t('從檔案匯入'), () =>
        pick('.json,application/json', async ([file]) => {
          const text = await file.text();
          if (isBundle(text)) bring(text);
          else if (await attempt(() => saves.import(text), t('已匯入'))) done();
        }),
      ),
      button(t('存檔碼'), () => (area.dataset.show === 'code' ? shut() : showCode())),
      ...(E.memory.size ? [confirmButton(t('清除跨周目紀錄'), t('確定清除'), () => {
        E.memory.clear();
        notify(t('已清除'));
        render();
      })] : []),
      confirmButton(t('重新開始'), t('確定放棄目前進度'), () => {
        done();
        restart();
      }),
    );
    const at = body.contains(focused()) ? focused().closest('.m-slot')?.dataset.slot : null;
    body.replaceChildren(files, ...(blocked ? [make('p', 'm-warning', blocked)] : []), area, make('h3', '', t('手動存檔')), manual, ...(autos.length ? [make('h3', '', t('自動存檔')), auto] : []));
    if (kind === 'memory') body.prepend(make('p', 'm-warning', t('這個瀏覽器不讓網頁存資料。關掉分頁進度就會消失，請用「匯出成檔案」保存。')));
    // 清單整個換過了：焦點回到同一格，而且停在要按兩下才會動的按鈕上
    if (at) body.querySelector(`[data-slot="${at}"] [data-write]`)?.focus({ preventScroll: true });
  };
  await render();
  // 放在文字裡的清單會一直開著：能不能存變了，就重畫一次
  let last = saves.blocked;
  effect(() => {
    const { blocked } = saves;
    if (blocked === last) return;
    last = blocked;
    E.store.untracked(render);
  });
}

/** 現在不能存：按鈕變灰，滑過去看得到原因。 */
function lock(node, blocked) {
  if (blocked === null) return;
  node.disabled = true;
  node.title = blocked;
}

export async function modsList(body, { E, notify, signal }, { mods, reload }) {
  const { t } = E;
  const modList = make('div', 'm-mods');
  const pending = make('div', 'm-row');
  const changed = () => pending.replaceChildren(make('span', 'm-note', t('模組有變動，重新載入後生效。')), button(t('重新載入'), reload));
  const render = async () => {
    const list = await mods.list();
    const rows = list.map((mod, i) => {
      const row = make('div', 'm-mod');
      const toggle = make('input');
      toggle.type = 'checkbox';
      toggle.checked = mod.on;
      toggle.addEventListener('change', async () => {
        await mods.toggle(mod.id, toggle.checked);
        changed();
      });
      const label = make('label');
      label.append(toggle, make('span', '', mod.name));
      if (mod.version) label.append(make('small', 'm-note', mod.version));
      const mover = (by, sign, name) => {
        const node = button(sign, async () => {
          await mods.move(mod.id, by);
          changed();
          await render();
          modList.children[i + by]?.querySelector(`[data-by="${by}"]:enabled, input`)?.focus({ preventScroll: true });
        });
        Object.assign(node.dataset, { by });
        node.setAttribute('aria-label', t('{名}：{動作}', { 名: mod.name, 動作: name }));
        node.disabled = !list[i + by];
        return node;
      };
      row.append(label);
      if (list.length > 1) row.append(mover(-1, '↑', t('往前移')), mover(1, '↓', t('往後移')));
      row.append(confirmButton(t('移除'), t('確定移除'), async () => {
        await mods.remove(mod.id);
        changed();
        render();
      }));
      for (const { text, bad } of mod.notes) row.append(make('p', `m-note${bad ? ' is-bad' : ''}`, text));
      return row;
    });
    if (signal.aborted) return;
    const held = modList.contains(focused());
    modList.replaceChildren(...(rows.length ? rows : [make('p', 'm-note', t('還沒有安裝模組。'))]));
    if (held) (modList.querySelector('input') ?? add.querySelector('button')).focus({ preventScroll: true });
  };
  const install = (directory) =>
    pick(directory ? '' : '.zip,.js,.kitan,.mise,.md,.css', async (files) => {
      try {
        notify(t('已安裝 {名}', { 名: await mods.install(files) }));
        changed();
        render();
      } catch (error) {
        notify(tell(error, t), true);
      }
    }, directory);
  const add = make('div', 'm-row');
  add.append(button(t('安裝模組檔'), () => install(false)), button(t('安裝模組資料夾'), () => install(true)));
  body.append(
    make('h3', '', t('模組')),
    make('p', 'm-note', t('模組可以執行程式，只安裝你信得過的來源。資料夾裡路徑相同的圖片會直接取代原圖。')),
    make('p', 'm-note', t('兩個模組改到同一個地方時，用排在後面的。')),
    modList,
    add,
    pending,
  );
  await render();
}
