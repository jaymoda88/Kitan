#!/usr/bin/env node
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { check } from './check.js';
import { ENGINE, assetSize, bundle, openProject, toHtml } from './project.js';

/** mise new --from 可以選的範本，都是 examples/ 裡能玩的遊戲。 */
const TEMPLATES = { 聊天: 'phone-chat', 商店: 'market', 戰鬥: 'duel', 小說: 'letter' };

const HELP = `mise new <資料夾>          開一個新遊戲                        --from ${Object.keys(TEMPLATES).join('｜')}  從現成的遊戲改起
mise dev [資料夾]          開發伺服器，存檔就更新，進度不會掉   --port 4173 --start 段落名稱
mise build [資料夾]        打包成網頁，放在 dist/              --inline 全部塞進單一 HTML　--folder 素材分開放
mise check [資料夾]        檢查連結、變數、素材，並亂走劇情找錯   --runs 60 --steps 250`;

/** 後面要接東西的。 */
const VALUED = new Set(['port', 'start', 'runs', 'steps', 'from']);
const [command, ...rest] = process.argv.slice(2);
const flags = {};
const args = [];
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith('--')) args.push(rest[i]);
  else {
    // --port 4173、--start 廚房、--start=廚房。--inline 這種開關後面不吃東西
    const [name, given] = rest[i].slice(2).split(/=(.*)/s);
    const value = given ?? (VALUED.has(name) && rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true);
    flags[name] = /^\d+$/.test(value) && name !== 'start' ? Number(value) : value;
  }
}
const dir = args[0] ?? '.';
const size = (bytes) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`);
const INLINE_LIMIT = 12e6;

const commands = {
  async new() {
    if (!args[0]) throw Object.assign(new Error('要給一個資料夾名稱：mise new 我的遊戲'), { friendly: true });
    const target = path.resolve(dir);
    if (existsSync(target)) throw Object.assign(new Error(`${target} 已經存在，不會覆蓋。`), { friendly: true });
    const { from } = flags;
    if (from !== undefined && !Object.hasOwn(TEMPLATES, from)) throw Object.assign(new Error(`--from 後面要接範本的名稱：${Object.keys(TEMPLATES).join('、')}`), { friendly: true });
    const source = path.join(ENGINE, from ? `examples/${TEMPLATES[from]}` : 'tools/template');
    await cp(source, target, { recursive: true, filter: (file) => !['dist', 'node_modules'].includes(path.basename(file)) });
    await mkdir(path.join(target, 'assets'), { recursive: true });
    // id 是存檔用的識別，資料夾以後改名也認得
    const title = path.basename(target);
    const { icon } = from ? JSON.parse(await readFile(path.join(source, 'mise.json'), 'utf8')) : {};
    await writeFile(path.join(target, 'mise.json'), `${JSON.stringify({ title, id: title, icon }, null, 2)}\n`);
    // 讓編輯器認得 mise-engine，打字時會提示有哪些欄位。
    const types = path.relative(target, path.join(ENGINE, 'src/index.d.ts')).split(path.sep).join('/');
    const editor = { compilerOptions: { target: 'esnext', module: 'esnext', moduleResolution: 'bundler', paths: { 'mise-engine': [types.startsWith('.') ? types : `./${types}`] } }, exclude: ['dist', 'node_modules'] };
    await writeFile(path.join(target, 'jsconfig.json'), `${JSON.stringify(editor, null, 2)}\n`);
    console.log(`已建立 ${target}`);
  },

  async dev() {
    const { serve } = await import('./dev.js');
    if (flags.start === true) throw Object.assign(new Error('--start 後面要接段落的名稱，例如 --start 廚房'), { friendly: true });
    await serve(await openProject(dir), flags.port ?? 4173, { start: flags.start });
  },

  async build() {
    const project = await openProject(dir);
    const total = await assetSize(project);
    // 素材小就塞進單一檔案，方便傳；太大就分開放，開啟才快。
    const inline = flags.inline ? true : flags.folder ? false : (project.config.inline ?? total <= INLINE_LIMIT);
    const built = await bundle(project, { inline });
    for (const note of built.notes) console.log(`・ ${note}`);
    const html = toHtml(project, built);
    const out = path.join(project.root, 'dist');
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    const file = path.join(out, `${project.title.replace(/[\\/:*?"<>|]/g, "_")}.html`);
    await writeFile(file, html);
    if (!inline) await cp(path.join(project.root, 'assets'), path.join(out, 'assets'), { recursive: true });
    console.log(`${file}\n${size(Buffer.byteLength(html))}${inline ? '，單一檔案' : `，另有素材 ${size(total)} 在 assets/，要一起搬`}`);
  },

  async check() {
    const project = await openProject(dir);
    const { errors, notes, stats } = await check(project, { runs: flags.runs, steps: flags.steps });
    for (const error of errors) console.error(`✗ ${error}`);
    for (const note of notes) console.log(`・ ${note}`);
    if (stats) console.log(`走過 ${stats.visited}/${stats.passages} 個段落，亂走 ${stats.runs} 輪共 ${stats.taken} 步，最大存檔 ${size(stats.largest)}。`);
    if (errors.length) process.exitCode = 1;
    else console.log(stats ? '✓ 沒有錯誤' : '劇本的連結沒有問題，但其他都沒檢查到。');
  },
};

try {
  if (!commands[command]) {
    console.log(HELP);
    if (command) process.exitCode = 1;
  } else await commands[command]();
} catch (error) {
  console.error(error.friendly ? error.message : error.stack);
  process.exitCode = 1;
}
