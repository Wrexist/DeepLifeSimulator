/**
 * AppLauncher - the ONE app grid + fullscreen sub-app host.
 *
 * `app/(tabs)/computer.tsx` and `app/(tabs)/mobile.tsx` were ~95% the same
 * screen: two catalogs, two lookup maps, two 200-line stylesheets, drifting
 * apart (different Bank gradients, a `paw`/`pet` id fork). Both are now thin
 * wrappers around this component - they keep only what genuinely differs:
 * device-ownership checks and their route redirects.
 *
 * A HOME SCREEN (audit/S3.md §L1, immersive Stage 7 wave D): the device on a
 * compact stage at the top (`LauncherStage`: the phone, or the laptop on its
 * desk), then the icons straight on the canvas, four columns, a one-line name
 * under each. No card behind an icon: the boxes made three columns of big
 * cards and the late-game grid two scrolls long.
 *
 * PROGRESSIVE DISCLOSURE: open apps render first; the locked ones fold into
 * one plain row per section ("6 more apps unlock as you play") that expands
 * on tap. A locked icon is dimmed with a padlock and no pill; the tap opens
 * `LockedAppSheet`, which says every route and the player's progress on it.
 *
 * Unlock moment: an app seen locked earlier this session that is open now
 * "installs" (`LauncherIcon`), once. The record is session memory
 * (`launcherSession.ts`), never the save.
 *
 * OPEN AND CLOSE (IM3-09): an app grows out of the icon that was pressed and
 * shrinks back into it (`useAppZoom`). The grid stays mounted under the app
 * surface, hidden from touch and accessibility, so the return lands on the
 * same tile at the same scroll position.
 */
import MotionPressable from '@/components/ui/MotionPressable';
import { responsiveSpacing as layoutSpace,
  responsivePadding,
  responsiveFontSize,
  responsiveSpacing,
  fontScale,
  scale,
  getTabBarSafePadding,
} from '@/utils/scaling';
import { uiPalette, accent } from '@/lib/config/theme';
import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { ChevronDown, ChevronUp, LayoutGrid, Smartphone } from 'lucide-react-native';

import { shallowEqual, useGameSelector, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { useTranslation } from '@/hooks/useTranslation';
import {
  isFeatureUnlocked,
  isFeatureUnlockedAtTier,
  unlockGuide,
  unlockRequirement,
  unlockRequirementAtTier,
  unlockTier,
  type UnlockGuide,
} from '@/lib/progress/featureUnlocks';
import LockedAppSheet, { lockedAppHue, type LockedAppInfo } from './LockedAppSheet';
import { useRouter } from 'expo-router';
import { getAppBadgeCounts } from '@/lib/notifications/appBadges';
import { trackFeatureUse } from '@/lib/analytics/featureAdoption';
import { featureForAppId } from '@/lib/analytics/featureRoutes';
import { gameAlert } from '@/utils/gameAlert';
import { setFullscreenApp } from '@/utils/fullscreenAppStore';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { AppBackContext, createAppBackRegistry } from '@/hooks/useAppBack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';

import SegmentedControl from '@/components/ui/SegmentedControl';
import { getAppIconAsset } from '@/components/ui/appIconAssets';
import ScreenHeader from '@/components/ui/ScreenHeader';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import { ClaimableBadge } from '@/components/ClaimableBadge';
import { APP_CATALOG, appsForHost, resolveAppComponent, type LauncherApp, type LauncherHost } from './appCatalog';
import LauncherIcon, { ICON_SIZE } from './LauncherIcon';
import LauncherStage from './LauncherStage';
import { noteLockedApps, takeNewlyUnlocked } from './launcherSession';
import { textCaps } from '@/lib/config/hierarchy';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useAppZoom, zoomSurfaceStyle } from './useAppZoom';

/** Space between icon rows (S3 §L1: about 20 pt). */
export const ROW_GAP = scale(20);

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

