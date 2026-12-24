import { build } from 'esbuild';
import { readFile, readdir, stat } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { SourceMap, createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { compile } from '../src/core/lang.js';
import { bareNames, legacy } from '../src/core/legacy.js';
import { packOf } from '../src/core/text.js';
import { WORD_FILES, readWords } from '../src/core/words.js';
import { configName, decode, parseData, parseJson, readDataFiles } from './data.js';

export const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml',
  ico: 'image/x-icon', bmp: 'image/bmp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime',
  json: 'application/json', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
  vtt: 'text/vtt', srt: 'text/plain', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', html: 'text/html', css: 'text/css', js: 'text/javascript',
  glsl: 'text/plain', wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json', pdf: 'application/pdf', zip: 'application/zip',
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

/** 劇本的副檔名。.mise 是舊名字，照樣讀。 */
const SCRIPT = /\.(?:kitan|mise)$/;

const friendly = (text) => Object.assign(new Error(text), { friendly: true });

export async function openProject(dir) {
  const root = path.resolve(dir);
  if (!existsSync(path.join(root, 'game.js')) && !(await storyFiles({ root })).length) {
    const { strays } = await import('./lint.js');
    const [stray] = await strays(root);
    throw friendly(`${root} 裡沒有劇本。${stray ? `有一個「${stray.name}」，是不是要叫「${stray.want}」？` : '放一個 .kitan 檔進去就能玩，或用 kitan new 開一個新遊戲。'}`);
  }
  const place = configName(root);
  const configFile = path.join(root, place);
  let config = {};
  if (existsSync(configFile)) {
    try {
      config = parseData(place, await readFile(configFile, 'utf8'));
    } catch (error) {
      throw friendly(`${place}:${error.line}  ${error.message}`);
    }
    if (config === null || typeof config !== 'object' || Array.isArray(config)) throw friendly(`${place}:1  整份要用大括號包起來，例如 { "title": "我的遊戲" }。`);
  }
  return { root, config, place, title: config.title ?? path.basename(root) };
}

/** story/ 底下的 .md：有 :: 段落的才是劇本，README.md 之類的筆記不算。 */
async function isStory(full) {
  return SCRIPT.test(full) || (full.endsWith('.md') && /^::\s*\S/m.test(await readFile(full, 'utf8')));
}

/** 劇本檔：story/ 底下的 .kitan 和 .md，加上直接放在專案最外層的 .kitan。file 是報錯時顯示的名字。 */
export async function storyFiles({ root }) {
  const names = existsSync(root) ? await readdir(root, { withFileTypes: true }) : [];
  const outer = names.filter((entry) => entry.isFile() && SCRIPT.test(entry.name) && !entry.name.startsWith('.')).map(({ name }) => name).sort();
  const all = await walk(path.join(root, 'story'));
  const yes = await Promise.all(all.map((file) => isStory(path.join(root, 'story', file))));
  const inner = all.filter((_, i) => yes[i]);
  return [
    ...outer.map((file) => ({ file: inner.includes(file) ? `./${file}` : file.normalize('NFC'), full: path.join(root, file) })),
    ...inner.map((file) => ({ file, full: path.join(root, 'story', file) })),
  ];
}

/** game.js 沒寫 id、title、start 時，用 kitan.json 的。 */
const fallback = ({ config }) => Object.fromEntries(['id', 'title', 'start', 'layout', 'choice'].filter((key) => config[key]).map((key) => [key, config[key]]));

/** 沒有 game.js 時用的定義。 */
const plainGame = ({ root, config, title }) => ({ id: config.id ?? path.basename(root), title, ...(config.start ? { start: config.start } : {}), ...(config.layout ? { layout: config.layout } : {}) });

/**
 * 編譯全部劇本。一次收齊所有錯誤，不必改一個跑一次。
 * cache 是 Map：開發時留著上次的結果，沒改過的檔案不用再編譯。
 */
export async function readStory(project, cache = null) {
  const files = await storyFiles(project);
  const used = new Set(files.map(({ full }) => full));
  const skipped = (await walk(path.join(project.root, 'story'))).filter((file) => !used.has(path.join(project.root, 'story', file)));
  const notes = skipped.length ? [`story/ 裡只讀 .kitan，和有 :: 段落的 .md，這些沒有讀進來：${skipped.join('、')}`] : [];
  const errors = [];
  const sources = [];
  const compiled = [];
  const seen = new Map();
  /** 編譯沒過的檔案裡，裸寫的 $名稱。 */
  const bare = [];
  for (const { file, full } of files) {
    const source = await readFile(full, 'utf8');
    sources.push([file, source]);
    const last = cache?.get(full);
    const known = last?.source === source ? last : { source, old: legacy(source), result: null };
    cache?.set(full, known);
    const { old } = known;
    const flagged = new Set();
    for (const { line, text, sure } of old) {
      if (sure) flagged.add(line);
      (sure ? errors : notes).push(`${file}:${line}  ${text}`);
    }
    try {
      const result = (known.result ??= compile(source, file));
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
  return { errors, notes, bare, sources, passages: compiled.flatMap((c) => c.passages), code: `export default [${compiled.map((c) => `...${c.code}`).join(',\n')}];` };
}

/** 讀 layouts/ 裡的版面：{ 名稱: HTML }。 */
export async function readLayouts({ root }) {
  const files = await walk(path.join(root, 'layouts'));
  const html = files.filter((file) => file.endsWith('.html'));
  const skipped = files.filter((file) => !file.endsWith('.html'));
  const entries = await Promise.all(html.map(async (file) => [file.slice(0, -5), await readFile(path.join(root, 'layouts', file), 'utf8')]));
  return { layouts: Object.fromEntries(entries), notes: skipped.length ? [`layouts/ 裡只讀 .html 檔，這些沒有讀進來：${skipped.join('、')}`] : [] };
}

/** 讀 data/：{ data, errors, notes }，見 data.js。 */
export async function readData({ root, config }) {
  const dir = path.join(root, 'data');
  return readDataFiles(dir, await walk(dir), config.lang);
}

/**
 * 讀 lang/ 裡的翻譯。lang/en.csv、lang/en/序章.csv 都是英文，一種語言可以拆成好幾個檔。
 * 回傳 { langs: { en: [[原文, 譯文, 段落], …] }, files: { en: ['en.csv'] }, errors, notes }。
 */
export async function readLangs({ root }) {
  const all = await walk(path.join(root, 'lang'));
  const skipped = all.filter((file) => !WORD_FILES.test(file));
  const [langs, files, errors, texts] = [{}, {}, [], {}];
  for (const file of all.filter((one) => WORD_FILES.test(one))) {
    const code = file.split('/')[0].replace(/\.\w+$/, '');
    try {
      new Intl.Locale(code);
    } catch {
      errors.push(`lang/${file}  「${code}」不是語言代號。英文是 en，日文是 ja，簡中是 zh-Hans。`);
      continue;
    }
    try {
      const { text } = decode(await readFile(path.join(root, 'lang', file)));
      if (/\.json$/i.test(file)) parseJson(text); // 寫錯時說得出是哪一行
      const rows = readWords(file, text);
      texts[file] = text;
      (langs[code] ??= []).push(...rows);
      (files[code] ??= []).push(file);
    } catch (error) {
      errors.push(`lang/${file}${error.line ? `:${error.line}` : ''}  ${error.message}`);
    }
  }
  return { langs, files, texts, errors, notes: skipped.length ? [`lang/ 裡只讀 csv、tsv、json，這些沒有讀進來：${skipped.join('、')}`] : [] };
}

/** 壓縮成一段文字放進網頁，見 src/core/zip.js 的 unpack()。 */
const packed = (value) => gzipSync(JSON.stringify(value), { level: 9 }).toString('base64');

/** 作者自己寫的 JavaScript，全部接在一起。檢查名稱有沒有在程式裡用到時用。 */
export const readScripts = async (project) => (await scriptFiles(project)).map(([, text]) => text).join('\n');

/** 同上，一個檔一份：[[檔名, 原文], …]，game.js 排第一。vendor 是 true 就連 vendor/ 的也算。 */
export async function scriptFiles({ root }, { vendor = false } = {}) {
  const outside = vendor ? /^(?:node_modules|dist|assets|story|data|lang)$/ : /^(?:node_modules|dist|assets|vendor|story|data|lang)$/;
  const parts = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || outside.test(entry.name)) continue;
    const files = entry.isDirectory() ? (await walk(path.join(root, entry.name))).map((file) => path.join(entry.name, file)) : [entry.name];
    for (const file of files) if (/\.(?:m?jsx?|tsx?|html)$/.test(file)) parts.push([file.split(path.sep).join('/'), await readFile(path.join(root, file), 'utf8')]);
  }
  return parts.sort(([a], [b]) => (b === 'game.js') - (a === 'game.js'));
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

/** import 進來是一段文字。 */
const TEXT_FILES = ['.html', '.md', '.txt', '.vtt', '.srt', '.glsl', '.vert', '.frag', '.wgsl', '.csv', '.tsv', '.yaml', '.yml'];
/** import 進來是網址。圖片和字型在 CSS 裡也會用到，另外列。 */
const MEDIA_FILES = /\.(?:mp3|ogg|oga|opus|m4a|aac|flac|wav|mp4|m4v|webm|ogv|mov|wasm|glb)$/i;
const DATA_FILES = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.woff', '.woff2', '.ttf', '.otf', '.eot'];

/** 打包設定：npm 套件直接 import；套件的 CSS 一律關進 vendor 圖層。 */
function plugin(project, { story, apart = false, layouts = {}, data = {}, langs = {}, inline, dev, start = null, entry }) {
  const { root } = project;
  return {
    name: 'kitan',
    setup(b) {
      b.onResolve({ filter: /^kitan:/ }, ({ path: id }) => ({ path: id, namespace: 'kitan' }));
      b.onResolve({ filter: /^(?:kitan|mise-engine)(?:\/.*)?$/ }, ({ path: id }) => ({ path: path.join(ENGINE, 'src', { '': 'index.js', '/react': 'react.js' }[id.replace(/^(?:kitan|mise-engine)/, '')] ?? 'core/index.js') }));
      // 引擎不帶 React：接頭用遊戲自己裝的那一份，才不會有兩份 React 打架
      b.onResolve({ filter: /^react(?:-dom)?(?:\/|$)/ }, async ({ path: id, importer, kind, pluginData }) => {
        if (pluginData === 'inner' || importer !== path.join(ENGINE, 'src/react.js')) return undefined;
        const found = await b.resolve(id, { kind, resolveDir: root, pluginData: 'inner' });
        return found.errors.length ? { errors: [{ text: '用 kitan/react 之前，要先在遊戲的資料夾裡執行 npm install react react-dom。' }] } : { path: found.path, sideEffects: found.sideEffects };
      });
      b.onLoad({ filter: /^kitan:entry$/, namespace: 'kitan' }, async () => {
        const css = (await walk(path.join(root, 'vendor'))).filter((file) => file.endsWith('.css'));
        const lines = [
          `import ${JSON.stringify(path.join(ENGINE, 'src/style/kitan.css'))};`,
          `import ${JSON.stringify(path.join(ENGINE, 'src/style/presets.css'))};`,
          project.config.fonts === false ? '' : `import ${JSON.stringify(path.join(ENGINE, 'src/style/fonts.css'))};`,
          ...css.map((file) => `import ${JSON.stringify(`kitan:layer:${path.join(root, 'vendor', file)}`)};`),
          `import game from ${JSON.stringify(existsSync(path.join(root, 'game.js')) ? path.join(root, 'game.js') : 'kitan:game')};`,
          existsSync(path.join(root, 'style.css')) ? `import ${JSON.stringify(path.join(root, 'style.css'))};` : '',
          "import story from 'kitan:story'; import assets from 'kitan:assets'; import layouts from 'kitan:layouts'; import data from 'kitan:data'; import { source, langs, packs } from 'kitan:words';",
          "import { boot } from 'kitan';",
          `boot({ ...${JSON.stringify(fallback(project))}, ...game }, ${`{ story, assets, layouts, data, source, langs, packs, dev: ${dev}${project.config.lang ? `, lang: ${JSON.stringify(project.config.lang)}` : ''}${start ? `, start: ${JSON.stringify(start)}` : ''} }`});`,
        ];
        return { contents: entry ?? lines.join('\n'), resolveDir: root };
      });
      b.onLoad({ filter: /^kitan:game$/, namespace: 'kitan' }, () => ({ contents: `export default ${JSON.stringify(plainGame(project))}` }));
      b.onLoad({ filter: /^kitan:story$/, namespace: 'kitan' }, () => ({ contents: apart ? 'export default globalThis.__kitanStory;' : story.code }));
      b.onLoad({ filter: /^kitan:layouts$/, namespace: 'kitan' }, () => ({ contents: `export default ${JSON.stringify(layouts)}` }));
      b.onLoad({ filter: /^kitan:data$/, namespace: 'kitan' }, () => ({ contents: JSON.stringify(data), loader: 'json' }));
      // 劇本原文和翻譯壓縮著放。kitan.json 寫 "mods": false 又沒有翻譯的話，就不附原文
      b.onLoad({ filter: /^kitan:words$/, namespace: 'kitan' }, () => {
        const source = project.config.mods === false && !Object.keys(langs).length ? null : packed(story.sources);
        const packs = new Set([project.config.lang ?? 'zh-Hant', ...Object.keys(langs)].map(packOf).filter((code) => code && !['en', 'zh-Hans'].includes(code)));
        const lines = [...packs].map((code) => `import { ${code} } from ${JSON.stringify(path.join(ENGINE, `src/strings/${code}.js`))};`);
        return { contents: `${lines.join(' ')} export const packs = { ${[...packs].join(', ')} }; export const source = ${JSON.stringify(source)}; export const langs = ${JSON.stringify(Object.fromEntries(Object.entries(langs).map(([code, rows]) => [code, packed(rows.filter(([, to]) => to))])))};`, resolveDir: root };
      });
      // 表格和 YAML 直接轉成資料。想要原本的字就寫 import x from './a.csv' with { type: 'text' }
      b.onLoad({ filter: /\.(?:csv|tsv|ya?ml)$/i }, async ({ path: file, with: how }) => {
        if (how?.type === 'text') return undefined;
        try {
          return { contents: JSON.stringify(parseData(file, decode(await readFile(file), project.config.lang).text)), loader: 'json' };
        } catch (error) {
          return { errors: [{ text: error.message, location: { file: path.relative(root, file), line: error.line ?? 1 } }] };
        }
      });
      b.onLoad({ filter: MEDIA_FILES }, async ({ path: file }) => ({ contents: `export default ${JSON.stringify(`data:${mimeOf(file)};base64,${(await readFile(file)).toString('base64')}`)}` }));
      b.onLoad({ filter: /^kitan:assets$/, namespace: 'kitan' }, async () => ({ contents: await assetModule(project, inline) }));

      // 中文字型切成一百多片，每一片寫著管哪些字。只留劇本用得到的那幾片。
      let used = null;
      b.onLoad({ namespace: 'file', filter: /[\\/]node_modules[\\/].*\.css$/ }, async ({ path: file }) => {
        const css = await readFile(file, 'utf8');
        if (!css.includes('unicode-range') || project.config.fonts === 'all') return undefined;
        used ??= usedLetters(project, JSON.stringify([layouts, data, langs]), Object.keys(langs));
        return { contents: pickFaces(css, await used), loader: 'css', resolveDir: path.dirname(file) };
      });

      // node_modules 裡的 CSS 換成 @import … layer(vendor)，連它自己 import 的檔案也一起包進去。
      // 'swiper/css' 這種寫法看不出是 CSS，所以套件名稱一律先問清楚實際是哪個檔案。
      b.onResolve({ filter: /\.css$|^[^./]/ }, async (args) => {
        if (args.pluginData === 'inner' || args.kind === 'entry-point' || args.kind === 'import-rule' || args.kind === 'url-token' || args.namespace === 'kitan') return undefined;
        const found = await b.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir, importer: args.importer, namespace: args.namespace, pluginData: 'inner' });
        if (found.errors.length || !found.path.endsWith('.css') || !found.path.includes(`${path.sep}node_modules${path.sep}`)) return undefined;
        return { path: `kitan:layer:${found.path}`, namespace: 'kitan' };
      });
      b.onLoad({ filter: /^kitan:layer:/, namespace: 'kitan' }, ({ path: id }) => {
        const file = id.slice('kitan:layer:'.length);
        return { contents: `@import ${JSON.stringify(file)} layer(vendor);`, loader: 'css', resolveDir: path.dirname(file) };
      });
    },
  };
}

