/** kitan layout：把 UI preset 複製成作者自己的檔案，之後要怎麼改都行。 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Engine } from '../src/core/index.js';
import { PRESETS, compose, defaultPreset, presetName } from '../src/core/presets.js';
import { ENGINE, listAssets, loadDefinition, readLayouts, readStory, storyFiles } from './project.js';
import { compileNow } from '../src/core/index.js';

const stop = (text) => {
  throw Object.assign(new Error(text), { friendly: true });
};

/** 骨架寫進 layouts/，長相接在 style.css 後面。name 是版面的名稱，default 是一開始用的那個。 */
export async function eject(project, { preset, name = 'default' }) {
  const { errors } = await readStory(project);
  if (errors.length) stop(`劇本有錯，先修好再複製：\n${errors.join('\n')}`);
  const story = await Promise.all((await storyFiles(project)).map(async ({ file, full }) => compileNow(await readFile(full, 'utf8'), file)));
  const assets = Object.fromEntries((await listAssets(project)).map((file) => [file, file]));
  const { layouts } = await readLayouts(project);
  const E = new Engine(await loadDefinition(project), { plugins: [{ story, assets, layouts }] });

  const given = { ...E.config.layout, ...(preset ? { preset } : {}) };
  const { html } = compose(E, given, stop);
  const chosen = presetName(given.preset ?? defaultPreset(given));
  const { id } = PRESETS.get(chosen);
  const own = name === 'default' ? `my-${id}` : name;

  const page = path.join(project.root, 'layouts', `${name}.html`);
  const sheet = path.join(project.root, 'style.css');
  const before = await readFile(sheet, 'utf8').catch(() => '');
  if (existsSync(page)) stop(`layouts/${name}.html 已經有了，不會覆蓋。用 --as 換一個名稱。`);
  if (before.includes(`.${own} `)) stop(`style.css 裡已經有 .${own}，不會再接一份。用 --as 換一個名稱。`);

  // 換成自己的名稱，引擎那一份就不再管這一頁
  const all = await readFile(path.join(ENGINE, 'src/style/presets.css'), 'utf8');
  const [, css] = new RegExp(`/\\* == ${chosen} == \\*/\n([\\s\\S]*?)\n\\s*/\\* == `).exec(all);
  const mine = css.replaceAll(`.m-${id}`, `.${own}`).replaceAll(`[data-preset='${chosen}']`, `[data-layout='${name}']`).replace(/^ {2}/gm, '');
  await mkdir(path.dirname(page), { recursive: true });
  await writeFile(page, html.replace(`m-preset m-${id}`, `m-preset ${own}`).replace(` data-preset="${chosen}"`, ''));
  await writeFile(sheet, `${before.trimEnd()}${before.trim() ? '\n\n' : ''}/* 從 preset「${chosen}」複製來的，隨便改 */\n${mine.trimEnd()}\n`);
  return { page: `layouts/${name}.html`, chosen, own };
}
