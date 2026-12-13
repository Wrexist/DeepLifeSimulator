import { uiPalette, colors, duration, financeColors, typography, withAlpha } from '@/lib/config/theme';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  Crown,
  Eye,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Sword,
  Target,
  X,
  Zap,
} from 'lucide-react-native';
import BlurViewFallback from '@/components/fallbacks/BlurViewFallback';
import { useGame, CrimeSkillId } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';
import {
  TALENT_PAY_BONUS_PCT,
  TALENT_SUCCESS_BONUS_PCT,
  CRIME_TALENT_RULES,
  availableCrimeTalentPoints,
  crimeTalentMoneyCost,
  crimeTalentPointCost,
  spentCrimeTalentPoints,
} from '@/contexts/game/actions/JobActions';
import { useToast } from '@/contexts/ToastContext';
import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
// expo-linear-gradient is a TurboModule that has crashed on iOS 26 - use the safe fallback.

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
// The close button is 32pt; this takes its touch target to 48pt (UX-8).
const CLOSE_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
const SHEET_HEIGHT = Math.round(SCREEN_HEIGHT * 0.78);

interface TalentNode {
  id: string;
  name: string;
  description: string;
  effect: string;
  pointsCost: number;
  level: number;
  row: number;
  column: number;
  requires?: string[];
  icon: React.ComponentType<{ size?: number; color?: string }>;
}

interface TalentTree {
  name: string;
  description: string;
  accent: [string, string];
  nodes: TalentNode[];
}

type TalentNodeDef = Omit<TalentNode, 'effect' | 'pointsCost' | 'level' | 'requires'>;

/**
 * Every node's effect line and point cost come from the constants the job
 * math and the unlock gate read (UX-2). The nodes used to promise "+10%" to
 * "+50%" success while `getStreetJobTerms` adds a flat +5% per talent, and
 * showed "2 pt"/"3 pt" while the budget counted every node as 1.
 */
const TALENT_PAY_PCT = Math.round(TALENT_PAY_BONUS_PCT * 100);
const talentNodes = (skill: CrimeSkillId, defs: TalentNodeDef[]): TalentNode[] =>
  defs.map((def) => ({
    ...def,
    // Level and prerequisites come from the table the unlock gate reads
    // (WLP-6), so the tree cannot offer a node the gate refuses.
    level: CRIME_TALENT_RULES[def.id]?.level ?? 1,
    requires: CRIME_TALENT_RULES[def.id]?.requires?.slice(),
    effect: `+${TALENT_SUCCESS_BONUS_PCT}% ${skill} success, +${TALENT_PAY_PCT}% pay`,
    pointsCost: crimeTalentPointCost(def.id),
  }));

