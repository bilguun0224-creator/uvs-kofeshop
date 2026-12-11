import { h, modal } from './dom.js';

function pinPad(onDone) {
  let v = '';
  const dots = h('div', { class: 'pin-dots' });
  const draw = () => { dots.textContent = '●'.repeat(v.length) + '○'.repeat(4 - v.length); };
  const press = (k) => {
    if (k === '⌫') v = v.slice(0, -1);
    else if (v.length < 4) v += k;
    draw();
    if (v.length === 4) { const x = v; v = ''; setTimeout(draw, 150); onDone(x); }
  };
  draw();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return h('div', {}, dots, h('div', { class: 'pin-pad' }, keys.map((k) => (k ? h('button', { type: 'button', onclick: () => press(k) }, k) : h('span')))));
}

// Ахлагчийн PIN асуух. true = зөв.
export function askPin(repo, title = 'Ахлагчийн PIN') {
  return new Promise((resolve) => {
    const msg = h('p', { class: 'muted' }, 'PIN кодоо оруулна уу');
    let finished = false;
    const pad = pinPad(async (pin) => {
      if (await repo.checkPin(pin)) {
        finished = true;
        document.querySelector('.modal-back')?.remove();
        resolve(true);
      } else {
        msg.textContent = 'PIN буруу байна';
        msg.className = 'bad';
      }
    });
    modal({ title, body: h('div', {}, msg, pad), actions: [{ label: 'Болих', value: false }] }).then(() => { if (!finished) resolve(false); });
  });
}

// Шинэ PIN хоёр удаа оруулж тогтоох
export function createPin(repo, title = 'Ахлагчийн PIN үүсгэх') {
  return new Promise((resolve) => {
    let first = null;
    const msg = h('p', { class: 'muted' }, 'Шинэ 4 оронтой PIN оруулна уу');
    const pad = pinPad(async (pin) => {
      if (!first) { first = pin; msg.textContent = 'Дахин оруулж баталгаажуулна уу'; msg.className = 'muted'; return; }
      if (first !== pin) { first = null; msg.textContent = 'Таарсангүй. Шинэ PIN-ээ дахин оруулна уу'; msg.className = 'bad'; return; }
      await repo.setPin(pin);
      document.querySelector('.modal-back')?.remove();
      resolve(true);
    });
    modal({ title, body: h('div', {}, msg, pad), actions: [{ label: 'Болих', value: false }] }).then(() => resolve(false));
  });
}
