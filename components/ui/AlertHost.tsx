import { responsiveBorderRadius as layoutRadius , fontScale, responsiveSpacing, scale, touchTargets } from '@/utils/scaling';
import { uiPalette } from '@/lib/config/theme';
/**
 * AlertHost - renders the app's in-game alerts, one at a time.
 *
 * Mounted once at the root, plus once INSIDE each full-screen RN Modal that
 * raises alerts (death screen, gem shop). iOS presents an RN Modal from the
 * view controller nearest its mount point, so the root host's dialog cannot
 * present while another Modal covers the screen - the nested copy registers
 * on top of the handler stack and presents from the covering Modal's own VC.
 * Everything else calls `gameAlert(...)` from `@/utils/gameAlert`, which
 * mirrors `Alert.alert`'s signature; this component is what makes those calls
 * look like the game instead of the OS.
 *
 * Visual language is deliberately the same as `ConfirmDialog` (gradient badge,
 * hairline-bordered elevated card, filled primary next to a ghost cancel) so
 * the two read as one family - an alert IS a confirm dialog with N buttons.
 *
 * Queued rather than replaced: a second alert raised while one is open waits
 * its turn, so a decision can never be silently clobbered by a later message.
 *
 * Never dropped on unmount: a nested host torn down with alerts still
 * unanswered (the parent raised one and closed the sheet in one handler) hands
 * them to the next host down the stack, or to `Alert.alert` when there is none.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertCircle, AlertTriangle, CheckCircle, HelpCircle } from 'lucide-react-native';
import Gradient from '@/components/ui/Gradient';
import { useTheme } from '@/hooks/useTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

import { Z_INDEX } from '@/utils/zIndexConstants';
import { haptic } from '@/utils/haptics';
import {
  gameAlert,
  registerAlertHandler,
  type GameAlertButton,
  type GameAlertRequest,
} from '@/utils/gameAlert';

const LinearGradient = Gradient;

const ENTER_SCALE = 0.94;
const DURATION_BASE = 220;
const DURATION_FAST = 160;
/**
 * How long to let this alert's Modal finish dismissing before running the
 * button's handler, when no `onDismiss` arrives (Android). Comfortably over
 * the fade above; iOS resolves it sooner through `onDismiss`.
 */
const ACTION_SETTLE_MS = 350;
/**
 * How long a host that unmounted with unanswered alerts waits before handing
 * them to the next host down the stack. The host is usually nested in a Sheet
 * that is closing; on iOS a root-level Modal cannot present while that Sheet's
 * Modal is still presented (UIKit refuses the sibling and RN never retries),
 * so the handoff waits out the Sheet's exit (`duration.fast`, 180 ms) and its
 * dismissal, the same settle the button handlers above use.
 */
export const ALERT_HANDOFF_SETTLE_MS = ACTION_SETTLE_MS;

/**
 * Re-raise alerts a host could not show. `gameAlert` routes each to whatever
 * host is on top of the stack by then, or to the native `Alert.alert` when
 * none is mounted, so an alert is never dropped with the surface that held it.
 */
function handOffAlerts(requests: GameAlertRequest[]): void {
  if (requests.length === 0) return;
  setTimeout(() => {
    for (const r of requests) gameAlert(r.title, r.message, r.buttons, r.options);
  }, ALERT_HANDOFF_SETTLE_MS);
}
const EASE_OUT = Easing?.bezier ? Easing.bezier(0.23, 1, 0.32, 1) : undefined;

type Tone = 'default' | 'warning' | 'danger' | 'success';

const TONE_ACCENT: Record<Tone, readonly [string, string]> = {
  default: ['#3B82F6', uiPalette.blue],
  warning: ['#F59E0B', '#FBBF24'],
  danger: ['#EF4444', '#F87171'],
  success: ['#10B981', '#34D399'],
};

const TONE_ICON = {
  default: HelpCircle,
  warning: AlertTriangle,
  danger: AlertCircle,
  success: CheckCircle,
} as const;

/** A destructive button makes the whole dialog read as danger unless told otherwise. */
function inferTone(request: GameAlertRequest): Tone {
  if (request.options?.tone) return request.options.tone;
  if (request.buttons.some((b) => b.style === 'destructive')) return 'danger';
  return 'default';
}

