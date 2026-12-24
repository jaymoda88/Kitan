/** 0.0.10：好幾個人同框、可以點的場景。用 stage/ 小遊戲跑。 */
{
  const { wait, $, $$, same, yes, pick, fresh } = globalThis.checkTools;
  const check = (name, run) => globalThis.addCheck(name, async () => {
    Kitan.engine.settings.set('motion', 'full');
    await fresh();
    await wait(350); // 上一項留在台上的人走完
    await run(Kitan.engine);
    same(Kitan.engine.warnings, [], '警告：');
  }, { game: 'kitan-stage-checks' });
  const box = (node) => node.getBoundingClientRect();
  const middle = (node) => (box(node).left + box(node).right) / 2;
  const person = (id) => $(`.m-person[data-who="${id}"]:not(.is-leaving)`);
  const area = (name) => $(`.m-area[data-area="${name}"]`);
  const near = (got, want, what, slack = 2) => yes(Math.abs(got - want) <= slack, `${what}：${got}，應該是 ${want}`);
  const color = (id) => [...person(id).querySelector('canvas').getContext('2d').getImageData(20, 40, 1, 1).data].slice(0, 3);
  const listed = () => $('[data-panel="choices"]').textContent;
  const use = async (E, name) => {
    E.act(() => E.directives.get('layout').call(E, null, [name], {}));
    await wait(350); // 上一項留在台上的人走完
  };
  /** 真的點在那個位置上，被別的東西蓋住就點不到。 */
  const clickAt = async (node) => {
    const { left, top, width, height } = box(node);
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    yes(hit === node, `點到的是 ${hit?.className || hit?.localName}`);
    hit.click();
    await wait(60);
  };
  /** 場景裡的一塊，在畫面上應該在哪。 */
  const expected = ([x, y, w, h]) => {
    const canvas = $('.m-scene');
    const { left, top, width, height } = box(canvas);
    const cover = getComputedStyle(canvas).objectFit === 'cover';
    const scale = (cover ? Math.max : Math.min)(width / 200, height / 100);
    return [left + (width - 200 * scale) / 2 + x * scale, top + (height - 100 * scale) / 2 + y * scale, w * scale, h * scale];
  };

  check('31 沒有人上台時，舞台不佔位置；上場後站在 at 寫的地方，互不重疊', async () => {
    const panel = $('[data-panel="stage"]');
    same(box(panel).height, 0);
    await pick('上場');
    await wait(400);
    const { left, width } = box($('.m-stage'));
    near(middle(person('顏')), left + width * 0.22, '顏的位置');
    near(middle(person('陳')), left + width * 0.78, '老陳的位置');
    yes(box(person('顏')).right < box(person('陳')).left, '兩個人疊在一起');
    same([color('顏'), color('陳')], [[204, 51, 51], [51, 204, 51]]);
    same([person('顏').getAttribute('aria-label'), person('陳').getAttribute('role')], ['顏姨', 'img']);
    await pick('換位');
    await wait(500);
    yes(middle(person('顏')) > middle(person('陳')), '沒有換過來');
  });

  check('31 說話的人亮、別人暗，表情跟著換；沒人說話就一樣亮', async () => {
    await pick('上場');
    const dim = () => ['顏', '陳'].map((id) => person(id).classList.contains('is-dim'));
    same(dim(), [false, false]);
    await pick('顏說');
    await wait(400);
    same(dim(), [false, true]);
    same(color('顏'), [51, 51, 204], '換成生氣：');
    same(getComputedStyle($('.m-mood')).position, 'absolute', '表情畫出來了就不用再印字：');
    await pick('換位');
    same(dim(), [false, false]);
  });

  check('31 進場會滑進來、退場會滑出去；讀檔和回上一步直接就位', async (E) => {
    await pick('上場');
    yes(person('顏').getAnimations().length > 0, '進場沒有動');
    await wait(400);
    await pick('退場');
    yes($('.m-person.is-leaving'), '退場沒有動');
    await wait(450);
    same($$('.m-person').length, 1);
    E.back();
    await wait();
    same([$$('.m-person').length, person('陳').getAnimations().length], [2, 0], '回上一步：');
    await pick('清場');
    await wait(450);
    same($$('.m-person').length, 0);
    same(box($('[data-panel="stage"]')).height, 0);
  });

  check('31 連續上下場很多次，不會留下沒清掉的人；關掉動態就不滑', async (E) => {
    for (const label of ['上場', '退場', '上場', '清場', '上場', '退場', '上場']) await pick(label);
    await wait(500);
    same($$('.m-person').map((node) => node.dataset.who).sort(), ['陳', '顏'].sort());
    E.settings.set('motion', 'off');
    await wait();
    await pick('退場');
    same($$('.m-person').length, 1);
  });

  check('31 自己畫的立繪（mount）也能上台，拿得到自己的差分', async () => {
    await pick('上場');
    await pick('加人偶');
    same($('.偶').textContent, '舉起0');
    await pick('看窗外');
    same($('.偶').textContent, '舉起1');
    same($$('.m-person').length, 3);
  });

  check('32 場景上的窗、門、人都對得準，點下去就是那個選項', async (E) => {
    near(box(area('窗')).left, expected([20, 10, 40, 30])[0], '窗的左邊');
    near(box(area('窗')).width, expected([20, 10, 40, 30])[2], '窗的寬');
    near(box(area('明')).left, expected([90, 50, 20, 40])[0], '阿明的左邊');
    near(box(area('明')).top, expected([90, 50, 20, 40])[1], '阿明的上面');
    await clickAt(area('窗'));
    same([E.S.拿, $('.m-log').textContent.includes('外面在下雨')], [1, true]);
    await clickAt(area('明'));
    yes($('.m-log').textContent.includes('阿明揮揮手'), '點人沒有反應');
  });

  check('32 only 的只在場景上；人走了、場景沒顯示，就回到選項區，不會卡住', async (E) => {
    const has = (label) => listed().includes(label);
    same([has('看窗外'), has('找阿明'), has('開門')], [true, false, false]);
    same([area('窗').tabIndex, area('明').tabIndex, area('窗').getAttribute('aria-hidden')], [-1, 0, 'true']);
    E.act(() => (E.S.在 = false));
    await wait(3000); // 走到門口要兩秒多
    same([area('明').hidden, has('找阿明'), has('開門')], [true, true, false], '人走了：');
    $('[data-panel="scene"]').style.display = 'none';
    await wait(120);
    same(has('開門'), true, '場景不見了：');
    $('[data-panel="scene"]').style.display = '';
    await wait(120);
    same(has('開門'), false, '場景回來了：');
  });

  check('32 鎖住的點了不會動，看得到原因；有鑰匙就能開。形狀照多邊形', async (E) => {
    const door = area('門');
    same(door.getAttribute('aria-disabled'), 'true');
    door.click();
    await wait();
    const tip = $('.m-area-tip');
    same([tip.hidden, tip.textContent.includes('門鎖著'), $('.m-log').textContent.includes('門開了')], [false, true, false]);
    E.act(() => (E.S.鑰匙 = true));
    await wait();
    await clickAt(area('門'));
    yes($('.m-log').textContent.includes('門開了'), '有鑰匙還是打不開');
    yes(getComputedStyle(area('門')).clipPath.startsWith('polygon'), '沒有照多邊形切');
  });

  check('32 滑過去看得到名字，不超出場景；畫面大小變了，框跟著變', async () => {
    area('窗').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    const tip = $('.m-area-tip');
    same([tip.hidden, tip.textContent], [false, '看窗外']);
    const [a, b] = [box(tip), box($('.m-areas'))];
    yes(a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1, '名字超出場景');
    const before = box(area('窗')).width;
    $('[data-panel="scene"]').style.width = '120px';
    await wait(120);
    near(box(area('窗')).width, expected([20, 10, 40, 30])[2], '縮小之後窗的寬');
    yes(box(area('窗')).width < before - 5, `大小沒有變：${before}`);
    $('[data-panel="scene"]').style.width = '';
    await wait(120);
  });

  check('32 視覺小說：背景鋪滿整頁時一樣點得到，台上的人不擋', async (E) => {
    await use(E, '視覺小說');
    await wait(100);
    near(box(area('窗')).left, expected([20, 10, 40, 30])[0], '窗的左邊');
    near(box(area('窗')).height, expected([20, 10, 40, 30])[3], '窗的高');
    if (innerWidth >= 1024) {
      yes(listed().includes('找阿明') && !listed().includes('開門'), `阿明被對話框蓋住，要列出來；門沒有被蓋住，不用列：${listed()}`);
      await pick('上場');
      await wait(400);
      await clickAt(area('窗'));
      same(E.S.拿, 1);
    } else {
      // 窄螢幕 cover 會裁掉左右兩邊的門與窗，被裁掉的 only 選項必須自動列回選項區
      yes(listed().includes('開門'), `門被窄螢幕裁出畫面外，要列出來才不會卡住：${listed()}`);
      await pick('上場');
      await wait(400);
      if (!listed().includes('找阿明')) {
        await clickAt(area('明'));
        yes($('.m-log').textContent.includes('阿明揮揮手'), '窄螢幕露出阿明卻點不到');
      }
    }
    yes(box(person('顏')).height > innerHeight * 0.25, `人太小：${box(person('顏')).height}`);
    yes(box(person('顏')).right < box(person('陳')).left, '兩個人疊在一起');
  });

  check('32 細長斜線多邊形的熱區不會誤判成被蓋住', async () => {
    yes(!listed().includes('斜角'), `沒被蓋住卻退回選項區：${listed()}`);
    const { left, top, width, height } = box(area('斜'));
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    yes(hit === area('斜'), `斜線中點沒有打中熱區：${hit?.className || hit?.localName}`);
    hit.click();
    await wait(60);
    yes($('.m-log').textContent.includes('斜角亮了一下'), '點斜線沒觸發選項');
  });

  check('31 各個版面（簡潔、三欄、側欄、視覺小說、手機）都能同框不爆版', async (E) => {
    await pick('上場');
    await wait(400);
    for (const preset of ['簡潔', '三欄', '側欄', '視覺小說', '手機']) {
      await use(E, preset);
      yes(document.documentElement.scrollWidth <= window.innerWidth + 1, `${preset} 出現橫向捲軸：${document.documentElement.scrollWidth} > ${window.innerWidth}`);
      const stage = box($('.m-stage'));
      yes(stage.height > 40 && stage.width > 100, `${preset} 舞台太小：${stage.width}×${stage.height}`);
      const [a, b] = [box(person('顏')), box(person('陳'))];
      yes(a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0, `${preset} 人沒畫出來`);
      yes(middle(person('顏')) < middle(person('陳')), `${preset} 左右站反了`);
      yes($$('.m-choice').length > 0, `${preset} 沒有選項可按`);
    }
  });
}
