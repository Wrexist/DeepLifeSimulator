import { accent, colors, getThemeColors, withAlpha } from '@/lib/config/theme';
/**
 * HobbiesModal - the Hobby Mastery screen (v21). Practice hobbies weekly to
 * level them up; each level grants a stronger reward + perk. Refills the gap
 * left when the old hobbies were removed.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { Bike, BookOpen, CakeSlice, Camera, ChefHat, Code, Fish, Footprints, Gem, Guitar, HandHeart, Mic, Music, Palette, PenLine, PersonStanding, Puzzle, Sparkles, Sprout, X, Zap } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useToast } from '@/contexts/ToastContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '@/utils/haptics';
import { practicePursuit } from '@/contexts/game/actions/PursuitActions';
import {
  PURSUITS,
  getPlayerPursuit,
  xpIntoLevel,
  XP_PER_LEVEL,
  MAX_PURSUIT_LEVEL,
  tierForLevel,
} from '@/lib/pursuits/pursuitMastery';

import { fontScale, scale, responsiveBorderRadius, responsiveSpacing, getTabBarSafePadding } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getCommitmentModifiers } from '@/lib/commitments/commitmentSystem';

type IconComponent = React.ComponentType<{ size?: number; color?: string }>;

/**
 * Line icons from the app's icon set, keyed by pursuit id (VIS2-34). The cards
 * used to lead with a platform emoji as artwork (a running figure, a guitar),
 * which renders differently on every OS and sat beside line icons everywhere
 * else. Unknown ids fall back to Sparkles so a new pursuit never renders blank.
 */
export const PURSUIT_ICONS: Record<string, IconComponent> = {
  running: Footprints,
  guitar: Guitar,
  cooking: ChefHat,
  chess: Puzzle,
  painting: Palette,
  coding: Code,
  photography: Camera,
  gardening: Sprout,
  yoga: PersonStanding,
  reading: BookOpen,
  cycling: Bike,
  baking: CakeSlice,
  dancing: Music,
  writing: PenLine,
  fishing: Fish,
  collecting: Gem,
  volunteering: HandHeart,
  singing: Mic,
};

/** The one tonal Practice button, the same for every hobby. Exported for tests. */
export const PRACTICE_BUTTON = {
  background: withAlpha(colors.palette.primary, 0.16),
  border: withAlpha(colors.palette.primaryLight, 0.4),
  label: colors.palette.primaryLight,
} as const;

