// Design tokens. "Ledger paper": warm paper, ink text, forest primary, ochre accent.
// Avoids purple/blue gradients on purpose. Contrast checked for body text on bg/surface.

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
    bg: '#F4EFE6',
    surface: '#FBF8F2',
    surfaceAlt: '#ECE5D8',
    ink: '#17231E',
    inkMuted: '#59665E',
    line: '#D9D1C1',
    primary: '#1E5A46',
    onPrimary: '#F4EFE6',
    accent: '#C98A12',
    onAccent: '#17231E',
    positive: '#2A7550',
    negative: '#A63F29',
    warning: '#8A5E00',
  },
  dark: {
    bg: '#101814',
    surface: '#17211C',
    surfaceAlt: '#1F2B25',
    ink: '#ECE6D8',
    inkMuted: '#9CA9A1',
    line: '#2B3832',
    primary: '#5BB28F',
    onPrimary: '#0E1713',
    accent: '#E3AE3C',
    onAccent: '#17231E',
    positive: '#6CC49A',
    negative: '#E58A72',
    warning: '#E3AE3C',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const GUTTER = 20;

export const fonts = {
  display: 'Fraunces_600SemiBold',
  displayRegular: 'Fraunces_400Regular',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' as const },
} as const;

export type TypeVariant = keyof typeof type;
