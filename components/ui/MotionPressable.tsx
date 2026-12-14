import React, { useRef } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useRefuseShake } from '@/hooks/useRefuseShake';
import { duration } from '@/lib/config/theme';

/**
 * Shared immediate press response. No haptic on routine taps; no layout animation.
 *
 * The press handler runs with the control armed as the refuse target (IM1-02,
 * `utils/refuse.ts`), so a refusal raised by the action it starts shakes it.
 * Press-in does not arm: a press-in that becomes a scroll must never shake. `onDisabledPress`
 * lets a disabled row still answer a tap with a refusal (the shake and the
 * `refuse` cue) instead of nothing: the row stays disabled for screen readers
 * and looks disabled, but a finger that lands on it is told no.
 */
export default function MotionPressable({ children, style, disabled, onPressIn, onPressOut, onPress, onDisabledPress, ...props }:
  Omit<PressableProps, 'style' | 'children'> & {
    children: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Called instead of `onPress` when a disabled row is tapped. Omitted: a disabled row ignores taps. */
    onDisabledPress?: () => void;
  }) {
  const reduced = useReducedMotion();
  const value = useRef(new Animated.Value(1)).current;
  const { offset, armedPress } = useRefuseShake();
  const animate = (toValue: number) => {
    value.stopAnimation();
    if (reduced) { value.setValue(1); return; }
    Animated.timing(value, { toValue, duration: duration.press, useNativeDriver: true }).start();
  };
  const refusable = !!disabled && !!onDisabledPress;
  return <Animated.View style={{ transform: [{ translateX: offset }, { scale: value }] }}>
    <Pressable {...props} disabled={disabled && !refusable}
      accessibilityRole={props.accessibilityRole ?? 'button'}
      accessibilityState={{ ...props.accessibilityState, disabled: !!disabled || props.accessibilityState?.disabled }}
      onPress={refusable
        ? () => armedPress(() => onDisabledPress?.())
        : onPress && (event => armedPress(() => onPress(event)))}
      onPressIn={event => { if (disabled) return; animate(0.975); onPressIn?.(event); }}
      onPressOut={event => { if (disabled) return; animate(1); onPressOut?.(event); }}
      style={({ pressed }) => [style, { opacity: disabled ? 0.5 : pressed ? 0.86 : 1 }]}>
      {children}
    </Pressable>
  </Animated.View>;
}
