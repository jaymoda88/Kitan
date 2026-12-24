/** UI preset。用 presets/ 這個小遊戲跑，每一種畫面都換過一輪。 */
{
  const { wait, $, same, yes, fresh } = globalThis.checkTools;
  const PLAIN = ['簡潔', '三欄', '側欄', '視覺小說', '手機', '書頁'];
  const HALF = ['三欄改', '側欄改', '小說改', '手機改', '書頁改'];
  const narrow = innerWidth < 1024;
  const check = (name, run, small = false) => small === narrow && globalThis.addCheck(name, async () => {
    await fresh();
    await run(Kitan.engine);
  }, { game: 'demo-presets' });
  const use = async (name) => {
    const E = Kitan.engine;
    E.act(() => E.directives.get('layout').call(E, null, [name], {}));
    await wait(60);
  };
  const shadow = () => $('.m-app').shadowRoot;
  const zone = (name) => shadow().querySelector(`[data-zone="${name}"]`);
  const box = (node) => node.getBoundingClientRect();
  const seen = (node) => box(node).width > 0 && box(node).height > 0;
  const panel = (id) => $(`.m-app > [data-panel="${id}"]`);

  check('preset 每一種畫面都看得到文字和選項，沒有橫向捲軸，面板不重做', async (E) => {
    const log = panel('log');
    log.dataset.記號 = '同一個';
    for (const name of [...PLAIN, ...HALF]) {
      await use(name);
      yes(seen(panel('log')) && seen(panel('choices')), `${name}：文字或選項不見了`);
      yes(seen(panel('換畫面')), `${name}：作者的面板不見了`);
      yes(document.documentElement.scrollWidth <= innerWidth, `${name}：橫向超出`);
      same(panel('log').dataset.記號, '同一個');
      same(E.warnings, []);
    }
  });

  check('preset 只換一半：沒寫到的照舊，關掉的空位讓給別塊', async () => {
    await use('小說改');
    yes(!zone('left'), '左邊關掉了還在');
    same([seen(panel('觀測簿')), panel('觀測簿').slot], [true, 'panel:觀測簿']);
    yes(seen(panel('actor')) && seen(panel('scene')), '沒換的不見了');
    await use('書頁');
    yes(!seen(panel('vitals')) && !seen(panel('actor')), '書頁不該有數值和立繪');
    yes(zone('right').hidden && box(zone('right')).width === 0, '空的那塊沒有收起來');
    await use('書頁改');
    yes(seen(panel('actor')) && box(panel('actor')).right <= box(panel('log')).left, '立繪沒有到左邊');
  });

  check('preset 背景鋪滿整頁，人物站在對話框上面', async () => {
    await use('視覺小說');
    const scene = box(panel('scene').querySelector('canvas'));
    same([Math.round(scene.width), Math.round(scene.height)], [innerWidth, innerHeight]);
    const actor = box(panel('actor').querySelector('canvas'));
    yes(Math.abs(actor.bottom - box(zone('bottom')).top) < 2, `人物底部 ${actor.bottom}，對話框頂端 ${box(zone('bottom')).top}`);
  });

  check('preset 視覺小說、手機：文字再多，選項都留在畫面裡，而且捲到最新一句', async (E) => {
    for (const name of ['視覺小說', '手機']) {
      await fresh();
      await use(name);
      for (const label of ['打開天窗', '拍一張', '喝口茶', '拍一張', '喝口茶']) {
        E.choose(E.menu().find((one) => one.label === label).id);
        await wait(30);
      }
      await wait(700);
      const last = [...panel('log').querySelectorAll('.m-entry')].at(-1);
      const frame = box((name === '手機' ? zone('center') : shadow().querySelector('.m-scroll')));
      yes(box(last).bottom <= frame.bottom + 2 && box(last).top >= frame.top - 2, `${name}：最新一句沒有在畫面裡`);
      for (const choice of panel('choices').querySelectorAll('.m-choice')) yes(box(choice).bottom <= innerHeight, `${name}：選項跑出畫面`);
    }
  });

  const small = (name, run) => check(name, run, true);

  small('preset 窄螢幕：每一種畫面都沒有橫向捲軸，選項都碰得到', async (E) => {
    for (const name of [...PLAIN, ...HALF]) {
      await use(name);
      yes(document.documentElement.scrollWidth <= innerWidth, `${name}：橫向超出`);
      for (const choice of panel('choices').querySelectorAll('.m-choice')) {
        choice.scrollIntoView({ block: 'center' });
        const { left, top, width, height } = box(choice);
        yes(choice.contains(document.elementFromPoint(left + width / 2, top + height / 2)), `${name}：「${choice.textContent}」被蓋住`);
        yes(height >= 44, `${name}：選項太矮，手指不好按`);
      }
    }
    same(E.warnings, []);
  });

  small('preset 窄螢幕：側欄變抽屜，按外面、按 Esc、換段落都會收', async (E) => {
    await use('側欄');
    const button = shadow().querySelector('[data-toggle]');
    yes(!seen(zone('left')), '一開始就蓋著文字');
    const open = async () => {
      button.click();
      await wait(40);
      yes(seen(zone('left')) && seen(panel('vitals')), '打不開');
    };
    await open();
    panel('觀測簿').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    yes(seen(zone('left')), '按抽屜裡面也收起來了');
    panel('log').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    yes(!seen(zone('left')), '按外面沒有收');
    await open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    yes(!seen(zone('left')), '按 Esc 沒有收');
    await open();
    E.go('露台');
    await wait(60);
    yes(!seen(zone('left')), '換段落沒有收');
  });

  small('preset 窄螢幕：視覺小說的數值不會蓋到人', async () => {
    await use('視覺小說');
    const actor = box(panel('actor').querySelector('canvas'));
    yes(box(panel('vitals')).right <= actor.left + actor.width * 0.3, `數值到 ${box(panel('vitals')).right}，人從 ${actor.left} 開始`);
  });

  check('preset 側欄能收起來，也能再打開', async () => {
    await use('側欄');
    const button = shadow().querySelector('[data-toggle]');
    const before = box(panel('log')).left;
    same([button.getAttribute('aria-expanded'), Boolean(button.ariaLabel)], ['true', true]);
    button.click();
    await wait(30);
    same([seen(zone('left')), button.getAttribute('aria-expanded'), box(panel('log')).left < before], [false, 'false', true]);
    yes(seen(button), '收起來之後找不到按鈕');
    button.click();
    await wait(30);
    same([seen(zone('left')), button.getAttribute('aria-expanded')], [true, 'true']);
  });

  check('preset 面板裡按一下就換畫面，算一步，能退回去', async (E) => {
    const press = (label) => [...panel('換畫面').querySelectorAll('button')].find((one) => one.textContent === label).click();
    press('手機');
    await wait(60);
    same($('.m-app').dataset.preset, '手機');
    press('只換一半');
    await wait(60);
    same([E.S._layout, $('.m-app').dataset.layout], ['手機改', '手機改']);
    E.back();
    await wait(60);
    same($('.m-app').dataset.layout, '手機');
  });

  check('preset 簡潔：文字在中間、三塊不重疊，數值變化不會擠到名字', async (E) => {
    await use('簡潔');
    const [left, center, right] = ['left', 'center', 'right'].map((name) => box(zone(name)));
    yes(left.right <= center.left + 1 && center.right <= right.left + 1, '三塊疊在一起');
    yes(center.width > left.width + right.width, '文字不是最大的一塊');
    yes(box(panel('actor')).bottom <= innerHeight + 1, '立繪超出畫面');
    E.act(() => { E.S.精神 = 10; });
    await wait(60);
    const row = panel('vitals').querySelector('.m-bar').closest('.m-vital');
    yes(row.classList.contains('is-low'), '低了要換樣子');
    yes(box(row.querySelector('dt')).right <= box(row.querySelector('dd').firstElementChild).left, '名字和數字疊在一起');
  });

  check('preset 簡潔（手機）：數值變化不會擠到名字，立繪不蓋住文字', async (E) => {
    await use('簡潔');
    E.act(() => { E.S.精神 = 10; });
    await wait(60);
    for (const row of panel('vitals').querySelectorAll('.m-vital')) {
      yes(box(row.querySelector('dt')).right <= box(row.querySelector('dd').firstElementChild).left + 1, `${row.textContent} 疊在一起`);
    }
    yes(box(panel('actor')).bottom <= box(zone('center')).top + 1, '立繪蓋到文字');
    yes(document.documentElement.scrollWidth <= innerWidth, '橫向超出');
  }, true);

  check('選項能用自己的 HTML：填進去、空的拿掉、照樣能按', async (E) => {
    E.config.choice = (item) => (item.label === '喝口茶' ? null : '<i>※</i><b data-part="label"></b><small data-part="hint"></small>');
    E.act(() => { E.S.精神 = 50; });
    await wait(60);
    const [own, plain] = ['打開天窗', '喝口茶'].map((name) => [...$('.m-choices').querySelectorAll('.m-choice')].find((one) => one.textContent.includes(name)));
    same([own.innerHTML, plain.querySelector('.m-label').textContent], ['<i>※</i><b data-part="label">打開天窗</b>', '喝口茶']);
    own.click();
    await wait(60);
    yes(E.S.開, '按了沒反應');
    delete E.config.choice;
  });

  check('離場和換版面會等動畫：wait 收得到，關掉動態就不等', async (E) => {
    let finish;
    const off = [E.on('leave', ({ wait: hold }) => hold(new Promise((done) => { finish = done; })))];
    E.choose(E.menu().find((one) => one.label === '去露台').id);
    await wait(80);
    yes(document.querySelector('.is-leaving') && finish, '沒有等就收掉了');
    finish();
    await wait(40);
    same(document.querySelectorAll('.is-leaving').length, 0);
    let open;
    off.push(E.on('layout:leave', ({ wait: hold }) => hold({ finished: new Promise((done) => { open = done; }) })));
    const before = $('.m-app').dataset.preset;
    await use('書頁');
    same([$('.m-app').dataset.preset, $('.m-app').inert], [before, true]);
    open();
    await wait(60);
    same([$('.m-app').dataset.preset, $('.m-app').inert], ['書頁', false]);
    E.settings.set('motion', 'off');
    await wait(40);
    await use('手機');
    same($('.m-app').dataset.preset, '手機');
    E.settings.set('motion', 'full');
    off.forEach((stop) => stop?.());
  });

  check('直排：新的一段會捲到看得見，滾輪往下是往後讀', async (E) => {
    await use('書頁');
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '[data-panel="log"] { writing-mode: vertical-rl; height: 300px; width: 260px; overflow: auto hidden; } ';
    const log = panel('log');
    for (const label of ['打開天窗', '拍一張', '喝口茶', '拍一張', '喝口茶', '拍一張']) {
      E.choose(E.menu().find((one) => one.label === label).id);
      await wait(60);
    }
    await wait(900);
    const last = box(log.lastElementChild);
    const outer = box(log);
    yes(last.right <= outer.right + 1 && last.right > outer.left, `最後一段在 ${last.left}～${last.right}，框是 ${outer.left}～${outer.right}`);
    const at = log.scrollLeft;
    log.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }));
    yes(log.scrollLeft > at, '往上滾沒有往回捲');
    style.remove();
  });
}
