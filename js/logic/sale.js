import { cartTotal } from './cart.js';
import { validatePayments } from './payment.js';

export function buildSale({ id, dayId, orderNo, cart, payments, freeReason = null, at }) {
  const total = cartTotal(cart);
  const v = validatePayments(total, payments);
  if (!v.ok) throw new Error(v.error);
  const isFree = payments.some((p) => p.method === 'free');
  const reason = (freeReason || '').trim();
  if (isFree && !reason) throw new Error('FREE_REASON_REQUIRED');
  return {
    id, dayId, orderNo, createdAt: at,
    lines: cart.lines.map((l) => ({ ...l })),
    total,
    payments: payments.map((p) => ({ method: p.method, amount: p.amount })),
    freeReason: isFree ? reason : null,
    voided: null,
    printed: false,
  };
}

function movesFor(sale, productsById, newId, at, sign, reason) {
  return sale.lines
    .filter((l) => productsById[l.productId]?.kind === 'ready')
    .map((l) => ({ id: newId(), productId: l.productId, qty: sign * l.qty, reason, saleId: sale.id, note: '', at }));
}

export function saleMoves(sale, productsById, newId, at) {
  return movesFor(sale, productsById, newId, at, -1, 'sale');
}

export function voidMoves(sale, productsById, newId, at) {
  return movesFor(sale, productsById, newId, at, 1, 'void');
}
