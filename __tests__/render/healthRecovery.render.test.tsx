import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { HealthScreenContent } from '@/app/(tabs)/health';
import HealthCard from '@/components/health/HealthCard';
import HealthActivityRow from '@/components/health/HealthActivityRow';
import HealthIssuesCard from '@/components/health/HealthIssuesCard';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { renderWithProviders } from './helpers/renderWithProviders';

let getState: () => GameState;
function Seed({ mutate }: { mutate: (state: GameState) => GameState }) {
  const setState = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { setState(mutate); }, [mutate, setState]);
  return <HealthScreenContent embedded />;
}
const poor = (s: GameState): GameState => ({ ...s, diseases: [],
  stats: { ...s.stats, money: 0, health: 10, happiness: 10, energy: 10 },
});
const rowNamed = (view: ReturnType<typeof renderWithProviders>, name: string) =>
  view.renderer.root.findAllByType(HealthActivityRow).find(r => r.props.name === name);

it('critical health: the free recovery is the lead treatment, and it charges no money', () => {
  const view = renderWithProviders(<Seed mutate={poor} />);
  const lead = view.renderer.root.findByType(HealthIssuesCard).props.treatment;
  expect(lead.name).toBe('Walk in Park');
  expect(lead.disabled).toBe(false);
  // The free group leads the list, and the walk is not listed twice.
  const rows = view.renderer.root.findAllByType(HealthActivityRow);
  expect(rows[0].props.name).toBe('Meditation Session');
  expect(rowNamed(view, 'Walk in Park')).toBeUndefined();
  const before = getState().stats;
  act(() => lead.onPress());
  expect(getState().stats.money).toBe(0);
  expect(getState().stats.health).toBeGreaterThan(before.health);
  expect(getState().stats.energy).toBeLessThan(before.energy);
  const doctor = rowNamed(view, 'Doctor Visit')!;
  expect(doctor.props.locked).toBe(true);
  const refused = getState().stats;
  act(() => doctor.props.onDo());
  expect(getState().stats).toEqual(refused);
  view.unmount();
});

it('explains the free energy route and its consumed weekly slot without offering unusable recovery', () => {
  const seed = (s: GameState) => ({ ...poor(s), stats: { ...poor(s).stats, energy: 0 },
    settings: { ...s.settings, quickActionWeeks: { rest: s.weeksLived } },
  });
  const view = renderWithProviders(<Seed mutate={seed} />);
  const json = JSON.stringify(view.renderer.toJSON());
  expect(json).toContain('Rest is used for this week');
  const lead = view.renderer.root.findByType(HealthIssuesCard).props.treatment;
  // Nothing free is doable at 0 energy: the offer is shown out of reach, with its reason.
  expect(lead.disabled).toBe(true);
  expect(lead.lockReason).toMatch(/^Needs \d+ energy$/);
  expect(rowNamed(view, 'Meditation Session')!.props.locked).toBe(true);
  view.unmount();
});

it('names experimental treatment for critical illness without promising a hospital cure', () => {
  const seed = (s: GameState): GameState => ({ ...poor(s), diseases: [{
    id: 'heart_disease', name: 'Heart Disease', severity: 'critical', effects: {}, curable: true, treatmentRequired: true,
  }] });
  const view = renderWithProviders(<Seed mutate={seed} />);
  const json = JSON.stringify(view.renderer.toJSON());
  expect(json).toContain('Experimental Treatment is required');
  expect(view.renderer.root.findByType(HealthIssuesCard).props.treatment.name).toBe('Experimental Treatment');
  // The hospital's description (now in its info sheet) keeps its honest limit.
  const hospital = rowNamed(view, 'Hospital Stay')!;
  act(() => hospital.props.onInfo());
  const info = JSON.stringify(view.renderer.toJSON());
  expect(info).toContain('critical illnesses need experimental treatment');
  expect(info).not.toContain('Cures all');
  view.unmount();
});

it('shows skipped-payment risk and lets a broke player stop an active recurring diet', () => {
  const seed = (s: GameState): GameState => ({ ...poor(s), dietPlans: s.dietPlans?.map((p, i) => ({ ...p, active: i === 0 })) });
  const view = renderWithProviders(<Seed mutate={seed} />);
  const diet = view.renderer.root.findAllByType(HealthCard).find(c => c.props.active)!;
  expect(diet.props.description).toContain('benefits and charge are skipped');
  expect(diet.props.buttonText).toBe('Stop plan');
  expect(diet.props.locked).toBe(false);
  act(() => diet.props.onPress());
  expect(getState().dietPlans?.some(p => p.active)).toBe(false);
  expect(getState().stats.money).toBe(0);
  view.unmount();
});

it('does not promise chronic management for a condition with no treatment support', () => {
  const seed = (s: GameState): GameState => ({ ...poor(s), diseases: [{
    id: 'condition', name: 'Permanent condition', severity: 'mild', effects: {}, curable: false, treatmentRequired: false,
  }] });
  const view = renderWithProviders(<Seed mutate={seed} />);
  expect(JSON.stringify(view.renderer.toJSON())).toContain('This condition cannot be cured. Use recovery activities');
  view.unmount();
});
