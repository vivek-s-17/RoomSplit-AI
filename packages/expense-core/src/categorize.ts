import type { Category } from './categories.ts';

// Deterministic keyword categorizer. Runs first and for free; AI is only a fallback for "others".
const RULES: [Category, RegExp][] = [
  ['electricity', /\b(electricity|electric|power bill|current bill|bescom|tneb|mseb|adani electricity|tata power)\b/],
  ['internet', /\b(internet|wi-?fi|broadband|fiber|fibre|jiofiber|act fibernet|hathway)\b/],
  ['gas', /\b(gas|lpg|cylinder|indane|bharat gas|hp gas)\b/],
  ['water', /\b(water bill|water can|water jar|water tanker|tanker|jal board)\b/],
  ['rent', /\b(rent|landlord)\b/],
  ['cleaning', /\b(cleaning|cleaner|maid|detergent|mop|broom|housekeeping|dishwash|phenyl|harpic)\b/],
  ['furniture', /\b(furniture|chair|table|sofa|mattress|bed|shelf|wardrobe|ikea|cupboard)\b/],
  ['entertainment', /\b(movie|movies|netflix|prime video|hotstar|spotify|party|bowling|concert|pvr|inox|bookmyshow|game|games|outing)\b/],
  ['groceries', /\b(grocery|groceries|vegetables?|veggies|fruits?|milk|supermarket|kirana|d-?mart|dmart|bigbasket|big basket|blinkit|zepto|instamart|reliance fresh|more retail|eggs?|bread|rice|atta|dal)\b/],
];

export function categorize(...texts: (string | undefined | null)[]): Category {
  const hay = texts.filter(Boolean).join(' ').toLowerCase();
  for (const [category, re] of RULES) if (re.test(hay)) return category;
  return 'others';
}
