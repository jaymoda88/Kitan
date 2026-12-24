/** 路線圖第 20、21、26 項：檔案、外殼、預先載入、存檔、跨周目記憶、資料裡的劇本。用 files/ 這個小遊戲跑。 */
{
  const { wait, $, $$, same, yes, pick, go, fresh } = globalThis.checkTools;
  const check = (name, run) => globalThis.addCheck(name, run, { game: 'kitan-file-checks' });
  const S = () => Kitan.engine.S;
  const text = (node) => node.textContent.replace(/\s+/g, ' ').trim();
  const top = () => $$('dialog[open]').at(-1);
  const press = (label, root = document) => {
    const node = [...root.querySelectorAll('button')].find((one) => text(one.querySelector('.m-label') ?? one) === label);
    yes(node, `找不到按鈕「${label}」`);
    yes(!node.disabled, `「${label}」按不下去`);
    node.click();
    return wait(80);
  };
  const saves = async () => {
    Kitan.engine.open('saves');
    for (let i = 0; i < 50 && !top()?.querySelector('.m-slot'); i++) await wait(20); // 清單要等資料庫
    return top();
  };
  const session = 'kitan:session:kitan-file-checks';
  /** 重新整理。forget：連這個分頁留著的那一份也不要，等於關掉再開。 */
  const reload = (stage, forget = false) => {
    sessionStorage.setItem('階段', stage);
    if (forget) {
      sessionStorage.removeItem(session);
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key !== session) real.call(this, key, value);
      };
    }
    location.reload();
    return new Promise(() => {});
  };

  check('21 重新整理後還能往回退；關掉再開會問要不要接著玩', async () => {
    const stage = sessionStorage.getItem('階段');
    if (!stage) {
      await Kitan.saves.clear();
      Kitan.engine.memory.clear();
      await fresh();
      yes($('#kitan [data-panel]') || $('#kitan .m-app'), '遊戲沒有放在 #kitan 裡');
      yes($$('.m-log button').find((one) => text(one) === '繼續吧').disabled, '還沒有存檔就能按繼續');
      await pick('開始');
      await pick('買');
      await pick('買');
      return reload('退');
    }
    if (stage === '退') {
      same([S().錢, S().包.length, top()], [4, 2, undefined]);
      Kitan.engine.back();
      Kitan.engine.back();
      await wait();
      same([S().錢, S()._passage, Kitan.engine.canForward], [10, '街上', true]);
      Kitan.engine.back();
      same([S()._passage, Kitan.engine.canBack], ['標題', false]);
      Kitan.engine.jump(3);
      await wait();
      same([S().錢, text($('.m-log')).endsWith('買了。')], [4, true]);
      await Kitan.saves.write('slot-2');
      return reload('問', true);
    }
    sessionStorage.removeItem('階段');
    await wait(80);
    yes(top() && text(top()).includes('接著上次玩？') && text(top()).includes('有 4 元'), `沒有問：${top() && text(top())}`);
    await press('繼續遊戲', top());
    same([S().錢, S()._passage, top()], [4, '街上', undefined]);
    return undefined;
  });

  check('20 外殼、圖示、載入畫面、預先載入', async () => {
    same(getComputedStyle($('#外殼')).color, 'rgb(1, 2, 3)');
    yes($('link[rel=icon]').href.startsWith('data:image/png'), '沒有圖示');
    yes(document.title.startsWith('檔案檢查') || document.title.includes('/'), document.title);
    same(globalThis.loading, { 封面: true, 開始: { 進度: 0, 字: '' }, 最後: { 進度: 1, 字: '100%' } });
    yes(Kitan.engine.warnings.some((one) => one.includes('沒有.png')), '載不到的沒有提醒');
    same($('#封面'), null, '開始之後載入畫面要收掉：');
  });

  check('20 26 data/ 的資料印得出來，裡面的劇本會動，匯入後也一樣', async () => {
    await fresh();
    await pick('開始');
    yes(text($('.m-log')).startsWith('開始10 元。鯖魚結實的繩子，10 元10'), text($('.m-log')));
    same($('.m-log strong')?.textContent, '結實');
    await press('買');
    same([S().錢, text($('.m-live'))], [7, '7']);
    Kitan.saves.import(Kitan.saves.export());
    await wait();
    await press('買');
    same([S().錢, text($('.m-live')), S()._foreign], [4, '4', 'clean']);
    await go('說明');
    yes(text($('.m-log')).includes('說明檔'), text($('.m-log')));
  });

  check('26 惡意存檔：文字裡的程式不會跑，重新整理、回上一步之後也不會', async () => {
    await fresh();
    await pick('開始');
    const evil = Kitan.saves.pack();
    const code = '{globalThis.pwn = 1}{html: "<img src=x onerror=globalThis.pwn=1>"}';
    evil.state.說明 = code;
    const spot = Object.keys(evil.state._local).find((id) => evil.state._local[id]['?of']);
    evil.state._local[spot]['?of'] = `@文:{live: globalThis.pwn = 1}\n+ ${code}`;
    evil.state._log[0].html += `<span class="m-live" data-live="@文:{live: globalThis.pwn = 1}|0"></span><button data-goto="@文:${code.replaceAll('"', '&quot;')}">x</button><span class="m-tip" tabindex="0" data-tip="@文:${code.replaceAll('"', '&quot;')}">y</span>`;
    Kitan.saves.import(JSON.stringify(evil));
    await wait();
    $('.m-log [data-goto^="@文"]')?.click();
    $('.m-log .m-tip')?.click();
    await wait();
    await go('說明');
    yes(text($('.m-log')).includes('globalThis.pwn'), '應該照原樣印出來');
    Kitan.engine.back();
    Kitan.saves.resume(Kitan.saves.keep());
    await wait();
    same([globalThis.pwn, S()._foreign], [undefined, 'risky']);
    await fresh();
  });

  check('21 不准存的時候按鈕變灰、說原因；好了就能存', async () => {
    await fresh();
    await pick('開始');
    await go('戰場');
    const list = () => $('.m-log .m-mount');
    const puts = () => [...list().querySelectorAll('[data-write]')];
    await wait(80);
    yes(puts().length === 3 && puts().every((one) => one.disabled && one.title === '戰鬥中不能存檔'), puts().map((one) => one.outerHTML).join());
    yes(text(list()).includes('戰鬥中不能存檔'), text(list()));
    await pick('停');
    await wait(80);
    yes(puts().every((one) => !one.disabled), '停戰之後還是不能存');
    Kitan.engine.act(() => void (S().戰 = true));
    await wait(80);
    yes(puts().every((one) => one.disabled), '又打起來卻還能存');
  });

  check('21 存檔碼：產生、貼上、讀取；整包匯入會先問', async () => {
    await fresh();
    await Kitan.saves.clear();
    await pick('開始');
    await pick('買');
    let box = await saves();
    await press('存檔碼', box);
    const area = box.querySelector('.m-save-code');
    yes(/^M[01]:/.test(area.value), area.value.slice(0, 20));
    const { value } = area;
    await fresh();
    await pick('開始');
    box = await saves();
    await press('存檔碼', box);
    box.querySelector('.m-save-code').value = value;
    await press('讀取這串存檔碼', box);
    await wait(80);
    same([S().錢, top()], [7, undefined]);

    await Kitan.saves.write('slot-1');
    const all = await Kitan.saves.exportAll();
    await Kitan.saves.clear();
    await Kitan.saves.write('slot-3');
    box = await saves();
    // 用程式交一個檔案給「從檔案匯入」
    const real = HTMLInputElement.prototype.click;
    const give = async () => {
      HTMLInputElement.prototype.click = function () {
        const list = new DataTransfer();
        list.items.add(new File([all], 'a.json'));
        this.files = list.files;
        this.dispatchEvent(new Event('change'));
      };
      await press('從檔案匯入', top());
      HTMLInputElement.prototype.click = real;
      await wait(120);
    };
    await give();
    same([...top().querySelectorAll('.m-slot')].slice(0, 3).map((one) => one.classList.contains('is-empty')), [false, true, false], '沒有蓋到東西就直接寫：');
    await give();
    yes(text(top()).includes('會被蓋掉：1、自動'), text(top()));
    await press('確定覆蓋', top().querySelector('.m-save-area'));
    yes(text(top()).includes('有 7 元'), '沒有顯示作者寫的說明');
    await press('關閉', top());
  });

  check('21 繼續遊戲：文字裡的按鈕和版面的按鈕；清除跨周目紀錄', async () => {
    await fresh();
    await Kitan.saves.clear();
    await wait(80);
    const inText = () => $$('.m-log button').find((one) => text(one) === '繼續吧');
    const inLayout = () => $('.m-app').shadowRoot.querySelector('#接著');
    same([inText().disabled, inLayout().disabled], [true, true]);
    yes(text($('.m-log')).startsWith('又來了'), text($('.m-log')));
    await pick('開始');
    await pick('買');
    await Kitan.saves.write('slot-1');
    await go('標題');
    await wait(80);
    same([inText().disabled, inLayout().disabled], [false, false]);
    inLayout().click();
    await wait(80);
    same([S()._passage, S().錢], ['街上', 7]);
    const box = await saves();
    await press('清除跨周目紀錄', box);
    await press('確定清除', box);
    same([localStorage.getItem('kitan:memory:kitan-file-checks'), Kitan.engine.memory.size], ['{}', 0]);
    await press('關閉', top());
    await fresh();
    yes(text($('.m-log')).startsWith('第一次'), text($('.m-log')));
    await Kitan.saves.clear();
  });
}
