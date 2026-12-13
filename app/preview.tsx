import { uiPalette, typography } from '@/lib/config/theme';
import React from 'react';
import { View, Text, StyleSheet, ScrollView, Platform, Pressable } from 'react-native';
import { Stack, router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setViewportOverride, responsiveBorderRadius, fontScale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

const PRESETS = [
  // iPhone SE and older
  { label: 'iPhone SE (375×667)', w: 375, h: 667 },
  { label: 'iPhone 6/7/8 (375×667)', w: 375, h: 667 },
  { label: 'iPhone 6/7/8 Plus (414×736)', w: 414, h: 736 },
  
  // iPhone X series
  { label: 'iPhone X/XS (375×812)', w: 375, h: 812 },
  { label: 'iPhone XR/XS Max (414×896)', w: 414, h: 896 },
  
  // iPhone 11/12/13 series
  { label: 'iPhone 11/12/13 (390×844)', w: 390, h: 844 },
  { label: 'iPhone 11/12/13 Pro Max (428×926)', w: 428, h: 926 },
  
  // iPhone 14/15 series
  { label: 'iPhone 14/15 (393×852)', w: 393, h: 852 },
  { label: 'iPhone 14/15 Plus (430×932)', w: 430, h: 932 },
  { label: 'iPhone 14/15 Pro (393×852)', w: 393, h: 852 },
  { label: 'iPhone 14/15 Pro Max (430×932)', w: 430, h: 932 },
  
  // iPhone 16 series (latest)
  { label: 'iPhone 16 (393×852)', w: 393, h: 852 },
  { label: 'iPhone 16 Plus (430×932)', w: 430, h: 932 },
  { label: 'iPhone 16 Pro (393×852)', w: 393, h: 852 },
  { label: 'iPhone 16 Pro Max (430×932)', w: 430, h: 932 },
  
  // iPad models
  { label: 'iPad 9/10 (768×1024)', w: 768, h: 1024 },
  { label: 'iPad Air (820×1180)', w: 820, h: 1180 },
  { label: 'iPad Pro 11" (834×1194)', w: 834, h: 1194 },
  { label: 'iPad Pro 12.9" (1024×1366)', w: 1024, h: 1366 },
  { label: 'iPad Mini (744×1133)', w: 744, h: 1133 },
  
  // Desktop resolutions
  { label: 'Desktop 1280', w: 1280, h: 800 },
  { label: 'Desktop 1440', w: 1440, h: 900 },
  { label: 'Desktop 1920', w: 1920, h: 1080 },
];

export default function Preview() {
  // P3: web-only viewport-preview dev tool. The nested <Stack> below references
  // the (tabs) group from inside a leaf route, which can throw on native
  // ("another navigator is already registered for this container"). Render
  // nothing on native so the route is harmless if ever opened on a device.
  //
  // This screen renders INSIDE the root tree: `app/_layout.tsx` wraps <Slot />
  // in SafeAreaProvider -> AppProviders (UIUX, Game, Toast, Onboarding, ...) and
  // renders <AchievementToast /> and <UIUXOverlay /> globally. This file used to
  // mount its own SafeAreaProvider + GameProvider + UIUXProvider +
  // OnboardingProvider and a second toast/overlay pair on top of those - a
  // SECOND, independent GameState living under the real one, so anything saved
  // from the previewed app wrote through a store the rest of the tree could not
  // see. Consume the ambient providers; never re-mount them.
  if (Platform.OS !== 'web') return null;

  const apply = (w?: number, h?: number) => {
    setViewportOverride(w, h);
    if (Platform.OS === 'web') {
      // Redirect to the main app with the new viewport
      router.replace('/(tabs)/home');
    }
  };

  return <PreviewContent apply={apply} />;
}

function PreviewContent({ apply }: { apply: (w?: number, h?: number) => void }) {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={[styles.statusBar, { height: insets.top }]} />
      
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Viewport Preview (web)</Text>

        <View style={styles.row}>
          {PRESETS.map(p => (
            <Pressable key={p.label} style={({ pressed }) => [styles.button, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => apply(p.w, p.h)}>
              <Text style={styles.buttonText}>{p.label}</Text>
            </Pressable>
          ))}
          <Pressable style={({ pressed }) => [styles.button, styles.reset, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => apply(undefined, undefined)}>
            <Text style={styles.buttonText}>Reset</Text>
          </Pressable>
        </View>

        {/* The app itself renders below with its full layout. */}
        <View style={styles.frameOuter}>
          <View style={styles.frame}>
            <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
          </View>
        </View>

        <Text style={styles.hint}>
          Tip: tap a preset to open the game at that resolution. You can also set ?w=393&h=852 in the URL.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: uiPalette.white,
  },
  statusBar: {
    backgroundColor: uiPalette.white,
  },
  container: { padding: 16, gap: 16 },
  title: { fontSize: fontScale(18), fontWeight: typography.weight.bold },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { backgroundColor: uiPalette.navy, paddingVertical: 10, paddingHorizontal: 12, borderRadius: responsiveBorderRadius.md },
  reset: { backgroundColor: uiPalette.slate },
  buttonText: { color: uiPalette.white, fontWeight: typography.weight.bold },
  frameOuter: {
    borderWidth: 1, borderColor: uiPalette.line, padding: 8, borderRadius: responsiveBorderRadius.lg, backgroundColor: uiPalette.paper
  },
  frame: { width: '100%', flex: 1 },
  hint: { opacity: 0.7, marginTop: 8 },
});
