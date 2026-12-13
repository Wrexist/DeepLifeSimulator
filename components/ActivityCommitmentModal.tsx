import { actionColors, getThemeColors, uiPalette, typography, accent, withAlpha, colors, radius, elevationStyle } from '@/lib/config/theme';
import { countOf } from '@/utils/grammar';
import React, { useState, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ScrollView } from 'react-native';
import BlurViewFallback from '@/components/fallbacks/BlurViewFallback';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGame } from '@/contexts/GameContext';
import { safeSettings } from "@/utils/safeGameState";
import { X, Target, Briefcase, Heart, Dumbbell, GraduationCap, Clock, TrendingUp, AlertCircle } from 'lucide-react-native';
import { scale, fontScale, responsivePadding, responsiveBorderRadius } from '@/utils/scaling';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import {
  getCommitmentBonuses,
  getCommitmentPenalties,
  canChangeCommitments,
  COMMITMENT_NEGLECT_HAPPINESS,
  COMMITMENT_REPUTATION_TARGET_MAX,
  type CommitmentArea,
} from '@/lib/commitments/commitmentSystem';
import { gameAlert } from '@/utils/gameAlert';
import { showGlobalToast } from '@/utils/toastBridge';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import type { GameState } from '@/contexts/game/types';
import { tier1Title } from '@/lib/config/hierarchy';
import AlertHost from '@/components/ui/AlertHost';
import { PRESSED_OPACITY } from '@/lib/config/motion';
const BlurView = BlurViewFallback;

interface ActivityCommitmentModalProps {
  visible: boolean;
  onClose: () => void;
}

const AREA_CONFIG: Record<CommitmentArea, { label: string; icon: typeof Briefcase; color: string; description: string }> = {
  career: {
    label: 'Career',
    icon: Briefcase,
    color: accent.info,
    description: 'Focus on work and career advancement',
  },
  // Internal key stays 'hobbies' (avoids a save migration), but hobbies were
  // removed - this axis is now "Skills": committing here boosts studying /
  // education / self-improvement (see getSystemFromAction routing).
  hobbies: {
    label: 'Skills',
    icon: GraduationCap,
    color: '#8B5CF6',
    description: 'Focus on learning, education and self-improvement',
  },
  relationships: {
    label: 'Relationships',
    icon: Heart,
    color: accent.danger,
    description: 'Focus on social connections and relationships',
  },
  health: {
    label: 'Health',
    icon: Dumbbell,
    color: accent.success,
    description: 'Focus on fitness and health activities',
  },
};

/**
 * Commit a commitment change, re-checking the 4-week lock against `prev`.
 * Returns `prev` unchanged when locked, so two taps in one batch (or a lock
 * that landed after the render the button was drawn from) write nothing.
 */
export function applyCommitmentChange(
  prev: GameState,
  primary: CommitmentArea | undefined,
  secondary: CommitmentArea | undefined,
): GameState {
  if (!canChangeCommitments(prev).canChange) return prev;
  return {
    ...prev,
    activityCommitments: {
      ...prev.activityCommitments,
      primary,
      secondary,
      lastChangedWeek: prev.weeksLived,
    },
  };
}

