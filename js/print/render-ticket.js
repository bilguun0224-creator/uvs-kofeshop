// Захиалгын хуудсыг canvas дээр зурж 1-битийн зураг болгоно (58 мм = 384 цэг).
export const PAPER_DOTS = 384;

export function renderTicket(model, { title = 'Увс чуулган · Кофешоп' } = {}) {
  const W = PAPER_DOTS;
  const pad = 8;
  const rows = [];
  rows.push({ text: title, size: 22, weight: '400', align: 'center' });
  rows.push({ text: model.orderNo, size: 72, weight: '700', align: 'center' });
  rows.push({ text: `${model.date}  ${model.time}`, size: 24, weight: '400', align: 'center' });
  rows.push({ rule: true });
  for (const l of model.lines) rows.push({ text: l.text, right: l.qty, size: 32, weight: '700' });
  if (model.note) { rows.push({ rule: true }); rows.push({ text: model.note, size: 30, weight: '700', align: 'center' }); }

  const height = rows.reduce((h, r) => h + (r.rule ? 18 : Math.round(r.size * 1.35)), pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, height);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';
  let y = pad;
  for (const r of rows) {
    if (r.rule) { ctx.fillRect(pad, y + 8, W - pad * 2, 2); y += 18; continue; }
    ctx.font = `${r.weight} ${r.size}px sans-serif`;
    if (r.right) {
      const rw = ctx.measureText(r.right).width;
      ctx.textAlign = 'right';
      ctx.fillText(r.right, W - pad, y);
      ctx.textAlign = 'left';
      fitText(ctx, r.text, pad, y, W - pad * 3 - rw);
    } else {
      ctx.textAlign = r.align || 'left';
      ctx.fillText(r.text, r.align === 'center' ? W / 2 : pad, y, W - pad * 2);
    }
    y += Math.round(r.size * 1.35);
  }
  const img = ctx.getImageData(0, 0, W, height).data;
  const bits = new Uint8Array(W * height);
  for (let i = 0; i < bits.length; i++) {
    const lum = 0.299 * img[i * 4] + 0.587 * img[i * 4 + 1] + 0.114 * img[i * 4 + 2];
    bits[i] = lum < 128 ? 1 : 0;
  }
  return { bits, width: W, height, canvas };
}

function fitText(ctx, text, x, y, maxW) {
  let t = text;
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
  ctx.fillText(t === text ? t : `${t.slice(0, -1)}…`, x, y);
}
