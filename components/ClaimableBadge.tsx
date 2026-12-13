/**
 * ClaimableBadge - a small red count badge that gently pulses to draw the eye
 * when rewards are waiting. Honors reduced-motion (renders static). Position it
 * inside a `position: relative` parent (default for RN View).
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { scale, fontScale } from '@/utils/scaling';
import { accent, colors, typography, duration } from '@/lib/config/theme';

export function ClaimableBadge({ count }: { count: number }): React.ReactElement | null {
  // Pauses (at rest) under Reduce Motion, on a blurred screen and in background.
  const ambient = useAmbientActive();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ambient || count <= 0) {
      scale.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.18, duration: duration.celebrate, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: duration.celebrate, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => { loop.stop(); scale.setValue(1); };
  }, [ambient, count, scale]);

  if (count <= 0) return null;

  return (
    <Animated.View style={[styles.badge, { transform: [{ scale }] }]}>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: scale(6),
    right: scale(6),
    minWidth: scale(20),
    height: scale(20),
    paddingHorizontal: scale(5),
    borderRadius: scale(10),
    backgroundColor: accent.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: colors.palette.white, fontSize: fontScale(11), fontWeight: typography.weight.bold },
});
