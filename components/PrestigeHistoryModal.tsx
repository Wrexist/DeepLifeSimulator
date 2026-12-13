import { uiPalette, accent, colors, typography, radius } from '@/lib/config/theme';
import React from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, Crown, Calendar, DollarSign, TrendingUp, Users, RotateCcw } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { PrestigeRecord } from '@/lib/prestige/prestigeTypes';
import { formatMoney } from '@/utils/moneyFormatting';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';
import { PRESSED_OPACITY } from '@/lib/config/motion';



const { width: screenWidth } = Dimensions.get('window');

interface PrestigeHistoryModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function PrestigeHistoryModal({ visible, onClose }: PrestigeHistoryModalProps) {
  const darkMode = useGameSelector((s) => safeSettings(s).darkMode);

  const prestigeData = useGameSelector((s) => s.prestige);
  const history = prestigeData?.prestigeHistory || [];

  // The entrance motion is the Sheet's (Stage 2 S2D).

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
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
      testID="prestige-history-sheet"
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Crown size={28} color="#F59E0B" />
          <View>
            <Text style={[styles.title, darkMode && styles.titleDark]}>
              Prestige History
            </Text>
            <Text style={[styles.subtitle, darkMode && styles.subtitleDark]}>
              {history.length} Prestige{history.length !== 1 ? 's' : ''} Completed
            </Text>
          </View>
        </View>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={hitSlopToMinTarget(36)} {...CLOSE_BUTTON_A11Y}>
          <X size={24} color={darkMode ? uiPalette.white : uiPalette.surface} />
        </Pressable>
      </View>

