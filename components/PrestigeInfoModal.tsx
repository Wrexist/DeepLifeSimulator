import { uiPalette, colors, withAlpha, radius } from '@/lib/config/theme';
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, Crown, Award, TrendingUp, Unlock, Settings, Star, Check, Sparkles } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { PRESTIGE_BONUSES, getBonusLevel, PrestigeBonusCategory } from '@/lib/prestige/prestigeBonuses';
import {
  getSkillGainMultiplier,
  getStatDecayMultiplier,
  getEnergyRegenMultiplier,
  getRelationshipGainMultiplier,
 hasImmortality } from '@/lib/prestige/applyBonuses';
import {
  getEventFrequencyModifier,
} from '@/lib/prestige/applyQOLBonuses';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';


const { width: screenWidth } = Dimensions.get('window');

interface PrestigeInfoModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function PrestigeInfoModal({ visible, onClose }: PrestigeInfoModalProps) {
  const darkMode = useGameSelector((s) => safeSettings(s).darkMode);

  const prestigeData = useGameSelector((s) => s.prestige);
  const unlockedBonuses = prestigeData?.unlockedBonuses || [];

  // The entrance motion is the Sheet's (Stage 2 S2D).

  // Calculate active bonuses and their effects
  const activeBonuses = useMemo(() => {
    const bonuses: {
      category: PrestigeBonusCategory;
      name: string;
      description: string;
      level?: number;
      maxLevel?: number;
      effect: string;
    }[] = [];
    
    // Track which bonuses we've already processed to avoid duplicates
    const processedBonuses = new Set<string>();

    // Get unique bonus IDs (since unlockedBonuses may contain duplicates for multi-level bonuses)
    const uniqueBonusIds = Array.from(new Set(unlockedBonuses));

    uniqueBonusIds.forEach(bonusId => {
      // Skip if we've already processed this bonus
      if (processedBonuses.has(bonusId)) {
        return;
      }
      
      const bonus = PRESTIGE_BONUSES.find(b => b.id === bonusId);
      if (bonus) {
        // Mark as processed
        processedBonuses.add(bonusId);
        
        // Get total level (counts all purchases of this bonus)
        const level = getBonusLevel(bonusId, unlockedBonuses);
        let effect = '';

        // Calculate effect based on bonus type
        switch (bonus.category) {
          case 'starting':
            if (bonus.id === 'starting_money_1') {
              const totalAmount = 10000 * level;
              effect = `+$${totalAmount.toLocaleString('en-US')} starting money`;
            } else if (bonus.id === 'starting_money_2') {
              const totalAmount = 50000 * level;
              effect = `+$${totalAmount.toLocaleString('en-US')} starting money`;
            } else if (bonus.id === 'starting_money_3') {
              const totalAmount = 250000 * level;
              effect = `+$${totalAmount.toLocaleString('en-US')} starting money`;
            } else if (bonus.id === 'starting_stats_1') {
              const totalStats = 5 * level;
              effect = `+${totalStats} starting fitness (heirs: +${totalStats} health, happiness, energy too)`;
            } else if (bonus.id === 'starting_stats_2') {
              const totalStats = 10 * level;
              effect = `+${totalStats} starting fitness (heirs: +${totalStats} health, happiness, energy too)`;
            } else if (bonus.id === 'starting_stats_3') {
              const totalStats = 20 * level;
              effect = `+${totalStats} starting fitness (heirs: +${totalStats} health, happiness, energy too)`;
            } else if (bonus.id === 'starting_reputation') {
              effect = '+10 starting reputation';
            } else if (bonus.id === 'starting_energy') {
              effect = '+20 starting energy, +25% energy regen for the first year';
            } else if (bonus.id === 'perfect_start') {
              effect = 'Start at 100 health, happiness, energy and fitness';
            }
            break;
          case 'multiplier':
            if (bonus.id === 'income_multiplier_1') {
              const totalPercent = 5 * level;
              effect = `+${totalPercent}% to all income`;
            } else if (bonus.id === 'income_multiplier_2') {
              const totalPercent = 10 * level;
              effect = `+${totalPercent}% to all income`;
            } else if (bonus.id === 'income_multiplier_3') {
              const totalPercent = 25 * level;
              effect = `+${totalPercent}% to all income`;
            } else if (bonus.id === 'experience_multiplier_1') {
              const totalPercent = 10 * level;
              effect = `+${totalPercent}% study speed`;
            } else if (bonus.id === 'experience_multiplier_2') {
              const totalPercent = 25 * level;
              effect = `+${totalPercent}% study speed`;
            } else if (bonus.id === 'experience_multiplier_3') {
              const totalPercent = 50 * level;
              effect = `+${totalPercent}% study speed`;
            } else if (bonus.id === 'skill_gain_multiplier') {
              const skillMultiplier = getSkillGainMultiplier(unlockedBonuses);
              effect = `+${Math.round((skillMultiplier - 1) * 100)}% skill gain rate`;
            } else if (bonus.id === 'stat_decay_reduction') {
              const decayMultiplier = getStatDecayMultiplier(unlockedBonuses);
              effect = `-${Math.round((1 - decayMultiplier) * 100)}% stat decay rate`;
            }
            break;
          case 'unlock':
            if (bonus.id === 'early_career_access') {
              effect = 'All careers unlocked from start';
            } else if (bonus.id === 'early_education_access') {
              effect = 'All educations completed at start';
            } else if (bonus.id === 'early_real_estate') {
              effect = 'Property purchases 10% cheaper';
            } else if (bonus.id === 'early_company_access') {
              effect = 'Start companies without education';
            } else if (bonus.id === 'early_item_access') {
              effect = 'Item shop prices 15% cheaper';
            }
            break;
          case 'qol':
            if (bonus.id === 'auto_save_energy') {
              effect = 'Auto-rest when energy < 20%';
            } else if (bonus.id === 'auto_manage_properties') {
              effect = '+15% rental income from tenants';
            } else if (bonus.id === 'auto_invest_dividends') {
              effect = 'Auto-reinvest stock dividends';
            } else if (bonus.id === 'increased_energy_regen') {
              const regenMultiplier = getEnergyRegenMultiplier(unlockedBonuses);
              effect = `+${Math.round((regenMultiplier - 1) * 100)}% energy regeneration`;
            } else if (bonus.id === 'reduced_event_frequency') {
              const eventModifier = getEventFrequencyModifier(unlockedBonuses);
              // Events carry no positive/negative tag - the modifier scales ALL rolls.
              effect = `-${Math.round((1 - eventModifier) * 100)}% life events (good and bad)`;
            }
            break;
          case 'special':
            // wealth_magnet and genius are 'special', not 'multiplier': their
            // labels used to sit in the multiplier branch, which they never
            // reach, so this screen fell back to the raw headline.
            if (bonus.id === 'wealth_magnet') {
              // Soft-capped: full effect to +50%, quarter strength beyond
              // (lib/prestige/applyBonuses.ts). Don't restate the raw headline.
              effect = '+100% to all income (soft-capped past +50%)';
            } else if (bonus.id === 'genius') {
              effect = '+100% study speed';
            } else if (bonus.id === 'immortality') {
              effect = 'Never die from old age';
            } else if (bonus.id === 'social_master') {
              const relMultiplier = getRelationshipGainMultiplier(unlockedBonuses);
              effect = `+${Math.round((relMultiplier - 1) * 100)}% relationship gains`;
            }
            break;
        }

        bonuses.push({
          category: bonus.category,
          name: bonus.name,
          description: bonus.description,
          level: bonus.maxLevel ? level : undefined,
          maxLevel: bonus.maxLevel,
          effect,
        });
      }
    });

    return bonuses;
  }, [unlockedBonuses]);

