import { uiPalette, withAlpha } from '@/lib/config/theme';
/**
 * ScandalBanner - sticky banner shown when an active scandal exists.
 *
 * Visual treatment depends on severity:
 *   ≥ 70: red fill + alert role + warning haptic on mount
 *   40-69: amber fill + alert role
 *   < 40: hidden (notification only - too quiet to block the feed)
 *
 * Tapping opens the ScandalRecoveryModal (provided by the caller).
 */
import { countOf } from '@/utils/grammar';
import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, Platform } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { scale, fontScale, responsiveSpacing, responsiveIconSize } from '@/utils/scaling';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { PULSE_COLORS } from '../styles/pulseTheme';
import { pulseHaptics } from '../utils/pulseHaptics';
import type { PulseActiveScandal } from '@/contexts/game/types';

interface ScandalBannerProps {
  scandal: PulseActiveScandal;
  onPress: () => void;
}

export default function ScandalBanner({ scandal, onPress }: ScandalBannerProps) {
  const severity = scandal.severity;

  // Fire a warning haptic once on mount when severity is high.
  useEffect(() => {
    if (severity >= 70) {
      pulseHaptics.warning();
    }
  }, [severity, scandal.id]);

  // Severity reads as ONE colour - danger red above 70, warning amber below.
  const fill = useMemo(
    () => (severity >= 70 ? PULSE_COLORS.scandalHigh : PULSE_COLORS.scandalMid),
    [severity],
  );

  if (severity < 40) return null;

  return (
    <Pressable
      onPress={() => {
        pulseHaptics.medium();
        onPress();
      }}
      accessibilityRole={Platform.OS === 'ios' ? 'alert' : 'button'}
      accessibilityLabel={`Active scandal, severity ${severity} out of 100, ${countOf(scandal.weeksRemaining, 'week')} remaining. Tap to respond.`}
      accessibilityLiveRegion={Platform.OS === 'android' ? 'assertive' : undefined}
      style={({ pressed }) => [styles.touch, pressed && styles.pressed]}
    >
      <View style={[styles.banner, { backgroundColor: fill }]}>
        <View style={styles.iconWrap}>
          <AlertTriangle size={responsiveIconSize.md} color={uiPalette.white} strokeWidth={2.2} />
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.title} numberOfLines={1}>
            Scandal · {scandal.headline}
          </Text>
          <Text style={styles.subtitle}>
            Severity {severity}/100 · {scandal.weeksRemaining}w left · Tap to respond
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: {
    zIndex: Z_INDEX.DROPDOWN,
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.xs,
  },
  pressed: {
    opacity: 0.92,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: scale(12),
  },
  iconWrap: {
    marginRight: responsiveSpacing.sm,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    color: uiPalette.white,
    fontSize: fontScale(14),
    fontWeight: '600',
  },
  subtitle: {
    color: withAlpha(uiPalette.white, 0.85),
    fontSize: fontScale(11),
    marginTop: 2,
  },
});
