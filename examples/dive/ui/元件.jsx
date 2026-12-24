/**
 * 「下潛」用到的 React 元件。動畫來自 react-bits/，這裡只決定它們在遊戲裡是什麼、顏色跟著哪一套畫面。
 * 劇本和選項照舊寫在 story/，這些元件只是換了長相，所以回上一步、存檔、mise check 都不用另外處理。
 */
import { useEffect, useRef, useState } from 'react';
import { useApi, useGame } from 'mise-engine/react';
import BranchedMenu from './react-bits/BranchedMenu.jsx';
import DecryptedText from './react-bits/DecryptedText.jsx';
import HoldButton from './react-bits/HoldButton.jsx';
import LatticeLoader from './react-bits/LatticeLoader.jsx';
import Radar from './react-bits/Radar.jsx';
import RefineFrame from './react-bits/RefineFrame.jsx';
import ScrubField from './react-bits/ScrubField.jsx';
import SloshGauge from './react-bits/SloshGauge.jsx';
import SpringCheck from './react-bits/SpringCheck.jsx';
import SquishSwitch from './react-bits/SquishSwitch.jsx';
import { use色, 淺 } from './色.js';
import './元件.css';

const 安靜 = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 另外三套畫面都是直角，只有簡潔有圓角。 */
const 有角 = (layout) => ['規格', '直排', '海報'].includes(layout);
const 秒 = (十分之一) => `${(十分之一 / 10).toFixed(1)} 秒`;

/** groups.零件：四樣零件變成打勾的清單。勾下去就是選了劇本裡的「裝上」或「拆下」。 */
export function 裝備({ items, choose }) {
  const { E } = useApi();
  const 選項 = useGame(items);
  const 裝 = useGame((S) => S.裝);
  const 海報 = useGame((S) => S._layout === '海報');
  const 角 = useGame((S) => 有角(S._layout));
  return (
    <div className="裝備">
      {Object.entries(E.data.零件).map(([名, { 重, 說明 }]) => {
        const 項 = 選項.find((one) => one.label.endsWith(名));
        return (
          <SpringCheck
            key={名}
            checked={裝.includes(名)}
            disabled={!項 || Boolean(項.locked)}
            onChange={() => choose(項.id)}
            ariaLabel={`${名}，重 ${重}。${項?.locked || 說明}`}
            label={<><b>{名}</b><small>{項?.locked || 說明}</small><i>{重}</i></>}
            strike="none"
            doneOpacity={1}
            color="var(--m-text)"
            fillColor="var(--m-accent)"
            checkColor="var(--m-on-accent)"
            boxSize={海報 ? 34 : 22}
            boxRadius={角 ? 0 : 6}
            fontSize={海報 ? 34 : 16}
          />
        );
      })}
    </div>
  );
}

/** groups.出發：不能回頭的事要按住才算數。數字鍵照樣可以直接選。 */
export function 按住({ items, choose }) {
  const { signal } = useApi();
  const 選項 = useGame(items);
  const 方 = useGame((S) => 有角(S._layout));
  const 直 = useGame((S) => S._layout === '直排');
  return 選項.map(({ id, label, locked }) => (
    <div className="按住" key={label}>
      <HoldButton
        size="lg"
        fillDirection={直 ? 'up' : 'right'}
        holdTime={900}
        resetAfter={900}
        radius={方 ? 0 : 8}
        disabled={Boolean(locked)}
        doneLabel="放開了"
        hintText="按住約一秒"
        backgroundColor="var(--m-raise-2)"
        textColor="var(--m-text)"
        fillColor="var(--m-accent)"
        fillTextColor="var(--m-on-accent)"
        glow={false}
        onHold={() => setTimeout(() => signal.aborted || choose(id), 安靜() ? 0 : 320)}
      >
        按住，{label}
      </HoldButton>
      <small>{locked}</small>
    </div>
  ));
}

/** @mount 聲納：離開海溝就停下來，不在背景一直畫。 */
export function 聲納() {
  const { isCut } = useApi();
  const 深度 = useGame((S) => S.深度);
  const 在這 = useGame((S) => S._passage === '海溝');
  const 框 = useRef(null);
  const 色 = use色(框);
  const 靜 = useRef(isCut());
  const [聽到, 設] = useState(靜.current);
  useEffect(() => {
    if (靜.current || 安靜()) {
      靜.current = false;
      設(true);
      return undefined;
    }
    設(false);
    const 等 = setTimeout(() => 設(true), 2600);
    return () => clearTimeout(等);
  }, [深度]);
  return (
    <div className="聲納" ref={框}>
      <div className="聲納幕" role="img" aria-label="聲納畫面">
        {色 && <Radar key={色.accent + 色.bg} color={色.accent} lightMode={淺(色.bg)} speed={1.6} targets={深度 >= 1700 ? 9 : 深度 >= 1300 ? 4 : 2} clutter={0.2} scale={0.96} grain={0} gridOpacity={淺(色.bg) ? 2 : 1} glow={0.3} brightness={0.9} paused={!在這 || 安靜()} mouseInteraction={false} intro={false} />}
      </div>
      <LatticeLoader
        status={聽到 ? 'done' : 'working'}
        label="等回音"
        workingText="等回音"
        doneLabel={深度 >= 1700 ? '底下是平的，有東西排成一圈' : '兩邊是壁，中間是空的'}
        pattern="ripple"
        showTimer={false}
        color="var(--m-text)"
        doneColor="var(--m-accent)"
        fontSize={15}
        secondsText={秒}
      />
    </div>
  );
}

