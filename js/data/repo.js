import { buildSale, saleMoves } from '../logic/sale.js';
import { stockLevels as levelsOf, lowStock as lowOf, countMove } from '../logic/stock.js';
import { summarizeDay, cashDiff, canOpenDay, nextOrderNo } from '../logic/day.js';
import { localDayId } from '../logic/id.js';
import { hashPin, isValidPin } from '../logic/pin.js';

const DEFAULT_SETTINGS = { id: 'settings', pinSalt: null, pinHash: null, syncUrl: '', syncToken: '', autoPrint: true, printMode: 'rawbt', lastSyncAt: null };

export function createRepo(store, { now, newId }) {
  const iso = () => now().toISOString();
  const queue = (t, type, recordId, data) => t.put('outbox', { key: `${type}:${recordId}`, type, data, at: iso() });

  async function openDayIn(t) {
    return (await t.all('days')).find((d) => !d.closedAt) || null;
  }

  const repo = {
    async listProducts() {
      return (await store.all('products')).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name));
    },
    async saveProduct(p) {
      const rec = { ...p, updatedAt: iso() };
      await store.tx(['products', 'outbox'], async (t) => { await t.put('products', rec); await queue(t, 'product', rec.id, rec); });
      return rec;
    },

    async getOpenDay() {
      return openDayIn(store);
    },
    async listDays() {
      return (await store.all('days')).sort((a, b) => b.id.localeCompare(a.id));
    },
    async openDay(openingCash) {
      const id = localDayId(now());
      return store.tx(['days', 'outbox'], async (t) => {
        const chk = canOpenDay(await t.all('days'), id);
        if (!chk.ok) throw new Error(chk.error);
        const day = { id, openedAt: iso(), openingCash, closedAt: null, countedCash: null, cashDiff: null, transferCheck: null, posCheck: null, note: '', summary: null };
        await t.put('days', day);
        await queue(t, 'day', id, day);
        return day;
      });
    },

    async checkout({ saleId, cart, payments, freeReason = null }) {
      return store.tx(['sales', 'moves', 'days', 'products', 'outbox'], async (t) => {
        const existing = await t.get('sales', saleId);
        if (existing) return existing;
        const day = await openDayIn(t);
        if (!day) throw new Error('NO_OPEN_DAY');
        if (day.id !== localDayId(now())) throw new Error('STALE_DAY');
        const ofDay = (await t.all('sales')).filter((s) => s.dayId === day.id);
        const at = iso();
        const sale = buildSale({ id: saleId, dayId: day.id, orderNo: nextOrderNo(ofDay), cart, payments, freeReason, at });
        const byId = Object.fromEntries((await t.all('products')).map((p) => [p.id, p]));
        await t.put('sales', sale);
        await queue(t, 'sale', sale.id, sale);
        for (const m of saleMoves(sale, byId, newId, at)) { await t.put('moves', m); await queue(t, 'move', m.id, m); }
        return sale;
      });
    },
    async voidSale(saleId, reason) {
      return store.tx(['sales', 'moves', 'days', 'products', 'outbox'], async (t) => {
        const sale = await t.get('sales', saleId);
        if (!sale) throw new Error('NOT_FOUND');
        if (sale.voided) throw new Error('ALREADY_VOIDED');
        const day = await t.get('days', sale.dayId);
        if (!day || day.closedAt) throw new Error('DAY_CLOSED');
        const at = iso();
        sale.voided = { at, reason: String(reason || '').trim() };
        // Борлуулалтын үед бодитоор хасагдсан хөдөлгөөнийг буцаана (барааны төрөл хойно өөрчлөгдсөн ч зөв)
        const reversals = (await t.all('moves'))
          .filter((m) => m.saleId === saleId && m.reason === 'sale')
          .map((m) => ({ id: newId(), productId: m.productId, qty: -m.qty, reason: 'void', saleId, note: '', at }));
        await t.put('sales', sale);
        await queue(t, 'sale', sale.id, sale);
        for (const m of reversals) { await t.put('moves', m); await queue(t, 'move', m.id, m); }
        return sale;
      });
    },
    async markPrinted(saleId) {
      return store.tx(['sales', 'outbox'], async (t) => {
        const sale = await t.get('sales', saleId);
        if (!sale || sale.printed) return sale;
        sale.printed = true;
        await t.put('sales', sale);
        await queue(t, 'sale', sale.id, sale);
        return sale;
      });
    },
    async salesOfDay(dayId) {
      return (await store.all('sales')).filter((s) => s.dayId === dayId).sort((a, b) => b.orderNo - a.orderNo);
    },
    async daySummary(dayId) {
      const day = await store.get('days', dayId);
      return summarizeDay(day, await repo.salesOfDay(dayId));
    },
    async closeDay({ countedCash, transferCheck, posCheck, note = '' }) {
      return store.tx(['days', 'sales', 'outbox'], async (t) => {
        const day = await openDayIn(t);
        if (!day) throw new Error('NO_OPEN_DAY');
        const summary = summarizeDay(day, (await t.all('sales')).filter((s) => s.dayId === day.id));
        const closedAt = iso();
        Object.assign(day, { closedAt, firstClosedAt: day.firstClosedAt || closedAt, countedCash, cashDiff: cashDiff(summary, countedCash), transferCheck, posCheck, note, summary });
        await t.put('days', day);
        await queue(t, 'day', day.id, day);
        return day;
      });
    },
    async reopenDay(dayId) {
      return store.tx(['days', 'outbox'], async (t) => {
        const open = await openDayIn(t);
        if (open && open.id !== dayId) throw new Error('OPEN_DAY_EXISTS');
        const day = await t.get('days', dayId);
        if (!day) throw new Error('NOT_FOUND');
        if (day.closedAt) day.reopenCount = (day.reopenCount || 0) + 1;
        day.closedAt = null;
        await t.put('days', day);
        await queue(t, 'day', day.id, day);
        return day;
      });
    },

    async receiveStock(productId, qty, note = '') {
      const m = { id: newId(), productId, qty, reason: 'receive', saleId: null, note, at: iso() };
      await store.tx(['moves', 'outbox'], async (t) => { await t.put('moves', m); await queue(t, 'move', m.id, m); });
      return m;
    },
    async countStock(productId, actualQty) {
      const current = (await repo.stockLevels())[productId] || 0;
      const m = countMove(productId, current, actualQty, newId, iso());
      if (m) await store.tx(['moves', 'outbox'], async (t) => { await t.put('moves', m); await queue(t, 'move', m.id, m); });
      return m;
    },
    async stockLevels() {
      return levelsOf(await store.all('moves'));
    },
    async lowStock() {
      return lowOf(await repo.listProducts(), await repo.stockLevels());
    },

    async getSettings() {
      return { ...DEFAULT_SETTINGS, ...(await store.get('settings', 'settings')) };
    },
    async saveSettings(patch) {
      const s = { ...(await repo.getSettings()), ...patch, id: 'settings' };
      await store.put('settings', s);
      return s;
    },
    async hasPin() {
      return !!(await repo.getSettings()).pinHash;
    },
    async setPin(pin) {
      if (!isValidPin(pin)) throw new Error('INVALID_PIN');
      const pinSalt = newId();
      await repo.saveSettings({ pinSalt, pinHash: await hashPin(pin, pinSalt) });
    },
    async checkPin(pin) {
      const s = await repo.getSettings();
      return !!s.pinHash && (await hashPin(pin, s.pinSalt)) === s.pinHash;
    },

    async pendingOutbox(limit = 200) {
      return (await store.all('outbox')).sort((a, b) => a.at.localeCompare(b.at)).slice(0, limit);
    },
    async outboxCount() {
      return (await store.all('outbox')).length;
    },
    // Илгээсэн бичлэгүүдийг устгана; илгээснээс хойш дахин өөрчлөгдсөнийг үлдээнэ.
    async ackOutbox(entries, sentAt) {
      await store.tx(['outbox'], async (t) => {
        for (const e of entries) {
          const cur = await t.get('outbox', e.key);
          if (cur && cur.at === e.at) await t.del('outbox', e.key);
        }
      });
      await repo.saveSettings({ lastSyncAt: sentAt });
    },

    async exportAll() {
      const [products, sales, moves, days] = await Promise.all(['products', 'sales', 'moves', 'days'].map((t) => store.all(t)));
      return { products, sales, moves, days };
    },
    async importAll(data) {
      return store.tx(['products', 'sales', 'moves', 'days'], async (t) => {
        for (const tb of ['products', 'sales', 'moves', 'days']) {
          if ((await t.all(tb)).length) throw new Error('NOT_EMPTY');
        }
        let n = 0;
        for (const tb of ['products', 'sales', 'moves', 'days']) {
          for (const r of data[tb] || []) { await t.put(tb, r); n++; }
        }
        return n;
      });
    },
  };
  return repo;
}
