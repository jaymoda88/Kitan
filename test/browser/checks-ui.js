/** 路線圖第 16 到 19 項：面板、視窗、提示框、設定、換語言、除錯工具。用 ui/ 和 en/ 兩個小遊戲跑。 */
{
  const { wait, $, $$, same, yes, pick, go, fresh } = globalThis.checkTools;
  const check = (name, run, more = {}) => globalThis.addCheck(name, run, { game: 'kitan-ui-checks', ...more });
  const S = () => Kitan.engine.S;
  const text = (node) => node.textContent.replace(/\s+/g, ' ').trim();
  const windows = () => $$('dialog[open]');
  const top = () => windows().at(-1);
  const press = (label, root = document) => {
    const node = [...root.querySelectorAll('button')].find((one) => text(one.querySelector('.m-label') ?? one) === label);
    yes(node, `找不到按鈕「${label}」`);
    node.click();
    return wait();
  };
  const key = (name, target = document) => target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  const type = async (node, value) => {
    node.focus();
    node.value = value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();
  };

  // ---- 16. 用劇本寫側欄、頁首、頁尾 ----

  const bag = () => $('[data-panel="背包"]');

  check('16 [初始] 先跑完才畫面板，面板用得到裡面設的東西', async () => {
    same((globalThis.uiFaults ?? []).filter((where) => where.includes('背包')), []);
  });

  check('16 標 [面板:左] 的段落變成側欄，數值一變就更新', async () => {
    await fresh();
    yes(text(bag()).startsWith('背包（3／8）'), text(bag()));
    same(bag().slot, 'own:left');
    S().包包.push('水壺');
    await wait();
    yes(text(bag()).startsWith('背包（4／8）') && text(bag()).includes('水壺'), text(bag()));
  });

  check('16 面板裡的按鈕算一步，能退能存，不會多印字；焦點給下一個', async () => {
    await fresh();
    const { _turn: turn } = S();
    const entries = $$('.m-log > .m-entry').length;
    const drop = () => [...bag().querySelectorAll('.m-hole > button')];
    drop()[1].focus();
    drop()[1].click();
    await wait();
    same([S().包包, S()._turn - turn, $$('.m-log > .m-entry').length - entries], [['繩', '刀'], 1, 0]);
    same(document.activeElement, drop()[1]);
    Kitan.engine.back();
    await wait();
    same([S().包包, drop().length], [['繩', '燈', '刀'], 3]);
    await press('全部丟掉', bag());
    same(S().包包, []);
    yes(text($('.m-log')).includes('全部丟掉你把東西都倒進海裡。'), '有寫字的選項要印在文字區');
  });

  check('16 面板更新時，打到一半的字和焦點都還在', async () => {
    await fresh();
    const box = bag().querySelector('input');
    await type(box, '記得買');
    S().包包.pop();
    await wait();
    same([bag().querySelector('input') === box, box.value, document.activeElement === box, S().備註], [true, '記得買', true, '記得買']);
  });

  check('16 頁首、頁尾每一段都有，跟著數值更新', async () => {
    await fresh();
    const last = () => $$('.m-log > .m-entry').at(-1);
    same([text(last().querySelector('.m-header')), text(last().querySelector('.m-footer'))], ['第 1 步。10 元', '——完——']);
    same(document.title, '港口・二');
    await go('倉庫');
    same([text(last().querySelector('.m-header')), last().querySelectorAll('.m-footer').length], ['第 2 步。10 元', 1]);
    S().錢 = 7;
    await wait();
    same(text(last().querySelector('.m-header')), '第 2 步。7 元');
  });

  check('7 文件寫到的 class：面板、頁首、頁尾、提示框、設定', async () => {
    await fresh();
    $('.m-log .m-tip').focus();
    await wait();
    for (const name of ['m-tip', 'm-tooltip', 'm-passage', 'm-header', 'm-footer']) yes($(`.${name}`), `找不到 .${name}`);
    Kitan.engine.open('settings');
    await wait(120);
    for (const name of ['m-field', 'm-note']) yes(top().querySelector(`.${name}`), `找不到 .${name}`);
  });

  check('16 版面用 data-passage 指定位置；JS 用 api.passage 畫', async () => {
    await fresh();
    same($('[data-panel="備忘"]').slot, 'none');
    await pick('橫的');
    same($('[data-panel="備忘"]').slot, 'passage:備忘');
    yes(text($('[data-panel="備忘"]')).startsWith('錢剩 10。'), text($('[data-panel="備忘"]')));
    await press('撿錢', $('[data-panel="備忘"]'));
    same(text($('[data-panel="卡片"]')), '卡片金：11');
    const frame = $('.m-app').shadowRoot;
    const [back, forward] = ['back', 'forward'].map((id) => frame.querySelector(`[data-action="${id}"]`));
    same([back.disabled, forward.disabled], [false, true]);
    back.click();
    await wait();
    same([S().錢, forward.disabled], [10, false]);
    forward.click();
    await wait();
    same([S().錢, forward.disabled], [11, true]);
    frame.querySelector('[data-goto]').click();
    await wait();
    same(text(top().querySelector('h2')), '地圖');
  });

  // ---- 17. 視窗、提示框、設定 ----

  check('17 @dialog：視窗裡能放按鈕和輸入框，按選項算一步，結果寫在視窗裡', async () => {
    await fresh();
    await pick('攤開地圖');
    same([text(top().querySelector('h2')), top().classList.contains('寬'), S()._dialogs.length], ['港區', true, 1]);
    const { _turn: turn } = S();
    await type(top().querySelector('input'), '阿海');
    await press('翻面', top());
    await press('翻面', top());
    await press('買票', top());
    same([S().署名, S()._turn - turn, S().錢], ['阿海', 3, 8]);
    yes(/翻了 1 次。.*翻了 2 次。.*買好了。/.test(text(top())), text(top()));
    yes(!text($('[data-panel="log"]')).includes('買好了'), '不該寫到後面的文字區');
    yes(text(top()).includes('你有 8 元'), '視窗裡的數值要更新');
    Kitan.engine.back();
    await wait();
    same([S().錢, windows().length], [10, 1]);
    yes(!text(top()).includes('買好了'), '回上一步，視窗裡的字也要退');
  });

  check('17 視窗：跳段落自動關閉；Esc 關掉後焦點回到原處；存讀檔後還開著', async () => {
    await fresh();
    const from = [...$('[data-panel="choices"]').querySelectorAll('button')].find((node) => text(node).includes('攤開地圖'));
    from.focus();
    from.click();
    await wait();
    const save = Kitan.saves.export();
    yes(top().contains(document.activeElement), '焦點要在視窗裡');
    top().dispatchEvent(new Event('cancel', { cancelable: true }));
    await wait();
    same([windows().length, S()._dialogs.length, text(document.activeElement).includes('攤開地圖')], [0, 0, true]);
    Kitan.saves.import(save);
    await wait();
    same([windows().length, text(top().querySelector('h2'))], [1, '港區']);
    await press('去倉庫', top());
    same([windows().length, S()._passage], [0, '倉庫']);
    Kitan.engine.back();
    await wait();
    same([windows().length, S()._passage], [1, '碼頭']);
    await press('收起來', top());
    same(windows().length, 0);
  });

  check('17 視窗可以疊，可以帶參數；close=false 的關不掉；數字鍵只給最上面那個', async () => {
    await fresh();
    await press('看地圖', $('.m-log'));
    await press('看物品', top());
    same([windows().length, text(top().querySelector('h2')), text(top().querySelector('.m-log'))], [2, '物品卡', '羅盤，9 元。']);
    await press('關閉', top());
    same(windows().length, 1);
    key('1');
    await wait();
    same(S().錢, 8, '第一個選項是買票：');
    await press('關閉', top());
    await pick('簽約');
    same([windows().length, [...top().querySelectorAll('button')].map((node) => text(node))], [1, ['1簽']]);
    top().dispatchEvent(new Event('cancel', { cancelable: true }));
    await wait();
    same(windows().length, 1, 'close=false 按 Esc：');
    await press('簽', top());
    same([windows().length, S().簽了], [0, true]);
  });

  check('17 用程式畫的視窗：game.js 的 dialogs 和 api.dialog；換段落就關', async () => {
    await fresh();
    await pick('看圖集');
    same([text(top().querySelector('h2')), text($('#圖')), top().classList.contains('圖')], ['地圖集', '東邊', true]);
    same(document.activeElement, top(), '焦點放在視窗上，不塞進第一個按鈕：');
    await press('收起來', top());
    same(windows().length, 0);
    const close = panelApi.dialog({ title: '臨時', mount: (el, { props }) => void (el.textContent = props.字) }, { 字: '哈囉' });
    same(text(top().querySelector('.m-dialog-body')), '哈囉');
    close();
    panelApi.dialog('地圖集');
    await go('倉庫');
    same(windows().length, 0);
    panelApi.dialog('物品卡', { 名: '燈', 價: 3, title: '看看' });
    await wait();
    same([text(top().querySelector('h2')), text(top().querySelector('.m-log'))], ['看看', '燈，3 元。']);
  });

  check('17 視窗打開和關掉都會通知，段落做的和程式畫的一樣', async () => {
    await fresh();
    const said = [];
    const off = [Kitan.engine.on('dialog:open', ({ name, el }) => said.push(`開${name}${el.isConnected}`)), Kitan.engine.on('dialog:close', ({ name }) => said.push(`關${name}`))];
    await pick('攤開地圖');
    await press('關閉', top());
    await pick('看圖集');
    await press('關閉', top());
    off.forEach((stop) => stop());
    same(said, ['開地圖true', '關地圖', '開地圖集true', '關地圖集']);
  });

  check('17 全螢幕：設定、版面按鈕、玩家自己按 Esc 離開都對得起來；瀏覽器不肯就彈回來', async () => {
    await fresh();
    const page = document.documentElement;
    let now = null; // 沒有人真的按，瀏覽器不會答應，所以換成假的
    let allow = true;
    const change = (to) => {
      if (to && !allow) return Promise.reject(new TypeError('不准'));
      now = to;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    const own = [[document, 'fullscreenElement', { get: () => now }], [page, 'requestFullscreen', { value: () => change(page) }], [document, 'exitFullscreen', { value: () => change(null) }]];
    for (const [target, name, how] of own) Object.defineProperty(target, name, { configurable: true, ...how });
    const { settings } = Kitan;
    const said = [];
    const off = Kitan.engine.on('settings', ({ key: name, value }) => name === 'fullscreen' && said.push(value));
    settings.set('fullscreen', true);
    same([now === page, settings.get('fullscreen')], [true, true]);
    change(null); // 按 Esc
    same(settings.get('fullscreen'), false);
    settings.set('fullscreen', true);
    settings.set('fullscreen', false);
    same([now, said], [null, [true, false, true, false]]);
    await pick('橫的');
    const button = $('.m-app').shadowRoot.querySelector('[data-action="fullscreen"]');
    button.click();
    same(now === page, true);
    button.click();
    same(now, null);
    allow = false;
    settings.set('fullscreen', true);
    await wait();
    same([now, settings.get('fullscreen')], [null, false]);
    off();
    for (const [target, name] of own) delete target[name];
  });

  check('5 data-toggle：用什麼方法藏都認得（這裡是移到畫面外），按鈕自己有字就不改說明', async () => {
    await fresh();
    await pick('橫的');
    const root = $('.m-app').shadowRoot;
    const [button, zone] = [root.querySelector('#抽屜鈕'), root.querySelector('.抽屜')];
    same([button.ariaLabel, button.title, button.getAttribute('aria-expanded')], [null, '', 'false']);
    button.click();
    await wait(300);
    same([zone.dataset.open, button.getAttribute('aria-expanded'), Math.round(zone.getBoundingClientRect().left)], ['yes', 'true', 0]);
    key('Escape');
    await wait(300);
    same([zone.dataset.open, button.getAttribute('aria-expanded'), zone.getBoundingClientRect().right <= 0], ['no', 'false', true]);
  });

  check('17 打開視窗看看又關掉，不用多按一次「回上一步」；視窗裡改過東西就要', async () => {
    await fresh();
    const { engine: E } = Kitan;
    const before = E.store.steps;
    E.open('地圖');
    await wait();
    same([windows().length, E.store.steps], [1, before + 1]);
    top().querySelector('header button').click();
    await wait();
    same([windows().length, E.store.steps], [0, before]);
  });

  check('17 {#log}：視窗裡看得到之前的文字，只能看不能按，數值照當時的', async () => {
    const { config } = Kitan.engine;
    const { flow } = config;
    config.flow = 'log';
    try {
      await fresh();
      const before = text($('.m-log .m-entry'));
      await pick('攤開地圖');
      Kitan.engine.close(true);
      Kitan.engine.open('紀錄');
      await wait();
      const past = top().querySelector('.m-past');
      yes(past.inert && text(past).includes(before.slice(0, 6)), text(past));
      same([past.querySelectorAll('section').length, past.querySelectorAll('button.m-inline').length], [Kitan.engine.S._log.length, 0]);
    } finally {
      config.flow = flow;
      Kitan.engine.close(true);
    }
  });

  check('17 視窗自己的計時會走，後面那一段的不會', async () => {
    await fresh();
    await pick('開燈');
    await wait(400);
    yes(S().數 > 2, `沒有動：${S().數}`);
    panelApi.open.settings();
    const { 數: now } = S();
    await wait(200);
    same(S().數, now, '上面蓋著設定時：');
    await press('關閉', top());
  });

  const tip = () => $('.m-tooltip');

  check('17 提示框：滑過、Tab、手指點都會出現，內容跟著數值；Esc 只收提示框', async () => {
    await fresh();
    const [one, two] = $$('.m-log .m-tip');
    const over = (node, name, to) => node.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerType: 'mouse', relatedTarget: to ?? null }));
    over(one, 'pointerover');
    await wait();
    same([text(tip()), one.getAttribute('aria-describedby')], ['三年前的鑰匙，現在值 10 元。', tip().id]);
    S().錢 = 4;
    await wait();
    same(text(tip()), '三年前的鑰匙，現在值 4 元。');
    const box = tip().getBoundingClientRect();
    yes(box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight, '跑到畫面外了');
    // 移到小框上不會收，才讀得完、選得到裡面的字
    over(one, 'pointerout', tip());
    over(tip(), 'pointerover');
    await wait(200);
    yes(tip(), '滑到小框上就不見了');
    over(tip(), 'pointerout', document.body);
    await wait(200);
    same(tip(), null);
    two.focus();
    await wait();
    same(text(tip()), '很舊的門，要 10 元');
    key('Escape', two);
    same(tip(), null);
    // 手指點：沒有 hover，先按下再點
    one.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    one.click();
    yes(tip(), '手指點了沒有出現');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    same(tip(), null, '點別的地方：');
    for (const shown of [true, false]) {
      one.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
      one.click();
      same(Boolean(tip()), shown, '同一個再點一次：');
    }
  });

  check('審查：shadow: true 的面板裡，提示框叫得出來，焦點認得到', async () => {
    await fresh();
    const { shadowRoot } = $$('[data-panel="影子"] *').find((node) => node.shadowRoot);
    const anchor = shadowRoot.querySelector('.m-tip');
    anchor.focus();
    await wait();
    same([text(tip()), anchor.getAttribute('aria-description')], ['裡面的說明', '裡面的說明']);
    key('Escape');
    const buttons = () => [...shadowRoot.querySelectorAll('.m-hole > button')];
    buttons()[0].focus();
    buttons()[0].click();
    await wait();
    same([S().錢, shadowRoot.activeElement === buttons()[0]], [11, true]);
  });

  check('審查：面板重畫時，上一次的 render 收尾會先跑', async () => {
    await fresh();
    let [drawn, cleaned] = [0, 0];
    const off = Kitan.engine.on('render', ({ passage, cleanup }) => {
      if (passage !== '影子') return;
      drawn++;
      cleanup(() => cleaned++);
    });
    for (let i = 0; i < 4; i++) {
      S().錢 += 1;
      await wait();
    }
    off();
    same([drawn, cleaned], [4, 3]);
  });

  check('審查：連續模式走回同一段，舊的按鈕、連結、輸入框都不能按', async () => {
    const { config } = Kitan.engine;
    const { flow } = config;
    config.flow = 'log';
    try {
      await fresh();
      await go('舊帳');
      await go('倉庫');
      await go('舊帳');
      const seen = $$('.m-log > .m-entry[data-from="舊帳"]').map((one) => [one.querySelectorAll('.m-hole > button').length, one.querySelector('input').disabled, one.querySelector('.m-link').disabled]);
      same(seen, [[0, true, true], [1, false, false]]);
    } finally {
      config.flow = flow;
      await fresh();
    }
  });

  check('審查：自己寫一段 settings，就換掉內建的；不算一步，@close 關得掉', async () => {
    await fresh();
    const E = Kitan.engine;
    E.passages.set('settings', E.passage('換掉的設定')); // 跟寫一段 :: settings 一樣
    try {
      const turn = S()._turn;
      panelApi.open.settings();
      await wait();
      yes(text(top()).includes('我的設定，10 元。') && setting('難度'), text(top()));
      same([text(top().querySelector('h2')), S()._turn, S()._dialogs.length], ['設定', turn, 0]);
      S().錢 = 6;
      await wait();
      yes(text(top()).includes('6 元'), '數值沒有跟著更新');
      await press('好了', top());
      same([windows().length, S()._turn], [0, turn]);
    } finally {
      E.passages.delete('settings');
    }
  });

  check('審查：存檔、刪除之後，焦點還在同一格', async () => {
    await fresh();
    await Kitan.saves.remove('slot-3');
    panelApi.open.saves();
    await wait(150);
    const row = () => top().querySelector('[data-slot="slot-3"]');
    const button = (label) => [...row().querySelectorAll('button')].find((one) => text(one) === label);
    button('存在這裡').focus();
    button('存在這裡').click();
    await wait(200);
    same(text(document.activeElement), '覆蓋');
    button('刪除').focus();
    button('刪除').click();
    button('確定刪除').click();
    await wait(200);
    same([text(document.activeElement), row().contains(document.activeElement)], ['存在這裡', true]);
    await press('關閉', top());
  });

  check('審查：沒有 Popover 的舊瀏覽器，通知和提示框照樣出得來', async () => {
    await fresh();
    const { showPopover } = HTMLElement.prototype;
    HTMLElement.prototype.showPopover = undefined;
    try {
      panelApi.open.saves();
      await wait(100);
      panelApi.notify('嗨');
      yes(text(top()).includes('嗨'), '通知被視窗蓋住了');
      await press('關閉', top());
      $('.m-log .m-tip').focus();
      yes(tip(), '提示框沒有出現');
      key('Escape');
      panelApi.notify('又見面');
      yes($('.m-notices').isConnected, '通知跟著視窗一起不見了');
    } finally {
      HTMLElement.prototype.showPopover = showPopover;
    }
  });

  const setting = (label) => [...top().querySelectorAll('.m-field')].find((node) => text(node).startsWith(label));

  check('17 自己的設定：清單、開關、拉桿都出現在設定視窗，改了就通知，劇本讀得到', async () => {
    Kitan.settings.reset();
    await fresh();
    same(heard[0], '一開始普通');
    panelApi.open.settings();
    await wait();
    const list = setting('難度').querySelector('select');
    same([[...list.options].map((one) => one.text), list.value], [['輕鬆', '普通', '困難'], '普通']);
    list.value = '輕鬆';
    list.dispatchEvent(new Event('change', { bubbles: true }));
    setting('血腥描寫').querySelector('input').click();
    const slide = setting('字速').querySelector('input');
    slide.value = '70';
    slide.dispatchEvent(new Event('input', { bubbles: true }));
    same([heard.at(-1), ['難度', '血腥', '字速'].map((id) => Kitan.settings.get(id))], ['改成輕鬆', ['輕鬆', true, 70]]);
    same(setting('隱藏').hidden, true);
    S().錢 = 500;
    await wait();
    same(setting('隱藏').hidden, false);
    const look = setting('配色').querySelector('select');
    look.selectedIndex = 1;
    look.dispatchEvent(new Event('change', { bubbles: true }));
    await wait();
    same(document.documentElement.dataset.theme, 'light');
    await press('關閉', top());
    await fresh();
    yes(text($('.m-log')).includes('今天很閒'), '劇本沒有讀到設定');
    const kept = JSON.parse(localStorage.getItem('kitan:settings:kitan-ui-checks'));
    same(Object.keys(kept).sort(), ['theme', '字速', '血腥', '難度'], '只記跟預設不一樣的：');
    Kitan.settings.reset();
    await wait();
    same([Kitan.settings.get('難度'), document.documentElement.dataset.theme], ['普通', 'dark']);
  });

  check('17 用段落做設定和存檔視窗：{#setting}、{#saves}', async () => {
    await fresh();
    await go('@dialog 我的設定');
    yes(setting('難度') && setting('血腥描寫'), '控制項沒有出現');
    await wait(100);
    yes(top().querySelectorAll('.m-slot').length >= 5, '存檔清單沒有出現');
    same(text(top()).includes('文字大小'), false);
    await press('關閉', top());
  });

  check('17 內建視窗：點外面會關，在裡面按下拖到外面放開不會', async () => {
    await fresh();
    panelApi.open.saves();
    const point = (target, name) => target.dispatchEvent(new PointerEvent(name, { bubbles: true }));
    point(top().querySelector('h2'), 'pointerdown');
    point(top(), 'click');
    same(windows().length, 1);
    point(top(), 'pointerdown');
    point(top(), 'click');
    same(windows().length, 0);
  });

  // ---- 18. 介面文字 ----

  check('18 strings 換掉任何一句介面文字', async () => {
    await fresh();
    const names = $$('.m-tools .m-button').filter((node) => !node.hidden).map(text);
    same(names, ['反悔', '寫日記', '設定']);
    panelApi.open.saves();
    same(text(top().querySelector('h2')), '寫日記');
    await press('關閉', top());
  });

  check('16 沒有立繪、右邊也沒有面板時，那一欄讓給文字', async () => {
    await fresh();
    const frame = $('.m-app').shadowRoot;
    const [center, right] = ['.m-center', '.m-right'].map((name) => frame.querySelector(name));
    same([right.hidden, Math.round(center.getBoundingClientRect().right)], [true, document.documentElement.clientWidth]);
  }, { game: 'kitan-en-checks' });

  check('18 切成英文：畫面上一個中文字都沒有', async () => {
    const clean = (where) => {
      const found = /[\p{Script=Han}、；：（）「」]+/u.exec(where.innerText ?? where.textContent);
      if (found) throw new Error(`漏了「${found[0]}」：${text(where).slice(0, 200)}`);
      for (const node of where.querySelectorAll('[title], [aria-label], [placeholder]')) {
        for (const name of ['title', 'aria-label', 'placeholder']) if (/\p{Script=Han}/u.test(node.getAttribute(name) ?? '')) throw new Error(`${name} 漏了「${node.getAttribute(name)}」`);
      }
    };
    await fresh();
    same(document.documentElement.lang, 'en');
    clean(document.body);
    yes(text(document.body).includes('Not enough Gold: need 20, have 5') && text(document.body).includes('Day 1') && text(document.body).includes('It is Dawn'), text(document.body));
    await pick('Nap');
    Kitan.engine.back();
    await wait();
    clean(document.body);
    const open = async (label) => {
      await press(label);
      await wait(120);
    };
    await open('Journal'); // strings 左邊寫畫面上看到的字，英文也一樣
    await press('Save here', top());
    await wait(120);
    clean(top());
    yes(text(top()).includes('Day 1 06:30'), text(top()));
    await press('Overwrite', top());
    clean(top());
    // 日期照英文的寫法：Dec 23 是 12/23，有上下午
    yes(/\b\d{1,2}\/\d{1,2}, \d{1,2}:\d{2}\s[AP]M/.test(text(top())), text(top()));
    await press('Close', top());
    await open('Settings');
    clean(top());
    await press('Reset to defaults', top());
    clean(top());
    await press('Close', top());
    for (const bad of ['{}', '壞掉', '{"kitan":2}']) {
      try {
        Kitan.saves.import(bad);
      } catch (error) {
        yes(!/\p{Script=Han}/u.test(error.message), `錯誤訊息漏了：${error.message}`);
        continue;
      }
      throw new Error(`${bad} 不該讀得進來`);
    }
    await Kitan.saves.remove('slot-1');
  }, { game: 'kitan-en-checks' });

  check('18 出錯的時候，英文玩家也看不到中文', async () => {
    const E = Kitan.engine;
    await fresh();
    const said = [];
    const watch = new MutationObserver((list) => said.push(...list.flatMap(({ addedNodes }) => [...addedNodes].map((node) => node.textContent))));
    watch.observe($('.m-notices'), { childList: true });
    const quiet = console.error;
    console.error = () => {};
    try {
      E.act(() => { E.S.gold = '很多'; }); // 型別不對，那一步要退回去
      E.fault(new Error('這裡壞了'), '面板「背包」');
      await wait();
    } finally {
      console.error = quiet;
      watch.disconnect();
    }
    same(said.length, 2, '通知：');
    const left = said.filter((text) => /\p{Script=Han}|　/u.test(text));
    same(left, [], '還有中文：');
    same(E.S.gold, 5);
  }, { game: 'kitan-en-checks' });

  // ---- 19. 除錯工具 ----

  const panel = async () => {
    await fresh();
    if ($('.m-dev').hidden) key('`');
    await wait();
    return $('.m-dev');
  };

  if (location.search) {
    check('start 從指定的段落開始測試：網址寫 ?start=倉庫', async () => {
      same([S()._passage, Kitan.engine.S._turn, Kitan.engine.canBack], ['倉庫', 1, false]);
    }, { dev: true });
  }

  check('19 開發面板：找變數、釘住、看每一步、前後走、跳到任一步', async () => {
    const box = await panel();
    const row = (name) => box.querySelector(`textarea[aria-label="${name}"]`).closest('.m-dev-row');
    await pick('花錢');
    await pick('花錢');
    await go('倉庫');
    const steps = () => [...box.querySelectorAll('.m-dev-steps button')];
    same([steps().length, text(steps().at(-1)), steps().at(-1).getAttribute('aria-current')], [4, '4 倉庫 → 倉庫', 'step']);
    const after = JSON.stringify(Kitan.engine.store.snapshot());
    steps()[1].click();
    await wait();
    same([S().錢, S()._passage, Kitan.engine.store.ahead], [9, '碼頭', 2]);
    yes(text(box.querySelector('.m-dev-changes')).includes('錢：10 → 9'), text(box.querySelector('.m-dev-changes')));
    Kitan.engine.jump(9);
    await wait();
    same(JSON.stringify(Kitan.engine.store.snapshot()) === after, true, '退回去再往前要完全一樣：');
    const search = box.querySelector('input[type=search]');
    await type(search, '繩');
    same([row('包包').hidden, row('錢').hidden], [false, true]);
    await type(search, '');
    row('錢').querySelector('.m-dev-pin').click();
    await wait();
    same(row('錢').classList.contains('is-pinned'), true);
    key('`');
    await wait();
    same([box.hidden, text($('.m-dev-watch'))], [true, '錢 8']);
    key('`');
    row('錢').querySelector('.m-dev-pin').click();
  }, { dev: true });

  check('19 出錯的那一行有記號，點下去看原文', async () => {
    await panel();
    Kitan.engine.S.錢 = undefined;
    await go('倉庫');
    yes($$('.m-log .m-flag').length || Kitan.engine.warnings.length, '沒有標出來');
    const flag = $('.m-flag');
    yes(/^a\.kitan:\d+/.test(flag?.dataset.at ?? ''), `記號沒有寫在哪：${flag?.outerHTML}`);
    const real = globalThis.fetch;
    const asked = [];
    globalThis.fetch = async (url) => {
      asked.push(url);
      return new Response(Array.from({ length: 200 }, (_, i) => `第 ${i + 1} 行`).join('\n'));
    };
    flag.click();
    await wait(80);
    globalThis.fetch = real;
    const line = Number(/:(\d+)/.exec(flag.dataset.at)[1]);
    same([asked, text(top().querySelector('.m-source .is-here'))], [['/source/a.kitan'], `第 ${line} 行`]);
    await press('關閉', top());
  }, { dev: true });

  // ---- 33. 自動播放與快轉已讀 ----

  check('33 自動播放與快轉已讀：遇到分支或未讀段落會停下來', async () => {
    localStorage.removeItem('kitan:read:kitan-ui-checks');
    await fresh();
    await pick('橫的');
    await go('自動起點');
    const frame = $('.m-app').shadowRoot;
    const autoBtn = frame.querySelector('[data-action="auto"]');
    const skipBtn = frame.querySelector('[data-action="skip"]');
    same([text(autoBtn), text(skipBtn), autoBtn.getAttribute('aria-pressed')], ['自動播放', '快轉已讀', 'false']);

    // 第一次沒讀過，按快轉不會跳走
    skipBtn.click();
    await wait(200);
    same([S()._passage, skipBtn.getAttribute('aria-pressed')], ['自動起點', 'false'], '未讀不快轉：');

    // 自動播放：走完 自動起點 -> 自動中段 -> 自動終點，在兩選項分支自動停下
    autoBtn.click();
    await wait(120);
    same(autoBtn.getAttribute('aria-pressed'), 'true');
    const deadline = Date.now() + 4500;
    while (S()._passage !== '自動終點' && Date.now() < deadline) await wait(120);
    await wait(120);
    same([S()._passage, autoBtn.getAttribute('aria-pressed')], ['自動終點', 'false'], '遇到分支要停下：');

    // 回到自動起點（現在三段都讀過了），快轉應一口氣跳到自動終點並停在分支
    await go('自動起點');
    skipBtn.click();
    await wait(450);
    same([S()._passage, skipBtn.getAttribute('aria-pressed')], ['自動終點', 'false'], '快轉停在分支：');
  });
}
