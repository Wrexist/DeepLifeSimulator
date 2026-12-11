import { uiPalette } from '@/lib/config/theme';
/**
 * ConfirmDialog - the game's shared confirm/deny popup (purchases, selling,
 * quitting a job, deleting a save). Redesigned to match the in-game sheet
 * language: dark elevated surface, hairline border, a gradient icon badge and
 * a filled gradient primary CTA next to a quiet ghost cancel.
 *
 * The public prop API is backward-compatible with every existing call site -
 * `showIcon` now defaults to showing the badge, and `icon` is an optional
 * override. The confirm accent is derived from `type` (destructive/danger force
 * red) so cautionary and destructive flows keep their visual distinction.
 */
import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { AlertTriangle, AlertCircle, CheckCircle, HelpCircle } from 'lucide-react-native';
import Gradient from '@/components/ui/Gradient';
import { useTheme } from '@/hooks/useTheme';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import Sheet from '@/components/ui/Sheet';

const LinearGradient = Gradient;

type DialogType = 'default' | 'warning' | 'danger' | 'success';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  /** Return the promise when the answer starts async work: the buttons stay latched until it settles. */
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void | Promise<unknown>;
  confirmText?: string;
  cancelText?: string;
  type?: DialogType;
  /** Show the gradient icon badge (default true). */
  showIcon?: boolean;
  destructive?: boolean;
  /** Override the badge glyph; falls back to a sensible icon per `type`. */
  icon?: React.ReactNode;
}

// The saturated shade leads each pair, so the gradient reads darkest at its
// start. Values mirror the semantic palette.
const TYPE_ACCENT: Record<DialogType, readonly [string, string]> = {
  default: ['#3B82F6', uiPalette.blue],
  warning: ['#F59E0B', '#FBBF24'],
  danger: ['#EF4444', '#F87171'],
  success: ['#10B981', '#34D399'],
};

const TYPE_ICON = {
  default: HelpCircle,
  warning: AlertTriangle,
  danger: AlertCircle,
  success: CheckCircle,
} as const;

export default function ConfirmDialog({
  visible,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'OK',
  cancelText = 'Cancel',
  type = 'default',
  showIcon = true,
  destructive = false,
  icon,
}: ConfirmDialogProps) {
  const { theme } = useTheme();

  // One answer per tap burst. Both buttons call straight into the caller, and
  // two presses inside one React batch both run before the `visible={false}`
  // the first one set has committed - so a cloud restore, a slot delete or a
  // quit-job ran twice (CLAUDE.md 4.4). The latch drops repeats from the same
  // task and re-arms on the next one, so a dialog the caller deliberately keeps
  // open (a failed delete) still answers a later, real tap. A handler that
  // returns a promise keeps the latch until it settles, so a tap while the
  // delete is still running cannot start a second one.
  const answeringRef = useRef(false);
  const answerOnce = (handler: () => void | Promise<unknown>) => () => {
    if (answeringRef.current) return;
    answeringRef.current = true;
    const release = () => {
      answeringRef.current = false;
    };
    let result: void | Promise<unknown>;
    try {
      result = handler();
    } catch (e) {
      setTimeout(release, 0);
      throw e;
    }
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      (result as Promise<unknown>).then(release, release);
    } else {
      setTimeout(release, 0);
    }
  };

  const resolvedType: DialogType = destructive ? 'danger' : type;
  const accent = TYPE_ACCENT[resolvedType];
  const BadgeIcon = TYPE_ICON[resolvedType];

  return (
    // The Sheet is the surface, scrim and motion (Stage 2 S2D). It must be
    // answered: Android back is Cancel, as before, and a stray tap outside
    // does nothing. No X: Cancel is the way out.
    <Sheet
      visible={visible}
      onClose={answerOnce(onCancel)}
      variant="center"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      containerStyle={styles.card}
      testID="confirm-dialog"
    >
      {showIcon && (
        <LinearGradient
          colors={accent}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.badge}
        >
          {icon ?? <BadgeIcon size={scale(28)} color={uiPalette.white} strokeWidth={2.2} />}
        </LinearGradient>
      )}

      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>

      <View style={styles.actions}>
        <TouchableOpacity
          onPress={answerOnce(onCancel)}
          accessibilityRole="button"
          accessibilityLabel={cancelText}
          activeOpacity={0.8}
          style={[styles.cancelBtn, { borderColor: theme.borderStrong }]}
        >
          <Text style={[styles.cancelText, { color: theme.text }]}>{cancelText}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={answerOnce(onConfirm)}
          accessibilityRole="button"
          accessibilityLabel={confirmText}
          activeOpacity={0.85}
          style={styles.confirmBtn}
        >
          <LinearGradient
            colors={accent}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.confirmFill}
          >
            <Text style={styles.confirmText}>{confirmText}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Layout only: the Sheet owns fill, border, radius and shadow.
  card: {
    width: '85%',
    maxWidth: scale(400),
    padding: responsiveSpacing.lg,
  },
  badge: {
    alignSelf: 'center',
    width: scale(60),
    height: scale(60),
    borderRadius: scale(30),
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
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
  },
  cancelBtn: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: scale(14),
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
  },
  cancelText: {
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    minHeight: touchTargets.minimum,
    borderRadius: scale(14),
    overflow: 'hidden',
  },
  confirmFill: {
    flex: 1,
    minHeight: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
  },
  confirmText: {
    color: uiPalette.white,
    fontSize: fontScale(15),
    fontWeight: '700',
  },
});
