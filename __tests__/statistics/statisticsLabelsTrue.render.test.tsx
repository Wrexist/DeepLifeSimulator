/**
 * The Statistics labels read true.
 *
 *   - "Relationships" counted people who came in through the relationship
 *     doors (`lifetimeStatistics.totalRelationships`, counted once a life),
 *     not the relationships a life holds now, so it read "0 Relationships"
 *     beside a spouse. It is labelled "People met" everywhere in the app.
 *   - A fresh life has held no role and been paid nothing: the Career strip
 *     says "None yet" instead of "0" and "$0". Numbers come back once there
 *     is one.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import StatStrip from '@/components/ui/StatStrip';
import StatisticsApp, { careerPaidText, rolesText, NOTHING_YET } from '@/components/computer/StatisticsApp';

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

function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <StatisticsApp onBack={() => undefined} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

type Item = { label: string; value: string | number };
const stripItems = (root: ReactTestInstance): Item[] =>
  root.findAllByType(StatStrip).flatMap((s) => s.props.items as Item[]);

describe('helpers', () => {
  it('plain words until there is a number', () => {
    expect(rolesText(0)).toBe(NOTHING_YET);
    expect(rolesText(2)).toBe(2);
    expect(careerPaidText(0)).toBe(NOTHING_YET);
    expect(careerPaidText(NaN)).toBe(NOTHING_YET);
    expect(careerPaidText(3750)).toMatch(/^\$3,750/);
  });
});

describe('StatisticsApp labels', () => {
  it('a fresh life: "People met" and "None yet", never "Relationships" or "$0"', () => {
    const { root, unmount } = mount(createTestGameState());
    const items = stripItems(root);
    expect(items.some((i) => i.label === 'Relationships')).toBe(false);
    expect(items.find((i) => i.label === 'People met')).toBeTruthy();
    expect(items.find((i) => i.label === 'Roles')?.value).toBe(NOTHING_YET);
    expect(items.find((i) => i.label === 'Career $')?.value).toBe(NOTHING_YET);
    unmount();
  });

  it('once there is a career, the numbers show', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      lifetimeStatistics: {
        ...(base.lifetimeStatistics ?? {}),
        totalRelationships: 3,
        careerHistory: [{ job: 'janitor', weeks: 10, earnings: 1_100, startWeek: 0 }],
      } as GameState['lifetimeStatistics'],
    });
    const { root, unmount } = mount(state);
    const items = stripItems(root);
    expect(items.find((i) => i.label === 'People met')?.value).toBe(3);
    expect(items.find((i) => i.label === 'Roles')?.value).toBe(1);
    expect(String(items.find((i) => i.label === 'Career $')?.value)).toMatch(/^\$1,100/);
    unmount();
  });
});
