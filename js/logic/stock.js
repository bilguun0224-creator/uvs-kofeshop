export function stockLevels(moves) {
  const out = {};
  for (const m of moves) out[m.productId] = (out[m.productId] || 0) + m.qty;
  return out;
}

// Доод хэмжээнд хүрсэн/доош орсон бараа, хамгийн яаралтай нь эхэнд
export function lowStock(products, levels) {
  return products
    .filter((p) => p.active && p.kind !== 'made' && p.minStock != null)
    .map((p) => ({ product: p, qty: levels[p.id] || 0 }))
    .filter((x) => x.qty <= x.product.minStock)
    .sort((a, b) => (a.qty - a.product.minStock) - (b.qty - b.product.minStock));
}

export function countMove(productId, currentQty, actualQty, newId, at) {
  const diff = actualQty - currentQty;
  if (diff === 0) return null;
  return { id: newId(), productId, qty: diff, reason: 'count', saleId: null, note: '', at };
}
