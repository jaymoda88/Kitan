/**
 * 在瀏覽器裡面跑的檢查。每一條的名稱前面是路線圖的項次。
 * 這一頁自己會跑、自己會把結果寫在畫面上，所以任何瀏覽器打開都能驗。
 */
{
  const checks = [];
  /** dev：只在開發版（kitan dev）的那一頁跑。game：給哪一個小遊戲跑。 */
  const check = (name, run, { dev = false, game = 'kitan-browser-checks' } = {}) => checks.push({ name, run, dev, game });
  const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const same = (got, want, what = '') => {
    const [a, b] = [got, want].map((value) => JSON.stringify(value));
    if (a !== b) throw new Error(`${what}得到 ${a}，應該是 ${b}`);
  };
  const yes = (value, what) => {
    if (!value) throw new Error(what);
  };
  const pick = async (label) => {
    const item = Kitan.engine.menu().find((one) => one.label === label);
    yes(item, `沒有選項「${label}」`);
    Kitan.engine.choose(item.id);
    await wait();
  };
  const go = async (name) => {
    Kitan.engine.go(name);
    await wait();
  };
  const fresh = async () => {
    Kitan.engine.start(1);
    await wait();
  };

  // ---- 1. 讀檔後內文一樣不少 ----

  const shape = () => $$('.m-log .m-entry *').map((node) => `${node.localName}${node.id ? `#${node.id}` : ''}`);
  const fullHouse = ['video', 'svg', 'circle', 'lineargradient', 'use', 'input', 'select', 'option', 'textarea', 'canvas'];

  check('1 存讀檔、重新整理後，影片、SVG、輸入框一個不少', async () => {
    await fresh();
    const before = shape();
    for (const name of fullHouse) yes(before.some((one) => one.toLowerCase().startsWith(name)), `一開始就沒有 ${name}`);
    const html = $('.m-log').innerHTML;
    await Kitan.saves.write('slot-1');
    await go('二');
    await Kitan.saves.read('slot-1');
    await wait();
    same(shape(), before, '讀檔：');
    same($('.m-log').innerHTML, html, '讀檔後的 HTML：');
    Kitan.saves.import(Kitan.saves.export(), { trusted: true }); // 重新整理走的就是這條路
    await wait();
    same($('.m-log').innerHTML, html, '重新整理後的 HTML：');
  });

  check('1 匯出再匯入後，影片、SVG、輸入框一個不少', async () => {
    await fresh();
    const before = shape();
    const attrs = () => ['#雨', '#名', '.m-log circle', '.m-log use', '.m-log select', '.m-log svg'].map((one) => $(one).cloneNode().outerHTML);
    const wanted = attrs();
    Kitan.saves.import(Kitan.saves.export());
    await wait();
    same(shape(), before);
    same(attrs(), wanted, '屬性：');
  });

  const attacks = [
    '<img src=x onerror="window.pwn=1">', '<svg onload="window.pwn=1"></svg>', '<script>window.pwn=1<\/script>',
    '<form><input name=children><input name=children><img src=x onerror="window.pwn=1"></form>',
    '<form name=body><input name=children><input name=children><img src=x onerror="window.pwn=1"></form>',
    '<form><input name=attributes><input name=attributes><input name=remove><img src=x onerror="window.pwn=1"></form>',
    '<table><form><tr><td><input name=remove><img src=x onerror="window.pwn=1"></table>',
    '<img name=body><img name=createElement><img src=x onerror="window.pwn=1">',
    '<div onclick="window.pwn=1" id=x name=body>x</div>', '<a href="java\tscript:window.pwn=1">x</a>', '<a href="&#106;avascript:window.pwn=1">x</a>',
    '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=window.pwn=1&gt;">',
    '<noscript><p title="</noscript><img src=x onerror=window.pwn=1>">', '<template><img src=x onerror="window.pwn=1"></template>',
    '<iframe srcdoc="<script>parent.pwn=1<\/script>"></iframe>', '<b style="position:fixed;inset:0">蓋住</b>', '<b style="pos\\69tion:fixed;inset:0">蓋住</b>', '<b style="--p:fixed;position:var(--p);inset:0">蓋住</b>',
    '<custom-el onfocus="window.pwn=1" tabindex=0 autofocus>x</custom-el>', '<details open ontoggle="window.pwn=1">x</details>',
    // 0.0.3 放行 SVG、影音、輸入元件之後要多擋的
    '<svg><script>window.pwn=1<\/script></svg>', '<svg><a xlink:href="javascript:window.pwn=1"><text y="9">x</text></a></svg>', '<svg><a href="java&#10;script:window.pwn=1"><text y="9">x</text></a></svg>',
    '<svg><a><animate attributeName="href" values="javascript:window.pwn=1"/><text y="9">x</text></a></svg>', '<svg><a><set attributeName="href" to="javascript:window.pwn=1"/><text y="9">x</text></a></svg>',
    '<svg><use href="data:image/svg+xml,<svg id=x xmlns=http://www.w3.org/2000/svg><script>window.pwn=1<\/script></svg>#x"/></svg>', '<svg><use href="https://example.com/a.svg#x"/></svg>',
    '<svg><foreignObject><img src=x onerror="window.pwn=1"></foreignObject></svg>', '<svg></p><style><a id="</style><img src=1 onerror=window.pwn=1>">',
    '<svg><title><img src=x onerror="window.pwn=1"></title></svg>', '<svg><desc><style><img src="</style><img src=x onerror=window.pwn=1>"></style></desc></svg>', '<svg><circle fill="url(https://example.com/x)" r="1" onbegin="window.pwn=1"/></svg>',
    '<video src=x onerror="window.pwn=1"></video>', '<video><source src=x onerror="window.pwn=1"></video>', '<audio src="javascript:window.pwn=1" onloadstart="window.pwn=1"></audio>',
    '<input autofocus onfocus="window.pwn=1">', '<button formaction="javascript:window.pwn=1">x</button>', '<img name="querySelector" src="x"><img src=x onerror="window.pwn=1">', '<select><option><style></option></select><img src=x onerror=window.pwn=1></style>',
    '<object data="javascript:window.pwn=1"></object>', '<embed src="javascript:window.pwn=1">', '<link rel=stylesheet href="data:text/css,*{position:fixed}">', '<img srcset="javascript:window.pwn=1 1x">',
  ];

  check(`1 ${attacks.length} 種藏在存檔檔案裡的攻擊都進不來`, async () => {
    await fresh();
    const good = Kitan.saves.export();
    const found = [];
    for (const bad of attacks) {
      const save = JSON.parse(good);
      Object.assign(save.state._log[0], { html: bad, label: bad });
      save.state.簡介 = bad;
      try {
        Kitan.saves.import(JSON.stringify(save));
        await wait(8);
        await pick('看');
      } catch (error) {
        found.push(`${bad} → ${error.message}`);
      }
      const all = $$('.m-log *');
      const live = all.flatMap((node) => [...node.attributes].filter(({ name, value }) => /^on|^srcdoc$/i.test(name) || /javascript:/i.test(value.replace(/\s/g, ''))).map(({ name }) => name));
      const outside = all.filter((node) => /^(use|link|object|embed|iframe|script|style|foreignobject|set)$/i.test(node.localName));
      const fixed = all.some((node) => getComputedStyle(node).position === 'fixed');
      if (window.pwn || live.length || outside.some((node) => node.localName !== 'use' || !(node.getAttribute('href') ?? '#').startsWith('#')) || fixed) found.push(`${bad} → ${JSON.stringify({ pwn: window.pwn, live, fixed, outside: outside.map((node) => node.outerHTML) })}`);
      delete window.pwn;
    }
    Kitan.saves.import(good);
    same(found, []);
  });

  check('1 內文裡的連結用到變數時，javascript: 會被拿掉', async () => {
    await fresh();
    same($('#壞連結').getAttribute('href'), '');
    yes(Kitan.engine.warnings.some((text) => text.includes('這個網址會執行程式')), '沒有留下警告');
  });

  // ---- 2. 圖片和影片路徑自動對 ----

  const loaded = async (image) => {
    for (let i = 0; i < 50 && !(image.complete && image.naturalWidth); i++) await wait(20);
    return image.naturalWidth;
  };

  check('2 圖片、影片、底圖的短路徑都對得到檔案', async () => {
    await fresh();
    const [cloth, red] = $$('.m-log img');
    yes([3, 8].includes(await loaded(cloth)), `srcset 選到的圖寬 ${cloth.naturalWidth}`); // 瀏覽器自己挑 1x 或 2x
    same([await loaded(red), red.alt], [8, '紅色']);
    const real = (url) => /^data:|\/assets\//.test(url);
    yes(real($('#雨').src) && real($('#雨').poster), `影片：${$('#雨').src.slice(0, 40)}`);
    yes(/url\("(data:|assets|.*\/assets\/)/.test($('.m-log i').style.backgroundImage), `底圖：${$('.m-log i').style.backgroundImage.slice(0, 40)}`);
    for (let i = 0; i < 50 && !$('#雨').videoWidth; i++) await wait(20);
    same($('#雨').videoWidth, 16, '影片寬度：');
  });

  check('2 存檔只存短路徑；換了變數，即時區塊的圖會跟著換', async () => {
    await fresh();
    const file = Kitan.saves.export();
    yes(!file.includes('base64') && file.includes('圖/紅.png'), '存檔裡有 base64');
    await go('二');
    same(await loaded($('.即時圖')), 6);
    Kitan.engine.act(() => { Kitan.engine.S.衣 = '紅'; });
    await wait();
    same(await loaded($('.即時圖')), 8);
    same(Kitan.engine.warnings.filter((text) => text.includes('素材「圖')), []);
  });

  check('4 @live 放在 <svg> 和 <table> 裡都畫得出來，會跟著數值變', async () => {
    await fresh();
    await go('二');
    const read = () => [$('#圖表 rect').getAttribute('width'), $('#圖表 rect').namespaceURI.endsWith('svg'), $('#表 td').textContent, $('#表').contains($('#表 td')), $('#表').previousElementSibling?.localName];
    same(read(), ['1', true, '1', true, 'p']);
    await pick('加');
    same(read().slice(0, 3), ['2', true, '2']);
  });

  globalThis.addCheck = check;
  globalThis.checkTools = { wait, $, $$, same, yes, pick, go, fresh, loaded };

  globalThis.runChecks = async () => {
    for (let i = 0; i < 100 && !globalThis.Kitan?.engine; i++) await wait(30);
    const results = [];
    const errors = [];
    addEventListener('error', (event) => event.message && errors.push(event.message));
    // 網址後面加 #5 或 #1,2 就只跑那幾項
    const only = location.hash.slice(1).split(',').filter(Boolean);
    for (const { name, run } of checks.filter((one) => one.dev === Kitan.engine.dev && one.game === Kitan.engine.config.id && (!only.length || only.includes(one.name.split(' ')[0])))) {
      globalThis.checkNow = name;
      try {
        await run();
        results.push({ name, ok: true });
      } catch (error) {
        results.push({ name, ok: false, why: error.message });
      }
    }
    if (errors.length) results.push({ name: '頁面沒有錯誤', ok: false, why: errors.join('；') });
    globalThis.checkResults = results;
    const failed = results.filter((one) => !one.ok);
    const box = document.createElement('pre');
    box.id = 'check-results';
    box.style.cssText = 'position:fixed;inset:0;z-index:99;margin:0;padding:12px;overflow:auto;background:#fff;color:#000;font:13px/1.5 monospace;white-space:pre-wrap';
    box.textContent = `${failed.length ? '有錯' : '全部通過'}：${results.length - failed.length}/${results.length}\n${navigator.userAgent}\n\n${results.map((one) => `${one.ok ? '✓' : '✗'} ${one.name}${one.why ? `\n    ${one.why}` : ''}`).join('\n')}`;
    document.body.append(box);
    document.title = box.textContent.split('\n')[0];
    return results;
  };
}
