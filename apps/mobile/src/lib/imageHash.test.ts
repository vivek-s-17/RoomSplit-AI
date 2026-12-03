import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { dHash, pngToGrey } from './imageHash';

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(Buffer.from(type), 4);
  out.set(data, 8);
  return out; // crc left zero on purpose: the decoder ignores it
}

function makePng(w: number, h: number, colorType: 0 | 2 | 6, pixel: (x: number, y: number) => number[], filter = 0): Uint8Array {
  const ch = colorType === 0 ? 1 : colorType === 2 ? 3 : 4;
  const rows: number[][] = [];
  for (let y = 0; y < h; y++) {
    const px: number[] = [];
    for (let x = 0; x < w; x++) px.push(...pixel(x, y));
    rows.push(px);
  }
  const raw: number[] = [];
  rows.forEach((row, y) => {
    raw.push(filter);
    row.forEach((v, i) => {
      const a = i >= ch ? row[i - ch] : 0;
      const b = y > 0 ? rows[y - 1][i] : 0;
      raw.push(((filter === 1 ? v - a : filter === 2 ? v - b : v) + 256) & 255);
    });
  });
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', new Uint8Array())];
  return Buffer.concat(parts);
}

describe('dHash', () => {
  it('all-rising gradient sets every bit: signed 64-bit -1', () => {
    expect(dHash(Array.from({ length: 72 }, (_, i) => i % 9))).toBe('-1');
  });
  it('all-falling gradient is 0', () => {
    expect(dHash(Array.from({ length: 72 }, (_, i) => 9 - (i % 9)))).toBe('0');
  });
  it('first comparison is the top bit', () => {
    const g = Array.from({ length: 72 }, (_, i) => 9 - (i % 9));
    g[0] = 0; // only row 0, col 0 < col 1
    expect(dHash(g)).toBe((-(2n ** 63n)).toString());
  });
});

describe('pngToGrey', () => {
  it('decodes grey, rgb and rgba', () => {
    for (const ct of [0, 2, 6] as const) {
      const png = makePng(9, 8, ct, (x) => (ct === 0 ? [x * 10] : ct === 2 ? [x * 10, x * 10, x * 10] : [x * 10, x * 10, x * 10, 255]));
      const { width, height, grey } = pngToGrey(png);
      expect([width, height]).toEqual([9, 8]);
      expect(Array.from(grey.slice(0, 9))).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80]);
    }
  });
  it('undoes sub and up filters', () => {
    for (const f of [1, 2]) {
      const { grey } = pngToGrey(makePng(9, 8, 0, (x, y) => [x * 10 + y], f));
      expect(grey[9 * 3 + 4]).toBe(43);
    }
  });
  it('rejects junk', () => {
    expect(() => pngToGrey(new Uint8Array(40))).toThrow();
  });
  it('same picture gives same hash, different picture differs', () => {
    const a = dHash(pngToGrey(makePng(9, 8, 0, (x, y) => [(x * 25 + y * 3) % 256])).grey);
    const b = dHash(pngToGrey(makePng(9, 8, 0, (x, y) => [(x * 25 + y * 3) % 256])).grey);
    const c = dHash(pngToGrey(makePng(9, 8, 0, (x) => [255 - x * 25])).grey);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
