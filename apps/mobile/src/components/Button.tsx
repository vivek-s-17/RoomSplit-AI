import { StyleSheet, ActivityIndicator, type PressableProps } from 'react-native';
import { Pressy } from './motion';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';
import { Text } from './Text';

// onPress takes no event: callers pass plain handlers, and react-hook-form's handleSubmit (its event type differs from React Native's).
interface Props extends Omit<PressableProps, 'children' | 'onPress'> {
  onPress?: () => unknown;
  label: string;
  variant?: 'primary' | 'secondary' | 'quiet';
  loading?: boolean;
}

export function Button({ label, variant = 'primary', loading, disabled, style, onPress, ...rest }: Props) {
  const { colors } = useTheme();
  const bg = variant === 'primary' ? colors.primary : 'transparent';
  const border = variant === 'secondary' ? colors.primary : 'transparent';
  const tone = variant === 'primary' ? 'onPrimary' : 'primary';
  const off = disabled || loading;
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress ? () => void onPress() : undefined}
      style={[styles.base, { backgroundColor: bg, borderColor: border, opacity: off ? 0.5 : 1 }, typeof style === 'function' ? undefined : style]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={colors[tone]} /> : <Text variant="heading" tone={tone}>{label}</Text>}
    </Pressy>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});
