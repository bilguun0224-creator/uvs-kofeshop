import { h, toast, modal, moneyInput, numberInput, confirmDialog, errText } from './dom.js';
import { formatMNT } from '../logic/money.js';
import { newId, localDayId } from '../logic/id.js';
import { requestSync, restoreFromSheet } from '../data/sync.js';
import { connectBlePrinter, printTestPage } from '../print/printer.js';
import { createPin } from './pin-dialog.js';

const KINDS = { made: 'Хийдэг ундаа (үлдэгдэлгүй)', ready: 'Бэлэн бараа (ширхгээр хасагдана)', supply: 'Түүхий эд (касс дээр зарагдахгүй)' };
const UNITS = ['ш', 'кг', 'г', 'л', 'мл', 'уут', 'хайрцаг'];

async function editProduct(ctx, p, categories) {
  const isNew = !p;
  p = p || { id: newId(), name: '', category: categories[0] || '', price: 0, kind: 'made', unit: 'ш', minStock: null, active: true, sort: 100 };
  const name = h('input', { type: 'text', value: p.name });
  const cat = h('input', { type: 'text', value: p.category, list: 'cat-list' });
  const dl = h('datalist', { id: 'cat-list' }, categories.map((c) => h('option', { value: c })));
  const price = moneyInput(p.price);
  const kind = h('select', {}, Object.entries(KINDS).map(([k, l]) => h('option', { value: k, selected: k === p.kind }, l)));
  const unit = h('select', {}, UNITS.map((u) => h('option', { value: u, selected: u === p.unit }, u)));
  const min = numberInput(p.minStock ?? '', { placeholder: 'Хоосон = сануулахгүй' });
  const sort = numberInput(p.sort ?? 100);
  const active = h('input', { type: 'checkbox', checked: p.active, style: 'width:auto;margin-right:8px' });
  const stockOnly = h('div', {}, h('label', {}, 'Нэгж'), unit, h('label', {}, 'Доод хэмжээ — үүнээс доош орвол «бага үлдлээ»'), min);
  const priceBox = h('div', {}, h('label', {}, 'Үнэ (₮)'), price);
  const sync = () => { stockOnly.hidden = kind.value === 'made'; priceBox.hidden = kind.value === 'supply'; };
  kind.addEventListener('change', sync);
  sync();
  await modal({
    title: isNew ? 'Бараа нэмэх' : 'Бараа засах',
    body: h('div', {}, h('label', {}, 'Нэр'), name, h('label', {}, 'Ангилал (касс дээрх таб)'), cat, dl, h('label', {}, 'Төрөл'), kind, priceBox, stockOnly,
      h('label', {}, 'Эрэмбэ (бага нь эхэнд)'), sort, h('label', { style: 'display:flex;align-items:center;color:inherit' }, active, 'Идэвхтэй (касс дээр харагдана)')),
    actions: [{ label: 'Болих', value: false }, { label: 'Хадгалах', cls: 'primary', run: async () => {
      const pr = kind.value === 'supply' ? 0 : price.money();
      if (!name.value.trim()) { toast('Нэр оруулна уу', true); return false; }
      if (pr == null) { toast('Үнээ зөв оруулна уу', true); return false; }
      const minV = min.value === '' || kind.value === 'made' ? null : Number(min.value);
      await ctx.repo.saveProduct({ ...p, name: name.value.trim(), category: cat.value.trim() || 'Бусад', price: pr, kind: kind.value,
        unit: kind.value === 'made' ? 'ш' : unit.value, minStock: Number.isFinite(minV) ? minV : null, active: active.checked, sort: Number(sort.value) || 0 });
      ctx.afterChange();
      toast('Хадгалагдлаа');
      ctx.rerender();
      return true;
    } }],
  });
}

