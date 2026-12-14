/**
 * Immersive 2 Stage C cleanup (IM3-14): standing down from office on a
 * pension ends on the retirement moment (the ElderCard pattern: the pension
 * counting up, `levelUp` at the land), not a 'Retired' alert. The confirm
 * before it and a refusal stay alerts. The retire itself is unchanged.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import PoliticalApp from '@/components/computer/PoliticalApp';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { calculatePension } from '@/lib/politics/retirement';
import { POLITICAL_CAREER } from '@/lib/careers/political';
import { gameAlert } from '@/utils/gameAlert';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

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
jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn((_t: string, _m?: string, buttons?: { onPress?: () => void }[]) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  }),
}));

let getState: () => GameState;
function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}

const LEVEL = 2;
const inOffice = (s: GameState): GameState => {
  const weeksLived = 600;
  const political = { ...POLITICAL_CAREER, accepted: true, level: LEVEL - 1, startedWeeksLived: weeksLived - 60 };
  const careers = [...(s.careers ?? []).filter((c) => c.id !== 'political'), political];
  return {
    ...s,
    weeksLived,
    careers,
    currentJob: 'political',
    politics: { ...(s.politics ?? {}), careerLevel: LEVEL, electionsWon: 2, approvalRating: 60 } as GameState['politics'],
  };
};

const press = (view: ReturnType<typeof renderWithProviders>, label: string) => {
  const node = view.renderer.root.findAll(
    (n) => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function',
    { deep: true },
  )[0];
  expect(node).toBeDefined();
  act(() => { node.props.onPress(); });
};

describe('PoliticalApp: retirement is a moment', () => {
  it('a successful stand-down opens the pension moment, with no Retired alert', () => {
    const view = renderWithProviders(<Seed mutate={inOffice}><PoliticalApp onBack={() => {}} /></Seed>);
    act(() => {});
    expect((getState().careers ?? []).some((c) => c.id === 'political')).toBe(true);
    press(view, 'Career');
    press(view, 'Retirement');
    press(view, 'Stand down from office with a pension');

    // The retire committed exactly as before.
    expect(getState().politics?.careerLevel ?? 0).toBe(0);
    expect(getState().politics?.retirement).toBeTruthy();

    const titles = (gameAlert as jest.Mock).mock.calls.map(([t]) => t);
    expect(titles).toContain('Stand down?');
    expect(titles).not.toContain('Retired');

    const sheet = view.renderer.root.findAll((n) => n.type === MilestoneSheet && n.props.testID === 'politics-retired')[0];
    expect(sheet).toBeDefined();
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.tone).toBe('celebrate');
    expect(sheet.props.cue).toBe('levelUp');
    const pension = calculatePension({ officeLevel: LEVEL, termsServed: 2, approvalRating: 60 });
    expect(sheet.props.number.value).toBe(pension);
    expect(sheet.props.number.from).toBe(0);
    const title = POLITICAL_CAREER.levels[LEVEL - 1].name;
    expect(sheet.props.stats[0]).toEqual({ label: 'Last office', value: title });
    expect(String(sheet.props.title)).not.toMatch(/!/);

    act(() => { sheet.props.onClose(); });
    const closed = view.renderer.root.findAll((n) => n.type === MilestoneSheet && n.props.testID === 'politics-retired')[0];
    expect(closed.props.visible).toBe(false);
    view.unmount();
  });
});
