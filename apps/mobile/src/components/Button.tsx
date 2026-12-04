import { Pressable, StyleSheet, ActivityIndicator, type PressableProps } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';
import { Text } from './Text';
import { tick } from './motion';

// onPress takes no event: callers pass plain handlers, and react-hook-form's handleSubmit (its event type differs from React Native's).
interface Props extends Omit<PressableProps, 'children' | 'onPress' | 'style'> {
  onPress?: () => unknown;
  label: string;
  variant?: 'primary' | 'secondary' | 'quiet';
  loading?: boolean;
}

/** Sticker button: ink outline and a thick bottom edge that flattens when pressed. */
export function Button({ label, variant = 'primary', loading, disabled, onPress, ...rest }: Props) {
  const { colors } = useTheme();
  const bg = variant === 'primary' ? colors.accent : variant === 'secondary' ? colors.surface : 'transparent';
  const textColor = variant === 'primary' ? colors.onAccent : variant === 'secondary' ? colors.ink : colors.primary;
  const flat = variant === 'quiet';
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress ? () => { tick(); void onPress(); } : undefined}
      style={({ pressed }) => [
        styles.base,
        flat
          ? { borderWidth: 0, minHeight: 48 }
          : { borderColor: colors.ink, borderBottomWidth: pressed ? 2 : 5, paddingTop: pressed ? 3 : 0, backgroundColor: bg },
        { opacity: off ? 0.5 : 1 },
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={textColor} /> : <Text variant="heading" style={{ color: textColor }}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});
