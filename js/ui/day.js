import { h, toast, moneyInput, confirmDialog, errText } from './dom.js';
import { formatMNT } from '../logic/money.js';
import { localDayId } from '../logic/id.js';
import { cashDiff, topItems } from '../logic/day.js';
import { METHOD_LABELS } from '../logic/payment.js';
import { requestSync } from '../data/sync.js';
import { askPin } from './pin-dialog.js';

const diffText = (d) => (d === 0 ? 'Таарсан' : d < 0 ? `${formatMNT(-d)} дутуу` : `${formatMNT(d)} илүү`);
const diffCls = (d) => (d === 0 ? 'good' : 'bad');

// Касс дээр өдөр нээгдээгүй/хуучин өдөр нээлттэй үед
export async function renderDayGate(ctx, openDay) {
  const { repo, view } = ctx;
  if (openDay) {
    view.append(h('div', { class: 'card center-box' },
      h('h2', {}, `Өмнөх өдөр (${openDay.id}) хаагдаагүй байна`),
      h('p', {}, 'Шинэ өдөр нээхээс өмнө тэр өдрийн тооцоог хаана уу.'),
      h('button', { class: 'btn primary big', type: 'button', onclick: () => ctx.go('day') }, 'Өдөр хаах руу')));
    return;
  }
  const today = localDayId(ctx.now());
  const closedToday = (await repo.listDays()).find((d) => d.id === today);
  if (closedToday) {
    view.append(h('div', { class: 'card center-box' },
      h('h2', {}, 'Өнөөдрийн касс хаагдсан'),
      h('p', {}, 'Дахин зарах шаардлагатай бол ахлагч өдрийг дахин нээнэ.'),
      h('button', { class: 'btn primary big', type: 'button', onclick: () => reopen(ctx, today) }, 'Дахин нээх (ахлагч)')));
    return;
  }
  const opening = moneyInput(0);
  view.append(h('div', { class: 'card center-box' },
    h('h2', {}, `Өдөр нээх · ${today}`),
    h('label', {}, 'Хайрцагт байгаа эхний бэлэн мөнгө (хариулт)'), opening,
    h('div', { class: 'row', style: 'margin-top:16px' },
      h('button', { class: 'btn primary big grow', type: 'button', onclick: async (e) => {
        const b = e.currentTarget;
        const v = opening.money();
        if (v == null) return toast('Дүнгээ зөв оруулна уу', true);
        b.disabled = true;
        try { await repo.openDay(v); ctx.afterChange(); toast('Өдөр нээгдлээ'); ctx.go('till'); } catch (err) { toast(errText(err), true); b.disabled = false; }
      } }, 'Нээх'))));
}

async function reopen(ctx, dayId) {
  if (!(await askPin(ctx.repo))) return;
  try { await ctx.repo.reopenDay(dayId); ctx.afterChange(); toast(`${dayId} дахин нээгдлээ`); ctx.rerender(); } catch (e) { toast(errText(e), true); }
}

function checkBlock(label, hint, initial = null) {
  let ok = true;
  const diff = moneyInput(null, { placeholder: 'Зөрүүний дүн' });
  diff.hidden = true;
  const yes = h('button', { type: 'button', class: 'btn primary' }, 'Таарсан');
  const no = h('button', { type: 'button', class: 'btn ghost' }, 'Таараагүй');
  const set = (v) => { ok = v; yes.className = `btn ${v ? 'primary' : 'ghost'}`; no.className = `btn ${v ? 'ghost' : 'danger'}`; diff.hidden = v; };
  yes.onclick = () => set(true);
  no.onclick = () => set(false);
  if (initial && !initial.ok) { set(false); diff.value = String(initial.diff); }
  const el = h('div', {}, h('label', {}, label), h('p', { class: 'muted', style: 'margin:0 0 6px' }, hint), h('div', { class: 'row' }, yes, no), diff);
  return { el, value: () => ({ ok, diff: ok ? 0 : (diff.money() || 0) }) };
}

function summaryTable(s) {
  return h('table', {},
    h('tr', {}, h('th', {}, 'Төлбөр'), h('th', { class: 'num' }, 'Тоо'), h('th', { class: 'num' }, 'Дүн')),
    ['cash', 'transfer', 'pos', 'free'].map((m) => h('tr', {}, h('td', {}, METHOD_LABELS[m]), h('td', { class: 'num' }, s.countByMethod[m]), h('td', { class: 'num' }, formatMNT(s.byMethod[m])))),
    h('tr', {}, h('td', {}, h('strong', {}, 'Орлого (үнэгүйгээс бусад)')), h('td', { class: 'num' }, s.saleCount - s.countByMethod.free), h('td', { class: 'num' }, h('strong', {}, formatMNT(s.revenue)))),
    s.voidCount ? h('tr', {}, h('td', { class: 'muted' }, 'Цуцалсан'), h('td', { class: 'num muted' }, s.voidCount), h('td')) : null);
}

