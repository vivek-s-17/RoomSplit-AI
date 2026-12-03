import type { ParsedExpense } from './parseVoice.ts';

export interface AiSuggestion {
  name: string;
  amountPaise: number | null;
  category: ParsedExpense['category'];
  merchant: string | null;
  date: string | null;
}

/**
 * On-device parse wins. AI only fills what the parser could not: category "others", merchant,
 * name and a missing amount (flagged). The user still confirms every field in the form.
 */
export function mergeAi(local: ParsedExpense, ai: AiSuggestion | null): ParsedExpense {
  if (!ai) return local;
  const warnings = [...local.warnings];
  const out: ParsedExpense = { ...local, warnings };

  if (local.category === 'others' && ai.category !== 'others') {
    out.category = ai.category;
    const i = warnings.indexOf('Could not tell the category. Pick one.');
    if (i >= 0) warnings.splice(i, 1);
  }
  if (!local.merchant && ai.merchant) out.merchant = ai.merchant;
  if (!local.name && ai.name) out.name = ai.name;
  if (local.amountPaise === null && ai.amountPaise !== null) {
    out.amountPaise = ai.amountPaise;
    for (let i = warnings.length - 1; i >= 0; i--) if (/more than one number|no amount/i.test(warnings[i])) warnings.splice(i, 1);
    warnings.push('Amount was suggested by AI. Check it.');
  }
  return out;
}

/** True when the on-device parse left gaps worth one AI call. Keeps free-tier usage low. */
export function needsAi(p: ParsedExpense): boolean {
  return p.amountPaise === null || p.category === 'others' || !p.merchant || !p.name;
}
