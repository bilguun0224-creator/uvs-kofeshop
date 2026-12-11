// Офлайн ажиллуулах: аппын бүх файлыг нэг хувилбараар кэшлэнэ.
// ШИНЭ ХУВИЛБАР ГАРГАХ БҮРТ CACHE-ийн дугаарыг нэмнэ — тэгвэл таблет бүх файлыг шинээр татаж, бүрэн татагдсаны дараа л шилжинэ.
import { openIdbStore } from './js/data/store-idb.js';
import { createRepo } from './js/data/repo.js';
import { syncOnce } from './js/data/sync.js';
import { newId } from './js/logic/id.js';

const CACHE = 'kofeshop-v3';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/ui/app.js', 'js/ui/dom.js', 'js/ui/till.js', 'js/ui/day.js', 'js/ui/sales.js', 'js/ui/stock.js', 'js/ui/settings.js', 'js/ui/pin-dialog.js',
  'js/data/repo.js', 'js/data/store-idb.js', 'js/data/store-memory.js', 'js/data/sync.js',
  'js/logic/money.js', 'js/logic/id.js', 'js/logic/cart.js', 'js/logic/payment.js', 'js/logic/sale.js', 'js/logic/stock.js',
  'js/logic/day.js', 'js/logic/pin.js', 'js/logic/receipt.js', 'js/logic/escpos.js',
  'js/print/render-ticket.js', 'js/print/printer.js',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' — хостын HTTP кэшээс хуучин файл авахгүй. Аль нэг файл татагдахгүй бол суулгалт бүхэлдээ цуцлагдаж хуучин хувилбар үлдэнэ.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Зөвхөн энэ хувилбарын кэшээс — бүх файл нэг хувилбарынх байна (холилдохгүй)
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
self.addEventListener('sync', (e) => {
  if (e.tag !== 'outbox') return;
  e.waitUntil((async () => {
    const repo = createRepo(await openIdbStore(), { now: () => new Date(), newId });
    const r = await syncOnce(repo);
    if (r.error && r.error !== 'NO_CONFIG') throw new Error(r.error); // дахин оролдуулна
  })());
});