export async function renderDay(ctx) {
  const { repo, view } = ctx;
  const open = await repo.getOpenDay();
  if (open) {
    const s = await repo.daySummary(open.id);
    const sales = await repo.salesOfDay(open.id);
    const counted = moneyInput(open.countedCash ?? null, { placeholder: 'Хайрцаг дахь бэлнийг тоолоод оруулна' });
    const prev = open.firstClosedAt ? h('p', { class: 'bad' },
      `Энэ өдрийг өмнө нь хаасан (${new Date(open.firstClosedAt).toLocaleString('mn-MN')}): тоолсон бэлэн ${formatMNT(open.countedCash ?? 0)}. `,
      'Тэр үеийн тоог доор бөглөсөн — мөнгө дахин тоолоогүй бол өөрчлөхгүй.') : null;
    const diffEl = h('div', { class: 'change' });
    counted.addEventListener('input', () => {
      const v = counted.money();
      if (v == null) { diffEl.textContent = ''; return; }
      const d = cashDiff(s, v);
      diffEl.textContent = diffText(d);
      diffEl.className = `change ${diffCls(d)}`;
    });
    const tr = checkBlock('Шилжүүлэг', `Програмын дүн ${formatMNT(s.byMethod.transfer)} — банкны аппын орлоготой харьцуулна уу.`, open.transferCheck);
    const pos = checkBlock('ПОС', `Програмын дүн ${formatMNT(s.byMethod.pos)} — ПОС төхөөрөмжийн өдрийн тайлантай харьцуулна уу.`, open.posCheck);
    if (open.countedCash != null) counted.dispatchEvent(new Event('input'));
    const note = h('textarea', { rows: 2, placeholder: 'Тэмдэглэл (заавал биш)' });
    note.value = open.note || '';
    const top = topItems(sales, 5);
    view.append(h('div', { class: 'center-box', style: 'max-width:640px' },
      h('div', { class: 'card' }, h('h2', {}, `Өдөр хаах · ${open.id}`), summaryTable(s),
        h('p', {}, 'Эхний бэлэн: ', formatMNT(open.openingCash), ' · ', h('strong', {}, `Хүлээгдэж буй бэлэн: ${formatMNT(s.expectedCash)}`))),
      top.length ? h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, 'Хамгийн их зарагдсан'),
        h('table', {}, top.map((t) => h('tr', {}, h('td', {}, t.name), h('td', { class: 'num' }, `×${t.qty}`), h('td', { class: 'num' }, formatMNT(t.amount)))))) : null,
      h('div', { class: 'card' },
        prev, h('label', {}, 'Тоолсон бэлэн мөнгө'), counted, diffEl, tr.el, pos.el, h('label', {}, 'Тэмдэглэл'), note,
        h('div', { class: 'row', style: 'margin-top:16px' }, h('button', { class: 'btn danger big grow', type: 'button', onclick: async (e) => {
          const b = e.currentTarget;
          const v = counted.money();
          if (v == null) return toast('Тоолсон бэлэн мөнгөө оруулна уу', true);
          if (!(await confirmDialog('Өдөр хаах уу?', `Бэлэн: ${diffText(cashDiff(s, v))}. Хаасны дараа энэ өдөрт зарах, цуцлах боломжгүй.`, 'Хаах', 'danger'))) return;
          b.disabled = true;
          try {
            await repo.closeDay({ countedCash: v, transferCheck: tr.value(), posCheck: pos.value(), note: note.value.trim() });
            toast('Өдөр хаагдлаа');
            const r = await requestSync();
            const left = await repo.outboxCount();
            ctx.refreshBadge();
            if (left) toast(`${left} бичлэг Sheet рүү хуулагдаагүй — интернэт асаагаад хүлээнэ үү${r?.error ? ` (${errText(r.error)})` : ''}`, true);
            ctx.rerender();
          } catch (err) { toast(errText(err), true); b.disabled = false; }
        } }, 'Өдөр хаах')))));
  } else {
    await renderDayGate(ctx, null);
  }

  const closed = (await repo.listDays()).filter((d) => d.closedAt).slice(0, 10);
  if (closed.length) {
    view.append(h('div', { class: 'card center-box', style: 'max-width:640px' }, h('h3', { style: 'margin-top:0' }, 'Сүүлийн хаасан өдрүүд'),
      h('table', {}, h('tr', {}, h('th', {}, 'Огноо'), h('th', { class: 'num' }, 'Орлого'), h('th', { class: 'num' }, 'Бэлэн'), h('th'), h('th')),
        closed.map((d) => h('tr', {},
          h('td', {}, d.id),
          h('td', { class: 'num' }, formatMNT(d.summary?.revenue || 0)),
          h('td', { class: `num ${diffCls(d.cashDiff)}` }, diffText(d.cashDiff)),
          h('td', { class: 'muted' }, [d.transferCheck && !d.transferCheck.ok ? 'Шилж. таараагүй' : '', d.posCheck && !d.posCheck.ok ? 'ПОС таараагүй' : ''].filter(Boolean).join(', ')),
          h('td', {}, h('button', { class: 'btn ghost', type: 'button', onclick: () => reopen(ctx, d.id) }, 'Дахин нээх')))))));
  }
}
