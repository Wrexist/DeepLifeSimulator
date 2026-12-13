/**
 * AchievementToast - the quiet tier of the achievement moment (immersive
 * Stage 8, S2 M8).
 *
 * A glass toast (`glassOpaque.toast` + the e3 border and shadow: it floats
 * over content and this build draws no blur) with a 48 pt thumb of the
 * achievement's OWN art. The thumb starts as the art's silhouette (the same
 * shape the locked trophy tile showed) and the colour comes up over
 * `duration.reveal`. Reduce Motion: lit at once. Rarity is the only hue, and
 * only as the small glow behind the thumb (SYSTEM 3.2: rarity is glow
 * identity). The eight per-category hues and the gradient are gone.
 *
 * A level-up has no art and keeps a neutral glyph. The `reward > 0` gate for
 * achievements lives in `utils/achievementToast.ts` and is unchanged.
 *
 * Feedback once per toast: a level-up gets a `success` haptic; an EPIC
 * achievement fires `cue('levelUp')` (haptic plus its sound); a common or
 * rare achievement adds none, because the claim already fired one.
 *
 * `AchievementToastCard` is the card alone, so a surface that sits inside a
 * presented RN Modal (the trophy cabinet) can show the same toast in its own
 * layer: the root-mounted toast below is drawn under any presented Modal.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MotiView } from '@/components/anim/MotiStub';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gem, TrendingUp, Trophy } from 'lucide-react-native';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { setAchievementToastRef } from '@/utils/achievementToast';
import { announceTransient } from '@/utils/accessibility';
import { scale } from '@/utils/scaling';
import { colors, elevation, glassOpaque, radius, elevationStyle } from '@/lib/config/theme';
import { kicker, rhythm, tier3, tier4 } from '@/lib/config/hierarchy';
import { duration, easing } from '@/lib/config/motion';
import { achievementArtwork } from '@/lib/config/achievementArtwork';
import { RARITY_GLOW, type AchievementRarity } from '@/lib/profile/profileHall';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import Glow from '@/components/stage/Glow';
import { cue } from '@/utils/cue';

export interface AchievementData {
  title: string;
  category: string;
  reward: number;
  /** Banner wording. 'levelup' swaps the eyebrow and glyph. */
  kind?: 'achievement' | 'levelup';
  /** Optional second line, e.g. "Pickpocketing reached level 4". */
  detail?: string;
  /** The achievement id, so its own art can be looked up (`achievementArtwork`). */
  id?: string;
  /** The art itself, when the caller already resolved it (the catalogue `icon` fallback). */
  art?: ImageSourcePropType;
  /** Rarity: the hue of the glow behind the thumb. Default `common`. */
  rarity?: AchievementRarity;
}

/** The thumb's side, in pt before scaling. */
export const TOAST_THUMB = 48;
/** How long a toast stays up. */
export const TOAST_VISIBLE_MS = 3000;
/** The silhouette's fill: the raised surface, as in `MomentSheet`. */
export const TOAST_SILHOUETTE = colors.dark.surfaceElevated;

let trigger: ((data: AchievementData) => void) | null = null;

export const showAchievementToast = (title: string, category: string = 'general', reward: number = 1) => {
  trigger?.({ title, category, reward });
};

/**
 * The MEDIUM celebration tier: a level-up.
 *
 * Skill and criminal level-ups used to be string-concatenated onto the end of
 * an ordinary toast message (" Pickpocketing lv.4.") - the same visual weight
 * as "you earned $40", for a progression milestone the player worked toward.
 * This gives them the branded banner without escalating to the full-screen
 * treatment prestige and promotions get.
 */
export const showLevelUpToast = (title: string, detail?: string, category: string = 'work') => {
  // No gems: a level-up grants none (the live path, utils/achievementToast,
  // already sends 0). This copy said 1 and would have drawn a "+1" gem chip.
  trigger?.({ title, category, reward: 0, kind: 'levelup', detail });
};

