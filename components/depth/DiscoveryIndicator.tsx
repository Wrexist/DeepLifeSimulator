import { uiPalette, colors, accent, withAlpha, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * Discovery & Depth Indicators
 * Show discovery progress and depth engagement
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  Pressable,
} from 'react-native';
import {
  Compass,
  Lock,
  Unlock,
  Award,
  X,
  Star,
 ChevronRight } from 'lucide-react-native';
import { GameState } from '@/contexts/game/types';
import { getDiscoveryProgress, getAllDiscoverableSystems, getSystemUnlockRequirements } from '@/lib/depth/discoverySystem';
import { routeForSystem } from '@/lib/depth/systemRoutes';
import { useRouter } from 'expo-router';
import { scale, fontScale, responsivePadding, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';

interface DiscoveryIndicatorProps {
  gameState: GameState;
  compact?: boolean;
  darkMode?: boolean;
  onPress?: () => void;
}

export default function DiscoveryIndicator({
  gameState,
  compact = false,
  darkMode = false,
  onPress,
}: DiscoveryIndicatorProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const discoveryProgress = getDiscoveryProgress(gameState);
  const allSystems = getAllDiscoverableSystems();

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      setModalVisible(true);
    }
  };

  const progressPercentage = discoveryProgress.totalSystems > 0
    ? Math.round((discoveryProgress.discoveredSystems / discoveryProgress.totalSystems) * 100)
    : 0;

  if (compact) {
    return (
      <Pressable accessibilityRole="button"
        onPress={handlePress}
        style={({ pressed }) => [styles.compactContainer, darkMode && styles.compactContainerDark, pressed && { opacity: PRESSED_OPACITY }]}
      >
        <Compass size={scale(16)} color={darkMode ? uiPalette.blue : colors.palette.info} />
        <Text style={[styles.compactText, darkMode && styles.compactTextDark]}>
          {discoveryProgress.discoveredSystems}/{discoveryProgress.totalSystems}
        </Text>
      </Pressable>
    );
  }

  return (
    <>
      <Pressable accessibilityRole="button"
        onPress={handlePress}
        style={({ pressed }) => [styles.container, darkMode && styles.containerDark, pressed && { opacity: PRESSED_OPACITY }]}
      >
        <View
          style={[styles.gradient, { backgroundColor: darkMode ? uiPalette.surface : uiPalette.lightSurface }]}
        >
          <View style={styles.header}>
            <Compass size={scale(20)} color={darkMode ? uiPalette.blue : colors.palette.info} />
            <Text style={[styles.title, darkMode && styles.titleDark]}>
              Discovery progress
            </Text>
          </View>

          <View style={styles.progressSection}>
            <View style={styles.progressHeader}>
              <Text style={[styles.progressLabel, darkMode && styles.progressLabelDark]}>
                Systems discovered
              </Text>
              <Text style={[styles.progressValue, darkMode && styles.progressValueDark]}>
                {discoveryProgress.discoveredSystems} / {discoveryProgress.totalSystems}
              </Text>
            </View>
            <View style={[styles.progressBar, darkMode && styles.progressBarDark]}>
              <View
                style={[styles.progressFill, { backgroundColor: uiPalette.blue, width: `${progressPercentage}%` }]}
              />
            </View>
            <Text style={[styles.progressPercentage, darkMode && styles.progressPercentageDark]}>
              {progressPercentage}%
            </Text>
          </View>

          <View style={styles.depthScoreSection}>
            <View style={styles.depthScoreHeader}>
              <Star size={scale(16)} color="#F59E0B" />
              <Text style={[styles.depthScoreLabel, darkMode && styles.depthScoreLabelDark]}>
                Depth score
              </Text>
            </View>
            <Text style={[styles.depthScoreValue, darkMode && styles.depthScoreValueDark]}>
              {discoveryProgress.depthScore} / 100
            </Text>
            <View style={[styles.depthScoreBar, darkMode && styles.depthScoreBarDark]}>
              <View
                style={[styles.depthScoreFill, { backgroundColor: accent.warning, width: `${discoveryProgress.depthScore}%` }]}
              />
            </View>
          </View>

          <View style={styles.categoriesSection}>
            <Text style={[styles.categoriesLabel, darkMode && styles.categoriesLabelDark]}>
              By category
            </Text>
            <View style={styles.categoriesRow}>
              <View style={styles.categoryItem}>
                <Text style={[styles.categoryValue, darkMode && styles.categoryValueDark]}>
                  {discoveryProgress.systemsByCategory.core}
                </Text>
                <Text style={[styles.categoryLabel, darkMode && styles.categoryLabelDark]}>
                  Core
                </Text>
              </View>
              <View style={styles.categoryItem}>
                <Text style={[styles.categoryValue, darkMode && styles.categoryValueDark]}>
                  {discoveryProgress.systemsByCategory.advanced}
                </Text>
                <Text style={[styles.categoryLabel, darkMode && styles.categoryLabelDark]}>
                  Advanced
                </Text>
              </View>
              <View style={styles.categoryItem}>
                <Text style={[styles.categoryValue, darkMode && styles.categoryValueDark]}>
                  {discoveryProgress.systemsByCategory.premium}
                </Text>
                <Text style={[styles.categoryLabel, darkMode && styles.categoryLabelDark]}>
                  Premium
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Pressable>

      <DiscoveryModal
        visible={modalVisible}
        gameState={gameState}
        discoveryProgress={discoveryProgress}
        allSystems={allSystems}
        darkMode={darkMode}
        onClose={() => setModalVisible(false)}
      />
    </>
  );
}

