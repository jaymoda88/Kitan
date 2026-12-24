import { existsSync, statSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compileAll, compilePieces } from '../src/core/lang.js';
import { split, tagged } from '../src/core/parse.js';
import { applyStep, readPatch, stepsOf } from '../src/core/patching.js';
import { readWords } from '../src/core/words.js';
import { unzip } from '../src/core/zip.js';
import { matchesGameVersion } from '../src/view/mods.js';
import { loadDefinition, openProject, readStory } from './project.js';
import { zip } from './zip.js';

const META_KEYS = new Set(['name', 'version', 'after', 'before', 'needs', 'gameVersion']);

async function walkMod(dir, base = dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walkMod(full, base)));
    else {
      const rel = path.relative(base, full).split(path.sep).join('/').normalize('NFC');
      found.push({ path: rel, bytes: await readFile(full) });
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

async function readModEntries(target) {
  const full = path.resolve(target);
  if (!existsSync(full)) throw Object.assign(new Error(`找不到「${target}」。`), { friendly: true });
  if (statSync(full).isDirectory()) return { name: path.basename(full), entries: await walkMod(full) };
  if (/\.zip$/i.test(full)) {
    const raw = await readFile(full);
    let files = (await unzip(new Uint8Array(raw))).filter(({ path: p }) => !p.startsWith('__MACOSX/'));
    const tops = new Set(files.map(({ path: p }) => (p.includes('/') ? p.split('/')[0] : '')));
    const [top] = tops;
    const wrapped = tops.size === 1 && top && !['assets', 'data', 'lang'].includes(top);
    files = files.map(({ path: p, bytes }) => ({ path: wrapped ? p.slice(top.length + 1) : p, bytes: Buffer.from(bytes) }));
    return { name: path.basename(full, '.zip'), entries: files };
  }
  throw Object.assign(new Error('模組請給資料夾或 .zip 檔案。'), { friendly: true });
}

export async function checkMod(modTarget, gameDir = null) {
  const { entries } = await readModEntries(modTarget);
  const errors = [];
  const notes = [];
  const patches = [];
  let meta = {};

  if (!entries.length) errors.push('模組裡面沒有任何檔案。');
  if (entries.some(({ path: p }) => p === 'boot.json') && !entries.some(({ path: p }) => p === 'mod.json')) {
    errors.push('這是 SugarCube ModLoader 的模組，格式不一樣，不能在 Kitan 使用。');
  }

  for (const { path: filePath, bytes } of entries) {
    const rel = filePath.replace(/^assets\//, '');
    if (rel === 'mod.json') {
      try {
        const parsed = JSON.parse(bytes.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) errors.push('mod.json 要寫成 JSON 物件，例如 { "name": "我的模組" }。');
        else {
          meta = parsed;
          for (const key of Object.keys(parsed)) if (!META_KEYS.has(key)) notes.push(`mod.json：不認識的欄位「${key}」。`);
          if (parsed.gameVersion !== undefined && !matchesGameVersion(parsed.gameVersion, 0) && !/^(?:>=|<=|>|<|==|=)?\s*\d+(?:\.\d+)?(?:\s+(?:>=|<=|>|<|==|=)?\s*\d+(?:\.\d+)?)*$/.test(String(parsed.gameVersion).trim())) {
            errors.push(`mod.json 的 gameVersion 格式不對：「${parsed.gameVersion}」，例如 ">=1 <2" 或 "1"。`);
          }
        }
      } catch (error) {
        errors.push(`mod.json：${error.message}`);
      }
      continue;
    }

    if (/\.(?:kitan|mise|md)$/i.test(rel)) {
      const text = bytes.toString('utf8');
      if (/\.md$/i.test(rel) && !/^::\s*\S/m.test(text)) continue;
      try {
        const all = split(text, filePath);
        const isPatch = ({ tags }) => tagged(tags, 'patch');
        compileAll(all.filter((one) => !isPatch(one)));
        for (const one of all.filter(isPatch)) patches.push({ passage: one.name, steps: readPatch(one), from: filePath });
      } catch (error) {
        errors.push(`${error.message}`);
      }
      continue;
    }

    if (/^data\/.+\.json$/i.test(rel)) {
      try {
        JSON.parse(bytes.toString('utf8'));
      } catch (error) {
        errors.push(`${filePath}：${error.message}`);
      }
      continue;
    }

    if (/^lang\/[^/]+(?:\/.+)?\.(?:csv|tsv|json)$/i.test(rel)) {
      try {
        readWords(rel, bytes.toString('utf8'));
      } catch (error) {
        errors.push(`${filePath}：${error.message}`);
      }
      continue;
    }

    if (/\.js$/i.test(rel)) {
      const text = bytes.toString('utf8');
      try {
        new Function('Kitan', 'Mise', text);
      } catch (error) {
        errors.push(`${filePath}：語法錯誤 ${error.message}`);
      }
      // 順便抓取靜態 Kitan.mod({ patch })（若寫成純物件）
      const captures = [];
      try {
        new Function('Kitan', 'Mise', text)(...Array(2).fill({ mod: (def) => captures.push(def), stat: () => ({}), escapeHtml: (s) => String(s), make: () => ({}) }));
        for (const def of captures) {
          if (def && typeof def === 'object') {
            if (def.gameVersion !== undefined && meta.gameVersion === undefined) meta.gameVersion = def.gameVersion;
            for (const [passage, list] of Object.entries(def.patch ?? {})) patches.push({ passage, steps: stepsOf(list), from: filePath });
          }
        }
      } catch {
        // 需要執行期 DOM 的 JS 模組只做語法檢查
      }
    }
  }

  if (gameDir) {
    const project = await openProject(gameDir);
    const story = await readStory(project);
    const def = await loadDefinition(project, { fakes: new Set() }).catch(() => ({}));
    const gameVersion = def?.version ?? project.config.version ?? 0;
    if (meta.gameVersion !== undefined && meta.gameVersion !== null && !matchesGameVersion(meta.gameVersion, gameVersion)) {
      notes.push(`模組「${meta.name ?? path.basename(modTarget)}」要求遊戲版本 ${meta.gameVersion}，但目標遊戲版本是 ${gameVersion}。`);
    }
    const pieces = new Map(story.sources.flatMap(([file, src]) => split(src, file)).map((one) => [one.name, one]));
    for (const { passage, steps, from } of patches) {
      const piece = pieces.get(passage);
      if (!piece) {
        errors.push(`${from}：目標遊戲裡找不到要修補的段落「${passage}」。`);
        continue;
      }
      let text = piece.lines.map((one) => one.text).join('\n');
      for (const step of steps) {
        try {
          text = applyStep(text, step);
        } catch (error) {
          const what = String(step.find).trim().split('\n')[0].slice(0, 30);
          if (error.many) errors.push(`${from}：修補「${passage}」時，找到 ${error.many} 處都是「${what}」。`);
          else if (error.lost) errors.push(`${from}：修補「${passage}」時，找不到「${what}」。`);
          else errors.push(`${from}：修補「${passage}」失敗：${error.message}`);
        }
      }
      const next = { ...piece, file: `${piece.file}（${from}）`, line: 0, lines: text.split('\n').map((one, i) => ({ text: one, line: i + 1 })) };
      try {
        compilePieces([next]);
      } catch (error) {
        errors.push(`${from}：套用修補到「${passage}」後編譯失敗：${error.message}`);
      }
    }
  }

  return { errors, notes, patches: patches.length, entries: entries.length };
}

export async function packMod(modDir, outFile = null) {
  const full = path.resolve(modDir);
  if (!existsSync(full) || !statSync(full).isDirectory()) throw Object.assign(new Error(`「${modDir}」不是資料夾。`), { friendly: true });
  const entries = await walkMod(full);
  if (!entries.length) throw Object.assign(new Error('模組資料夾裡沒有可以打包的檔案。'), { friendly: true });
  const target = path.resolve(outFile ?? `${full}.zip`);
  const data = zip(entries);
  await writeFile(target, data);
  return { file: target, count: entries.length, bytes: data.length };
}

export async function runModCommand(args) {
  const [sub, target, extra] = args;
  if (sub === 'check') {
    if (!target) throw Object.assign(new Error('用法：kitan mod check <模組資料夾或.zip> [遊戲資料夾]'), { friendly: true });
    const { errors, notes, patches, entries } = await checkMod(target, extra ?? null);
    for (const error of errors) console.error(`✗ ${error}`);
    for (const note of notes) console.log(`・ ${note}`);
    if (errors.length) process.exitCode = 1;
    else console.log(`✓ 模組檢查通過（共 ${entries} 個檔案、${patches} 處修補${notes.length ? `，另有 ${notes.length} 條提醒` : ''}）`);
    return;
  }
  if (sub === 'pack') {
    if (!target) throw Object.assign(new Error('用法：kitan mod pack <模組資料夾> [輸出.zip]'), { friendly: true });
    const { file, count, bytes } = await packMod(target, extra ?? null);
    console.log(`${file}\n${Math.max(1, Math.round(bytes / 1024))} KB（共 ${count} 個檔案）`);
    return;
  }
  throw Object.assign(new Error('用法：kitan mod check <模組> [遊戲]  或  kitan mod pack <模組資料夾> [輸出.zip]'), { friendly: true });
}
