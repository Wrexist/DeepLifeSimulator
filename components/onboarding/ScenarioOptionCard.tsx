/**
 * One life path or challenge on Choose Scenario (S1 O4, immersive Stage 9).
 *
 * A `DepthCard` with the option's studio-night object on the left third
 * (`HeroStage size="card"`) and the words on the right: title with one neutral
 * difficulty chip, the one line that says what the start does, then Age /
 * Cash / Study (and the gem reward for a challenge) as a `StatStrip`. About
 * 150 pt, so four options fit a 393 pt screen where one and a half used to.
 *
 * Selected = `DepthCard selected` (e2 + the accent tint border) and the
 * object's own glow part lights over `duration.reveal` (GlowMask's reveal;
 * Reduce Motion jumps). An object without a mask part just uses the selected
 * card. The description and the starting items / traits open under the row
 * only while selected, so the list stays scannable.
 *
 * Gone, on purpose: the BlurView + diagonal gradient shell (fake glass on a
 * content card), the 20% blue wash and the check disc (three signals for one
 * state), the "Recommended" pill over the art (now the kicker "Good first
 * life"), and the coloured caps difficulty chip (the word carries the
 * meaning, so the chip is neutral).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Backpack, Bike, Dumbbell, IdCard, Laptop, Shirt, Smartphone, Sparkles } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import StatStrip, { type StatTileProps } from '@/components/ui/StatStrip';
import HeroStage from '@/components/stage/HeroStage';
import { accent, colors, radius } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import type { Scenario as OnboardingScenario } from '@/src/features/onboarding/scenarioData';
import type { Scenario as ChallengeScenarioDefinition } from '@/lib/scenarios/scenarioDefinitions';
import { formatHudMoney } from '@/utils/moneyFormatting';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { challengeArt, lifePathArt, type EntryArt } from './entryArt';

const THEME = colors.dark;

export interface ChallengeScenarioCard extends OnboardingScenario {
  isChallenge: true;
  difficultyKey: ChallengeScenarioDefinition['difficulty'];
  iconEmoji?: string;
  rewardGems: number;
}

export type ScenarioCard = OnboardingScenario | ChallengeScenarioCard;

export const isChallengeCard = (scenario: ScenarioCard): scenario is ChallengeScenarioCard =>
  'isChallenge' in scenario && scenario.isChallenge === true;

/** The art for a card: a challenge reads the challenge map, a life path the life-path map. */
export function scenarioCardArt(scenario: ScenarioCard): EntryArt {
  return isChallengeCard(scenario) ? challengeArt(scenario.id) : lifePathArt(scenario.id);
}

/** "MEDIUM" / "medium" / "Medium" -> "Medium". */
export function sentenceCase(word: string): string {
  const w = word.trim();
  return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
}

/** Challenges store 'college', life paths 'College': show one spelling. */
export function formatTokenLabel(token: string): string {
  const spaced = token.replace(/_/g, ' ');
  return sentenceCase(spaced);
}

const formatEducationLabel = (education: string | undefined): string =>
  education ? formatTokenLabel(education) : 'None';

const ITEM_ICONS: Record<string, React.ComponentType<{ size?: number; color?: string }>> = {
  smartphone: Smartphone,
  driver_license: IdCard,
  business_suit: Shirt,
  suit: Shirt,
  gym_membership: Dumbbell,
  computer: Laptop,
  bike: Bike,
};

/**
 * Every goal a challenge needs, in authored order (OSM-4). The card used to show
 * only the first win condition, while the challenge needs all of them ("Meet
 * them all"): Academic Excellence read "Complete PhD" and hid "Become a
 * Research Scientist". Returns '' when no condition has a description.
 */
export function challengeGoalsLine(
  winConditions: readonly ({ description?: unknown } | null | undefined)[] | undefined,
): string {
  if (!Array.isArray(winConditions)) return '';
  return winConditions
    .map((c) => (c && typeof c.description === 'string' ? c.description.trim() : ''))
    .filter((d) => d.length > 0)
    .join(' · ');
}

/** The single line under the title: what the start does (life path) or every tracked goal (challenge). */
export function scenarioOneLiner(scenario: ScenarioCard): string {
  if (isChallengeCard(scenario)) {
    const label = scenario.lifeGoal.includes(' · ') ? 'Goals' : 'Goal';
    return `${label}: ${scenario.lifeGoal}`;
  }
  return scenario.bonus || scenario.description;
}

/**
 * The Cash tile. The width-bounded HUD format (at most 7 characters, K from
 * $10,000 inclusive), so $10,000 reads "$10K" in a four-column strip; the full
 * `formatMoney` only switches ABOVE 10,000 and printed "$10,…" (TXT-2).
 */