/** The art a toast shows: the passed source, else the catalogue art by id. Level-ups have none. */
export function toastArtFor(data: AchievementData): ImageSourcePropType | undefined {
  if (data.kind === 'levelup') return undefined;
  if (data.art) return data.art;
  return data.id ? achievementArtwork[data.id] || undefined : undefined;
}

/** The thumb: the art as its silhouette, lighting to colour; or a neutral glyph. */
function ToastThumb({ data }: { data: AchievementData }) {
  const reduced = useReducedMotion();
  const art = toastArtFor(data);
  const size = scale(TOAST_THUMB);
  // 1 = the dark shape over the art, 0 = lit.
  const veil = useRef(new Animated.Value(art && !reduced ? 1 : 0)).current;

  useEffect(() => {
    veil.stopAnimation();
    if (!art || reduced) {
      veil.setValue(0);
      return;
    }
    veil.setValue(1);
    Animated.timing(veil, {
      toValue: 0,
      duration: duration.reveal,
      easing: easing.emphasized,
      useNativeDriver: true,
    }).start();
  }, [art, reduced, veil]);

  const hue = RARITY_GLOW[data.rarity ?? 'common'];
  return (
    <View style={[styles.thumbWrap, { width: size, height: size }]}>
      {art ? (
        <Glow
          size={size * 1.5}
          hue={hue}
          intensity="quiet"
          style={{ position: 'absolute', left: -size * 0.25, top: -size * 0.25 }}
          testID="achievement-toast-glow"
        />
      ) : null}
      <View style={[styles.thumb, { width: size, height: size }]}>
        {art ? (
          <>
            <Image
              testID="achievement-toast-art"
              source={art}
              resizeMode="contain"
              fadeDuration={0}
              accessible={false}
              style={styles.thumbArt}
            />
            <Animated.Image
              testID="achievement-toast-silhouette"
              source={art}
              resizeMode="contain"
              fadeDuration={0}
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.thumbArt, styles.veil, { tintColor: TOAST_SILHOUETTE, opacity: veil }]}
            />
          </>
        ) : data.kind === 'levelup' ? (
          <TrendingUp testID="achievement-toast-glyph" size={scale(22)} color={colors.dark.textSecondary} />
        ) : (
          <Trophy testID="achievement-toast-glyph" size={scale(22)} color={colors.dark.textSecondary} />
        )}
      </View>
    </View>
  );
}

/**
 * The toast card, unpositioned. Fires its feedback and its announcement once
 * per mount, so key it per toast.
 */
