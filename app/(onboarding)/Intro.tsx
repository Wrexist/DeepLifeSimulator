import React, { useEffect, useRef, useState } from 'react';
import { PRODUCT_NAME, WORDMARK } from '@/lib/config/brand';
import { AccessibilityInfo, Animated, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Briefcase, Heart, Store } from 'lucide-react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useTranslation } from '@/hooks/useTranslation';
import { colors, uiPalette } from '@/lib/config/theme';
import { fontScale, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { isValidSlotNumber } from '@/src/features/onboarding/slotSafety';
import { markIntroSeen } from '@/src/features/onboarding/introSeen';

const directions = ['career', 'business', 'people'] as const;
const icons = [Briefcase, Store, Heart];
const office = require('@/assets/images/scenes/work-office-modern.webp');
// Chapter 2 is one week's story (apply, hear back, get paid): its own art, not
// a second copy of chapter 1's laptop (VIS-17).
const planner = require('@/assets/images/scenes/entry-planner.webp');

/**
 * A read-only introduction, shown once per device (ONB-10). Its beats are
 * non-interactive. Scenario, slot and all save writes retain their existing owners.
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
    AccessibilityInfo.announceForAccessibility(heading);
    opacity.setValue(reduced ? 1 : 0);
    const animation = Animated.timing(opacity, { toValue: 1, duration: reduced ? 0 : 220, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [chapter, heading, opacity, reduced]);

  return <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.quiet}><ArrowLeft color={uiPalette.muted} size={23} /></TouchableOpacity>
      <View style={styles.brand} accessible accessibilityLabel={PRODUCT_NAME}>
        <Image source={require('@/assets/images/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors />
        <Text style={styles.brandText}>{WORDMARK.top}</Text>
      </View>
      <TouchableOpacity accessibilityRole="button" onPress={finish} style={styles.quiet}><Text style={styles.muted}>{text('skip')}</Text></TouchableOpacity>
    </View>
    {/* VIS-17: page dots, not a segmented step bar. This is a read-only
        introduction shown once per device, so it must not read as steps 1-3
        of the wizard that follows (whose own step bar then restarted at 1). */}
    <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={text('progress')} accessibilityValue={{ min: 1, max: 3, now: chapter + 1 }}>
      {[0, 1, 2].map(i => <View key={i} style={[styles.dot, i === chapter && styles.dotActive]} />)}
    </View>
    <ScrollView ref={scroll} contentContainerStyle={styles.scroll}>
      <Animated.View style={{ opacity }}>
        <Text style={styles.eyebrow}>{text(`chapter${chapter}.label`)}</Text>
        <Text accessibilityRole="header" style={styles.title}>{heading}</Text>
        <Text style={styles.intro}>{text(`chapter${chapter}.body`)}</Text>
        {/* ONB-10: the beats are read-only. The old direction / legacy pickers
            and the "see what happens next" stepper looked like choices, but
            nothing ever read the answer, so each beat now simply shows what
            it describes. The real choice is the Scenarios screen next. */}
        {chapter === 0 && <>
          <View style={styles.hero}>
            <Image source={office} resizeMode="contain" style={styles.art} accessible={false} />
          </View>
          <Text style={styles.eyebrow}>{text('choose')}</Text>
          {directions.map((id, i) => {
            const Icon = icons[i];
            return <View key={id} style={styles.row}>
              <Icon size={22} color={uiPalette.muted} />
              <View style={styles.rowText}>
                <Text style={styles.noteText}>{text(`${id}.label`)}</Text>
                <Text style={styles.rowDetail}>{text(`${id}.detail`)}</Text>
              </View>
            </View>;
          })}
        </>}
        {chapter === 1 && <>
          <View style={styles.story}>
            <Text style={styles.eyebrow}>{text('illustrative')}</Text>
            <Image source={planner} resizeMode="contain" style={styles.storyArt} accessible={false} />
            {[0, 1, 2].map(i => <View key={i} style={styles.beat}>
              <Text style={styles.eventTitle}>{text(`career.moment${i}`)}</Text>
              <Text style={styles.rowDetail}>{text(`career.body${i}`)}</Text>
            </View>)}
          </View>
          <Text style={styles.detail}>{text('tradeoffs')}</Text>
        </>}
        {chapter === 2 && <>
          <View style={styles.people}>
            <View style={styles.person}><View style={styles.portraitFrame}><Image source={require('@/assets/images/portraits/river.webp')} style={styles.portrait} accessible={false} /></View><Text style={styles.optionText}>{text('generation')}</Text></View>
            <View style={[styles.person, styles.heir]}><View style={styles.portraitFrame}><Image source={require('@/assets/images/portraits/dawn.webp')} style={styles.portrait} accessible={false} /></View><Text style={styles.optionText}>{text('heir')}</Text></View>
          </View>
          {(['family', 'future'] as const).map((id) => {
            const Icon = id === 'family' ? Heart : Store;
            return <View key={id} style={styles.row}>
              <Icon size={22} color={uiPalette.muted} />
              <View style={styles.rowText}>
                <Text style={styles.noteText}>{text(`${id}Label`)}</Text>
                <Text style={styles.rowDetail}>{text(`${id}Body`)}</Text>
              </View>
            </View>;
          })}
        </>}
        <View style={styles.primary}>
          <OnboardingFloatingButton title={text(`chapter${chapter}.action`)} onPress={() => chapter === 2 ? finish() : setChapter(chapter + 1)} />
        </View>
        <Text style={styles.footnote}>{text('footnote')}</Text>
      </Animated.View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: uiPalette.navy },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: responsiveSpacing.md, alignSelf: 'center', width: '100%', maxWidth: 620 },
  quiet: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  logo: { width: 36, height: 36, borderRadius: 9 },
  brandText: { fontSize: fontScale(13), fontWeight: '600', letterSpacing: 2, color: uiPalette.paper },
  muted: { color: uiPalette.muted, fontSize: fontScale(14) },
  progress: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: scale(6), marginVertical: 16 },
  dot: { width: scale(6), height: scale(6), borderRadius: responsiveBorderRadius.full, backgroundColor: colors.dark.borderStrong },
  dotActive: { width: scale(18), backgroundColor: colors.palette.primary },
  scroll: { padding: responsiveSpacing.lg, paddingTop: 8, paddingBottom: 30, width: '100%', maxWidth: 620, alignSelf: 'center' },
  eyebrow: { fontSize: fontScale(11), letterSpacing: 1.5, fontWeight: '600', color: uiPalette.blue, marginBottom: 10 },
  title: { fontSize: fontScale(32), fontWeight: '600', letterSpacing: -1, color: uiPalette.paper },
  intro: { fontSize: fontScale(16), lineHeight: fontScale(24), color: uiPalette.muted, marginTop: 12 },
  hero: { marginVertical: 18 },
  art: { width: '100%', height: 150 },
  noteText: { fontSize: fontScale(15), fontWeight: '600', color: uiPalette.paper },
  // ONB-10: read-only rows (icon + label + one line), not selectable tiles.
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, marginBottom: 8, borderRadius: responsiveBorderRadius.lg, borderWidth: 1, borderColor: uiPalette.raised, backgroundColor: uiPalette.surface },
  rowText: { flex: 1, gap: 4 },
  rowDetail: { fontSize: fontScale(14), lineHeight: fontScale(21), color: uiPalette.muted },
  beat: { marginTop: 14, gap: 4 },
  optionText: { fontSize: fontScale(13), fontWeight: '600', color: uiPalette.paper, textAlign: 'center' },
  detail: { fontSize: fontScale(15), lineHeight: fontScale(23), color: uiPalette.muted, marginVertical: 14 },
  story: { backgroundColor: uiPalette.surface, padding: 18, borderRadius: responsiveBorderRadius.lg, borderWidth: 1, borderColor: uiPalette.raised, marginTop: 24 },
  storyArt: { width: '100%', height: 145 },
  eventTitle: { fontSize: fontScale(20), fontWeight: '600', color: uiPalette.paper },
  people: { flexDirection: 'row', gap: 20, alignItems: 'flex-start', marginVertical: 24 },
  person: { flex: 1, backgroundColor: uiPalette.surface, padding: 9, borderRadius: responsiveBorderRadius.lg, borderWidth: 1, borderColor: uiPalette.raised, gap: 12 },
  // Not the selection colour: this card is the NEXT generation, not a choice,
  // and a teal border here read as a second 'selected' option (VIS-14).
  heir: { borderStyle: 'dashed', borderColor: uiPalette.muted },
  portraitFrame: { width: '100%', aspectRatio: 1 },
  portrait: { width: '100%', height: '100%', borderRadius: responsiveBorderRadius.md },
  // The shared onboarding CTA, so the intro and the wizard share one button.
  primary: { marginTop: 24 },
  footnote: { fontSize: fontScale(12), lineHeight: fontScale(18), color: uiPalette.muted, textAlign: 'center', marginTop: 12 },
});