interface HobbiesModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function HobbiesModal({ visible, onClose }: HobbiesModalProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { showSuccess, showInfo } = useToast();
  const insets = useSafeAreaInsets();
  const darkMode = gameState.settings?.darkMode !== false;
  const theme = getThemeColors(darkMode);
  const energy = gameState.stats?.energy ?? 0;

  const handlePractice = (pursuitId: string) => {
    const result = practicePursuit(gameState, setGameState, pursuitId);
    if (result.leveledUp) {
      haptic.success();
      showSuccess(result.message);
    } else if (result.success) {
      haptic.light();
      showInfo(result.message);
    } else {
      showInfo(result.message);
    }
    if (result.success) void saveGame?.(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay]}>
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: getTabBarSafePadding(insets.bottom) }]}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View>
              <Text style={[styles.title, { color: theme.text }]}>Hobbies</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Practice to master - each level pays off more
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={hitSlopToMinTarget(scale(22))} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(22)} color={theme.text} />
            </TouchableOpacity>
          </View>

          <View style={[styles.energyRow]}>
            <Zap size={scale(15)} color={accent.info} />
            <Text style={[styles.energyText, { color: theme.textSecondary }]}>{Math.round(energy)} energy available</Text>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: responsiveSpacing.md, gap: responsiveSpacing.md }}>
            {PURSUITS.map((p) => {
              const pursuit = getPlayerPursuit(gameState, p.id);
              const practicedThisWeek = gameState.weeklyPursuitPractice?.[p.id] ?? 0;
              const capped = practicedThisWeek >= p.weeklyCap;
              // What `practicePursuit` will actually charge: it debits
              // `getCommitmentModifiers(state, 'hobbies').energyCost(...)`, so
              // quoting the raw figure both hid the Skills-focus discount and
              // disagreed with the debit - locking a player out of a practice
              // they could afford, or charging more than the button promised.
              const energyCost = getCommitmentModifiers(gameState, 'hobbies').energyCost(p.energyCost);
              const tooTired = energy < energyCost;
              const disabled = capped || tooTired;
              const atMax = pursuit.level >= MAX_PURSUIT_LEVEL;
              const into = xpIntoLevel(pursuit.xp);
              const tier = tierForLevel(pursuit.level);
              const Icon = PURSUIT_ICONS[p.id] ?? Sparkles;

              return (
                <View key={p.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.cardHeader}>
                    <View testID={`hobby-icon-${p.id}`} style={[styles.iconChip, { backgroundColor: theme.surfaceInset, borderColor: theme.border }]}>
                      <Icon size={scale(22)} color={theme.textSecondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: theme.text }]}>
                        {p.name} <Text style={{ color: theme.textSecondary }}>· Lv {pursuit.level}{atMax ? ' (Max)' : ''}</Text>
                      </Text>
                      <Text style={[styles.tagline, { color: theme.textSecondary }]}>{p.tagline}</Text>
                    </View>
                    <View style={[styles.tierBadge, { backgroundColor: theme.surfaceInset, borderColor: theme.border }]}>
                      <Text style={[styles.tierText, { color: theme.textSecondary }]}>{tier.name}</Text>
                    </View>
                  </View>

                  {/* XP bar */}
                  <View style={styles.barBg}>
                    <View style={[styles.barFill, { width: `${Math.round((into / XP_PER_LEVEL) * 100)}%`, backgroundColor: accent.info }]} />
                  </View>

                  <Text style={[styles.perk, { color: theme.textSecondary }]}>{p.perk(pursuit.level)}</Text>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => handlePractice(p.id)}
                    disabled={disabled}
                    testID={`hobby-practice-${p.id}`}
                    style={[
                      styles.practiceBtn,
                      disabled
                        ? { backgroundColor: theme.surfaceElevated, borderColor: theme.border }
                        : { backgroundColor: PRACTICE_BUTTON.background, borderColor: PRACTICE_BUTTON.border },
                    ]}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.practiceText, { color: disabled ? theme.textMuted : PRACTICE_BUTTON.label }]}>
                      {capped
                        ? `Practiced ${p.weeklyCap}/${p.weeklyCap} this week`
                        : tooTired
                          ? `Need ${energyCost} energy`
                          : `Practice (−${energyCost} energy) · ${practicedThisWeek}/${p.weeklyCap}`}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: scale(20), borderTopRightRadius: scale(20) },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: responsiveSpacing.md, paddingTop: responsiveSpacing.md, paddingBottom: responsiveSpacing.sm,
    borderBottomWidth: 1,
  },
  title: { fontSize: fontScale(20), fontWeight: '800' },
  subtitle: { fontSize: fontScale(12), marginTop: scale(2) },
  closeBtn: { padding: scale(4) },
  energyRow: { flexDirection: 'row', alignItems: 'center', gap: scale(6), paddingHorizontal: responsiveSpacing.md, paddingTop: responsiveSpacing.sm },
  energyText: { fontSize: fontScale(12), fontWeight: '600' },
  card: { padding: scale(14), borderRadius: responsiveBorderRadius.lg, borderWidth: 1, gap: scale(10) },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: scale(12) },
  iconChip: {
    width: scale(44), height: scale(44), borderRadius: scale(22), borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center', justifyContent: 'center',
  },
  name: { fontSize: fontScale(16), fontWeight: '700' },
  tagline: { fontSize: fontScale(12), marginTop: scale(2) },
  tierBadge: { paddingHorizontal: scale(8), paddingVertical: scale(3), borderRadius: scale(999), borderWidth: 1 },
  tierText: { fontSize: fontScale(10.5), fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  barBg: { height: scale(6), borderRadius: scale(3), backgroundColor: 'rgba(148,163,184,0.2)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: scale(3) },
  perk: { fontSize: fontScale(12), fontWeight: '600' },
  practiceBtn: { paddingVertical: scale(11), borderRadius: responsiveBorderRadius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  practiceText: { fontSize: fontScale(13.5), fontWeight: '600' },
});
