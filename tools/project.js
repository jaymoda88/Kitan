import { build } from 'esbuild';
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from '../src/core/lang.js';
import { bareNames, legacy } from '../src/core/legacy.js';

export const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
  json: 'application/json', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
};
export const mimeOf = (file) => MIME[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';

async function walk(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full, base)));
    else found.push(path.relative(base, full).split(path.sep).join('/').normalize('NFC'));
  }
  return found.sort();
}

export async function openProject(dir) {
  const root = path.resolve(dir);
  if (!existsSync(path.join(root, 'game.js')) && !(await storyFiles({ root })).length) {
    throw Object.assign(new Error(`${root} 裡沒有劇本。放一個 .mise 檔進去就能玩，或用 mise new 開一個新遊戲。`), { friendly: true });
  }
  const configFile = path.join(root, 'mise.json');
  const config = existsSync(configFile) ? JSON.parse(await readFile(configFile, 'utf8')) : {};
  return { root, config, title: config.title ?? path.basename(root) };
}

/** 劇本檔：story/ 底下全部，加上直接放在專案最外層的 .mise。file 是報錯時顯示的名字。 */
export async function storyFiles({ root }) {
  const names = existsSync(root) ? await readdir(root, { withFileTypes: true }) : [];
  const outer = names.filter((entry) => entry.isFile() && entry.name.endsWith('.mise') && !entry.name.startsWith('.')).map(({ name }) => name).sort();
  const inner = (await walk(path.join(root, 'story'))).filter((file) => file.endsWith('.mise'));
  return [
    ...outer.map((file) => ({ file: inner.includes(file) ? `./${file}` : file.normalize('NFC'), full: path.join(root, file) })),
    ...inner.map((file) => ({ file, full: path.join(root, 'story', file) })),
  ];
}

/** 沒有 game.js 時用的定義。 */
const plainGame = ({ root, config, title }) => ({ id: config.id ?? path.basename(root), title });

/** 編譯全部劇本。一次收齊所有錯誤，不必改一個跑一次。 */
export async function readStory(project) {
  const skipped = (await walk(path.join(project.root, 'story'))).filter((file) => !file.endsWith('.mise'));
  const notes = skipped.length ? [`story/ 裡只讀 .mise 檔，這些沒有讀進來：${skipped.join('、')}`] : [];
  const errors = [];
  const compiled = [];
  const seen = new Map();
  /** 編譯沒過的檔案裡，裸寫的 $名稱。 */
  const bare = [];
  for (const { file, full } of await storyFiles(project)) {
    const source = await readFile(full, 'utf8');
    const old = legacy(source);
    const flagged = new Set();
    for (const { line, text, sure } of old) {
      if (sure) flagged.add(line);
      (sure ? errors : notes).push(`${file}:${line}  ${text}`);
    }
    try {
      const result = compile(source, file);
      for (const passage of result.passages) {
        const twin = seen.get(passage.name);
        if (twin) errors.push(`${file}:${passage.line}  段落「${passage.name}」重複了，另一個在 ${twin.file}:${twin.line}。`);
        seen.set(passage.name, passage);
      }
      compiled.push(result);
    } catch (error) {
      if (error.name !== 'CompileError') throw error;
      // 這一行已經說過是舊寫法了，再講一次括號對不上沒有幫助
      if (!flagged.size || !old.some(({ line }) => line === error.line)) errors.push(error.message);
      bare.push(...bareNames(source).map((one) => ({ ...one, file })));
    }
  }
  return { errors, notes, bare, passages: compiled.flatMap((c) => c.passages), code: `export default [${compiled.map((c) => `...${c.code}`).join(',\n')}];` };
}

/** 讀 layouts/ 裡的版面：{ 名稱: HTML }。 */
export async function readLayouts({ root }) {
  const files = await walk(path.join(root, 'layouts'));
  const html = files.filter((file) => file.endsWith('.html'));
  const skipped = files.filter((file) => !file.endsWith('.html'));
  const entries = await Promise.all(html.map(async (file) => [file.slice(0, -5), await readFile(path.join(root, 'layouts', file), 'utf8')]));
  return { layouts: Object.fromEntries(entries), notes: skipped.length ? [`layouts/ 裡只讀 .html 檔，這些沒有讀進來：${skipped.join('、')}`] : [] };
}

