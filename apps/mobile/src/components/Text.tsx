import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { type, type TypeVariant, type Palette } from '../theme/tokens';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: keyof Pick<Palette, 'ink' | 'inkMuted' | 'primary' | 'positive' | 'negative' | 'warning' | 'onPrimary' | 'accent' | 'onAccent'>;
}

export function Text({ variant = 'body', tone = 'ink', style, ...rest }: Props) {
  const { colors } = useTheme();
  return <RNText {...rest} style={[type[variant], { color: colors[tone] }, style]} />;
}
