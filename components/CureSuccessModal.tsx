import { accent, uiPalette, typography, withAlpha, colors } from '@/lib/config/theme';
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { X, CheckCircle, Check } from 'lucide-react-native';
import { useGame } from '@/contexts/game';
import { safeSettings } from '@/utils/safeGameState';
import { cue } from '@/utils/cue';
import Sheet from '@/components/ui/Sheet';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';


// Success accent - the whole card means "cured", so it's always green.
const ACCENT = colors.palette.successLight;

export default function CureSuccessModal() {
  const { gameState, dismissCureSuccessModal } = useGame();
  // curedDiseases is not backfilled by repairGameState, and its `.length` is read
  // in the effect dependency array below (unconditionally, every render) - default
  // it here so an old/partial save with curedDiseases === undefined can't crash.
  const { showCureSuccessModal, week } = gameState;
  const curedDiseases = gameState.curedDiseases || [];

  // Only show modal when in an active game (week > 0 indicates active game)
  const isInActiveGame = week > 0;

  // Auto-dismiss the modal after 8 seconds
  useEffect(() => {
    if (isInActiveGame && showCureSuccessModal && curedDiseases.length > 0) {
      // The cure is the thing that happened: felt when the sheet arrives, not
      // when it is dismissed (routine taps are silent, IM1-03).
      cue('success', { key: 'cure' });
      const timer = setTimeout(() => {
        dismissCureSuccessModal();
      }, 8000); // 8 seconds

      return () => clearTimeout(timer);
    }
    return;
  }, [isInActiveGame, showCureSuccessModal, curedDiseases.length, dismissCureSuccessModal]);

  // Don't render if not in active game or if conditions aren't met
  if (!isInActiveGame || !showCureSuccessModal || curedDiseases.length === 0) {
    return null;
  }

  const count = curedDiseases.length;
  const dismiss = () => {
    dismissCureSuccessModal();
  };

  return (
    // Sheet owns surface, scrim, top highlight and motion (Stage 2 S2D).
    // Android back dismisses as before; a tap outside never did.
    <Sheet
      visible={showCureSuccessModal}
      onClose={dismissCureSuccessModal}
      variant="center"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      maxHeightFraction={0.82}
      containerStyle={styles.card}
      // Dark in both themes: the card's text is hard-coded light-on-dark.
      surface="dark"
      testID="cure-success-sheet"
    >
      <Pressable
        onPress={dismiss}
        style={({ pressed }) => [styles.close, pressed && { opacity: PRESSED_OPACITY }]}

        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
      >
        <X size={scale(18)} color={withAlpha(uiPalette.line, 0.75)} />
      </Pressable>

      {/* Header (fixed) */}
      <View style={styles.header}>
        <View style={styles.iconChip}>
          <CheckCircle size={scale(26)} color={ACCENT} />
        </View>
        <Text style={styles.title}>Treatment successful</Text>
        <Text style={styles.subtitle}>
          {count > 1 ? 'Your conditions have been cured.' : 'Your condition has been cured.'}
        </Text>
      </View>

      {/* Cured list (scrolls only if it ever gets long - the button below
          stays put and can never be overlapped). */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>{count > 1 ? `Cured · ${count}` : 'Cured'}</Text>
          {curedDiseases.map((diseaseName, index) => (
            <View key={index} style={styles.curedItem}>
              <Check size={scale(16)} color={ACCENT} strokeWidth={3} />
              <Text style={styles.curedText}>{diseaseName}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.note}>
          The health, energy and happiness penalties from these are gone.
        </Text>
      </ScrollView>

      {/* Action (fixed) */}
      <Pressable style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Done">
        <View style={[styles.buttonInner, { backgroundColor: accent.fill }]}>
          <Text style={styles.buttonText}>Done</Text>
        </View>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Layout only: the Sheet owns fill, border, radius and shadow.
  card: {
    maxWidth: scale(380),
    padding: responsiveSpacing.lg,
  },
  close: {
    position: 'absolute',
    top: scale(12),
    right: scale(12),
    zIndex: 10,
    width: scale(30),
    height: scale(30),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: scale(15),
    backgroundColor: withAlpha(uiPalette.muted, 0.14),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(uiPalette.white, 0.12),
  },
  header: {
    alignItems: 'flex-start',
    paddingTop: verticalScale(6),
    marginBottom: verticalScale(16),
  },
  iconChip: {
    width: scale(52),
    height: scale(52),
    borderRadius: scale(26),
    backgroundColor: withAlpha(ACCENT, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(ACCENT, 0.33),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: verticalScale(12),
  },
  title: {
    fontSize: fontScale(21),
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    textAlign: 'left',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: fontScale(14),
    color: withAlpha(uiPalette.line, 0.7),
    textAlign: 'left',
    marginTop: verticalScale(4),
  },
  scroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: verticalScale(2),
  },
  panel: {
    backgroundColor: withAlpha(uiPalette.ink, 0.55),
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(ACCENT, 0.24),
    padding: responsiveSpacing.md,
  },
  panelTitle: {
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
    color: ACCENT,
    marginBottom: verticalScale(10),
  },
  curedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(9),
    paddingVertical: verticalScale(4),
  },
  curedText: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.lightSurface,
    flexShrink: 1,
  },
  note: {
    fontSize: fontScale(13),
    color: withAlpha(uiPalette.muted, 0.9),
    lineHeight: fontScale(18),
    textAlign: 'left',
    marginTop: verticalScale(12),
    paddingHorizontal: scale(4),
  },
  button: {
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
    marginTop: verticalScale(16),
    ...getPlatformShadows(6, 0.2, 3, 8),
  },
  buttonInner: {
    paddingVertical: verticalScale(14),
    alignItems: 'center',
  },
  buttonText: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
});
