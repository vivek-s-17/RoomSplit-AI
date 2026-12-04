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
    bg: '#F1F3EF',
    surface: '#FFFFFF',
    surfaceAlt: '#E2E8E2',
    ink: '#0F1B20',
    inkMuted: '#56666C',
    line: '#CBD4CE',
    primary: '#0B4F5C',
    onPrimary: '#FFFFFF',
    accent: '#FFC531',
    onAccent: '#0F1B20',
    positive: '#12805C',
    negative: '#C8372D',
    warning: '#8F6200',
  },
  dark: {
    bg: '#0C1519',
    surface: '#142228',
    surfaceAlt: '#1D2F36',
    ink: '#EEF3F0',
    inkMuted: '#93A6AC',
    line: '#2A3D44',
    primary: '#5FC3D1',
    onPrimary: '#06191D',
    accent: '#FFC531',
    onAccent: '#0F1B20',
    positive: '#4CCB9C',
    negative: '#FF7B6E',
    warning: '#FFC531',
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
