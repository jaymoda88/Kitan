/**
 * 換語言、裝模組。兩件事都要重新整理網頁才生效，所以不走 checks.js 那一套：
 * 一關一關做，做到哪裡記在 sessionStorage，網頁重開之後接著下一關。
 */
globalThis.runChecks = () => {
  const KEY = 'check-stage';
  const had = JSON.parse(sessionStorage.getItem(KEY) ?? '{"stage":0,"results":[],"kept":{}}');
  const { results, kept } = had;
  const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
  const $ = (selector) => document.querySelector(selector);
  const same = (actual, wanted, what = '') => {
    const [a, b] = [actual, wanted].map((one) => JSON.stringify(one));
    if (a !== b) throw new Error(`${what}是 ${a}，應該是 ${b}`);
  };
  const log = () => $('.m-log').innerText.replace(/\s+/g, ' ').trim();
  const labels = () => [...document.querySelectorAll('.m-choice .m-label')].map((one) => one.textContent);
  const E = () => Kitan.engine;
  const file = (name, text) => new File([text], name);
  const say = (lang) => Kitan.settings.set('language', lang);

  /** 每一關做完都會重新整理。名稱、要做的事；最後一關不用。 */
  const stages = [
    ['多語系：第一次開就看瀏覽器的語言，設定裡列得出每一種', async () => {
      kept.first = E().config.lang;
      same(document.documentElement.lang, kept.first);
      same(Kitan.settings.rules.get('language').options, [['zh-Hant', '繁體中文'], ['en', 'English'], ['fr', 'Français']]);
      if (kept.first === 'zh-Hant') location.reload();
      else say('zh-Hant');
    }],
    ['多語系：玩原文時，什麼都沒換', async () => {
      E().start(7);
      await wait();
      same([document.title, labels()], ['旅店', ['進去', '地圖']]);
      $('.m-reveal button').click();
      E().put({ to: ['S', '名字'], kind: 'input' }, '阿岑');
      await wait();
      kept.rolled = /擲到 (\d+)/.exec(log())[1];
      kept.rng = E().S._rng;
      if (!log().includes('後面有東西')) throw new Error(log());
      say('en');
    }],
    ['多語系：玩到一半換語言，畫面、圖片、面板都換，進度和打過的字不變', async () => {
      same([document.title, document.documentElement.lang, labels()], ['The Inn', 'en', ['Go in', 'Map']]);
      if (!log().includes(`Aunt Yan Come in. Rolled ${kept.rolled}. Something is behind it Your name is . This is en.`)) throw new Error(log());
      same([E().S.名字, E().S._rng, E().S._turn, $('.m-input').value], ['阿岑', kept.rng, 1, '阿岑']);
      await $('.牌').decode().catch(() => {});
      same($('.牌').naturalWidth, 20, '招牌.en.svg：');
      same([$('[data-panel="告示"]').innerText.replace(/\s+/g, ' ').trim(), $('.m-vital dt').textContent, $('.m-tier').textContent], ['Notice No guests today', 'Stamina', 'Normal']);
      E().choose(E().menu()[1].id);
      await wait();
      same($('dialog h2').textContent, 'Map', '視窗標題：');
      E().close();
      E().choose(E().menu()[0].id);
      await wait();
      if (!log().includes('Old Zhou Sit.')) throw new Error(log());
      same(E().menu().map((one) => one.id), ['大廳#坐下', '大廳#出去'], '代號是原文：');
      same(E().t('存檔'), 'Saves', '作者改過的字沒翻，用英文語言包：');
      say('fr');
    }],
    ['多語系：引擎沒附的語言，按鈕用英文，翻譯檔有寫的用它；沒翻的內文用原文', async () => {
      same([document.documentElement.lang, E().t('存檔'), E().t('設定')], ['fr', 'Sauvegarder', 'Settings']);
      if (!log().includes('爐火很旺。')) throw new Error(log());
      await Kitan.mods.install([file('甲.kitan', ':: 大廳 [修補]\n=== 找\n+ 出去\n=== 前面加\n+ 添柴\n  火更旺了。\n')]);
      await Kitan.mods.install([file('乙.js', "Kitan.mod({ name: '乙', patch: { 大廳: [{ find: '爐火很旺。', replace: '爐火快熄了。' }, { find: '沒有這句', replace: '' }] }, change: { npcs: { 顏: (old) => ({ ...old, name: '顏老闆' }) } }, langs: { ja: { 坐下: '座る' } } })")]);
      await Kitan.mods.install([file('丙.css', '.m-log { outline: 3px solid rgb(1, 2, 3); }')]);
      await Kitan.mods.install([file('丁.js', "Kitan.mod({ change: { npcs: { 嚴: (old) => old } } })")]);
      say('zh-Hant');
    }],
    ['模組：兩個改同一段都生效，樣式接上，壞的只跳過它自己並說出原因', async () => {
      E().go('大廳');
      await wait();
      if (!log().includes('爐火快熄了。')) throw new Error(log());
      same(labels(), ['坐下', '添柴', '出去']);
      same(getComputedStyle($('.m-log')).outlineColor, 'rgb(1, 2, 3)');
      same(E().npcs.get('顏').name, '顏老闆');
      const notes = Object.fromEntries((await Kitan.mods.list()).map((mod) => [mod.name, mod.notes.map((one) => one.text)]));
      same(notes, { '甲.kitan': [], '乙.js': ['「大廳」裡找不到「沒有這句」，這一處沒有改。這一段先被「甲.kitan」改過。'], '丙.css': [], '丁.js': ['模組「丁.js」載入失敗，已跳過：找不到npcs 裡的「嚴」。是不是要用「顏」？'] });
      same(await Kitan.source('地圖'), '這是地圖。');
      say('ja');
    }],
    ['模組：可以帶一種新的語言；清單能改順序、關掉，也說得出衝突', async () => {
      same([document.documentElement.lang, labels()], ['ja', ['座る', '添柴', '出去']]);
      E().open('settings');
      await wait(150);
      const rows = () => [...document.querySelectorAll('.m-mod')];
      same(rows().length, 4);
      same(rows()[0].querySelector('[data-by="-1"]').disabled, true);
      rows()[1].querySelector('[data-by="-1"]').click();
      await wait(150);
      same(rows().map((row) => row.querySelector('span').textContent), ['乙.js', '甲.kitan', '丙.css', '丁.js']);
      if (!rows()[3].querySelector('.is-bad')) throw new Error('沒有列出壞掉的原因');
      for (const { id } of await Kitan.mods.list()) await Kitan.mods.toggle(id, false);
      say('zh-Hant');
    }],
    ['模組：全部關掉就回到原本的樣子，模組帶來的語言也跟著不見', async () => {
      E().go('大廳');
      await wait();
      same(labels(), ['坐下', '出去']);
      same(E().langs, ['zh-Hant', 'en', 'fr']);
      if (!log().includes('爐火很旺。')) throw new Error(log());
    }],
  ];

  const finish = async () => {
    sessionStorage.removeItem(KEY);
    for (const { id } of await Kitan.mods.list()) await Kitan.mods.remove(id);
    localStorage.removeItem('kitan:settings:kitan-lang-checks');
    globalThis.checkResults = results;
    const box = document.createElement('pre');
    box.id = 'check-results';
    box.textContent = results.map(({ ok, name, why }) => `${ok ? '✓' : '✗'} ${name}${why ? `\n    ${why}` : ''}`).join('\n');
    document.body.prepend(box);
  };
  const [name, run] = stages[had.stage];
  globalThis.checkNow = name;
  (async () => {
    for (let i = 0; i < 100 && !globalThis.Kitan?.source; i++) await wait(30);
    await wait(150);
    const add = (ok, why = '') => results.push({ ok, name, why });
    addEventListener('pagehide', () => sessionStorage.setItem(KEY, JSON.stringify({ stage: had.stage + 1, results, kept })));
    try {
      // 換語言會馬上重新整理，所以先記成功；後面出錯再改掉
      add(true);
      await run();
      if (had.stage === stages.length - 1) await finish();
    } catch (error) {
      Object.assign(results.at(-1), { ok: false, why: error.message });
      await finish(); // 後面的關卡都接著這一關，不用做了
    }
  })();
};
