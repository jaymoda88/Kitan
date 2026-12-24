import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeScript } from './project.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'showcase/dist/index.html');

export async function buildShowcase() {
  // 1. 編出給 Playground iframe 與匯出單檔 HTML 用的乾淨執行期（含編譯器與預設樣式）
  const runtime = await build({
    stdin: {
      contents: `
        import { boot } from ${JSON.stringify(path.join(ROOT, 'src/index.js'))};
        import { compileNow } from ${JSON.stringify(path.join(ROOT, 'src/core/lang.js'))};
        import { ja } from ${JSON.stringify(path.join(ROOT, 'src/strings/ja.js'))};
        import { ko } from ${JSON.stringify(path.join(ROOT, 'src/strings/ko.js'))};
        import ${JSON.stringify(path.join(ROOT, 'src/style/kitan.css'))};
        import ${JSON.stringify(path.join(ROOT, 'src/style/presets.css'))};
        globalThis.KitanRuntime = { boot, compileNow, packs: { ja, ko } };
      `,
      resolveDir: ROOT,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    target: ['chrome111', 'safari16.4', 'firefox121'],
    minify: true,
    outdir: path.join(ROOT, 'showcase/dist/runtime'),
  });
  const runtimeJs = runtime.outputFiles.find((f) => f.path.endsWith('.js'))?.text ?? '';
  const runtimeCss = runtime.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';

  // 2. 編出 Showcase 主頁（React 19 + 套件 + Kitan Core）
  const app = await build({
    entryPoints: [path.join(ROOT, 'showcase/main.jsx')],
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    target: ['chrome111', 'safari16.4', 'firefox121'],
    minify: true,
    outdir: path.join(ROOT, 'showcase/dist/app'),
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff2': 'dataurl' },
  });
  const appJs = app.outputFiles.find((f) => f.path.endsWith('.js'))?.text ?? '';
  const appCss = app.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';

  // React Bits 的授權要求帶著聲明一起發布
  const credit = await readFile(path.join(ROOT, 'showcase/kit/LICENSE.md'), 'utf8');
  const html = `<!doctype html>
<!--
Animated components in this page: React Bits, https://reactbits.dev

${credit.replaceAll('--', '- -').trim()}
-->
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kitan Engine 0.1.0 — UI/UX Showcase &amp; Live Playground</title>
<style>${appCss.replace(/<\/(style)/gi, '<\\/$1')}</style>
</head>
<body>
<div id="root"></div>
<script>${safeScript(`globalThis.__KITAN_RUNTIME_JS__=${JSON.stringify(runtimeJs)};globalThis.__KITAN_RUNTIME_CSS__=${JSON.stringify(runtimeCss)};`)}</script>
<script>${safeScript(appJs)}</script>
</body>
</html>
`;
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, html);
  return { file: OUT, bytes: Buffer.byteLength(html) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const res = await buildShowcase();
  console.log(`${res.file}\n${Math.round(res.bytes / 1024)} KB`);
  if (process.argv.includes('--serve')) {
    const port = 4174;
    const body = await readFile(res.file);
    createServer((_req, resp) => {
      resp.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      resp.end(body);
    }).listen(port, '127.0.0.1', () => console.log(`Showcase: http://localhost:${port}`));
  }
}