export default function AlertHost() {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [queue, setQueue] = useState<GameAlertRequest[]>([]);
  const current = queue[0] ?? null;
  /**
   * Every request this host has taken and not yet answered, written
   * synchronously. `queue` cannot serve here: a parent that raises an alert
   * and closes the surface hosting this component in ONE handler unmounts the
   * host in the same render that would have applied the enqueue, so the state
   * update is discarded and `queue` never holds the alert at all.
   */
  const heldRef = useRef<GameAlertRequest[]>([]);

  useEffect(() => {
    const unregister = registerAlertHandler((request) => {
      heldRef.current = [...heldRef.current, request];
      setQueue((prev) => [...prev, request]);
    });
    return () => {
      // Unregister FIRST so the handoff cannot route back into this host.
      unregister();
      const unanswered = heldRef.current;
      heldRef.current = [];
      handOffAlerts(unanswered);
    };
  }, []);

  const scaleAnim = useRef(new Animated.Value(ENTER_SCALE)).current;
  // Keyed on the id alone, deliberately: the entrance should replay when a
  // DIFFERENT alert takes the screen, not when this one's object identity
  // happens to change. Reading only `currentId` here is what makes that
  // dependency list honest rather than suppressed.
  const currentId = current?.id;
  useEffect(() => {
    if (currentId === undefined) return;
    scaleAnim.setValue(reducedMotion ? 1 : ENTER_SCALE);
    const anim = Animated.timing(scaleAnim, {
      toValue: 1,
      duration: reducedMotion ? DURATION_FAST : DURATION_BASE,
      easing: EASE_OUT,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [currentId, reducedMotion, scaleAnim]);

  /**
   * A button's handler must not run until THIS alert's own Modal has actually
   * gone away.
   *
   * The handler very often tears down the surface that HOSTS this alert - the
   * death screen's "Erase and start over", the shop's return-to-caller after a
   * receipt, the rewind confirm. While AlertHost lived only at the app root
   * that was harmless. Now that a host is nested INSIDE those Modals, running
   * the handler in the same commit as this alert's teardown unmounts a
   * PRESENTING view controller while its presented child is still dismissing,
   * and iOS can strand a transparent full-screen presentation that swallows
   * every touch: the app looks frozen with the previous screen visible and
   * nothing responding. Reported after buying the Revival Pack.
   *
   * So: dismiss, let the dismissal settle, then act. `onDismiss` is the real
   * signal on iOS; Android has no such callback, hence the timer - the same
   * defer-and-settle pair `DeathPopup` uses for its store bridge.
   */
  const pendingActionRef = useRef<(() => void) | null>(null);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runPendingAction = useCallback(() => {
    if (actionTimerRef.current) {
      clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.();
  }, []);

  // Dismiss FIRST, then run the handler: a handler that raises another alert
  // must land behind this one in the queue, not be dropped by this shift.
  //
  // Answered once per alert id. Two presses in the same React batch both run
  // against this render's closure, and each used to shift the queue: with a
  // second alert waiting, the handler ran twice (a confirm that charges, twice)
  // and the alert behind it was discarded unseen. The latch refuses the second
  // answer, and the shift only removes the alert it was answering.
  const answeredIdRef = useRef<number | null>(null);
  const dismiss = useCallback(
    (onPress?: () => void) => {
      const id = queue[0]?.id;
      if (id === undefined || answeredIdRef.current === id) return;
      answeredIdRef.current = id;
      heldRef.current = heldRef.current.filter((r) => r.id !== id);
      // Read before the update: with another alert queued behind this one the
      // Modal STAYS presented (it just swaps content), so nothing is
      // dismissing, `onDismiss` will never fire, and deferring would drop the
      // action entirely. Only the last alert out is the one that tears down.
      const isLastAlert = queue.length <= 1;
      setQueue((prev) => (prev[0]?.id === id ? prev.slice(1) : prev));
      if (!onPress) return;
      if (!isLastAlert) {
        onPress();
        return;
      }
      pendingActionRef.current = onPress;
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
      actionTimerRef.current = setTimeout(runPendingAction, ACTION_SETTLE_MS);
    },
    [queue, runPendingAction],
  );

  // Never lose a choice. If the host is torn down before either signal lands,
  // the player's decision still runs - dropping it silently would be a button
  // that did nothing, which is the bug this whole change is about.
  useEffect(
    () => () => {
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      action?.();
    },
    [],
  );

  const handleRequestClose = useCallback(() => {
    if (!current) return;
    const cancel = current.buttons.find((b) => b.style === 'cancel');
    if (cancel) {
      dismiss(cancel.onPress);
      return;
    }
    // No cancel button: only dismiss when the caller allowed it, so a forced
    // decision cannot be escaped with the back gesture.
    if (current.options?.cancelable) dismiss();
  }, [current, dismiss]);

  if (!current) return null;

  const tone = inferTone(current);
  const accent = TONE_ACCENT[tone];
  const BadgeIcon = TONE_ICON[tone];
  const buttons = current.buttons;
  // Two buttons sit side by side (the familiar cancel/confirm pair); one or
  // three-plus stack, because a squeezed third label wraps to two lines.
  // A pair also stacks when either label is long: "Erase and start over" in a
  // half-width button wrapped onto four lines (screenshot pass, 2026-10-11).
  // ~14 characters is what a half-width button holds on one line at 390pt.
  const sideBySide = buttons.length === 2 && buttons.every((b) => (b.text ?? '').length <= 14);

  const renderButton = (button: GameAlertButton, index: number) => {
    const isCancel = button.style === 'cancel';
    const isDestructive = button.style === 'destructive';
    const fill: readonly [string, string] = isDestructive ? TONE_ACCENT.danger : accent;

    if (isCancel) {
      return (
        <TouchableOpacity
          key={`${button.text}-${index}`}
          onPress={() => {
            haptic.light();
            dismiss(button.onPress);
          }}
          accessibilityRole="button"
          accessibilityLabel={button.text}
          activeOpacity={0.8}
          style={[
            styles.ghostBtn,
            { borderColor: theme.borderStrong },
            sideBySide && styles.flexBtn,
          ]}
        >
          <Text style={[styles.ghostText, { color: theme.text }]}>{button.text}</Text>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        key={`${button.text}-${index}`}
        onPress={() => {
          if (isDestructive) haptic.warning();
          else haptic.light();
          dismiss(button.onPress);
        }}
        accessibilityRole="button"
        accessibilityLabel={button.text}
        activeOpacity={0.85}
        style={[styles.filledBtn, sideBySide && styles.flexBtn]}
      >
        <LinearGradient
          colors={fill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.filledFill}
        >
          <Text style={styles.filledText}>{button.text}</Text>
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={handleRequestClose}
      onDismiss={runPendingAction}
    >
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={accent}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.badge}
          >
            <BadgeIcon size={scale(28)} color={uiPalette.white} strokeWidth={2.2} />
          </LinearGradient>

          <Text style={[styles.title, { color: theme.text }]} maxFontSizeMultiplier={1.6}>
            {current.title}
          </Text>
          {current.message ? (
            <Text
              style={[styles.message, { color: theme.textSecondary }]}
              maxFontSizeMultiplier={1.6}
            >
              {current.message}
            </Text>
          ) : null}

          <View style={[styles.actions, sideBySide ? styles.actionsRow : styles.actionsColumn]}>
            {buttons.map(renderButton)}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsiveSpacing.lg,
    zIndex: Z_INDEX.MODAL,
  },
  card: {
    width: '85%',
    maxWidth: scale(400),
    borderRadius: layoutRadius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 12,
  },
  badge: {
    alignSelf: 'center',
    width: scale(60),
    height: scale(60),
    borderRadius: layoutRadius['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: responsiveSpacing.md,
  },
  title: {
    fontSize: fontScale(20),
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: responsiveSpacing.sm,
  },
  message: {
    fontSize: fontScale(14),
    lineHeight: fontScale(20),
    textAlign: 'center',
    marginBottom: responsiveSpacing.lg,
  },
  actions: {
    gap: responsiveSpacing.sm,
  },
  actionsRow: {
    flexDirection: 'row',
  },
  actionsColumn: {
    flexDirection: 'column',
  },
  flexBtn: {
    flex: 1,
  },
  ghostBtn: {
    minHeight: touchTargets.minimum,
    borderRadius: layoutRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
  },
  ghostText: {
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  filledBtn: {
    minHeight: touchTargets.minimum,
    borderRadius: layoutRadius.lg,
    overflow: 'hidden',
  },
  filledFill: {
    flex: 1,
    minHeight: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
  },
  filledText: {
    color: uiPalette.white,
    fontSize: fontScale(15),
    fontWeight: '700',
  },
});
