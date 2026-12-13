/**
 * Sheet - THE overlay primitive (SYSTEM §4.2). Every raw `Modal` element migrates
 * here; `BaseModal` becomes a wrapper around it.
 *
 *   variant  `bottom` (default): a bottom sheet, sheet radius on the top
 *            corners, grabber, swipe down to close.
 *            `center`: a centred dialog (radius on all corners).
 *            `fullscreen`: edge to edge, safe-area padded.
 *   surface  `glassOpaque.sheet` fill, always, with the `e3`
 *            border on all four sides, the `e3` shadow (`elevationStyle('e3')`)
 *            and the e3 top highlight. The shadow sits on the OUTER panel,
 *            which never clips; an inner view clips the content to the
 *            rounded corners (iOS drops a shadow on a view with
 *            `overflow: hidden`). Light mode is the flat `elevationLight.e3`
 *            unit: no shadow, no highlight, `colors.light.overlay` scrim.
 *            `surface="dark"` keeps the dark panel (fill, border, shadow,
 *            highlight, scrim and header/X colours) in BOTH themes, for a
 *            surface whose content is hard-coded light-on-dark: in light mode
 *            the near-white `elevationLight.e3` fill would put that white text
 *            on white (Codex on #292: a must-answer event unreadable). The
 *            default, `theme`, is for content that follows the theme itself.
 *            Pick by the CONTENT's colours, not by taste; `__tests__/render/
 *            sheetSurfaceContrast.render.test.tsx` checks every migrated one.
 *            Why not the translucent `glass.sheet` SYSTEM §4.2 names: the
 *            rule at the token is "translucent glass only over a real blur",
 *            and this build draws none (expo-blur was pulled for the iOS 26
 *            TurboModule crash). Without one, 0.92 is a see-through panel:
 *            the stage-2 shots read "NET WORTH", a loan row and the HUD
 *            through Open Account, Loan quote, Sickness and Achievements.
 *            Bring `glass.sheet` back only together with a real BlurView
 *            behind the panel (and keep the opaque fill under Reduce
 *            Transparency).
 *   level    `e3` (default) for every sheet. `e4` is the celebration panel
 *            (SYSTEM §3.1: "e4 only inside MilestoneSheet"): the e4 fill,
 *            border, highlight and deeper shadow, still opaque. Light mode is
 *            `elevationLight.e4`. Nothing else about the sheet changes.
 *   scrim    `scrim.modal` (dark). Tap closes when `dismissible`.
 *   motion   enter: translateY 24 -> 0 + opacity over `duration.base` on
 *            `easing.standard`; exit: `duration.fast` on `easing.exit`, and
 *            the Modal unmounts only after the exit lands. Native driver.
 *            Reduce Motion: instant, both ways.
 *   close    Android back (`onRequestClose`), the VoiceOver escape gesture,
 *            the 44 pt Close button in the header, scrim tap, and on `bottom`
 *            a swipe down from the grabber/header (RN PanResponder: works
 *            inside a Modal without a gesture-handler root view, and leaves
 *            the scrolling body alone). All of them call `onClose`, and all
 *            but Android back are off when `dismissible={false}`; Android back
 *            then does nothing (the sheet must be answered).
 *   exit     while the exit plays the sheet is INERT: `pointerEvents="none"`
 *            on the root and every close path a no-op, so a double tap cannot
 *            reach a submit button twice (the old Modal unmounted at once).
 *            The panel keeps painting its last open content, the nested
 *            AlertHost unregisters at the closing commit (its queue moves to
 *            the next host), and a reopen inside the exit shows the sheet.
 *            A swipe close exits downward from the finger.
 *
 * NOTE for tests: jest.setup's Animated mock completes every animation
 * synchronously, so the exit window is 0 ms there. `__tests__/render/
 * sheetExitWindow.render.test.tsx` defers completion to see it.
 *
 * The Modal is presented with `animationType="none"` (the motion is ours),
 * `statusBarTranslucent` and, on Android, `navigationBarTranslucent`, and the
 * panel pads itself from the safe-area insets. It nests an `<AlertHost />`
 * (the BaseModal rule, `__tests__/tooling/nestedAlertHosts.test.ts`): a
 * `gameAlert` raised from inside a presented Modal must present from it.
 * Dark mode is read from the game store when there is one; without a
 * GameProvider the Sheet renders dark and skips the host (which needs it).
 *
 * ---------------------------------------------------------------------------
 * MIGRATION: replacing a raw Modal
 * ---------------------------------------------------------------------------
 *
 *   (tags written as [Tag] so the ui:ratchet regexes do not count this comment)
 *   [Modal visible={v} transparent animationType="slide" onRequestClose={close}]
 *     <View style={styles.overlay}>              // the hand-made scrim
 *       <View style={styles.sheet}>              // the hand-made panel
 *         <Text style={styles.title}>Title</Text>
 *         [TouchableOpacity onPress={close}][X /][/TouchableOpacity]
 *         ...body...
 *         [TouchableOpacity onPress={ok}]OK[/TouchableOpacity]
 *       </View>
 *     </View>
 *   [/Modal]
 *
 * becomes
 *
 *   <Sheet visible={v} onClose={close} variant="bottom" title="Title"
 *          footer={<Button label="OK" onPress={ok} fullWidth />}>
 *     ...body...
 *   </Sheet>
 *
 *   visible                      -> visible
 *   onRequestClose={fn}          -> onClose={fn}   (also wired to scrim, X, swipe)
 *   transparent                  -> drop (always transparent)
 *   animationType="slide"        -> variant="bottom"
 *   animationType="fade"/"none"  -> variant="center"  (motion is the Sheet's)
 *   presentationStyle="fullScreen" or a full-screen panel -> variant="fullscreen"
 *   statusBarTranslucent         -> drop (always on)
 *   the overlay View + its rgba  -> drop (scrim.modal is built in)
 *   the panel View's bg/border/radius/shadow -> drop (glass + e3 built in);
 *                                   keep only LAYOUT via `containerStyle`
 *   a hand-made title + X        -> title / subtitle (X is built in; pass
 *                                   `hideCloseButton` if the body has its own)
 *   the primary action row       -> footer (sticky, holds the ONE primary Button)
 *   a body that is already a ScrollView/FlatList -> scrollable={false}
 *   a sheet that must be answered (no outside dismiss) -> dismissible={false}
 *   back closes but a tap outside did not       -> dismissOnScrim={false}
 *   the old panel's own padding / width          -> containerStyle + flush
 *   a header image / HeroStage   -> hero
 *   a gameAlert raised inside    -> nothing to do; the AlertHost is nested here
 *
 * Keep `onClose` idempotent: several close paths can fire in one gesture.
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import {
  colors,
  elevation,
  elevationLight,
  elevationStyle,
  getThemeColors,
  glassOpaque,
  highlight,
  radius,
  scrim,
} from '@/lib/config/theme';
import { duration, easing, spring, PRESSED_OPACITY } from '@/lib/config/motion';
import { textCaps, textStyles, tier3 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import AlertHost from '@/components/ui/AlertHost';

export type SheetVariant = 'bottom' | 'center' | 'fullscreen';
/**
 * Which panel the content is drawn for. `theme`: dark in dark mode, the flat
 * light `elevationLight.e3` panel in light mode, for content that reads the
 * theme. `dark`: the dark panel in both themes, for content whose colours are
 * hard-coded light-on-dark.
 */
