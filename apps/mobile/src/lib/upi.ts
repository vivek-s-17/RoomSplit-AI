// UPI deep link. Integer paise in, a decimal string out, never a float.
const VPA = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export const isValidVpa = (v: string) => VPA.test(v.trim());

export function rupeeString(paise: number): string {
  if (!Number.isInteger(paise) || paise <= 0) throw new Error('amount must be positive whole paise');
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

/** Returns null when the receiver has no valid UPI id. The app then asks the payer to use another method. */
export function buildUpiLink(p: { vpa: string | null | undefined; name: string; paise: number; note: string }): string | null {
  const vpa = p.vpa?.trim();
  if (!vpa || !isValidVpa(vpa) || !Number.isInteger(p.paise) || p.paise <= 0) return null;
  const q = [
    ['pa', vpa],
    ['pn', p.name.slice(0, 40)],
    ['am', rupeeString(p.paise)],
    ['cu', 'INR'],
    ['tn', p.note.slice(0, 60)],
  ];
  return 'upi://pay?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}
