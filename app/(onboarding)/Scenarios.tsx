import { fontScale, responsivePadding, responsiveSpacing, scale } from '@/utils/scaling';
import { colors, uiPalette } from '@/lib/config/theme';
import { tier3 } from '@/lib/config/hierarchy';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import SegmentedControl from '@/components/ui/SegmentedControl';
import Sheet from '@/components/ui/Sheet';
import OnboardingScreenShellV2 from '@/components/onboarding/OnboardingScreenShellV2';
import OnboardingGlassHeader from '@/components/onboarding/OnboardingGlassHeader';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import OnboardingStepBar from '@/components/onboarding/OnboardingStepBar';
import ScenarioOptionCard, {
  type ChallengeScenarioCard,
  type ScenarioCard,
  isChallengeCard,
} from '@/components/onboarding/ScenarioOptionCard';
import { challengeArt } from '@/components/onboarding/entryArt';
import {
  getDifficultyLabel,
  SCENARIOS as CHALLENGE_SCENARIOS,
  Scenario as ChallengeScenarioDefinition,
} from '@/lib/scenarios/scenarioDefinitions';
import { scenarios as LIFE_PATH_SCENARIOS, Scenario as OnboardingScenario } from '@/src/features/onboarding/scenarioData';
import {
  applyChallengeSelectionToOnboardingState,
  applyLifePathSelectionToOnboardingState,
  canContinueFromScenarioSelection,
  challengeStartFromConditions,
  getInitialScenarioTab,
} from '@/src/features/onboarding/scenariosFlow';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { logOnboardingStepView } from '@/src/features/onboarding/onboardingAnalytics';
import { logger } from '@/utils/logger';
import { haptic } from '@/utils/haptics';

import { gameAlert } from '@/utils/gameAlert';

type TabType = 'life_paths' | 'challenges';

const SCENARIO_TABS: { key: TabType; label: string }[] = [
  { key: 'life_paths', label: 'Life Paths' },
  { key: 'challenges', label: 'Challenges' },
];

/** The words behind the header's info button, per tab. */
const TAB_INFO: Record<TabType, { title: string; body: string }> = {
  life_paths: {
    title: 'Life Paths',
    body: 'A life path sets your starting age, cash, study and what you own on day one.',
  },
  challenges: {
    title: 'Challenges',
    body: 'A challenge adds goals to your life. Meet them all before your first prestige to earn its gems.',
  },
};

const RECOMMENDED_SCENARIO_ID = 'food_courier';

// Display-only ordering so brand-new players see the gentlest starts first.
// (We sort a copy for rendering - the source `scenarios` array and every lookup
// by id are untouched.)
const LIFE_PATH_DIFFICULTY_RANK: Record<string, number> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

const rankLifePath = (scenario: OnboardingScenario): number => {
  // Pin the recommended beginner path to the very top, then easiest-first.
  if (scenario.id === RECOMMENDED_SCENARIO_ID) return -1;
  return LIFE_PATH_DIFFICULTY_RANK[scenario.difficulty] ?? 99;
};

const isChallengeDifficulty = (
  difficulty: unknown
): difficulty is ChallengeScenarioDefinition['difficulty'] => {
  return difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard' || difficulty === 'expert';
};

const fallbackDifficultyLabel = (difficulty: ChallengeScenarioDefinition['difficulty']): string => {
  switch (difficulty) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
    case 'expert':
      return 'Expert';
    default:
      return 'Unknown';
  }
};

const safeGetDifficultyLabel = (difficulty: ChallengeScenarioDefinition['difficulty']): string => {
  try {
    if (typeof getDifficultyLabel === 'function') {
      return getDifficultyLabel(difficulty);
    }
  } catch {
    // Fallback below.
  }
  return fallbackDifficultyLabel(difficulty);
};

// Module-scope so it is a STABLE reference. Creating it in the component body
// returned a fresh ScopedLogger every render, which invalidated the
// challengeScenarios `useMemo` (dep [log]) on every render and defeated the
// downstream ScenarioOptionCard memoization the Challenges tab relies on.
const log = logger.scope('Scenarios');

