// Display and input helpers. All amounts are integer paise. No floats.

/** Split integer paise into signed whole rupees (Indian grouping) and 2-digit paise. */
export function splitPaise(paise: number): { negative: boolean; rupees: string; paise: string } {
  if (!Number.isSafeInteger(paise)) throw new Error('paise must be a safe integer');
  const abs = Math.abs(paise);
  const r = String(Math.floor(abs / 100));
  const rupees =
    r.length > 3 ? `${r.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${r.slice(-3)}` : r;
  return { negative: paise < 0, rupees, paise: String(abs % 100).padStart(2, '0') };
}

export function formatPaise(paise: number): string {
  const p = splitPaise(paise);
  return `${p.negative ? '−' : ''}₹${p.rupees}.${p.paise}`;
}

export const MAX_PAISE = 10_000_000_000; // ₹10 crore, matches the database check

/**
 * Parse user-typed rupees ("2500", "2,500.5", "₹99.99") into integer paise using string math.
 * Returns null for anything else (negative, 3+ decimals, zero, over the cap, junk).
 */
export function parseRupeesToPaise(input: string): number | null {
  const s = input.replace(/[₹\s,]/g, '');
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return paise > 0 && paise <= MAX_PAISE ? paise : null;
}
