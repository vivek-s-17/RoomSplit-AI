import { describe, expect, it } from 'vitest';
import { mergeAi, needsAi } from './mergeAi.ts';
import { parseVoice } from './parseVoice.ts';

const today = new Date(2026, 11, 3);
const ai = { name: 'Snacks', amountPaise: 9900, category: 'entertainment' as const, merchant: 'PVR', date: null };

describe('mergeAi', () => {
  it('returns the local parse when AI is unavailable', () => {
    const local = parseVoice('bought groceries from d-mart for 2500 rupees', today);
    expect(mergeAi(local, null)).toEqual(local);
  });
  it('never overrides what the parser found', () => {
    const local = parseVoice('bought groceries from d-mart for 2500 rupees', today);
    expect(mergeAi(local, ai)).toMatchObject({ amountPaise: 250000, category: 'groceries', merchant: 'D-Mart' });
  });
  it('fills gaps and flags an AI-suggested amount', () => {
    const local = parseVoice('got something yesterday', today);
    const merged = mergeAi(local, ai);
    expect(merged).toMatchObject({ amountPaise: 9900, category: 'entertainment', merchant: 'PVR' });
    expect(merged.warnings).toContain('Amount was suggested by AI. Check it.');
    expect(merged.warnings).not.toContain('Could not tell the category. Pick one.');
  });
});

describe('needsAi', () => {
  it('skips the call when the parse is complete', () => expect(needsAi(parseVoice('bought groceries from d-mart for 2500 rupees', today))).toBe(false));
  it('asks when anything is missing', () => expect(needsAi(parseVoice('bought groceries for 2500 rupees', today))).toBe(true));
});
