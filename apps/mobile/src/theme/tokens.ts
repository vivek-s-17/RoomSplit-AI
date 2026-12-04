// Design tokens. Bright and playful: violet primary, coral accent, mint for money in, soft lavender surfaces.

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
    bg: '#F6F3FF',
    surface: '#FFFFFF',
    surfaceAlt: '#ECE7FF',
    ink: '#1B1535',
    inkMuted: '#6B6485',
    line: '#E3DDF7',
    primary: '#6C4DFF',
    onPrimary: '#FFFFFF',
    accent: '#FF6B8A',
    onAccent: '#FFFFFF',
    positive: '#10A878',
    negative: '#E5484D',
    warning: '#B7791F',
  },
  dark: {
    bg: '#120F22',
    surface: '#1D1833',
    surfaceAlt: '#2A2347',
    ink: '#F3F0FF',
    inkMuted: '#A59FC4',
    line: '#322B52',
    primary: '#8E78FF',
    onPrimary: '#12091F',
    accent: '#FF7D98',
    onAccent: '#1B0A12',
    positive: '#3DDBA5',
    negative: '#FF7A7F',
    warning: '#F5C451',
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
export const GUTTER = 20;

export const fonts = {
  display: 'DMSans_700Bold',
  displayRegular: 'DMSans_500Medium',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6 },
} as const;

export type TypeVariant = keyof typeof type;