export default function Scenarios() {
  const router = useRouter();
  const navigation = useNavigation();
  const { state, setState } = useOnboarding();
  const [activeTab, setActiveTab] = useState<TabType>(getInitialScenarioTab(state.challengeScenarioId));
  // VIS-18: a first visit opens with the Recommended path already picked, as
  // the guidance line promises, so the CTA is live from the first frame. A
  // returning player (scenario or challenge already in the draft) keeps theirs.
  // Decided once, from the draft the screen opened with.
  const [recommendedPath] = useState(() =>
    state.scenario || state.challengeScenarioId
      ? undefined
      : LIFE_PATH_SCENARIOS.find((scenario) => scenario.id === RECOMMENDED_SCENARIO_ID)
  );
  const [infoOpen, setInfoOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    state.scenario?.id ?? recommendedPath?.id ?? null
  );

  useEffect(() => {
    logOnboardingStepView('Scenarios');
  }, []);

  // Mirror the preselection into the draft exactly as a tap would, so
  // Continue carries the same scenario the screen shows as selected.
  useEffect(() => {
    if (recommendedPath) {
      setState((prev) => (prev.scenario ? prev : applyLifePathSelectionToOnboardingState(prev, recommendedPath)));
    }
  }, [recommendedPath, setState]);

  const challengeScenarios = useMemo<ChallengeScenarioCard[]>(() => {
    if (!Array.isArray(CHALLENGE_SCENARIOS)) {
      log.warn('Challenge scenarios missing or invalid.');
      return [];
    }

    return CHALLENGE_SCENARIOS.map((challenge, index): ChallengeScenarioCard | null => {
      if (!challenge || typeof challenge !== 'object') {
        log.warn('Skipping invalid challenge scenario entry.', { index });
        return null;
      }

      const difficultyKey = isChallengeDifficulty(challenge.difficulty) ? challenge.difficulty : 'medium';
      const firstCondition = Array.isArray(challenge.winConditions)
        ? challenge.winConditions.find((condition) => typeof condition?.description === 'string')
        : undefined;
      const challengeIcon = typeof challenge.icon === 'string' ? challenge.icon : undefined;
      const challengeId =
        typeof challenge.id === 'string' && challenge.id.trim().length > 0
          ? challenge.id
          : `challenge-${index + 1}`;
      const challengeTitle =
        typeof challenge.name === 'string' && challenge.name.trim().length > 0
          ? challenge.name
          : `Challenge ${index + 1}`;
      const description =
        typeof challenge.description === 'string' && challenge.description.trim().length > 0
          ? challenge.description
          : 'Complete this challenge to earn bonus rewards.';
      const rewardGems = typeof challenge.rewards?.gems === 'number' ? challenge.rewards.gems : 0;

      return {
        id: challengeId,
        title: challengeTitle,
        difficulty: safeGetDifficultyLabel(difficultyKey),
        lifeGoal: firstCondition?.description || 'Complete the challenge',
        description,
        bonus: `Rewards: ${rewardGems} gems`,
        start: challengeStartFromConditions(challengeId, challenge.startingConditions),
        // The draft's `icon` field is a placeholder for a challenge; give it
        // the challenge's own studio-night object rather than a cartoon.
        icon: challengeArt(challengeId).base,
        isChallenge: true,
        difficultyKey,
        iconEmoji: challengeIcon,
        rewardGems,
      };
    }).filter((scenario): scenario is ChallengeScenarioCard => scenario !== null);
  }, []);

  // Easiest-first, recommended pinned to the top. Stable for equal ranks so the
  // original authored order is preserved within a difficulty tier.
  const sortedLifePaths = useMemo<OnboardingScenario[]>(
    () =>
      [...LIFE_PATH_SCENARIOS]
        .map((scenario, index) => ({ scenario, index }))
        .sort((a, b) => rankLifePath(a.scenario) - rankLifePath(b.scenario) || a.index - b.index)
        .map((entry) => entry.scenario),
    []
  );

  const currentScenarios: ScenarioCard[] = activeTab === 'life_paths' ? sortedLifePaths : challengeScenarios;

  const selectedScenario = useMemo(
    () => currentScenarios.find((scenario) => scenario.id === selectedId) ?? null,
    [currentScenarios, selectedId]
  );

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(onboarding)/MainMenu');
  }, [navigation, router]);

  // R3-C: Android hardware back → same handler as the on-screen back button.
  useHardwareBack(() => {
    handleBack();
    return true;
  });

  // R-perf: a single STABLE selection handler passed to the memoized scenario
  // cards. Takes the scenario object directly - each card is rendered from the
  // canonical list, so the old id-lookup + not-found Alert was redundant.
  const onSelectScenario = useCallback(
    (scenario: ScenarioCard) => {
      haptic.selection();
      setSelectedId(scenario.id);
      if (isChallengeCard(scenario)) {
        setState((prev) =>
          applyChallengeSelectionToOnboardingState(prev, scenario, challengeArt(scenario.id).base)
        );
      } else {
        setState((prev) => applyLifePathSelectionToOnboardingState(prev, scenario));
      }
    },
    [setState]
  );

  const continueToCustomize = () => {
    if (!canContinueFromScenarioSelection(selectedScenario)) {
      haptic.error();
      gameAlert('Pick a scenario', 'Choose a life path or challenge before continuing.');
      return;
    }
    haptic.medium();
    router.push('/(onboarding)/Customize');
  };

  return (
    <OnboardingScreenShellV2 quiet
      floatingButton={
        <OnboardingFloatingButton
          title="Continue to identity"
          onPress={continueToCustomize}
          disabled={!selectedScenario}
        />
      }
    >
      <OnboardingGlassHeader
        title="Choose Scenario"
        onBack={handleBack}
        onInfo={() => setInfoOpen(true)}
      />

      <OnboardingStepBar currentStep={1} totalSteps={3} />

      <Text style={styles.guidanceText}>
        {activeTab === 'life_paths'
          ? 'Pick how your life begins. New here? The path at the top is a good first life.'
          : 'Challenges add tougher goals and gem rewards - best once you know the game.'}
      </Text>

      {/* The shared neutral control, as Customize and Perks use (VIS2-10).
          This was a hand-rolled blue gradient pill that competed with the
          blue Continue button below. */}
      <SegmentedControl
        segments={SCENARIO_TABS}
        value={activeTab}
        onChange={setActiveTab}
        style={styles.tabContainer}
      />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        {currentScenarios.map((scenario) => (
          <ScenarioOptionCard
            key={scenario.id}
            scenario={scenario}
            isSelected={scenario.id === selectedId}
            isRecommended={!isChallengeCard(scenario) && scenario.id === RECOMMENDED_SCENARIO_ID}
            onSelect={onSelectScenario}
          />
        ))}

        {/* Clears the pinned "Continue" bar. */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* The header's info button: a centred sheet with the words, no icon square. */}
      <Sheet
        visible={infoOpen}
        onClose={() => setInfoOpen(false)}
        variant="center"
        title={TAB_INFO[activeTab].title}
        testID="scenarios-info-sheet"
      >
        <Text style={styles.infoBody}>{TAB_INFO[activeTab].body}</Text>
      </Sheet>
    </OnboardingScreenShellV2>
  );
}

const styles = StyleSheet.create({
  /**
   * Clearance for the pinned "Continue" bar. Scaled, not raw pixels - on a
   * small device a fixed 140 leaves the last card partly under the bar.
   */
  bottomSpacer: {
    height: scale(140),
  },
  tabContainer: {
    marginHorizontal: responsivePadding.large,
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  guidanceText: {
    fontSize: fontScale(13),
    fontWeight: '500',
    color: uiPalette.muted,
    textAlign: 'left',
    paddingHorizontal: responsivePadding.large,
    paddingBottom: responsiveSpacing.xs,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsivePadding.large,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.lg,
  },
  infoBody: {
    ...tier3,
    color: colors.dark.textSecondary,
  },
});
