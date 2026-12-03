import { MAX_PAISE } from './money.ts';
import { categorize } from './categorize.ts';
import { toISODate } from './dates.ts';
import type { Category } from './categories.ts';

export interface ParsedExpense {
  name: string;
  amountPaise: number | null;
  category: Category;
  merchant?: string;
  date: string;
  warnings: string[];
}

const MULTIPLIERS: Record<string, number> = {
  k: 1_000, thousand: 1_000, hundred: 100, lakh: 100_000, lakhs: 100_000, lac: 100_000, lacs: 100_000, crore: 10_000_000, crores: 10_000_000,
};

const NUM = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?`;
const MULT = String.raw`(?:\s*(k|thousand|hundred|lakhs?|lacs?|crores?)\b)?`;

/** Number text plus optional multiplier to integer paise, with string math only (no float drift). */
function toPaise(numText: string, mult?: string): number | null {
  const [i, f = ''] = numText.replace(/,/g, '').split('.');
  const m = mult ? MULTIPLIERS[mult.toLowerCase()] : 1;
  const scale = 10 ** f.length; // 1, 10 or 100, always divides 100
  const paise = Number(i) * m * 100 + Number(f || '0') * m * (100 / scale);
  return Number.isSafeInteger(paise) && paise > 0 && paise <= MAX_PAISE ? paise : null;
}

/** Find the amount in a sentence. Currency-marked numbers win; a lone bare number is accepted. */
export function extractAmount(text: string): { paise: number | null; warning?: string } {
  const t = text.toLowerCase();
  const marked = [
    new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*(${NUM})${MULT}`),
    new RegExp(String.raw`(${NUM})${MULT}\s*(?:rupees?|rs\b\.?|inr|₹|bucks)`),
  ];
  for (const re of marked) {
    const m = re.exec(t);
    if (m) {
      const p = toPaise(m[1], m[2]);
      if (p) return { paise: p };
    }
  }
  const bare = [...t.matchAll(new RegExp(`(${NUM})${MULT}`, 'g'))];
  if (bare.length === 1) {
    const p = toPaise(bare[0][1], bare[0][2]);
    if (p) return { paise: p, warning: 'No currency word heard. Check the amount.' };
  }
  if (bare.length > 1) return { paise: null, warning: 'More than one number heard. Enter the amount yourself.' };
  return { paise: null, warning: 'No amount heard. Enter it yourself.' };
}

const STOP = String.raw`(?=\s+(?:for|of|worth|rs\.?|rupees?|inr|₹|on|using|via|paid|and|yesterday|today|last|with)\b|\s*[,.]|\s+\d|$)`;
const MERCHANT = new RegExp(String.raw`\b(?:from|at|in)\s+(?:the\s+)?([a-z0-9][a-z0-9&'.\- ]{0,40}?)${STOP}`, 'i');

const titleCase = (s: string) => s.replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

export function parseVoice(transcript: string, today: Date = new Date()): ParsedExpense {
  const text = transcript.trim().replace(/\s+/g, ' ');
  const warnings: string[] = [];
  if (!text) return { name: '', amountPaise: null, category: 'others', date: toISODate(today), warnings: ['Nothing was heard.'] };

  const amount = extractAmount(text);
  if (amount.warning) warnings.push(amount.warning);

  const m = MERCHANT.exec(text);
  const merchant = m ? titleCase(m[1].trim()) : undefined;

  const category = categorize(text);
  if (category === 'others') warnings.push('Could not tell the category. Pick one.');

  // Name: what was bought, without the leading verb. Falls back to the category.
  const head = text
    .replace(/^(?:i|we)?\s*(?:just\s+)?(?:bought|paid|purchased|spent|got|ordered|payed)\s+(?:for\s+)?/i, '')
    .split(/\b(?:from|at|for|of|worth|rs\.?|rupees?|inr|₹)\b|\d/i)[0]
    .replace(/\b(the|a|an|some|yesterday|today|day before yesterday)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const name = head ? head[0].toUpperCase() + head.slice(1) : category === 'others' ? '' : titleCase(category);

  const d = new Date(today);
  if (/\bday before yesterday\b/i.test(text)) d.setDate(d.getDate() - 2);
  else if (/\byesterday\b/i.test(text)) d.setDate(d.getDate() - 1);

  return { name, amountPaise: amount.paise, category, merchant, date: toISODate(d), warnings };
}
