// Small motion helpers: springy press feedback with a haptic tick, and a staggered entrance.
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const tick = () => {
  // Haptics are not on every device or on web; a missing buzz must never break a tap.
  try { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch { /* ignore */ }
};

export const success = () => {
  try { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } catch { /* ignore */ }
};

interface PressyProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scale?: number;
  haptic?: boolean;
}

/** Pressable that squishes down on touch and springs back. */
export function Pressy({ style, scale = 0.96, haptic = true, onPressIn, onPressOut, onPress, ...rest }: PressyProps) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { s.value = withSpring(scale, { damping: 14, stiffness: 400 }); onPressIn?.(e); }}
      onPressOut={(e) => { s.value = withSpring(1, { damping: 10, stiffness: 300 }); onPressOut?.(e); }}
      onPress={(e) => { if (haptic) tick(); onPress?.(e); }}
      style={[style, anim]}
    />
  );
}

/** Children slide up and fade in; `index` staggers a list. */
export function Pop({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 60).springify().damping(16)} style={style}>
      {children}
    </Animated.View>
  );
}
