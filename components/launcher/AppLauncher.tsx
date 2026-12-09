import MotionPressable from '@/components/ui/MotionPressable';
import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius ,
  responsivePadding,
  responsiveFontSize,
  responsiveSpacing,
  responsiveBorderRadius,
  responsiveIconSize,
  scale,
  getTabBarSafePadding,
} from '@/utils/scaling';
import { uiPalette, accent } from '@/lib/config/theme';
/**
 * AppLauncher - the ONE app grid + fullscreen sub-app host.
 *
 * `app/(tabs)/computer.tsx` and `app/(tabs)/mobile.tsx` were ~95% the same
 * screen: two catalogs, two lookup maps, two 200-line stylesheets, drifting
 * apart (different Bank gradients, a `paw`/`pet` id fork). Both are now thin
 * wrappers around this component - they keep only what genuinely differs:
 * device-ownership checks and their route redirects.
 *
 * Tile design deliberately carries LESS than it used to: the real app icon on
 * a neutral glass surface, the name, the lock/claim badges - no per-app
 * gradient and no two-line marketing description. Nineteen equally-shouty
 * tiles were ~3.5 screens of scrolling where nothing stood out; the icon and
 * name are what a launcher needs (ask any phone home screen).
 *
 * PROGRESSIVE DISCLOSURE, collapsed: a locked app used to sit inline, dimmed
 * to 0.45 - for a new player most of the grid was a wall of unusable cards.
 * Unlocked apps now render first and the locked ones fold into one
 * "Locked (N)" row per section that expands on tap. The teaching value stays
 * (every locked tile still shows its requirement); the wall goes.
 */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
  Image,
} from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { ChevronDown, ChevronUp, LayoutGrid, Lock, Smartphone } from 'lucide-react-native';

