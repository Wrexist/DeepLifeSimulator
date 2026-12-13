/**
 * Swarm 3 F1b-2 (ECO-5, screen half). The family-business Manage rows must be
 * disabled, with the disabled state announced, when the action would move no
 * meter: `manageFamilyBusiness` refuses it, so an enabled row would be a button
 * that only ever answers "no".
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { Company, GameState } from '@/contexts/game/types';
import CompanyDetailScreen from '@/components/mobile/Hustle/screens/CompanyDetailScreen';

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
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

const company: Company = {
  id: 'co-restaurant',
  name: 'My restaurant',
  type: 'restaurant',
  weeklyIncome: 5_000,
  baseWeeklyIncome: 5_000,
  upgrades: [],
  employees: 0,
  workerSalary: 500,
  workerMultiplier: 1.1,
  marketingLevel: 1,
  miners: {},
  warehouseLevel: 0,
};

function mountWith(brandValue: number, reputation: number) {
  const base = createTestGameState({ companies: [company] });
  const state = createTestGameState({
    companies: [company],
    familyBusinesses: [{ companyId: company.id, foundedGeneration: 1, generationsHeld: 1, brandValue, reputation }],
    stats: { ...base.stats, money: 1_000_000 },
  });
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <CompanyDetailScreen
        companyId={company.id}
        onBack={() => undefined}
        onOpenHire={() => undefined}
        onOpenCampaign={() => undefined}
        onOpenScandal={() => undefined}
        onOpenIPO={() => undefined}
        onOpenAcquisitions={() => undefined}
      />
    </>,
  );
  act(() => {});
  const root = r.renderer.root;
  const header = root.findAll(
    (n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Family legacy',
  )[0];
  if (header && header.props.accessibilityState?.expanded === false) {
    act(() => { header.props.onPress(); });
  }
  return { root, unmount: r.unmount };
}

const row = (root: ReactTestInstance, label: string): ReactTestInstance =>
  root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      n.props.accessibilityLabel.startsWith(label),
  )[0];

describe('family business Manage rows (F1b-2)', () => {
  it('all three rows are enabled while both meters have room', () => {
    const { root, unmount } = mountWith(50, 50);
    for (const label of ['Marketing push', 'Reputation drive', 'Full rebrand']) {
      const r = row(root, label);
      expect(r).toBeDefined();
      expect(r.props.disabled).toBe(false);
      expect(r.props.accessibilityState).toEqual({ disabled: false });
    }
    unmount();
  });

  it('a capped brand disables Marketing only; Full rebrand still builds reputation', () => {
    const { root, unmount } = mountWith(100, 50);
    expect(row(root, 'Marketing push').props.disabled).toBe(true);
    expect(row(root, 'Marketing push').props.accessibilityState).toEqual({ disabled: true });
    expect(row(root, 'Reputation drive').props.disabled).toBe(false);
    expect(row(root, 'Full rebrand').props.disabled).toBe(false);
    unmount();
  });

  it('both meters capped disables every row', () => {
    const { root, unmount } = mountWith(100, 100);
    for (const label of ['Marketing push', 'Reputation drive', 'Full rebrand']) {
      expect(row(root, label).props.disabled).toBe(true);
      expect(row(root, label).props.accessibilityState).toEqual({ disabled: true });
    }
    unmount();
  });
});
