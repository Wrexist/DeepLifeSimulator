/**
 * LockedAppSheet - what a locked app says when it is tapped (audit/S3.md §L2).
 *
 * It used to be a plain text alert, and players still did not know how to
 * reach the Dark Web (tester, 2026-10-11). This is a sheet built to be read at
 * a glance: the app's own icon behind a padlock, then "Any ONE of these unlocks
 * it" as rows - one per route `unlockTier` honours, each with a live progress
 * bar - with the closest route marked, and the active chapter's next goals.
 *
 * The routes and numbers come from `unlockGuide`, the same inputs that open
 * the app, so the sheet can never promise something the game does not honour.
 *
 * Built on the primitives (Stage 7 wave D): a bottom `Sheet`; the hero is the
 * app icon at 72 pt on a quiet `Glow` in the app's identity hue (`lockedAppHue`:
 * `appStageHue` for a system app, the brand tint or the one accent for a
 * branded app), padlock badge kept; the routes are `DepthCard` rows, the
 * CLOSEST on e2 with an `accent.brand` bar and the others muted; "Got it" is a
 * secondary `Button`, and the closest route gets a plain "Show me" when the
 * game has a place for it (`routeDestination`).
 */
import React, { useMemo, useRef } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { BookOpen, CalendarClock, Circle, Lock, Monitor, TrendingUp } from 'lucide-react-native';
import type { UnlockGuide } from '@/lib/progress/featureUnlocks';
import { APP_IDENTITY, appStageHue, type AppIdentityId } from '@/lib/config/appIdentity';
import { accent, colors, uiPalette } from '@/lib/config/theme';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import ProgressBar from '@/components/ui/ProgressBar';
import Glow from '@/components/stage/Glow';

/** The hero icon, in pt (S3 §L2). */
export const HERO_ICON = scale(72);
const HERO_RADIUS = HERO_ICON * 0.225;
const HERO_POOL = HERO_ICON * 2.4;

const MUTED = colors.dark.textMuted;

export interface LockedAppInfo {
  name: string;
  icon?: ImageSourcePropType;
  /** Fallback glyph when the app has no icon image. */
  Glyph?: React.ComponentType<{ size?: number; color?: string }>;
  /** The hero pool's hue (`lockedAppHue`). Default the one accent. */
  hue?: string;
  /** A chapter / wealth / weeks gate. */
  guide?: UnlockGuide | null;
  /** The phone-launcher preview of a computer-only app. */
  needsComputer?: boolean;
}

interface Props {
  app: LockedAppInfo | null;
  onClose: () => void;
  /** Opens Life → Market (only offered for `needsComputer`). */
  onGoToMarket?: () => void;
  /** Opens the place a route is worked on (`routeDestination`). */
  onShowRoute?: (pathname: RouteDestination) => void;
}

/**
 * The hue of a locked app's hero pool. A SYSTEM app shows its identity hue
 * (the stage pool is one of the three places it may appear, S3 §1.1); a
 * branded app shows its catalogue brand tint when it has one, else the one
 * global accent.
 */
export function lockedAppHue(id: string, tint?: string): string {
  if (id in APP_IDENTITY) {
    const key = id as AppIdentityId;
    if (APP_IDENTITY[key].kind === 'system') return appStageHue(key);
  }
  return tint ?? accent.brand;
}

export type RouteDestination = '/(tabs)/home' | '/(tabs)/work';

/**
 * Where a route is worked on, by its index in `unlockGuide().routes`:
 * 0 the chapter (its goals are on Home → Your Progress), 1 net worth (earned
 * at Work). Route 2, "play N weeks", has no place to go: it is the Next Week
 * button itself, so it gets no "Show me".
 */
export function routeDestination(index: number): RouteDestination | null {
  if (index === 0) return '/(tabs)/home';
  if (index === 1) return '/(tabs)/work';
  return null;
}

