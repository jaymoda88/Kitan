/** 內建的存檔清單和模組清單。視窗、{#saves}、{#mods} 用的是同一份。 */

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

/** done 在讀檔、匯入、重新開始之後呼叫，用來關掉視窗。 */
export async function savesList(body, { E, notify, signal }, { saves, restart, done = () => {} }) {
  const { t } = E;
  const attempt = async (work, message) => {
    try {
      await work();
      if (message) notify(message);
      return true;
    } catch (error) {
      notify(error.message, true);
      return false;
    }
  };
  const load = (slot) => attempt(() => saves.read(slot), t('已讀取')).then((ok) => ok && done());

  const render = async () => {
    const list = new Map((await saves.list()).map((save) => [save.slot, save]));
    const { kind } = await saves.ready;
    if (signal.aborted) return;
    const row = (slot, title) => {
      const save = list.get(slot);
      const node = make('li', `m-slot${save ? '' : ' is-empty'}`);
      node.dataset.slot = slot;
      const text = make('div');
      text.append(make('b', '', save ? save.place : title), make('span', '', save ? [save.clock, when(save.when, E.config.lang)].filter(Boolean).join('　') : t('空的')));
      node.append(make('span', 'm-slot-no', title), text);
      const tools = make('div', 'm-slot-tools');
      if (save) tools.append(button(t('讀取'), () => load(slot)));
      if (!slot.startsWith('auto')) {
        const write = () => attempt(() => saves.write(slot), t('已存檔')).then(render);
        const put = save ? confirmButton(t('覆蓋'), t('確定覆蓋'), write) : button(t('存在這裡'), write);
        put.dataset.write = '';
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
    files.append(
      button(t('匯出成檔案'), () => {
        const link = make('a');
        link.href = URL.createObjectURL(new Blob([saves.export()], { type: 'application/json' }));
        link.download = `${E.title || 'mise'}-${E.S._turn}.save.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }),
      button(t('從檔案匯入'), () =>
        pick('.json,application/json', async ([file]) => {
          const text = await file.text();
          if (await attempt(() => saves.import(text), t('已匯入'))) done();
        }),
      ),
      confirmButton(t('重新開始'), t('確定放棄目前進度'), () => {
        done();
        restart();
      }),
    );
    const at = body.contains(focused()) ? focused().closest('.m-slot')?.dataset.slot : null;
    body.replaceChildren(files, make('h3', '', t('手動存檔')), manual, ...(autos.length ? [make('h3', '', t('自動存檔')), auto] : []));
    if (kind === 'memory') body.prepend(make('p', 'm-warning', t('這個瀏覽器不讓網頁存資料。關掉分頁進度就會消失，請用「匯出成檔案」保存。')));
    // 清單整個換過了：焦點回到同一格，而且停在要按兩下才會動的按鈕上
    if (at) body.querySelector(`[data-slot="${at}"] [data-write]`)?.focus({ preventScroll: true });
  };
  await render();
}

export async function modsList(body, { E, notify, signal }, { mods, reload }) {
  const { t } = E;
  const modList = make('div', 'm-mods');
  const pending = make('div', 'm-row');
  const changed = () => pending.replaceChildren(make('span', 'm-note', t('模組有變動，重新載入後生效。')), button(t('重新載入'), reload));
  const render = async () => {
    const rows = (await mods.list()).map((mod) => {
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
      row.append(label, confirmButton(t('移除'), t('確定移除'), async () => {
        await mods.remove(mod.id);
        changed();
        render();
      }));
      return row;
    });
    if (signal.aborted) return;
    const held = modList.contains(focused());
    modList.replaceChildren(...(rows.length ? rows : [make('p', 'm-note', t('還沒有安裝模組。'))]));
    if (held) (modList.querySelector('input') ?? add.querySelector('button')).focus({ preventScroll: true });
  };
  const install = (directory) =>
    pick(directory ? '' : '.js,.mise', async (files) => {
      try {
        notify(t('已安裝 {名}', { 名: await mods.install(files) }));
        changed();
        render();
      } catch (error) {
        notify(error.message, true);
      }
    }, directory);
  const add = make('div', 'm-row');
  add.append(button(t('安裝模組檔'), () => install(false)), button(t('安裝模組資料夾'), () => install(true)));
  body.append(
    make('h3', '', t('模組')),
    make('p', 'm-note', t('模組可以執行程式，只安裝你信得過的來源。資料夾裡路徑相同的圖片會直接取代原圖。')),
    modList,
    add,
    pending,
  );
  await render();
}
