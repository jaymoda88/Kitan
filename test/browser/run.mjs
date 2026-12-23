/**
 * 瀏覽器檢查。先把 game/、ui/、en/、files/ 四個小遊戲打包成 out/checks*.html（-dev 是開發版），再用找得到的瀏覽器打開。
 *
 *   npm run test:browser              用 Chromium 跑
 *   npm run test:browser -- --build   只打包。用 Safari、Firefox 打開那幾頁也會自己跑完
 *
 * 需要 playwright-core（npm install --no-save playwright-core）和它下載過的 Chromium，
 * 或用 MISE_BROWSER 指到任何一個 Chromium 系瀏覽器的執行檔。沒有的話就只打包。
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
  const files = game === 'game' ? ['checks.js', 'checks-layout.js', 'checks-api.js', 'checks-story.js'] : game === 'files' ? ['checks.js', 'checks-files.js'] : ['checks.js', 'checks-ui.js'];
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
  if (process.env.MISE_BROWSER) return process.env.MISE_BROWSER;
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

const files = [];
for (const one of [{}, { dev: true }, { game: 'ui' }, { game: 'ui', dev: true }, { game: 'en' }, { game: 'files' }]) files.push(await buildPage(one));
const [file, devFile, uiFile, uiDevFile, enFile, filesFile] = files;
const tool = process.argv.includes('--build') ? null : await playwright();
if (!tool) {
  console.log(`已打包：\n${files.join('\n')}\n${process.argv.includes('--build') ? '' : '找不到 playwright-core，所以沒有自動跑。'}用瀏覽器打開這幾頁，結果會直接顯示。`);
} else {
  /** 一頁一個瀏覽器，同時跑。tail 接在網址後面，# 是要跑哪幾項。 */
  const run = async (one, tail = '') => {
    const browser = await tool.chromium.launch({ executablePath: findBrowser(), args: ['--no-sandbox', '--single-process'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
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
  const results = (await Promise.all([run(file, '#1,2,4,5,6'), run(file, '#7,8,9,10,11,13'), run(file, '#12,14,15'), run(devFile), run(uiFile), run(uiDevFile), run(uiDevFile, '?start=倉庫#start'), run(enFile), run(filesFile)])).flat();
  for (const { ok, name, why } of results) console.log(`${ok ? '✓' : '✗'} ${name}${why ? `\n    ${why}` : ''}`);
  if (results.some((one) => !one.ok)) process.exitCode = 1;
}
