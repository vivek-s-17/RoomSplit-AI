import { MAX_PAISE } from './money.ts';
import { categorize } from './categorize.ts';
import type { Category } from './categories.ts';

export interface ReceiptItem {
  name: string;
  quantity: number;
  pricePaise: number;
}

export interface ParsedReceipt {
  store?: string;
  date?: string; // YYYY-MM-DD
  totalPaise: number | null;
  taxPaise: number;
  discountPaise: number;
  items: ReceiptItem[];
  category: Category;
  warnings: string[];
}

const AMOUNT = /(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|\d+)/g;

function paise(text: string): number | null {
  const [i, f = ''] = text.replace(/,/g, '').split('.');
  const p = Number(i) * 100 + Number(f.padEnd(2, '0'));
  return Number.isSafeInteger(p) && p > 0 && p <= MAX_PAISE ? p : null;
}

/** Last money-looking number on a line, ignoring percentages like "18%". */
function lastAmount(line: string): number | null {
  const cleaned = line.replace(/\d+(?:\.\d+)?\s*%/g, ' ');
  const all = [...cleaned.matchAll(AMOUNT)].map((m) => m[1]);
  return all.length ? paise(all[all.length - 1]) : null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function validDate(y: number, m: number, d: number): string | undefined {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Indian receipts print day first (dd/mm/yyyy). */
export function extractDate(text: string): string | undefined {
  let m = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(text);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(text);
  if (m) return validDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = new RegExp(String.raw`\b(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s,-]+(\d{4}|\d{2})\b`).exec(text);
  if (m) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    if (mi >= 0) return validDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], mi + 1, +m[1]);
  }
  return undefined;
}

const NOT_STORE = /(receipt|invoice|tax|gstin|cash\s*memo|bill|welcome|thank|tel|phone|ph\b|mob|address|date|time|www|\.com|^\W*$)/i;
const TOTAL_STRONG = /(grand\s*total|net\s*(?:amount|payable)|amount\s*(?:due|payable)|total\s*(?:amount|payable|due)|bill\s*amount|amount\s*paid)/i;
const TOTAL_WEAK = /\btotal\b/i;
const NOT_TOTAL = /(sub\s*-?\s*total|total\s*(?:items?|qty|quantity|savings?|discount|tax|gst)|items?\s*total)/i;
const TAX = /\b(cgst|sgst|igst|gst|vat|tax)\b/i;
const DISCOUNT = /(discount|you\s*saved|savings?|offer)/i;
const NOT_ITEM = /(total|tax|gst|gstin|discount|savings?|round|change|cash|card|upi|paid|tendered|balance|phone|tel|mob|invoice|bill\s*no|date|qty\s*rate)/i;

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s&-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

export function parseReceipt(ocrText: string): ParsedReceipt {
  const lines = ocrText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const warnings: string[] = [];

  const store = lines.slice(0, 6).find((l) => /[A-Za-z]{3,}/.test(l) && !NOT_STORE.test(l));

  let strong: number | null = null;
  let weak: number | null = null;
  let tax = 0;
  let totalTax: number | null = null; // a printed "Total GST" line already includes CGST + SGST
  let discount = 0;
  const items: ReceiptItem[] = [];
  const everyAmount: number[] = [];

  for (const line of lines) {
    const amt = lastAmount(line);
    // Fallback pool: decimal amounts only, so dates, years and IDs never win.
    if (amt !== null && /\d\.\d{2}\b/.test(line) && !extractDate(line) && !/gstin|phone|tel|mob|invoice|bill\s*no/i.test(line)) everyAmount.push(amt);

    if (TOTAL_STRONG.test(line) && !NOT_TOTAL.test(line) && amt !== null) strong = amt;
    else if (TOTAL_WEAK.test(line) && !NOT_TOTAL.test(line) && amt !== null) weak = amt;
    else if (TAX.test(line) && !/gstin/i.test(line) && amt !== null) {
      if (/total\s*(?:tax|gst)/i.test(line)) totalTax = amt;
      else tax += amt;
    }
    else if (DISCOUNT.test(line) && amt !== null) discount += amt;
    else if (!NOT_ITEM.test(line)) {
      // "Basmati Rice 5kg   2 x 450.00   900.00" or "Milk 1L  60.00"
      const m = /^(.*?[A-Za-z].*?)\s+(?:(\d+(?:\.\d+)?)\s*[xX*]\s*\d[\d,]*(?:\.\d{1,2})?\s+)?₹?\s*(\d[\d,]*\.\d{2})\s*$/.exec(line);
      const p = m ? paise(m[3]) : null;
      if (m && p) items.push({ name: m[1].trim(), quantity: m[2] ? Number(m[2]) : 1, pricePaise: p });
    }
  }

  tax = totalTax ?? tax;
  let totalPaise = strong ?? weak;
  if (totalPaise === null && everyAmount.length) {
    totalPaise = Math.max(...everyAmount);
    warnings.push('No total line found. Used the largest amount. Check it.');
  }
  if (totalPaise === null) warnings.push('Could not read a total. Enter it yourself.');

  const date = extractDate(ocrText);
  if (!date) warnings.push('Could not read the date. Check it.');

  if (totalPaise !== null && items.length) {
    const sum = items.reduce((s, i) => s + i.pricePaise, 0) + tax - discount;
    if (Math.abs(sum - totalPaise) > 100) warnings.push('Items, tax and discount do not add up to the total. Check the items.');
  }

  const category = categorize(store, ...items.map((i) => i.name));
  return { store: store ? titleCase(store) : undefined, date, totalPaise, taxPaise: tax, discountPaise: discount, items, category, warnings };
}