/** 作者自己寫的 JavaScript，全部接在一起。檢查名稱有沒有在程式裡用到時用。 */
export async function readScripts({ root }) {
  const outside = /^(?:node_modules|dist|assets|vendor|story)$/;
  const parts = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || outside.test(entry.name)) continue;
    const files = entry.isDirectory() ? (await walk(path.join(root, entry.name))).map((file) => path.join(entry.name, file)) : [entry.name];
    for (const file of files) if (/\.(?:m?js|ts|html)$/.test(file)) parts.push(await readFile(path.join(root, file), 'utf8'));
  }
  return parts.join('\n');
}

export const listAssets = ({ root }) => walk(path.join(root, 'assets'));

export async function assetSize(project) {
  const sizes = await Promise.all((await listAssets(project)).map(async (file) => (await stat(path.join(project.root, 'assets', file))).size));
  return sizes.reduce((sum, size) => sum + size, 0);
}

async function assetModule(project, inline) {
  const entries = await Promise.all(
    (await listAssets(project)).map(async (file) => {
      const url = inline
        ? `data:${mimeOf(file)};base64,${(await readFile(path.join(project.root, 'assets', file))).toString('base64')}`
        : `assets/${file.split('/').map(encodeURIComponent).join('/')}`;
      return `${JSON.stringify(file)}:${JSON.stringify(url)}`;
    }),
  );
  return `export default {${entries.join(',\n')}};`;
}

const DATA_FILES = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.woff', '.woff2', '.ttf', '.otf', '.eot'];

/** 打包設定：npm 套件直接 import；套件的 CSS 一律關進 vendor 圖層。 */
function plugin(project, { story, layouts = {}, inline, dev, start = null, entry }) {
  const { root } = project;
  return {
    name: 'mise',
    setup(b) {
      b.onResolve({ filter: /^mise:/ }, ({ path: id }) => ({ path: id, namespace: 'mise' }));
      b.onResolve({ filter: /^mise-engine(\/.*)?$/ }, ({ path: id }) => ({ path: path.join(ENGINE, 'src', id === 'mise-engine' ? 'index.js' : 'core/index.js') }));
      b.onLoad({ filter: /^mise:entry$/, namespace: 'mise' }, async () => {
        const css = (await walk(path.join(root, 'vendor'))).filter((file) => file.endsWith('.css'));
        const lines = [
          `import ${JSON.stringify(path.join(ENGINE, 'src/style/mise.css'))};`,
          ...css.map((file) => `import ${JSON.stringify(`mise:layer:${path.join(root, 'vendor', file)}`)};`),
          `import game from ${JSON.stringify(existsSync(path.join(root, 'game.js')) ? path.join(root, 'game.js') : 'mise:game')};`,
          existsSync(path.join(root, 'style.css')) ? `import ${JSON.stringify(path.join(root, 'style.css'))};` : '',
          "import story from 'mise:story'; import assets from 'mise:assets'; import layouts from 'mise:layouts';",
          "import { boot } from 'mise-engine';",
          `boot(game, ${`{ story, assets, layouts, dev: ${dev}${project.config.lang ? `, lang: ${JSON.stringify(project.config.lang)}` : ''}${start ? `, start: ${JSON.stringify(start)}` : ''} }`});`,
        ];
        return { contents: entry ?? lines.join('\n'), resolveDir: root };
      });
      b.onLoad({ filter: /^mise:game$/, namespace: 'mise' }, () => ({ contents: `export default ${JSON.stringify(plainGame(project))}` }));
      b.onLoad({ filter: /^mise:story$/, namespace: 'mise' }, () => ({ contents: story.code }));
      b.onLoad({ filter: /^mise:layouts$/, namespace: 'mise' }, () => ({ contents: `export default ${JSON.stringify(layouts)}` }));
      b.onLoad({ filter: /^mise:assets$/, namespace: 'mise' }, async () => ({ contents: await assetModule(project, inline) }));

      // node_modules 裡的 CSS 換成 @import … layer(vendor)，連它自己 import 的檔案也一起包進去。
      // 'swiper/css' 這種寫法看不出是 CSS，所以套件名稱一律先問清楚實際是哪個檔案。
      b.onResolve({ filter: /\.css$|^[^./]/ }, async (args) => {
        if (args.pluginData === 'inner' || args.kind === 'entry-point' || args.kind === 'import-rule' || args.kind === 'url-token' || args.namespace === 'mise') return undefined;
        const found = await b.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir, importer: args.importer, namespace: args.namespace, pluginData: 'inner' });
        if (found.errors.length || !found.path.endsWith('.css') || !found.path.includes(`${path.sep}node_modules${path.sep}`)) return undefined;
        return { path: `mise:layer:${found.path}`, namespace: 'mise' };
      });
      b.onLoad({ filter: /^mise:layer:/, namespace: 'mise' }, ({ path: id }) => {
        const file = id.slice('mise:layer:'.length);
        return { contents: `@import ${JSON.stringify(file)} layer(vendor);`, loader: 'css', resolveDir: path.dirname(file) };
      });
    },
  };
}

