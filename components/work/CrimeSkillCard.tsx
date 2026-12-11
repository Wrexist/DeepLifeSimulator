/**
 * CrimeSkillCard - one crime skill as a compact ring (immersive Stage 6,
 * S2 §1 W4 "Crime").
 *
 * The three skills sit in ONE row (the caller lays them out with `flex: 1`
 * each): a 52 pt `ProgressRing` of XP toward the next level with the skill's
 * icon inside it, the name, and "Lv N". The skill's identity hue lives on the
 * icon only - the ring, the text and the card stay the shared quiet chrome,
 * so three skills no longer read as three differently coloured products.
 * Unspent talent points are a small dot + count beside the level. Tapping
 * opens the talent tree, exactly as the old full-width card did.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Crown } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import ProgressRing from '@/components/ui/ProgressRing';
import { accent, colors } from '@/lib/config/theme';
import { tier4, textCaps } from '@/lib/config/hierarchy';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';

/** Ring diameter (pre-scale; ProgressRing scales it). */
export const SKILL_RING_SIZE = 52;

interface CrimeSkillCardProps {
  /** Lucide icon component, e.g. `Eye`, `Brain`, `Target`. */
  icon: React.ComponentType<{ size?: number; color?: string }>;
  /** Skill key label (e.g. "Stealth"). */
  name: string;
  /** Tree display name (e.g. "Shadow Arts"). */
  treeName: string;
  level: number;
  xp: number;
  xpThreshold: number;
  /** Unspent talent points available. */
  pointsAvailable: number;
  /** Number of unlocked talents. */
  unlockedCount: number;
  totalCount: number;
  /** The skill's identity hue: the icon only. */
  hue: string;
  onPress: () => void;
  testID?: string;
}

export default function CrimeSkillCard({
  icon: Icon,
  name,
  treeName,
  level,
  xp,
  xpThreshold,
  pointsAvailable,
  unlockedCount,
  totalCount,
  hue,
  onPress,
  testID,
}: CrimeSkillCardProps) {
  const percent = xpThreshold > 0 ? Math.min(100, Math.round((xp / xpThreshold) * 100)) : 0;
  const isMaxed = level >= 5;

  return (
    <DepthCard
      level="e1"
      padding="compact"
      onPress={onPress}
      style={styles.card}
      testID={testID}
      accessibilityLabel={`${name}, ${treeName}, level ${level}, ${xp} of ${xpThreshold} XP, ${unlockedCount} of ${totalCount} talents unlocked${pointsAvailable > 0 ? `, ${pointsAvailable} points to spend` : ''}`}
      accessibilityHint="Open talent tree"
    >
      <View style={styles.body}>
        <ProgressRing
          value={isMaxed ? 100 : percent}
          size={SKILL_RING_SIZE}
          strokeWidth={4}
          state={isMaxed ? 'done' : 'active'}
          accentColor={accent.brand}
          showPill={false}
          ambient={false}
        >
          <Icon size={scale(18)} color={hue} />
          {isMaxed ? (
            <View style={styles.crown}>
              <Crown size={scale(10)} color={colors.dark.textSecondary} />
            </View>
          ) : null}
        </ProgressRing>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>{name}</Text>
        <View style={styles.levelRow}>
          <Text style={styles.level} maxFontSizeMultiplier={textCaps.number}>Lv {level}</Text>
          {pointsAvailable > 0 ? (
            <>
              <View style={styles.pointsDot} />
              <Text style={styles.level} maxFontSizeMultiplier={textCaps.number}>{pointsAvailable}</Text>
            </>
          ) : null}
        </View>
      </View>
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  body: { alignItems: 'center', gap: responsiveSpacing.xs },
  crown: { position: 'absolute', top: -scale(14), alignSelf: 'center' },
  name: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
    fontWeight: '600',
    color: colors.dark.text,
  },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  level: { ...tier4, color: colors.dark.textSecondary, fontVariant: ['tabular-nums'] },
  pointsDot: {
    width: scale(6),
    height: scale(6),
    borderRadius: scale(3),
    backgroundColor: accent.brand,
  },
});
