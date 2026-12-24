/**
 * 0.1.0 以前叫 Mise。那時候做的劇本、模組、存檔都要照樣能用，認舊名字的地方集中在這裡。
 */

/** 讀設定、跨周目的記憶：新名字底下沒有，就看舊名字底下的。寫一律寫到新名字。 */
export const recall = (storage, key) => storage.getItem(key) ?? storage.getItem(key.replace(/^kitan:/, 'mise:'));

/** 打開舊名字的存檔庫。本來就沒有的話不要建一個空的出來。 */
const oldDatabase = (name) =>
  new Promise((resolve) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => request.transaction.abort();
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      event.preventDefault();
      resolve(null);
    };
    request.onblocked = () => resolve(null);
  });

const everything = (db) =>
  new Promise((resolve, reject) => {
    const store = db.transaction('kv', 'readonly').objectStore('kv');
    const [keys, values] = [store.getAllKeys(), store.getAll()];
    store.transaction.oncomplete = () => resolve(keys.result.map((key, i) => [key, values.result[i]]));
    store.transaction.onerror = store.transaction.onabort = () => reject(store.transaction.error);
  });

/**
 * 第一次用新名字開這個遊戲時，把舊存檔抄過來。舊的留著不刪，還有舊版遊戲開著也不會出事。
 * 只抄一次：玩家之後把存檔全刪了，舊的不會又跑回來。
 */
export async function moveSaves(backend, name) {
  const old = name.replace(/^kitan:/, 'mise:');
  const mark = `kitan:moved:${name.replace(/^kitan:/, '')}`;
  try {
    if (localStorage.getItem(mark)) return;
    if (!(await backend.keys()).length) {
      if (backend.kind === 'indexeddb') {
        const db = await oldDatabase(old);
        if (db) {
          for (const [key, value] of db.objectStoreNames.contains('kv') ? await everything(db) : []) await backend.set(key, value);
          db.close();
        }
      } else {
        const prefix = `${old}:`;
        for (const key of Object.keys(localStorage).filter((one) => one.startsWith(prefix))) await backend.set(key.slice(prefix.length), JSON.parse(localStorage.getItem(key)));
      }
    }
    localStorage.setItem(mark, '1');
  } catch {
    // 抄不過來就當作沒有舊存檔，遊戲照樣要能開；下次再試
  }
}