/** 遊戲和介面會出現的字。玩家自己打的字、之後裝的模組不在裡面，那些會用電腦上的字型。 */
async function usedLetters({ root, config }, more, langs = []) {
  const files = (await walk(root)).filter((file) => /\.(?:kitan|mise|md|jsx?|tsx?|json|html|css|csv|tsv|ya?ml|txt)$/i.test(file) && !/(?:^|\/)(?:node_modules|dist)\//.test(file));
  const texts = await Promise.all(files.map((file) => readFile(path.join(root, file), 'utf8')));
  const own = JSON.stringify(await Promise.all([config.lang ?? 'zh-Hant', ...langs].map(async (code) => {
    const pack = Object.values(await import(`../src/strings/${packOf(code) ?? 'en'}.js`))[0];
    return packOf(code) === null ? Object.keys(pack) : Object.values(pack);
  })));
  let all = ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz，。、；：？！「」『』（）…—';
  for (const text of [more, own, ...texts]) all += text;
  return [...new Set(all)].map((letter) => letter.codePointAt(0));
}

/** 拿掉一個字都用不到的 @font-face。沒寫 unicode-range 的照留。 */
export function pickFaces(css, letters) {
  return css.replace(/@font-face\s*{[^}]*}/g, (face) => {
    const ranges = /unicode-range:\s*([^;}]+)/i.exec(face)?.[1];
    if (!ranges) return face;
    const spans = ranges.split(',').map((one) => {
      const [from, to = from] = one.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(from.replaceAll('?', '0'), 16), parseInt(to.replaceAll('?', 'F'), 16)];
    });
    return letters.some((code) => spans.some(([from, to]) => code >= from && code <= to)) ? face : '';
  });
}

