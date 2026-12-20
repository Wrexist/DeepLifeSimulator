import { responsiveSpacing as layoutSpace ,
  fontScale,
  responsivePadding,
  responsiveSpacing,
} from '@/utils/scaling';
import OnboardingGlassHeader from '@/components/onboarding/OnboardingGlassHeader';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { bustFor } from '@/components/avatar/BustAvatar';
import PortraitPicker from '@/components/onboarding/PortraitPicker';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { isPortraitId, randomPortrait, type PortraitId } from '@/lib/avatar/portraits';
import { PORTRAIT_PRESETS } from '@/lib/avatar/portraitPresets';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, radius } from '@/lib/config/theme';
import { tier2, tier4 } from '@/lib/config/hierarchy';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  useWindowDimensions,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import OnboardingScreenShellV2 from '@/components/onboarding/OnboardingScreenShellV2';
import OnboardingStepBar from '@/components/onboarding/OnboardingStepBar';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import AppearanceEditor from '@/components/onboarding/AppearanceEditor';
import PortraitStage, { PORTRAIT_SIZE } from '@/components/onboarding/PortraitStage';
import { generateRandomName } from '@/src/features/onboarding/nameData';
import {
  applyIdentityDraftToOnboardingState,
  canContinueFromIdentityDraft,
  identityDraftFromEditor,
  IdentitySexuality,
  shouldGenerateInitialIdentityName,
  shouldRegenerateIdentityNameForSexChange,
} from '@/src/features/onboarding/customizeIdentity';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { logOnboardingStepView } from '@/src/features/onboarding/onboardingAnalytics';
import { useOnboardingFlowGuard } from '@/hooks/useOnboardingFlowGuard';
import { decodeAvatar, encodeAvatar } from '@/lib/avatar/encode';
import { pickersFor } from '@/lib/avatar/pickers';
import { randomAvatar } from '@/lib/avatar/random';
import type { AvatarConfig, AvatarSex } from '@/lib/avatar/types';

import { gameAlert } from '@/utils/gameAlert';
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';


type SexualityOption = IdentitySexuality;

/**
 * Per-field cap on the player's typed name. Both fields were unbounded, so a
 * pasted paragraph became the character's name and then flowed into every
 * surface that renders it - the HUD, the ID card, the obituary, save-slot
 * metadata. Pulse caps a whole display name at 40 (ProfileEditModal); first +
 * last at 20 each keeps the same total budget. `onboardingValidation` only
 * requires the names be non-empty, so nothing downstream contradicts this.
 */
const NAME_MAX_LENGTH = 20;

