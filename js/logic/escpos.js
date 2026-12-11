// 1-битийн зургийг ESC/POS raster (GS v 0) команд болгоно. bits: 1 = хар, мөр мөрөөр.
const MAX_ROWS = 255;

export function rasterToEscPos(bits, width, height) {
  const bytesPerRow = Math.ceil(width / 8);
  const chunks = [[0x1b, 0x40]]; // ESC @ — хэвлэгчийг эхлүүлэх
  for (let y0 = 0; y0 < height; y0 += MAX_ROWS) {
    const rows = Math.min(MAX_ROWS, height - y0);
    const block = new Uint8Array(8 + bytesPerRow * rows);
    block.set([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, rows & 0xff, rows >> 8]);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        if (bits[(y0 + y) * width + x]) block[8 + y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    chunks.push(block);
  }
  chunks.push([0x1b, 0x64, 0x04]);       // ESC d 4 — 4 мөр урагшлуулах
  chunks.push([0x1d, 0x56, 0x42, 0x00]); // GS V 66 0 — зүсэх
  const out = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