export default function ActivityCommitmentModal({ visible, onClose }: ActivityCommitmentModalProps) {
  const { gameState, setGameState } = useGame();
  const { saveGame } = useGameActions();
  const insets = useSafeAreaInsets();
  const settings = safeSettings(gameState); // R3-D: defensive - see utils/safeGameState.ts
  const commitments = gameState.activityCommitments;
  
  const [selectedPrimary, setSelectedPrimary] = useState<CommitmentArea | undefined>(commitments?.primary);
  const [selectedSecondary, setSelectedSecondary] = useState<CommitmentArea | undefined>(commitments?.secondary);

  // Reset selections when modal opens
  React.useEffect(() => {
    if (visible) {
      setSelectedPrimary(commitments?.primary);
      setSelectedSecondary(commitments?.secondary);
    }
  }, [visible, commitments]);

  const { canChange, weeksUntilChange } = useMemo(() => {
    return canChangeCommitments(gameState);
  }, [gameState]);

  const commitmentLevels = commitments?.commitmentLevels || {
    career: 0,
    hobbies: 0,
    relationships: 0,
    health: 0,
  };

  const handleSave = () => {
    // Validate: secondary cannot be same as primary
    if (selectedPrimary && selectedSecondary && selectedPrimary === selectedSecondary) {
      gameAlert('Invalid selection', 'Primary and secondary commitments must be different.');
      return;
    }

    // The previous \`useGame().changeActivityCommitment\` was undefined and
    // would have thrown TypeError on tap. The check below is for messaging;
    // applyCommitmentChange re-checks the lock against `prev` (CLAUDE.md 4.4).
    if (!canChange) {
      gameAlert(
        'Cannot change',
        `Commitments locked. ${weeksUntilChange} week${weeksUntilChange === 1 ? '' : 's'} until you can change them again.`
      );
      return;
    }

    setGameState(prev => applyCommitmentChange(prev, selectedPrimary, selectedSecondary));
    // Persist the picks AND the 4-week lock stamp - without it a force-quit
    // before the next autosave undid both. Inline: saveGame waits for the
    // pending commit itself.
    void saveGame?.(false);
    // A toast, not gameAlert: the alert would go to this Modal's own nested
    // AlertHost, which onClose unmounts in the same commit, so the
    // confirmation was dropped before it was ever drawn.
    showGlobalToast('Activity commitments updated.', 'success');
    onClose();
  };

  // Preview the PENDING picks, not the saved ones. Reading the saved state
  // showed "+0% progress, -0% energy cost" for exactly the area being chosen
  // (it is not committed yet), so the player could not compare options before
  // the 4-week lock. Commitment levels stay the saved ones - they are earned.
  const previewState = useMemo(
    () => ({
      ...gameState,
      activityCommitments: {
        ...gameState.activityCommitments,
        primary: selectedPrimary,
        secondary: selectedSecondary,
      },
    }),
    [gameState, selectedPrimary, selectedSecondary],
  );

  const getAreaBonuses = (area: CommitmentArea) => {
    const bonuses = getCommitmentBonuses(previewState, area);
    const penalties = getCommitmentPenalties(previewState, area);
    return { bonuses, penalties };
  };

  const renderAreaCard = (area: CommitmentArea) => {
    const config = AREA_CONFIG[area];
    const Icon = config.icon;
    const isPrimary = selectedPrimary === area;
    const isSecondary = selectedSecondary === area;
    const level = commitmentLevels[area] || 0;
    const { bonuses, penalties } = getAreaBonuses(area);

    return (
      <Pressable accessibilityRole="button"
        key={area}
        style={({ pressed }) => [styles.areaCard,
          settings.darkMode && styles.areaCardDark,
          isPrimary && { borderColor: config.color, borderWidth: 3 },
          isSecondary && !isPrimary && { borderColor: config.color, borderWidth: 2, borderStyle: 'dashed' }, pressed && { opacity: PRESSED_OPACITY }]}
        onPress={() => {
          if (isPrimary) {
            setSelectedPrimary(undefined);
          } else if (isSecondary) {
            setSelectedSecondary(undefined);
          } else {
            // Set as primary if none selected, otherwise as secondary
            if (!selectedPrimary) {
              setSelectedPrimary(area);
            } else if (!selectedSecondary) {
              setSelectedSecondary(area);
            } else {
              // Replace secondary
              setSelectedSecondary(area);
            }
          }
        }}
      >
        <View style={styles.areaHeader}>
          <View style={[styles.iconContainer, { backgroundColor: withAlpha(config.color, 0.13) }]}>
            <Icon size={24} color={config.color} />
          </View>
          <View style={styles.areaInfo}>
            <Text style={[styles.areaLabel, settings.darkMode && styles.textDark]}>
              {config.label}
            </Text>
            <Text style={[styles.areaDescription, settings.darkMode && styles.textDarkSecondary]}>
              {config.description}
            </Text>
          </View>
          {isPrimary && (
            <View style={[styles.badge, { backgroundColor: config.color }]}>
              <Text style={styles.badgeText}>Primary</Text>
            </View>
          )}
          {isSecondary && !isPrimary && (
            <View style={[styles.badge, styles.badgeSecondary, { borderColor: config.color }]}>
              <Text style={[styles.badgeText, { color: config.color }]}>Secondary</Text>
            </View>
          )}
        </View>

        {/* Commitment Level */}
        <View style={styles.levelSection}>
          <Text style={[styles.levelLabel, settings.darkMode && styles.textDarkSecondary]}>
            Commitment level: {level}/100
          </Text>
          <View style={styles.levelBar}>
            <View
              style={[
                styles.levelFill,
                { width: `${level}%`, backgroundColor: config.color },
              ]}
            />
          </View>
        </View>

        {/* Bonuses/Penalties */}
        <View style={styles.bonusSection}>
          {isPrimary && (
            <View style={styles.bonusRow}>
              <TrendingUp size={16} color="#10B981" />
              <Text style={[styles.bonusText, settings.darkMode && styles.textDark]}>
                +{Math.round(bonuses.progressBonus)}% progress, -{Math.round(bonuses.energyReduction)}% energy cost
                {(bonuses.statBonus?.reputation ?? 0) > 0
                  ? `, reputation held up to ${bonuses.statBonus?.reputation}`
                  : ''}
              </Text>
            </View>
          )}
          {isSecondary && !isPrimary && (
            <View style={styles.bonusRow}>
              <TrendingUp size={16} color="#10B981" />
              <Text style={[styles.bonusText, settings.darkMode && styles.textDark]}>
                +{Math.round(bonuses.progressBonus)}% progress, -{Math.round(bonuses.energyReduction)}% energy cost
              </Text>
            </View>
          )}
          {!isPrimary && !isSecondary && penalties.progressPenalty > 0 && (
            <View style={styles.bonusRow}>
              <AlertCircle size={16} color="#EF4444" />
              <Text style={[styles.penaltyText, settings.darkMode && styles.textDark]}>
                -{Math.round(penalties.progressPenalty)}% progress, +{Math.round(penalties.energyIncrease)}% energy cost
                {penalties.statPenalty?.happiness
                  ? `, ${penalties.statPenalty.happiness} happiness a week`
                  : ''}
              </Text>
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Dismiss backdrop - sits BEHIND the sheet, so a tap anywhere outside
            closes the modal. A transparent RN Modal owns every touch in its
            window, so without this the ONLY way out is the sheet's own buttons;
            when the sheet mislaid itself (it used to render as a clipped sliver
            under the status bar) that left the whole game unreachable. Same
            pattern, and the same reason, as WhatsNewModal: the Pressable is a
            sibling BEHIND the sheet rather than a wrapper, because a ScrollView
            inside a Touchable loses its gestures to the press responder. */}
        <Pressable /* press-exempt: backdrop dismiss */
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close activity commitments"
        >
          <BlurView intensity={20} style={StyleSheet.absoluteFill} />
        </Pressable>

        {/* Centering layer. Absolute + `box-none` so it can carry the safe-area
            padding (which the sheet's `maxHeight: '100%'` then resolves
            against) without masking the backdrop behind it. */}
        <View
          style={[
            styles.centering,
            { paddingTop: insets.top + scale(12), paddingBottom: insets.bottom + scale(12) },
          ]}
          pointerEvents="box-none"
        >
          <View style={[styles.modal, { backgroundColor: settings.darkMode ? uiPalette.surface : uiPalette.white }]}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={[styles.headerIcon, { backgroundColor: withAlpha(accent.warning, 0.13) }]}>
                  <Target size={24} color={accent.warning} />
                </View>
                <View style={styles.headerText} testID="commitments-header-text">
                  {/* Two lines allowed: at one line the title cut to "Activity
                      Commitm…" beside the icon and the close button (acceptance §4). */}
                  <Text style={[styles.title, settings.darkMode && styles.textDark]} numberOfLines={2}>
                    Activity commitments
                  </Text>
                  <Text style={[styles.subtitle, settings.darkMode && styles.textDarkSecondary]} numberOfLines={2}>
                    Focus on specific areas for bonuses
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.closeButton,
                  minTouchTargetStyle,
                  { backgroundColor: settings.darkMode ? withAlpha(uiPalette.white, 0.08) : withAlpha(uiPalette.ink, 0.06) }, pressed && { opacity: PRESSED_OPACITY }]}
                hitSlop={hitSlopToMinTarget(scale(24))}
                testID="commitments-close"
                {...CLOSE_BUTTON_A11Y}
              >
                <X size={20} color={getThemeColors(settings.darkMode).textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.content}
              contentContainerStyle={styles.contentInner}
              showsVerticalScrollIndicator={true}
            >
              {/* Cooldown Warning */}
              {!canChange && (
                <View style={[styles.warningCard, settings.darkMode && styles.warningCardDark]}>
                  <Clock size={20} color="#F59E0B" />
                  <Text style={[styles.warningText, settings.darkMode && styles.textDark]}>
                    You can change commitments in {countOf(weeksUntilChange, 'week')}
                  </Text>
                </View>
              )}

              {/* Info Card */}
              <View style={[styles.infoCard, settings.darkMode && styles.infoCardDark]}>
                <Text style={[styles.infoTitle, settings.darkMode && styles.textDark]}>
                  How it works
                </Text>
                <Text style={[styles.infoText, settings.darkMode && styles.textDarkSecondary]}>
                  • Choose up to 2 focus areas (Primary & Secondary){'\n'}
                  • Committed areas get bonuses: +30-50% progress, -20-30% energy cost{'\n'}
                  • Your primary focus holds reputation up as its level grows (up to {COMMITMENT_REPUTATION_TARGET_MAX}){'\n'}
                  • Neglected areas get penalties: -15% progress, +15% energy cost, {COMMITMENT_NEGLECT_HAPPINESS} happiness a week each{'\n'}
                  • Commitment levels increase with activity, decay when neglected{'\n'}
                  • You can change commitments once every 4 weeks
                </Text>
              </View>

              {/* Area Cards */}
              <View style={styles.areasContainer}>
                {(['career', 'hobbies', 'relationships', 'health'] as CommitmentArea[]).map(area =>
                  renderAreaCard(area)
                )}
              </View>
            </ScrollView>

            {/* Footer */}
            <View style={styles.footer}>
              <Pressable accessibilityRole="button"
                style={({ pressed }) => [styles.cancelButton, settings.darkMode && styles.cancelButtonDark, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={onClose}
              >
                <Text style={[styles.cancelButtonText, settings.darkMode && styles.textDark]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button"
                style={({ pressed }) => [styles.saveButton,
                  (!canChange || (selectedPrimary === commitments?.primary && selectedSecondary === commitments?.secondary)) && styles.saveButtonDisabled, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={handleSave}
                disabled={!canChange || (selectedPrimary === commitments?.primary && selectedSecondary === commitments?.secondary)}
              >
                {/* One accent: the flat primary fill every lead CTA uses (VIS2-7). */}
                <View
                  testID="commitments-save-fill"
                  style={[
                    styles.saveButtonGradient,
                    {
                      backgroundColor:
                        (!canChange || (selectedPrimary === commitments?.primary && selectedSecondary === commitments?.secondary))
                          ? uiPalette.lightMuted
                          : actionColors.primary,
                    },
                  ]}
                >
                  <Text style={styles.saveButtonText}>Save changes</Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    // A real dim. The blur fallback resolves to ~8% alpha, which read as "the
    // game screen, but frozen" rather than "a modal is open".
    backgroundColor: colors.dark.overlay,
  },
  centering: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    width: '90%',
    maxWidth: 600,
    // `maxHeight` is the ONLY height bound here, so the sheet is content-sized
    // and `flexShrink` is what lets it clamp - see `content` below, which must
    // NOT be `flex: 1` for the same reason.
    maxHeight: '100%',
    flexShrink: 1,
    borderRadius: responsiveBorderRadius['2xl'],
    overflow: 'hidden',
    ...elevationStyle('e3'),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: responsivePadding.horizontal,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.line,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  title: {
    ...tier1Title,
    color: uiPalette.surface,
  },
  subtitle: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    marginTop: scale(2),
  },
  // Same text-column contract as BaseModal's header: flex + minWidth 0 so the
  // column shrinks instead of running under the close button (VIS2-5).
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  // BaseModal's round close button, so this sheet matches every other modal.
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: scale(12),
  },
  content: {
    // NOT `flex: 1`. The sheet above is bounded by `maxHeight` only, so its own
    // height is content-driven - and `flex: 1` means `flexBasis: 0`, which in a
    // content-sized column contributes nothing to that measurement and then has
    // no free space to grow back into. The list resolved to ZERO height and the
    // modal shipped as a header-and-footer sliver with the whole body missing.
    // `flexShrink: 1` keeps the list's measured height and lets it give space
    // back when the column exceeds the sheet's bound. Same pair as the banking
    // sheets - see __tests__/render/modalListsShrink.test.ts.
    flexShrink: 1,
  },
  contentInner: {
    // Padding belongs on the content container, not the scroll frame, so it
    // scrolls with the content instead of shrinking the visible viewport.
    padding: responsivePadding.horizontal,
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    padding: scale(12),
    borderRadius: scale(8),
    marginBottom: scale(16),
    gap: scale(8),
  },
  warningCardDark: {
    backgroundColor: '#78350F',
  },
  warningText: {
    fontSize: fontScale(14),
    color: '#92400E',
    flex: 1,
  },
  infoCard: {
    backgroundColor: uiPalette.lightSurface,
    padding: scale(16),
    borderRadius: scale(12),
    marginBottom: scale(20),
  },
  infoCardDark: {
    backgroundColor: uiPalette.slate,
  },
  infoTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.surface,
    marginBottom: scale(8),
  },
  infoText: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    lineHeight: fontScale(20),
  },
  areasContainer: {
    gap: scale(12),
    marginBottom: scale(16),
  },
  areaCard: {
    backgroundColor: uiPalette.white,
    borderRadius: scale(12),
    padding: scale(16),
    borderWidth: 2,
    borderColor: uiPalette.line,
  },
  areaCardDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  areaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: scale(12),
  },
  iconContainer: {
    width: scale(48),
    height: scale(48),
    borderRadius: scale(24),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: scale(12),
  },
  areaInfo: {
    flex: 1,
  },
  areaLabel: {
    fontSize: fontScale(18),
    fontWeight: '600',
    color: uiPalette.surface,
    marginBottom: scale(2),
  },
  areaDescription: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  badge: {
    paddingHorizontal: scale(8),
    paddingVertical: scale(4),
    borderRadius: scale(4),
  },
  badgeSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  badgeText: {
    fontSize: fontScale(10),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
  levelSection: {
    marginBottom: scale(12),
  },
  levelLabel: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginBottom: scale(4),
  },
  levelBar: {
    height: scale(8),
    // A subdued track. `uiPalette.line` is near-white, so on the dark card an
    // EMPTY bar (0/100) read as a full one (tester pass, 2026-10-10).
    backgroundColor: withAlpha(uiPalette.muted, 0.22),
    borderRadius: scale(4),
    overflow: 'hidden',
  },
  levelFill: {
    height: '100%',
    borderRadius: scale(4),
  },
  bonusSection: {
    gap: scale(4),
  },
  bonusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  bonusText: {
    fontSize: fontScale(12),
    color: accent.success,
    fontWeight: '500',
  },
  penaltyText: {
    fontSize: fontScale(12),
    color: accent.dangerText,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: scale(12),
    padding: responsivePadding.horizontal,
    paddingTop: scale(16),
    paddingBottom: scale(20),
    borderTopWidth: 1,
    borderTopColor: uiPalette.line,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: scale(14),
    borderRadius: scale(12),
    backgroundColor: uiPalette.lightSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonDark: {
    backgroundColor: uiPalette.slate,
  },
  cancelButtonText: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  saveButton: {
    flex: 1,
    borderRadius: scale(12),
    overflow: 'hidden',
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonGradient: {
    paddingVertical: scale(14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.white,
  },
  textDark: {
    color: uiPalette.paper,
  },
  textDarkSecondary: {
    color: uiPalette.secondary,
  },
});

