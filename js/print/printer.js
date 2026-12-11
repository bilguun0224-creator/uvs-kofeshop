import { ticketModel } from '../logic/receipt.js';
import { rasterToEscPos, toBase64 } from '../logic/escpos.js';
import { renderTicket } from './render-ticket.js';

// Түгээмэл BLE чекийн хэвлэгчийн service-үүд
const BLE_SERVICES = [
  0x18f0,
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  0xff00,
];
let bleChar = null;

function bytesFor(model) {
  const { bits, width, height } = renderTicket(model);
  return rasterToEscPos(bits, width, height);
}

async function sendRawBT(bytes) {
  // RawBT апп «rawbt:» холбоосыг хүлээн авч хэвлэгч рүү Bluetooth-ээр дамжуулна
  globalThis.location.href = `rawbt:base64,${toBase64(bytes)}`;
}

async function findWritable(server) {
  for (const s of await server.getPrimaryServices()) {
    for (const c of await s.getCharacteristics()) {
      if (c.properties.write || c.properties.writeWithoutResponse) return c;
    }
  }
  throw new Error('NO_WRITABLE');
}

// Тохиргооноос нэг удаа: хэвлэгч сонгох (хэрэглэгчийн товч дарахаар дуудагдах ёстой)
export async function connectBlePrinter() {
  const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
  const server = await device.gatt.connect();
  bleChar = await findWritable(server);
  device.addEventListener('gattserverdisconnected', () => { bleChar = null; });
  return device.name || 'Хэвлэгч';
}

async function reconnectBle() {
  if (bleChar) return bleChar;
  const devices = (await navigator.bluetooth.getDevices?.()) || [];
  for (const d of devices) {
    try { bleChar = await findWritable(await d.gatt.connect()); return bleChar; } catch { /* дараагийнх */ }
  }
  throw new Error('NOT_CONNECTED');
}

async function sendBle(bytes) {
  const ch = await reconnectBle();
  for (let i = 0; i < bytes.length; i += 180) {
    const part = bytes.subarray(i, i + 180);
    if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(part);
    else await ch.writeValue(part);
  }
}

async function send(model, settings) {
  if (settings.printMode === 'off') return 'off';
  try {
    const bytes = bytesFor(model);
    if (settings.printMode === 'webbt') await sendBle(bytes);
    else await sendRawBT(bytes);
    return 'printed';
  } catch (e) {
    console.warn('Хэвлэлт амжилтгүй', e);
    return 'failed';
  }
}

export function printSale(sale, settings) {
  return send(ticketModel(sale), settings);
}

export function printTestPage(settings) {
  const now = new Date();
  return send({ orderNo: '№1', date: 'Туршилт', time: now.toTimeString().slice(0, 5), lines: [{ text: 'Өө Үү Ёё Аа', qty: '×1' }, { text: 'Латте', qty: '×2' }], note: null }, settings);
}
