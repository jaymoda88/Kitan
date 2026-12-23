/** jQuery：便條板。vendor/ 的傳統 script 先執行，所以掛載時 jQuery 已經是全域變數。@mount 便條 */
export function notes(el, { E, S, settings, effect, cleanup }) {
  const $ = globalThis.jQuery;
  const $list = $('<ul class="lib-notes">');
  const $input = $('<input class="lib-note-input" maxlength="20" placeholder="寫一張便條" aria-label="便條內容">');
  const $form = $('<form class="lib-note-form">').append($input, '<button class="m-button">貼上</button>');
  $(el).append($list, $form);

  $form.on('submit', (event) => {
    event.preventDefault();
    const text = $input.val().trim();
    if (!text) return;
    $input.val('');
    E.act(() => E.fn.貼便條(E, text)); // 改狀態一律走回合，才進得了存檔、退得回去
  });

  let before = null;
  effect(() => {
    const all = [...S.便條];
    $list.find('li').stop(true);
    $list.empty().append(all.map((text) => $('<li>').text(text))); // .text() 會跳脫，玩家寫的標籤不會生效
    const added = before !== null && S._turn > before;
    before = S._turn;
    if (added && settings.get('motion') !== 'off') $list.find('li').last().hide().slideDown(220);
  });
  // 節點由引擎移除；jQuery 自己記的事件、資料與動畫佇列要請 jQuery 收。
  cleanup(() => {
    $list.find('li').stop(true);
    $(el).empty();
  });
}
