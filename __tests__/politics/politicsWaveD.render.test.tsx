/**
 * Stage 7 wave D, Political Office (S3 §B8): the stage is where you work, Run
 * is the one flat primary, and election night is a moment.
 *
 *   - `officeStageArt`: rank 0 (citizen / candidate) = the briefcase, clasp
 *     dark; any office = the desk with its lamp lit (existing art only);
 *   - approval + its band word are the stage caption, above the art;
 *   - "Run for ..." is the shared `Button` primary, no gradient, the ONE
 *     primary on the Office tab;
 *   - a win opens the MilestoneSheet (approval counting up, `levelUp`), a loss
 *     the quiet frame with the `failure` cue, a gate refusal keeps its alert.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect, useState } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import { studioNightArt } from '@/components/stage/studioNightArt';
import AppStage from '@/components/stage/AppStage';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import MomentSheet from '@/components/stage/MomentSheet';
import Button from '@/components/ui/Button';
import PoliticalApp from '@/components/computer/PoliticalApp';
import { officeStageArt, electionOutcome } from '@/components/politics/officeStage';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

const mockAlerts: { title: string; message?: string }[] = [];
jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  __esModule: true,
  gameAlert: (title: string, message?: string) => {
    mockAlerts.push({ title, message });
  },
}));

const mockRun: { value: { success: boolean; message: string } } = { value: { success: true, message: 'won' } };
jest.mock('@/contexts/game/actions/PoliticalActions', () => {
  const actual = jest.requireActual('@/contexts/game/actions/PoliticalActions');
  return { ...actual, runForOffice: jest.fn(() => mockRun.value) };
});

const repoRoot = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(repoRoot, 'components/computer/PoliticalApp.tsx'), 'utf8');

function Harness({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setGameState(() => state);
    setReady(true);
  }, [setGameState, state]);
  return ready ? <PoliticalApp onBack={() => undefined} /> : null;
}

function mount(state: GameState) {
  const r = renderWithProviders(<Harness state={state} />);
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

function politicsState(careerLevel: number, approvalRating = 42): GameState {
  const base = createTestGameState();
  return createTestGameState({
    politics: { ...(base.politics ?? {}), careerLevel, approvalRating } as GameState['politics'],
  });
}

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });

beforeEach(() => {
  mockAlerts.length = 0;
  mockRun.value = { success: true, message: 'Congratulations! You won the election and are now Local Council Member!' };
});

describe('officeStageArt: office rank -> existing art', () => {
  it('a citizen / candidate stands at the briefcase, clasp dark', () => {
    for (const rank of [0, -1, NaN, undefined, null]) {
      const art = officeStageArt(rank as number);
      expect(art.id).toBe('briefcase');
      expect(art.source).toBe(studioNightArt.briefcase.base);
      expect(art.masks.every((m) => !m.active)).toBe(true);
    }
  });

  it.each([1, 2, 3, 4, 5, 6])('rank %i (an office) is the desk with its lamp lit in its own light', (rank) => {
    const art = officeStageArt(rank);
    expect(art.id).toBe('desk');
    expect(art.source).toBe(studioNightArt.desk.base);
    expect(art.masks).toEqual([
      { part: 'lamp', source: studioNightArt.desk.masks.lamp, active: true, hue: accent.brand },
    ]);
  });

  it('the Office tab stage reads the mapping, approval + band as its caption', () => {
    const citizen = mount(politicsState(0, 42));
    const [stage] = citizen.root.findAllByType(AppStage);
    expect(stage.props.source).toBe(studioNightArt.briefcase.base);
    expect(stage.props.hue).toBe(appStageHue('political'));
    // Swarm 3 CEM-4: a citizen holds no office, so there is no approval to show
    // (the default 50, or any stored figure, read as a rating they never earned).
    expect(stage.props.number.label).toBe('Approval');
    expect(stage.props.number.format(stage.props.number.value)).toBe('No rating yet');
    // Never text over art: the masthead line lives below the stage.
    expect(stage.props.children).toBeUndefined();
    citizen.unmount();

    const mayor = mount(politicsState(2, 80));
    const [desk] = mayor.root.findAllByType(AppStage);
    expect(desk.props.source).toBe(studioNightArt.desk.base);
    expect(desk.props.masks[0]).toMatchObject({ part: 'lamp', active: true });
    expect(desk.props.number.label).toBe('Approval · Beloved');
    expect(desk.props.number.value).toBe(80);
    mayor.unmount();
  });
});

describe('Run is the one flat primary', () => {
  it('no gradient in the source', () => {
    expect(SRC).not.toMatch(/LinearGradient|expo-linear-gradient|<Gradient/);
  });

  it('the Office tab has exactly one primary Button, and it is Run', () => {
    const { root, unmount } = mount(politicsState(0));
    const primaries = root
      .findAllByType(Button)
      .filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    expect(primaries[0].props.label).toMatch(/^Run for Council Member/);
    expect(primaries[0].props.cue).toBeNull();
    unmount();
  });
});

describe('election night', () => {
  const runButton = (root: ReactTestInstance) =>
    root.findAllByType(Button).find((b) => /^Run for /.test(b.props.label))!;

  it('a win opens the celebrate MilestoneSheet: approval counts up, levelUp', () => {
    const { root, unmount } = mount(politicsState(0, 40));
    press(runButton(root));
    const [won] = root.findAllByType(MilestoneSheet);
    expect(won.props.visible).toBe(true);
    expect(won.props.tone).toBe('celebrate');
    expect(won.props.cue).toBe('levelUp');
    expect(won.props.interrupt).toBe(false);
    expect(won.props.kicker).toBe('Election night');
    expect(won.props.number.from).toBe(40);
    expect(won.props.title).toBe('Elected Council Member');
    expect(root.findAllByType(MomentSheet).find((m) => m.props.testID === 'politics-election-lost')?.props.shown).toBe(false);
    expect(mockAlerts).toHaveLength(0);
    act(() => { won.props.onClose(); });
    expect(root.findAllByType(MilestoneSheet)[0].props.visible).toBe(false);
    unmount();
  });

  it('a loss opens the quiet frame with the failure cue and no light', () => {
    mockRun.value = { success: false, message: 'You lost the election. Better luck next time!' };
    const { root, unmount } = mount(politicsState(0, 40));
    press(runButton(root));
    const lost = root.findAllByType(MomentSheet).find((m) => m.props.testID === 'politics-election-lost')!;
    expect(lost.props.shown).toBe(true);
    expect(lost.props.cue).toBe('failure');
    expect(lost.props.masks).toBeUndefined();
    expect(root.findAllByType(MilestoneSheet)[0].props.visible).toBe(false);
    expect(mockAlerts).toHaveLength(0);
    unmount();
  });

  it('a gate refusal keeps its alert and opens no moment', () => {
    mockRun.value = { success: false, message: 'You must be at least 25 years old to run for this office.' };
    const { root, unmount } = mount(politicsState(0, 40));
    press(runButton(root));
    expect(mockAlerts.map((a) => a.title)).toEqual(['Cannot run yet']);
    expect(root.findAllByType(MilestoneSheet)[0].props.visible).toBe(false);
    unmount();
  });

  it('electionOutcome matches what the REAL runForOffice returns on a loss and on a gate', () => {
    const { runForOffice } = jest.requireActual('@/contexts/game/actions/PoliticalActions');
    const { updateMoney } = jest.requireActual('@/contexts/game/actions/MoneyActions');
    const setGameState = jest.fn();
    // Old enough, rich enough, zero approval and reputation: a 50% race. Walk
    // the weeks until the seeded roll loses.
    let loss: { success: boolean; message: string } | null = null;
    const seen = new Set<string>();
    for (let w = 1000; w < 1100 && !loss; w++) {
      const base = createTestGameState();
      const s = createTestGameState({
        weeksLived: w,
        // Reputation at the council bar (30), zero approval: a winnable race.
        stats: { ...base.stats, money: 1_000_000, reputation: 30 },
        date: { ...base.date, age: 30 },
        educations: [{ id: 'business_degree', completed: true }] as GameState['educations'],
        politics: { ...(base.politics ?? {}), careerLevel: 0, approvalRating: 0 } as GameState['politics'],
      });
      const r = runForOffice(s, setGameState, 'council_member', { updateMoney });
      seen.add(r.message.slice(0, 60));
      if (!r.success && electionOutcome(r) === 'lost') loss = r;
    }
    expect([...seen]).toContain('You lost the election. Better luck next time!');
    expect(loss).not.toBeNull();

    const young = createTestGameState();
    const gate = runForOffice(
      createTestGameState({ date: { ...young.date, age: 12 } }),
      setGameState,
      'council_member',
      { updateMoney },
    );
    expect(gate.success).toBe(false);
    expect(electionOutcome(gate)).toBe('refused');
    expect(electionOutcome({ success: true, message: 'x' })).toBe('won');
  });
});