export function AchievementToastCard({
  data,
  style,
  testID = 'achievement-toast',
}: {
  data: AchievementData;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const fire = useCue();
  const isLevelUp = data.kind === 'levelup';
  // Once per mount: `fire` changes identity when Reduce Motion resolves, and
  // a second haptic for the same toast would read as a second event.
  const fed = useRef(false);
  useEffect(() => {
    if (fed.current) return;
    fed.current = true;
    if (!isLevelUp && data.rarity === 'epic') {
      fire('levelUp');
    } else {
      // Level-ups and common / rare achievements: one success haptic, here.
      // The claim handler used to fire it, but it lives in the action module,
      // which stays cue-free (Immersive 2, IM1-03), so the toast's arrival is
      // the one beat.
      cue('success');
    }
    // The toast auto-hides and has no focusable content, so a VoiceOver
    // player never heard it. Speak it as it appears.
    announceTransient(
      `${isLevelUp ? 'Level up' : 'Achievement unlocked'}: ${data.title}.${
        data.detail ? ` ${data.detail}.` : ''
      }${data.reward > 0 ? ` Plus ${data.reward} gems.` : ''}`,
    );
  }, [fire, isLevelUp, data]);

  return (
    <View style={[styles.card, style]} testID={testID}>
      <ToastThumb data={data} />
      <View style={styles.textContainer}>
        <Text style={styles.label}>{isLevelUp ? 'Level up' : 'Achievement unlocked'}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {data.title}
        </Text>
        {data.detail ? (
          <Text style={styles.detail} numberOfLines={2}>
            {data.detail}
          </Text>
        ) : null}
        {/* Only a real gem reward: a level-up carries none (reward 0), and
            drew a "+0" gem chip on every skill level-up. */}
        {data.reward > 0 ? (
          <View style={styles.rewardRow}>
            <Gem size={scale(14)} color={colors.dark.textSecondary} />
            <Text style={styles.rewardText}>+{data.reward} gems</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function AchievementToast() {
  // CRITICAL: read through the selector channel directly rather than `useGame()`
  // so this stays a single hook call, which is safer during provider
  // initialization. If the context isn't ready the hook throws and the
  // ErrorBoundary catches it - we can't try/catch, hooks must be unconditional.
  //
  // M4: this component's ONLY use of game state is the readiness null-check
  // below, so it selects exactly that boolean. `useGameState()` here subscribed
  // a root-mounted toast to every mutation in the game.
  const isGameStateReady = useGameSelector((s) => !!s?.settings);
  const insets = useSafeAreaInsets();
  // QUEUED, not replaced. `setAchievement(data)` used to overwrite in place, so
  // two achievements unlocking in the same week-tick showed only the second -
  // the first was silently lost.
  const [queue, setQueue] = useState<AchievementData[]>([]);
  const achievement = queue[0] ?? null;
  const [isVisible, setIsVisible] = useState(false);
  // Keys each toast's card so its feedback fires once per toast.
  const [shownCount, setShownCount] = useState(0);
  const enqueue = useCallback((data: AchievementData) => {
    setQueue((prev) => (prev.length >= 5 ? prev : [...prev, data]));
  }, []);

  // Set up the ref for external access
  useEffect(() => {
    setAchievementToastRef({ show: enqueue });
  }, [enqueue]);

  useEffect(() => {
    trigger = enqueue;
    // P2-1: clear the module-level trigger on unmount so a fired toast from
    // an old mount doesn't end up calling setState on this component after
    // navigation has unmounted it ("Can't perform a React state update on
    // an unmounted component" warning).
    return () => { trigger = null; };
  }, [enqueue]);

  // Show the head of the queue, then pop it so the next one follows.
  useEffect(() => {
    if (!achievement || isVisible) return;
    setIsVisible(true);
    setShownCount((n) => n + 1);
  }, [achievement, isVisible]);

  useEffect(() => {
    if (isVisible && achievement) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        setTimeout(() => {
          setQueue((prev) => prev.slice(1));
        }, 300);
      }, TOAST_VISIBLE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isVisible, achievement]);

  if (!achievement || !isVisible) return null;

  // Add null check for gameState - return null if not ready yet
  if (!isGameStateReady) return null;

  return (
    <MotiView
      from={{ opacity: 0, translateY: -16 }}
      animate={{ opacity: 1, translateY: 0 }}
      exit={{ opacity: 0, translateY: -16 }}
      transition={{ type: 'timing', duration: duration.reveal }}
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[styles.container, { top: insets.top + scale(56) }]}
    >
      <AchievementToastCard key={shownCount} data={achievement} />
    </MotiView>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: scale(16),
    right: scale(16),
    zIndex: Z_INDEX.TOAST,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
    padding: scale(12),
    borderRadius: radius.card,
    backgroundColor: glassOpaque.toast,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: elevation.e3.border ?? colors.dark.border,
    ...elevationStyle('e3'),
  },
  thumbWrap: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  thumb: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: elevation.inset.fill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: elevation.inset.border ?? colors.dark.border,
    overflow: 'hidden',
  },
  thumbArt: { width: '100%', height: '100%' },
  veil: { position: 'absolute', top: 0, left: 0 },
  textContainer: { flex: 1, gap: rhythm.micro },
  label: { ...kicker, color: colors.dark.textMuted },
  title: { ...tier3, fontWeight: '600', color: colors.dark.text },
  detail: { ...tier4, color: colors.dark.textSecondary },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: rhythm.micro },
  rewardText: { ...tier4, color: colors.dark.textSecondary },
});
