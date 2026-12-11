/**
 * Stage 6 (S2 L1) - the Health segment: the clinic stage, the tier-1 danger
 * card when ill, and the 64 pt activity rows.
 */
import React, { useEffect } from 'react';
import { Animated, Text } from 'react-native';
import { act } from 'react-test-renderer';
import { HealthScreenContent } from '@/app/(tabs)/health';
import HealthActivityRow from '@/components/health/HealthActivityRow';
import HealthIssuesCard from '@/components/health/HealthIssuesCard';
import ClinicStage from '@/components/health/ClinicStage';
import HeroStage from '@/components/stage/HeroStage';
import DepthCard from '@/components/ui/DepthCard';
import SceneCard from '@/components/ui/SceneCard';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent, colors } from '@/lib/config/theme';
import { cue } from '@/utils/cue';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

let getState: () => GameState;
let setGame: ReturnType<typeof useSetGameState>;
const getSetter = () => setGame;
function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children?: React.ReactNode }) {
  const setState = useSetGameState();
  setGame = setState;
  getState = useGameStateGetter();
  useEffect(() => { setState(mutate); }, [mutate, setState]);
  return <>{children ?? <HealthScreenContent embedded />}</>;
}

const healthy = (money = 50_000) => (s: GameState): GameState => ({
  ...s, diseases: [], stats: { ...s.stats, money, health: 90, happiness: 80, energy: 80, fitness: 10 },
});
const flu = (s: GameState): GameState => ({
  ...healthy(50_000)(s),
  diseases: [{ id: 'flu', name: 'Flu', severity: 'serious', effects: {}, curable: true, treatmentRequired: true, naturalRecoveryWeeks: 3 }],
});

type View = ReturnType<typeof renderWithProviders>;
const row = (view: View, id: string) =>
  view.renderer.root.findAll((n) => n.props.testID === `health-row-${id}` && typeof n.props.onPress === 'function')[0];
const rowComp = (view: View, name: string) =>
  view.renderer.root.findAllByType(HealthActivityRow).find((r) => r.props.name === name)!;
const textColor = (view: View, testID: string) => {
  const node = view.renderer.root.findAll((n) => n.type === Text && n.props.testID === testID)[0];
  const flat = ([] as unknown[]).concat(node.props.style).flat(Infinity) as { color?: string }[];
  return flat.reduce<string | undefined>((c, st) => (st && st.color ? st.color : c), undefined);
};

beforeEach(() => (cue as jest.Mock).mockClear());

describe('Health segment - healthy', () => {
  it('opens on the clinic stage with the vitals open, and no gym SceneCard', () => {
    const view = renderWithProviders(<Seed mutate={healthy()} />);
    expect(view.renderer.root.findAllByType(ClinicStage)).toHaveLength(1);
    expect(view.renderer.root.findAllByType(SceneCard)).toHaveLength(0);
    expect(view.renderer.root.findAllByType(HealthIssuesCard)[0].props.lead).toBeFalsy();
    const json = JSON.stringify(view.renderer.toJSON());
    expect(json).toContain('Your Vitals');
    expect(json).not.toContain('Treat this first');
    view.unmount();
  });

  it('fitness at its starting value is white, not red; happiness/energy keep the real danger ladder', () => {
    const view = renderWithProviders(<Seed mutate={healthy()} />);
    expect(textColor(view, 'clinic-vital-fitness')).toBe(colors.dark.text);
    view.unmount();
    const low = (s: GameState) => ({ ...healthy()(s), stats: { ...healthy()(s).stats, energy: 10, fitness: 2 } });
    const v2 = renderWithProviders(<Seed mutate={low} />);
    expect(textColor(v2, 'clinic-vital-energy')).toBe(accent.danger);
    expect(textColor(v2, 'clinic-vital-fitness')).toBe(colors.dark.text);
    v2.unmount();
  });

  it('groups the rows Free · Paid · Medical', () => {
    const view = renderWithProviders(<Seed mutate={healthy()} />);
    const groups = view.renderer.root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('health-group-') && n.type !== Text);
    const ids = [...new Set(groups.map((g) => g.props.testID))];
    expect(ids).toEqual(['health-group-free', 'health-group-paid', 'health-group-medical']);
    view.unmount();
  });

  it('tapping a row runs the activity handler and fires the confirm cue once', () => {
    const view = renderWithProviders(<Seed mutate={healthy()} />);
    const before = getState().stats;
    act(() => row(view, 'walk').props.onPress());
    expect(getState().stats.energy).toBeLessThan(before.energy);
    expect(getState().stats.money).toBe(before.money);
    expect(cue).toHaveBeenCalledTimes(1);
    expect(cue).toHaveBeenCalledWith('confirm', expect.objectContaining({ key: 'health:walk' }));
    view.unmount();
  });

  it('a paid row above 5% of cash keeps a Do button; its row tap opens the details instead', () => {
    const view = renderWithProviders(<Seed mutate={healthy(2_000)} />);
    const therapy = rowComp(view, 'Therapy Session');
    expect(therapy.props.confirm).toBe(true);
    const before = getState().stats.money;
    act(() => row(view, 'therapy').props.onPress());
    expect(getState().stats.money).toBe(before);
    expect(JSON.stringify(view.renderer.toJSON())).toContain('Professional mental health support');
    act(() => row(view, 'therapy-do').props.onPress());
    expect(getState().stats.money).toBeLessThan(before);
    // A cheap paid row has no Do button.
    expect(rowComp(view, 'Flu Vaccination').props.confirm).toBe(false);
    view.unmount();
  });

  it('a locked row shows its reason as the effect line, and the price stays white', () => {
    const view = renderWithProviders(<Seed mutate={healthy(100)} />);
    const experimental = rowComp(view, 'Experimental Treatment');
    expect(experimental.props.locked).toBe(true);
    expect(experimental.props.lockReason).toBe('Needs $12,000');
    expect(JSON.stringify(view.renderer.toJSON())).toContain('Needs $12,000');
    expect(textColor(view, 'health-row-experimental-price')).toBe(colors.dark.text);
    expect(textColor(view, 'health-row-yoga-price')).toBe(colors.dark.text);
    view.unmount();
  });

  it('effect numbers are white for a gain and dangerText for a cost', () => {
    const view = renderWithProviders(<Seed mutate={healthy()} />);
    expect(textColor(view, 'health-row-walk-effects-health')).toBe(colors.dark.text);
    expect(textColor(view, 'health-row-walk-effects-energy')).toBe(accent.dangerText);
    view.unmount();
  });
});

