/**
 * Immersive Stage 9, Choose Scenario and Choose Perks (S1 O4, O6): the
 * behaviour the redesign added, pinned on what the cards and screens render.
 *
 *   O4  a scenario card is a DepthCard with its object on a HeroStage; picking
 *       it lifts the card and lights the object's own glow part; details and
 *       tags open only while selected; recommended is a kicker, difficulty a
 *       neutral word chip; the info button opens a centred Sheet
 *   O6  Mindsets are rows (name, upside, downside) under one stage where the
 *       player's avatar is lit in the Mindset's hue; earned perks are lit
 *       objects, locked perks a 4-column grid of silhouettes
 */
import React from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import ScenarioOptionCard, {
  scenarioOneLiner,
  sentenceCase,
  type ChallengeScenarioCard,
} from '@/components/onboarding/ScenarioOptionCard';
import PerkOptionCard, { perkBenefitLine } from '@/components/onboarding/PerkOptionCard';
import LockedPerkGrid, { LOCKED_PERK_SIZE } from '@/components/onboarding/LockedPerkGrid';
import MindsetRow, { mindsetTradeOff } from '@/components/onboarding/MindsetRow';
import MindsetStage, { MINDSET_AVATAR_SIZE } from '@/components/onboarding/MindsetStage';
import { ENTRY_SILHOUETTE } from '@/components/onboarding/EntryObject';
import { MINDSET_HUES } from '@/components/onboarding/mindsetHues';
import { lifePathArt } from '@/components/onboarding/entryArt';
import Scenarios from '@/app/(onboarding)/Scenarios';
import Perks from '@/app/(onboarding)/Perks';
import GlowMask from '@/components/stage/GlowMask';
import HeroStage from '@/components/stage/HeroStage';
import Glow from '@/components/stage/Glow';
import Sheet from '@/components/ui/Sheet';
import DepthCard from '@/components/ui/DepthCard';
import StatStrip from '@/components/ui/StatStrip';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { scenarios } from '@/src/features/onboarding/scenarioData';
import { perks } from '@/src/features/onboarding/perksData';
import { MINDSET_TRAITS } from '@/lib/mindset/config';
import { studioNightArt } from '@/components/stage/studioNightArt';

const lifePath = (id: string) => scenarios.find((s) => s.id === id)!;
const perk = (id: string) => perks.find((p) => p.id === id)!;
const trait = (id: string) => MINDSET_TRAITS.find((t) => t.id === id)!;

const flatten = (style: unknown): Record<string, unknown> => {
  if (!style) return {};
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
};
const textOf = (root: ReactTestInstance) =>
  root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);

describe('O4 - the scenario card', () => {
  it('is a DepthCard with the object on a HeroStage and Age / Cash / Study as a StatStrip', () => {
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={lifePath('tech_prodigy')} isSelected={false} onSelect={() => undefined} />,
    );
    const root = renderer.root;
    expect(root.findAllByType(DepthCard)).toHaveLength(1);
    const stage = root.findByType(HeroStage);
    expect(stage.props.size).toBe('card');
    expect(stage.props.source).toBe(studioNightArt.laptop.base);
    // No decorative pool: the only light is the selected state.
    expect(stage.props.glow).toBe('none');
    const strip = root.findByType(StatStrip);
    expect(strip.props.items.map((i: { label: string }) => i.label)).toEqual(['Age', 'Cash', 'Study']);
    unmount();
  });

  it('selecting lights the object\'s own glow part and lifts the card', () => {
    const onSelect = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={lifePath('tech_prodigy')} isSelected={false} onSelect={onSelect} />,
    );
    const parts = () => renderer.root.findByType(GlowMask).props.parts;
    expect(parts()).toEqual([expect.objectContaining({ part: 'screen', active: false })]);
    expect(renderer.root.findByType(DepthCard).props.selected).toBe(false);

    act(() => renderer.root.findByProps({ testID: 'scenario-card-tech_prodigy' }).props.onPress());
    expect(onSelect).toHaveBeenCalledWith(lifePath('tech_prodigy'));

    act(() =>
      renderer.update(
        <ScenarioOptionCard scenario={lifePath('tech_prodigy')} isSelected onSelect={onSelect} />,
      ),
    );
    expect(parts()).toEqual([expect.objectContaining({ part: 'screen', active: true })]);
    expect(renderer.root.findByType(DepthCard).props.selected).toBe(true);
    unmount();
  });

  it('an object with no mask part relies on the selected card alone', () => {
    expect(lifePathArt('fitness_enthusiast').glow).toBeNull();
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={lifePath('fitness_enthusiast')} isSelected onSelect={() => undefined} />,
    );
    expect(renderer.root.findAllByType(GlowMask)).toHaveLength(0);
    expect(renderer.root.findByType(DepthCard).props.selected).toBe(true);
    unmount();
  });

  it('details and tags open only while selected', () => {
    const scenario = lifePath('food_courier');
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={scenario} isSelected={false} onSelect={() => undefined} />,
    );
    expect(renderer.root.findAllByProps({ testID: 'scenario-details-food_courier' })).toHaveLength(0);
    act(() => renderer.update(<ScenarioOptionCard scenario={scenario} isSelected onSelect={() => undefined} />));
    const details = renderer.root.findByProps({ testID: 'scenario-details-food_courier' });
    expect(textOf(details)).toContain(scenario.description);
    unmount();
  });

  it('recommended is a sentence-case kicker; difficulty is one neutral word chip', () => {
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={lifePath('food_courier')} isSelected={false} isRecommended onSelect={() => undefined} />,
    );
    const words = textOf(renderer.root);
    expect(words).toContain('Good first life');
    expect(words).not.toContain('Recommended');
    expect(words).toContain(sentenceCase(lifePath('food_courier').difficulty));
    expect(words.filter((w) => w.length > 2 && w === w.toUpperCase() && /[A-Z]/.test(w))).toEqual([]);
    unmount();
  });

  it('a challenge shows its tracked goal and its gem reward', () => {
    const challenge: ChallengeScenarioCard = {
      ...lifePath('food_courier'),
      id: 'rags_to_riches',
      title: 'Rags to Riches',
      difficulty: 'Hard',
      lifeGoal: 'Reach $1M',
      isChallenge: true,
      difficultyKey: 'hard',
      rewardGems: 50,
    };
    expect(scenarioOneLiner(challenge)).toBe('Goal: Reach $1M');
    const { renderer, unmount } = renderWithProviders(
      <ScenarioOptionCard scenario={challenge} isSelected={false} onSelect={() => undefined} />,
    );
    expect(renderer.root.findByType(HeroStage).props.source).toBe(studioNightArt.coin.base);
    const labels = renderer.root.findByType(StatStrip).props.items.map((i: { label: string }) => i.label);
    expect(labels).toEqual(['Age', 'Cash', 'Study', 'Gems']);
    unmount();
  });
});