const textLoaders = Object.fromEntries(TEXT_FILES.map((ext) => [ext, 'text']));

/**
 * kitan.json 的 plugins：esbuild 的外掛，讓遊戲能 import .scss、.vue 之類的檔案。
 * 每一項是套件名稱或檔案路徑；要給設定就寫成 ["名稱", { 設定 }]。
 */
async function ownPlugins({ root, config, place }) {
  const list = config.plugins ?? [];
  if (!Array.isArray(list)) throw friendly(`${place} 的 plugins 要寫成清單，例如 "plugins": ["esbuild-sass-plugin"]。`);
  const from = createRequire(path.join(root, place));
  return Promise.all(list.map(async (item) => {
    const [name, options] = [item].flat();
    let file;
    try {
      file = from.resolve(name);
    } catch {
      throw friendly(`${place} 的 plugins：找不到「${name}」。${/^\.{0,2}\//.test(name) ? '路徑從遊戲的資料夾算起。' : '是不是還沒在遊戲的資料夾裡 npm install？'}`);
    }
    const module = await import(pathToFileURL(file).href);
    const own = module.default?.default ?? module.default;
    const make = [own, ...Object.values(module)].find((one) => typeof one === 'function' || typeof one?.setup === 'function');
    const made = typeof make === 'function' ? make(options) : make;
    if (typeof made?.setup !== 'function') throw friendly(`${place} 的 plugins：「${name}」不是 esbuild 的外掛。`);
    return made;
  }));
}

