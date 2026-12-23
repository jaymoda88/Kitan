import { CategoryScale, Chart, Legend, LineController, LineElement, LinearScale, PointElement, Tooltip } from 'chart.js';
import { make } from 'mise-engine';

Chart.register(CategoryScale, Legend, LineController, LineElement, LinearScale, PointElement, Tooltip);

/** chart.js：亮度與人潮的走勢，跟著狀態更新。 */
export function trend(el, { E, S, settings, effect, cleanup }) {
  const box = make('div', 'lib-trend'); // chart.js 量的是外框，所以外框要有固定高度
  const canvas = make('canvas');
  canvas.setAttribute('role', 'img');
  box.append(canvas);
  el.append(box);

  const css = getComputedStyle(el);
  const [ink, line, surface] = ['--m-muted', '--m-line', '--m-bg'].map((name) => css.getPropertyValue(name).trim());
  const series = ['亮度', '人潮'].map((id) => ({
    label: id,
    data: [],
    borderColor: E.schema[id].color,
    backgroundColor: E.schema[id].color,
    pointBorderColor: surface,
    borderWidth: 2,
    borderJoinStyle: 'round',
    clip: 8, // 端點落在 0 或 100 時不要被切掉一半
    pointBorderWidth: 2,
    pointRadius: ({ dataIndex, dataset }) => (dataIndex === dataset.data.length - 1 ? 5 : 0), // 只標出現在
    pointHoverRadius: 5,
  }));

  const chart = new Chart(canvas, {
    type: 'line',
    data: { labels: [], datasets: series },
    options: {
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      font: { family: css.fontFamily, size: 13 },
      color: ink,
      layout: { padding: { top: 4, right: 8 } },
      scales: {
        x: { title: { display: true, text: '第幾步', color: ink }, ticks: { color: ink, maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false }, border: { color: line } },
        y: { min: 0, max: 100, ticks: { color: ink, stepSize: 25 }, grid: { color: line }, border: { display: false } },
      },
      plugins: { legend: { align: 'start', labels: { color: ink, boxWidth: 12, boxHeight: 2 } } },
    },
  });

  effect(() => {
    // 給套件的一律是複本。套件會在陣列上動手腳，不要把 S 裡的陣列直接交出去。
    const rows = S.走勢.map(({ 步, 亮度, 人潮 }) => ({ 步, 亮度, 人潮 }));
    chart.data.labels = rows.map((row) => row.步);
    for (const set of chart.data.datasets) set.data = rows.map((row) => row[set.label]);
    chart.update(settings.get('motion') === 'off' ? 'none' : undefined);
    const last = rows.at(-1);
    canvas.setAttribute('aria-label', last ? `走勢圖，第 ${last.步} 步：亮度 ${last.亮度}，人潮 ${last.人潮}` : '走勢圖，還沒有資料');
  });
  cleanup(() => chart.destroy());
}