describe('O4 - the Choose Scenario screen', () => {
  it('renders one card per life path, the recommended one selected and first', () => {
    const { renderer, unmount } = renderWithProviders(<Scenarios />);
    const cards = renderer.root
      .findAllByType(ScenarioOptionCard)
      .map((n) => n.props as { scenario: { id: string }; isSelected: boolean; isRecommended: boolean });
    expect(cards).toHaveLength(scenarios.length);
    expect(cards[0].scenario.id).toBe('food_courier');
    expect(cards[0].isSelected).toBe(true);
    expect(cards.filter((c) => c.isRecommended).map((c) => c.scenario.id)).toEqual(['food_courier']);
    unmount();
  });

  it('the info button opens a centred Sheet with the words', () => {
    const { renderer, unmount } = renderWithProviders(<Scenarios />);
    const sheet = () => renderer.root.findByType(Sheet);
    expect(sheet().props.visible).toBe(false);
    expect(sheet().props.variant).toBe('center');
    const info = renderer.root.findAll(
      (n) => typeof n.props.onInfo === 'function',
    )[0];
    act(() => info.props.onInfo());
    expect(sheet().props.visible).toBe(true);
    expect(sheet().props.title).toBe('Life Paths');
    unmount();
  });
});

describe('O6 - Mindsets', () => {
  it('a row is name, upside line, downside line, with no art and no category pill', () => {
    const { renderer, unmount } = renderWithProviders(
      <MindsetRow trait={trait('frugal')} isSelected={false} onSelect={() => undefined} />,
    );
    const { upside, downside } = mindsetTradeOff('frugal');
    expect(upside.length).toBeGreaterThan(0);
    expect(downside.length).toBeGreaterThan(0);
    const words = textOf(renderer.root).join('\n');
    expect(words).toContain('Frugal');
    expect(words).toContain(`+ ${upside}`);
    expect(words).toContain(`− ${downside}`);
    expect(words).not.toMatch(/Personality|Financial/);
    expect(renderer.root.findAll((n) => n.type === 'Image')).toHaveLength(0);
    unmount();
  });

  it('the stage shows the draft avatar on the plinth, unlit until a Mindset is chosen', () => {
    const { renderer, unmount } = renderWithProviders(
      <MindsetStage hue={null} avatarId="p1" sex="female" age={22} caption="No mindset picked." />,
    );
    const avatar = renderer.root.findByType(CharacterAvatar);
    expect(avatar.props.size).toBe(MINDSET_AVATAR_SIZE);
    expect(avatar.props.source).toEqual({ avatar: undefined, avatarId: 'p1' });
    expect(avatar.props.age).toBe(22);
    expect(renderer.root.findAll((n) => n.props.source === studioNightArt.plinth.base).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByType(Glow)).toHaveLength(0);
    unmount();
  });

  it('choosing a Mindset relights the stage in its hue, crossfading from the old light', () => {
    const { renderer, unmount } = renderWithProviders(
      <MindsetStage hue={MINDSET_HUES.frugal} caption="Frugal mindset" />,
    );
    expect(renderer.root.findAllByType(Glow).map((g) => g.props.hue)).toEqual([MINDSET_HUES.frugal]);
    act(() => renderer.update(<MindsetStage hue={MINDSET_HUES.gambler} caption="Gambler mindset" />));
    // Old light behind, new light in front while the 400 ms crossfade runs.
    expect(renderer.root.findAllByType(Glow).map((g) => g.props.hue)).toEqual([
      MINDSET_HUES.frugal,
      MINDSET_HUES.gambler,
    ]);
    unmount();
  });

  it('the Perks screen puts the stage above the Mindset rows', () => {
    const { renderer, unmount } = renderWithProviders(<Perks />);
    const mindsetTab = renderer.root
      .findAllByProps({ accessibilityLabel: 'Mindset' })
      .find((n) => typeof n.props.onPress === 'function')!;
    act(() => mindsetTab.props.onPress());
    expect(renderer.root.findAllByType(MindsetStage)).toHaveLength(1);
    expect(renderer.root.findAllByType(MindsetRow)).toHaveLength(MINDSET_TRAITS.length);
    unmount();
  });
});

