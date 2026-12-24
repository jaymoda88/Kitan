/** 路線圖第 7 項：文件寫到的，瀏覽器裡真的有。接在 checks-layout.js 後面載入。 */
{
  const { wait, $, $$, same, yes, pick, go, fresh } = globalThis.checkTools;
  const check = globalThis.addCheck;

  check('7 面板能開存檔和設定視窗、改設定、跳通知、拿素材', async () => {
    await fresh();
    const { api } = seen;
    for (const [name, title] of [['saves', '存檔'], ['settings', '設定']]) {
      api.open[name]();
      await wait(80);
      same($('dialog[open] h2').textContent, title);
      $('dialog[open]').close();
      await wait();
    }
    const size = () => parseFloat(getComputedStyle($('.m-log')).fontSize);
    const before = size();
    let told = 0;
    api.on('settings', () => told++);
    api.settings.set('size', 1.2);
    await wait();
    same([Math.round((size() / before) * 10), told], [12, 1], '放大文字：');
    api.settings.set('size', 1);
    api.notify('你好');
    yes($$('.m-notice').some((node) => node.textContent === '你好'), '沒有跳通知');
    yes(api.asset('圖/紅.png').startsWith('data:image/png'), '素材網址不對');
    same([api.asset('沒有.png'), api.isCut()], ['沒有.png', false]);
  });

  check('7 子工具收掉後，它開的 effect、監聽、清理都結束', async () => {
    await fresh();
    const child = seen.api.child();
    const heard = [];
    child.effect(() => heard.push(child.S.數));
    child.on('自訂', () => heard.push('事件'));
    child.cleanup(() => heard.push('清理'));
    const change = async () => {
      Kitan.engine.act(() => (Kitan.engine.S.數 += 1));
      await wait();
      Kitan.engine.emit('自訂');
    };
    await change();
    same(heard, [1, 2, '事件']);
    child.dispose();
    yes(child.signal.aborted, 'signal 要觸發');
    await change();
    same(heard, [1, 2, '事件', '清理']);
  });

  check('7 文件寫到的 class 全部都在畫面上', async () => {
    await fresh();
    const found = new Set();
    const look = () => {
      for (const root of [document, $('.m-app').shadowRoot]) for (const name of DOC_CLASSES) if (root.querySelector(`.${CSS.escape(name)}`)) found.add(name);
    };
    look();
    await go('長文');
    look();
    await go('介面');
    look();
    await pick('出力');
    look();
    seen.api.open.saves();
    seen.api.notify('嗨');
    await wait(60);
    look();
    $('dialog[open]').close();
    // 劇本語法排出來的東西
    for (const passage of ['商店', '櫃台', '房間', '排版']) {
      await go(passage);
      look();
      if (passage !== '房間') continue;
      $('.m-reveal button').click();
      await wait();
      await pick('敲門');
      look();
    }
    await go('淡');
    await wait(450);
    Kitan.engine.go('二');
    await wait(60);
    look();
    yes(DOC_CLASSES.length > 25, '文件的表格讀不到');
    const elsewhere = ['m-field', 'm-note', 'm-tip', 'm-tooltip', 'm-passage', 'm-header', 'm-footer', 'm-past']; // 在 checks-ui.js 看
    same(DOC_CLASSES.filter((name) => !found.has(name) && !elsewhere.includes(name)), [], '找不到：');
  });

  check('7 工具列有回上一步、存檔、設定；回到開場就不能再退', async () => {
    await fresh();
    const buttons = () => $$('.m-tools .m-button').filter((node) => !node.hidden);
    same(buttons().map((node) => node.textContent), ['回上一步', '存檔', '設定']);
    same(buttons()[0].disabled, true);
    await go('二');
    buttons()[0].click();
    await wait();
    same([Kitan.engine.S._passage, buttons()[0].disabled], ['影音', true]);
  });

  check('7 新的一段有進場動畫', async () => {
    await fresh();
    Kitan.engine.go('二');
    await wait(20);
    same($('.m-entry:not(.is-leaving)').getAnimations().map((one) => one.animationName), ['m-in']);
  });

  check('7 離開的段落裡，連結變成不能按', async () => {
    await fresh();
    await go('介面');
    await go('續');
    same($$('.m-entry').map((node) => node.dataset.from), ['介面', '續']);
    same($('.m-entry .m-link').disabled, true);
    for (const id of ['點我', '點這', '區']) {
      const node = document.getElementById(id);
      same([node.getAttribute('aria-disabled'), node.hasAttribute('tabindex')], ['true', false], `${id}：`);
      node.click();
      node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await wait();
      same(Kitan.engine.S._passage, '續', `點 ${id}：`);
    }
  });

  check('7 版面的 @title、@place、@clock、@day 都印得出來', async () => {
    await fresh();
    await go('續');
    Kitan.engine.act(() => (Kitan.engine.S._layout = '直式'));
    await wait();
    const read = () => $('.m-app').shadowRoot.querySelector('h1').textContent;
    same(read(), '瀏覽器檢查／小屋／1／08:00');
    Kitan.engine.act(() => Kitan.engine.advance(16 * 60 + 5));
    await wait();
    same(read(), '瀏覽器檢查／小屋／2／00:05', '過了 16 小時 5 分：');
  });

  check('7 淺色主題下，角色名字太亮的會壓暗，本來就夠暗的不動', async () => {
    await fresh();
    await go('介面');
    const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const light = (color) => {
      ink.fillStyle = color;
      ink.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ink.getImageData(0, 0, 1, 1).data].map((one) => one / 255).map((one) => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const names = () => $$('.m-who').map((node) => light(getComputedStyle(node).color));
    const dark = names();
    Kitan.engine.act(() => {
      Kitan.engine.S._theme = 'light';
    });
    await wait();
    const now = names();
    const paper = light(getComputedStyle($('.m-app')).backgroundColor);
    const contrast = now.map((one) => (paper + 0.05) / (one + 0.05));
    if (CSS.supports('color', 'oklch(from red l c h)')) yes(contrast.every((one) => one > 4.5) && now[0] < dark[0], `對比只有 ${contrast.map((one) => one.toFixed(1))}`);
    yes(Math.abs(now[1] - dark[1]) < 0.01, `夠暗的顏色被改了：${dark[1]} → ${now[1]}`);
  });

  check('7 data-goto 放在任何標籤上都能點，也能用鍵盤', async () => {
    for (const id of ['點我', '點這', '區']) {
      await fresh();
      await go('介面');
      const node = document.getElementById(id);
      same([node.getAttribute('role'), node.tabIndex, node.getAttribute('aria-disabled')], ['link', 0, 'false'], `${id}：`);
      node.click();
      await wait();
      same(Kitan.engine.S._passage, '二', `點 ${id}：`);
      await fresh();
      await go('介面');
      document.getElementById(id).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await wait();
      same(Kitan.engine.S._passage, '二', `在 ${id} 上按 Enter：`);
    }
  });

  const devPanel = async () => {
    await fresh();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '`' }));
    const panel = $('.m-dev');
    yes(!panel.hidden, '按 ` 要打開');
    await wait();
    const row = (name) => panel.querySelector(`textarea[aria-label="${name}"]`);
    for (const name of Object.keys(Kitan.engine.S)) yes(row(name), `沒有列出 ${name}`);
    row('體力').value = '3';
    row('體力').dispatchEvent(new Event('change'));
    await wait();
    same([Kitan.engine.S.體力, $('.m-vital .m-value').textContent], [3, '3']);
    const jump = panel.querySelector('select');
    same(jump.options.length - 1, Kitan.engine.passages.size);
    jump.value = '二';
    jump.dispatchEvent(new Event('change'));
    await wait();
    same(Kitan.engine.S._passage, '二');
  };
  check('7 開發面板列出全部狀態，能直接改，也能跳到任何段落', devPanel, { dev: true });
}
