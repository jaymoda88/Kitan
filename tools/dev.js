import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { mapPage } from './map.js';
import { ENGINE, bundle, mimeOf, readStory, storyFiles, toHtml } from './project.js';

const RELOAD = `<script>new EventSource('/__mise').addEventListener('change',()=>location.reload())</script>`;
/** 是不是用本機的名字連進來的。 */
export const isLocal = (host = '') => /^(?:(?:[\w-]+\.)*localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
const page = (message) =>
  `<!doctype html><meta charset="utf-8"><title>編譯失敗</title><body style="background:#10191b;color:#e6e2d4;font:16px/1.8 system-ui;padding:40px"><h1 style="font-size:20px">劇本還不能執行</h1><pre style="white-space:pre-wrap;color:#e8a08c">${message.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</pre><p>修好存檔後會自動重新整理。</p>${RELOAD}`;

/**
 * 開發伺服器：存檔就重新整理，遊戲進度會留著。
 *   /                 遊戲。網址加 ?start=廚房 就從那一段開始
 *   /map              段落地圖
 *   /source/檔名       劇本原文，開發面板點錯誤訊息時用
 */
export async function serve(project, port, { start } = {}) {
  const run = Date.now().toString(36);
  let html = '';
  const clients = new Set();

  const rebuild = async () => {
    const began = performance.now();
    try {
      if (start) {
        const { passages } = await readStory(project);
        if (passages.length && !passages.some((one) => one.name === start)) throw Object.assign(new Error(`--start：沒有叫「${start}」的段落。`), { friendly: true });
      }
      const built = await bundle(project, { inline: false, dev: true, start: start ? { passage: start, run } : null });
      html = toHtml(project, built, RELOAD);
      console.log(`✓ ${Math.round(performance.now() - began)} ms`);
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
    // 只給本機開。別的網站可以把自己的網域指到 127.0.0.1，那樣就讀得到劇本，所以要看名字
    if (!isLocal(request.headers.host)) return void response.writeHead(403).end();
    let url;
    try {
      url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      return void response.writeHead(400).end(); // 網址裡有寫壞的 %
    }
    if (url === '/__mise') {
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      response.write(':ok\n\n');
      clients.add(response);
      request.on('close', () => clients.delete(response));
      return;
    }
    const send = (type, body, status = 200) => {
      response.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      response.end(body);
    };
    if (url === '/map') {
      send('text/html', await mapPage(project).then((body) => body + RELOAD, (error) => page(error.message)));
      return;
    }
    if (url.startsWith('/source/')) {
      const found = (await storyFiles(project)).find((one) => one.file === url.slice('/source/'.length));
      if (found) send('text/plain', await readFile(found.full, 'utf8'));
      else send('text/plain', '沒有這個檔案', 404);
      return;
    }
    if (url === '/') {
      send('text/html', html);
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
