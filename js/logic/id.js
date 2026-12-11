export function newId() {
  return globalThis.crypto.randomUUID();
}

const pad = (n) => String(n).padStart(2, '0');

// Төхөөрөмжийн орон нутгийн огноо 'YYYY-MM-DD'
export function localDayId(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