export function scenarioCashLabel(cash: number): string {
  return formatHudMoney(cash);
}

export interface ScenarioOptionCardProps {
  scenario: ScenarioCard;
  isSelected: boolean;
  isRecommended?: boolean;
  onSelect: (scenario: ScenarioCard) => void;
}

function ScenarioOptionCard({ scenario, isSelected, isRecommended = false, onSelect }: ScenarioOptionCardProps) {
  const challenge = isChallengeCard(scenario);
  const art = scenarioCardArt(scenario);
  const difficulty = sentenceCase(scenario.difficulty);

  const stats: StatTileProps[] = [
    { label: 'Age', value: scenario.start.age },
    { label: 'Cash', value: scenarioCashLabel(scenario.start.cash) },
    { label: 'Education', value: formatEducationLabel(scenario.start.education) },
  ];
  if (challenge) stats.push({ label: 'Gems', value: scenario.rewardGems });

  const items = scenario.start.items ?? [];
  const traits = scenario.start.traits ?? [];
  const theme = !challenge && scenario.lifeGoal && scenario.lifeGoal !== 'Any' ? scenario.lifeGoal : null;

  return (
    <DepthCard
      testID={`scenario-card-${scenario.id}`}
      selected={isSelected}
      padding="compact"
      onPress={() => onSelect(scenario)}
      accessibilityLabel={`${scenario.title}, ${difficulty} difficulty${isRecommended ? ', good first life' : ''}`}
    >
      <View style={styles.row}>
        <View style={styles.artColumn}>
          <HeroStage
            testID={`scenario-art-${scenario.id}`}
            source={art.base}
            masks={art.glow ? [{ part: art.glow.part, source: art.glow.source, active: isSelected }] : undefined}
            size="card"
            glow="none"
            idle="none"
            scrimEdges={false}
          />
        </View>
        <View style={styles.textColumn}>
          {isRecommended ? <Text style={styles.kicker}>Good first life</Text> : null}
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>
              {scenario.title}
            </Text>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{difficulty}</Text>
            </View>
          </View>
          <Text style={styles.oneLiner} numberOfLines={challenge ? undefined : 2}>
            {scenarioOneLiner(scenario)}
          </Text>
        </View>
      </View>
      {/* Full card width so every value fits whole ("$1,500", "High School"):
          squeezed into the text column they truncated to "$1,..." and "N...". */}
      <StatStrip items={stats} style={styles.stats} />

      {isSelected ? (
        <View style={styles.expanded} testID={`scenario-details-${scenario.id}`}>
          <Text style={styles.description}>{scenario.description}</Text>
          {theme ? <Text style={styles.meta}>Theme: {theme}</Text> : null}
          {items.length || traits.length ? (
            <View style={styles.tags}>
              {items.map((item) => {
                const Icon = ITEM_ICONS[item] ?? Backpack;
                return (
                  <View key={`item-${item}`} style={styles.tag}>
                    <Icon size={fontScale(12)} color={THEME.textSecondary} />
                    <Text style={styles.tagText}>{formatTokenLabel(item)}</Text>
                  </View>
                );
              })}
              {traits.map((trait) => (
                <View key={`trait-${trait}`} style={styles.tag}>
                  <Sparkles size={fontScale(12)} color={THEME.textSecondary} />
                  <Text style={styles.tagText}>{formatTokenLabel(trait)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </DepthCard>
  );
}

export default React.memo(ScenarioOptionCard);

const styles = StyleSheet.create({
  stats: { marginTop: responsiveSpacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rhythm.tight,
  },
  artColumn: {
    width: '32%',
  },
  textColumn: {
    flex: 1,
    gap: rhythm.micro,
  },
  kicker: {
    ...kicker,
    color: accent.brandText,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rhythm.micro,
  },
  title: {
    ...tier2,
    color: THEME.text,
    flexShrink: 1,
  },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceInset,
    paddingHorizontal: responsiveSpacing.xs,
    paddingVertical: scale(2),
  },
  chipText: {
    ...tier4,
    color: THEME.textSecondary,
  },
  oneLiner: {
    ...tier4,
    color: THEME.textMuted,
  },
  expanded: {
    marginTop: rhythm.tight,
    gap: rhythm.tight,
  },
  description: {
    ...tier3,
    color: THEME.textSecondary,
  },
  meta: {
    ...tier4,
    color: THEME.textMuted,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: rhythm.micro,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: rhythm.micro,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceInset,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(2),
  },
  tagText: {
    ...tier4,
    color: THEME.textSecondary,
  },
});
