/** 路線圖第 8 到 15 項（0.0.4 劇本語言）在畫面上的樣子。接在 checks-api.js 後面載入。 */
{
  const { wait, $, $$, same, yes, pick, go, fresh } = globalThis.checkTools;
  const check = globalThis.addCheck;
  const S = () => Kitan.engine.S;
  const open = async (name) => {
    await fresh();
    await go(name);
  };
  /** 像玩家那樣改輸入框：先寫進去，再發事件。 */
  const type = async (node, value, events = ['input', 'change']) => {
    if (typeof value === 'boolean') node.checked = value;
    else node.value = value;
    for (const name of events) node.dispatchEvent(new Event(name, { bubbles: true }));
    await wait();
  };
  const field = (path) => $$('.m-log [data-input]').find((node) => JSON.parse(node.dataset.input).to.slice(1).join('.') === path);
  const reopen = async () => {
    Kitan.saves.import(Kitan.saves.export()); // 不信任的匯入，會先清洗
    await wait();
  };

  check('8 不碰引擎，用外掛做出分頁籤和提示框，裡面的選項也能按', async () => {
    await open('分頁');
    same($$('.tabs details').map((node) => node.querySelector('summary').textContent), ['天氣', '背包']);
    same($('.tip').textContent.replace(/\s/g, ''), '小心地板很滑');
    same($('.tip .icon').title, '水');
    await pick('整理');
    yes($('.m-log').textContent.includes('整理好了。'), '選項沒有作用');
  });

  check('9 元件：兩張卡片各自的字、內容、按鈕、扣的錢，匯入後也對', async () => {
    await open('分頁');
    same($$('.card').map((node) => node.textContent.replace(/\s/g, '')), ['鮮魚35元剛到。', '海帶10元']);
    await reopen();
    await pick('買海帶');
    same([S().錢, $('.m-log').textContent.includes('拿走海帶。')], [0, true]);
  });

  const shop = () => $$('#貨架 .m-hole');
  check('10 表格每列一個按鈕：點了會買，錢不夠的鎖住並說明，下面不再重複列', async () => {
    await open('商店');
    same(shop().map((node) => node.querySelector('button').disabled), [false, true, false]);
    yes(shop()[1].textContent.includes('錢不夠'), `沒有說明原因：${shop()[1].textContent}`);
    same($$('.m-choice .m-label').map((node) => node.textContent).includes('買'), false);
    const first = shop()[0].querySelector('button');
    yes(first.tabIndex === 0 && first.type === 'button', '鍵盤按不到');
    shop()[2].querySelector('button').click();
    await wait();
    same([S().錢, [...S().包包]], [8, ['菜']]);
    yes(shop()[0].querySelector('button') === first, '沒有變的按鈕被重畫了，焦點會掉');
    await reopen();
    shop()[0].querySelector('button').click();
    await wait();
    same([S().錢, [...S().包包]], [0, ['菜', '魚']]);
    same(shop().map((node) => node.querySelector('button').disabled), [true, true, true]);
    Kitan.engine.back();
    await wait();
    same(S().錢, 8);
  });

  check('10 即時區塊裡的按鈕跟著清單增減；離開之後變回普通文字', async () => {
    await open('商店');
    same($$('.包').length, 0);
    shop()[0].querySelector('button').click();
    await wait();
    same($$('.包').map((node) => node.querySelector('button')?.textContent), ['丟']);
    $('.包 button').click();
    await wait();
    same([$$('.包').length, S().包包.length], [0, 0]);
  });

  check('10 帶程式的連結點下去才執行；@return 回到剛剛那一段', async () => {
    await open('二');
    await go('商店');
    const [push, back] = $$('.m-log .m-link');
    same([S().門開, back.classList.contains('is-broken')], [false, false]);
    push.click();
    await wait();
    same([S()._passage, S().門開, S().數], ['二', true, 40]);
    await go('商店');
    $$('.m-log .m-link')[1].click();
    await wait();
    same(S()._passage, '二');
  });

  check('11 每一種輸入框：改了狀態就變，讀檔、回上一步、匯入後畫面跟著對', async () => {
    await open('櫃台');
    const [cook, sailor] = $$('.m-log input[type=radio]');
    same([field('名字').value, field('房間').value, field('心情').textContent, field('賭注').value, field('色')?.value ?? $('#色').value], ['', '0', '開心', '5', '#ff0000']);
    await type(field('名字'), '阿福');
    await type(field('帶傘'), true);
    await type(sailor, true);
    await type(field('房間'), '1');
    field('心情').click();
    await wait();
    await type(field('賭注'), '20');
    await type(field('音量'), '7');
    await type(field('日記'), '下雨\n第二行');
    await type($('#色'), '#00ff00');
    await type($('#勾'), true);
    await type($('#單'), '2');
    const now = () => ['名字', '帶傘', '職業', '房間', '心情', '賭注', '音量', '日記', '髮色', '同意', '幾號'].map((id) => S()[id]);
    const want = ['阿福', true, '水手', '102', '普通', 20, 8, '下雨\n第二行', '#00ff00', true, 2];
    same(now(), want);
    const turn = S()._turn;
    await reopen();
    same(now(), want, '匯入後：');
    same([field('名字').value, $$('.m-log input[type=radio]')[1].checked, field('房間').selectedIndex, field('心情').textContent, field('日記').value, $('#單').value, S()._turn], ['阿福', true, 1, '普通', '下雨\n第二行', '2', turn], '匯入後的畫面：');
    void cook;
    await pick('確定');
    await type(field('名字'), '改了');
    Kitan.engine.back();
    await wait();
    same([S().名字, field('名字').value], ['阿福', '阿福'], '回上一步：');
  });

  check('11 數字打到一半不搶著改，離開才夾進範圍；自己的上下限也算數', async () => {
    await open('櫃台');
    const bet = field('賭注');
    bet.focus();
    await type(bet, '1', ['input']);
    same([bet.value, S().賭注], ['1', 5]);
    await type(bet, '15', ['input']);
    same(S().賭注, 15);
    await type(bet, '999');
    same([bet.value, S().賭注], ['50', 50]);
    await type(bet, '');
    same([bet.value, S().賭注], ['50', 50]);
    await type($('#舊'), '99');
    same([$('#舊').value, S().體力], ['20', 20]);
  });

  check('11 打字時旁邊的字在變，輸入框還是同一個，焦點不會掉', async () => {
    await open('櫃台');
    const box = field('暱稱');
    box.focus();
    for (const text of ['我', '我是', '我是誰']) await type(box, text, ['input']);
    yes(field('暱稱') === box && box.isConnected && document.activeElement === box, '輸入框被換掉了');
    yes($('#即時').textContent.includes('寫了 3 個字'), $('#即時').textContent);
    const before = S()._turn;
    box.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    await wait();
    same(S()._turn, before, '在輸入框裡打數字：');
  });

  check('9 句子裡的元件：同一段文字不會斷開，裡面的按鈕按得到；autofocus 直接能打字，once 停在最後', async () => {
    await open('名冊');
    const entry = $$('.m-entry').at(-1);
    same([entry.querySelectorAll('p').length, entry.querySelector('p > b.尊').textContent], [1, '阿明先生']);
    same(document.activeElement, field('簽名'));
    const fruit = field('果');
    for (const now of ['香蕉', '香蕉']) {
      fruit.click();
      await wait();
      same([S().果, fruit.textContent], [now, now]);
    }
    const take = $$('.m-inline').find((node) => node.textContent.includes('拿'));
    take.click();
    await wait();
    same([...S().包包], ['筆']);
    yes(!$$('.m-choice .m-label').some((node) => node.textContent === '拿'), '下面不該再列一次');
  });

  check('11 填了才能按；Enter 送出，選字時的 Enter 不算；離開後不能再改', async () => {
    await open('櫃台');
    const usable = () => $$('.m-choice .m-label').map((node) => node.textContent).filter((label) => label !== '喝水');
    same(usable(), ['走']);
    const name = field('名字');
    await type(name, '福', ['input']);
    same(usable(), ['確定', '走']);
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }));
    await wait();
    same(S()._passage, '櫃台');
    const form = $('#表單').form;
    yes(!form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })), '表單會讓整頁重新載入');
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait();
    same(S()._passage, '二');
  });

  check('13 標題、清單、表格、引用、分隔線都有樣式，不是瀏覽器預設', async () => {
    await open('排版');
    const style = (selector) => getComputedStyle($(`.m-log ${selector}`));
    yes(parseFloat(style('h1').fontSize) > parseFloat(style('p').fontSize), '標題沒有比較大');
    yes($('.m-list .m-list li') && parseFloat(style('.m-list').paddingLeft) > 10, '清單沒有縮排');
    yes(style('.m-quote').borderLeftWidth === '2px', '引用沒有線');
    same([$$('.m-table tr').length, style('.m-table').borderCollapse, style('.m-table tbody td:last-child').textAlign], [2, 'collapse', 'right']);
    same([$('.m-log s').textContent, $('.m-log code').textContent, $$('.m-log hr').length], ['刪除', '原樣 {$x}', 1]);
    yes(!$('.m-log').textContent.includes('不會印'), '註解印出來了');
  });

  check('15 點開文字、換掉一小塊：旁邊的輸入框和元件都沒被重建，匯入後還在', async () => {
    const small = seen.small ?? 0;
    await open('房間');
    const [side, neighbour, machine] = [$('#旁邊'), $('#鄰居'), $('.小')];
    side.value = '打到一半';
    $('.m-reveal > button').click();
    await wait();
    same([$('.m-revealed').textContent, $$('.m-reveal').length], ['信紙發黃，', 0]);
    await type(field('回信'), '好');
    same(S().回信, '好', '點開之後才出現的輸入框：');
    await pick('敲門');
    same($('[data-slot="門口"]').textContent, '有人應聲。');
    await pick('擺刀');
    yes($('[data-slot="桌面"] #刀'), '沒有加上去');
    yes($('#旁邊') === side && $('#鄰居') === neighbour && $('.小') === machine, '旁邊的東西被重建了');
    same([side.value, seen.small - small], ['打到一半', 1]);
    await reopen();
    same([$('[data-slot="門口"]').textContent, Boolean($('#刀')), $$('.m-revealed').length], ['有人應聲。', true, 1], '匯入後：');
    await pick('拆門');
    same($$('[data-slot="門口"]').length, 0);
    Kitan.engine.back();
    await wait();
    same($('[data-slot="門口"]').textContent, '有人應聲。', '回上一步：');
  });

  check('15 計時：每秒動一次，時間到自動跳走；回上一步不會一格一格退', async () => {
    await open('等人');
    const turn = S()._turn;
    await wait(330);
    yes(S().秒 >= 2 && S()._turn > turn, `計時沒有動：${S().秒}`);
    yes($('.m-log').textContent.includes(String(S().秒)), '畫面沒有跟著變');
    await wait(330);
    same([S()._passage, S()._timers.length], ['遲到', 0]);
    Kitan.engine.back();
    await wait();
    same(S()._passage, '等人');
    Kitan.engine.back();
    await wait();
    same(S()._passage, '影音');
  });

  check('15 計時：換段落就取消；@stop 停得下來；開著視窗時暫停', async () => {
    await open('等人');
    await pick('先走');
    await wait(600);
    same([S()._passage, S().秒], ['二', 0]);
    await open('等人');
    await pick('停');
    const stopped = S().秒;
    await wait(550);
    same([S()._passage, S().秒], ['等人', stopped]);
    await open('等人');
    seen.api.open.settings();
    const before = S().秒;
    await wait(600);
    same([S()._passage, S().秒], ['等人', before], '開著視窗：');
    $('dialog[open]').close();
    await wait(600);
    same(S()._passage, '遲到');
  });

  check('15 打字機：照順序一個一個打，按一下跳完，關掉動態直接顯示全文', async () => {
    await open('打字');
    const [one, two] = $$('.fx-type');
    same([one.style.getPropertyValue('--speed'), two.style.getPropertyValue('--start')], ['30ms', '240ms']);
    const last = () => getComputedStyle(two.querySelectorAll('span[aria-hidden]')[3]).opacity;
    same(last(), '0', '還沒打到：');
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await wait();
    same([one.classList.contains('is-done'), two.classList.contains('is-done'), last()], [true, true, '1']);
    const before = Kitan.settings.get('motion');
    Kitan.settings.set('motion', 'off');
    await open('打字');
    await wait(60);
    same(getComputedStyle($$('.fx-type')[1].querySelectorAll('span[aria-hidden]')[3]).opacity, '1', '關閉動態：');
    Kitan.settings.set('motion', before);
  });

  check('26 輸入框按 Enter：選項鎖著就走不了，還會說原因；可以按就等於按它', async () => {
    await open('報名');
    S().暱稱 = '';
    const enter = async () => {
      field('暱稱').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await wait();
    };
    await enter();
    same(S()._passage, '報名');
    yes($$('.m-notice').some((node) => node.textContent === '先寫名字'), '沒有說為什麼');
    await type(field('暱稱'), '阿福', ['input']);
    await enter();
    same([S()._passage, $('.m-log').textContent.includes('阿福到了')], ['報到', true]);
  });

  check('26 [接續] 之後重新整理，前一段的輸入框還看得到寫了什麼', async () => {
    await open('報名');
    await type(field('暱稱'), '阿福');
    await pick('接著填');
    await reopen();
    same([field('暱稱').value, field('暱稱').disabled], ['阿福', true]);
  });

  check('26 電腦睡醒，計時不會一口氣跑完', async () => {
    await open('小睡');
    const before = S().鐘;
    const real = performance.now.bind(performance);
    const skip = 3600_000;
    performance.now = () => real() + skip;
    await wait(200);
    delete performance.now;
    yes(S().鐘 - before <= 2, `睡一小時跑了 ${S().鐘 - before} 下`);
  });

  check('26 接回進度之後，馬上就可以回上一步', async () => {
    await open('報到');
    const kept = Kitan.saves.keep();
    const back = $$('.m-tools button').find((node) => node.textContent === '回上一步');
    await fresh();
    Kitan.engine.store.forget();
    await wait();
    same(back.disabled, true);
    Kitan.saves.resume(kept);
    await wait();
    same(back.disabled, false);
  });
}