const ROUTE_ICONS = [BookOpen, TrendingUp, CalendarClock];

export default function LockedAppSheet({ app, onClose, onGoToMarket, onShowRoute }: Props) {
  // The Sheet keeps painting its last open content while its exit plays; the
  // hero and footer need the app that was open, not null.
  const last = useRef<LockedAppInfo | null>(app);
  if (app) last.current = app;
  const shown = app ?? last.current;

  // The route the player is closest to finishing - the one worth chasing.
  const closest = useMemo(() => {
    const routes = shown?.guide?.routes ?? [];
    let best = -1;
    let bestP = -1;
    routes.forEach((r, i) => { if (r.progress > bestP) { bestP = r.progress; best = i; } });
    return best;
  }, [shown]);

  if (!shown) return null;
  const Glyph = shown.Glyph;
  const hue = shown.hue ?? accent.brand;

  const hero = (
    <View style={styles.heroBox} testID="locked-app-hero">
      <Glow
        testID="locked-app-hero-glow"
        size={HERO_POOL}
        hue={hue}
        intensity="quiet"
        style={styles.heroPool}
      />
      <View style={styles.iconWrap}>
        {shown.icon ? (
          <Image testID="locked-app-hero-icon" source={shown.icon} style={styles.icon} resizeMode="cover" accessible={false} />
        ) : Glyph ? (
          <View testID="locked-app-hero-icon" style={[styles.icon, styles.iconFallback]}>
            <Glyph size={HERO_ICON * 0.5} color={uiPalette.secondary} />
          </View>
        ) : null}
        <View style={styles.lockBadge}>
          <Lock size={scale(16)} color={uiPalette.navy} />
        </View>
      </View>
    </View>
  );

  return (
    <Sheet
      visible={!!app}
      onClose={onClose}
      variant="bottom"
      surface="dark"
      hero={hero}
      testID="locked-app-sheet"
      footer={<Button label="Got it" emphasis="secondary" onPress={onClose} fullWidth />}
    >
      <View style={styles.body}>
        <Text style={styles.eyebrow}>LOCKED</Text>
        <Text style={styles.title} accessibilityRole="header">{shown.name}</Text>

        {shown.needsComputer ? (
          <>
            <Text style={styles.lead}>This is a desktop app. Get a computer and it appears in your Apps.</Text>
            <DepthCard level="e2" padding="compact" style={styles.route}>
              <View style={styles.routeRow}>
                <Monitor size={scale(18)} color={accent.brand} />
                <View style={styles.routeBody}>
                  <Text style={styles.routeLabel}>Buy a Computer</Text>
                  <Text style={styles.routeDetail}>Life → Market · about $5,000</Text>
                </View>
              </View>
            </DepthCard>
            {onGoToMarket ? (
              <Button label="Go to Market" emphasis="primary" onPress={onGoToMarket} fullWidth style={styles.cta} />
            ) : null}
          </>
        ) : shown.guide ? (
          <>
            <Text style={styles.lead}>Any ONE of these unlocks it:</Text>
            {shown.guide.routes.map((r, i) => {
              const Icon = ROUTE_ICONS[i] ?? BookOpen;
              const best = i === closest;
              const pct = Math.round(r.progress * 100);
              const destination = best && onShowRoute ? routeDestination(i) : null;
              return (
                <DepthCard
                  key={r.label}
                  level={best ? 'e2' : 'e1'}
                  padding="compact"
                  style={styles.route}
                  testID={best ? 'locked-route-closest' : `locked-route-${i}`}
                >
                  <View
                    style={styles.routeRow}
                    accessible
                    accessibilityLabel={`${r.label}. ${r.detail}. ${pct} percent there${best ? ', closest' : ''}`}
                  >
                    <Icon size={scale(18)} color={best ? accent.brand : MUTED} />
                    <View style={styles.routeBody}>
                      <View style={styles.routeTop}>
                        <Text style={styles.routeLabel} numberOfLines={2}>{r.label}</Text>
                        {best ? <Text style={styles.closest}>CLOSEST</Text> : null}
                      </View>
                      <Text style={styles.routeDetail}>{r.detail}</Text>
                      <ProgressBar value={r.progress} color={best ? accent.brand : MUTED} label={r.label} style={styles.bar} />
                    </View>
                  </View>
                  {destination ? (
                    <Button
                      label="Show me"
                      emphasis="plain"
                      onPress={() => onShowRoute?.(destination)}
                      accessibilityHint={destination === '/(tabs)/home' ? 'Opens your chapter goals on Home' : 'Opens the Work tab'}
                      style={styles.showMe}
                    />
                  ) : null}
                </DepthCard>
              );
            })}
            {shown.guide.nextGoals.length > 0 ? (
              <View style={styles.goals}>
                <Text style={styles.goalsTitle}>Your next chapter goals</Text>
                {shown.guide.nextGoals.slice(0, 4).map((g) => (
                  <View key={g} style={styles.goalRow}>
                    {/* Every goal listed here is UNFINISHED (nextGoals filters
                        completed ones out), so a green check read as done
                        (VIS-10). A hollow circle is a to-do. */}
                    <Circle size={scale(13)} color={uiPalette.secondary} />
                    <Text style={styles.goalText} numberOfLines={2}>{g}</Text>
                  </View>
                ))}
                <Text style={styles.goalsHint}>Track them on Home → Your Progress.</Text>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={styles.lead}>Not available yet.</Text>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heroBox: {
    width: '100%',
    height: HERO_ICON + responsiveSpacing.xl * 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroPool: { position: 'absolute', top: (HERO_ICON + responsiveSpacing.xl * 2 - HERO_POOL) / 2 },
  iconWrap: { width: HERO_ICON, height: HERO_ICON },
  icon: { width: '100%', height: '100%', borderRadius: HERO_RADIUS },
  iconFallback: { backgroundColor: uiPalette.surface, alignItems: 'center', justifyContent: 'center' },
  lockBadge: {
    position: 'absolute',
    right: -scale(6),
    bottom: -scale(6),
    width: scale(30),
    height: scale(30),
    borderRadius: scale(15),
    backgroundColor: uiPalette.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: uiPalette.navy,
  },
  body: { alignItems: 'center', gap: responsiveSpacing.sm },
  eyebrow: { fontSize: fontScale(11), letterSpacing: 2, fontWeight: '600', color: accent.brandText },
  title: { fontSize: fontScale(24), fontWeight: '600', color: uiPalette.paper, textAlign: 'center' },
  lead: { fontSize: fontScale(14), color: uiPalette.muted, textAlign: 'center', marginBottom: scale(2) },
  route: { alignSelf: 'stretch' },
  routeRow: { flexDirection: 'row', gap: scale(12) },
  routeBody: { flex: 1, gap: scale(4) },
  routeTop: { flexDirection: 'row', alignItems: 'center', gap: scale(8) },
  routeLabel: { flex: 1, fontSize: fontScale(14), fontWeight: '600', color: uiPalette.paper },
  closest: { fontSize: fontScale(9), fontWeight: '600', letterSpacing: 1, color: accent.brandText },
  routeDetail: { fontSize: fontScale(12), color: uiPalette.muted },
  bar: { marginTop: scale(2) },
  showMe: { alignSelf: 'flex-end', marginTop: responsiveSpacing.xs },
  goals: { alignSelf: 'stretch', gap: scale(6), marginTop: scale(4) },
  goalsTitle: { fontSize: fontScale(12), fontWeight: '600', color: uiPalette.secondary, letterSpacing: 0.5 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: scale(8) },
  goalText: { flex: 1, fontSize: fontScale(13), color: uiPalette.paper },
  goalsHint: { fontSize: fontScale(11), color: uiPalette.muted },
  cta: { marginTop: scale(4) },
});