  // Group bonuses by category
  const bonusesByCategory = useMemo(() => {
    const grouped: Record<PrestigeBonusCategory, typeof activeBonuses> = {
      starting: [],
      multiplier: [],
      unlock: [],
      qol: [],
      special: [],
    };

    activeBonuses.forEach(bonus => {
      // Guard against a save carrying a category outside the pre-seeded buckets.
      if (grouped[bonus.category]) grouped[bonus.category].push(bonus);
    });

    return grouped;
  }, [activeBonuses]);

  const getCategoryName = (category: PrestigeBonusCategory) => {
    switch (category) {
      case 'starting':
        return 'Starting Bonuses';
      case 'multiplier':
        return 'Multipliers';
      case 'unlock':
        return 'Unlocks';
      case 'qol':
        return 'Quality of Life';
      case 'special':
        return 'Special';
      default:
        return category;
    }
  };

  const getCategoryIcon = (category: PrestigeBonusCategory) => {
    switch (category) {
      case 'starting':
        return Sparkles;
      case 'multiplier':
        return TrendingUp;
      case 'unlock':
        return Unlock;
      case 'qol':
        return Settings;
      case 'special':
        return Star;
      default:
        return Crown;
    }
  };

  if (!visible) return null;

  return (
    // Sheet owns scrim, surface and motion (Stage 2 S2D). Back and the X
    // close; a tap outside never did.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="center"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      containerStyle={styles.container}
      testID="prestige-info-sheet"
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Crown size={24} color="#F59E0B" />
          <Text style={[styles.title, darkMode && styles.titleDark]}>
            Prestige Bonuses
          </Text>
        </View>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Close">
          <X size={24} color={darkMode ? uiPalette.white : uiPalette.surface} />
        </Pressable>
      </View>

      {/* Summary */}
      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Crown size={20} color="#F59E0B" />
          <Text style={[styles.summaryLabel, darkMode && styles.summaryLabelDark]}>
            Total Bonuses
          </Text>
          <Text style={[styles.summaryValue, darkMode && styles.summaryValueDark]}>
            {unlockedBonuses.length}
          </Text>
        </View>
        <View style={styles.summaryItem}>
          <Award size={20} color="#3B82F6" />
          <Text style={[styles.summaryLabel, darkMode && styles.summaryLabelDark]}>
            Prestige Level
          </Text>
          <Text style={[styles.summaryValue, darkMode && styles.summaryValueDark]}>
            {prestigeData?.prestigeLevel || 0}
          </Text>
        </View>
      </View>

      {/* Bonuses List */}
      <ScrollView style={styles.bonusesList} showsVerticalScrollIndicator={false}>
        {Object.entries(bonusesByCategory).map(([category, bonuses]) => {
          if (bonuses.length === 0) return null;

          const Icon = getCategoryIcon(category as PrestigeBonusCategory);

          return (
            <View key={category} style={styles.categorySection}>
              <View style={styles.categoryHeader}>
                <Icon size={18} color="#F59E0B" />
                <Text style={[styles.categoryTitle, darkMode && styles.categoryTitleDark]}>
                  {getCategoryName(category as PrestigeBonusCategory)}
                </Text>
                <Text style={[styles.categoryCount, darkMode && styles.categoryCountDark]}>
                  ({bonuses.length})
                </Text>
              </View>

              {bonuses.map((bonus, index) => (
                <View
                  key={`${bonus.name}-${index}`}
                  style={[
                    styles.bonusItem,
                    darkMode && styles.bonusItemDark,
                  ]}
                >
                  <View style={styles.bonusItemHeader}>
                    <Check size={16} color="#10B981" />
                    <Text style={[styles.bonusName, darkMode && styles.bonusNameDark]}>
                      {bonus.name}
                      {bonus.level && bonus.maxLevel && ` (Level ${bonus.level}/${bonus.maxLevel})`}
                    </Text>
                  </View>
                  <Text style={[styles.bonusEffect, darkMode && styles.bonusEffectDark]}>
                    {bonus.effect || bonus.description}
                  </Text>
                </View>
              ))}
            </View>
          );
        })}

        {activeBonuses.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyText, darkMode && styles.emptyTextDark]}>
              No bonuses unlocked yet. Buy bonuses in the Shop.
            </Text>
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Layout only: the Sheet owns fill, border, radius, clip and shadow.
  container: {
    maxWidth: 600,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.dark.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    ...tier1Title,
    color: uiPalette.surface,
  },
  titleDark: {
    color: uiPalette.white,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.dark.border,
  },
  summaryItem: {
    alignItems: 'center',
    gap: 8,
  },
  summaryLabel: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  summaryLabelDark: {
    color: uiPalette.muted,
  },
  summaryValue: {
    ...tier2,
    color: uiPalette.surface,
  },
  summaryValueDark: {
    color: uiPalette.white,
  },
  bonusesList: {
    maxHeight: screenWidth * 1.2,
    padding: 20,
  },
  categorySection: {
    marginBottom: 24,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  categoryTitle: {
    ...tier2,
    color: uiPalette.surface,
  },
  categoryTitleDark: {
    color: uiPalette.white,
  },
  categoryCount: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
  },
  categoryCountDark: {
    color: uiPalette.muted,
  },
  bonusItem: {
    backgroundColor: withAlpha(uiPalette.white, 0.5),
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 8,
  },
  bonusItemDark: {
    backgroundColor: withAlpha(uiPalette.white, 0.05),
  },
  bonusItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  bonusName: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.surface,
    flex: 1,
  },
  bonusNameDark: {
    color: uiPalette.white,
  },
  bonusEffect: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginLeft: 24,
  },
  bonusEffectDark: {
    color: uiPalette.muted,
  },
  emptyState: {
    padding: 40,
    alignItems: 'flex-start',
  },
  emptyText: {
    fontSize: fontScale(16),
    color: uiPalette.lightMuted,
    textAlign: 'left',
  },
  emptyTextDark: {
    color: uiPalette.muted,
  },
});


