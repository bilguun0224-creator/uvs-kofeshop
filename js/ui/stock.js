import { h, toast, modal, numberInput, errText } from './dom.js';

const fmtQty = (q) => (Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, ''));

export async function renderStock(ctx) {
  const { repo, view } = ctx;
  const [products, levels, low] = await Promise.all([repo.listProducts(), repo.stockLevels(), repo.lowStock()]);
  const tracked = products.filter((p) => p.active && p.kind !== 'made');
  const lowIds = new Set(low.map((x) => x.product.id));
  tracked.sort((a, b) => (lowIds.has(b.id) - lowIds.has(a.id)) || (a.sort ?? 0) - (b.sort ?? 0));

  const ask = async (title, hint, run) => {
    const qty = numberInput('', { placeholder: 'Тоо хэмжээ' });
    const note = h('input', { type: 'text', placeholder: 'Тэмдэглэл (заавал биш)' });
    await modal({
      title, body: h('div', {}, h('p', { class: 'muted' }, hint), qty, h('label', {}, 'Тэмдэглэл'), note),
      actions: [{ label: 'Болих', value: false }, { label: 'Хадгалах', cls: 'primary', run: async () => {
        const v = Number(qty.value);
        if (qty.value === '' || !Number.isFinite(v)) { toast('Тоо оруулна уу', true); return false; }
        try { await run(v, note.value.trim()); ctx.afterChange(); ctx.rerender(); return true; } catch (e) { toast(errText(e), true); return false; }
      } }],
    });
  };

  const listText = () => `Кофешоп — худалдан авах (${new Date().toLocaleDateString('mn-MN')}):\n${low.map((x) => `• ${x.product.name}: ${fmtQty(x.qty)} ${x.product.unit || ''} үлдсэн (доод ${x.product.minStock})`).join('\n')}`;

  view.append(
    h('div', { class: 'card' },
      h('h2', {}, 'Худалдан авах жагсаалт'),
      low.length ? h('div', {},
        h('ul', {}, low.map((x) => h('li', { class: 'bad' }, `${x.product.name}: ${fmtQty(x.qty)} ${x.product.unit || ''} үлдсэн (доод хэмжээ ${x.product.minStock})`))),
        h('div', { class: 'row' },
          h('button', { class: 'btn sky', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(listText()); toast('Хуулагдлаа'); } catch { toast('Хуулж чадсангүй', true); } } }, 'Хуулах'),
          navigator.share ? h('button', { class: 'btn ghost', type: 'button', onclick: () => navigator.share({ text: listText() }).catch(() => {}) }, 'Хуваалцах') : null))
        : h('p', { class: 'good' }, 'Бүх бараа хангалттай байна.')),
    h('div', { class: 'card' },
      h('h2', {}, 'Үлдэгдэл'),
      tracked.length ? h('table', {},
        h('tr', {}, h('th', {}, 'Бараа'), h('th', { class: 'num' }, 'Үлдэгдэл'), h('th', { class: 'num' }, 'Доод'), h('th')),
        tracked.map((p) => h('tr', { class: lowIds.has(p.id) ? 'low' : '' },
          h('td', {}, p.name, h('div', { class: 'muted', style: 'font-weight:400' }, p.kind === 'supply' ? 'Түүхий эд' : 'Бэлэн бараа')),
          h('td', { class: 'num' }, `${fmtQty(levels[p.id] || 0)} ${p.unit || ''}`),
          h('td', { class: 'num' }, p.minStock ?? '—'),
          h('td', {}, h('div', { class: 'row', style: 'justify-content:flex-end' },
            h('button', { class: 'btn primary', type: 'button', onclick: () => ask(`${p.name} — орлоо`, `Хэдэн ${p.unit || 'ширхэг'} орж ирсэн бэ?`, (v, n) => repo.receiveStock(p.id, v, n)) }, 'Орлоо'),
            h('button', { class: 'btn ghost', type: 'button', onclick: () => ask(`${p.name} — тоолох`, `Одоо бодитоор хэдэн ${p.unit || 'ширхэг'} байна вэ?`, (v) => repo.countStock(p.id, v)) }, 'Тоолох'))))))
        : h('p', { class: 'muted' }, 'Үлдэгдэл хөтлөх бараа алга. Ахлагч Тохиргоо → Меню-д «Бэлэн бараа» эсвэл «Түүхий эд» нэмнэ.')));
}