/** start 是 { passage, run }：開發時直接從那一段開始，見 src/index.js 的 boot()。 */
export async function bundle(project, { inline = true, dev = false, minify = !dev, start = null } = {}) {
  const story = await readStory(project);
  if (story.errors.length) throw Object.assign(new Error(story.errors.join('\n')), { friendly: true });
  const { layouts, notes } = await readLayouts(project);
  const result = await build({
    entryPoints: ['mise:entry'],
    bundle: true,
    write: false,
    outdir: path.join(project.root, 'dist'),
    format: 'iife',
    target: ['chrome111', 'safari16.4', 'firefox121'],
    charset: 'utf8',
    minify,
    keepNames: false,
    sourcemap: dev ? 'inline' : false,
    logLevel: 'silent',
    loader: Object.fromEntries(DATA_FILES.map((ext) => [ext, 'dataurl'])),
    define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', global: 'globalThis' },
    plugins: [plugin(project, { story, layouts, inline, dev, start })],
  }).catch((error) => {
    const text = (error.errors ?? []).map((e) => `${e.location ? `${e.location.file}:${e.location.line}  ` : ''}${e.text}`).join('\n');
    throw Object.assign(new Error(text || error.message), { friendly: true });
  });
  const pick = (ext) => result.outputFiles.find((file) => file.path.endsWith(ext))?.text ?? '';
  const classic = (await walk(path.join(project.root, 'vendor'))).filter((file) => file.endsWith('.js'));
  const vendor = await Promise.all(classic.map(async (file) => ({ file, code: await readFile(path.join(project.root, 'vendor', file), 'utf8') })));
  return { js: pick('.js'), css: pick('.css'), vendor, notes: [...story.notes, ...notes] };
}

/** 內嵌腳本時，字串裡的 </script 與 <!-- 會讓瀏覽器提早結束標籤。 */
export const safeScript = (code) => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--');
const safeStyle = (code) => code.replace(/<\/(style)/gi, '<\\/$1');
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function toHtml(project, { js, css, vendor }, extra = '') {
  const scripts = vendor.map(({ file, code }) => `<script data-vendor="${escape(file)}">${safeScript(code)}</script>`).join('\n');
  return `<!doctype html>
<html lang="${escape(project.config.lang ?? 'zh-Hant')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(project.title)}</title>
<style data-mise>${safeStyle(css)}</style>
</head>
<body>
${scripts}
<script>${safeScript(js)}</script>${extra}
</body>
</html>
`;
}

/** 在 Node 裡讀出 game.js 的定義（給檢查工具用）。 */
export async function loadDefinition(project) {
  if (!existsSync(path.join(project.root, 'game.js'))) return plainGame(project);
  const result = await build({
    entryPoints: [path.join(project.root, 'game.js')],
    bundle: true,
    write: false,
    outdir: path.join(project.root, 'dist'),
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
    loader: { ...Object.fromEntries(DATA_FILES.map((ext) => [ext, 'empty'])), '.css': 'empty' },
    plugins: [plugin(project, { story: { code: 'export default []' }, inline: false, dev: false })],
  });
  const code = result.outputFiles.find((file) => file.path.endsWith('.js')).contents;
  const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return module.default;
}
