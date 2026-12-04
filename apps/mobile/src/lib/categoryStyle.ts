// Flat colour and icon for each expense category, so lists read at a glance.
import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const CATEGORY_STYLE: Record<string, { icon: IconName; tint: string }> = {
  groceries: { icon: 'cart-outline', tint: '#C6F432' },
  electricity: { icon: 'lightning-bolt', tint: '#7EE0D4' },
  water: { icon: 'water-outline', tint: '#8EC5F0' },
  internet: { icon: 'wifi', tint: '#B7A4FF' },
  rent: { icon: 'home-city-outline', tint: '#FF9F8A' },
  gas: { icon: 'fire', tint: '#F7A94B' },
  cleaning: { icon: 'broom', tint: '#B5E08A' },
  furniture: { icon: 'sofa-outline', tint: '#D9B99B' },
  entertainment: { icon: 'movie-open-outline', tint: '#FF9CCB' },
  others: { icon: 'dots-horizontal', tint: '#D9D3F2' },
};

export const styleFor = (category: string) => CATEGORY_STYLE[category.toLowerCase()] ?? CATEGORY_STYLE.others;
export const titleCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
