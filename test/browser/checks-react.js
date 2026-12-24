/** React 元件接進面板、內文、視窗、設定、選項群組。用 react/ 這個小遊戲跑。 */
{
  const { wait, $, $$, same, yes, go, fresh } = globalThis.checkTools;
  const check = (name, run) => globalThis.addCheck(name, run, { game: 'kitan-react-checks' });
  const S = () => Kitan.engine.S;
  const inText = (selector) => $(`.m-log ${selector}`);
  const gear = () => $('[data-panel="choices"] .清單');

  check('React 掛上當下就畫好；@mount 的設定和固定的 props 都收得到', async () => {
    await fresh();
    Kitan.engine.go('頭');
    Kitan.engine.store.flush();
    const last = $$('.m-log .計數').at(-1);
    same([last.querySelector('b').textContent, last.dataset.extra, last.querySelector('output').textContent], ['內文', '固定值', '0']);
    same(inText('.大寫').textContent, 'ABC', '文字特效：');
  });

  check('React 狀態變了就重畫，連清單裡面的欄位也算；無關的不重畫', async () => {
    await fresh();
    S().包[0].數 = 5;
    S().次 = 3;
    await wait();
    same([inText('.名單').textContent, inText('output').textContent, $('[data-panel="計數板"] output').textContent], ['繩×5', '3', '3']);
    const { 畫 } = globalThis.seen;
    S().無關 = 9;
    await wait();
    same(globalThis.seen.畫, 畫, '重畫次數：');
  });

  check('React 按鈕用 E.act 改狀態，能退回上一步，元件自己的狀態還在', async () => {
    await fresh();
    const board = $('[data-panel="計數板"]');
    const own = Number(board.querySelector('.自己').textContent);
    board.querySelector('.自己').click();
    await wait();
    board.querySelector('.加').click();
    await wait();
    same([S().次, board.querySelector('output').textContent], [1, '1']);
    Kitan.engine.back();
    await wait();
    same([S().次, board.querySelector('output').textContent, board.querySelector('.自己').textContent], [0, '0', String(own + 1)]);
  });

  check('React 離開、讀檔、回上一步都會收乾淨，不會越積越多', async () => {
    await fresh();
    await Kitan.saves.write('slot-1');
    for (let i = 0; i < 5; i++) {
      await go('尾');
      await go('頭');
      await Kitan.saves.read('slot-1');
      await wait();
    }
    await wait(700);
    const live = globalThis.seen.掛 - globalThis.seen.收;
    same(live, $$('.計數').length, '還活著的元件：');
  });

  check('React 元件壞掉只影響自己，遊戲照走', async () => {
    await fresh();
    await go('壞');
    yes(inText('.好的'), '一開始是好的');
    const error = console.error;
    console.error = () => {};
    S().次 = 1;
    await wait(120);
    console.error = error;
    yes(!inText('.好的') && $('.m-toast, .m-notice'), '壞掉要收掉並通知');
    await go('頭');
    yes(inText('.計數'), '後面的元件照常');
  });

  check('controls：設定的控制項可以整個換掉，沒換的照原本', async () => {
    await fresh();
    Kitan.settings.reset();
    Kitan.engine.open('settings');
    await wait();
    const row = (id) => $(`dialog[open] .m-field[data-setting="${id}"]`);
    const lamp = row('燈').querySelector('[role=switch]');
    same([lamp.getAttribute('aria-checked'), row('等級').textContent], ['false', '等級＝5／5']);
    lamp.click();
    await wait();
    same([Kitan.settings.get('燈'), lamp.getAttribute('aria-checked')], ['亮', 'true']);
    Kitan.settings.set('等級', 2);
    Kitan.settings.set('燈', '暗');
    await wait();
    same([row('等級').textContent, lamp.getAttribute('aria-checked')], ['等級＝2／5', 'false']);
    yes($('dialog[open] select'), '難度還是原本的下拉選單');
    yes(row('motion').querySelector('[role=switch]'), '內建的開關也換了');
    $('dialog[open]').close();
    await wait();
  });

  check('遊戲裡關掉動態效果，套件問瀏覽器時也得到同樣的答案', async () => {
    await fresh();
    Kitan.settings.set('motion', 'full');
    await wait();
    same([inText('.靜').textContent, matchMedia('(prefers-reduced-motion: no-preference)').matches], ['false', true]);
    let heard = 0;
    const query = matchMedia('(prefers-reduced-motion)');
    const listen = () => heard++;
    query.addListener(listen);
    query.onchange = listen;
    Kitan.settings.set('motion', 'off');
    await wait();
    same([inText('.靜').textContent, query.matches, heard], ['true', true, 2]);
    query.removeListener(listen);
    query.onchange = null;
    same(matchMedia('(min-width: 1px)').matches, true, '別的問題照舊：');
    Kitan.settings.reset();
    await wait();
  });

  check('groups.mount：整組選項交給元件，選完不重掛，焦點和數字鍵都還在', async () => {
    await fresh();
    const { born } = gear().dataset;
    same([gear().dataset.name, $$('[data-panel="choices"] .m-choice').length], ['裝備', 2]);
    const [first, second] = gear().querySelectorAll('button');
    same([first.textContent, first.dataset.key, second.disabled, second.title], ['拿走燈', '1', true, '太重了']);
    first.focus();
    first.click();
    await wait();
    same([S().包.length, gear().dataset.born === born, gear().querySelector('button').textContent, document.activeElement === gear().querySelector('button')], [2, true, '放下燈', true]);
    document.activeElement.blur();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    await wait();
    same(S().包.length, 1, '數字鍵：');
    Kitan.engine.back();
    await wait();
    same([S().包.length, gear().querySelector('button').textContent], [2, '放下燈'], '回上一步：');
  });

  check('groups.mount 出錯時改用一般的選項，玩家不會卡住', async () => {
    await fresh();
    const error = console.error;
    console.error = () => {};
    await go('尾');
    await wait(120);
    console.error = error;
    same($$('[data-panel="choices"] .m-choice').map((one) => one.textContent.replace(/^\d/, '').trim()), ['壞一', '壞二']);
    $$('[data-panel="choices"] .m-choice')[0].click();
    await wait();
    same(S().次, 10);
  });

  check('groups.mount 在視窗裡也能用', async () => {
    await fresh();
    await go('開窗');
    await wait();
    $('dialog[open] .清單 button').click();
    await wait();
    same(S().次, 7);
    Kitan.engine.close?.(true);
    await wait();
  });
}
