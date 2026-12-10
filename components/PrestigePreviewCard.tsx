import { uiPalette } from '@/lib/config/theme';
import React from 'react';
import { Platform, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Gradient from '@/components/ui/Gradient';
import { Crown, TrendingUp, Sparkles } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { formatMoney } from '@/utils/moneyFormatting';
import { tier2 } from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';

const LinearGradient = Gradient;

interface PrestigePreviewCardProps {
  onPress?: () => void;
}

function PrestigePreviewCard({ onPress }: PrestigePreviewCardProps) {
  const currentNetWorth = useGameSelector((s) => prestigeNetWorth(s));
  const darkMode = useGameSelector((s) => safeSettings(s).darkMode);
  const prestigeLevel = 0; // Preview for players who haven't prestiged yet
  const threshold = getPrestigeThreshold(prestigeLevel);
  const progress = Math.min(100, (currentNetWorth / threshold) * 100);
  // Past the threshold the card used to keep saying "Reach $10M net worth to
  // unlock" directly under a full bar and the Home banner's "PRESTIGE
  // AVAILABLE!" - it read as a goal the player had not met yet.
  const unlocked = currentNetWorth >= threshold;

  return (
    <TouchableOpacity accessibilityRole="button"
      style={[styles.container, darkMode && styles.containerDark]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <LinearGradient
        colors={
          darkMode
            ? [uiPalette.surface, uiPalette.navy]
            : [uiPalette.white, uiPalette.lightSurface]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.iconContainer}>
              <Crown size={24} color="#F59E0B" />
            </View>
            <View style={styles.textContainer}>
              <Text style={[styles.title, darkMode && styles.titleDark]}>
                Prestige System
              </Text>
              <Text style={[styles.subtitle, darkMode && styles.subtitleDark]}>
                {unlocked
                  ? 'Unlocked - tap to see what your next life gets'
                  : `Reach ${formatMoney(threshold)} net worth to unlock`}
              </Text>
            </View>
          </View>
          <View style={styles.sparkleIcon}>
            <Sparkles size={20} color="#F59E0B" />
          </View>
        </View>

        <View style={styles.descriptionContainer}>
          <Text style={[styles.description, darkMode && styles.descriptionDark]}>
            Prestige to reset your character and earn permanent bonuses that make your next life easier!
          </Text>
        </View>

        <View style={styles.progressSection}>
          <View style={styles.progressHeader}>
            <View style={styles.progressLabelContainer}>
              <TrendingUp size={16} color="#F59E0B" />
              <Text style={[styles.progressLabel, darkMode && styles.progressLabelDark]}>
                Progress to Prestige
              </Text>
            </View>
            <Text style={[styles.progressText, darkMode && styles.progressTextDark]}>
              {formatMoney(currentNetWorth)} / {formatMoney(threshold)}
            </Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <Text style={[styles.progressPercent, darkMode && styles.progressPercentDark]}>
            {progress.toFixed(1)}%
          </Text>
        </View>

        <View style={styles.benefitsContainer}>
          <Text style={[styles.benefitsTitle, darkMode && styles.benefitsTitleDark]}>
            Prestige Benefits:
          </Text>
          <View style={styles.benefitsList}>
            <View style={styles.benefitItem}>
              <Crown size={14} color="#F59E0B" />
              <Text style={[styles.benefitText, darkMode && styles.benefitTextDark]}>
                Earn prestige points to buy permanent bonuses
              </Text>
            </View>
            <View style={styles.benefitItem}>
              <TrendingUp size={14} color="#10B981" />
              <Text style={[styles.benefitText, darkMode && styles.benefitTextDark]}>
                Start stronger with bonus stats, money, and multipliers
              </Text>
            </View>
            <View style={styles.benefitItem}>
              <Sparkles size={14} color="#8B5CF6" />
              <Text style={[styles.benefitText, darkMode && styles.benefitTextDark]}>
                Unlock special abilities and quality-of-life improvements
              </Text>
            </View>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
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
    borderRadius: 16,
    padding: 16,
    ...Platform.select({
      web: { boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.1)' } as any,
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
    }),
    elevation: 4,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    ...tier2,
    color: uiPalette.surface,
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
  sparkleIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  descriptionContainer: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.05)',
    borderRadius: 8,
  },
  description: {
    fontSize: fontScale(13),
    color: uiPalette.lightSecondary,
    lineHeight: fontScale(18),
  },
  descriptionDark: {
    color: uiPalette.secondary,
  },
  progressSection: {
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    fontSize: fontScale(11),
    color: uiPalette.muted,
    fontWeight: '600',
  },
  progressTextDark: {
    color: uiPalette.lightMuted,
  },
  progressBar: {
    height: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 4,
  },
  progressPercent: {
    fontSize: fontScale(10),
    color: uiPalette.lightMuted,
    textAlign: 'right',
  },
  progressPercentDark: {
    color: uiPalette.muted,
  },
  benefitsContainer: {
    marginTop: 8,
  },
  benefitsTitle: {
    fontSize: fontScale(13),
    fontWeight: '600',
    color: uiPalette.surface,
    marginBottom: 8,
  },
  benefitsTitleDark: {
    color: uiPalette.white,
  },
  benefitsList: {
    gap: 6,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  benefitText: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    flex: 1,
    lineHeight: fontScale(16),
  },
  benefitTextDark: {
    color: uiPalette.muted,
  },
});

export default React.memo(PrestigePreviewCard);

