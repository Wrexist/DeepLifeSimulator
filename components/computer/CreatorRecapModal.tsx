/**
 * CreatorRecapModal - the end-of-content recap shared by Streaming and
 * YouVideo, presented in the shared `Sheet` (SYSTEM §4.2).
 *
 * Both apps ended their main action with a plain two-line alert, the same
 * weight as a "not enough money" warning, at the moment a creator most wants
 * to see how it went (tester, 2026-10-11). This sheet shows the artwork, a
 * verdict, the headline number counting up (views / peak viewers), the money
 * and the numbers the content moved, with confetti only when something
 * genuinely special happened so it stays a reward rather than wallpaper.
 *
 * Colour (Stage 7 wave D, S3 §B5/§B6): every number is white. The brand colour
 * (`tint`, the app's brand action colour) fills the ONE primary button, and the
 * badge only on a hot recap (hype train). No green money box, no gold level
 * line, no per-stat rainbow.
 *
 * Presentation only: everything it shows was already credited before it
 * mounts. The two app-specific wrappers (`StreamSummaryModal`,
 * `VideoSummaryModal`) decide the words and the numbers; a viral video skips
 * this sheet for a `MilestoneSheet` (see `VideoSummaryModal`).
 */
import React, { useEffect } from 'react';
import {
  Image,
  ImageSourcePropType,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Star, Trophy, Zap } from 'lucide-react-native';
import Sheet from '@/components/ui/Sheet';
import MotionPressable from '@/components/ui/MotionPressable';
import NumberHero from '@/components/ui/NumberHero';
import ImageScrim from '@/components/ui/ImageScrim';
import ConfettiBurst from '@/components/ui/ConfettiBurst';
import AnimatedMoney from '@/components/ui/AnimatedMoney';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/utils/haptics';
import { playSound } from '@/utils/soundManager';
import { beginCelebration, endCelebration } from '@/utils/celebrationGate';
import { colors, duration, elevation, scrim, uiPalette, withAlpha } from '@/lib/config/theme';
import { fontScale, scale } from '@/utils/scaling';

export interface RecapStat {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  value: string;
}

/** The recap's headline count (views, peak viewers): counts up from 0. */
export interface RecapHero {
  value: number;
  label: string;
  format?: (n: number) => string;
}

export interface CreatorRecap {
  art: ImageSourcePropType;
  /** Name shown over the artwork (game, video title). */
  subject: string;
  /** Pill over the artwork, e.g. "STREAM ENDED" / "UPLOADED". */
  badge: string;
  /** The app's brand ACTION colour: the one primary fill (and a hot badge). */
  tint: string;
  /** True for the special variant pill (hype train) with a bolt. */
  hot?: boolean;
  newBest?: boolean;
  title: string;
  line: string;
  /** The headline number, counted up from 0 (Reduce Motion: settled). */
  hero?: RecapHero;
  earnings: number;
  stats: RecapStat[];
  levelBefore: number;
  levelAfter: number;
  /** Confetti + success haptic. */
  celebrate: boolean;
}

