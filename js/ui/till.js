import { h, modal, toast, moneyInput, errText } from './dom.js';
import { emptyCart, addProduct, changeQty, cartTotal } from '../logic/cart.js';
import { validatePayments, singlePayment, changeDue, METHOD_LABELS } from '../logic/payment.js';
import { formatMNT } from '../logic/money.js';
import { newId, localDayId } from '../logic/id.js';
import { printSale } from '../print/printer.js';
import { renderDayGate } from './day.js';

// Сагс табуудын хооронд шилжихэд алга болохгүй
const state = { cart: emptyCart(), saleId: null, cat: null };

export async function renderTill(ctx) {
  const { repo, view } = ctx;
  const day = await repo.getOpenDay();
  if (!day || day.id !== localDayId(ctx.now())) return renderDayGate(ctx, day);

  const [products, levels] = await Promise.all([repo.listProducts(), repo.stockLevels()]);
  const sellable = products.filter((p) => p.active && p.kind !== 'supply');
  const cats = [...new Set(sellable.map((p) => p.category || 'Бусад'))];
  if (!cats.includes(state.cat)) state.cat = cats[0] || null;

  const grid = h('div', { class: 'products' });
  const catBar = h('div', { class: 'cats' });
  const lines = h('div', { class: 'cart-lines' });
  const totalEl = h('span');
  const payBtns = [];

  const drawCats = () => catBar.replaceChildren(...(cats.length > 1 ? cats.map((c) => h('button', {
    type: 'button', class: c === state.cat ? 'on' : '', onclick: () => { state.cat = c; drawCats(); drawGrid(); },
  }, c)) : []));

  const drawGrid = () => {
    if (!sellable.length) {
      grid.replaceChildren(h('p', { class: 'muted' }, 'Меню хоосон байна. Ахлагч Тохиргоо → Меню хэсэгт бараа нэмнэ.'));
      return;
    }
    grid.replaceChildren(...sellable.filter((p) => (p.category || 'Бусад') === state.cat).map((p) => {
      const qty = levels[p.id] || 0;
      const tracked = p.kind === 'ready';
      const out = tracked && qty <= 0;
      const low = tracked && !out && p.minStock != null && qty <= p.minStock;
      return h('button', {
        type: 'button', class: `prod${out ? ' out' : low ? ' low' : ''}`,
        onclick: () => { if (!state.cart.lines.length) state.saleId = newId(); state.cart = addProduct(state.cart, p); drawCart(); },
      },
      tracked ? h('span', { class: 'flag' }, out ? 'Дууссан' : low ? `⚠ ${qty}` : '') : null,
      h('span', { class: 'name' }, p.name), h('span', { class: 'price' }, formatMNT(p.price)));
    }));
  };

  const drawCart = () => {
    const total = cartTotal(state.cart);
    totalEl.textContent = formatMNT(total);
    lines.replaceChildren(...(state.cart.lines.length ? state.cart.lines.map((l) => h('div', { class: 'cart-line' },
      h('span', { class: 'n' }, l.name),
      h('button', { type: 'button', 'aria-label': 'хасах', onclick: () => { state.cart = changeQty(state.cart, l.productId, -1); drawCart(); } }, '−'),
      h('span', { class: 'q' }, l.qty),
      h('button', { type: 'button', 'aria-label': 'нэмэх', onclick: () => { state.cart = changeQty(state.cart, l.productId, 1); drawCart(); } }, '+'),
      h('span', { class: 'a' }, formatMNT(l.price * l.qty)),
    )) : [h('div', { class: 'cart-empty' }, 'Бараан дээр дарж сагсанд нэмнэ')]));
    for (const b of payBtns) b.disabled = total === 0;
  };

  async function finish(payments, freeReason = null) {
    try {
      const sale = await repo.checkout({ saleId: state.saleId, cart: state.cart, payments, freeReason });
      state.cart = emptyCart();
      state.saleId = null;
      ctx.afterChange();
      toast(`№${sale.orderNo} хадгалагдлаа`);
      ctx.rerender();
      const settings = await repo.getSettings();
      if (settings.autoPrint) {
        const r = await printSale(sale, settings);
        if (r === 'printed') await repo.markPrinted(sale.id);
        else if (r === 'failed') toast(`№${sale.orderNo} хэвлэгдсэнгүй — Борлуулалтаас дахин хэвлэнэ`, true);
      }
      return true;
    } catch (e) {
      toast(errText(e), true);
      if (['STALE_DAY', 'NO_OPEN_DAY'].includes(e.message)) ctx.rerender();
      return false;
    }
  }

  const payCash = async () => {
    const total = cartTotal(state.cart);
    const given = moneyInput(null, { placeholder: 'Авсан мөнгө (заавал биш)' });
    const changeEl = h('div', { class: 'change' }, '');
    const upd = () => {
      const g = given.money();
      const c = g == null ? null : changeDue(g, total);
      changeEl.textContent = g == null ? '' : c == null ? 'Мөнгө дутуу байна' : `Хариулт: ${formatMNT(c)}`;
      changeEl.className = `change${g != null && c == null ? ' bad' : ''}`;
    };
    given.addEventListener('input', upd);
    const quick = [5000, 10000, 20000].filter((v) => v >= total).map((v) => h('button', { type: 'button', onclick: () => { given.value = String(v); upd(); } }, formatMNT(v)));
    await modal({
      title: `Бэлэн · ${formatMNT(total)}`,
      body: h('div', {}, h('label', {}, 'Авсан мөнгө'), given, h('div', { class: 'quick' }, h('button', { type: 'button', onclick: () => { given.value = String(total); upd(); } }, 'Яг'), quick), changeEl),
      actions: [{ label: 'Болих', value: false }, { label: 'Хадгалах', cls: 'primary', run: () => {
        const g = given.money();
        if (g != null && changeDue(g, total) == null) { toast('Авсан мөнгө дутуу байна', true); return false; }
        return finish(singlePayment(total, 'cash'));
      } }],
    });
  };

  const paySplit = async () => {
    const total = cartTotal(state.cart);
    const inputs = { cash: moneyInput(), transfer: moneyInput(), pos: moneyInput() };
    const rest = h('div', { class: 'change' });
    const parts = () => Object.entries(inputs).map(([method, el]) => ({ method, amount: el.money() || 0 })).filter((p) => p.amount > 0);
    const upd = () => {
      const v = validatePayments(total, parts());
      rest.textContent = v.ok ? 'Таарсан ✓' : v.remaining > 0 ? `Үлдэгдэл: ${formatMNT(v.remaining)}` : `Илүү: ${formatMNT(-v.remaining)}`;
      rest.className = `change ${v.ok ? 'good' : 'bad'}`;
    };
    for (const el of Object.values(inputs)) el.addEventListener('input', upd);
    upd();
    await modal({
      title: `Хувааж төлөх · ${formatMNT(total)}`,
      body: h('div', {}, Object.entries(inputs).map(([m, el]) => h('div', { class: 'split-row' }, h('strong', {}, METHOD_LABELS[m]),
        h('div', { class: 'row' }, el, h('button', { class: 'btn ghost', type: 'button', onclick: () => {
          const other = parts().filter((p) => p.method !== m).reduce((s, p) => s + p.amount, 0);
          el.value = String(Math.max(0, total - other)); upd();
        } }, 'Үлдсэн')))), rest),
      actions: [{ label: 'Болих', value: false }, { label: 'Хадгалах', cls: 'primary', run: () => {
        const v = validatePayments(total, parts());
        if (!v.ok) { toast(errText(v.error), true); return false; }
        return finish(parts());
      } }],
    });
  };

  const payFree = async () => {
    const total = cartTotal(state.cart);
    const reason = h('input', { type: 'text', placeholder: 'Жишээ нь: Зочин, Үйлчлэгч' });
    await modal({
      title: `Үнэгүй · ${formatMNT(total)}`,
      body: h('div', {}, h('p', { class: 'muted' }, 'Мөнгөн тооцоонд орохгүй, үлдэгдлээс хасагдана.'), h('label', {}, 'Шалтгаан'), reason),
      actions: [{ label: 'Болих', value: false }, { label: 'Хадгалах', cls: 'primary', run: () => {
        if (!reason.value.trim()) { toast(errText('FREE_REASON_REQUIRED'), true); return false; }
        return finish(singlePayment(total, 'free'), reason.value);
      } }],
    });
  };

  // Нэг товчоор хадгалах; давхар дарахаас хамгаалж товчийг түр идэвхгүй болгоно
  const once = (fn) => async (ev) => {
    const b = ev.currentTarget;
    if (b.disabled) return;
    payBtns.forEach((x) => { x.disabled = true; });
    try { await fn(); } finally { if (document.body.contains(b)) drawCart(); }
  };
  const btn = (label, cls, fn) => { const b = h('button', { type: 'button', class: `btn ${cls}`, onclick: once(fn) }, label); payBtns.push(b); return b; };

  const cartBox = h('div', { class: 'cart' }, lines,
    h('div', { class: 'cart-total' }, h('span', {}, 'НИЙТ'), totalEl),
    h('div', { class: 'paybtns' },
      btn('Бэлэн', 'primary', payCash),
      btn('Шилжүүлэг', 'primary', () => finish(singlePayment(cartTotal(state.cart), 'transfer'))),
      btn('ПОС', 'primary', () => finish(singlePayment(cartTotal(state.cart), 'pos'))),
      btn('Хуваах', 'sky', paySplit),
      btn('Үнэгүй', 'ghost', payFree),
      btn('Цуцлах', 'ghost', async () => { state.cart = emptyCart(); state.saleId = null; })));

  view.append(h('div', { class: 'till' }, h('div', {}, catBar, grid), cartBox));
  drawCats();
  drawGrid();
  drawCart();
}