export async function renderSettings(ctx) {
  const { repo, view } = ctx;
  const [products, s] = await Promise.all([repo.listProducts(), repo.getSettings()]);
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

  const menu = h('div', { class: 'card' },
    h('div', { class: 'row' }, h('h2', { class: 'grow', style: 'margin:0' }, 'Меню'), h('button', { class: 'btn primary', type: 'button', onclick: () => editProduct(ctx, null, categories) }, '+ Бараа нэмэх')),
    products.length ? h('table', { style: 'margin-top:10px' },
      h('tr', {}, h('th', {}, 'Нэр'), h('th', {}, 'Ангилал'), h('th', {}, 'Төрөл'), h('th', { class: 'num' }, 'Үнэ'), h('th')),
      products.map((p) => h('tr', { style: p.active ? '' : 'opacity:.5' },
        h('td', {}, p.name), h('td', {}, p.category), h('td', { class: 'muted' }, KINDS[p.kind].split(' (')[0]),
        h('td', { class: 'num' }, p.kind === 'supply' ? '—' : formatMNT(p.price)),
        h('td', {}, h('button', { class: 'btn ghost', type: 'button', onclick: () => editProduct(ctx, p, categories) }, 'Засах')))))
      : h('p', { class: 'muted' }, 'Меню хоосон. «Бараа нэмэх»-ээр эхэлнэ үү.'));

  const mode = h('select', {}, [['rawbt', 'RawBT апп (санал болгох)'], ['webbt', 'Bluetooth шууд (Chrome)'], ['off', 'Хэвлэхгүй']].map(([v, l]) => h('option', { value: v, selected: s.printMode === v }, l)));
  const auto = h('input', { type: 'checkbox', checked: s.autoPrint, style: 'width:auto;margin-right:8px' });
  const saveP = async () => { await repo.saveSettings({ printMode: mode.value, autoPrint: auto.checked }); toast('Хадгалагдлаа'); };
  mode.addEventListener('change', saveP);
  auto.addEventListener('change', saveP);
  const printer = h('div', { class: 'card' }, h('h2', {}, 'Хэвлэгч (58 мм)'),
    h('label', {}, 'Хэвлэх арга'), mode,
    h('label', { style: 'display:flex;align-items:center;color:inherit' }, auto, 'Төлбөр хадгалмагц автоматаар хэвлэх'),
    h('p', { class: 'muted' }, 'RawBT: Play Store-оос «RawBT» суулгаж, апп дотроо хэвлэгчээ Bluetooth-ээр холбоно.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        try { toast(`Холбогдлоо: ${await connectBlePrinter()}`); } catch (e) { toast(`Холбогдсонгүй: ${e.message}`, true); }
      } }, 'Bluetooth хэвлэгч холбох'),
      h('button', { class: 'btn sky', type: 'button', onclick: async () => {
        const r = await printTestPage(await repo.getSettings());
        toast(r === 'printed' ? 'Илгээлээ — монгол үсэг зөв гарсан эсэхийг шалгана уу' : r === 'off' ? 'Хэвлэх унтраалттай' : 'Хэвлэгдсэнгүй', r === 'failed');
      } }, 'Туршилтын хуудас')));

  const url = h('input', { type: 'url', value: s.syncUrl, placeholder: 'https://script.google.com/macros/s/.../exec' });
  const token = h('input', { type: 'text', value: s.syncToken, placeholder: 'setup()-ийн гаргасан нууц түлхүүр' });
  const sheet = h('div', { class: 'card' }, h('h2', {}, 'Google Sheet рүү хуулах'),
    h('label', {}, 'Web app холбоос'), url, h('label', {}, 'Нууц түлхүүр'), token,
    h('p', { class: 'muted' }, `Сүүлд хуулсан: ${s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString('mn-MN') : 'хэзээ ч'}`),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', type: 'button', onclick: async () => {
        await repo.saveSettings({ syncUrl: url.value.trim(), syncToken: token.value.trim() });
        const r = await requestSync();
        ctx.refreshBadge();
        toast(r?.error ? errText(r.error) : `Хадгалж, ${r?.sent || 0} бичлэг хуулагдлаа`, !!r?.error);
      } }, 'Хадгалах ба одоо хуулах'),
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        if (!(await confirmDialog('Sheet-ээс сэргээх', 'Шинэ/хоосон таблет дээр Sheet-д хадгалагдсан меню, борлуулалт, үлдэгдлийг татаж оруулна. Өгөгдөлтэй таблет дээр ажиллахгүй.', 'Сэргээх'))) return;
        try {
          await repo.saveSettings({ syncUrl: url.value.trim(), syncToken: token.value.trim() });
          const r = await restoreFromSheet(repo);
          toast(`${r.imported} бичлэг сэргээгдлээ`);
          ctx.rerender();
        } catch (e) { toast(errText(e), true); }
      } }, 'Sheet-ээс сэргээх')));

  const backup = h('div', { class: 'card' }, h('h2', {}, 'Нөөц ба PIN'),
    h('div', { class: 'row' },
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        const blob = new Blob([JSON.stringify(await repo.exportAll(), null, 1)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `kofeshop-backup-${localDayId(ctx.now())}.json` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } }, 'Нөөц файл татах'),
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => { if (await createPin(repo, 'PIN солих')) toast('PIN солигдлоо'); } }, 'PIN солих')));

  view.append(h('div', { style: 'max-width:900px;margin:0 auto' }, menu, printer, sheet, backup));
}