export type SheetSurface = 'theme' | 'dark';
/** The panel's elevation: `e3` for every sheet, `e4` for celebration sheets only. */
export type SheetLevel = 'e3' | 'e4';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  /** Default `bottom`. */
  variant?: SheetVariant;
  title?: string;
  subtitle?: string;
  /** Optional slot above the title (a HeroStage, an illustration). */
  hero?: React.ReactNode;
  /** Sticky footer under the body: the ONE primary Button. */
  footer?: React.ReactNode;
  /** Scrim tap, swipe down, Close button, VoiceOver escape. Default true. */
  dismissible?: boolean;
  /** Max height as a fraction of the safe window (bottom/center). Default 0.9. */
  maxHeightFraction?: number;
  /** Wrap the body in a ScrollView. Default true; false when the body scrolls itself. */
  scrollable?: boolean;
  /** Hide the header's Close button (the body has its own). */
  hideCloseButton?: boolean;
  /** LAYOUT overrides for the panel (width, padding). Not colours. */
  containerStyle?: StyleProp<ViewStyle>;
  /**
   * Scrim tap closes. Default: follows `dismissible`. Pass false for a sheet
   * that closes from its own buttons and Android back but never from a stray
   * tap outside (what most hand-made modals did before the migration).
   */
  dismissOnScrim?: boolean;
  /** Drop the body's own padding: the content brings its own (a migrated panel). */
  flush?: boolean;
  /** RN Modal `onShow`: fires once the host has finished presenting. */
  onShow?: () => void;
  /**
   * Default `theme`. Pass `dark` when the content's text and icons are
   * hard-coded light-on-dark (they would vanish on the light panel).
   */
  surface?: SheetSurface;
  /** Default `e3`. `e4` only for the celebration frame (`MilestoneSheet`, `AcquireSheet`). */
  level?: SheetLevel;
  testID?: string;
  children: React.ReactNode;
}

