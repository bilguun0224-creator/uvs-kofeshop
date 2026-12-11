import { TABLES } from './store-memory.js';

const DB_NAME = 'kofeshop';
const promisify = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function openIdbStore() {
  try { await navigator.storage?.persist?.(); } catch { /* зөвшөөрөхгүй байж болно */ }
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      for (const [t, key] of Object.entries(TABLES)) {
        if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t, { keyPath: key });
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const api = (getStore) => ({
    get: (t, id) => promisify(getStore(t).get(id)).then((v) => v ?? null),
    put: (t, obj) => promisify(getStore(t).put(obj)).then(() => obj),
    all: (t) => promisify(getStore(t).getAll()),
    del: (t, id) => promisify(getStore(t).delete(id)),
  });
  return {
    ...api((t) => db.transaction(t, 'readwrite').objectStore(t)),
    // fn дотор зөвхөн store үйлдэл хийнэ (өөр async ажил хийвэл IDB транзакц автоматаар хаагдана)
    async tx(tables, fn) {
      const tr = db.transaction(tables, 'readwrite');
      const done = new Promise((res, rej) => { tr.oncomplete = res; tr.onerror = () => rej(tr.error); tr.onabort = () => rej(tr.error || new Error('ABORTED')); });
      let result;
      try {
        result = await fn(api((t) => tr.objectStore(t)));
      } catch (e) {
        try { tr.abort(); } catch { /* аль хэдийн дууссан */ }
        throw e;
      }
      await done;
      return result;
    },
  };
}
