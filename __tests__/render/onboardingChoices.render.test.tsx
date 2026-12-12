import React from 'react';
import { act } from 'react-test-renderer';
import Perks from '@/app/(onboarding)/Perks';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { renderWithProviders } from './helpers/renderWithProviders';

jest.mock('@/lib/progress/earnedAchievements', () => ({
  ...jest.requireActual<typeof import('@/lib/progress/earnedAchievements')>('@/lib/progress/earnedAchievements'),
  getSatisfiedAchievementIds: () => ['career_summit'],
}));

it('retains perk and mindset choices when the Perks screen remounts and clears them after completion', async () => {
  let draft!: ReturnType<typeof useOnboarding>;
  let remount!: () => void;
  function Journey() {
    draft = useOnboarding();
    const [visit, setVisit] = React.useState(0);
    remount = () => setVisit(v => v + 1);
    return <Perks key={visit} />;
  }
  const rendered = renderWithProviders(<Journey />);
  // The DEEPEST pressable with the label: since Stage 9 the perk and Mindset
  // options are `DepthCard`s, whose composite carries the label and onPress
  // while the host Pressable under it carries `accessibilityState`.
  const control = (label: string) => rendered.renderer.root.findAllByProps({ accessibilityLabel: label })
    .filter(node => typeof node.props.onPress === 'function')
    .pop()!;
  act(() => control('Astute Planner, Epic perk').props.onPress());
  act(() => control('Mindset').props.onPress());
  act(() => control('Frugal mindset').props.onPress());
  expect(draft.state.perks).toEqual(['astute_planner']);
  expect(draft.state.mindset).toBe('frugal');
  act(() => remount());
  expect(control('Astute Planner, Epic perk').props.accessibilityState.selected).toBe(true);
  // The segment labels carry the pick count (VIS2-10), so a retained choice
  // reads back as 'Perks · 1' / 'Mindset · 1' after the remount.
  expect(control('Perks · 1')).toBeDefined();
  act(() => control('Mindset · 1').props.onPress());
  expect(control('Frugal mindset').props.accessibilityState.selected).toBe(true);
  act(() => control('Frugal mindset').props.onPress());
  expect(draft.state.mindset).toBeNull();
  await act(async () => { await draft.clearDraft(); });
  expect(draft.state.perks).toEqual([]);
  expect(draft.state.mindset).toBeUndefined();
  rendered.unmount();
});