const SEX_OPTIONS: { value: AvatarSex; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

const SEXUALITY_OPTIONS: { value: SexualityOption; label: string }[] = [
  { value: 'straight', label: 'Straight' },
  { value: 'gay', label: 'Gay' },
  { value: 'bi', label: 'Bisexual' },
];

/**
 * "Random" is an ACTION here, not a stored value.
 *
 * The old screen persisted `sex: 'random'` and resolved it later from whichever
 * portrait the player happened to tap, which meant appearance and gameplay sex
 * could disagree and the name generator had to chase the face. A vector face
 * has to be drawn for a concrete sex anyway, so an unresolved sex has nowhere
 * to live - it is resolved once, on mount, and the Randomize button re-rolls
 * appearance WITHOUT flipping it. Sex changing under the player mid-edit reads
 * as a bug, however random they asked the rest to be.
 */
function resolveInitialSex(stored: 'male' | 'female' | 'random' | undefined): AvatarSex {
  if (stored === 'male' || stored === 'female') return stored;
  return Math.random() < 0.5 ? 'male' : 'female';
}

export default function Customize() {
  const router = useRouter();
  const { width, fontScale: systemFontScale } = useWindowDimensions();
  const wideIdentity = width >= 600 && systemFontScale <= 1.3;
  const lastNameInput = useRef<TextInput>(null);
  const navigation = useNavigation();
  const { state, setState } = useOnboarding();
  useOnboardingFlowGuard('Customize');

  useEffect(() => {
    logOnboardingStepView('Customize');
  }, []);

  const [firstName, setFirstName] = useState(state.firstName || '');
  const [lastName, setLastName] = useState(state.lastName || '');
  const reducedMotion = useReducedMotion();
  // Resolved ONCE. The portrait, the custom avatar and the generated name all
  // read from this; each used to roll its own coin, so a fresh character could
  // open with a male name over a feminine face.
  const [initialSex] = useState<AvatarSex>(() => resolveInitialSex(state.sex));
  const [portraitId, setPortraitId] = useState<PortraitId>(() => isPortraitId(state.avatarId) ? state.avatarId : randomPortrait(undefined, Math.random(), initialSex));
  // True once the player picks a portrait themselves; until then a sex change
  // re-picks a matching one rather than leaving the dice's choice behind.
  const portraitChosen = useRef(isPortraitId(state.avatarId));
  const [artMode, setArtMode] = useState<'portrait' | 'custom'>(() => state.avatar && !isPortraitId(state.avatarId) ? 'custom' : 'portrait');
  const [sex, setSex] = useState<AvatarSex>(initialSex);
  const [sexuality, setSexuality] = useState<SexualityOption>(state.sexuality || 'straight');
  const [avatar, setAvatar] = useState<AvatarConfig>(
    () => decodeAvatar(state.avatar) ?? randomAvatar(initialSex)
  );
  const [activeCategory, setActiveCategory] = useState(0);
  const lastAutoGeneratedSex = useRef<AvatarSex | null>(null);

  const categories = useMemo(() => pickersFor(sex), [sex]);

  // Facial hair drops out of the list on a feminine face, so an index held from
  // the previous sex can point past the end.
  const category = categories[Math.min(activeCategory, categories.length - 1)];

  const scenarioAge = state.scenario?.start?.age ?? 18;

  // The age scrubber's tick, or null for the starting age. PREVIEW ONLY: the
  // hero re-renders at this age; the character still starts at `scenarioAge`
  // (nothing here reaches the draft or the save).
  const [previewAge, setPreviewAge] = useState<number | null>(null);
  const heroAge = previewAge ?? scenarioAge;
  const handlePreviewAge = useCallback((next: number | null) => {
    setPreviewAge(next);
  }, []);

  /**
   * The hero pops whenever the face changes - a randomize, or any picker tap.
   * Without it a tap swaps the art instantly and the screen feels inert; the
   * pop is what makes an edit feel like it landed.
   */
  const pop = useRef(new Animated.Value(1)).current;
  const entrance = useRef(new Animated.Value(0)).current;
  const avatarKey = useMemo(() => encodeAvatar(avatar) + sex, [avatar, sex]);
  const firstRender = useRef(true);

  useEffect(() => {
    Animated.timing(entrance, {
      toValue: 1,
      duration: reducedMotion ? 0 : 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [entrance, reducedMotion]);

  useEffect(() => {
    // Skip the mount, or the entrance and the pop fight each other.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (reducedMotion) { pop.setValue(1); return; }
    pop.setValue(0.97);
    Animated.spring(pop, {
      toValue: 1,
      friction: 5,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [avatarKey, portraitId, pop, reducedMotion]);

  // Mount-only. This used to re-run on every keystroke, so a player who
  // cleared both name fields to type their own had a random name re-filled
  // under their cursor the moment both were empty (ONB-6).
  const initialNameDone = useRef(false);
  useEffect(() => {
    if (initialNameDone.current) return;
    initialNameDone.current = true;
    if (!shouldGenerateInitialIdentityName(firstName, lastName)) return;
    const randomName = generateRandomName(sex);
    setFirstName(randomName.firstName);
    setLastName(randomName.lastName);
    lastAutoGeneratedSex.current = sex;
  }, [firstName, lastName, sex]);

  // Mirror the identity into the onboarding draft as it is edited, not only on
  // Continue. The draft exists so a player who goes Back to change their start,
  // or whose app is reaped mid-creation, returns to the character they built -
  // but name, sex, portrait and face only ever reached it on Continue, so Back
  // re-rolled all of them (ONB-5). The context debounces its own persistence.
  useEffect(() => {
    setState((prev) =>
      applyIdentityDraftToOnboardingState(
        prev,
        identityDraftFromEditor({ firstName, lastName, sex, sexuality, artMode, portraitId, avatar })
      )
    );
  }, [firstName, lastName, sex, sexuality, artMode, portraitId, avatar, setState]);

  useEffect(() => {
    if (
      !shouldRegenerateIdentityNameForSexChange({
        sex,
        firstName,
        lastName,
        lastAutoGeneratedSex: lastAutoGeneratedSex.current,
      })
    ) {
      return;
    }
    const randomName = generateRandomName(sex);
    setFirstName(randomName.firstName);
    setLastName(randomName.lastName);
    lastAutoGeneratedSex.current = sex;
  }, [firstName, lastName, sex]);

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(onboarding)/MainMenu');
  }, [navigation, router]);

  // R3-C: the Android hardware back button shares the handler so a system
  // gesture doesn't drop the player onto a blank screen.
  useHardwareBack(() => {
    handleBack();
    return true;
  });

  const handleShuffleName = useCallback(() => {
    cue('select');
    const randomName = generateRandomName(sex);
    setFirstName(randomName.firstName);
    setLastName(randomName.lastName);
    lastAutoGeneratedSex.current = sex;
  }, [sex]);

  const handleRandomizeFace = useCallback(() => {
    cue('select');
    if (artMode === 'portrait') setPortraitId(previous => randomPortrait(previous, Math.random(), sex));
    else setAvatar(randomAvatar(sex));
  }, [sex, artMode]);

  const handleSelectOption = useCallback(
    (index: number) => {
      cue('select');
      setAvatar((prev) => ({ ...prev, [category.field]: index }));
    },
    [category.field]
  );

  // The colour that belongs to the open category (hair colour on Hair, outfit
  // colour on Outfit). Writes a DIFFERENT field from `handleSelectOption`,
  // which is the whole reason it is a separate handler rather than a flag.
  const handleSelectTint = useCallback(
    (index: number) => {
      cue('select');
      const field = category.tint?.field;
      if (!field) return;
      setAvatar((prev) => ({ ...prev, [field]: index }));
    },
    [category.tint?.field]
  );

  const handleSexChange = useCallback((next: AvatarSex) => {
    cue('select');
    setSex(next);
    if (!portraitChosen.current) setPortraitId(previous => randomPortrait(previous, Math.random(), next));
    // Facial hair is never drawn on a feminine face; clearing it here stops a
    // beard chosen as male from lingering invisibly in the saved config.
    setAvatar((prev) => (next === 'female' ? { ...prev, facialHair: 0 } : prev));
  }, []);

  // Switching to Custom starts from the portrait on screen, so the first tweak
  // edits THAT face instead of swapping in an unrelated random one (VIS-15).
  // Only while the player has not customized yet: a face they already built
  // in Custom is kept when they peek at the portraits and come back.
  const customTouched = useRef(Boolean(state.avatar) && !isPortraitId(state.avatarId));
  const handleArtModeChange = useCallback((next: 'portrait' | 'custom') => {
    if (next === 'custom' && !customTouched.current) {
      setAvatar({ ...PORTRAIT_PRESETS[portraitId] });
    }
    if (next === 'custom') customTouched.current = true;
    setArtMode(next);
  }, [portraitId]);

  const handleFirstNameChange = useCallback((value: string) => {
    lastAutoGeneratedSex.current = null;
    setFirstName(value);
  }, []);

  const handleLastNameChange = useCallback((value: string) => {
    lastAutoGeneratedSex.current = null;
    setLastName(value);
  }, []);

  const handleContinue = useCallback(() => {
    if (!state.scenario) {
      signalRefusal();
      gameAlert('Missing Scenario', 'Choose a scenario before customizing identity.');
      router.replace('/(onboarding)/Scenarios');
      return;
    }

    if (!canContinueFromIdentityDraft({ firstName, lastName })) {
      signalRefusal();
      gameAlert('Missing Name', 'Enter both first and last name to continue.');
      return;
    }

    // A legacy pool id is never written for a new life: `avatarId` is either
    // the portrait on screen or nothing, and `avatar` is the face shown.
    setState((prev) =>
      applyIdentityDraftToOnboardingState(
        prev,
        identityDraftFromEditor(
          { firstName, lastName, sex, sexuality, artMode, portraitId, avatar },
          { trim: true }
        )
      )
    );
    // Ambitions left the wizard: it was optional, and `AmbitionPickerCard` on
    // Home is a strictly better place to choose one - by then the player has
    // context for the choice instead of guessing at systems they have not met
    // (2026-09-01 UI audit §2 item 7). It renders whenever `ambitionId` is
    // unset, so nothing is lost by not asking here.
    router.push('/(onboarding)/Perks');
  }, [avatar, artMode, portraitId, firstName, lastName, router, setState, sex, sexuality, state.scenario]);

  const fullName = `${firstName || 'Unnamed'} ${lastName || ''}`.trim();

  return (
    <OnboardingScreenShellV2 quiet footerInFlow
      floatingButton={
        <OnboardingFloatingButton title="Continue to perks" onPress={handleContinue} />
      }
    >
      {/* Same header as Choose Scenario and Choose Perks either side of it -
          this step used the in-game AppHeader and read as a different app. */}
      <OnboardingGlassHeader
        title="Create character"
        onBack={handleBack}
        onInfo={() => gameAlert('Create your character', 'Choose an illustrated portrait or edit a custom avatar. Custom features age with your life and can be inherited by children. Name, sex and sexuality shape relationships, not difficulty.')}
      />

      <OnboardingStepBar currentStep={2} totalSteps={3} />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="on-drag"
      >
        {/* ── The portrait stage: the live face on the plinth ──────────── */}
        <PortraitStage
          name={fullName}
          onShuffleName={handleShuffleName}
          onRandomize={handleRandomizeFace}
          previewAge={previewAge}
          startAge={scenarioAge}
          onPreviewAge={handlePreviewAge}
          avatar={
            <Animated.View
              style={{
                opacity: entrance,
                // Two stacked scales rather than Animated.multiply: they
                // compose the same way, and multiply is not part of the
                // React Native surface the render tests mock.
                transform: [
                  { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
                  { scale: pop },
                ],
              }}
            >
              <CharacterAvatar
                source={{ avatar: encodeAvatar(avatar), avatarId: artMode === 'portrait' ? portraitId : undefined }}
                sex={sex}
                age={heroAge}
                size={PORTRAIT_SIZE}
                alive
                figure
              />
            </Animated.View>
          }
        />

        {/* ── Appearance: one control for Portraits / Custom ───────────── */}
        <SegmentedControl segments={[{ key: 'portrait', label: 'Portraits' }, { key: 'custom', label: 'Custom' }]} value={artMode} onChange={handleArtModeChange} />
        <View style={styles.sectionCard}>
              {/* Honest about what the figure can show: it is the closest of a
                  fixed set of sculpted busts (lib/avatar/bust.ts), so some
                  choices change only the thumbnails. */}
              {artMode === 'custom' && bustFor(avatar, heroAge, sex) ? (
                <Text style={styles.helperText} testID="customize-bust-hint">
                  Your figure is the closest sculpted match. Eyes, mouth, glasses and outfit show in the previews only.
                </Text>
              ) : null}
              {artMode === 'portrait' ? <PortraitPicker value={portraitId} onChange={id => { cue('select'); portraitChosen.current = true; setPortraitId(id); }} /> : <AppearanceEditor
                  avatar={avatar} sex={sex} age={scenarioAge} categories={categories}
                  activeIndex={activeCategory} onChangeCategory={setActiveCategory}
                  onSelectOption={handleSelectOption} onSelectTint={handleSelectTint}
                />}
            </View>

        {/* ── Identity ─────────────────────────────────────────────────── */}
        <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Identity</Text>

              <View style={[styles.nameRow, wideIdentity && styles.nameRowWide]}>
                <View style={[styles.nameField, wideIdentity && styles.nameFieldWide]}>
                  <Text style={styles.inputLabel}>First name</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      accessibilityLabel="First name"
                      autoComplete="given-name"
                      autoCapitalize="words"
                      returnKeyType="next"
                      submitBehavior="submit"
                      blurOnSubmit={false}
                      onSubmitEditing={() => lastNameInput.current?.focus()}
                      placeholder="Enter first name"
                      placeholderTextColor={colors.dark.textMuted}
                      style={styles.inputText}
                      value={firstName}
                      onChangeText={handleFirstNameChange}
                      maxLength={NAME_MAX_LENGTH}
                    />
                  </View>
                </View>

                <View style={[styles.nameField, wideIdentity && styles.nameFieldWide]}>
                  <Text style={styles.inputLabel}>Last name</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      ref={lastNameInput}
                      accessibilityLabel="Last name"
                      autoComplete="family-name"
                      autoCapitalize="words"
                      returnKeyType="done"
                      onSubmitEditing={Keyboard.dismiss}
                      placeholder="Enter last name"
                      placeholderTextColor={colors.dark.textMuted}
                      style={styles.inputText}
                      value={lastName}
                      onChangeText={handleLastNameChange}
                      maxLength={NAME_MAX_LENGTH}
                    />
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Sex</Text>
              <SegmentedControl<AvatarSex>
                segments={SEX_OPTIONS.map((option) => ({ key: option.value, label: option.label }))}
                value={sex}
                onChange={handleSexChange}
              />

              <Text style={styles.fieldLabel}>Sexuality</Text>
              <SegmentedControl<SexualityOption>
                segments={SEXUALITY_OPTIONS.map((option) => ({ key: option.value, label: option.label }))}
                value={sexuality}
                onChange={(next) => {
                  cue('select');
                  setSexuality(next);
                }}
              />

              <Text style={styles.helperText}>
                Sex and sexuality shape your story and relationships - not difficulty.
              </Text>
            </View>

      </ScrollView>
    </OnboardingScreenShellV2>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    gap: layoutSpace.compact,
    paddingHorizontal: responsivePadding.horizontal,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.lg,
  },
  sectionCard: {
    padding: layoutSpace.compact,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.dark.border,
    backgroundColor: colors.dark.surface,
    gap: layoutSpace.compact,
  },
  sectionTitle: {
    ...tier2,
    color: colors.dark.text,
  },
  nameRowWide: { flexDirection: 'row' },
  nameFieldWide: { flex: 1, minWidth: 0 },
  nameRow: {
    gap: responsiveSpacing.sm,
  },
  nameField: {
    gap: responsiveSpacing.xs,
  },
  inputLabel: {
    ...tier4,
    color: colors.dark.textSecondary,
  },
  inputWrap: {
    backgroundColor: colors.dark.surfaceInset,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.dark.border,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.sm,
  },
  inputText: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: colors.dark.text,
  },
  fieldLabel: {
    ...tier4,
    color: colors.dark.textSecondary,
    marginTop: responsiveSpacing.xs,
  },
  helperText: {
    ...tier4,
    color: colors.dark.textMuted,
    marginTop: responsiveSpacing.xs,
  },
});
