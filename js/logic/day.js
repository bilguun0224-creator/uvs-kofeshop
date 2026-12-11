const zero = () => ({ cash: 0, transfer: 0, pos: 0, free: 0 });

// Өдрийн нэгтгэл. Цуцалсан борлуулалт тоологдохгүй; «Үнэгүй» орлогод орохгүй.
export function summarizeDay(day, sales) {
  const byMethod = zero();
  const countByMethod = zero();
  let saleCount = 0;
  let voidCount = 0;
  for (const s of sales) {
    if (s.voided) { voidCount++; continue; }
    saleCount++;
    for (const p of s.payments) {
      byMethod[p.method] += p.amount;
      countByMethod[p.method] += 1;
    }
  }
  const revenue = byMethod.cash + byMethod.transfer + byMethod.pos;
  return { saleCount, voidCount, byMethod, countByMethod, revenue, expectedCash: (day.openingCash || 0) + byMethod.cash };
}

// Эерэг = илүү, сөрөг = дутуу
export function cashDiff(summary, countedCash) {
  return countedCash - summary.expectedCash;
}

export function canOpenDay(days, todayId) {
  if (days.some((d) => !d.closedAt)) return { ok: false, error: 'OPEN_DAY_EXISTS' };
  if (days.some((d) => d.id === todayId)) return { ok: false, error: 'ALREADY_CLOSED_TODAY' };
  return { ok: true, error: null };
}

export function nextOrderNo(salesOfDay) {
  return salesOfDay.length + 1;
}

export function topItems(sales, n = 5) {
  const map = new Map();
  for (const s of sales) {
    if (s.voided) continue;
    for (const l of s.lines) {
      const x = map.get(l.name) || { name: l.name, qty: 0, amount: 0 };
      x.qty += l.qty;
      x.amount += l.price * l.qty;
      map.set(l.name, x);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || b.amount - a.amount).slice(0, n);
}
