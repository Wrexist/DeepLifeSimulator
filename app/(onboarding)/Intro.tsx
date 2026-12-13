import React, { useEffect, useRef, useState } from 'react';
import { PRODUCT_NAME, WORDMARK } from '@/lib/config/brand';
import { AccessibilityInfo, Animated, Image, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useTranslation } from '@/hooks/useTranslation';
import { accent, colors, duration, easing, radius } from '@/lib/config/theme';
import { kicker, tier3, tier4 } from '@/lib/config/hierarchy';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { fontScale, responsivePadding, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import OnboardingFooterBar from '@/components/onboarding/OnboardingFooterBar';
import IntroStage from '@/components/onboarding/IntroStage';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { isValidSlotNumber } from '@/src/features/onboarding/slotSafety';
import { markIntroSeen } from '@/src/features/onboarding/introSeen';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/**
 * The header mark: a 192 px WebP (64 pt at 3x), not the 1.5 MB app icon PNG
 * decoded at header size.
 */
const LOGO = require('@/assets/images/brand/logo-64.webp');

const THEME = colors.dark;

/**
 * A read-only introduction, shown once per device (ONB-10). Its beats are
 * non-interactive. Scenario, slot and all save writes retain their existing owners.
 *
 * One pinned stage across the three chapters (S1 O7): the room, the room with
 * its screen lit, then the family home with two people on the plinth. Only the
 * text crossfades; each chapter is a kicker, a headline and one line under it.
 */
export default function Intro() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const { state: onboarding } = useOnboarding();
  const [chapter, setChapter] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const opacity = useRef(new Animated.Value(1)).current;
  const leaving = useRef(false);
  const text = (key: string) => t(`intro.${key}`);
  const heading = text(`chapter${chapter}.title`);
  // ONB-10: once shown on this device, New Game skips straight to Scenarios.
  useEffect(() => { void markIntroSeen(); }, []);
  const finish = () => {
    if (leaving.current) return;
    leaving.current = true;
    // The menu picks the slot before pushing here. Any other route that lands
    // on this screen without one goes to the picker instead of walking on to a
    // write with no slot to go on (weekly audit V10b). Checked on tap, not on
    // mount, so it cannot race the assignment made just before navigating.
    if (!isValidSlotNumber(onboarding.slot)) {
      router.replace('/(onboarding)/SaveSlots');
      return;
    }
    router.replace('/(onboarding)/Scenarios');
  };
  const back = () => {
    if (chapter > 0) setChapter(chapter - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/(onboarding)/MainMenu');
  };
  useHardwareBack(() => { back(); return true; });
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    // Guarded like useReducedMotion: a missing accessibility API must never
    // take the screen down (it is absent under the jest RN mock).
    AccessibilityInfo?.announceForAccessibility?.(heading);
    opacity.setValue(reduced ? 1 : 0);
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? duration.instant : duration.base,
      easing: easing.standard,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [chapter, heading, opacity, reduced]);

  return <View style={[styles.root, { paddingTop: insets.top }]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESSED_OPACITY }]}><ArrowLeft color={THEME.textSecondary} size={scale(22)} /></Pressable>
      <View style={styles.brand} accessible accessibilityLabel={PRODUCT_NAME}>
        <Image source={LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
        <Text style={styles.brandText}>{WORDMARK.top}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={finish} style={({ pressed }) => [styles.quiet, pressed && { opacity: PRESSED_OPACITY }]}><Text style={styles.muted}>{text('skip')}</Text></Pressable>
    </View>
    {/* VIS-17: page dots, not a segmented step bar. This is a read-only
        introduction shown once per device, so it must not read as steps 1-3
        of the wizard that follows (whose own step bar then restarted at 1). */}
    <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={text('progress')} accessibilityValue={{ min: 1, max: 3, now: chapter + 1 }}>
      {[0, 1, 2].map(i => <View key={i} style={[styles.dot, i === chapter && styles.dotActive]} />)}
    </View>
    {/* The pinned stage: it stays put while the chapter text changes. */}
    <IntroStage chapter={chapter} />
    <ScrollView ref={scroll} contentContainerStyle={styles.scroll}>
      <Animated.View style={{ opacity }} testID="intro-copy">
        <Text style={styles.kicker}>{text(`chapter${chapter}.label`)}</Text>
        <Text accessibilityRole="header" style={styles.title}>{heading}</Text>
        <Text style={styles.line}>{text(`chapter${chapter}.body`)}</Text>
        <Text style={styles.footnote}>{text('footnote')}</Text>
      </Animated.View>
    </ScrollView>
    <OnboardingFooterBar floating={false}>
      <OnboardingFloatingButton title={text(`chapter${chapter}.action`)} onPress={() => chapter === 2 ? finish() : setChapter(chapter + 1)} />
    </OnboardingFooterBar>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: responsiveSpacing.md, alignSelf: 'center', width: '100%', maxWidth: scale(620) },
  quiet: { minHeight: MIN_TARGET, minWidth: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm, flexShrink: 1 },
  logo: { width: scale(32), height: scale(32), borderRadius: radius.control },
  brandText: { fontSize: fontScale(13), fontWeight: '600', color: THEME.text },
  muted: { ...tier3, color: THEME.textSecondary },
  progress: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: scale(6), marginVertical: responsiveSpacing.sm },
  dot: { width: scale(6), height: scale(6), borderRadius: responsiveBorderRadius.full, backgroundColor: THEME.borderStrong },
  dotActive: { width: scale(18), backgroundColor: accent.brand },
  scroll: { paddingHorizontal: responsivePadding.large, paddingTop: responsiveSpacing.md, paddingBottom: responsiveSpacing.lg, width: '100%', maxWidth: scale(620), alignSelf: 'center' },
  kicker: { ...kicker, color: THEME.textSecondary, marginBottom: responsiveSpacing.sm },
  title: { fontSize: fontScale(28), lineHeight: fontScale(34), fontWeight: '600', color: THEME.text },
  line: { fontSize: fontScale(16), lineHeight: fontScale(24), color: THEME.textSecondary, marginTop: responsiveSpacing.compact },
  footnote: { ...tier4, color: THEME.textMuted, marginTop: responsiveSpacing.lg },
});
