/**
 * 0.1.0 剛發布時叫 Mise。那時候做的劇本、模組、存檔都要照樣能用，認舊名字的地方集中在這裡。
 */

/**
 * {kitan: …} 和 {mise: …} 是同一句。選項的代號、譯文的鑰匙都從劇本的字來，所以一律當成舊的寫法來認：
 * 舊存檔、舊翻譯裡本來就是那樣寫，劇本改成新寫法後照樣對得上。
 */
export const sameWords = (text) => String(text).replace(/\{(\s*)kitan:/g, '{$1mise:');
/** 反過來，給人看的時候用。 */
export const newWords = (text) => String(text).replace(/\{(\s*)mise:/g, '{$1kitan:');

/** 讀設定、跨周目的記憶：新名字底下沒有，就看舊名字底下的。寫一律寫到新名字。 */
export const recall = (storage, key) => storage.getItem(key) ?? storage.getItem(key.replace(/^kitan:/, 'mise:'));

/** 打開舊名字的存檔庫。本來就沒有的話不要建一個空的出來。 */
const oldDatabase = (name) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => request.transaction.abort();
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      event.preventDefault();
      if (request.error?.name === 'AbortError') resolve(null); // 上面自己取消的：沒有舊的
      else reject(request.error);
    };
  });

const everything = (db) =>
  new Promise((resolve, reject) => {
    const store = db.transaction('kv', 'readonly').objectStore('kv');
    const [keys, values] = [store.getAllKeys(), store.getAll()];
    store.transaction.oncomplete = () => resolve(keys.result.map((key, i) => [key, values.result[i]]));
    store.transaction.onerror = store.transaction.onabort = () => reject(store.transaction.error);
  });

async function oldSaves(kind, name) {
  if (kind === 'indexeddb') {
    const db = await oldDatabase(name);
    try {
      return db?.objectStoreNames.contains('kv') ? await everything(db) : [];
    } finally {
      db?.close();
    }
  }
  const prefix = `${name}:`;
  return Object.keys(localStorage).filter((key) => key.startsWith(prefix)).flatMap((key) => {
    try {
      return [[key.slice(prefix.length), JSON.parse(localStorage.getItem(key))]];
    } catch {
      return []; // 這一格本來就壞了，別拖累其他的
    }
  });
}

/**
 * 第一次用新名字開這個遊戲時，把舊存檔抄過來。舊的留著不刪，還有舊版遊戲開著也不會出事。
 * 每一格只抄一次：玩家之後把存檔刪了，舊的不會又跑回來。空間不夠之類的抄到一半，下次接著抄。
 */
export async function moveSaves(backend, name) {
  const mark = `kitan:moved:${name.replace(/^kitan:/, '')}`;
  try {
    const moved = localStorage.getItem(mark);
    if (moved === '1') return;
    const done = new Set(JSON.parse(moved ?? '[]'));
    const have = new Set(await backend.keys());
    let missed = false;
    for (const [key, value] of await oldSaves(backend.kind, name.replace(/^kitan:/, 'mise:'))) {
      if (done.has(key) || have.has(key)) continue;
      try {
        await backend.set(key, value);
        done.add(key);
      } catch {
        missed = true;
      }
    }
    localStorage.setItem(mark, missed ? JSON.stringify([...done]) : '1');
  } catch {
    // 抄不過來就當作沒有舊存檔，遊戲照樣要能開；下次再試
  }
}