export const TALENT_TREES: Record<CrimeSkillId, TalentTree> = {
  stealth: {
    name: 'Shadow Arts',
    description: `Move unseen. Each unlocked talent adds +${TALENT_SUCCESS_BONUS_PCT}% success rate and +${TALENT_PAY_PCT}% payment to stealth jobs.`,
    accent: [uiPalette.lightSecondary, uiPalette.muted],
    nodes: talentNodes('stealth', [
      { id: 'silentStep', name: 'Silent Step', description: 'Move like a whisper in the wind.', row: 0, column: 1, icon: Eye },
      { id: 'shadowBlend', name: 'Shadow Blend', description: 'Become one with the darkness.', row: 1, column: 0, icon: Shield },
      { id: 'ghost', name: 'Ghost', description: 'Phase through reality like a specter.', row: 1, column: 2, icon: Sparkles },
      { id: 'nightMaster', name: 'Night Master', description: 'Command the shadows as your domain.', row: 2, column: 1, icon: Crown },
      { id: 'shadowLord', name: 'Shadow Lord', description: 'Transcend mortal limitations in darkness.', row: 3, column: 1, icon: Flame },
    ]),
  },
  hacking: {
    name: 'Digital Dominion',
    description: `Command the network. Each unlocked talent adds +${TALENT_SUCCESS_BONUS_PCT}% success rate and +${TALENT_PAY_PCT}% payment to hacking jobs.`,
    accent: ['#0369A1', financeColors.business],
    nodes: talentNodes('hacking', [
      { id: 'bruteForce', name: 'Brute Force', description: 'Unlock the secrets of digital architecture.', row: 0, column: 1, icon: Brain },
      { id: 'backdoor', name: 'Backdoor', description: 'Dissolve digital barriers like mist.', row: 1, column: 0, icon: Zap },
      { id: 'quantumLeap', name: 'Quantum Leap', description: 'Exist as pure data in the network.', row: 1, column: 2, icon: Sparkles },
      { id: 'deepSpoof', name: 'Deep Spoof', description: 'Bend information to your will.', row: 2, column: 1, icon: Crown },
      { id: 'aiOverride', name: 'AI Override', description: 'Transcend the boundaries of reality.', row: 3, column: 1, icon: Flame },
    ]),
  },
  lockpicking: {
    name: 'Lock Mastery',
    description: `Open anything. Each unlocked talent adds +${TALENT_SUCCESS_BONUS_PCT}% success rate and +${TALENT_PAY_PCT}% payment to lockpicking jobs.`,
    accent: ['#EA580C', financeColors.vehicle],
    nodes: talentNodes('lockpicking', [
      { id: 'quickPick', name: 'Quick Pick', description: 'Feel the tumblers dance to your touch.', row: 0, column: 1, icon: Target },
      { id: 'masterKey', name: 'Master Key', description: 'Forge keys that open any door.', row: 1, column: 0, icon: Sword },
      { id: 'phantomTouch', name: 'Phantom Touch', description: 'Become one with the mechanism.', row: 1, column: 2, icon: Sparkles },
      { id: 'silentDrill', name: 'Silent Drill', description: 'Command locks to surrender their secrets.', row: 2, column: 1, icon: Crown },
      { id: 'molecularKey', name: 'Molecular Key', description: 'Transcend the physical realm of locks.', row: 3, column: 1, icon: Flame },
    ]),
  },
};

const SKILL_ICONS: Record<CrimeSkillId, React.ComponentType<{ size?: number; color?: string }>> = {
  stealth: Eye,
  hacking: Brain,
  lockpicking: Target,
};

interface SkillTalentTreeProps {
  skillId: CrimeSkillId;
  visible: boolean;
  onClose: () => void;
}

type NodeStatus = 'unlocked' | 'available' | 'locked';

