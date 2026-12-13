import {
  fontScale,
  responsiveBorderRadius,
  responsivePadding,
  responsiveSpacing,
  scale,
} from '@/utils/scaling';
import { colors, uiPalette } from '@/lib/config/theme';
import { rhythm, tier3 } from '@/lib/config/hierarchy';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { useRouter, useNavigation } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { perks } from '@/src/features/onboarding/perksData';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
// Leaf contexts, not the @/contexts/GameContext barrel (avoids the production
// require-cycle from the barrel's eager `export * from './game'`).
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { getSatisfiedAchievementIds } from '@/lib/progress/earnedAchievements';
import { type MindsetId, type MindsetTrait, MINDSET_TRAITS } from '@/lib/mindset/config';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import OnboardingStepBar from '@/components/onboarding/OnboardingStepBar';
import OnboardingScreenShellV2 from '@/components/onboarding/OnboardingScreenShellV2';
import OnboardingGlassHeader from '@/components/onboarding/OnboardingGlassHeader';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import PerkOptionCard from '@/components/onboarding/PerkOptionCard';
import LockedPerkGrid from '@/components/onboarding/LockedPerkGrid';
import MindsetRow from '@/components/onboarding/MindsetRow';
import MindsetStage from '@/components/onboarding/MindsetStage';
import { mindsetHue } from '@/components/onboarding/mindsetHues';
import { useOnboardingFlowGuard } from '@/hooks/useOnboardingFlowGuard';
import { useStartLife } from '@/src/features/onboarding/useStartLife';

// Extracted modules
import {
  sortPerksByUnlockStatus,
  isPerkLocked,
  isPerkPermanent,
  getPerkUnlockRequirementText,
  startablePerkIds,
  type PerkDefinition,
} from '@/src/features/onboarding/perksFlow';
import { logOnboardingStepView } from '@/src/features/onboarding/onboardingAnalytics';

import { logger } from '@/utils/logger';
import { IAPService } from '@/services/IAPService';
import { gameAlert } from '@/utils/gameAlert';
import { cue } from '@/utils/cue';
import { PRESSED_OPACITY } from '@/lib/config/motion';

type TabType = 'perks' | 'mindset';

// Picked for a NEW player, whose early weeks are about getting by: Optimist's
// good weeks count for more, Frugal makes food and the market cheaper, and
// Workaholic lifts the first paycheck. Their effects are in MINDSET_EFFECTS
// (lib/mindset/effects.ts); the row lists them.
const RECOMMENDED_MINDSETS = ['optimist', 'frugal', 'workaholic'];

const log = logger.scope('Perks');

/** The muted line under a locked perk: the achievement that unlocks it. */
const lockedRequirement = (perk: PerkDefinition): string =>
  getPerkUnlockRequirementText(perk) || perk.requirement;