describe('O6 - perks: lit when earned, a silhouette when locked', () => {
  it('an earned perk shows its object with the glow part on', () => {
    const { renderer, unmount } = renderWithProviders(
      <PerkOptionCard perk={perk('astute_planner')} isSelected={false} isPermanent={false} onToggle={() => undefined} />,
    );
    const mask = renderer.root.findByType(GlowMask);
    expect(mask.props.base).toBe(studioNightArt.desk.base);
    expect(mask.props.parts).toEqual([expect.objectContaining({ part: 'lamp', active: true })]);
    expect(perkBenefitLine(perk('astute_planner')).length).toBeGreaterThan(0);
    unmount();
  });

  it('a permanent perk says so in words and is not a toggle', () => {
    const { renderer, unmount } = renderWithProviders(
      <PerkOptionCard perk={perk('astute_planner')} isSelected={false} isPermanent onToggle={() => undefined} />,
    );
    expect(renderer.root.findByType(DepthCard).props.onPress).toBeUndefined();
    expect(textOf(renderer.root).some((w) => w.includes('Permanent'))).toBe(true);
    unmount();
  });

  it('locked perks are 64 pt silhouettes of the same object, mask off, in four columns', () => {
    const locked = [perk('longevity'), perk('crime_boss'), perk('star_quality'), perk('landlord'), perk('innovator')];
    const { renderer, unmount } = renderWithProviders(
      <LockedPerkGrid perks={locked} requirementFor={(p) => p.requirement} />,
    );
    const root = renderer.root;
    expect(root.findAllByType(GlowMask)).toHaveLength(0);
    for (const p of locked) {
      const silhouette = root.findByProps({ testID: `locked-perk-object-${p.id}-silhouette` });
      expect(flatten(silhouette.props.style).tintColor).toBe(ENTRY_SILHOUETTE);
      const box = root.findByProps({ testID: `locked-perk-object-${p.id}` });
      expect(flatten(box.props.style)).toEqual(expect.objectContaining({ width: LOCKED_PERK_SIZE, height: LOCKED_PERK_SIZE }));
    }
    expect(silhouetteSource(root, 'star_quality')).toBe(studioNightArt.crown.base);
    // The requirement is one muted line under the grid for the tapped perk.
    const detail = () => textOf(root.findByProps({ testID: 'locked-perk-detail' }));
    expect(detail()).toContain(perk('longevity').requirement);
    act(() => root.findByProps({ testID: 'locked-perk-landlord' }).props.onPress());
    expect(detail()).toContain(perk('landlord').requirement);
    expect(root.findByProps({ testID: 'locked-perk-landlord' }).props.accessibilityLabel).toContain(perk('landlord').requirement);
    unmount();
  });

  it('the screen keeps the locked list collapsed until the shelf opens it as the grid', () => {
    const { renderer, unmount } = renderWithProviders(<Perks />);
    const root = renderer.root;
    expect(root.findAllByType(LockedPerkGrid)).toHaveLength(0);
    act(() => root.findByProps({ testID: 'locked-perks-shelf' }).props.onPress());
    expect(root.findAllByType(LockedPerkGrid)).toHaveLength(1);
    unmount();
  });
});

function silhouetteSource(root: ReactTestInstance, id: string) {
  return root.findByProps({ testID: `locked-perk-object-${id}-silhouette` }).props.source;
}
