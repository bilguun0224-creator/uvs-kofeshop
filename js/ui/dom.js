import { formatMNT, parseMNT } from '../logic/money.js';

// h('div', {class:'x', onclick}, child, ...) — жижиг DOM туслах
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

let toastTimer;
export function toast(msg, bad = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `show${bad ? ' bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, bad ? 4500 : 2500);
}

// Цонх. actions: [{label, cls, value, run?: async () => false|any}] — run false буцаавал цонх хаагдахгүй.
export function modal({ title, body, actions }) {
  return new Promise((resolve) => {
    const back = h('div', { class: 'modal-back' });
    const close = (v) => { back.remove(); resolve(v); };
    const btns = actions.map((a) => h('button', {
      class: `btn ${a.cls || ''}`, type: 'button',
      onclick: async (ev) => {
        const b = ev.currentTarget;
        if (a.run) {
          b.disabled = true;
          let r;
          try { r = await a.run(); } finally { b.disabled = false; }
          if (r === false) return;
          close(r === undefined ? a.value : r);
        } else close(a.value);
      },
    }, a.label));
    const box = h('div', { class: 'modal' }, title ? h('h2', {}, title) : null, body, h('div', { class: 'actions' }, btns));
    back.append(box);
    back.addEventListener('click', (e) => { if (e.target === back) close(undefined); });
    document.body.append(back);
    box.querySelector('input,select,textarea')?.focus();
  });
}

export function moneyInput(value = null, props = {}) {
  const el = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', placeholder: '0', ...props });
  if (value != null) el.value = formatMNT(value).replace('₮', '');
  el.addEventListener('blur', () => { const v = parseMNT(el.value); if (v != null) el.value = formatMNT(v).replace('₮', ''); });
  el.money = () => parseMNT(el.value);
  return el;
}

export function numberInput(value = '', props = {}) {
  return h('input', { type: 'number', inputMode: 'decimal', step: 'any', value, ...props });
}

export async function confirmDialog(title, text, okLabel = 'Тийм', cls = 'primary') {
  return (await modal({ title, body: h('p', {}, text), actions: [{ label: 'Болих', value: false }, { label: okLabel, cls, value: true }] })) === true;
}

export const ERRORS = {
  NO_OPEN_DAY: 'Өдөр нээгдээгүй байна.',
  STALE_DAY: 'Өмнөх өдөр хаагдаагүй байна. Эхлээд хаана уу.',
  OPEN_DAY_EXISTS: 'Өөр өдөр нээлттэй байна. Эхлээд түүнийг хаана уу.',
  ALREADY_CLOSED_TODAY: 'Өнөөдрийг аль хэдийн хаасан. Ахлагч «Дахин нээх»-ээр нээнэ.',
  DAY_CLOSED: 'Энэ өдөр хаагдсан. Ахлагч өдрийг дахин нээсний дараа цуцална.',
  ALREADY_VOIDED: 'Аль хэдийн цуцалсан.',
  UNDER: 'Төлбөр дутуу байна.',
  OVER: 'Төлбөр илүү байна.',
  NOT_POSITIVE: 'Дүн буруу байна.',
  FREE_MIXED: '«Үнэгүй»-г бусад төлбөртэй хольж болохгүй.',
  FREE_REASON_REQUIRED: 'Үнэгүй өгсөн шалтгааныг бичнэ үү.',
  EMPTY_CART: 'Сагс хоосон байна.',
  NOT_EMPTY: 'Энэ таблетад өгөгдөл байгаа тул сэргээх боломжгүй.',
  NO_CONFIG: 'Sheet-ийн холбоос, нууц түлхүүрийг оруулаагүй байна.',
  NETWORK: 'Интернэт холбогдсонгүй.',
  AUTH: 'Нууц түлхүүр буруу байна.',
  SERVER: 'Sheet талд алдаа гарлаа.',
  INVALID_PIN: 'PIN 4 оронтой тоо байна.',
};
export const errText = (e) => ERRORS[e?.message || e] || `Алдаа: ${e?.message || e}`;
