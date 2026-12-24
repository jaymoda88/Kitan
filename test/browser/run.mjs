/**
 * 瀏覽器檢查。先把 game/、ui/、en/、files/、sound/、presets/、react/、lang/、health/、stage/ 十個小遊戲打包成 out/checks*.html（-dev 是開發版），再用找得到的瀏覽器打開。
 *
 *   npm run test:browser              用 Chromium 跑
 *   npm run test:browser -- --only=lang,react   只跑其中幾頁
 *   npm run test:browser -- --build   只打包。用 Safari、Firefox 打開那幾頁也會自己跑完
 *
 * 需要 playwright-core（npm install --no-save playwright-core）和它下載過的 Chromium，
 * 或用 KITAN_BROWSER 指到任何一個 Chromium 系瀏覽器的執行檔。沒有的話就只打包。
 */
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundle, openProject, safeScript, toHtml } from '../../tools/project.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function buildPage({ dev = false, game = 'game' } = {}) {
  const project = await openProject(path.join(here, game));
  const files = game === 'game' ? ['checks.js', 'checks-layout.js', 'checks-api.js', 'checks-story.js'] : game === 'presets' ? ['checks.js', 'checks-presets.js'] : game === 'lang' ? ['checks-lang.js'] : game === 'react' ? ['checks.js', 'checks-react.js'] : game === 'sound' ? ['checks.js', 'checks-sound.js'] : game === 'files' ? ['checks.js', 'checks-files.js'] : game === 'health' ? ['checks.js', 'checks-health.js'] : game === 'stage' ? ['checks.js', 'checks-stage.js'] : ['checks.js', 'checks-ui.js'];
  const parts = await Promise.all(files.map((name) => readFile(path.join(here, name), 'utf8')));
  // 文件「常用的 class」表格裡寫到的，頁面上都要找得到。
  const table = /\| class \| 是什麼 \|([\s\S]*?)\n\n/.exec(await readFile(path.join(here, '../../docs/layout.md'), 'utf8'))[1];
  const classes = [...new Set([...table.matchAll(/`\.([\w-]+)`/g)].map((match) => match[1]))];
  const script = safeScript(`const DOC_CLASSES = ${JSON.stringify(classes)};\n${parts.join('\n')}`);
  const html = toHtml(project, await bundle(project, { dev }), `<script>${script}\nrunChecks();</script>`);
  const file = path.join(here, 'out', `checks${game === 'game' ? '' : `-${game}`}${dev ? '-dev' : ''}.html`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
  return file;
}

function findBrowser() {
  if (process.env.KITAN_BROWSER) return process.env.KITAN_BROWSER;
  const cache = path.join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(cache)) return undefined;
  const shell = readdirSync(cache).filter((name) => name.startsWith('chromium_headless_shell-')).sort().at(-1);
  return shell && path.join(cache, shell, `chrome-headless-shell-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}`, 'chrome-headless-shell');
}

async function playwright() {
  const from = [import.meta.url, ...(process.env.PLAYWRIGHT_FROM ? [pathToFileURL(`${process.env.PLAYWRIGHT_FROM}/`).href] : [])];
  for (const base of from) {
    try {
      return createRequire(base)('playwright-core');
    } catch {
      // 換下一個地方找
    }
  }
  return null;
}

