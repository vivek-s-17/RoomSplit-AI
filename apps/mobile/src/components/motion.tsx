// Press feedback only: a quick squish with a light haptic tick. Motion answers a touch; nothing moves on its own.
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const tick = () => {
  // Haptics are not on every device or on web; a missing buzz must never break a tap.
  try { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch { /* ignore */ }
};

interface PressyProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  scale?: number;
  haptic?: boolean;
}

export function Pressy({ style, scale = 0.97, haptic = true, onPressIn, onPressOut, onPress, ...rest }: PressyProps) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { s.value = withSpring(scale, { damping: 16, stiffness: 420 }); onPressIn?.(e); }}
      onPressOut={(e) => { s.value = withSpring(1, { damping: 12, stiffness: 320 }); onPressOut?.(e); }}
      onPress={(e) => { if (haptic) tick(); onPress?.(e); }}
      style={[style, anim]}
    />
  );
}
