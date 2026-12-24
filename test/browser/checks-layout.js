/** 路線圖第 5、6 項：版面、主題、樣式與程式的掛勾。接在 checks.js 後面載入。 */
{
  const { wait, $, $$, same, yes, pick, go, fresh, loaded } = globalThis.checkTools;
  const check = globalThis.addCheck;

  // ---- 5. 整頁版面自己寫，玩到一半能換 ----

  const inside = (selector) => $('.m-app').shadowRoot.querySelector(selector);
  const LAYOUTS = { 開打: '戰鬥', 直的: '直式', 還原: 'default' };

  /** 直接改狀態換版面，不走一個回合，文字才不會多一段。 */
  const layout = async (name) => {
    Kitan.engine.act(() => {
      Kitan.engine.S._layout = name === 'default' ? null : name;
    });
    await wait(60);
    same($('.m-app').dataset.layout, name);
  };
  /** 照玩家的方式換：按選項，跑 @layout。 */
  const pickLayout = async (name) => {
    await go('長文');
    await pick(Object.keys(LAYOUTS).find((label) => LAYOUTS[label] === name));
  };

  check('5 三種版面來回切，面板不重建：打到一半的字、焦點、iframe、畫布、捲動都還在', async () => {
    await fresh();
    await go('長文');
    const { mounts } = seen;
    const input = $('#打字');
    input.value = '打到一半';
    input.focus();
    input.setSelectionRange(1, 2);
    $('#清單').scrollTop = 123;
    for (let i = 0; i < 50 && !seen.frames; i++) await wait(20);
    const { frames } = seen;
    const canvas = $('[data-panel="機器"] canvas');
    for (const name of ['戰鬥', '直式', 'default', '戰鬥', 'default']) {
      await layout(name);
      same([document.activeElement.id, input.value, input.selectionStart, input.selectionEnd], ['打字', '打到一半', 1, 2], `${name} 輸入框：`);
      same($('#清單').scrollTop, 123, `${name} 清單捲動：`);
      same([...canvas.getContext('2d').getImageData(4, 4, 1, 1).data], [0, 0, 0, 255], `${name} 畫布：`);
      yes(input.getBoundingClientRect().width > 0, `${name} 看不到面板`);
    }
    await wait(150);
    same([seen.mounts, seen.frames], [mounts, frames], '重建次數：');
    input.blur();
  });

  const scroller = (node) => {
    let at = node;
    while (at && !(at.scrollHeight > at.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(at).overflowY))) {
      at = at.assignedSlot ?? at.parentElement ?? at.getRootNode().host;
    }
    return at ?? document.scrollingElement;
  };
  const topOf = (at) => (at === document.scrollingElement ? 0 : at.getBoundingClientRect().top);

  check('5 換版面時停在同一行，來回切也不會越跑越遠', async () => {
    await fresh();
    await go('長文');
    await wait(600); // 等捲到新段落的動畫停下來
    const line = $('#行30');
    const first = scroller(line);
    first.scrollTo({ top: first.scrollTop + line.getBoundingClientRect().top - topOf(first) - 10, behavior: 'instant' });
    await wait();
    const start = first.scrollTop;
    for (let i = 0; i < 3; i++) {
      for (const name of ['戰鬥', '直式', 'default']) {
        await layout(name);
        const top = topOf(scroller(line));
        const reading = $$('.m-log p').find((node) => node.getBoundingClientRect().bottom > top + 1);
        yes(['行29', '行30'].includes(reading.id), `${name}：停在 ${reading.id}，應該在第 30 行附近`);
      }
    }
    yes(Math.abs(scroller(line).scrollTop - start) <= 1, `來回三趟之後從 ${start} 變成 ${scroller(line).scrollTop}`);
  });

  check('5 換版面不會重播動畫：播完的停在最後，播到一半的接著播', async () => {
    await fresh();
    await go('淡');
    const entry = $('.m-entry');
    await wait(480);
    const slow = entry.querySelector('p');
    slow.style.animation = '4s linear gone';
    await wait(300);
    await layout('戰鬥');
    const [entrance] = entry.getAnimations();
    same([entrance.animationName, entrance.playState], ['m-in', 'finished']);
    const [half] = slow.getAnimations();
    yes(half.playState === 'running' && half.currentTime > 250, `播到一半的回到 ${half.currentTime}`);
    slow.style.animation = '';
  });

  check('5 版面裡的數值、按鈕、連結、圖片都會動', async () => {
    await fresh();
    await pickLayout('戰鬥');
    const read = () => [inside('b').textContent, inside('progress').value, inside('progress').max, inside('i').textContent];
    same(read(), ['12', 12, 20, '長文']);
    const button = (text) => [...$('.m-app').shadowRoot.querySelectorAll('button')].find((node) => node.textContent === text);
    yes(!$$('.m-choice').some((node) => node.textContent.includes('喝水')), '「喝水」在版面上，選項區不該再列一次');
    button('喝水').click();
    await wait();
    same(read().slice(0, 2), ['13', 13]);
    button('回上一步').click();
    await wait();
    same(read()[0], '12');
    same(await loaded(inside('#版面圖')), 8);
    button('存檔').click();
    await wait(80);
    yes($('dialog[open]')?.getBoundingClientRect().width > 100, '存檔視窗沒有出現');
    $('dialog[open]').close();
    button('去二').click();
    await wait();
    same([read()[3], button('去二').disabled], ['二', true]);
    button('重來').click();
    await wait();
    same(Kitan.engine.S._passage, '二', '第一下只問：');
    button('確定重新開始').click();
    await wait(60);
    same([Kitan.engine.S._passage, $('.m-app').dataset.layout], ['影音', 'default']);
  });

  check('5 回上一步、讀檔會跟著回到當時的版面', async () => {
    await fresh();
    await pickLayout('戰鬥');
    same($('.m-app').dataset.layout, '戰鬥');
    const file = Kitan.saves.export();
    Kitan.engine.back();
    await wait();
    same($('.m-app').dataset.layout, 'default');
    Kitan.saves.import(file);
    await wait();
    same($('.m-app').dataset.layout, '戰鬥');
    await fresh();
    same($('.m-app').dataset.layout, 'default');
  });

  check('5 任何版面都看得到錯誤通知', async () => {
    await fresh();
    await go('長文');
    for (const name of ['戰鬥', '直式', 'default']) {
      await layout(name);
      Kitan.engine.fault(new Error(`測試 ${name}`), '測試');
      await wait();
      const notice = $$('.m-notice').at(-1);
      yes(notice, `${name} 沒有通知`);
      yes(!notice.textContent.includes('測試'), '正式版不該把內部的訊息給玩家看');
      const { x, y, width, height } = notice.getBoundingClientRect();
      yes(width > 50 && document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.m-notice'), `${name} 看不到通知`);
      notice.click();
    }
  });

  // ---- 6. 樣式和程式的掛勾 ----

  const style = (node, name) => getComputedStyle(node).getPropertyValue(name).trim();

  check('6 只用 CSS 就能讓夜晚段落變暗，骨架和面板都認得', async () => {
    await fresh();
    const day = style($('.m-app'), 'background-color');
    await pickLayout('戰鬥');
    const { passage, tags, phase } = $('.m-app').dataset;
    same([passage, tags, phase], ['長文', '夜', '白天']);
    same(style($('.m-app'), 'background-color'), 'rgb(5, 8, 12)');
    same(style(document.body, 'background-color'), 'rgb(5, 8, 12)', '頁面底色：');
    same(style(inside('header'), 'color'), 'rgb(1, 2, 3)', '骨架裡的選擇器：');
    same(style($('.m-choice'), 'color'), 'rgb(4, 5, 6)', '面板裡的選擇器：');
    const header = inside('header');
    same([style(header, 'font-style'), style(header, 'letter-spacing'), style(header, 'text-decoration-line'), style(header, 'text-transform')], ['italic', '3px', 'underline', 'none'], 'body、html、:is()、:not() 開頭的：');
    await fresh();
    same(style($('.m-app'), 'background-color'), day);
  });

  check('6 @theme 換顏色；作者自己定的顏色不會被蓋掉；回上一步會換回來', async () => {
    await fresh();
    await go('長文');
    const colors = () => ['--m-text', '--m-calm', 'color-scheme'].map((name) => style($('.m-log'), name));
    const dark = colors();
    same(dark.slice(1), ['#123456', 'dark']);
    await pick('白天');
    same(colors(), ['#17191c', '#123456', 'light']);
    await pick('紙');
    same([$('.m-app').dataset.theme, style($('.m-app'), 'color-scheme')], ['紙', 'dark']);
    Kitan.engine.back();
    await wait();
    same(colors()[2], 'light');
    await fresh();
    same(colors(), dark);
  });

  check('6 render 每段只來一次，讀檔後也會來，離開時收得乾淨', async () => {
    await fresh();
    seen.renders.length = 0;
    await go('長文');
    same(seen.renders, ['長文']);
    Kitan.engine.act(() => {
      Kitan.engine.S.數 += 1;
    });
    await wait();
    same(seen.renders, ['長文'], '數值變了：');
    const { cleanups } = seen;
    Kitan.saves.import(Kitan.saves.export());
    await wait();
    same([seen.renders, seen.cleanups - cleanups], [['長文', '長文'], 1], '讀檔後：');
    same($$('.m-entry').map((node) => node.dataset.done), ['1']);
  });

  check('6 連結分得出去過、站外、斷掉', async () => {
    await fresh();
    await go('長文');
    const link = (text) => $$('.m-link').find((node) => node.textContent === text);
    same(['去二', '影音', '站外', '沒有'].map((text) => link(text).className.replace('m-link', '').trim()), ['', 'is-visited', 'is-external', 'is-broken']);
    same([link('站外').href, link('站外').target, link('站外').rel], ['https://example.com/', '_blank', 'noopener noreferrer']);
    same(style(link('影音'), 'opacity'), '0.6');
  });

  check('6 離場動畫用 CSS 指定；沒寫就馬上收掉', async () => {
    await fresh();
    await go('長文');
    same($$('.m-entry').length, 1, '沒寫離場動畫：');
    await go('淡');
    await wait(450); // 等進場動畫播完
    const old = $('.m-entry');
    await go('二');
    yes(old.isConnected && old.classList.contains('is-leaving') && old.inert, '應該還在播離場動畫');
    await wait(350);
    yes(!old.isConnected, '播完要收掉');
    same($$('.m-entry').length, 1);
  });
}
