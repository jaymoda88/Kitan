import { animate, createScope, stagger } from 'animejs';
import { make } from 'mise-engine';

/** anime.js：一排會跳的方塊。@mount 方塊 */
export function blocks(el, { on, settings, cleanup }) {
  const row = make('div', 'lib-blocks');
  row.setAttribute('aria-hidden', 'true');
  row.append(...Array.from({ length: 15 }, () => make('i')));
  const again = make('button', 'm-button', '從頭播放');
  again.type = 'button';
  el.append(row, again);

  let scope = null;
  const stop = () => {
    scope?.revert(); // 停掉動畫，也把 anime.js 寫上去的行內樣式還原
    scope = null;
  };
  const play = () => {
    stop();
    const still = settings.get('motion') === 'off';
    again.disabled = still;
    if (still) return;
    scope = createScope({ root: row }).add(() => {
      animate('i', { y: -22, rotate: 90, duration: 620, ease: 'inOutQuad', loop: true, alternate: true, delay: stagger(55, { from: 'center' }) });
    });
  };

  again.addEventListener('click', play);
  on('settings', play); // 玩家在設定裡關掉動態時，立刻停
  cleanup(stop);
  play();
}
