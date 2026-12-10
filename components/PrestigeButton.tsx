import { uiPalette } from '@/lib/config/theme';
import React, { useRef, useEffect } from 'react';
import { Platform, View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import Gradient from '@/components/ui/Gradient';
import { Crown, Sparkles } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { formatMoney } from '@/utils/moneyFormatting';
import { fontScale } from '@/utils/scaling';

const LinearGradient = Gradient;

interface PrestigeButtonProps {
  onPress: () => void;
}

export default function PrestigeButton({ onPress }: PrestigeButtonProps) {
  const currentNetWorth = useGameSelector((s) => prestigeNetWorth(s));
  const prestigeLevel = useGameSelector((s) => s.prestige?.prestigeLevel || 0);
  const reduced = useReducedMotion();
  const ambient = useAmbientActive();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;

  const threshold = getPrestigeThreshold(prestigeLevel);
  // Only check actual net worth, not the flag (which might be stale)
  const isAvailable = currentNetWorth >= threshold;
  const progress = Math.min(100, (currentNetWorth / threshold) * 100);

  useEffect(() => {
    if (isAvailable) {
      // Reduced motion: skip the looping pulse/glow/sparkle (movement + loops).
      // Keep the button reading as "glowing" by parking glowAnim at a static
      // mid value so its opacity feedback stays.
      if (reduced) {
        glowAnim.setValue(0.5);
        return;
      }
      // Off-screen or backgrounded: no loop, park at rest.
      if (!ambient) return;

      // Pulse animation
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();

      // Glow animation - drives opacity only, so the native driver is safe.
      const glow = Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      );
      glow.start();

      // Sparkle animation
      const sparkle = Animated.loop(
        Animated.timing(sparkleAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      );
      sparkle.start();

      return () => {
        pulse.stop();
        glow.stop();
        sparkle.stop();
        pulseAnim.setValue(1);
        glowAnim.setValue(0);
        sparkleAnim.setValue(0);
      };
    }
    return;
  }, [isAvailable, reduced, ambient, pulseAnim, glowAnim, sparkleAnim]);

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  if (!isAvailable) {
    return (
      <TouchableOpacity accessibilityRole="button"
        style={styles.container}
        onPress={onPress}
        activeOpacity={0.8}
      >
        <LinearGradient
          colors={[uiPalette.slate, uiPalette.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.button}
        >
          <Crown size={16} color={uiPalette.muted} />
          <View style={styles.textContainer}>
            <Text style={styles.label}>Prestige</Text>
            <Text style={styles.progressText}>
              {formatMoney(currentNetWorth)} / {formatMoney(threshold)}
            </Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity accessibilityRole="button"
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Animated.View
        style={[
          styles.glowContainer,
          {
            opacity: glowOpacity,
            transform: [{ scale: pulseAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={['#F59E0B', '#D97706', '#B45309']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.button}
        >
          <Animated.View
            style={[
              styles.sparkleContainer,
              {
                opacity: sparkleAnim.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [0, 1, 0],
                }),
              },
            ]}
          >
            <Sparkles size={16} color={uiPalette.white} />
          </Animated.View>
          <Crown size={20} color={uiPalette.white} />
          <View style={styles.textContainer}>
            <Text style={styles.availableLabel}>PRESTIGE AVAILABLE!</Text>
            <Text style={styles.availableSubtext}>
              {formatMoney(currentNetWorth)} Net Worth
            </Text>
          </View>
        </LinearGradient>
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    minHeight: 44,
    gap: 8,
    ...Platform.select({
      web: { boxShadow: '0px 4px 8px rgba(245, 158, 11, 0.3)' } as any,
      default: {
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
    }),
    elevation: 6,
  },
  glowContainer: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  sparkleContainer: {
    position: 'absolute',
    left: 8,
    top: 8,
  },
  textContainer: {
    flex: 1,
    marginLeft: 4,
  },
  label: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.muted,
  },
  progressText: {
    fontSize: fontScale(10),
    color: uiPalette.lightMuted,
    marginTop: 2,
  },
  availableLabel: {
    fontSize: fontScale(13),
    fontWeight: 'bold',
    color: uiPalette.white,
    letterSpacing: 0.5,
  },
  availableSubtext: {
    fontSize: fontScale(11),
    color: '#FEF3C7',
    marginTop: 2,
  },
  progressBar: {
    width: 60,
    height: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 2,
  },
});

