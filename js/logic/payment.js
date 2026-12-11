export const METHODS = ['cash', 'transfer', 'pos', 'free'];

export const METHOD_LABELS = { cash: 'Бэлэн', transfer: 'Шилжүүлэг', pos: 'ПОС', free: 'Үнэгүй' };

// Төлбөрийн хэсгүүдийн нийлбэр нийт дүнтэй яг тэнцүү байх ёстой.
export function validatePayments(total, payments) {
  if (!(total > 0)) return { ok: false, remaining: 0, error: 'EMPTY_CART' };
  const bad = payments.some((p) => !METHODS.includes(p.method) || !Number.isInteger(p.amount) || p.amount <= 0);
  const paid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remaining = total - paid;
  if (bad) return { ok: false, remaining, error: 'NOT_POSITIVE' };
  if (payments.some((p) => p.method === 'free') && payments.length > 1) {
    return { ok: false, remaining, error: 'FREE_MIXED' };
  }
  if (remaining > 0) return { ok: false, remaining, error: 'UNDER' };
  if (remaining < 0) return { ok: false, remaining, error: 'OVER' };
  return { ok: true, remaining: 0, error: null };
}

export function singlePayment(total, method) {
  return [{ method, amount: total }];
}

// Бэлнээр авсан мөнгөнөөс өгөх хариулт; дутуу бол null
export function changeDue(cashGiven, cashAmount) {
  return cashGiven >= cashAmount ? cashGiven - cashAmount : null;
}
