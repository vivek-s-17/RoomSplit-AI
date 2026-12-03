export const CATEGORIES = [
  'groceries', 'electricity', 'water', 'internet', 'rent', 'gas', 'cleaning', 'furniture', 'entertainment', 'others',
] as const;
export type Category = (typeof CATEGORIES)[number];