/** Enter/exit travel in pt (SYSTEM §4.2: translateY 24 -> 0). */
export const SHEET_TRAVEL = 24;
/** A swipe down past this distance (pt) or faster than this velocity closes. */
export const SHEET_DISMISS_DISTANCE = 80;
export const SHEET_DISMISS_VELOCITY = 1;

const CENTER_MAX_WIDTH = scale(420);

const noopSubscribe = () => () => {};
/**
 * Stand-in when `GameStoreContext` itself is absent: many render tests replace
 * `useGameSelector`'s module with a factory that exports only the hooks. The
 * Sheet then behaves as it does outside a provider instead of crashing.
 */
const NO_STORE = createContext<GameStore | null>(null);
const readDark = () => true;

/**
 * Dark mode, read the way `useTheme` reads it (a boolean selector on the game
 * store, so the Sheet re-renders only when the setting flips) but WITHOUT
 * requiring a GameProvider: outside one (a crash fallback, a bare render test)
 * the Sheet is the designed dark sheet and skips the nested AlertHost, which
 * does need the store. Inside the app there is always a provider.
 */
function useSheetDarkMode(store: GameStore | null): boolean {
  const read = useMemo(
    () => (store ? () => store.getSnapshot()?.settings?.darkMode !== false : readDark),
    [store],
  );
  return useSyncExternalStore(store ? store.subscribe : noopSubscribe, read, read);
}