interface DiscoveryModalProps {
  visible: boolean;
  gameState: GameState;
  discoveryProgress: ReturnType<typeof getDiscoveryProgress>;
  allSystems: ReturnType<typeof getAllDiscoverableSystems>;
  darkMode: boolean;
  onClose: () => void;
}

function DiscoveryModal({
  visible,
  gameState,
  discoveryProgress,
  allSystems,
  darkMode,
  onClose,
}: DiscoveryModalProps) {
  const router = useRouter();
  const discoveredSystems = gameState.discoveredSystems || [];
  const lockedSystems = discoveryProgress.lockedSystems;

  /**
   * Take the player to the system they just tapped.
   *
   * The whole point of the change: this screen listed all 20 systems as inert
   * cards, so it showed the player the entire game and gave them no way in.
   * Close first, then navigate - leaving the modal mounted over the destination
   * strands them behind an overlay they have to dismiss to see what they asked
   * for.
   */
  const goToSystem = (systemId: string) => {
    const route = routeForSystem(systemId);
    if (!route) return;
    onClose();
    // Life's segment deep link is consume-once keyed on (segment, ts), so the
    // nonce lets a repeated tap of the same card still land.
    router.push(
      route.appId
        ? ({ pathname: route.pathname, params: { app: route.appId } } as never)
        : route.segment
          ? ({ pathname: route.pathname, params: { segment: route.segment, ts: String(Date.now()) } } as never)
          : (route.pathname as never)
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, darkMode && styles.modalContentDark]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, darkMode && styles.modalTitleDark]}>
              Discovery center
            </Text>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.modalCloseButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={hitSlopToMinTarget(scale(28))} {...CLOSE_BUTTON_A11Y}>
              <X size={scale(20)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
            {/* Discovered Systems */}
            <View style={styles.modalSection}>
              <View style={styles.modalSectionHeader}>
                <Unlock size={scale(16)} color="#10B981" />
                <Text style={[styles.modalSectionTitle, darkMode && styles.modalSectionTitleDark]}>
                  Discovered systems ({discoveredSystems.length})
                </Text>
              </View>
              {discoveredSystems.length === 0 ? (
                <Text style={[styles.emptyStateText, darkMode && styles.emptyStateTextDark]}>
                  No systems discovered yet. New systems open as you play.
                </Text>
              ) : (
                discoveredSystems.map((system) => {
                const systemDef = allSystems[system.systemId];
                const route = routeForSystem(system.systemId);
                // A system with no single home stays a plain card rather than a
                // button that lies about where it goes.
                const cardStyle = [styles.systemCard, darkMode && styles.systemCardDark];
                const body = (
                  <>
                    <View style={styles.systemCardHeader}>
                      <Text style={[styles.systemName, darkMode && styles.systemNameDark]}>
                        {system.systemName}
                      </Text>
                      <View style={styles.systemBadges}>
                        <View style={[styles.masteryBadge, { backgroundColor: getMasteryColor(system.masteryLevel) }]}>
                          <Award size={scale(12)} color={uiPalette.white} />
                          <Text style={styles.masteryText}>{Math.round(system.masteryLevel)}%</Text>
                        </View>
                      </View>
                    </View>
                    <Text style={[styles.systemCategory, darkMode && styles.systemCategoryDark]}>
                      {systemDef?.category || 'unknown'}
                    </Text>
                    <View style={styles.systemFooter}>
                      <Text style={[styles.systemStats, darkMode && styles.systemStatsDark]}>
                        Used {system.timesUsed} time{system.timesUsed !== 1 ? 's' : ''}
                      </Text>
                      {route && (
                        <View style={styles.systemGoRow}>
                          <Text style={styles.systemGoText}>{route.label}</Text>
                          <ChevronRight size={scale(14)} color={uiPalette.blue} />
                        </View>
                      )}
                    </View>
                                    </>
                );
                // A system with a home is a button that dims while held; the rest
                // stay plain cards.
                return route ? (
                  <Pressable
                    key={system.systemId}
                    onPress={() => goToSystem(system.systemId)}
                    accessibilityRole="button"
                    accessibilityLabel={`${system.systemName}. ${route.label}`}
                    style={({ pressed }) => [cardStyle, pressed && { opacity: 0.85 }]}
                  >
                    {body}
                  </Pressable>
                ) : (
                  <View key={system.systemId} style={cardStyle}>
                    {body}
                  </View>
                );
              })
              )}
            </View>

            {/* Locked Systems */}
            <View style={styles.modalSection}>
              <View style={styles.modalSectionHeader}>
                <Lock size={scale(16)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
                <Text style={[styles.modalSectionTitle, darkMode && styles.modalSectionTitleDark]}>
                  Locked systems ({lockedSystems.length})
                </Text>
              </View>
              {lockedSystems.length === 0 ? (
                <Text style={[styles.emptyStateText, darkMode && styles.emptyStateTextDark]}>
                  Every system is unlocked.
                </Text>
              ) : (
                lockedSystems.map((systemId) => {
                  const systemDef = allSystems[systemId];
                  const requirements = getSystemUnlockRequirements(systemId);
                  
                  return (
                    <View
                      key={systemId}
                      style={[styles.lockedSystemCard, darkMode && styles.lockedSystemCardDark]}
                    >
                      <View style={styles.lockedSystemHeader}>
                        <Lock size={scale(14)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
                        <Text style={[styles.lockedSystemName, darkMode && styles.lockedSystemNameDark]}>
                          {systemDef?.name || systemId}
                        </Text>
                      </View>
                      {requirements && requirements.requirements && requirements.requirements.length > 0 && (
                        <View style={styles.requirementsList}>
                          {requirements.requirements.map((req, index) => (
                            <Text
                              key={index}
                              style={[styles.requirementText, darkMode && styles.requirementTextDark]}
                            >
                              • {req}
                            </Text>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function getMasteryColor(masteryLevel: number): string {
  if (masteryLevel >= 80) return accent.success;
  if (masteryLevel >= 50) return colors.palette.info;
  if (masteryLevel >= 25) return accent.warning;
  return uiPalette.lightMuted;
}

const styles = StyleSheet.create({
  compactContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    paddingHorizontal: responsivePadding.small,
    paddingVertical: responsiveSpacing.xs,
    backgroundColor: uiPalette.lightSurface,
    borderRadius: responsiveBorderRadius.full,
  },
  compactContainerDark: {
    backgroundColor: uiPalette.slate,
  },
  compactText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.slate,
  },
  compactTextDark: {
    color: uiPalette.secondary,
  },
  container: {
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
    marginVertical: responsiveSpacing.sm,
  },
  containerDark: {},
  gradient: {
    padding: responsiveSpacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  title: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
  },
  titleDark: {
    color: uiPalette.paper,
  },
  progressSection: {
    marginBottom: responsiveSpacing.md,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: responsiveSpacing.xs,
  },
  progressLabel: {
    fontSize: fontScale(14),
    color: uiPalette.slate,
  },
  progressLabelDark: {
    color: uiPalette.secondary,
  },
  progressValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: colors.palette.info,
  },
  progressValueDark: {
    color: uiPalette.blue,
  },
  progressBar: {
    height: scale(12),
    backgroundColor: uiPalette.line,
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
    marginBottom: responsiveSpacing.xs,
  },
  progressBarDark: {
    backgroundColor: uiPalette.lightSecondary,
  },
  progressFill: {
    height: '100%',
    borderRadius: responsiveBorderRadius.full,
  },
  progressPercentage: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    textAlign: 'right',
  },
  progressPercentageDark: {
    color: uiPalette.muted,
  },
  depthScoreSection: {
    marginBottom: responsiveSpacing.md,
  },
  depthScoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.xs,
  },
  depthScoreLabel: {
    fontSize: fontScale(14),
    color: uiPalette.slate,
  },
  depthScoreLabelDark: {
    color: uiPalette.secondary,
  },
  depthScoreValue: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: accent.warning,
    marginBottom: responsiveSpacing.xs,
  },
  depthScoreValueDark: {
    color: colors.palette.warningLight,
  },
  depthScoreBar: {
    height: scale(12),
    backgroundColor: '#FEF3C7',
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },
  depthScoreBarDark: {
    backgroundColor: '#78350F',
  },
  depthScoreFill: {
    height: '100%',
    borderRadius: responsiveBorderRadius.full,
  },
  categoriesSection: {
    marginTop: responsiveSpacing.sm,
  },
  categoriesLabel: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginBottom: responsiveSpacing.xs,
  },
  categoriesLabelDark: {
    color: uiPalette.muted,
  },
  categoriesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  categoryItem: {
    flex: 1,
    alignItems: 'flex-start',
  },
  categoryValue: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
  },
  categoryValueDark: {
    color: uiPalette.paper,
  },
  categoryLabel: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    marginTop: responsiveSpacing.xs / 2,
  },
  categoryLabelDark: {
    color: uiPalette.muted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsivePadding.horizontal,
  },
  modalContent: {
    backgroundColor: uiPalette.white,
    borderRadius: responsiveBorderRadius.lg,
    width: '100%',
    maxWidth: scale(400),
    maxHeight: '80%',
    padding: responsiveSpacing.lg,
  },
  modalContentDark: {
    backgroundColor: uiPalette.surface,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: responsiveSpacing.lg,
  },
  modalTitle: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
  },
  modalTitleDark: {
    color: uiPalette.paper,
  },
  modalCloseButton: {
    padding: responsiveSpacing.xs,
  },
  modalSection: {
    marginBottom: responsiveSpacing.lg,
  },
  modalSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.md,
  },
  modalSectionTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  modalSectionTitleDark: {
    color: uiPalette.paper,
  },
  systemCard: {
    backgroundColor: uiPalette.lightSurface,
    borderRadius: responsiveBorderRadius.md,
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.sm,
  },
  systemCardDark: {
    backgroundColor: uiPalette.slate,
  },
  systemCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: responsiveSpacing.xs,
  },
  systemName: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.surface,
    flex: 1,
  },
  systemNameDark: {
    color: uiPalette.paper,
  },
  systemBadges: {
    flexDirection: 'row',
    gap: responsiveSpacing.xs,
  },
  masteryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs / 2,
    paddingHorizontal: responsiveSpacing.xs,
    paddingVertical: 2,
    borderRadius: responsiveBorderRadius.full,
  },
  masteryText: {
    fontSize: fontScale(10),
    fontWeight: '600',
    color: uiPalette.white,
  },
  systemCategory: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    textTransform: 'capitalize',
    marginBottom: responsiveSpacing.xs / 2,
  },
  systemCategoryDark: {
    color: uiPalette.muted,
  },
  systemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.sm,
  },
  systemGoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(2),
  },
  systemGoText: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
    color: uiPalette.blue,
  },
  systemStats: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
  },
  systemStatsDark: {
    color: uiPalette.muted,
  },
  lockedSystemCard: {
    backgroundColor: uiPalette.paper,
    borderRadius: responsiveBorderRadius.md,
    padding: responsiveSpacing.md,
    marginBottom: responsiveSpacing.sm,
    borderWidth: 1,
    borderColor: uiPalette.line,
  },
  lockedSystemCardDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  lockedSystemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.xs,
  },
  lockedSystemName: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  lockedSystemNameDark: {
    color: uiPalette.muted,
  },
  requirementsList: {
    marginTop: responsiveSpacing.xs,
  },
  requirementText: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    lineHeight: fontScale(16),
    marginBottom: responsiveSpacing.xs / 2,
  },
  requirementTextDark: {
    color: uiPalette.muted,
  },
  emptyStateText: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    textAlign: 'left',
    paddingVertical: responsiveSpacing.md,
  },
  emptyStateTextDark: {
    color: uiPalette.muted,
  },
});