/** 每一頁的名字，和它怎麼打包。 */
const PAGES = { game: {}, dev: { dev: true }, ui: { game: 'ui' }, uiDev: { game: 'ui', dev: true }, en: { game: 'en' }, files: { game: 'files' }, sound: { game: 'sound' }, presets: { game: 'presets' }, react: { game: 'react' }, lang: { game: 'lang' }, health: { game: 'health' }, stage: { game: 'stage' } };
const only = process.argv.find((one) => one.startsWith('--only='))?.slice(7).split(',') ?? Object.keys(PAGES);
const pages = Object.fromEntries(await Promise.all(only.map(async (name) => [name, await buildPage(PAGES[name])])));
const files = Object.values(pages);
const tool = process.argv.includes('--build') ? null : await playwright();
if (!tool) {
  console.log(`已打包：\n${files.join('\n')}\n${process.argv.includes('--build') ? '' : '找不到 playwright-core，所以沒有自動跑。'}用瀏覽器打開這幾頁，結果會直接顯示。`);
} else {
  /** 一頁一個瀏覽器，同時跑。tail 接在網址後面，# 是要跑哪幾項。 */
  const run = async (one, tail = '', viewport = { width: 1300, height: 800 }) => {
    const browser = await tool.chromium.launch({ executablePath: findBrowser(), args: ['--no-sandbox', '--single-process', ...(one === pages.sound ? ['--autoplay-policy=no-user-gesture-required'] : [])] });
    try {
      const page = await browser.newPage({ viewport });
      const heard = [];
      page.on('pageerror', (error) => heard.push(error.message));
      page.on('console', (message) => message.type() === 'error' && heard.push(message.text().slice(0, 300)));
      await page.goto(`${pathToFileURL(one).href}${tail}`);
      return await page
        .waitForFunction(() => globalThis.checkResults, null, { timeout: 25000 })
        .then(() => page.evaluate(() => globalThis.checkResults))
        .catch(async () => [{ ok: false, name: `25 秒內沒有跑完，停在：${await page.evaluate(() => globalThis.checkNow ?? '還沒開始')}`, why: heard.join('\n') }]);
    } finally {
      await browser.close();
    }
  };
  /** 瀏覽器不准一開就出聲：要等玩家點一下。只有真的滑鼠算數，所以從外面點。 */
  const blocked = async (one) => {
    const name = '22 瀏覽器擋住聲音時，點一下就開始播';
    const browser = await tool.chromium.launch({ executablePath: findBrowser(), args: ['--no-sandbox', '--single-process', '--autoplay-policy=document-user-activation-required'] });
    try {
      const page = await browser.newPage();
      // page.evaluate 本身就算玩家點過，所以點之前的樣子要網頁自己記下來
      await page.addInitScript(() => {
        const timer = setInterval(() => {
          if (!globalThis.checkResults) return;
          clearInterval(timer);
          document.querySelector('#check-results').remove();
          Kitan.engine.go('開場音樂');
          setTimeout(() => (globalThis.before = Kitan.engine.audio.info('bgm')), 400);
        }, 50);
      });
      await page.goto(`${pathToFileURL(one).href}#沒有這一項`);
      await page.waitForTimeout(1500);
      await page.mouse.click(5, 5);
      await page.waitForTimeout(500);
      const [before, after] = await page.evaluate(() => [globalThis.before, Kitan.engine.audio.info('bgm')]);
      const ok = before.time === 0 && !before.playing && after.playing && after.time > 0;
      return [{ ok, name, why: ok ? '' : JSON.stringify({ before, after }) }];
    } finally {
      await browser.close();
    }
  };
  /** 哪一頁要怎麼跑。 */
  const jobs = {
    game: [['#1,2,4,5,6'], ['#7,8,9,10,11,13'], ['#12,14,15,26']], dev: [[]], ui: [[]], uiDev: [[], ['?start=倉庫#start']], en: [[]], files: [[]], sound: [[]],
    presets: [[], ['', { width: 390, height: 780 }]], react: [[]], lang: [[]], health: [[]], stage: [[], ['', { width: 390, height: 780 }]],
  };
  const results = (await Promise.all([...only.flatMap((name) => jobs[name].map((job) => run(pages[name], ...job))), ...(pages.sound ? [blocked(pages.sound)] : [])])).flat();
  for (const { ok, name, why } of results) console.log(`${ok ? '✓' : '✗'} ${name}${why ? `\n    ${why}` : ''}`);
  if (results.some((one) => !one.ok)) process.exitCode = 1;
}
