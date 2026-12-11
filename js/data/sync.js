// Outbox-ыг Apps Script web app руу илгээх. text/plain нь CORS preflight-аас зайлсхийнэ.
const BATCH = 200;

async function post(fetchFn, url, body) {
  let res;
  try {
    res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  } catch {
    return { error: 'NETWORK' };
  }
  if (!res.ok) return { error: 'SERVER' };
  let json;
  try { json = await res.json(); } catch { return { error: 'SERVER' }; }
  if (!json.ok) return { error: json.error === 'AUTH' ? 'AUTH' : 'SERVER' };
  return { json };
}

export async function syncOnce(repo, { fetch: fetchFn = globalThis.fetch, now = () => new Date() } = {}) {
  const { syncUrl, syncToken } = await repo.getSettings();
  if (!syncUrl || !syncToken) return { sent: 0, error: 'NO_CONFIG' };
  let sent = 0;
  for (;;) {
    const batch = await repo.pendingOutbox(BATCH);
    if (!batch.length) return { sent, error: null };
    const r = await post(fetchFn, syncUrl, { action: 'push', token: syncToken, records: batch.map((o) => ({ type: o.type, data: o.data })) });
    if (r.error) return { sent, error: r.error };
    await repo.ackOutbox(batch, now().toISOString());
    sent += batch.length;
  }
}

export async function restoreFromSheet(repo, { fetch: fetchFn = globalThis.fetch } = {}) {
  const { syncUrl, syncToken } = await repo.getSettings();
  if (!syncUrl || !syncToken) throw new Error('NO_CONFIG');
  const r = await post(fetchFn, syncUrl, { action: 'export', token: syncToken });
  if (r.error) throw new Error(r.error);
  return { imported: await repo.importAll(r.json.data) };
}

// Хуулагдаагүй бичлэг байгаа үед сүүлд хуулснаас хойш хэдэн хоног өнгөрсөн
export function staleSyncDays(lastSyncAt, outboxCount, now) {
  if (!outboxCount) return 0;
  if (!lastSyncAt) return Infinity;
  return Math.floor((now - new Date(lastSyncAt)) / 86400000);
}

// --- Хөтөч дээрх автомат хуулалт ---
let running = null;
let pendingAgain = false;
let currentRepo = null;
const listeners = new Set();

export function onSyncResult(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function requestSync() {
  if (!currentRepo) return Promise.resolve(null);
  if (running) { pendingAgain = true; return running; }
  running = (async () => {
    let r;
    do {
      pendingAgain = false;
      r = await syncOnce(currentRepo);
    } while (pendingAgain && !r.error);
    // Илгээж чадаагүй бол апп хаагдсан ч интернэт орж ирэхэд хөтөч дахин оролдоно
    if (r.error && r.error !== 'NO_CONFIG') registerBackgroundSync();
    for (const fn of listeners) fn(r);
    return r;
  })().finally(() => { running = null; });
  return running;
}

function registerBackgroundSync() {
  globalThis.navigator?.serviceWorker?.ready?.then((reg) => reg.sync?.register('outbox')).catch(() => {});
}

export function startAutoSync(repo) {
  currentRepo = repo;
  const onOnline = () => requestSync();
  globalThis.addEventListener?.('online', onOnline);
  const timer = setInterval(() => requestSync(), 60000);
  requestSync();
  registerBackgroundSync();
  return () => { clearInterval(timer); globalThis.removeEventListener?.('online', onOnline); currentRepo = null; };
}