      {/* History List */}
      <ScrollView style={styles.historyList} showsVerticalScrollIndicator={false}>
        {history.length === 0 ? (
          <View style={styles.emptyState}>
            <Crown size={48} color={uiPalette.muted} />
            <Text style={[styles.emptyText, darkMode && styles.emptyTextDark]}>
              No prestige history yet
            </Text>
            <Text style={[styles.emptySubtext, darkMode && styles.emptySubtextDark]}>
              Complete your first prestige to see it here
            </Text>
          </View>
        ) : (
          history
            .slice()
            .reverse()
            .map((record: PrestigeRecord, index: number) => (
              <View
                key={record.prestigeNumber}
                style={[
                  styles.historyCard,
                  darkMode && styles.historyCardDark,
                ]}
              >
                <View style={[styles.historyGradient, { backgroundColor: (index === 0
                      ? [accent.warning, '#D97706']
                      : darkMode
                      ? [uiPalette.slate, uiPalette.surface]
                      : [uiPalette.lightSurface, uiPalette.line])[0] }]}>
                  <View style={styles.historyHeader}>
                    <View style={styles.historyHeaderLeft}>
                      <View style={styles.prestigeNumberBadge}>
                        <Crown size={16} color={uiPalette.white} />
                        <Text style={styles.prestigeNumberText}>#{record.prestigeNumber}</Text>
                      </View>
                      <View style={styles.historyInfo}>
                        <Text
                          style={[
                            styles.historyTitle,
                            darkMode && styles.historyTitleDark,
                            index === 0 && styles.historyTitleLatest,
                          ]}
                        >
                          Prestige #{record.prestigeNumber}
                        </Text>
                        <View style={styles.historyMeta}>
                          <Calendar size={12} color={uiPalette.muted} />
                          <Text
                            style={[
                              styles.historyDate,
                              darkMode && styles.historyDateDark,
                            ]}
                          >
                            {formatDate(record.timestamp)}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.pathBadge}>
                      {record.chosenPath === 'reset' ? (
                        <RotateCcw size={16} color="#3B82F6" />
                      ) : (
                        <Users size={16} color="#8B5CF6" />
                      )}
                      <Text
                        style={[
                          styles.pathText,
                          darkMode && styles.pathTextDark,
                        ]}
                      >
                        {record.chosenPath === 'reset' ? 'Reset' : 'Child'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.historyStats}>
                    <View style={styles.statRow}>
                      <DollarSign size={14} color="#10B981" />
                      <Text
                        style={[
                          styles.statLabel,
                          darkMode && styles.statLabelDark,
                        ]}
                      >
                        Net Worth:
                      </Text>
                      <Text
                        style={[
                          styles.statValue,
                          darkMode && styles.statValueDark,
                        ]}
                      >
                        {formatMoney(record.netWorthAtPrestige)}
                      </Text>
                    </View>
                    <View style={styles.statRow}>
                      <TrendingUp size={14} color="#F59E0B" />
                      <Text
                        style={[
                          styles.statLabel,
                          darkMode && styles.statLabelDark,
                        ]}
                      >
                        Points Earned:
                      </Text>
                      <Text
                        style={[
                          styles.statValue,
                          darkMode && styles.statValueDark,
                        ]}
                      >
                        {record.prestigePointsEarned.toLocaleString('en-US')}
                      </Text>
                    </View>
                    <View style={styles.statRow}>
                      <Calendar size={14} color="#3B82F6" />
                      <Text
                        style={[
                          styles.statLabel,
                          darkMode && styles.statLabelDark,
                        ]}
                      >
                        Age: {record.ageAtPrestige} • Weeks: {record.weeksLived}
                      </Text>
                    </View>
                  </View>

                  {record.keyAchievements && record.keyAchievements.length > 0 && (
                    <View style={styles.achievementsSection}>
                      <Text
                        style={[
                          styles.achievementsTitle,
                          darkMode && styles.achievementsTitleDark,
                        ]}
                      >
                        Key Achievements:
                      </Text>
                      <View style={styles.achievementsList}>
                        {record.keyAchievements.map((achievement, idx) => (
                          <View key={idx} style={styles.achievementBadge}>
                            <Text
                              style={[
                                styles.achievementText,
                                darkMode && styles.achievementTextDark,
                              ]}
                            >
                              {achievement}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            ))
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
    flex: 1,
  },
  title: {
    ...tier1Title,
    color: uiPalette.surface,
  },
  titleDark: {
    color: uiPalette.white,
  },
  subtitle: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    marginTop: 4,
  },
  subtitleDark: {
    color: uiPalette.muted,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  historyList: {
    maxHeight: screenWidth * 1.2,
    padding: 20,
  },
  emptyState: {
    padding: 60,
    alignItems: 'flex-start',
  },
  emptyText: {
    ...tier2,
    color: uiPalette.lightMuted,
    marginTop: 16,
  },
  emptyTextDark: {
    color: uiPalette.muted,
  },
  emptySubtext: {
    fontSize: fontScale(14),
    color: uiPalette.muted,
    marginTop: 8,
    textAlign: 'left',
  },
  emptySubtextDark: {
    color: uiPalette.lightMuted,
  },
  historyCard: {
    marginBottom: 16,
    borderRadius: responsiveBorderRadius.xl,
    overflow: 'hidden',
  },
  historyCardDark: {
    borderWidth: 1,
    borderColor: colors.dark.border,
  },
  historyGradient: {
    padding: 16,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  historyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  prestigeNumberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: responsiveBorderRadius.lg,
    backgroundColor: colors.dark.borderStrong,
  },
  prestigeNumberText: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
  historyInfo: {
    flex: 1,
  },
  historyTitle: {
    ...tier2,
    color: uiPalette.surface,
    marginBottom: 4,
  },
  historyTitleDark: {
    color: uiPalette.white,
  },
  historyTitleLatest: {
    color: uiPalette.white,
  },
  historyMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  historyDate: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  historyDateDark: {
    color: uiPalette.muted,
  },
  pathBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.control,
    backgroundColor: colors.dark.borderStrong,
  },
  pathText: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  pathTextDark: {
    color: uiPalette.white,
  },
  historyStats: {
    gap: 8,
    marginBottom: 12,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statLabel: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
  },
  statLabelDark: {
    color: uiPalette.muted,
  },
  statValue: {
    fontSize: fontScale(13),
    fontWeight: '600',
    color: uiPalette.surface,
    marginLeft: 'auto',
  },
  statValueDark: {
    color: uiPalette.white,
  },
  achievementsSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.dark.border,
  },
  achievementsTitle: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.lightMuted,
    marginBottom: 8,
  },
  achievementsTitleDark: {
    color: uiPalette.muted,
  },
  achievementsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  achievementBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.control,
    backgroundColor: colors.dark.borderStrong,
  },
  achievementText: {
    fontSize: fontScale(12),
    color: uiPalette.surface,
  },
  achievementTextDark: {
    color: uiPalette.white,
  },
});

