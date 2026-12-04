// Emoji and tint for each expense category, so lists read at a glance.
export const CATEGORY_STYLE: Record<string, { emoji: string; tint: string }> = {
  groceries: { emoji: '🛒', tint: '#FFE8B8' },
  electricity: { emoji: '💡', tint: '#FFF3A8' },
  water: { emoji: '💧', tint: '#C9ECFF' },
  internet: { emoji: '📶', tint: '#D9D2FF' },
  rent: { emoji: '🏠', tint: '#FFD3DC' },
  gas: { emoji: '🔥', tint: '#FFD9BF' },
  cleaning: { emoji: '🧼', tint: '#CFF5E6' },
  furniture: { emoji: '🛋️', tint: '#E8DCCB' },
  entertainment: { emoji: '🎬', tint: '#F5CFFF' },
  others: { emoji: '✨', tint: '#E3E0F2' },
};

export const styleFor = (category: string) => CATEGORY_STYLE[category.toLowerCase()] ?? CATEGORY_STYLE.others;
export const titleCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
