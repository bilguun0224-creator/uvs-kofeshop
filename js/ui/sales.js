import { h, toast, modal, errText } from './dom.js';
import { formatMNT } from '../logic/money.js';
import { localTime } from '../logic/id.js';
import { METHOD_LABELS } from '../logic/payment.js';
import { printSale } from '../print/printer.js';
import { askPin } from './pin-dialog.js';

export async function renderSales(ctx) {
  const { repo, view } = ctx;
  const open = await repo.getOpenDay();
  const dayId = open?.id || (await repo.listDays())[0]?.id;
  if (!dayId) { view.append(h('p', { class: 'muted' }, 'Борлуулалт алга байна.')); return; }
  const sales = await repo.salesOfDay(dayId);
  const closed = !open || open.id !== dayId;

  const reprint = async (s) => {
    const r = await printSale(s, await repo.getSettings());
    if (r === 'printed') { await repo.markPrinted(s.id); toast(`№${s.orderNo} хэвлэгдлээ`); ctx.afterChange(); ctx.rerender(); }
    else if (r === 'off') toast('Хэвлэх унтраалттай байна (Тохиргоо)', true);
    else toast('Хэвлэгдсэнгүй', true);
  };
  const cancel = async (s) => {
    if (!(await askPin(repo))) return;
    const reason = h('input', { type: 'text', placeholder: 'Жишээ нь: буруу бараа товшсон' });
    await modal({
      title: `№${s.orderNo} цуцлах`,
      body: h('div', {}, h('p', {}, `${formatMNT(s.total)} — ${s.lines.map((l) => `${l.name} ×${l.qty}`).join(', ')}`), h('label', {}, 'Шалтгаан'), reason),
      actions: [{ label: 'Болих', value: false }, { label: 'Цуцлах', cls: 'danger', run: async () => {
        if (!reason.value.trim()) { toast('Шалтгаан бичнэ үү', true); return false; }
        try { await repo.voidSale(s.id, reason.value); toast(`№${s.orderNo} цуцлагдлаа`); ctx.afterChange(); ctx.rerender(); return true; } catch (e) { toast(errText(e), true); return false; }
      } }],
    });
  };

  view.append(h('div', { class: 'card' },
    h('h2', {}, `Борлуулалт · ${dayId}${closed ? ' (хаагдсан)' : ''}`),
    sales.length ? h('table', {},
      h('tr', {}, h('th', {}, '№'), h('th', {}, 'Цаг'), h('th', {}, 'Бараа'), h('th', { class: 'num' }, 'Дүн'), h('th', {}, 'Төлбөр'), h('th')),
      sales.map((s) => h('tr', { style: s.voided ? 'opacity:.5;text-decoration:line-through' : '' },
        h('td', {}, h('strong', {}, s.orderNo)),
        h('td', {}, localTime(new Date(s.createdAt))),
        h('td', {}, s.lines.map((l) => `${l.name} ×${l.qty}`).join(', '), s.freeReason ? h('div', { class: 'muted' }, `Үнэгүй: ${s.freeReason}`) : null,
          s.voided ? h('div', { class: 'bad' }, `Цуцалсан: ${s.voided.reason}`) : null),
        h('td', { class: 'num' }, formatMNT(s.total)),
        h('td', {}, s.payments.map((p) => (s.payments.length > 1 ? `${METHOD_LABELS[p.method]} ${formatMNT(p.amount)}` : METHOD_LABELS[p.method])).join(' + ')),
        h('td', { style: 'text-decoration:none' }, s.voided ? null : h('div', { class: 'row' },
          h('button', { class: `btn ${s.printed ? 'ghost' : 'sky'}`, type: 'button', onclick: () => reprint(s) }, s.printed ? 'Дахин хэвлэх' : 'Хэвлэх'),
          closed ? null : h('button', { class: 'btn ghost', type: 'button', onclick: () => cancel(s) }, 'Цуцлах')))))) : h('p', { class: 'muted' }, 'Одоогоор борлуулалт алга.')));
}
