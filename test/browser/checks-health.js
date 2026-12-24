/** 0.0.9：畫面靜止就不重畫、後來才加的樣式也進得了骨架、讀檔後按得到「回上一步」。用 health/ 小遊戲跑。 */
{
  const { wait, $, $$, same, yes, pick, fresh } = globalThis.checkTools;
  const check = (name, run) => globalThis.addCheck(name, run, { game: 'kitan-health-checks' });
  const E = () => Kitan.engine;
  const set = async (change) => {
    E().act(() => Object.assign(E().S, change));
    await wait();
  };
  const actor = () => $('[data-panel="actor"] canvas');
  const scene = () => $('.m-scene');
  /** 這段時間裡重畫了幾次。 */
  const during = async (canvas, ms = 500) => {
    const before = globalThis.drawn.get(canvas()) ?? 0;
    await wait(ms);
    return (globalThis.drawn.get(canvas()) ?? 0) - before;
  };
  const color = (canvas, x, y) => [...canvas().getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
  const inside = () => $('.m-app').shadowRoot.querySelector('.內');

  check('30 靜止的立繪和場景一次都不重畫；數值一變馬上換，換完又停', async () => {
    await fresh();
    await wait(700);
    same([color(actor, 20, 30), color(scene, 20, 30)], [[204, 51, 51], [51, 51, 204]], '一開始的圖：');
    same([await during(actor), await during(scene)], [0, 0]);
    await set({ 衣: '藍' });
    await wait(600);
    same(color(actor, 20, 30), [51, 51, 204], '換衣服：');
    same(await during(actor), 0);
  });

  check('30 會搖的圖層一直畫；眨眼只在要眨的時候畫', async () => {
    await fresh();
    await set({ 搖: true });
    yes((await during(actor)) >= 8, '會搖的停住了');
    await set({ 搖: false, 眨: true });
    await wait(500);
    const times = await during(actor, 1300);
    yes(times >= 4 && times <= 16, `眨眼重畫 ${times} 次`); // 每 260 毫秒眨一次，一次畫兩下；一直畫會有四十次
  });

  check('30 NPC 走進來會動、站定就停；頭上冒符號時會動，消失後又停', async () => {
    await fresh();
    await set({ 在: true });
    yes((await during(scene, 300)) >= 4, '走路沒有動');
    await wait(1500);
    same(await during(scene), 0, '站定之後：');
    same(color(scene, 40, 70), [204, 204, 51], '人站在桌邊：');
    E().emit('emote', { id: '明', mark: '!' });
    yes((await during(scene, 300)) >= 4, '符號沒有動');
    await wait(1800);
    same(await during(scene), 0, '符號消失之後：');
  });

  check('30 捲出畫面的立繪不畫，捲回來會是最新的樣子', async () => {
    await fresh();
    await set({ 搖: true });
    const panel = $('[data-panel="actor"]');
    panel.style.cssText = 'position:fixed;top:-9999px';
    await wait(200);
    same(await during(actor), 0);
    await set({ 搖: false, 衣: '藍' });
    panel.style.cssText = '';
    await wait(600);
    same(color(actor, 20, 30), [51, 51, 204]);
  });

  check('30 後來才加的樣式，骨架和面板都吃得到；改了、拿掉了也跟著變，順序不亂', async () => {
    await fresh();
    const colors = () => [inside(), $('.m-choice')].map((node) => getComputedStyle(node).color);
    const before = colors();
    same(before[0], 'rgb(9, 9, 9)');
    const add = (css, at = null) => {
      const node = document.createElement('style');
      node.textContent = css;
      document.head.insertBefore(node, at);
      return node;
    };
    const late = add('.框 .內, .m-choice { color: rgb(1, 2, 3) }');
    await wait();
    same(colors(), ['rgb(1, 2, 3)', 'rgb(1, 2, 3)'], '加上去：');
    const first = add('.框 .內 { color: rgb(7, 7, 7) } [data-passage="起"] .內 { font-style: italic }', document.head.firstChild);
    await wait();
    same([colors()[0], getComputedStyle(inside()).fontStyle], ['rgb(1, 2, 3)', 'italic'], '插在最前面的要輸給後面的：');
    late.textContent = '.框 .內 { color: rgb(4, 5, 6) }';
    await wait();
    same(colors(), ['rgb(4, 5, 6)', before[1]], '改內容：');
    late.remove();
    first.remove();
    await wait();
    same([colors(), getComputedStyle(inside()).fontStyle], [before, 'normal'], '拿掉：');
    same($('.m-app').shadowRoot.querySelectorAll('style').length, document.querySelectorAll('style').length);
  });

  check('30 讀檔之後，「回上一步」按得下去，退回去的字也對', async () => {
    await fresh();
    await pick('拿');
    await pick('拿');
    await Kitan.saves.write('slot-1');
    const text = () => $('.m-log').textContent.replace(/\s+/g, '');
    same(text(), '錢0拿拿');
    await pick('走');
    await Kitan.saves.read('slot-1');
    await wait();
    same(text(), '錢0拿拿', '讀檔後：');
    same([E().S.錢, E().canBack, E().history().length], [2, true, 3]);
    E().back();
    await wait();
    same([E().S.錢, text()], [1, '錢0拿']);
    same($$('.m-choice').length, 2);
  });

  check('34 以前叫 Mise 時的存檔自動帶過來，只帶一次，舊的不刪', async () => {
    const [id, Saves] = ['改名檢查', Kitan.saves.constructor];
    const drop = (name) => new Promise((done) => Object.assign(indexedDB.deleteDatabase(name), { onsuccess: done, onerror: done, onblocked: done }));
    const clear = async () => {
      localStorage.removeItem(`kitan:moved:${id}`);
      for (const name of ['mise', 'kitan']) await drop(`${name}:${id}`);
    };
    const old = () => new Promise((done, fail) => {
      const request = indexedDB.open(`mise:${id}`, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('kv');
      request.onsuccess = () => done(request.result);
      request.onerror = () => fail(request.error);
    });
    const shelf = () => new Saves({ config: { id } }).ready;
    await clear();
    // 沒有舊的：不能憑空建一個出來
    same([(await shelf()).kind, await (await shelf()).keys()], ['indexeddb', []]);
    yes(!(await indexedDB.databases()).some(({ name }) => name === `mise:${id}`), '建了一個空的舊存檔庫');
    localStorage.removeItem(`kitan:moved:${id}`);
    const db = await old();
    await new Promise((done) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ turn: 7 }, 'slot-1');
      tx.oncomplete = done;
    });
    const now = await shelf();
    same([await now.keys(), await now.get('slot-1')], [['slot-1'], { turn: 7 }], '帶過來：');
    same(await new Promise((done) => (db.transaction('kv').objectStore('kv').count().onsuccess = (event) => done(event.target.result))), 1, '舊的還在：');
    await now.delete('slot-1');
    same(await (await shelf()).keys(), [], '刪光之後不會跑回來：');
    db.close();
    same([Mise.engine === Kitan.engine, Mise.saves === Kitan.saves], [true, true]);
    await clear();
  });
}
