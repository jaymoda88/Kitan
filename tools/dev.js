import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { ENGINE, bundle, mimeOf, toHtml } from './project.js';

const RELOAD = `<script>new EventSource('/__mise').addEventListener('change',()=>location.reload())</script>`;
const page = (message) =>
  `<!doctype html><meta charset="utf-8"><title>編譯失敗</title><body style="background:#10191b;color:#e6e2d4;font:16px/1.8 system-ui;padding:40px"><h1 style="font-size:20px">劇本還不能執行</h1><pre style="white-space:pre-wrap;color:#e8a08c">${message.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</pre><p>修好存檔後會自動重新整理。</p>${RELOAD}`;

/** 開發伺服器：存檔就重新整理，遊戲進度會留著。 */
export async function serve(project, port) {
  let html = '';
  const clients = new Set();

  const rebuild = async () => {
    const start = performance.now();
    try {
      const built = await bundle(project, { inline: false, dev: true });
      html = toHtml(project, built, RELOAD);
      console.log(`✓ ${Math.round(performance.now() - start)} ms`);
      for (const note of built.notes) console.log(`・ ${note}`);
    } catch (error) {
      html = page(error.message);
      console.error(`✗ ${error.friendly ? error.message : error.stack}`);
    }
    for (const client of clients) client.write('event: change\ndata: 1\n\n');
  };
  await rebuild();

  let timer;
  const onChange = (_, file) => {
    if (!file || /(^|[\\/])(dist|node_modules|\.)/.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(rebuild, 60);
  };
  watch(project.root, { recursive: true }, onChange);
  watch(path.join(ENGINE, 'src'), { recursive: true }, onChange);

  const assets = path.join(project.root, 'assets');
  const server = createServer(async (request, response) => {
    const url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (url === '/__mise') {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      response.write(':ok\n\n');
      clients.add(response);
      request.on('close', () => clients.delete(response));
      return;
    }
    if (url === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(html);
      return;
    }
    const file = path.join(project.root, url);
    if (url.startsWith('/assets/') && file.startsWith(assets + path.sep)) {
      const data = await readFile(file).catch(() => null);
      if (data) {
        response.writeHead(200, { 'content-type': mimeOf(file), 'cache-control': 'no-store' });
        response.end(data);
        return;
      }
    }
    response.writeHead(404).end();
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  console.log(`${project.title}：http://localhost:${port}`);
}
