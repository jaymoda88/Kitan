#!/usr/bin/env node
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { check, collectText } from './check.js';
import { writeLang } from './words.js';
import { PRESET_NAMES } from '../src/core/layout.js';
import { presetName } from '../src/core/presets.js';
import { configName } from './data.js';
import { eject } from './eject.js';
import { ENGINE, assetSize, bundle, openProject, toHtml } from './project.js';
import { zip } from './zip.js';

/** kitan new --from 可以選的範本，都是 examples/ 裡能玩的遊戲。 */
const TEMPLATES = { 聊天: 'phone-chat', 商店: 'market', 戰鬥: 'duel', 小說: 'letter' };

const HELP = `kitan new <資料夾>          開一個新遊戲                        --from ${Object.keys(TEMPLATES).join('｜')}  從現成的遊戲改起
                                                                     --ui ${PRESET_NAMES.join('｜')}  選一種畫面
kitan dev [資料夾]          開發伺服器，存檔就更新，進度不會掉   --port 4173 --start 段落名稱
kitan import <舊遊戲> <資料夾>  把 SugarCube 遊戲（.html、.twee）轉成 Kitan 專案   --report 只看能轉多少，不寫檔
kitan layout [畫面] [資料夾]  把 UI preset 複製成自己的檔案          --as 版面名稱
kitan lang <語言> [資料夾]   把要翻的字整理成 lang/語言.csv，填好譯文就多一種語言。再跑一次會補上新的句子
kitan build [資料夾]        打包成網頁，放在 dist/              --inline 全部塞進單一 HTML　--folder 素材分開放　--itch 打包成 itch.io 的 .zip
kitan mod <check|pack>      檢查或打包模組                        check <模組> [遊戲]　pack <模組資料夾> [輸出.zip]
kitan check [資料夾]        檢查連結、變數、素材，並亂走劇情找錯   --runs 60 --steps 250`;

/** 後面要接東西的。 */
const VALUED = new Set(['port', 'start', 'runs', 'steps', 'from', 'ui', 'as']);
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

/** 讓編輯器認得 kitan，打字時會提示有哪些欄位。 */
async function editorConfig(target) {
  const types = path.relative(target, path.join(ENGINE, 'src/index.d.ts')).split(path.sep).join('/');
  const near = types.startsWith('.') ? types : `./${types}`;
  const editor = { compilerOptions: { target: 'esnext', module: 'esnext', moduleResolution: 'bundler', jsx: 'react-jsx', paths: { 'kitan': [near], 'kitan/react': [near.replace(/index\.d\.ts$/, 'react.d.ts')] } }, exclude: ['dist', 'node_modules'] };
  await writeFile(path.join(target, 'jsconfig.json'), `${JSON.stringify(editor, null, 2)}\n`);
}