/**
 * Home-screen labels for apps whose full name does not fit a quarter-width
 * tile. "Political Office" cut to "Political Of…" (acceptance §4); a home
 * screen shows a short name and the app keeps its full one everywhere else
 * (title bar, accessibility label, locked sheet).
 */
const LAUNCHER_SHORT_LABELS: Readonly<Record<string, string>> = {
  political: 'Politics',
};

export function launcherLabel(appId: string, name: string): string {
  return LAUNCHER_SHORT_LABELS[appId] ?? name;
}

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
  const lifeKey = useGameSelector((s) => `${s.lineageId ?? ''}:${s.generationNumber ?? 1}`);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{ addListener: (e: string, cb: () => void) => () => void }>();
  // The open app and its zoom from the icon (IM3-09).
  const zoom = useAppZoom();
  const { activeApp, open: openApp, close: closeApp, closeNow: closeAppNow, finish: finishZoom } = zoom;
  // The icon slot of every tile, measured on press so the app can grow from it.
  const iconRefs = useRef(new Map<string, View>());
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
      // No tile was pressed, so it grows from the centre.
      openApp(initialApp);
    } else if (requested) {
      gameAlert(requested.name, unlockRequirement(state, `app:${initialApp}`));
    } else {
      // APP-8: a deep link (a Discovery card's "Open Travel") to an app this
      // host does not carry - a computer-only app on the phone - used to do
      // nothing at all. Explain it with the same sheet the phone's
      // computer-app tiles open.
      const known = APP_CATALOG.find((app) => app.id === initialApp);
      if (known && host === 'phone' && !known.onPhone) {
        setLockedApp({
          name: known.name,
          icon: getAppIconAsset(known.id) ?? undefined,
          Glyph: known.icon,
          hue: lockedAppHue(known.id, known.tint),
          needsComputer: true,
        });
      }
    }
    onInitialAppConsumed?.();
  }, [initialApp, onInitialAppConsumed, getState, host, openApp]);

  // Run sub-apps full-screen (hide the game TopStatsBar + floating tab bar) so
  // they don't feel sandwiched between the game chrome. Reset on unmount so the
  // chrome always returns even if the app is left abruptly. Scoped to tab
  // focus: with freezeOnBlur both tab screens stay mounted, so a blurred tab
  // must not clobber the focused tab's full-screen claim.
  //
  // The chrome comes back as the app starts to close, not after: the grid it
  // shrinks into is then already where it will rest, so the landing tile does
  // not jump when the close ends.
  const isFocused = useIsFocused();
  const chromeHidden = isFocused && !!activeApp && zoom.phase !== 'closing';
  useEffect(() => {
    setFullscreenApp(chromeHidden);
    return () => setFullscreenApp(false);
  }, [chromeHidden]);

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

  // Stable close handler, passed into every hosted app. Silent: opening and
  // closing an app is a routine tap (owner decision, IM1-03). It shrinks the
  // app back into its icon; a press while that runs finishes it at once.
  const handleCloseApp = closeApp;

  // Android hardware back must exit the SUB-APP, not the tab stack. While an
  // app is open the chrome is hidden, so the app's own back chevron was the
  // only way out and the system gesture popped the navigator instead - dumping
  // the player on Home while `activeApp` stayed set. Returning true consumes
  // the press only while an app is open.
  //
  // Inside the app, back steps back ONE level first (APP-2): an app with a
  // sub-view open registers a handler through `useAppBack`, and only when none
  // is registered does back close the app.
  const [appBack] = useState(createAppBackRegistry);
  useHardwareBack(
    useCallback(() => {
      if (!activeApp) return false;
      // Mid-move, back never waits: it closes (or finishes closing) at once.
      if (zoom.phase === 'opening' || zoom.phase === 'closing') {
        closeAppNow();
        return true;
      }
      if (appBack.handle()) return true;
      handleCloseApp();
      return true;
    }, [activeApp, zoom.phase, closeAppNow, handleCloseApp, appBack])
  );

  // Reset to the grid when this launcher's tab is pressed again.
  useEffect(() => {
    const unsubscribe = navigation.addListener('tabPress', () => {
      closeAppNow();
    });
    return unsubscribe;
  }, [navigation, closeAppNow]);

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
          // locked tile is TAPPED (see renderTile), not for every tile on
          // every render.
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
                needsComputer: true,
              })),
            },
          ];
    return sections.filter((section) => section.apps.length > 0);
  }, [tier, host]);

  // The grid is what the player is looking at: tab focused, no sub-app open.
  // The stage's laptop moment and the install rings wait for it.
  const gridVisible = isFocused && !activeApp;

  // The unlock moment (S3 §L1). Every render records what is locked; while
  // the grid is visible, an open app that was recorded locked earlier this
  // session is handed out ONCE to install. Computer-only previews on the
  // phone are not recorded: the computer's own moment is the laptop screen.
  const [installing, setInstalling] = useState<ReadonlySet<string>>(() => new Set());
  // A layout effect, so the tile never paints one frame in full colour
  // before it starts in the locked look.
  useLayoutEffect(() => {
    const lockedIds: string[] = [];
    const openIds: string[] = [];
    for (const section of appSections) {
      for (const app of section.apps) {
        if (app.needsComputer) continue;
        (app.locked ? lockedIds : openIds).push(app.id);
      }
    }
    noteLockedApps(lockedIds, lifeKey);
    if (!gridVisible) return;
    const fresh = takeNewlyUnlocked(openIds, lifeKey);
    if (fresh.length > 0) setInstalling((prev) => new Set([...prev, ...fresh]));
  }, [appSections, gridVisible, lifeKey]);
  const handleInstalled = useCallback((id: string) => {
    setInstalling((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const AppComponent = activeApp ? resolveAppComponent(activeApp, host) : null;
  // P2-15: a stale/unknown activeApp id would render `undefined` - an
  // "Element type is invalid" hard crash. Render no surface and reset to the
  // grid instead.
  useEffect(() => {
    if (activeApp && !AppComponent) closeAppNow();
  }, [activeApp, AppComponent, closeAppNow]);

  const surfaceMotion = useMemo(
    () => zoomSurfaceStyle(zoom.progress, zoom.from),
    [zoom.progress, zoom.from],
  );
  const moving = zoom.phase === 'opening' || zoom.phase === 'closing';

  // A home screen (S3 §L1): four columns of icons straight on the canvas.
  // Very large text drops to three so a label still has room; a tablet gets
  // six rather than stretching the gaps.
  const columns = textScale > 1.3 ? 3 : screenWidth >= 768 ? 6 : 4;
  const columnWidth = (screenWidth - responsivePadding.horizontal * 2) / columns;

  const renderTile = (app: DecoratedApp) => {
    const iconAsset = getAppIconAsset(app.id);
    const name = app.nameKey ? t(app.nameKey) || app.name : app.name;
    return (
      <MotionPressable
        key={app.id}
        testID={`launcher-tile-${app.id}`}
        style={[styles.appTile, { width: columnWidth }]}
        onPress={() => {
          if (app.locked) {
            // Tapping a locked app explains itself rather than doing nothing -
            // a dead tap reads as a bug, not a gate.
            setLockedApp({
              name,
              icon: iconAsset ?? undefined,
              Glyph: app.icon,
              hue: lockedAppHue(app.id, app.tint),
              guide: app.needsComputer ? app.guide : unlockGuide(getState(), `app:${app.id}`),
              needsComputer: app.needsComputer,
            });
            return;
          }
          openApp(app.id, iconRefs.current.get(app.id));
        }}
        accessibilityRole="button"
        // The FULL name: the tile shows the home-screen label ("Politics").
        accessibilityLabel={app.locked ? `${name}, locked` : `Open ${name}`}
        accessibilityHint={app.locked ? app.lockReason || 'Not available yet' : `Launch the ${name} app`}
      >
        <View
          style={styles.iconSlot}
          ref={(node) => {
            if (node) iconRefs.current.set(app.id, node);
            else iconRefs.current.delete(app.id);
          }}
        >
          {/* An app with no icon art draws its glyph on its catalog tint
              (app.tint, a brand colour, e.g. DeepMail's blue). */}
          <LauncherIcon
            appId={app.id}
            source={iconAsset}
            Glyph={app.icon}
            tint={app.tint}
            locked={app.locked}
            installing={installing.has(app.id)}
            onInstalled={handleInstalled}
            darkMode={darkMode}
          />
          <View style={styles.badgeSlot} pointerEvents="none">
            <ClaimableBadge count={appBadges[app.id] ?? 0} />
          </View>
        </View>
        <Text
          style={[styles.appName, darkMode && styles.appNameDark, app.locked && styles.appNameLocked]}
          numberOfLines={1}
          ellipsizeMode="tail"
          maxFontSizeMultiplier={textCaps.chrome}
        >
          {launcherLabel(app.id, name)}
        </Text>
      </MotionPressable>
    );
  };

  const title = host === 'computer' ? t('tabs.apps') || 'Apps' : 'Apps';
  const icon =
    host === 'computer' ? <LayoutGrid size={scale(18)} color={accent.muted} /> : <Smartphone size={scale(18)} color={accent.muted} />;

  return (
    <View
      ref={zoom.containerRef}
      onLayout={zoom.onContainerLayout}
      style={[styles.container, darkMode && styles.containerDark]}
    >
      {/* The grid stays mounted under an open app (scroll and tile kept for
          the return), out of reach of touch and the screen reader. Fully
          open, it is transparent so the device does not draw it twice. */}
      <View
        testID="launcher-grid"
        style={[styles.grid, zoom.phase === 'open' && styles.gridCovered]}
        pointerEvents={activeApp ? 'none' : 'auto'}
        accessibilityElementsHidden={!!activeApp}
        importantForAccessibility={activeApp ? 'no-hide-descendants' : 'auto'}
      >
        {/* VIS-8: neutral header icon, like Life - no per-tab colour. No
            subtitle: the device on the stage below says where you are. */}
        <ScreenHeader title={title} icon={icon} />
        {host === 'computer' && <SegmentedControl style={{ marginHorizontal: responsivePadding.horizontal, marginBottom: layoutSpace.compact }} segments={[{ key: 'all', label: 'All apps' }, { key: 'phone', label: 'Phone' }, { key: 'computer', label: 'Computer' }]} value={category} onChange={setCategory} />}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
          showsVerticalScrollIndicator={true}
        >
          <LauncherStage host={host} visible={gridVisible} />
          {/* Macro economy strip - visible where the money apps live; null in normal times. */}
          <EconomyEventBanner context="generic" />
          {appSections.filter(section => category === 'all' || section.key === category).map((section) => {
            const unlocked = section.apps.filter((app) => !app.locked);
            const locked = section.apps.filter((app) => app.locked);
            // Folded by default: a first visit to Apps used to be mostly locks.
            // The row says how many and the tap shows them, each still opening
            // the sheet that explains its routes.
            const expanded = expandedLocked[section.key] ?? false;
            const ExpandChevron = expanded ? ChevronUp : ChevronDown;
            const foldText = lockedFoldText(locked.length, !!section.apps[0]?.needsComputer);
            return (
              <View key={section.key} style={styles.appSection}>
                {!!section.title && (
                  <Text style={[styles.appSectionTitle, darkMode && styles.appSectionTitleDark]}>
                    {section.title}
                  </Text>
                )}
                {unlocked.length > 0 ? <View style={styles.appsGrid}>{unlocked.map(renderTile)}</View> : null}
                {locked.length > 0 && (
                  <>
                    <Pressable
                      testID={`launcher-fold-${section.key}`}
                      style={({ pressed }) => [styles.lockedRow, pressed && { opacity: PRESSED_OPACITY }]}
                      onPress={() => {
                        setExpandedLocked((prev) => ({ ...prev, [section.key]: !(prev[section.key] ?? false) }));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={foldText}
                      accessibilityHint={expanded ? 'Hide the locked apps' : 'Show the locked apps and how to unlock them'}
                      accessibilityState={{ expanded }}
                    >
                      <Text style={[styles.lockedRowText, darkMode && styles.lockedRowTextDark]}>{foldText}</Text>
                      <ExpandChevron size={scale(16)} color={darkMode ? uiPalette.muted : uiPalette.lightMuted} />
                    </Pressable>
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
          onShowRoute={(pathname) => {
            setLockedApp(null);
            router.push(pathname);
          }}
        />
      </View>
      {activeApp && AppComponent ? (
        // Full-screen host: the game chrome is hidden while an app is open, so
        // the host supplies the top safe-area inset (notch) the TopStatsBar
        // used to. While it closes it takes the touch itself (box-only), so a
        // tap finishes the close instead of pressing a button in the app.
        <Animated.View
          testID="launcher-app-surface"
          style={[
            StyleSheet.absoluteFill,
            { paddingTop: insets.top, backgroundColor: darkMode ? uiPalette.navy : uiPalette.paper },
            surfaceMotion,
          ]}
          pointerEvents={zoom.phase === 'closing' ? 'box-only' : 'auto'}
          onTouchStart={moving ? finishZoom : undefined}
        >
          {/* One boundary for all 19 apps. Seven of them shipped without their
              own, so a throw in any of those took the whole Apps tab down with
              it; the ones that still wrap themselves simply nest, and the
              innermost boundary wins. */}
          <ErrorBoundary>
            <AppBackContext.Provider value={appBack}>
              <AppComponent onBack={handleCloseApp} />
            </AppBackContext.Provider>
          </ErrorBoundary>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The fold row under a section's open apps (S3 §L1). */
export function lockedFoldText(count: number, needsComputer: boolean): string {
  if (needsComputer) return count === 1 ? '1 more app comes with a computer' : `${count} more apps come with a computer`;
  return count === 1 ? '1 more app unlocks as you play' : `${count} more apps unlock as you play`;
}

const styles = StyleSheet.create({
  // Flat backgrounds: gradients are reserved for meaning
  // (see scripts/check-ui-ratchet.js).
  container: {
    flex: 1,
    backgroundColor: uiPalette.paper,
  },
  containerDark: {
    backgroundColor: uiPalette.navy,
  },
  grid: {
    flex: 1,
  },
  gridCovered: {
    opacity: 0,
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
    color: uiPalette.lightMuted,
    paddingHorizontal: responsiveSpacing.xs,
  },
  appSectionTitleDark: {
    color: uiPalette.muted,
  },
  // No gap between columns: each tile is exactly a column wide and centres
  // its icon, so the space between icons is the column's own margin.
  appsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    rowGap: ROW_GAP,
  },
  // A home-screen tile: no card, no border, no shadow - the icon on the
  // canvas and its name. Sized by its content; there is no fixed height.
  appTile: {
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  iconSlot: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  // ClaimableBadge sits scale(6) in from its parent's corner; this holder
  // moves that corner outside the icon, so the badge straddles it like iOS.
  badgeSlot: {
    position: 'absolute',
    top: -scale(10),
    right: -scale(10),
    width: scale(30),
    height: scale(30),
  },
  appName: {
    maxWidth: '100%',
    paddingHorizontal: responsiveSpacing.xs,
    fontSize: fontScale(12),
    fontWeight: '500',
    color: uiPalette.surface,
    textAlign: 'center',
  },
  appNameDark: {
    color: uiPalette.paper,
  },
  appNameLocked: {
    color: uiPalette.lightMuted,
  },
  /** The fold row: plain text and a chevron, no box. */
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: responsiveSpacing.xs,
    minHeight: scale(44),
  },
  lockedRowText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '500',
    color: uiPalette.lightMuted,
  },
  lockedRowTextDark: {
    color: uiPalette.muted,
  },
});
