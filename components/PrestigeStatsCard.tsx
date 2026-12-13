import { uiPalette, accent, colors, withAlpha, typography, radius, elevationStyle } from '@/lib/config/theme';
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Crown, Award, DollarSign } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { formatMoney } from '@/utils/moneyFormatting';
import { tier2 } from '@/lib/config/hierarchy';
import { fontScale, responsiveBorderRadius, scale } from '@/utils/scaling';


interface PrestigeStatsCardProps {
  onPress?: () => void;
  onShopPress?: () => void;
  onInfoPress?: () => void;
}

function PrestigeStatsCard({ onPress, onShopPress, onInfoPress }: PrestigeStatsCardProps) {
  const darkMode = useGameSelector((s) => safeSettings(s).darkMode);
  const prestigeAvailable = useGameSelector((s) => s.prestigeAvailable);
  const prestigeData = useGameSelector((s) => s.prestige);
  const currentNetWorth = useGameSelector((s) => prestigeNetWorth(s));
  const prestigeLevel = prestigeData?.prestigeLevel || 0;
  const threshold = getPrestigeThreshold(prestigeLevel);
  const progress = Math.min(100, (currentNetWorth / threshold) * 100);

  if (!prestigeData) return null;

  return (
    <Pressable
      style={({ pressed }) => [styles.container, darkMode && styles.containerDark, pressed && { opacity: 0.8 }]}
      onPress={onPress}
      accessibilityRole="button"
      // Info and Shop are drawn inside this card, which hides them from
      // VoiceOver; expose them as custom actions on the card.
      accessibilityActions={[
        ...(onInfoPress ? [{ name: 'info', label: 'Prestige info' }] : []),
        ...(onShopPress ? [{ name: 'shop', label: 'Prestige shop' }] : []),
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'info') onInfoPress?.();
        else if (e.nativeEvent.actionName === 'shop') onShopPress?.();
      }}
    >
      <View style={[styles.card, { backgroundColor: (darkMode
            ? [uiPalette.surface, uiPalette.navy]
            : [uiPalette.white, uiPalette.lightSurface])[0] }]}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.iconContainer}>
              <Crown size={scale(24)} color={accent.brand} />
            </View>
            <View style={styles.titleContainer}>
              <Text style={[styles.title, darkMode && styles.titleDark]} numberOfLines={1} ellipsizeMode="tail">
                Prestige Level {prestigeData.prestigeLevel}
              </Text>
              <Text style={[styles.subtitle, darkMode && styles.subtitleDark]} numberOfLines={1} ellipsizeMode="tail">
                {prestigeData.totalPrestiges ?? 0} Prestige{(prestigeData.totalPrestiges ?? 0) !== 1 ? 's' : ''} Completed
              </Text>
            </View>
          </View>
          <View style={styles.buttonRow}>
            {onInfoPress && (
              <Pressable
                style={({ pressed }) => [styles.infoButton, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Prestige info"
                onPress={e => {
                  e.stopPropagation();
                  onInfoPress();
                }}
              >
                <View style={[styles.infoButtonGradient, { backgroundColor: accent.tint, borderWidth: 1, borderColor: accent.tintBorder }]}>
                  <Text style={[styles.infoButtonText, { color: accent.brandText }]}>Info</Text>
                </View>
              </Pressable>
            )}
            {onShopPress && (
              <Pressable
                style={({ pressed }) => [styles.shopButton, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Prestige shop"
                onPress={e => {
                  e.stopPropagation();
                  onShopPress();
                }}
              >
                <View style={[styles.shopButtonGradient, { backgroundColor: accent.fill }]}>
                  <Text style={styles.shopButtonText}>Shop</Text>
                </View>
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Crown size={scale(16)} color={colors.dark.textMuted} />
            <Text style={[styles.statValue, darkMode && styles.statValueDark]}>
              {(prestigeData.prestigePoints ?? 0).toLocaleString('en-US')}
            </Text>
            <Text style={[styles.statLabel, darkMode && styles.statLabelDark]}>
              Points
            </Text>
          </View>
          <View style={styles.statItem}>
            <Award size={scale(16)} color={colors.dark.textMuted} />
            <Text style={[styles.statValue, darkMode && styles.statValueDark]}>
              {prestigeData.unlockedBonuses?.length ?? 0}
            </Text>
            <Text style={[styles.statLabel, darkMode && styles.statLabelDark]}>
              Bonuses
            </Text>
          </View>
          <View style={styles.statItem}>
            <DollarSign size={scale(16)} color={colors.dark.textMuted} />
            <Text style={[styles.statValue, darkMode && styles.statValueDark]}>
              {formatMoney(prestigeData.lifetimeStats?.maxNetWorth ?? 0)}
            </Text>
            <Text style={[styles.statLabel, darkMode && styles.statLabelDark]}>
              Max Net Worth
            </Text>
          </View>
        </View>

        {!prestigeAvailable && (
          <View style={styles.progressSection}>
            <View style={styles.progressHeader}>
              <Text style={[styles.progressLabel, darkMode && styles.progressLabelDark]}>
                Next Prestige
              </Text>
              <Text style={[styles.progressText, darkMode && styles.progressTextDark]}>
                {formatMoney(currentNetWorth)} / {formatMoney(threshold)}
              </Text>
            </View>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  containerDark: {
    // No change needed
  },
  card: {
    borderRadius: responsiveBorderRadius.xl,
    padding: 16,
    ...elevationStyle('e1'),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: withAlpha(accent.warning, 0.2),
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    ...tier2,
    color: uiPalette.surface,
    flexShrink: 1,
  },
  titleDark: {
    color: uiPalette.white,
  },
  subtitle: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginTop: 2,
  },
  subtitleDark: {
    color: uiPalette.muted,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    flexShrink: 0,
  },
  infoButton: {
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  infoButtonGradient: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  infoButtonText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.white,
  },
  shopButton: {
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  shopButtonGradient: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  shopButtonText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.white,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  statItem: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    flex: 1,
    minHeight: 56,
  },
  statValue: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
    marginTop: 4,
    textAlign: 'center',
  },
  statValueDark: {
    color: uiPalette.white,
  },
  statLabel: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginTop: 2,
  },
  statLabelDark: {
    color: uiPalette.muted,
  },
  progressSection: {
    marginTop: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  progressLabelDark: {
    color: uiPalette.muted,
  },
  progressText: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
  },
  progressTextDark: {
    color: uiPalette.lightMuted,
  },
  progressBar: {
    height: 6,
    backgroundColor: withAlpha(colors.palette.black, 0.1),
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: accent.warning,
    borderRadius: radius.pill,
  },
});

export default React.memo(PrestigeStatsCard);