export default function SkillTalentTree({ skillId, visible, onClose }: SkillTalentTreeProps) {
  const { gameState, unlockCrimeSkillUpgrade, saveGame } = useGame();
  const { showSuccess, showWarning } = useToast();
  // The sheet is anchored to the bottom of a statusBarTranslucent Modal, so the
  // sticky Unlock CTA has to clear the home indicator itself (CMP-18).
  const insets = useSafeAreaInsets();
  const [selectedNode, setSelectedNode] = useState<TalentNode | null>(null);

  const tree = TALENT_TREES[skillId];
  // `crimeSkills` (and any individual skill in it) can be absent on a partial
  // save; repairGameState now backfills it, but a modal must not throw in the
  // window before a repaired load lands. 2026-07-28 audit crash-1.
  const skill = gameState.crimeSkills?.[skillId];

  const skillLevel = skill?.level ?? 1;
  const availablePoints = availableCrimeTalentPoints(skillLevel);
  // The sum of the unlocked nodes' costs, the same figure the unlock gate
  // checks. A save that unlocked "3 pt" nodes for 1 under the old count can
  // be over budget: it keeps its talents and shows 0, never a negative.
  const spentPoints = spentCrimeTalentPoints(skill?.upgrades);
  const remainingPoints = Math.max(0, availablePoints - spentPoints);
  const unlockedCount = tree.nodes.filter((n) => skill?.upgrades?.includes(n.id)).length;
  const SkillIcon = SKILL_ICONS[skillId];

  const isNodeUnlocked = (id: string) => skill?.upgrades?.includes(id) || false;
  const money = gameState.stats?.money ?? 0;

  const canUnlockNode = (node: TalentNode): boolean => {
    if (isNodeUnlocked(node.id)) return false;
    if (remainingPoints < node.pointsCost) return false;
    if (skillLevel < node.level) return false;
    // The cash gate the unlock charges (WLP-6): without it the CTA was offered
    // to a short wallet and the tap did nothing.
    if (money < crimeTalentMoneyCost(node.id)) return false;
    if (node.requires) return node.requires.every((req) => isNodeUnlocked(req));
    return true;
  };

  const getNodeStatus = (node: TalentNode): NodeStatus => {
    if (isNodeUnlocked(node.id)) return 'unlocked';
    if (canUnlockNode(node)) return 'available';
    return 'locked';
  };

  const sortedNodes = [...tree.nodes].sort((a, b) => (a.level !== b.level ? a.level - b.level : a.row - b.row));

  // Slide-up entrance
  const slideY = useRef(new Animated.Value(SHEET_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (visible && reducedMotion) {
      // A11Y-2: no full-height slide under Reduce Motion.
      setSelectedNode(null);
      slideY.setValue(0);
      backdropOpacity.setValue(1);
    } else if (visible) {
      setSelectedNode(null);
      Animated.parallel([
        Animated.timing(slideY, {
          toValue: 0,
          duration: duration.base,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: duration.fast,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    } else {
      slideY.setValue(SHEET_HEIGHT);
      backdropOpacity.setValue(0);
    }
  }, [visible, slideY, backdropOpacity, reducedMotion]);

  const handleDismiss = () => {
    if (reducedMotion) {
      onClose();
      return;
    }
    Animated.parallel([
      Animated.timing(slideY, {
        toValue: SHEET_HEIGHT,
        duration: duration.fast,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: duration.fast,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => onClose());
  };

  const handleNodePress = (node: TalentNode) => {
    const status = getNodeStatus(node);
    if (status === 'available') {
      setSelectedNode(selectedNode?.id === node.id ? null : node);
    } else if (status === 'locked') {
      setSelectedNode(node);
    } else {
      setSelectedNode(null);
    }
  };

  const handleUnlock = () => {
    if (!selectedNode) return;
    const status = getNodeStatus(selectedNode);
    if (status !== 'available') return;
    const result = unlockCrimeSkillUpgrade(skillId, selectedNode.id);
    if (result.success) {
      showSuccess(`${selectedNode.name} unlocked.`);
      void saveGame();
    } else {
      showWarning(result.message);
    }
    setSelectedNode(null);
  };

  const renderLockedReason = (node: TalentNode): string => {
    const reasons: string[] = [];
    if (skillLevel < node.level) reasons.push(`Reach Lv ${node.level}`);
    if (node.requires) {
      const missing = node.requires.filter((req) => !isNodeUnlocked(req));
      if (missing.length > 0) {
        const names = missing.map((id) => tree.nodes.find((n) => n.id === id)?.name || id);
        reasons.push(`Unlock ${names.join(' + ')}`);
      }
    }
    if (remainingPoints < node.pointsCost && reasons.length === 0) {
      reasons.push(`Need ${node.pointsCost - remainingPoints} more point${node.pointsCost - remainingPoints > 1 ? 's' : ''}`);
    }
    const moneyShort = crimeTalentMoneyCost(node.id) - money;
    if (moneyShort > 0 && !isNodeUnlocked(node.id)) {
      reasons.push(`Need ${formatMoney(Math.ceil(moneyShort))} more`);
    }
    return reasons.join(' • ');
  };

  if (!visible) return null;

  const accentPrimary = tree.accent[1];

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleDismiss} statusBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable /* press-exempt: backdrop dismiss */ style={StyleSheet.absoluteFill} onPress={handleDismiss} accessible={false} importantForAccessibility="no" accessibilityElementsHidden />
        </Animated.View>

        <Animated.View style={[styles.sheet, { transform: [{ translateY: slideY }] }]}>
          <BlurViewFallback intensity={40} tint="dark" style={StyleSheet.absoluteFill} />

          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={[styles.headerIcon, { borderColor: withAlpha(accentPrimary, 0.33) }]}>
              <SkillIcon size={scale(20)} color={accentPrimary} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>{tree.name}</Text>
              <Text style={styles.subtitle}>
                {skillId.charAt(0).toUpperCase() + skillId.slice(1)} • Level {skillLevel}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={handleDismiss} style={({ pressed }) => [styles.closeBtn, pressed && { opacity: PRESSED_OPACITY }]} accessibilityLabel="Close" hitSlop={CLOSE_HIT_SLOP}>
              <X size={scale(18)} color={withAlpha(colors.palette.light200, 0.7)} />
            </Pressable>
          </View>

          {/* Stats strip */}
          <View style={styles.statsStrip}>
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: accentPrimary }]}>{remainingPoints}</Text>
              <Text style={styles.statLabel}>points</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statValue}>{skillLevel}</Text>
              <Text style={styles.statLabel}>level</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statValue}>{unlockedCount} / {tree.nodes.length}</Text>
              <Text style={styles.statLabel}>unlocked</Text>
            </View>
          </View>

          <Text style={styles.description}>{tree.description}</Text>

          {/* Talent list */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={[styles.listContent, selectedNode && getNodeStatus(selectedNode) === 'available' ? { paddingBottom: verticalScale(80) + insets.bottom } : undefined]}
            showsVerticalScrollIndicator={false}
          >
            {sortedNodes.map((node) => {
              const status = getNodeStatus(node);
              const isSelected = selectedNode?.id === node.id;
              const Icon = node.icon;
              const tierColor = status === 'unlocked'
                ? accentPrimary
                : status === 'available'
                  ? accentPrimary
                  : withAlpha(colors.palette.light200, 0.35);

              return (
                <Pressable accessibilityRole="button"
                  key={node.id}
                  onPress={() => handleNodePress(node)}
                  style={({ pressed }) => [[
                    styles.talentRow,
                    isSelected && { borderColor: withAlpha(accentPrimary, 0.53) },
                    status === 'available' && !isSelected && { borderColor: withAlpha(accentPrimary, 0.25) },
                  ], pressed && { opacity: 0.85 }]}
                >
                  <View style={[styles.talentIcon, { borderColor: tierColor + '55' }]}>
                    {status === 'locked' ? (
                      <Lock size={scale(16)} color={withAlpha(colors.palette.light200, 0.45)} />
                    ) : (
                      <Icon size={scale(16)} color={tierColor} />
                    )}
                    {status === 'unlocked' ? (
                      <View style={[styles.checkBadge, { backgroundColor: accentPrimary }]}>
                        <Check size={scale(9)} color={uiPalette.white} />
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.talentBody}>
                    <View style={styles.talentHeader}>
                      <Text style={[styles.talentName, status === 'locked' && styles.talentNameLocked]} numberOfLines={1}>
                        {node.name}
                      </Text>
                      <Text style={[styles.talentEffect, status === 'locked' && styles.talentEffectLocked, { color: status === 'locked' ? withAlpha(colors.palette.light200, 0.35) : accentPrimary }]}>
                        {`+${TALENT_SUCCESS_BONUS_PCT}%`}
                      </Text>
                    </View>
                    <Text
                      style={[styles.talentDesc, status === 'locked' && styles.talentDescLocked]}
                      numberOfLines={2}
                    >
                      {status === 'locked' ? renderLockedReason(node) || node.description : node.description}
                    </Text>
                  </View>

                  <View style={styles.talentRight}>
                    {status === 'unlocked' ? (
                      <Text style={[styles.talentTier, { color: accentPrimary }]}>Owned</Text>
                    ) : status === 'available' ? (
                      <Text style={[styles.talentTier, { color: accentPrimary }]}>{node.pointsCost} pt</Text>
                    ) : (
                      <Text style={[styles.talentTier, styles.talentTierLocked]}>Lv {node.level}</Text>
                    )}
                  </View>
                </Pressable>
              );
            })}

            {selectedNode && getNodeStatus(selectedNode) === 'locked' ? (
              <View style={styles.lockedInfoBox}>
                <AlertCircle size={scale(14)} color={withAlpha(colors.palette.warningLight, 0.92)} />
                <Text style={styles.lockedInfoText}>{renderLockedReason(selectedNode) || 'Not yet available.'}</Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Sticky unlock CTA */}
          {selectedNode && getNodeStatus(selectedNode) === 'available' ? (
            <View style={[styles.stickyCta, { paddingBottom: verticalScale(12) + Math.max(insets.bottom, verticalScale(8)) }]}>
              <BlurViewFallback intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
              <Pressable accessibilityRole="button" onPress={handleUnlock} style={({ pressed }) => [styles.unlockBtnWrap, pressed && { opacity: 0.85 }]}>
                <View style={[styles.unlockBtn, { backgroundColor: tree.accent[0] }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.unlockBtnTitle}>Unlock {selectedNode.name}</Text>
                    <Text style={styles.unlockBtnMeta}>
                      {selectedNode.pointsCost} pt • {formatMoney(crimeTalentMoneyCost(selectedNode.id))}
                    </Text>
                  </View>
                  <ChevronDown size={scale(18)} color={uiPalette.white} style={{ transform: [{ rotate: '-90deg' }] }} />
                </View>
              </Pressable>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.7)',
  },
  sheet: {
    height: SHEET_HEIGHT,
    backgroundColor: withAlpha(uiPalette.ink, 0.94),
    borderTopLeftRadius: responsiveBorderRadius.xl,
    borderTopRightRadius: responsiveBorderRadius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.white, 0.08),
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: scale(40),
    height: scale(4),
    borderRadius: scale(2),
    backgroundColor: withAlpha(colors.palette.white, 0.18),
    marginTop: verticalScale(8),
    marginBottom: verticalScale(8),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingBottom: verticalScale(10),
    gap: scale(12),
  },
  headerIcon: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(12),
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: withAlpha(uiPalette.ink, 0.6),
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.light200, 0.6),
    marginTop: 1,
  },
  closeBtn: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(uiPalette.ink, 0.6),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.white, 0.08),
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: responsiveSpacing.md,
    paddingVertical: verticalScale(12),
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: withAlpha(uiPalette.ink, 0.55),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.white, 0.06),
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: fontScale(17),
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  statLabel: {
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.light200, 0.55),
    marginTop: 2,
    fontWeight: '600',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: '60%',
    backgroundColor: withAlpha(colors.palette.white, 0.08),
  },
  description: {
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.light200, 0.65),
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: verticalScale(10),
    paddingBottom: verticalScale(4),
    lineHeight: fontScale(17),
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: responsiveSpacing.md,
    gap: verticalScale(8),
    paddingBottom: verticalScale(24),
  },
  talentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
    padding: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    backgroundColor: withAlpha(uiPalette.ink, 0.55),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.white, 0.06),
    borderRadius: responsiveBorderRadius.md,
  },
  talentIcon: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(10),
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadge: {
    position: 'absolute',
    bottom: -scale(3),
    right: -scale(3),
    width: scale(14),
    height: scale(14),
    borderRadius: scale(7),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(uiPalette.ink, 0.95),
    alignItems: 'center',
    justifyContent: 'center',
  },
  talentBody: {
    flex: 1,
  },
  talentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: scale(8),
  },
  talentName: {
    flex: 1,
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    letterSpacing: -0.2,
  },
  talentNameLocked: {
    color: withAlpha(colors.palette.light200, 0.55),
  },
  talentEffect: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  talentEffectLocked: {
    // Was a low-alpha gray at ~2.4-3.9:1; the token passes AA on dark cards.
    color: colors.dark.textMuted,
  },
  talentDesc: {
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.light200, 0.65),
    marginTop: 2,
    lineHeight: fontScale(16),
  },
  talentDescLocked: {
    color: withAlpha(colors.palette.light200, 0.5),
    fontStyle: 'italic',
  },
  talentRight: {
    alignItems: 'flex-end',
  },
  talentTier: {
    fontSize: fontScale(10),
    fontWeight: typography.weight.bold,
  },
  talentTierLocked: {
    // Was a low-alpha gray at ~2.4-3.9:1; the token passes AA on dark cards.
    color: colors.dark.textMuted,
  },
  lockedInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: withAlpha(colors.palette.warning, 0.08),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.warning, 0.2),
    marginTop: verticalScale(4),
  },
  lockedInfoText: {
    flex: 1,
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.warningLight, 0.92),
    fontWeight: '600',
  },
  stickyCta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: responsiveSpacing.md,
    paddingBottom: verticalScale(20),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(colors.palette.white, 0.08),
  },
  unlockBtnWrap: {
    borderRadius: responsiveBorderRadius.md,
    overflow: 'hidden',
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: verticalScale(12),
    gap: scale(12),
  },
  unlockBtnTitle: {
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
    letterSpacing: 0.2,
  },
  unlockBtnMeta: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: withAlpha(colors.palette.white, 0.78),
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
});
