import { actionColors, colors, uiPalette, withAlpha, typography, elevationStyle } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * BugReportSheet - Modal for composing and sending bug reports via email.
 * Extracted from SettingsModal to reduce its size.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Modal,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  StyleSheet,
  Pressable,
} from 'react-native';
import { X, Mail, Share2, MessageCircle } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { responsivePadding, responsiveFontSize, responsiveBorderRadius, scale, fontScale } from '@/utils/scaling';
import { SUPPORT_EMAIL } from '@/lib/config/appConfig';
import {
  emailDiagnosticReport,
  shareDiagnosticReport,
  openSupportDiscord,
} from '@/utils/diagnosticReport';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function BugReportSheet({ visible, onClose }: Props) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const { gameState } = useGame();
  const [bugReportText, setBugReportText] = useState('');

  // Every path here attaches a comprehensive diagnostic report (build marker,
  // game position, state validation, recent error logs) built from the LIVE
  // game state - so whatever reaches us is rich enough to debug right away.
  const reportOptions = () => ({
    gameState,
    userNote: bugReportText,
    source: 'Settings → Report a Problem',
  });

  const finishWith = (message: string) => {
    setBugReportText('');
    onClose();
    gameAlert('Bug report', message);
  };

  const handleEmail = () => {
    emailDiagnosticReport(reportOptions())
      .then((opened) => {
        if (opened) {
          finishWith('Your report (with diagnostic details) is ready in your email app. Tap send to submit it.');
        } else {
          gameAlert(
            'Could not open email',
            `Please email ${SUPPORT_EMAIL} directly, or use Share / Discord instead.`
          );
        }
      })
      .catch(() => {
        gameAlert('Error', `Could not open email app. Please email ${SUPPORT_EMAIL} directly.`);
      });
  };

  const handleShare = () => {
    shareDiagnosticReport(reportOptions())
      .then((shared) => {
        if (shared) {
          finishWith('Thanks. The report helps us fix issues faster.');
        }
      })
      .catch(() => { /* share failures are non-fatal */ });
  };

  const handleDiscord = () => {
    void openSupportDiscord();
  };

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>Report a Problem</Text>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} {...CLOSE_BUTTON_A11Y} hitSlop={hitSlopToMinTarget(24)}>
              <X size={24} color={uiPalette.secondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator
          >
            <Text style={styles.description}>
              Tell us what happened (steps to reproduce help a lot!). We'll attach
              diagnostic details automatically so we can fix it fast - no personal data.
            </Text>

            <TextInput accessibilityLabel="Describe the problem"
              style={styles.input}
              placeholder="What happened? What were you doing?"
              placeholderTextColor={uiPalette.muted}
              value={bugReportText}
              onChangeText={setBugReportText}
              multiline
              numberOfLines={6}
              textAlignVertical="top"
              maxLength={1000}
              editable
              autoFocus
            />
          </ScrollView>

          <View style={styles.actions}>
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.actionButton, styles.tonalButton, pressed && { opacity: PRESSED_OPACITY }]} onPress={handleDiscord} testID="bug-report-discord">
              <MessageCircle size={18} color={uiPalette.white} />
              <Text style={styles.sendButtonText} numberOfLines={1}>Discord</Text>
            </Pressable>

            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.actionButton, styles.tonalButton, pressed && { opacity: PRESSED_OPACITY }]} onPress={handleShare} testID="bug-report-share">
              <Share2 size={18} color={uiPalette.white} />
              <Text style={styles.sendButtonText} numberOfLines={1}>Share</Text>
            </Pressable>

            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.actionButton, styles.primaryButton, pressed && { opacity: PRESSED_OPACITY }]} onPress={handleEmail} testID="bug-report-email">
              <Mail size={18} color={uiPalette.white} />
              <Text style={styles.sendButtonText} numberOfLines={1}>Email</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: withAlpha(colors.palette.black, 0.6),
  },
  modal: {
    backgroundColor: uiPalette.surface,
    borderRadius: responsiveBorderRadius.xl,
    maxWidth: 450,
    width: '90%',
    maxHeight: '80%',
    ...elevationStyle('e3'),
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: responsivePadding.large,
    paddingBottom: responsivePadding.medium,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(colors.palette.light200, 0.15),
  },
  title: {
    fontSize: responsiveFontSize.xl,
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
  },
  closeButton: {
    borderRadius: scale(20),
    overflow: 'hidden',
  },
  scrollView: {
    maxHeight: 400,
    flexShrink: 1,
  },
  content: {
    padding: responsivePadding.large,
  },
  description: {
    fontSize: responsiveFontSize.base,
    color: uiPalette.muted,
    marginBottom: responsivePadding.medium,
    // Scaled font in a raw line box clips on a tablet; scale it at the same ratio.
    lineHeight: fontScale(22),
  },
  input: {
    backgroundColor: withAlpha(uiPalette.ink, 0.6),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.1),
    borderRadius: responsiveBorderRadius.lg,
    padding: responsivePadding.medium,
    fontSize: responsiveFontSize.base,
    color: uiPalette.paper,
    minHeight: 120,
  },
  // Three equal-width buttons that share the row, so the set can never be
  // wider than the sheet (Discord was clipped off the left edge at 375 when the
  // row was `flex-end` with intrinsic-width buttons - VIS2-6). `flexWrap` is a
  // backstop for very large Dynamic Type.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    padding: responsivePadding.large,
    gap: scale(10),
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.palette.light200, 0.15),
  },
  actionButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    paddingVertical: scale(10),
    paddingHorizontal: scale(8),
    borderRadius: responsiveBorderRadius.md,
  },
  // One accent: Email is the single filled primary; the other two are tonal.
  primaryButton: {
    backgroundColor: actionColors.primary,
  },
  tonalButton: {
    backgroundColor: colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.dark.borderStrong,
  },
  sendButtonText: {
    fontSize: responsiveFontSize.base,
    fontWeight: '600',
    color: uiPalette.white,
  },
});