import { shallowEqual, useGameSelector, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { useTranslation } from '@/hooks/useTranslation';
import { useFeedback } from '@/utils/feedbackSystem';
import {
  isFeatureUnlocked,
  isFeatureUnlockedAtTier,
  unlockGuide,
  unlockRequirement,
  unlockRequirementAtTier,
  unlockShortLabel,
  unlockTier,
  type UnlockGuide,
} from '@/lib/progress/featureUnlocks';
import LockedAppSheet, { type LockedAppInfo } from './LockedAppSheet';
import { useRouter } from 'expo-router';
import { getAppBadgeCounts } from '@/lib/notifications/appBadges';
import { trackFeatureUse } from '@/lib/analytics/featureAdoption';
import { featureForAppId } from '@/lib/analytics/featureRoutes';
import { gameAlert } from '@/utils/gameAlert';
import { setFullscreenApp } from '@/utils/fullscreenAppStore';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';

import SegmentedControl from '@/components/ui/SegmentedControl';
import { getAppIconAsset, getAppIconFallbackTint } from '@/components/ui/appIconAssets';
import ScreenHeader from '@/components/ui/ScreenHeader';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import { ClaimableBadge } from '@/components/ClaimableBadge';
import { APP_CATALOG, appsForHost, resolveAppComponent, type LauncherApp, type LauncherHost } from './appCatalog';



interface AppLauncherProps {
  host: LauncherHost;
  /** App id to open straight away - see the Apps tab's `?app=` deep link. */
  initialApp?: string;
  onInitialAppConsumed?: () => void;
}

/** A catalog entry decorated with this save's lock state. */
type DecoratedApp = LauncherApp & {
  locked: boolean;
  lockReason: string;
  /** Two-word tag on the tile's lock pill ("Chapter 5", "Needs PC"). */
  lockShort?: string;
  /** Routes + progress for the locked-app sheet. */
  guide?: UnlockGuide | null;
  /** Phone-launcher preview of a computer-only app. */
  needsComputer?: boolean;
};

/**
 * Computer-only apps shown on the PHONE launcher as a preview. Without this a
 * player who had not bought a computer never saw that the Dark Web, Crypto,
 * Streaming and the rest exist at all (tester, 2026-10-11).
 */
const NEEDS_COMPUTER = 'Needs a Computer';

export default function AppLauncher({ host, initialApp, onInitialAppConsumed }: AppLauncherProps) {
  const { t } = useTranslation();
  const { width: screenWidth, fontScale: textScale } = useWindowDimensions();
  const [category, setCategory] = useState<'all' | 'phone' | 'computer'>('all');
  // PERF-4: this used to take the WHOLE state, and it stays mounted while a
  // full-screen app is open - so every trade, swipe and live-stream tick
  // re-rendered it and re-decorated every tile (twice over through
  // `unlockGuide`, which scores the active chapter). It reads three things:
  // the unlock tier (a number - lock state is a function of it alone), the
  // badge counts, and dark mode. Everything else is read at the moment of use.
  const getState = useGameStateGetter();
  const tier = useGameSelector(unlockTier);
  const darkMode = useGameSelector((s) => !!s.settings?.darkMode);
  const appBadges = useGameSelector(getAppBadgeCounts, shallowEqual);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{ addListener: (e: string, cb: () => void) => () => void }>();
  const { buttonPress } = useFeedback();
  const [activeApp, setActiveApp] = useState<string | null>(null);
  // The locked app whose how-to-unlock sheet is open.
  const [lockedApp, setLockedApp] = useState<LockedAppInfo | null>(null);
  const router = useRouter();
  // Which sections have their locked shelf expanded (progressive disclosure).
  const [expandedLocked, setExpandedLocked] = useState<Record<string, boolean>>({});

  // Deep link: another screen asked for a specific app (e.g. the Family tab's
  // "Open the dating app"). Open it, then tell the parent to clear the param -
  // otherwise returning to this tab would re-open the app forever.
  useEffect(() => {
    if (!initialApp) return;
    const requested = appsForHost(host).find(app => app.id === initialApp);
    const state = getState();
    if (requested && isFeatureUnlocked(state, `app:${initialApp}`)) {
      setActiveApp(initialApp);
    } else if (requested) {
      gameAlert(requested.name, unlockRequirement(state, `app:${initialApp}`));
    }
    onInitialAppConsumed?.();
  }, [initialApp, onInitialAppConsumed, getState, host]);

  // Run sub-apps full-screen (hide the game TopStatsBar + floating tab bar) so
  // they don't feel sandwiched between the game chrome. Reset on unmount so the
  // chrome always returns even if the app is left abruptly. Scoped to tab
  // focus: with freezeOnBlur both tab screens stay mounted, so a blurred tab
  // must not clobber the focused tab's full-screen claim.
  const isFocused = useIsFocused();
  useEffect(() => {
    setFullscreenApp(isFocused && !!activeApp);
    return () => setFullscreenApp(false);
  }, [isFocused, activeApp]);

  // Feature adoption. The launcher grid is the one place every in-game app is
  // opened from, so mapping the id here measures all of them identically -
  // rather than twenty screens each remembering to call it. `featureForAppId`
  // returns null for unmeasured ids, and `trackFeatureUse` is a no-op unless
  // telemetry is enabled and consented.
  //
  // `weeksLived` is read at the moment the app opens, so it is NOT a
  // dependency: depending on it would re-run the effect on every week advance
  // and re-record adoption for an app the player has not reopened.
  useEffect(() => {
    const feature = featureForAppId(activeApp);
    if (feature) trackFeatureUse(feature, getState()?.weeksLived ?? 0);
  }, [activeApp, getState]);

  // Stable close handler, passed into every hosted app. `buttonPress` already
  // pairs the light haptic with the click sound, so it is the whole feedback.
  const handleCloseApp = useCallback(() => {
    buttonPress();
    setActiveApp(null);
  }, [buttonPress]);

  // Android hardware back must exit the SUB-APP, not the tab stack. While an
  // app is open the chrome is hidden, so the app's own back chevron was the
  // only way out and the system gesture popped the navigator instead - dumping
  // the player on Home while `activeApp` stayed set. Returning true consumes
  // the press only while an app is open.
  useHardwareBack(
    useCallback(() => {
      if (!activeApp) return false;
      handleCloseApp();
      return true;
    }, [activeApp, handleCloseApp])
  );

  // Reset to the grid when this launcher's tab is pressed again.
  useEffect(() => {
    const unsubscribe = navigation.addListener('tabPress', () => {
      setActiveApp(null);
    });
    return unsubscribe;
  }, [navigation]);

  /**
   * Sections with per-save lock state. On the computer host both halves render
   * as labelled sections - NOT a segmented toggle: buying a computer must not
   * move Bank and Stocks behind an extra tap (the retired toggle did exactly
   * that). Phone comes first because those are the everyday apps.
   */
  const appSections = useMemo(() => {
    const decorate = (apps: LauncherApp[]): DecoratedApp[] =>
      apps.map((app) => {
        const locked = !isFeatureUnlockedAtTier(tier, `app:${app.id}`);
        return {
          ...app,
          locked,
          lockReason: unlockRequirementAtTier(tier, `app:${app.id}`),
          // The routes + live progress in `unlockGuide` are built when the
          // locked tile is TAPPED (see renderTile), not for every tile on every
          // render; the tag on the tile depends only on the feature.
          lockShort: locked ? unlockShortLabel(`app:${app.id}`) : undefined,
        };
      });
    const hosted = appsForHost(host);
    const sections =
      host === 'computer'
        ? [
            { key: 'phone', title: 'Phone', apps: decorate(hosted.filter((a) => a.section === 'phone')) },
            { key: 'computer', title: 'Computer', apps: decorate(hosted.filter((a) => a.section === 'computer')) },
          ]
        : // The phone launcher is the phone grid plus a preview of what a
          // computer adds - see NEEDS_COMPUTER.
          [
            { key: 'phone', title: '', apps: decorate(hosted) },
            {
              key: 'computer',
              title: 'Computer apps',
              apps: APP_CATALOG.filter((a) => !a.onPhone).map((app) => ({
                ...app,
                locked: true,
                lockReason: NEEDS_COMPUTER,
                lockShort: 'Needs PC',
                needsComputer: true,
              })),
            },
          ];
    return sections.filter((section) => section.apps.length > 0);
  }, [tier, host]);

  if (activeApp) {
    const AppComponent = resolveAppComponent(activeApp, host);
    // P2-15: a stale/unknown activeApp id would render `undefined` - an
    // "Element type is invalid" hard crash. Reset to the grid instead.
    if (!AppComponent) {
      setActiveApp(null);
      return null;
    }
    // Full-screen host: the game chrome is hidden while an app is open, so the
    // host supplies the top safe-area inset (notch) the TopStatsBar used to.
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: darkMode ? uiPalette.navy : uiPalette.paper }}>
        {/* One boundary for all 19 apps. Seven of them shipped without their
            own, so a throw in any of those took the whole Apps tab down with
            it; the ones that still wrap themselves simply nest, and the
            innermost boundary wins. */}
        <ErrorBoundary>
          <AppComponent onBack={handleCloseApp} />
        </ErrorBoundary>
      </View>
    );
  }

  // Responsive columns: the desktop grid is denser (3 phone / 4 tablet), the
  // phone grid roomier (2 / 3) - unchanged from the pre-merge screens.
  const columns = textScale > 1.3 ? (screenWidth >= 768 ? 3 : 2) : screenWidth >= 768 ? 4 : 3;
  const cardGap = responsiveSpacing.sm;
  const cardWidth = (screenWidth - responsivePadding.horizontal * 2 - cardGap * (columns - 1)) / columns;

  const renderTile = (app: DecoratedApp) => {
    const IconGlyph = app.icon;
    const iconAsset = getAppIconAsset(app.id);
    // A catalog tint (a brand colour) wins; otherwise the stopgap tile colour
    // for apps still waiting on painted art (VIS2-20).
    const fallbackTint = app.tint ?? getAppIconFallbackTint(app.id);
    const name = app.nameKey ? t(app.nameKey) || app.name : app.name;
    return (
      <MotionPressable
        key={app.id}
        style={[styles.appCard, { width: cardWidth }]}
        onPress={() => {
          buttonPress();
          if (app.locked) {
            // Tapping a locked app explains itself rather than doing nothing -
            // a dead tap reads as a bug, not a gate.
            setLockedApp({
              name,
              icon: iconAsset ?? undefined,
              Glyph: app.icon,
              guide: app.needsComputer ? app.guide : unlockGuide(getState(), `app:${app.id}`),
              needsComputer: app.needsComputer,
            });
            return;
          }
          setActiveApp(app.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={app.locked ? `${name}, locked` : `Open ${name}`}
        accessibilityHint={app.locked ? app.lockReason || 'Not available yet' : `Launch the ${name} app`}
      >
        <View style={[styles.appCardInner, darkMode && styles.appCardInnerDark]}>
          <View style={styles.appIconContainer}>
            {/* Padlock badge - reads as locked before the card is tapped. */}
            {app.locked && (
              <View style={styles.appLockBadge}>
                <Lock size={scale(12)} color={uiPalette.white} />
              </View>
            )}
            {/* Locked icons are dimmed so the open apps stand out; the
                badge above stays at full strength as the one lock signal
                (VIS-23). */}
            <View style={app.locked ? styles.appIconLocked : null}>
            {iconAsset ? (
              // The real app icon (full-bleed PNG) - the tile surface itself
              // stays neutral so the icon is the only voice on the card.
              <Image
                source={iconAsset}
                style={styles.appIconImage}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
            ) : (
              // No PNG yet: the Lucide glyph on a brand-tinted tile when the
              // app declares one (appCatalog.tint), else the neutral chip.
              <View
                testID={`app-icon-fallback-${app.id}`}
                style={[
                  styles.appIconFallback,
                  darkMode && styles.appIconFallbackDark,
                  fallbackTint ? { backgroundColor: fallbackTint, borderColor: fallbackTint } : null,
                ]}
              >
                <IconGlyph
                  size={responsiveIconSize.lg}
                  color={fallbackTint ? uiPalette.white : darkMode ? uiPalette.secondary : uiPalette.lightSecondary}
                />
              </View>
            )}
            </View>
          </View>
          <Text style={[styles.appName, darkMode && styles.appNameDark]} numberOfLines={2}>
            {name}
          </Text>
          {/* ONE short pill, sized to fit the tile. Two lines of requirement
              text overflowed the card (tester, 2026-10-11); the full
              explanation lives in the sheet a tap opens. */}
          {/* No padlock here: the badge on the icon already says "locked",
              and two amber padlocks per tile made the shelf a wall of amber
              (VIS-23). The pill only says what unlocks it, in a neutral tone. */}
          {app.locked && !!(app.lockShort || app.lockReason) && (
            <View style={[styles.lockPill, darkMode && styles.lockPillDark]}>
              <Text style={[styles.lockPillText, darkMode && styles.lockPillTextDark]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {app.lockShort || app.lockReason}
              </Text>
            </View>
          )}
        </View>
        <ClaimableBadge count={appBadges[app.id] ?? 0} />
      </MotionPressable>
    );
  };

  const header =
    host === 'computer'
      ? {
          title: t('tabs.apps') || 'Apps',
          subtitle: 'Your phone and desktop software',
          icon: <LayoutGrid size={scale(18)} color={accent.muted} />,
        }
      : {
          title: 'Apps',
          subtitle: 'Your digital world, one tap away',
          icon: <Smartphone size={scale(18)} color={accent.muted} />,
        };

  return (
    <View style={[styles.container, darkMode && styles.containerDark]}>
      {/* VIS-8: neutral header icon, like Life - no per-tab colour. */}
      <ScreenHeader title={header.title} subtitle={header.subtitle} icon={header.icon} />
      {host === 'computer' && <SegmentedControl style={{ marginHorizontal: responsivePadding.horizontal, marginBottom: layoutSpace.compact }} segments={[{ key: 'all', label: 'All apps' }, { key: 'phone', label: 'Phone' }, { key: 'computer', label: 'Computer' }]} value={category} onChange={setCategory} />}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
        showsVerticalScrollIndicator={true}
      >
        {/* Macro economy strip - visible where the money apps live; null in normal times. */}
        <EconomyEventBanner context="generic" />
        {appSections.filter(section => category === 'all' || section.key === category).map((section) => {
          const unlocked = section.apps.filter((app) => !app.locked);
          const locked = section.apps.filter((app) => app.locked);
          // Open by default. Folded away, nobody found out what the Dark Web
          // needs - the shelf was there and never opened (tester, 2026-10-11).
          const expanded = expandedLocked[section.key] ?? true;
          const ExpandChevron = expanded ? ChevronUp : ChevronDown;
          return (
            <View key={section.key} style={styles.appSection}>
              {!!section.title && (
                <Text style={[styles.appSectionTitle, darkMode && styles.appSectionTitleDark]}>
                  {section.title}
                </Text>
              )}
              {unlocked.length > 0 ? <View style={styles.appsGrid}>{unlocked.map(renderTile)}</View> : (
                <Text style={[styles.lockedRowText, darkMode && styles.lockedRowTextDark]}>Apps for this device are locked. Open the list below to see each requirement.</Text>
              )}
              {locked.length > 0 && (
                <>
                  <TouchableOpacity
                    style={[styles.lockedRow, darkMode && styles.lockedRowDark]}
                    onPress={() => {
                      buttonPress();
                      setExpandedLocked((prev) => ({ ...prev, [section.key]: !(prev[section.key] ?? true) }));
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Locked apps, ${locked.length}`}
                    accessibilityHint={expanded ? 'Collapse the locked apps' : 'Show the locked apps and how to unlock them'}
                    accessibilityState={{ expanded }}
                  >
                    <Lock size={scale(14)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
                    <Text style={[styles.lockedRowText, darkMode && styles.lockedRowTextDark]}>
                      Locked ({locked.length}) - tap an app to see how to unlock it
                    </Text>
                    <ExpandChevron size={scale(16)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
                  </TouchableOpacity>
                  {expanded && <View style={styles.appsGrid}>{locked.map(renderTile)}</View>}
                </>
              )}
            </View>
          );
        })}
      </ScrollView>
      <LockedAppSheet
        app={lockedApp}
        onClose={() => setLockedApp(null)}
        onGoToMarket={() => {
          setLockedApp(null);
          router.navigate({ pathname: '/(tabs)/life', params: { segment: 'shop', ts: String(Date.now()) } });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Flat backgrounds: the old three-stop page gradient (and a dark "gradient"
  // between two IDENTICAL colors) was decoration, and gradients are reserved
  // for meaning (see scripts/check-ui-ratchet.js).
  container: {
    flex: 1,
    backgroundColor: '#F0F4F8',
  },
  containerDark: {
    backgroundColor: uiPalette.navy,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: responsivePadding.horizontal,
    paddingBottom: responsiveSpacing.xl,
  },
  appSection: {
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  appSectionTitle: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: uiPalette.lightMuted,
    paddingHorizontal: responsiveSpacing.xs,
  },
  appSectionTitleDark: {
    color: uiPalette.muted,
  },
  appsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: responsiveSpacing.sm,
  },
  appCard: {
    // Sized to its content, not to a fixed 112.
    //
    // The fixed height existed so a locked tile's requirement line had somewhere
    // to go, but it was paid by EVERY tile: with content anchored to the top, an
    // ordinary one-line app left ~a third of its card empty and the grid read as
    // a rendering fault (screenshot report, 2026-09-04). Cards on the same row
    // still match each other - a wrapped flex row stretches its items to the
    // line's height - so a locked tile grows its own row rather than padding all
    // of them. `minHeight` keeps a short name from collapsing into a stub.
    // 104 -> 80 (VIS-30): 104 was itself the old fixed height, so an all-
    // unlocked row (Contacts / DeepMail / Bank) still left ~45% of each card
    // empty under a one-line name. 80 fits icon + name + padding.
    minHeight: scale(80),
    borderRadius: responsiveBorderRadius.xl,
    marginBottom: responsiveSpacing.sm,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: scale(4) },
        shadowOpacity: 0.12,
        shadowRadius: scale(10),
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0px 4px 14px rgba(0, 0, 0, 0.12)',
      },
    }),
  },
  appCardInner: {
    flex: 1,
    backgroundColor: uiPalette.white,
    borderWidth: 1,
    borderColor: uiPalette.line,
    borderRadius: responsiveBorderRadius.xl,
    padding: responsiveSpacing.sm,
    // Anchor content to the top so every icon sits at the same height across
    // the grid and can never overflow the card's top edge.
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  appCardInnerDark: {
    backgroundColor: uiPalette.surface,
    borderColor: uiPalette.raised,
  },
  appIconContainer: {
    marginBottom: responsiveSpacing.xs,
  },
  /** Padlock badge on a not-yet-unlocked app icon. */
  appLockBadge: {
    position: 'absolute',
    top: -scale(2),
    right: -scale(2),
    zIndex: 1,
    width: scale(20),
    height: scale(20),
    borderRadius: layoutRadius.md,
    backgroundColor: 'rgba(15,23,42,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The PNG app icon - a rounded square (iOS-style squircle) since the assets
  // are full-bleed app icons.
  appIconImage: {
    width: responsiveIconSize.xl + scale(8),
    height: responsiveIconSize.xl + scale(8),
    borderRadius: (responsiveIconSize.xl + scale(8)) * 0.235,
  },
  // Neutral glyph surface for apps with no PNG yet - same footprint as the
  // image so mixed rows stay aligned. Deliberately NOT a per-app gradient.
  appIconFallback: {
    width: responsiveIconSize.xl + scale(8),
    height: responsiveIconSize.xl + scale(8),
    borderRadius: (responsiveIconSize.xl + scale(8)) * 0.235,
    backgroundColor: 'rgba(100, 116, 139, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(100, 116, 139, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  appIconFallbackDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  appName: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    color: uiPalette.surface,
    textAlign: 'center',
  },
  appNameDark: {
    color: uiPalette.white,
  },
  /** The unlock requirement, shown only on tiles inside the locked shelf. */
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    marginTop: responsiveSpacing.xs,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(100, 116, 139, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(100, 116, 139, 0.28)',
  },
  lockPillDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  lockPillText: {
    flexShrink: 1,
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
    color: uiPalette.lightSecondary,
  },
  lockPillTextDark: {
    color: uiPalette.secondary,
  },
  appIconLocked: {
    opacity: 0.4,
  },
  /** The collapsed "Locked (N)" disclosure row. */
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.xs,
    minHeight: scale(44),
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(100, 116, 139, 0.28)',
    backgroundColor: 'rgba(100, 116, 139, 0.08)',
  },
  lockedRowDark: {
    borderColor: 'rgba(148, 163, 184, 0.24)',
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
  },
  lockedRowText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  lockedRowTextDark: {
    color: uiPalette.muted,
  },
});
