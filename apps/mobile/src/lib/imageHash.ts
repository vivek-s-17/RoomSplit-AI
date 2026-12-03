// Perceptual photo hash (dHash) so the same receipt photographed twice is caught as a duplicate.
// Computed on the device from a 9x8 thumbnail. Only the 64-bit hash leaves the phone, never the image.
import { unzlibSync } from 'fflate';

/** 9 columns x 8 rows of grey values (row-major) -> signed 64-bit decimal string (Postgres bigint). */
export function dHash(grey: ArrayLike<number>): string {
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits = (bits << 1n) | (grey[y * 9 + x] < grey[y * 9 + x + 1] ? 1n : 0n);
    }
  }
  return BigInt.asIntN(64, bits).toString();
}

/** Minimal PNG decoder for what expo-image-manipulator writes: 8-bit grey, RGB or RGBA, not interlaced. Returns grey values. */
export function pngToGrey(png: Uint8Array): { width: number; height: number; grey: Uint8Array } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((b, i) => png[i] !== b)) throw new Error('not a png');
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let width = 0, height = 0, colorType = 0;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= png.length; ) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
    const data = png.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = view.getUint32(p + 8);
      height = view.getUint32(p + 12);
      if (png[p + 16] !== 8 || png[p + 20] !== 0) throw new Error('unsupported png');
      colorType = png[p + 17];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len; // length + type + data + crc (crc not checked: a wrong hash only means a missed duplicate)
  }
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 6 ? 4 : 0;
  if (!channels || !width || !height || width > 4096 || height > 4096) throw new Error('unsupported png');
  const joined = new Uint8Array(idat.reduce((n, c) => n + c.length, 0));
  idat.reduce((off, c) => (joined.set(c, off), off + c.length), 0);
  const raw = unzlibSync(joined);
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) throw new Error('short png');
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= channels ? out[y * stride + i - channels] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= channels && y > 0 ? out[(y - 1) * stride + i - channels] : 0;
      let v: number;
      if (f === 0) v = x;
      else if (f === 1) v = x + a;
      else if (f === 2) v = x + b;
      else if (f === 3) v = x + ((a + b) >> 1);
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw new Error('bad filter');
      out[y * stride + i] = v & 255;
    }
  }
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    grey[i] = channels === 1 ? out[i] : Math.round(0.299 * out[i * channels] + 0.587 * out[i * channels + 1] + 0.114 * out[i * channels + 2]);
  }
  return { width, height, grey };
}

/** Hash of the image at `uri`, or null when anything fails (duplicate check then falls back to amount, date and merchant). */
export async function hashImage(uri: string): Promise<string | null> {
  try {
    const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
    const small = await manipulateAsync(uri, [{ resize: { width: 9, height: 8 } }], { format: SaveFormat.PNG, base64: true });
    if (!small.base64) return null;
    const bin = atob(small.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const { width, height, grey } = pngToGrey(bytes);
    return width === 9 && height === 8 ? dHash(grey) : null;
  } catch {
    return null;
  }
}