/** @mount 壓載艙：水位就是深度。下潛的時候會晃。 */
export function 壓載艙() {
  const 水 = useGame((S) => Math.round(S.深度 / 20));
  const 圓 = useGame((S) => !有角(S._layout));
  const 框 = useRef(null);
  const 色 = use色(框);
  return (
    <div className="壓載艙" ref={框}>
      {色 && <SloshGauge key={色.accent + 色.bg} value={水} width={76} height={148} radius={圓 ? 10 : 0} ticks={4} liquidColor={色.accent} glassColor={色['raise-2']} ariaLabel="壓載水" />}
      <small>壓載水</small>
    </div>
  );
}

/** @mount 照片：剛拍的才顯影，讀檔回來就是洗好的。 */
export function 照片({ 圖 }) {
  const { asset, isCut } = useApi();
  const [步, 走] = useState(() => (isCut() || 安靜() ? 3 : 0));
  useEffect(() => {
    if (步 >= 3) return undefined;
    const 等 = setTimeout(() => 走(步 + 1), [500, 1600, 1100][步]);
    return () => clearTimeout(等);
  }, [步]);
  return (
    <RefineFrame
      className="照片"
      status={['queued', 'generating', 'refining', 'complete'][步]}
      labels={{ queued: '等底片', generating: '顯影', refining: '定影', complete: '洗好了' }}
      aspectRatio="16 / 10"
      width={460}
      radius={0}
      background="var(--m-raise-2)"
      color="var(--m-text)"
    >
      <img src={asset(圖)} alt="海底的石柱，排成一圈一圈的方形" />
    </RefineFrame>
  );
}

/** {fx 收訊}…{/fx}：無線電從雜訊慢慢變清楚。讀檔回來就直接是清楚的。 */
export function 收訊({ text }) {
  const { isCut } = useApi();
  const [清楚] = useState(isCut);
  if (清楚) return text;
  return <DecryptedText text={text} animateOn="view" sequential speed={55} useOriginalCharsOnly encryptedClassName="雜訊" />;
}

/** controls.toggle：設定裡的每一個開關 */
export function 開關({ label, get, set }) {
  const 開 = useGame(get);
  return (
    <span className="設定列">
      <span aria-hidden="true">{label}</span>
      <SquishSwitch checked={開} onChange={set} ariaLabel={label} width={52} height={28} radius={14} trackColor="var(--m-line)" trackOnColor="var(--m-accent)" thumbColor="var(--m-text)" thumbOnColor="var(--m-on-accent)" />
    </span>
  );
}

/** controls.range：可以拖、可以打字、可以按方向鍵 */
export function 拖曳({ label, min, max, step, get, set }) {
  const 值 = useGame(get);
  const 倍 = max <= 2 ? 100 : 1; // 0 到 1 的音量寫成百分比
  const 整 = (n) => Math.round(n * 倍 * 1000) / 1000;
  return <ScrubField label={label} size="lg" value={整(值)} min={整(min)} max={整(max)} step={整(step)} suffix={倍 === 100 ? '%' : ''} accent="var(--m-text)" chipColor="var(--m-raise-2)" onChange={(n) => set(n / 倍)} />;
}

const 手冊頁 = {
  燈: ['燈.svg', '兩盞，左右各一。照得到八公尺。海底的雪會反光，開太亮反而看不遠。'],
  手臂: ['手臂.svg', '夾子有三段力道。第一段夾雞蛋，第三段剪鋼索。沒有第四段，請不要再轉。'],
  電池: ['電池.svg', '多撐一倍時間。冷的時候會少一點，所以下去之前先放在室內。'],
  裝甲: ['裝甲.svg', '觀景窗外再加一圈鋼。擋得住擦撞，擋不住你一直擦撞。'],
  注水: [null, '開閥，水進壓載艙，艇就往下。右邊那一格水位會跟著深度走。'],
  貼壁: [null, '比走中間省電，也比較快。殼會響。響一聲是正常的，連著響就離遠一點。'],
  上浮: [null, '把水吹出去。上來比下去快，耳朵會痛。吞口水。'],
  回音: [null, '亮點是有東西，暗的是空的。等它轉完一圈再相信它。'],
};
const 目錄 = [
  { label: '零件', children: ['燈', '手臂', '電池', '裝甲'].map((名) => ({ label: 名, value: 名 })) },
  { label: '操作', children: ['注水', '貼壁', '上浮'].map((名) => ({ label: 名, value: 名 })) },
  { label: '聲納', children: [{ label: '怎麼看回音', value: '回音' }] },
];

/** 手冊視窗：左邊是會長出枝條的目錄，右邊是那一頁 */
export function 手冊() {
  const { asset } = useApi();
  const [頁, 翻] = useState('燈');
  const [圖, 字] = 手冊頁[頁];
  return (
    <div className="手冊">
      <BranchedMenu items={目錄} onSelect={翻} color="var(--m-text)" accentColor="var(--m-accent)" lineColor="var(--m-line)" width={180} rowHeight={44} fontSize={16} />
      <article key={頁} aria-live="polite">
        <h3>{目錄.flatMap((one) => one.children).find((one) => one.value === 頁).label}</h3>
        {圖 && <div className="圖解"><img src={asset('艇.svg')} alt="" /><img src={asset(圖)} alt="" /></div>}
        <p>{字}</p>
      </article>
    </div>
  );
}