describe('Health segment - ill', () => {
  it('a treatment out of reach still leaves the free recovery up top, never only behind the fold (review S4)', () => {
    const broke = (st: GameState): GameState => ({ ...flu(st), stats: { ...flu(st).stats, money: 0 } });
    const view = renderWithProviders(<Seed mutate={broke} />);
    const treatment = view.renderer.root.findByType(HealthIssuesCard).props.treatment;
    expect(treatment?.disabled ?? true).toBe(true);
    const block = view.renderer.root.findByProps({ testID: 'health-free-recovery' });
    const free = block.findAllByType(HealthActivityRow);
    expect(free.length).toBeGreaterThan(0);
    for (const r of free) expect(r.props.priceLabel).toBe('Free');
    // Rendered once: not repeated in the list below.
    const names = view.renderer.root.findAllByType(HealthActivityRow).map((r) => r.props.name);
    expect(new Set(names).size).toBe(names.length);
    view.unmount();
  });

  it('an affordable treatment: no extra free block', () => {
    const view = renderWithProviders(<Seed mutate={flu} />);
    expect(view.renderer.root.findAllByProps({ testID: 'health-free-recovery' })).toHaveLength(0);
    view.unmount();
  });

  it('puts the tier-1 danger card first, with the weeks left and the best treatment as the one primary', () => {
    const view = renderWithProviders(<Seed mutate={flu} />);
    const json = JSON.stringify(view.renderer.toJSON());
    const lead = json.indexOf('health-issues-lead');
    expect(lead).toBeGreaterThanOrEqual(0);
    expect(lead).toBeLessThan(json.indexOf('clinic-stage'));
    const card = view.renderer.root.findAllByType(DepthCard).find((c) => c.props.testID === 'health-issues-lead')!;
    expect(card.props.level).toBe('e2');
    expect(card.props.state).toBe('danger');
    expect(json).toContain('Clears in about 3 weeks');
    const button = view.renderer.root.findByProps({ testID: 'health-issues-treatment' });
    expect(button.props.label).toMatch(/^Hospital Stay/);
    // The treatment left the list.
    expect(view.renderer.root.findAllByType(HealthActivityRow).some((r) => r.props.name === 'Hospital Stay')).toBe(false);
    view.unmount();
  });

  it('the treatment button runs the same activity handler', () => {
    const view = renderWithProviders(<Seed mutate={flu} />);
    const before = getState().stats.money;
    const treatment = view.renderer.root.findByType(HealthIssuesCard).props.treatment;
    act(() => treatment.onPress());
    expect(getState().stats.money).toBeLessThan(before);
    // The primary Button already fires `confirm`; the screen does not fire it again.
    expect(cue).not.toHaveBeenCalled();
    view.unmount();
  });
});

describe('ClinicStage - the heart monitor', () => {
  const stageWith = (health: number) => (s: GameState): GameState => ({ ...s, stats: { ...s.stats, health } });
  const monitorHue = (view: View) =>
    view.renderer.root.findByType(HeroStage).props.masks.find((m: { part: string }) => m.part === 'screen').hue;

  it.each([[90, accent.success], [60, accent.success], [45, accent.warning], [30, accent.warning], [20, accent.danger]])(
    'health %p lights the monitor %s', (health, hue) => {
      const view = renderWithProviders(<Seed mutate={stageWith(health)}><ClinicStage /></Seed>);
      expect(monitorHue(view)).toBe(hue);
      expect(view.renderer.root.findAllByProps({ testID: 'clinic-critical-pulse' }).length > 0).toBe(health < 30);
      view.unmount();
    },
  );

  it('under 30: ONE glow.critical pulse, never a loop, not re-fired while it stays critical', () => {
    const sequence = jest.spyOn(Animated, 'sequence');
    const loop = jest.spyOn(Animated, 'loop');
    const view = renderWithProviders(<Seed mutate={stageWith(90)}><ClinicStage /></Seed>);
    const loopsAtRest = loop.mock.calls.length;
    sequence.mockClear();
    act(() => { getSetter()((s) => ({ ...s, stats: { ...s.stats, health: 20 } })); });
    expect(sequence).toHaveBeenCalledTimes(1);
    act(() => { getSetter()((s) => ({ ...s, stats: { ...s.stats, health: 12 } })); });
    expect(sequence).toHaveBeenCalledTimes(1);
    expect(loop.mock.calls.length).toBe(loopsAtRest);
    const pulse = view.renderer.root.findByProps({ testID: 'clinic-critical-pulse' });
    expect(pulse.findAll((n) => n.props.intensity === 'critical').length).toBeGreaterThan(0);
    sequence.mockRestore();
    loop.mockRestore();
    view.unmount();
  });
});