export default function Sheet({
  visible,
  onClose,
  variant = 'bottom',
  title,
  subtitle,
  hero,
  footer,
  dismissible = true,
  maxHeightFraction = 0.9,
  scrollable = true,
  hideCloseButton = false,
  containerStyle,
  dismissOnScrim,
  flush = false,
  onShow,
  surface: surfaceMode = 'theme',
  level = 'e3',
  testID,
  children,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const store = useContext(GameStoreContext ?? NO_STORE);
  const themeDark = useSheetDarkMode(store);
  // The PANEL's darkness: the theme's, or always dark for light-on-dark content.
  const isDark = surfaceMode === 'dark' || themeDark;
  const theme = getThemeColors(isDark);

  const [mounted, setMounted] = useState(visible);
  const opacity = useRef(new Animated.Value(0)).current;
  const offset = useRef(new Animated.Value(SHEET_TRAVEL)).current;

  // Latest values for the PanResponder (created once) and the exit callback.
  const live = useRef({ dismissible, onClose, reduced, visible, height });
  live.current = { dismissible, onClose, reduced, visible, height };
  /** `visible` as of the last transition, so a Reduce Motion flip alone never replays the entrance. */
  const shownRef = useRef(false);
  /** The close came from a swipe: the exit continues DOWN from the finger, not back up to SHEET_TRAVEL. */
  const swipedRef = useRef(false);

  // What the panel showed while it was open. During the exit the parent has
  // usually cleared the state the content reads ("Deposit to ", amount 0), so
  // the closing panel keeps painting the last open frame instead.
  const lastOpen = useRef({ title, subtitle, hero, footer, children });
  if (visible) lastOpen.current = { title, subtitle, hero, footer, children };
  const shown = visible ? { title, subtitle, hero, footer, children } : lastOpen.current;

  useEffect(() => {
    const wasShown = shownRef.current;
    shownRef.current = visible;
    if (visible) {
      if (wasShown) {
        // Only Reduce Motion changed while open: land on the open state, no replay.
        if (reduced) {
          opacity.stopAnimation();
          offset.stopAnimation();
          opacity.setValue(1);
          offset.setValue(0);
        }
        return;
      }
      swipedRef.current = false;
      setMounted(true);
      opacity.stopAnimation();
      offset.stopAnimation();
      if (reduced) {
        opacity.setValue(1);
        offset.setValue(0);
        return;
      }
      opacity.setValue(0);
      offset.setValue(SHEET_TRAVEL);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: duration.base,
          easing: easing.standard,
          useNativeDriver: true,
        }),
        Animated.timing(offset, {
          toValue: 0,
          duration: duration.base,
          easing: easing.standard,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }
    if (!mounted) return;
    if (reduced) {
      setMounted(false);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: duration.fast,
        easing: easing.exit,
        useNativeDriver: true,
      }),
      Animated.timing(offset, {
        toValue: swipedRef.current ? live.current.height : SHEET_TRAVEL,
        duration: duration.fast,
        easing: easing.exit,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Unmount only if the sheet is STILL closed. A reopen inside the exit
      // stops this animation (RN calls back `finished: false`, synchronously)
      // after its effect set `mounted` true; unmounting then would leave the
      // parent holding `visible` with nothing on screen and no way back. A
      // stop for any other reason while still closed must unmount all the
      // same: a mounted transparent Modal that shows nothing swallows touches.
      if (!live.current.visible) setMounted(false);
    });
    // `mounted` is read, not tracked: only a change of `visible` starts a transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduced]);

  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          live.current.visible && live.current.dismissible && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => {
          offset.setValue(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_e, g) => {
          const settle = () => {
            if (live.current.reduced) {
              offset.setValue(0);
              return;
            }
            Animated.spring(offset, { toValue: 0, ...spring.snappy, useNativeDriver: true }).start();
          };
          if (
            live.current.visible &&
            live.current.dismissible &&
            (g.dy > SHEET_DISMISS_DISTANCE || g.vy > SHEET_DISMISS_VELOCITY)
          ) {
            swipedRef.current = true;
            live.current.onClose();
            // A parent may refuse the close (a latched or guarded handler). If
            // the sheet is still open a frame later, put the panel back rather
            // than leave it hanging at the finger's last position.
            requestAnimationFrame(() => {
              if (!live.current.visible) return;
              swipedRef.current = false;
              settle();
            });
            return;
          }
          settle();
        },
        onPanResponderTerminate: () => {
          offset.setValue(0);
        },
      }),
    [offset],
  );

  if (!mounted) return null;

  const isBottom = variant === 'bottom';
  const isFullscreen = variant === 'fullscreen';
  const fraction = Math.min(1, Math.max(0.25, maxHeightFraction));
  const maxHeight = isFullscreen ? undefined : Math.max(0, height - insets.top - insets.bottom) * fraction;
  const showClose = dismissible && !hideCloseButton;
  const hasHeader = !!(shown.title || shown.subtitle || showClose);
  // While the exit plays (`visible` false, still mounted) the sheet is INERT:
  // the root takes no touches and every close path is a no-op. The old RN
  // Modal unmounted its content in the commit that set `visible` false; a
  // second tap inside the exit used to land on the same live submit button
  // and commit twice (two loans, two cards, quitJob twice).
  const close = () => {
    if (visible && dismissible) onClose();
  };
  const scrimCloses = dismissible && (dismissOnScrim ?? true);
  const onScrim = () => {
    if (visible && scrimCloses) onClose();
  };
  // Dark is the designed theme: the opaque glass fill (no blur is drawn, so
  // translucent glass would read through; see the header), the e3 border and
  // the e3 shadow. Light is the flat legacy ladder, no shadow. `e4` (the
  // celebration panel) swaps in its own opaque fill, border and deeper shadow.
  const tier = elevation[level];
  const surface: ViewStyle = isDark
    ? {
        backgroundColor: level === 'e3' ? glassOpaque.sheet : tier.fill,
        borderColor: tier.border ?? undefined,
        ...elevationStyle(level),
      }
    : {
        backgroundColor: elevationLight[level].fill,
        borderColor: elevationLight[level].border ?? undefined,
      };
  // Native draws the level's inset top highlight as a hairline (web has it in
  // the boxShadow); light has none, and a fullscreen panel has no top edge to lift.
  const drawsHighlight = isDark && Platform.OS !== 'web' && !isFullscreen && tier.highlight !== null;
  // The inner clip follows the panel's corners so content never paints past them.
  const cornerClip: ViewStyle = isFullscreen
    ? {}
    : isBottom
      ? { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }
      : { borderRadius: radius.sheet };

  const header = (
    <View {...(isBottom ? drag.panHandlers : null)}>
      {isBottom && dismissible ? (
        <View style={styles.grabberRow} importantForAccessibility="no-hide-descendants">
          <View style={styles.grabber} />
        </View>
      ) : null}
      {hasHeader ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            {shown.title ? (
              <Text
                style={[styles.title, { color: theme.text }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={textCaps.chrome}
                numberOfLines={2}
              >
                {shown.title}
              </Text>
            ) : null}
            {shown.subtitle ? (
              <Text style={[styles.subtitle, { color: theme.textSecondary }]} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={3}>
                {shown.subtitle}
              </Text>
            ) : null}
          </View>
          {showClose ? (
            <Pressable
              onPress={close}
              style={({ pressed }) => [styles.close, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="button"
              accessibilityLabel="Close"
              accessibilityHint="Closes this sheet"
            >
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent={Platform.OS === 'android'}
      onRequestClose={close}
      onShow={onShow}
      testID={testID}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          pointerEvents={visible ? 'auto' : 'none'}
          testID={testID ? `${testID}-root` : undefined}
          style={[
            styles.root,
            isBottom && styles.rootBottom,
            variant === 'center' && [styles.rootCenter, { paddingTop: insets.top, paddingBottom: insets.bottom }],
          ]}
        >
          <Animated.View pointerEvents="box-none" style={[styles.fill, { opacity }]}>
            <Pressable /* press-exempt: backdrop dismiss */
              style={[styles.fill, { backgroundColor: isDark ? scrim.modal : colors.light.overlay }]}
              onPress={onScrim}
              accessible={false}
              importantForAccessibility="no"
            />
          </Animated.View>
          <Animated.View
            accessibilityViewIsModal
            onAccessibilityEscape={dismissible ? close : undefined}
            style={[
              styles.panel,
              surface,
              isBottom && [styles.panelBottom, { paddingBottom: insets.bottom + responsiveSpacing.md }],
              variant === 'center' && styles.panelCenter,
              isFullscreen && [
                styles.panelFullscreen,
                { paddingTop: insets.top + responsiveSpacing.sm, paddingBottom: insets.bottom + responsiveSpacing.sm },
              ],
              maxHeight !== undefined && { maxHeight },
              { opacity, transform: [{ translateY: offset }] },
              containerStyle,
            ]}
          >
            <View style={[styles.clip, cornerClip, isFullscreen && styles.flex]}>
              {shown.hero ? <View style={styles.hero}>{shown.hero}</View> : null}
              {header}
              {scrollable ? (
                <ScrollView
                  style={[styles.body, isFullscreen && styles.flex]}
                  contentContainerStyle={flush ? undefined : styles.bodyContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {shown.children}
                </ScrollView>
              ) : (
                <View style={[styles.body, isFullscreen && styles.flex, !flush && styles.bodyContent]}>{shown.children}</View>
              )}
              {shown.footer ? <View style={styles.footer}>{shown.footer}</View> : null}
            </View>
            {drawsHighlight ? (
              <View
                testID={testID ? `${testID}-top-highlight` : undefined}
                pointerEvents="none"
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.highlight,
                  { height: tier.highlight?.y ?? highlight.rimWidth, backgroundColor: tier.highlight?.color ?? highlight.rim },
                ]}
              />
            ) : null}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
      {/* Needs the game store; every in-app Sheet has one (see useSheetDarkMode).
          Registered only while OPEN: a closing sheet stops taking alerts at the
          commit that closes it, and any it still holds are handed to the next
          host down (AlertHost's unmount handoff). */}
      {store && visible ? <AlertHost /> : null}
    </Modal>
  );
}

const e3 = elevation.e3;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1 },
  rootBottom: { justifyContent: 'flex-end' },
  rootCenter: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
  },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // The OUTER panel: fill, border, radius and the e3 shadow. It must never
  // set `overflow: hidden` (iOS would drop the shadow); `clip` below clips.
  panel: {
    borderWidth: 1,
  },
  // Grows into a panel given a fixed height (a migrated `height: '85%'` card)
  // so `flex: 1` content still fills it; with an auto height there is no
  // spare space and it simply wraps the content.
  clip: { flexGrow: 1, flexShrink: 1, overflow: 'hidden' },
  panelBottom: {
    width: '100%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  panelCenter: {
    width: '100%',
    maxWidth: CENTER_MAX_WIDTH,
    borderRadius: radius.sheet,
  },
  panelFullscreen: { flex: 1, borderWidth: 0 },
  // The e3 top highlight on native (web gets it from the boxShadow string):
  // a full-width structural hairline inset by the corner radius, not a stripe.
  highlight: {
    position: 'absolute',
    top: 0,
    left: radius.sheet,
    right: radius.sheet,
    height: e3.highlight?.y ?? highlight.rimWidth,
    backgroundColor: e3.highlight?.color ?? highlight.rim,
  },
  hero: { alignItems: 'center' },
  grabberRow: { alignItems: 'center', paddingTop: responsiveSpacing.sm },
  grabber: {
    width: scale(36),
    height: scale(4),
    borderRadius: radius.pill,
    backgroundColor: colors.dark.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.sm,
  },
  headerText: { flex: 1, minWidth: 0, gap: responsiveSpacing.xs, paddingTop: responsiveSpacing.sm },
  title: { ...textStyles.h2 },
  subtitle: { ...tier3 },
  close: {
    width: MIN_TARGET,
    height: MIN_TARGET,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flexGrow: 1, flexShrink: 1 },
  bodyContent: { paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.md },
  footer: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
  },
});
