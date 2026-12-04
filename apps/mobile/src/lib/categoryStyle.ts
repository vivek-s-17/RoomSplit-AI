// Flat colour and icon for each expense category, so lists read at a glance.
import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const CATEGORY_STYLE: Record<string, { icon: IconName; tint: string }> = {
  groceries: { icon: 'cart-outline', tint: '#FFC531' },
  electricity: { icon: 'lightning-bolt', tint: '#7FD6CC' },
  water: { icon: 'water-outline', tint: '#8EC5F0' },
  internet: { icon: 'wifi', tint: '#B9A3F0' },
  rent: { icon: 'home-city-outline', tint: '#F59A86' },
  gas: { icon: 'fire', tint: '#F7A94B' },
  cleaning: { icon: 'broom', tint: '#B5E08A' },
  furniture: { icon: 'sofa-outline', tint: '#D9B99B' },
  entertainment: { icon: 'movie-open-outline', tint: '#F29BC6' },
  others: { icon: 'dots-horizontal', tint: '#CBD4CE' },
};

export const styleFor = (category: string) => CATEGORY_STYLE[category.toLowerCase()] ?? CATEGORY_STYLE.others;
export const titleCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
