/**
 * Stage 0 task B (tasks/immersive/audit/S1.md, late-game finding 2).
 *
 * Home shows three money figures that measure three different things, and in
 * the audit's week they disagreed in sign: the recap said "+$10,419", the
 * identity strip said "+$9,320/wk forecast" right under "Net Worth", and net
 * worth itself FELL from $13.94M to $13.87M. Each figure was right; none said
 * what it was. These tests pin the labels so each number names its quantity.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import IdentityCard from '@/components/IdentityCard';
import { NET_WORTH_SCOPE, PROJECTED_CASH_LABEL } from '@/components/homeMoneyLabels';

function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(mutate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

describe('IdentityCard strip names both of its numbers', () => {
  it('labels net worth as including holdings and the signed figure as projected cash', () => {
    const r = renderWithProviders(
      <Seed mutate={(s) => ({ ...s, stats: { ...s.stats, money: 5000 } })}>
        <IdentityCard compact />
      </Seed>,
    );
    act(() => {});
    const json = JSON.stringify(r.renderer.toJSON());
    expect(json).toContain(NET_WORTH_SCOPE);
    expect(json).toContain(PROJECTED_CASH_LABEL);
    // The old wording put a bare "/wk forecast" under "Net Worth".
    expect(json).not.toContain('/wk forecast');
    r.unmount();
  });
});