interface Props {
  recap: CreatorRecap | null;
  onClose: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

const WHITE = colors.dark.text;
const MUTED = colors.dark.textMuted;

export default function CreatorRecapModal({ recap, onClose, secondaryLabel, onSecondary }: Props) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!recap) return undefined;
    beginCelebration();
    if (recap.celebrate) {
      haptic.success();
      void playSound('level_up');
    } else {
      haptic.light();
    }
    return () => endCelebration();
  }, [recap]);

  if (!recap) return null;
  const leveled = recap.levelAfter > recap.levelBefore;

  const footer = (
    <View style={styles.actions}>
      {onSecondary && secondaryLabel ? (
        <View style={styles.buttonSlot}>
        <MotionPressable
          style={[styles.button, styles.secondary]}
          onPress={onSecondary}
          accessibilityRole="button"
          accessibilityLabel={secondaryLabel}
          testID="creator-recap-secondary"
        >
          <Text style={styles.secondaryText}>{secondaryLabel}</Text>
        </MotionPressable>
        </View>
      ) : null}
      <View style={styles.buttonSlot}>
      <MotionPressable
        style={[styles.button, { backgroundColor: recap.tint }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Done"
        testID="creator-recap-primary"
      >
        <Text style={styles.primaryText}>Nice!</Text>
      </MotionPressable>
      </View>
    </View>
  );

  return (
    <Sheet
      visible
      onClose={onClose}
      variant="center"
      surface="dark"
      flush
      footer={footer}
      testID="creator-recap-sheet"
    >
      {recap.celebrate && !reducedMotion ? <ConfettiBurst play count={22} /> : null}
      <View style={styles.hero}>
        <Image source={recap.art} style={styles.heroImage} resizeMode="cover" resizeMethod="resize" accessible={false} />
        <ImageScrim height={0.9} strength={scrim.image.strength} color={scrim.image.color} />
        <View style={styles.heroTop}>
          <View style={[styles.pill, recap.hot ? { backgroundColor: recap.tint } : styles.pillQuiet]}>
            {recap.hot ? <Zap size={scale(11)} color={uiPalette.white} /> : null}
            <Text style={styles.pillText}>{recap.badge}</Text>
          </View>
          {recap.newBest ? (
            <View style={[styles.pill, styles.pillQuiet]}>
              <Trophy size={scale(11)} color={WHITE} />
              <Text style={styles.pillText}>NEW BEST</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.heroSubject} numberOfLines={1}>{recap.subject}</Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">{recap.title}</Text>
        <Text style={styles.line}>{recap.line}</Text>

        {recap.hero ? (
          <NumberHero
            testID="creator-recap-hero"
            value={recap.hero.value}
            label={recap.hero.label}
            format={recap.hero.format}
            size="large"
            countUp
            from={0}
            countDuration={duration.celebrate}
            style={styles.heroNumber}
          />
        ) : null}

        <View style={styles.earnedBox}>
          <Text style={styles.earnedLabel}>Earned</Text>
          <AnimatedMoney
            value={recap.earnings}
            prefix="+$"
            duration={reducedMotion ? 0 : duration.celebrate}
            style={styles.earnedValue}
          />
        </View>

        <View style={styles.grid}>
          {recap.stats.map(({ icon: Icon, label, value }) => (
            <View key={label} style={styles.tile} accessible accessibilityLabel={`${label} ${value}`}>
              <Icon size={scale(14)} color={MUTED} />
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
              <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
            </View>
          ))}
        </View>

        {leveled ? (
          <View style={styles.levelRow}>
            <Star size={scale(14)} color={MUTED} />
            <Text style={styles.levelText}>Channel level {recap.levelBefore} → {recap.levelAfter}</Text>
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hero: { height: scale(130), justifyContent: 'space-between', overflow: 'hidden' },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  heroTop: { flexDirection: 'row', gap: scale(6), padding: scale(12) },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
    paddingHorizontal: scale(8),
    paddingVertical: scale(3),
    borderRadius: scale(999),
  },
  pillQuiet: { backgroundColor: withAlpha(elevation.inset.fill, 0.78) },
  pillText: { color: uiPalette.white, fontSize: fontScale(10), fontWeight: '600', letterSpacing: 0.6 },
  heroSubject: {
    color: uiPalette.white,
    fontSize: fontScale(18),
    fontWeight: '600',
    paddingHorizontal: scale(14),
    paddingBottom: scale(10),
  },
  body: { padding: scale(18), gap: scale(12) },
  title: { color: WHITE, fontSize: fontScale(24), fontWeight: '600', textAlign: 'center' },
  line: { color: MUTED, fontSize: fontScale(14), textAlign: 'center', lineHeight: fontScale(20) },
  heroNumber: { alignSelf: 'center', alignItems: 'center' },
  earnedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    padding: scale(12),
    borderRadius: scale(14),
    backgroundColor: elevation.inset.fill,
    borderWidth: 1,
    borderColor: colors.dark.border,
  },
  earnedLabel: { color: MUTED, fontSize: fontScale(13), flex: 1 },
  earnedValue: { color: WHITE, fontSize: fontScale(22), fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(8) },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    gap: scale(2),
    paddingVertical: scale(10),
    paddingHorizontal: scale(4),
    borderRadius: scale(12),
    backgroundColor: elevation.inset.fill,
    borderWidth: 1,
    borderColor: colors.dark.border,
  },
  tileValue: { color: WHITE, fontSize: fontScale(16), fontWeight: '600' },
  tileLabel: { color: MUTED, fontSize: fontScale(10) },
  levelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: scale(6) },
  levelText: { color: WHITE, fontSize: fontScale(13), fontWeight: '600' },
  actions: { flexDirection: 'row', gap: scale(10) },
  buttonSlot: { flex: 1 },
  button: { minHeight: 48, borderRadius: scale(14), alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: uiPalette.white, fontSize: fontScale(15), fontWeight: '600' },
  secondary: { borderWidth: 1, borderColor: colors.dark.border, backgroundColor: elevation.inset.fill },
  secondaryText: { color: WHITE, fontSize: fontScale(15), fontWeight: '600' },
});
