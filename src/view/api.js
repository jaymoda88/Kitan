/**
 * 每塊面板、每個元件拿到自己的一份工具；收掉時，它開的 effect 與監聽也一起收。
 * 非同步初始化的套件可能在收掉之後才跑到這裡：那時登記的不算數，清理的工作馬上做。
 */
export function apiFactory({ E, images, ticker, settings, notify, open, isCut }) {
  return function makeApi() {
    const undo = new Set();
    const leaving = new AbortController();
    const gone = () => leaving.signal.aborted;
    const api = {
      E, S: E.S, H: E.H, images, ticker, settings, notify, open, isCut,
      props: {},
      /** 收掉時會觸發，可以交給 fetch、addEventListener 或 await 之後檢查 signal.aborted。 */
      signal: leaving.signal,
      asset: (path) => images.url(path),
      cleanup: (fn) => void (gone() ? fn() : undo.add(fn)),
      effect(fn) {
        if (gone()) return;
        undo.add(
          E.store.effect(() => {
            try {
              fn();
            } catch (error) {
              E.fault(error, error.where ?? '畫面更新');
            }
          }),
        );
      },
      on: (name, listener) => void (gone() || undo.add(E.on(name, listener))),
      child() {
        const child = makeApi();
        if (gone()) child.dispose();
        const off = () => child.dispose();
        undo.add(off);
        child.cleanup(() => undo.delete(off));
        return child;
      },
      dispose() {
        if (gone()) return;
        leaving.abort();
        const all = [...undo].reverse();
        undo.clear();
        for (const fn of all) {
          try {
            fn();
          } catch (error) {
            E.fault(error, '收掉元件');
          }
        }
      },
    };
    return api;
  };
}