const commands = {
  async new() {
    if (!args[0]) throw Object.assign(new Error('要給一個資料夾名稱：kitan new 我的遊戲'), { friendly: true });
    const target = path.resolve(dir);
    if (existsSync(target)) throw Object.assign(new Error(`${target} 已經存在，不會覆蓋。`), { friendly: true });
    const { from } = flags;
    if (from !== undefined && !Object.hasOwn(TEMPLATES, from)) throw Object.assign(new Error(`--from 後面要接範本的名稱：${Object.keys(TEMPLATES).join('、')}`), { friendly: true });
    const { ui } = flags;
    if (ui !== undefined && !presetName(String(ui))) throw Object.assign(new Error(`--ui 後面要接畫面的名稱：${PRESET_NAMES.join('、')}`), { friendly: true });
    if (ui && from) throw Object.assign(new Error('--from 的遊戲有自己的畫面，不能再選 --ui。'), { friendly: true });
    const source = path.join(ENGINE, from ? `examples/${TEMPLATES[from]}` : 'tools/template');
    await cp(source, target, { recursive: true, filter: (file) => !['dist', 'node_modules', 'lang'].includes(path.basename(file)) }); // 範本的翻譯對不上新的故事
    await mkdir(path.join(target, 'assets'), { recursive: true });
    // id 是存檔用的識別，資料夾以後改名也認得
    const title = path.basename(target);
    const { icon } = from ? JSON.parse(await readFile(path.join(source, configName(source)), 'utf8')) : {};
    await writeFile(path.join(target, 'kitan.json'), `${JSON.stringify({ title, id: title, icon, ...(ui ? { layout: { preset: ui } } : {}) }, null, 2)}\n`);
    await editorConfig(target);
    console.log(`已建立 ${target}`);
  },

  async import() {
    const [from, to] = args;
    if (!from || (!to && !flags.report)) throw Object.assign(new Error('要給舊遊戲和新資料夾：kitan import 舊遊戲.html 新遊戲。只想看能轉多少，加 --report。'), { friendly: true });
    const target = to && path.resolve(to);
    if (!flags.report && existsSync(target)) throw Object.assign(new Error(`${target} 已經存在，不會覆蓋。`), { friendly: true });
    const { convertGame, outline, readGame, writeGame } = await import('./import.js');
    const game = await readGame(from);
    const result = convertGame(game);
    console.log(outline(result));
    if (flags.report) return;
    const { copied, missing } = await writeGame(result, game.base, target);
    await editorConfig(target);
    if (copied) console.log(`\n素材放進去 ${copied} 個。`);
    if (missing.length) console.log(`${copied ? '' : '\n'}有 ${missing.length} 個素材找不到，名單在報告最後面。`);
    console.log(`\n已建立 ${target}\n每一處在哪一行，看 import-report.txt。接著用 kitan check 檢查，kitan dev 開來玩。`);
  },

  async dev() {
    const { serve } = await import('./dev.js');
    if (flags.start === true) throw Object.assign(new Error('--start 後面要接段落的名稱，例如 --start 廚房'), { friendly: true });
    await serve(await openProject(dir), flags.port ?? 4173, { start: flags.start });
  },

  async layout() {
    const preset = args[0] && presetName(args[0]) ? args[0] : null;
    if (args[0] && !preset && !existsSync(args[0])) throw Object.assign(new Error(`沒有「${args[0]}」這種畫面。可以用的有 ${PRESET_NAMES.join('、')}。`), { friendly: true });
    const project = await openProject((preset ? args[1] : args[0]) ?? '.');
    const { page, chosen, own } = await eject(project, { preset, name: flags.as });
    console.log(`「${chosen}」複製好了，現在是你的：\n${page}　每一塊放什麼\nstyle.css　長什麼樣子，找 .${own}`);
    if (flags.as) console.log(`劇本裡用 @layout ${flags.as} 換過去。`);
  },

  async lang() {
    const [code, where = '.'] = args;
    if (!code) throw Object.assign(new Error('要給語言代號：kitan lang en。英文是 en，日文是 ja，簡中是 zh-Hans。'), { friendly: true });
    try {
      new Intl.Locale(code);
    } catch {
      throw Object.assign(new Error(`「${code}」不是語言代號。英文是 en，日文是 ja，簡中是 zh-Hans。`), { friendly: true });
    }
    const project = await openProject(where);
    const { file, total, done, fresh, changed, gone } = await writeLang(project, code, await collectText(project, code));
    console.log(`${file}\n${total} 句，翻好 ${done} 句。`);
    if (changed) console.log(`・ ${changed} 句的原文改過，先放舊的譯文，備註欄有寫，要再看一次。`);
    if (gone) console.log(`・ ${gone} 句遊戲裡已經沒有了，留在最後面，不要就刪掉。`);
    if (fresh - changed > 0 && done) console.log(`・ 新的有 ${fresh - changed} 句。`);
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
    const safe = project.title.replace(/[\\/:*?"<>|]/g, '_');
    const assetsDir = path.join(project.root, 'assets');
    if (flags.itch) {
      const index = path.join(out, 'index.html');
      await writeFile(index, html);
      const entries = [{ path: 'index.html', bytes: Buffer.from(html, 'utf8') }];
      if (!inline && existsSync(assetsDir)) {
        await cp(assetsDir, path.join(out, 'assets'), { recursive: true });
        const walk = async (sub = '') => {
          for (const item of await readdir(path.join(assetsDir, sub), { withFileTypes: true })) {
            if (item.name.startsWith('.')) continue;
            const rel = sub ? `${sub}/${item.name}` : item.name;
            if (item.isDirectory()) await walk(rel);
            else entries.push({ path: `assets/${rel}`, bytes: await readFile(path.join(assetsDir, rel)) });
          }
        };
        await walk();
      }
      const archive = path.join(out, `${safe}-itch.zip`);
      const zipped = zip(entries);
      await writeFile(archive, zipped);
      console.log(`${archive}\n${size(zipped.length)}（itch.io 套件，共 ${entries.length} 個檔案）`);
      return;
    }
    const file = path.join(out, `${safe}.html`);
    await writeFile(file, html);
    if (!inline && existsSync(assetsDir)) await cp(assetsDir, path.join(out, 'assets'), { recursive: true });
    console.log(`${file}\n${size(Buffer.byteLength(html))}${inline || !total ? '，單一檔案' : `，另有素材 ${size(total)} 在 assets/，要一起搬`}`);
  },

  async mod() {
    const { runModCommand } = await import('./mod.js');
    await runModCommand(args);
  },

  async check() {
    const project = await openProject(dir);
    const { errors, notes, stats } = await check(project, { runs: flags.runs, steps: flags.steps });
    for (const error of errors) console.error(`✗ ${error}`);
    for (const note of notes) console.log(`・ ${note}`);
    if (stats) console.log(`走過 ${stats.visited}/${stats.passages} 個段落，亂走 ${stats.runs} 輪共 ${stats.taken} 步，最大存檔 ${size(stats.largest)}。`);
    if (errors.length) process.exitCode = 1;
    else console.log(notes.length ? `✓ 沒有錯誤，但上面有 ${notes.length} 個地方最好看一下` : '✓ 沒有錯誤');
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
