import { Pressable, StyleSheet, ActivityIndicator, type PressableProps } from 'react-native';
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
  const border = variant === 'secondary' ? colors.ink : 'transparent';
  const tone = variant === 'primary' ? 'onPrimary' : variant === 'quiet' ? 'primary' : 'ink';
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress ? () => void onPress() : undefined}
      style={(s) => [
        styles.base,
        { backgroundColor: bg, borderColor: border, opacity: off ? 0.5 : s.pressed ? 0.85 : 1 },
        typeof style === 'function' ? style(s) : style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={colors[tone]} /> : <Text variant="bodyMedium" tone={tone}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});
