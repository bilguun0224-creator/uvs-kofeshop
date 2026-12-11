// Төгрөгийн дүнг харуулах, унших. Бүхэл тоо л зөвшөөрнө.
export function formatMNT(n) {
  const v = Math.round(Number(n) || 0);
  const sign = v < 0 ? '-' : '';
  return sign + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '₮';
}

export function parseMNT(s) {
  if (s == null) return null;
  const t = String(s).replace(/[\s,₮]/g, '');
  if (!/^\d+$/.test(t)) return null;
  return Number(t);
}
