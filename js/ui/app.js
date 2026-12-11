import { openIdbStore } from '../data/store-idb.js';
import { createMemoryStore } from '../data/store-memory.js';
import { createRepo } from '../data/repo.js';
import { startAutoSync, requestSync, onSyncResult, staleSyncDays } from '../data/sync.js';
import { newId } from '../logic/id.js';
import { h, toast, errText } from './dom.js';
import { createPin, askPin } from './pin-dialog.js';
import { renderTill } from './till.js';
import { renderSales } from './sales.js';
import { renderStock } from './stock.js';
import { renderDay } from './day.js';
import { renderSettings } from './settings.js';

const TABS = [
  { id: 'till', label: 'Касс', render: renderTill },
  { id: 'sales', label: 'Борлуулалт', render: renderSales },
  { id: 'stock', label: 'Үлдэгдэл', render: renderStock },
  { id: 'day', label: 'Өдөр', render: renderDay },
  { id: 'settings', label: 'Тохиргоо', render: renderSettings, pin: true },
];

// Хөгжүүлэлтэд: localhost дээр ?now=2026-12-13T12:00 гэж цагийг шилжүүлж шалгана
function makeClock() {
  const p = new URLSearchParams(location.search).get('now');
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const offset = p && local ? new Date(p) - Date.now() : 0;
  return () => new Date(Date.now() + offset);
}

async function main() {
  let store;
  try { store = await openIdbStore(); } catch (e) {
    console.error(e);
    store = createMemoryStore();
    toast('Таблетын санах ой ажиллахгүй байна — өгөгдөл хадгалагдахгүй!', true);
  }
  const now = makeClock();
  const repo = createRepo(store, { now, newId });
  const view = document.getElementById('view');
  const ctx = { repo, now, view, current: null, unlockedUntil: 0 };

  ctx.refreshBadge = async () => {
    const [count, s] = await Promise.all([repo.outboxCount(), repo.getSettings()]);
    const badge = document.getElementById('sync-badge');
    const banner = document.getElementById('banner');
    const stale = staleSyncDays(s.lastSyncAt, count, now());
    if (!s.syncUrl) { badge.textContent = 'Sheet тохируулаагүй'; badge.className = 'badge warn'; }
    else if (count === 0) { badge.textContent = 'Хуулагдсан ✓'; badge.className = 'badge'; }
    else { badge.textContent = `Хуулагдаагүй ${count}`; badge.className = stale >= 3 ? 'badge bad' : 'badge warn'; }
    if (s.syncUrl && stale >= 3) {
      banner.hidden = false;
      banner.textContent = stale === Infinity
        ? 'Sheet рүү нэг ч удаа хуулагдаагүй байна. Интернэт болон Тохиргоог шалгана уу.'
        : `Sheet рүү ${stale} хоног хуулагдаагүй байна. Интернэт асаана уу.`;
    } else banner.hidden = true;
  };

  ctx.go = async (id) => {
    const tab = TABS.find((t) => t.id === id) || TABS[0];
    if (tab.pin && Date.now() > ctx.unlockedUntil) {
      if (!(await askPin(repo))) return;
      ctx.unlockedUntil = Date.now() + 10 * 60 * 1000;
    }
    ctx.current = tab.id;
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.id === tab.id);
    view.replaceChildren();
    try { await tab.render(ctx); } catch (e) { console.error(e); view.append(h('p', { class: 'bad' }, errText(e))); }
  };
  ctx.rerender = () => ctx.go(ctx.current);
  ctx.afterChange = () => { requestSync(); ctx.refreshBadge(); };

  document.getElementById('tabs').replaceChildren(...TABS.map((t) => h('button', { type: 'button', 'data-id': t.id, onclick: () => ctx.go(t.id) }, t.label)));
  document.getElementById('sync-badge').addEventListener('click', async () => {
    const r = await requestSync();
    if (r?.error) toast(errText(r.error), true);
    else if (r) toast(r.sent ? `${r.sent} бичлэг хуулагдлаа` : 'Бүгд хуулагдсан');
    ctx.refreshBadge();
  });
  onSyncResult(() => ctx.refreshBadge());

  // localhost дээр хөгжүүлэхэд кэш саад болохгүйн тулд SW-ийг ?sw=1 үед л асаана
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && (!isLocal || new URLSearchParams(location.search).has('sw'))) {
    navigator.serviceWorker.register('sw.js', { type: 'module' }).catch((e) => console.warn('SW', e));
  }
  startAutoSync(repo);
  await ctx.refreshBadge();

  if (!(await repo.hasPin())) {
    view.replaceChildren(h('div', { class: 'card center-box' },
      h('h2', {}, 'Тавтай морил!'),
      h('p', {}, 'Энэ бол Увс чуулганы кофешопын касс. Эхлээд ахлагчийн 4 оронтой PIN үүсгэнэ. PIN-ээр меню, үнэ засах, борлуулалт цуцлах, хаасан өдрийг нээнэ.'),
      h('button', { class: 'btn primary big', type: 'button', onclick: async () => {
        if (await createPin(repo)) { ctx.unlockedUntil = Date.now() + 10 * 60 * 1000; toast('PIN үүслээ. Одоо менюгээ оруулна уу.'); ctx.go('settings'); }
      } }, 'PIN үүсгэх')));
    return;
  }
  ctx.go('till');
}

main();
