import { localDayId, localTime } from './id.js';

// Бэлтгэгчид өгөх захиалгын хуудас: дугаар, цаг, бараа × тоо. Үнэ, төлбөр гарахгүй.
export function ticketModel(sale) {
  const d = new Date(sale.createdAt);
  return {
    orderNo: `№${sale.orderNo}`,
    time: localTime(d),
    date: localDayId(d),
    lines: sale.lines.map((l) => ({ text: l.name, qty: `×${l.qty}` })),
    note: sale.payments.some((p) => p.method === 'free') ? 'Үнэгүй' : null,
  };
}
