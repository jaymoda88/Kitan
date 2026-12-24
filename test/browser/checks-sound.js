/** 路線圖第 22 項：聲音。用 sound/ 這個小遊戲跑，真的播，看 currentTime 和 volume。 */
{
  const { wait, $, same, yes, go, fresh } = globalThis.checkTools;
  // 記下引擎開過的每一個 <audio>，才看得到真的在播什麼
  const made = [];
  const Real = globalThis.Audio;
  globalThis.Audio = function (...args) {
    const audio = new Real(...args);
    made.push(audio);
    return audio;
  };
  const live = () => made.filter((audio) => !audio.paused);
  const check = (name, run) => globalThis.addCheck(name, async () => {
    await fresh();
    Kitan.settings.reset();
    const E = Kitan.engine;
    await until(() => !live().length, '前一條的聲音沒有停');
    await run(E, (words, named) => E.act(() => E.directives.get(words.split(' ')[0]).call(E, null, words.split(' ').slice(1), named ?? {})));
  }, { game: 'kitan-sound-checks' });
  const until = async (test, what, ms = 4000) => {
    for (let t = 0; t < ms; t += 20) {
      if (test()) return;
      await wait(20);
    }
    throw new Error(what);
  };
  const near = (got, want, what) => yes(Math.abs(got - want) < 0.02, `${what}：得到 ${got}，應該是 ${want}`);
  const on = (key) => until(() => (Kitan.engine.audio.info(key)?.time ?? 0) > 0.02 && !Kitan.engine.audio.info(key).fading, `「${key}」沒有出聲`);

  check('22 雨聲和海浪同時播、分開停，音量各算各的', async (E, say) => {
    say('audio 海浪 play loop', { volume: 0.4 });
    say('audio 雨 play');
    await on('海浪');
    await on('雨');
    same(live().length, 2);
    near(live()[0].volume, 0.4 * 0.7 * 0.8, '海浪');
    near(live()[1].volume, 0.5 * 0.7 * 0.8, '雨');
    yes(live().every((audio) => audio.loop), '沒有循環');
    say('audio 海浪 stop');
    await until(() => live().length === 1, '海浪停不下來');
    same([E.audio.info('海浪'), E.audio.info('雨').playing], [null, true]);
    say('audio :環境 stop');
    await until(() => !live().length, '群組停不下來');
  });

  check('22 暫停、接著播、跳到幾秒、淡入淡出多久', async (E, say) => {
    say('audio 話 play', { time: '1.5s', fade: 0 });
    await until(() => E.audio.info('話').time > 1.5, '沒有跳到 1.5 秒');
    near(live()[0].volume, 0.5 * 0.7, '自己加的音量種類');
    same([Math.round(E.audio.info('話').duration), E.audio.info('話').channel], [4, '對白']);
    say('audio 話 pause', { fade: 0 });
    await until(() => !live().length, '沒有暫停');
    const at = E.audio.info('話').time;
    await wait(150);
    // Safari 停下來時會往回修正 0.02 秒左右；真的還在播的話會多走 0.15 秒
    yes(Math.abs(E.audio.info('話').time - at) < 0.05, `暫停時還在走：${at} → ${E.audio.info('話').time}`);
    same(E.audio.info('話').paused, true);
    say('audio 話 play');
    await until(() => E.audio.info('話').time > at + 0.05, '沒有從停下的地方接著播');
    yes(E.audio.info('話').time < at + 1, '從頭開始了');
    await on('話');
    const start = performance.now();
    say('audio 話', { volume: 0, fade: '600ms' });
    await wait(250);
    yes(E.audio.info('話').fading && live()[0].volume > 0.02, '一下就沒聲音了');
    await until(() => !E.audio.info('話').fading, '淡不完');
    yes(performance.now() - start > 550, `只花了 ${performance.now() - start} 毫秒`);
    same(live()[0].muted, true);
  });

  check('22 from：從指定的音量開始淡，正在播的也會先跳過去', async (E, say) => {
    say('audio 話 play', { fade: '2s', from: 0.8, volume: 1 });
    await until(() => live().length, '沒有開始播');
    yes(live()[0].volume > 0.75 * 0.35 && live()[0].volume < 0.95 * 0.35, `一開始是 ${live()[0].volume}`);
    say('audio 話 play', { fade: '2s', from: 0.2, volume: 1 });
    await wait(60);
    yes(live()[0].volume < 0.4 * 0.35, `沒有從 0.2 開始：${live()[0].volume}`);
    say('audio 話 stop', { fade: 0 });
  });

  check('22 換背景音樂：舊的淡出、新的淡入；同一首不重來', async (E, say) => {
    say('bgm 長.wav');
    await on('bgm');
    const [first] = live();
    await wait(200);
    const at = first.currentTime;
    await go('開場音樂');
    await until(() => first.currentTime > at, '同一首沒有繼續播');
    same([live().length, live()[0] === first, first.currentTime < at + 1], [1, true, true]);
    say('bgm 海浪.wav', { fade: '300ms' });
    await until(() => live().length === 2, '沒有交疊');
    await until(() => live().length === 1, '舊的沒有停');
    same([live()[0] === first, E.audio.info('bgm').name], [false, '海浪.wav']);
  });

  check('22 播放清單：照順序、換下一首、各自的音量、播完就停', async (E, say) => {
    const heard = [];
    const off = E.on('audio', ({ what, name, key }) => key === '清單:旅店' && ['play', 'end'].includes(what) && heard.push(`${what} ${name.slice(4, 5)}`));
    say('playlist 旅店 play unloop', { fade: 0 });
    await until(() => heard.includes('play 乙'), '沒有換到第二首');
    near(live().at(-1).volume, 0.5 * 0.7 * 0.8, '第二首的音量');
    await until(() => E.audio.info('清單:旅店') === null, '播完沒有停');
    off();
    same(heard, ['play 甲', 'end 甲', 'play 乙', 'end 乙', 'play 丙', 'end 丙']);
    say('playlist 有壞的 play');
    await until(() => E.audio.info('清單:有壞的').name === 'bgm/甲.wav' && E.audio.info('清單:有壞的').playing, '壞的沒有跳過');
  });

  check('22 群組、播放清單：先載、音量、靜音、跳秒、淡入淡出、暫停，每個動作都真的有效', async (E, say) => {
    const key = '清單:旅店';
    const info = (name) => E.audio.info(name);
    say('playlist 旅店 load');
    await wait(60);
    same([info(key), live().length], [null, 0]);
    say('playlist 旅店 play', { fade: '400ms', volume: 0.5 });
    await until(() => info(key)?.playing && info(key).fading, '清單沒有淡入');
    same([info(key).paused, info(key).volume], [false, 0.5]);
    await until(() => !info(key).fading, '清單淡不完');
    say('playlist 旅店 mute');
    await until(() => live().at(-1).muted, '清單沒有靜音');
    say('playlist 旅店 unmute');
    await until(() => !live().at(-1).muted && !info(key).fading, '清單的聲音沒有回來');
    say('playlist 旅店 pause', { fade: '300ms' });
    await until(() => info(key).fading, '暫停沒有淡出');
    await until(() => info(key).paused && !info(key).playing && !live().length, '清單沒有淡出後暫停');
    say('playlist 旅店 stop', { fade: 0 });
    say('playlist 旅店 unload');
    same(info(key), null);

    const both = ['雨', '海浪'];
    say('audio :環境 play loop', { fade: 0 });
    await until(() => both.every((name) => info(name)?.playing), '群組沒有一起播');
    say('audio :環境', { volume: 0.2, time: '0.5s', fade: '400ms' });
    await wait(80);
    same(both.map((name) => [info(name).volume, info(name).fading, info(name).time >= 0.4, info(name).loop]), [[0.1, true, true, true], [0.2, true, true, true]]);
    say('audio :環境 mute');
    await until(() => live().every((audio) => audio.muted), '群組沒有靜音');
    say('audio :環境 pause', { fade: 0 });
    await until(() => both.every((name) => info(name).paused) && !live().length, '群組沒有暫停');
    say('audio :環境 stop', { fade: 0 });
    same(both.map((name) => info(name)), [null, null]);
  });

  check('22 讀檔後接回同一首、同一個清單位置；一次性的不補播', async (E, say) => {
    say('playlist 旅店 play', { fade: 0 });
    say('playlist 旅店 skip');
    say('playlist 旅店 pause');
    say('audio 雨 play');
    say('audio 話 play');
    await on('雨');
    await on('話');
    const text = Kitan.saves.export();
    await fresh();
    await until(() => !live().length, '重新開始後還在播');
    Kitan.saves.import(text);
    await on('雨');
    await wait(100);
    same([live().length, E.audio.info('清單:旅店').name, E.audio.info('清單:旅店').paused], [1, 'bgm/乙.wav', true]);
    say('playlist 旅店 play');
    await until(() => E.audio.info('清單:旅店').playing && live().length === 2, '清單沒有接著播');
  });

  check('22 回上一步：聲音跟著退', async (E, say) => {
    say('bgm 長.wav', { fade: 0 });
    await on('bgm');
    say('bgm stop');
    await until(() => !live().length, '沒有停');
    E.back();
    await on('bgm');
    E.back();
    await until(() => !live().length, '退回去還在播');
  });

  check('22 播完換段落；人走開了就不換；開著視窗會等', async (E) => {
    await go('廣播');
    await until(() => E.S._passage === '播完', '播完沒有換段落');
    E.back();
    await go('廣播');
    await go('起');
    await wait(700);
    same(E.S._passage, '起');
    await go('廣播');
    E.open('settings');
    await wait(900);
    same(E.S._passage, '廣播', '視窗開著還是換了：');
    $('dialog[open] header button').click();
    await until(() => E.S._passage === '播完', '關掉視窗後沒有換');
  });

  check('22 靜音鈕、拉音量馬上生效；作者的總音量另外算', async (E, say) => {
    say('bgm 長.wav', { fade: 0 });
    await on('bgm');
    const button = $('.m-app').shadowRoot.querySelector('#靜音鈕');
    button.click();
    await until(() => live()[0].muted, '沒有靜音');
    same([button.getAttribute('aria-pressed'), live().length], ['true', 1]);
    button.click();
    await until(() => !live()[0].muted && Math.abs(live()[0].volume - 0.56) < 0.02, '聲音沒有回來');
    Kitan.settings.set('volume.bgm', 0.4);
    await wait(200);
    near(live()[0].volume, 0.28, '拉音量');
    say('audio :master', { volume: 0.5, fade: 0 });
    await wait(60);
    near(live()[0].volume, 0.14, '總音量');
  });

  check('22 列好幾種格式時用放得出來的；全壞的會提醒，不會卡住', async (E, say) => {
    say('audio 備援 play');
    await on('備援');
    say('audio 全壞 play');
    await until(() => E.audio.info('全壞')?.failed, '沒有說放不出來');
    yes(E.warnings.some((text) => text.includes('全壞')), '沒有提醒');
    say('audio 門.wav load');
    await wait(100);
    const count = made.length;
    say('audio 門.wav play');
    await wait(60);
    same(made.slice(count).filter((audio) => audio.src).length, 0, '先載好的沒有拿來用：');
    say('sfx 長.wav');
    say('sfx 長.wav');
    await until(() => live().filter((audio) => audio.duration > 3.9).length === 2, '音效不能疊在一起');
    say('sfx stop');
    await until(() => !live().some((audio) => audio.duration > 3.9), '音效停不下來');
  });
}
