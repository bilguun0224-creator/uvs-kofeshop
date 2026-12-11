// Санах ойн store — тест болон IndexedDB-гүй орчинд. IDB хувилбартай ижил интерфейс.
export const TABLES = { products: 'id', sales: 'id', moves: 'id', days: 'id', outbox: 'key', settings: 'id' };

export function createMemoryStore() {
  let data = Object.fromEntries(Object.keys(TABLES).map((t) => [t, new Map()]));
  const clone = (v) => (v == null ? v : structuredClone(v));
  const api = (d) => ({
    async get(t, id) { return clone(d[t].get(id)); },
    async put(t, obj) { d[t].set(obj[TABLES[t]], clone(obj)); return obj; },
    async all(t) { return [...d[t].values()].map(clone); },
    async del(t, id) { d[t].delete(id); },
  });
  const store = {
    ...api(data),
    async tx(tables, fn) {
      const work = { ...data };
      for (const t of tables) work[t] = new Map([...data[t]].map(([k, v]) => [k, clone(v)]));
      const result = await fn(api(work));
      for (const t of tables) data[t] = work[t];
      Object.assign(store, api(data));
      return result;
    },
  };
  return store;
}