export default function Perks() {
  const { state, setState } = useOnboarding();
  // Perk unlock state comes from the LIVE achievement system. This used to select
  // `s.achievements` - the deprecated catalogue whose `completed` flag has no
  // writer - so all 20 perks were permanently locked. `getSatisfiedAchievementIds`
  // derives completion from each achievement's own progressSpec plus anything
  // already claimed, so it can only ever return MORE ids than the all-false array
  // it replaces: no perk a player could previously select becomes locked.
  //
  // R-perf: the selector derives a new array each call, so `shallowEqual` keeps
  // this screen from re-rendering on unrelated state changes (see useGameSelector).
  const earnedAchievementIds = useGameSelector(
    (s) => getSatisfiedAchievementIds(s),
    shallowEqual
  );
  const router = useRouter();
  const navigation = useNavigation();
  useOnboardingFlowGuard('Perks');

  useEffect(() => {
    logOnboardingStepView('Perks');
  }, []);

  const insets = useSafeAreaInsets();
  const selected = state.perks;
  const [permanentPerks, setPermanentPerks] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<TabType>('perks');
  const selectedMindset = state.mindset ?? null;
  const selectedTrait = useMemo(
    () => MINDSET_TRAITS.find((trait) => trait.id === selectedMindset) ?? null,
    [selectedMindset]
  );

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
    } else {
      router.replace('/(onboarding)/MainMenu');
    }
  }, [navigation, router]);

  // R3-C: Android hardware back → same handler as the on-screen back button.
  useHardwareBack(() => {
    handleBack();
    return true;
  });

  // Load permanent perks on mount
  useEffect(() => {
    const loadPermanentPerks = async () => {
      try {
        const perks = await IAPService.loadPermanentPerks();
        setPermanentPerks(perks);
        if (perks.length > 0) log.info('Loaded permanent perks', { perks });
      } catch (error) {
        log.error('Error loading permanent perks:', error);
      }
    };
    loadPermanentPerks();
  }, []);

  const [showLockedPerks, setShowLockedPerks] = useState(false);

  // Sorted perks using extracted logic
  const sortedPerks = useMemo(
    () => sortPerksByUnlockStatus(perks, permanentPerks, earnedAchievementIds),
    [earnedAchievementIds, permanentPerks]
  );

  // One pass, one predicate - the same `isPerkLocked` each card was asking
  // individually, so the shelf and the cards can never disagree.
  const { unlockedPerks, lockedPerks } = useMemo(() => {
    const unlocked: PerkDefinition[] = [];
    const locked: PerkDefinition[] = [];
    for (const perk of sortedPerks) {
      (isPerkLocked(perk, permanentPerks, earnedAchievementIds) ? locked : unlocked).push(perk);
    }
    return { unlockedPerks: unlocked, lockedPerks: locked };
  }, [sortedPerks, permanentPerks, earnedAchievementIds]);

  // Backdrop, entrance animation, and floating particles are all owned by
  // OnboardingScreenShellV2 now - no need to hand-roll them here.

  const toggle = useCallback((id: string) => {
    cue('select');
    setState((prev) => ({
      ...prev,
      perks: prev.perks.includes(id) ? prev.perks.filter((p) => p !== id) : [...prev.perks, id],
    }));
  }, [setState]);

  const selectMindset = useCallback(
    (id: MindsetId) => setState((prev) => ({ ...prev, mindset: prev.mindset === id ? null : id })),
    [setState]
  );

  // H-7 (R8): synchronous re-entry guard for the start flow. Without it, two
  // rapid taps both run the full buildNewGameState → forceSave → loadGame
  // pipeline against the same slot with two different random states, racing the
  // double-buffer writer and risking corruption of the brand-new save. Mirrors
  // The start ceremony lives in `useStartLife` (src/features/onboarding) -
  // ONE implementation, shared with MainMenu's quick-start door, which used to
  // route through this screen just to reach it. Extraction, not duplication:
  // the objection that a second path "can overwrite a save" is exactly why
  // there is still only one. It also loads permanent perks itself, closing a
  // race this screen had (a tap before the IAP load resolved built the life
  // with none of the player's purchased perks). 2026-09-01 UI audit.
  const { startLife, isStarting } = useStartLife();
  const start = useCallback(() => {
    // Only what the screen shows as selected AND unlocked: a draft perk that
    // reads as locked now (or is already permanent) must not be applied.
    const startable = startablePerkIds(selected, perks, permanentPerks, earnedAchievementIds);
    startLife({ selectedPerks: startable, selectedMindset, origin: 'Perks' });
  }, [startLife, selected, selectedMindset, permanentPerks, earnedAchievementIds]);

  const floatingStartButton = (
    <OnboardingFloatingButton
      title="Start your life"
      onPress={start}
      loading={isStarting}
    />
  );

  return (
    <OnboardingScreenShellV2 quiet floatingButton={floatingStartButton}>
        <OnboardingGlassHeader
          title="Choose perks"
          onBack={handleBack}
          onInfo={() =>
            gameAlert(
              'Perks & Mindset',
              'Perks give small head-starts and mostly unlock by earning achievements as you play - so most will be locked on your first game, which is normal. A mindset is one optional trait that shapes your whole life - your pay, your relationships, your money - with one upside and one downside. Both are optional: tap "Start your life" whenever you are ready.'
            )
          }
        />

        <OnboardingStepBar currentStep={3} totalSteps={3} />

        <Text style={styles.guidanceText}>
          {activeTab === 'perks'
            ? 'Optional. Most perks unlock as you earn achievements - new players can just tap "Start your life".'
            : 'Optional. A mindset shapes your whole life with one upside and one downside. Skip it if you’re not sure.'}
        </Text>

        {/* The shared neutral control, as Customize and Scenarios use
            (VIS2-10). The count that used to sit in a blue/purple badge now
            rides in the label. */}
        <SegmentedControl
          segments={[
            { key: 'perks', label: selected.length > 0 ? `Perks · ${selected.length}` : 'Perks' },
            { key: 'mindset', label: selectedMindset ? 'Mindset · 1' : 'Mindset' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          style={styles.tabContainer}
        />

        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={{ paddingTop: responsiveSpacing.sm }}
          showsVerticalScrollIndicator={true}
        >
          <View style={styles.scrollContent}>
            {activeTab === 'perks' ? (
              <View style={styles.perksContainer}>
                {/* Unlocked first, then ONE row for the locked ones. On a first
                    run 20 of the 21 perks are achievement-locked, so rendering
                    them all inline made the screen a wall of things the player
                    cannot have - the same defect as the launcher's dimmed
                    locked tiles, fixed the same way (2026-09-01 UI audit).
                    Nothing is hidden: the shelf opens to the full list with
                    each perk's unlock requirement. */}
                {/* A first life has no perks yet, and the screen used to be one
                    "Locked (20)" row on an empty page - it read as broken
                    (tester pass, 2026-10-10). Say what this step is for and
                    that skipping it is the normal path. */}
                {unlockedPerks.length === 0 ? (
                  <View style={styles.noPerksCard}>
                    <Text style={styles.noPerksTitle}>No perks yet, and that's fine</Text>
                    <Text style={styles.noPerksBody}>
                      Perks are starting bonuses you unlock by earning achievements. Play your first life,
                      and the next one can start stronger. Tap "Start your life" to begin.
                    </Text>
                  </View>
                ) : null}
                {unlockedPerks.map((perk) => (
                  <PerkOptionCard
                    key={perk.id}
                    perk={perk}
                    isSelected={selected.includes(perk.id)}
                    isPermanent={isPerkPermanent(perk.id, permanentPerks)}
                    onToggle={toggle}
                  />
                ))}
                {lockedPerks.length > 0 ? (
                  <>
                    <Pressable
                      testID="locked-perks-shelf"
                      onPress={() => { setShowLockedPerks((v) => !v); }}
                      style={({ pressed }) => [styles.lockedShelf, pressed && { opacity: PRESSED_OPACITY }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Locked perks, ${lockedPerks.length}`}
                      accessibilityHint="Shows perks you have not unlocked yet, and how to unlock them"
                      accessibilityState={{ expanded: showLockedPerks }}
                    >
                      <Text style={styles.lockedShelfLabel}>
                        Locked ({lockedPerks.length})
                      </Text>
                      <Text style={styles.lockedShelfAction}>
                        {showLockedPerks ? 'Hide' : 'Show'}
                      </Text>
                      {showLockedPerks ? (
                        <ChevronUp size={scale(16)} color={colors.dark.textSecondary} />
                      ) : (
                        <ChevronDown size={scale(16)} color={colors.dark.textSecondary} />
                      )}
                    </Pressable>
                    {showLockedPerks ? (
                      <LockedPerkGrid perks={lockedPerks} requirementFor={lockedRequirement} />
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : (
              <View style={styles.perksContainer}>
                {/* The one stage: the player's own character, lit by the
                    chosen Mindset (S1 O6). */}
                <MindsetStage
                  hue={mindsetHue(selectedMindset)}
                  avatar={state.avatar}
                  avatarId={state.avatarId}
                  sex={state.sex === 'random' ? undefined : state.sex}
                  age={state.scenario?.start.age}
                  caption={
                    selectedTrait
                      ? `${selectedTrait.name} mindset`
                      : 'No mindset picked. Each one lights your life a little differently.'
                  }
                />
                <View style={styles.mindsetList}>
                  {MINDSET_TRAITS.map((trait: MindsetTrait) => (
                    <MindsetRow
                      key={trait.id}
                      trait={trait}
                      isSelected={selectedMindset === trait.id}
                      isRecommended={RECOMMENDED_MINDSETS.includes(trait.id)}
                      onSelect={selectMindset}
                    />
                  ))}
                </View>

                {selectedMindset && (
                  <Pressable
                    style={({ pressed }) => [styles.clearButton, pressed && { opacity: PRESSED_OPACITY }]}
                    accessibilityRole="button"
                    onPress={() => setState(prev => ({ ...prev, mindset: null }))}
                  >
                    <Text style={styles.clearButtonText}>
                      Clear mindset
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            <View style={{ height: scale(140) + insets.bottom }} />
          </View>
        </ScrollView>

    </OnboardingScreenShellV2>
  );
}

const styles = StyleSheet.create({
  guidanceText: {
    fontSize: fontScale(13),
    fontWeight: '500',
    color: uiPalette.muted,
    textAlign: 'left',
    paddingHorizontal: responsivePadding.large,
    paddingBottom: responsiveSpacing.xs,
  },
  scrollContainer: { flex: 1 },
  scrollContent: { paddingBottom: responsiveSpacing.xl },

  noPerksCard: {
    alignItems: 'flex-start',
    gap: rhythm.tight,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.dark.border,
    backgroundColor: colors.dark.surface,
  },
  noPerksTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.paper,
  },
  noPerksBody: {
    fontSize: fontScale(13),
    lineHeight: fontScale(19),
    color: uiPalette.muted,
  },
  lockedShelf: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rhythm.tight,
    minHeight: scale(44),
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.md,
    borderWidth: 1,
    borderColor: colors.dark.border,
    backgroundColor: colors.dark.surface,
  },
  lockedShelfLabel: {
    ...tier3,
    flex: 1,
    color: colors.dark.text,
  },
  lockedShelfAction: {
    ...tier3,
    color: colors.dark.textSecondary,
  },
  perksContainer: {
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsivePadding.large,
    paddingBottom: responsiveSpacing.lg,
  },
  mindsetList: {
    gap: responsiveSpacing.sm,
  },
  tabContainer: {
    marginHorizontal: responsivePadding.large,
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  clearButton: {
    alignSelf: 'flex-start',
    minHeight: scale(44),
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
    marginTop: responsiveSpacing.xs,
  },
  clearButtonText: {
    ...tier3,
    color: colors.dark.textSecondary,
  },
});