/** 從遊戲的資料夾算起的路徑。資料夾是捷徑（symlink）時，esbuild 給的是真正的位置。 */
function within({ root }, file) {
  const full = path.resolve(file);
  const near = [path.relative(root, full), path.relative(realpathSync(root), full)].find((one) => !one.startsWith('..'));
  return (near ?? path.relative(root, full)).split(path.sep).join('/');
}

/**
 * start 是 { passage, run }：開發時直接從那一段開始，見 src/index.js 的 boot()。
 * 開發時劇本不經過 esbuild，另外放成一個 <script>：幾萬段的劇本有幾十 MB，重印一遍要好幾秒，瀏覽器自己讀很快。
 */
export async function bundle(project, { inline = true, dev = false, minify = !dev, start = null, cache = null } = {}) {
  const story = await readStory(project, cache);
  const { data, errors: wrong, notes: about } = await readData(project);
  const { langs, errors: wrongWords, notes: aboutWords } = await readLangs(project);
  if (story.errors.length || wrong.length || wrongWords.length) throw friendly([...story.errors, ...wrong, ...wrongWords].join('\n'));
  const { layouts, notes } = await readLayouts(project);
  const result = await build({
    entryPoints: ['kitan:entry'],
    bundle: true,
    write: false,
    outdir: path.join(project.root, 'dist'),
    format: 'iife',
    target: ['chrome111', 'safari16.4', 'firefox121'],
    charset: 'utf8',
    minify,
    keepNames: false,
    jsx: 'automatic',
    sourcemap: dev ? 'inline' : false,
    logLevel: 'silent',
    loader: { ...Object.fromEntries(DATA_FILES.map((ext) => [ext, 'dataurl'])), ...textLoaders },
    define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', global: 'globalThis' },
    plugins: [plugin(project, { story, apart: dev, layouts, data, langs, inline, dev, start }), ...(await ownPlugins(project))],
  }).catch((error) => {
    // esbuild 的路徑從執行指令的資料夾算起，作者看的是從遊戲的資料夾算起
    const text = (error.errors ?? []).map((e) => `${e.location ? `${within(project, e.location.file)}:${e.location.line}  ` : ''}${e.text}`).join('\n');
    throw Object.assign(new Error(text || error.message), { friendly: true });
  });
  const pick = (ext) => result.outputFiles.find((file) => file.path.endsWith(ext))?.text ?? '';
  const classic = (await walk(path.join(project.root, 'vendor'))).filter((file) => file.endsWith('.js'));
  const vendor = await Promise.all(classic.map(async (file) => ({ file, code: await readFile(path.join(project.root, 'vendor', file), 'utf8') })));
  // 樣式寫錯時 esbuild 只提醒，畫面卻會少一塊
  const warnings = result.warnings.filter(({ location }) => location && !/^(?:\.\.|node_modules)\//.test(within(project, location.file)) && /\.s?css$/.test(location.file)).map(({ text, location }) => `${within(project, location.file)}:${location.line}  ${text}`);
  return { js: pick('.js'), css: pick('.css'), story: dev ? story.code.replace('export default ', 'globalThis.__kitanStory=') : null, vendor, warnings, notes: [...story.notes, ...about, ...aboutWords, ...notes], ...(await readShell(project, inline)) };
}

/** 內嵌腳本時，字串裡的 </script 與 <!-- 會讓瀏覽器提早結束標籤。 */
export const safeScript = (code) => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--');
const safeStyle = (code) => code.replace(/<\/(style)/gi, '<\\/$1');
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** 外殼要用的：自己寫的 shell.html，還有 kitan.json 的 icon、description。 */
async function readShell(project, inline) {
  const { root, config, place } = project;
  const file = path.join(root, 'shell.html');
  const url = async (name) => {
    const full = path.join(root, 'assets', name);
    if (!existsSync(full)) return null;
    return inline ? `data:${mimeOf(name)};base64,${(await readFile(full)).toString('base64')}` : `assets/${name.split('/').map(encodeURIComponent).join('/')}`;
  };
  const icon = config.icon ? await url(config.icon.replace(/^assets\//, '')) : null;
  if (config.icon && !icon) throw friendly(`${place} 的 icon：assets/ 裡沒有「${config.icon}」。`);
  if (!existsSync(file)) return { icon, shell: null };
  let shell = await readFile(file, 'utf8');
  const lineOf = (at) => shell.slice(0, at).split('\n').length;
  for (const tag of ['</head>', '</body>']) if (!shell.toLowerCase().includes(tag)) throw friendly(`shell.html:1  裡面沒有 ${tag}。它要是一個完整的網頁。`);
  if (!/\sid\s*=\s*["']?(?:kitan|mise)["'\s>]/.test(shell)) throw friendly('shell.html:1  裡面要有 <div id="kitan"></div>，遊戲會放在那裡。裡面可以先放載入時的畫面。');
  // 指到 assets/ 的檔案：打包成單一檔案時要一起塞進去
  for (const [whole, before, name] of shell.matchAll(/(\s(?:href|src|poster)\s*=\s*["'])assets\/([^"'?#]+)/g)) {
    const found = await url(decodeURIComponent(name));
    if (!found) throw friendly(`shell.html:${lineOf(shell.indexOf(whole))}  assets/ 裡沒有「${name}」。`);
    shell = shell.replace(whole, () => before + found);
  }
  return { icon, shell };
}

/** 在 tag 前面插入：</head> 是第一個，</body> 是最後一個。 */
const before = (html, tag, text) => {
  const all = html.toLowerCase();
  const at = tag === '</head>' ? all.indexOf(tag) : all.lastIndexOf(tag);
  return `${html.slice(0, at)}${text}\n${html.slice(at)}`;
};

export function toHtml(project, { js, css, vendor, story = null, shell = null, icon = null }, extra = '') {
  const scripts = [...vendor.map(({ file, code }) => `<script data-vendor="${escape(file)}">${safeScript(code)}</script>`), ...(story ? [`<script>${safeScript(story)}</script>`] : [])].join('\n');
  const { description } = project.config;
  if (shell) {
    const head = [
      icon && !/<link[^>]+rel=["']?[^"'>]*icon/i.test(shell) ? `<link rel="icon" href="${icon}">` : '',
      description && !/<meta[^>]+name=["']?description/i.test(shell) ? `<meta name="description" content="${escape(description)}">` : '',
      /<meta[^>]+charset/i.test(shell) ? '' : '<meta charset="utf-8">',
      `<style data-kitan>${safeStyle(css)}</style>`,
    ].filter(Boolean).join('\n');
    const filled = shell.replaceAll('{{title}}', () => escape(project.title));
    return before(before(filled, '</body>', `${scripts}\n<script>${safeScript(js)}</script>${extra}`), '</head>', head);
  }
  return `<!doctype html>
<html lang="${escape(project.config.lang ?? 'zh-Hant')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(project.title)}</title>${icon ? `\n<link rel="icon" href="${icon}">` : ''}${description ? `\n<meta name="description" content="${escape(description)}">` : ''}
<style data-kitan>${safeStyle(css)}</style>
</head>
<body>
${scripts}
<script>${safeScript(js)}</script>${extra}
</body>
</html>
`;
}

/** 只有瀏覽器裡才有的名稱。game.js 一開始就用到時，用假的代替，檢查才走得下去。 */
const BROWSER = new Set('window document self navigator location history screen localStorage sessionStorage matchMedia innerWidth innerHeight devicePixelRatio addEventListener removeEventListener getComputedStyle requestAnimationFrame cancelAnimationFrame Image Audio AudioContext HTMLElement Element Node customElements FontFace ResizeObserver IntersectionObserver MutationObserver alert confirm prompt CSS'.split(' '));
const dummy = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? (hint) => (hint === 'number' ? 0 : '') : key === Symbol.iterator ? function* () {} : key === 'then' ? undefined : key === 'length' ? 0 : key === 'prototype' ? Object.prototype : dummy),
  apply: () => dummy,
  construct: () => dummy,
  set: () => true,
  has: () => true,
});

/**
 * 在 Node 裡讀出 game.js 的定義（給檢查工具用）。
 * fakes 收集用到的瀏覽器東西；extra(名稱) 說這個名稱是不是 vendor/ 的套件給的。沒給 fakes 就不代替，直接丟錯。
 * 丟出來的錯誤有 lines：「檔案:行號  說明」。
 */
export async function loadDefinition(project, { fakes = null, extra = () => false } = {}) {
  if (!existsSync(path.join(project.root, 'game.js'))) return plainGame(project);
  let result;
  try {
    result = await build({
      entryPoints: [path.join(project.root, 'game.js')],
      bundle: true,
      write: false,
      outdir: path.join(project.root, 'dist'),
      format: 'esm',
      platform: 'node',
      jsx: 'automatic',
      logLevel: 'silent',
      sourcemap: 'external',
      absWorkingDir: project.root,
      loader: { ...Object.fromEntries(DATA_FILES.map((ext) => [ext, 'empty'])), ...textLoaders, '.css': 'empty' },
      plugins: [plugin(project, { story: { code: 'export default []' }, inline: false, dev: false }), ...(await ownPlugins(project))],
    });
  } catch (error) {
    if (error.errors) error.lines = error.errors.map(({ text, location }) => `${location ? `${within(project, path.resolve(project.root, location.file))}:${location.line}` : 'game.js'}  ${text}`);
    throw error;
  }
  const code = result.outputFiles.find((file) => file.path.endsWith('.js')).contents;
  for (let round = 0; ; round++) {
    try {
      const module = await import(`data:text/javascript;base64,${Buffer.from(`${Buffer.from(code).toString()}\n//${round}`).toString('base64')}`);
      if (module.default === undefined) throw Object.assign(new Error('game.js 沒有匯出遊戲。最外層要寫 export default defineGame({ … })。'), { lines: ['game.js:1  沒有匯出遊戲。最外層要寫 export default defineGame({ … })。'] });
      return { ...fallback(project), ...module.default };
    } catch (error) {
      const missing = /^(\S+) is not defined$/.exec(error.message)?.[1];
      if (missing && fakes && round < 40 && !(missing in globalThis) && (BROWSER.has(missing) || extra(missing))) {
        globalThis[missing] = dummy;
        fakes.add(missing);
        continue;
      }
      if (!error.lines) {
        const [, line, column] = /base64,[^\s:)]*:(\d+):(\d+)/.exec(error.stack ?? '') ?? [];
        const map = line && new SourceMap(JSON.parse(result.outputFiles.find((file) => file.path.endsWith('.map')).text)).findEntry(line - 1, column - 1);
        const from = map?.originalSource && within(project, path.resolve(project.root, 'dist', map.originalSource));
        error.lines = [`${from ? `${from}:${map.originalLine + 1}` : 'game.js'}  ${error.message}`];
      }
      throw error;
    }
  }
}
