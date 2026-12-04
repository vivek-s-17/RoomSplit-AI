import { Text as RNText, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, type Palette } from '../theme/tokens';
import { splitPaise } from '@roomsplit/expense-core';

interface Props {
  paise: number;
  size?: 'hero' | 'large' | 'row';
  tone?: keyof Pick<Palette, 'ink' | 'inkMuted' | 'positive' | 'negative'>;
  /** Show "+" for positive values (used for balances). */
  signed?: boolean;
  /** Overrides the tone colour (used on coloured cards). */
  color?: string;
}

const sizes = {
  hero: { rupee: 52, paise: 20, sym: 24 },
  large: { rupee: 30, paise: 15, sym: 16 },
  row: { rupee: 17, paise: 12, sym: 12 },
};

export function Amount({ paise, size = 'large', tone = 'ink', signed, color: override }: Props) {
  const { colors } = useTheme();
  const s = sizes[size];
  const p = splitPaise(paise);
  const color = override ?? colors[tone];
  const sign = p.negative ? '−' : signed && paise > 0 ? '+' : '';
  const num = { color, fontVariant: ['tabular-nums' as const] };
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'baseline' }}
      accessible
      accessibilityLabel={`${sign === '−' ? 'minus ' : ''}${p.rupees} rupees ${p.paise} paise`}
    >
      <RNText style={[num, { fontFamily: fonts.medium, fontSize: s.sym }]}>{sign}₹</RNText>
      <RNText style={[num, { fontFamily: fonts.display, fontSize: s.rupee, letterSpacing: -0.5 }]}>{p.rupees}</RNText>
      <RNText style={[num, { fontFamily: fonts.medium, fontSize: s.paise }]}>.{p.paise}</RNText>
    </View>
  );
}
