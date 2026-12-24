/**
 * 對標計分表：docs/parity.json 記著 SugarCube 的每一項功能，Kitan 做到沒有。
 *
 *   npm run parity                 每一類做到幾項
 *   npm run parity -- 沒有          列出還沒有的（也可以給「有」「部分」「不需要」）
 *   npm run parity -- 沒有 Macro    只看某一類
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const STATUS = ['有', '部分', '沒有', '不需要'];
const root = new URL('../', import.meta.url);

export const readParity = async () => JSON.parse(await readFile(new URL('docs/parity.json', root), 'utf8'));

export const tally = (items) => Object.fromEntries(STATUS.map((status) => [status, items.filter((item) => item.status === status).length]));

/** 測試檔裡全部測試的名稱。瀏覽器裡的檢查也算，名稱前面加「瀏覽器：」。 */
export async function testNames() {
  const names = new Set();
  for (const [dir, pattern, prefix] of [['test/', /^test\((['"`])(.*?)\1,/gm, ''], ['test/browser/', /^ {2,}check\((['"`])(.*?)\1,/gm, '瀏覽器：']]) {
    const url = new URL(dir, root);
    for (const file of (await readdir(url)).filter((name) => name.endsWith('.js'))) {
      for (const match of (await readFile(new URL(file, url), 'utf8')).matchAll(pattern)) names.add(prefix + match[2].replace(/\\(.)/g, '$1'));
    }
  }
  return names;
}

const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;
/** 中文字佔兩格，補空白時要算進去。 */
const width = (text) => [...text].reduce((sum, char) => sum + (/[\u2e80-\uffff]/.test(char) ? 2 : 1), 0);
const pad = (text, size) => String(text) + ' '.repeat(Math.max(0, size - width(String(text))));
const padStart = (text, size) => ' '.repeat(Math.max(0, size - width(String(text)))) + text;

async function main([status, only]) {
  const { items, history, source } = await readParity();
  if (status) {
    if (!STATUS.includes(status)) throw new Error(`狀態只有 ${STATUS.join('、')}。`);
    const found = items.filter((item) => item.status === status && (!only || `${item.class} ${item.group}`.includes(only)));
    let head = null;
    for (const item of found) {
      const here = [item.class, item.group].filter(Boolean).join('／');
      if (here !== head) console.log(`\n${(head = here)}`);
      console.log(`  ${item.name}${item.note ? `　${item.note}` : ''}`);
    }
    console.log(`\n${found.length} 項`);
    return;
  }
  const row = (name, list) => {
    const count = tally(list);
    const all = list.length - count.不需要;
    console.log(pad(name, 36) + STATUS.map((one) => padStart(count[one], 8)).join('') + padStart(percent(count.有, all), 8) + padStart(percent(count.有 + count.部分, all), 10));
  };
  console.log(`對照 ${source}\n`);
  console.log(pad('', 36) + STATUS.map((one) => padStart(one, 8)).join('') + padStart('做到', 8) + padStart('至少部分', 10));
  for (const name of new Set(items.map((item) => item.class))) row(name, items.filter((item) => item.class === name));
  row('合計', items);
  const quiet = items.filter((item) => !item.group.startsWith('Audio') && item.group !== 'SimpleAudio');
  row(`合計（扣掉聲音 API ${items.length - quiet.length} 項）`, quiet);
  console.log('\n比例不算「不需要」的。');
  for (const [version, count] of Object.entries(history)) {
    const all = STATUS.slice(0, 3).reduce((sum, one) => sum + count[one], 0);
    console.log(`${version}　有 ${count.有}（${percent(count.有, all)}）　部分 ${count.部分}　沒有 ${count.沒有}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
