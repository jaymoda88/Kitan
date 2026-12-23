import { make } from './prose.js';

function open(title, build) {
  const dialog = make('dialog', 'm-dialog');
  const head = make('header');
  const close = make('button', 'm-button', '關閉');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  head.append(make('h2', '', title), close);
  const body = make('div', 'm-dialog-body');
  dialog.append(head, body);
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.querySelector('.m-app').append(dialog);
  build(body, dialog);
  dialog.showModal();
  return dialog;
}

const button = (text, onClick, className = 'm-button') => {
  const node = make('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
};

/** 需要按兩下的按鈕：第一下變成確認，不另外跳視窗。 */
function confirmButton(text, ask, onConfirm) {
  let armed = 0;
  const node = button(text, () => {
    if (!armed) {
      node.textContent = ask;
      node.classList.add('is-armed');
      armed = setTimeout(disarm, 3500);
      return;
    }
    disarm();
    onConfirm();
  });
  const disarm = () => {
    clearTimeout(armed);
    armed = 0;
    node.textContent = text;
    node.classList.remove('is-armed');
  };
  return node;
}

function pick(accept, onFiles, directory = false) {
  const input = make('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = directory;
  if (directory) input.webkitdirectory = true;
  input.addEventListener('change', () => input.files.length && onFiles([...input.files]));
  input.click();
}

const when = (time) => new Date(time).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function savesDialog({ E, saves, notify, restart }) {
  open('存檔', async (body, dialog) => {
    const attempt = async (work, done) => {
      try {
        await work();
        if (done) notify(done);
        return true;
      } catch (error) {
        notify(error.message, true);
        return false;
      }
    };
    const load = (slot) => attempt(() => saves.read(slot), '已讀取').then((ok) => ok && dialog.close());

    const render = async () => {
      const list = new Map((await saves.list()).map((save) => [save.slot, save]));
      const row = (slot, title) => {
        const save = list.get(slot);
        const node = make('li', `m-slot${save ? '' : ' is-empty'}`);
        const text = make('div');
        text.append(make('b', '', save ? save.place : title), make('span', '', save ? [save.clock, when(save.when)].filter(Boolean).join('　') : '空的'));
        node.append(make('span', 'm-slot-no', title), text);
        const tools = make('div', 'm-slot-tools');
        if (save) tools.append(button('讀取', () => load(slot)));
        if (!slot.startsWith('auto')) {
          const write = () => attempt(() => saves.write(slot), '已存檔').then(render);
          tools.append(save ? confirmButton('覆蓋', '確定覆蓋', write) : button('存在這裡', write));
          if (save) tools.append(confirmButton('刪除', '確定刪除', () => attempt(() => saves.remove(slot)).then(render)));
        }
        node.append(tools);
        return node;
      };
      const manual = make('ul', 'm-slots');
      for (let i = 1; i <= saves.slots; i++) manual.append(row(`slot-${i}`, String(i)));
      const autos = [...list.values()].filter((save) => save.slot.startsWith('auto')).sort((a, b) => b.when - a.when);
      const auto = make('ul', 'm-slots');
      for (const save of autos) auto.append(row(save.slot, '自動'));

      const files = make('div', 'm-row');
      files.append(
        button('匯出成檔案', () => {
          const link = make('a');
          link.href = URL.createObjectURL(new Blob([saves.export()], { type: 'application/json' }));
          link.download = `${E.config.title ?? '遊戲'}-${E.S._turn}.save.json`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }),
        button('從檔案匯入', () =>
          pick('.json,application/json', async ([file]) => {
            const text = await file.text();
            if (await attempt(() => saves.import(text), '已匯入')) dialog.close();
          }),
        ),
        confirmButton('重新開始', '確定放棄目前進度', () => {
          dialog.close();
          restart();
        }),
      );
      body.replaceChildren(files, make('h3', '', '手動存檔'), manual, ...(autos.length ? [make('h3', '', '自動存檔'), auto] : []));
      const { kind } = await saves.ready;
      if (kind === 'memory') body.prepend(make('p', 'm-warning', '這個瀏覽器不讓網頁存資料。關掉分頁進度就會消失，請用「匯出成檔案」保存。'));
    };
    await render();
  });
}

export function settingsDialog({ settings, mods, notify, reload }) {
  open('設定', async (body) => {
    const field = (label, control) => {
      const row = make('label', 'm-field');
      row.append(make('span', '', label), control);
      return row;
    };
    const slider = (key, min, max, step) => {
      const input = make('input');
      Object.assign(input, { type: 'range', min, max, step });
      input.value = settings.get(key);
      input.addEventListener('input', () => settings.set(key, Number(input.value)));
      return input;
    };
    const motion = make('input');
    motion.type = 'checkbox';
    motion.checked = settings.get('motion') === 'full';
    motion.addEventListener('change', () => settings.set('motion', motion.checked ? 'full' : 'off'));

    const modList = make('div', 'm-mods');
    const renderMods = async () => {
      const list = await mods.list();
      const rows = list.map((mod) => {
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
        row.append(label, confirmButton('移除', '確定移除', async () => {
          await mods.remove(mod.id);
          changed();
          renderMods();
        }));
        return row;
      });
      modList.replaceChildren(...(rows.length ? rows : [make('p', 'm-note', '還沒有安裝模組。')]));
    };
    const pending = make('div', 'm-row');
    const changed = () => pending.replaceChildren(make('span', 'm-note', '模組有變動，重新載入後生效。'), button('重新載入', reload));
    const install = (directory) =>
      pick(directory ? '' : '.js,.mise', async (files) => {
        try {
          notify(`已安裝 ${await mods.install(files)}`);
          changed();
          renderMods();
        } catch (error) {
          notify(error.message, true);
        }
      }, directory);
    const add = make('div', 'm-row');
    add.append(button('安裝模組檔', () => install(false)), button('安裝模組資料夾', () => install(true)));

    body.append(
      make('h3', '', '閱讀'),
      field('文字大小', slider('size', 0.85, 1.4, 0.05)),
      field('動態效果', motion),
      make('h3', '', '聲音'),
      field('主音量', slider('volume.master', 0, 1, 0.05)),
      field('音樂', slider('volume.bgm', 0, 1, 0.05)),
      field('環境音', slider('volume.ambient', 0, 1, 0.05)),
      field('音效', slider('volume.sfx', 0, 1, 0.05)),
      make('h3', '', '模組'),
      make('p', 'm-note', '模組可以執行程式，只安裝你信得過的來源。資料夾裡路徑相同的圖片會直接取代原圖。'),
      modList,
      add,
      pending,
    );
    await renderMods();
  });
}
