// Design tokens. Flat colour from a shared flat in India: teal walls, turmeric accent, brick red for owing, paper background.

export type ColorScheme = 'light' | 'dark';

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  inkMuted: string;
  line: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  positive: string; // money you receive
  negative: string; // money you owe
  warning: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    bg: '#F5F3FF',
    surface: '#FFFFFF',
    surfaceAlt: '#E8E4FB',
    ink: '#14102B',
    inkMuted: '#5E5A80',
    line: '#D9D3F2',
    primary: '#5B3DF5',
    onPrimary: '#FFFFFF',
    accent: '#C6F432',
    onAccent: '#14102B',
    positive: '#0E8F63',
    negative: '#E5484D',
    warning: '#8A5A00',
  },
  dark: {
    bg: '#110E22',
    surface: '#1B1733',
    surfaceAlt: '#2A2450',
    ink: '#F1EEFF',
    inkMuted: '#A8A3CF',
    line: '#352F63',
    primary: '#A794FF',
    onPrimary: '#14102B',
    accent: '#C6F432',
    onAccent: '#14102B',
    positive: '#4FD6A0',
    negative: '#FF7C80',
    warning: '#C6F432',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
export const GUTTER = 20;

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displayRegular: 'BricolageGrotesque_800ExtraBold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6 },
} as const;

export type TypeVariant = keyof typeof type;
