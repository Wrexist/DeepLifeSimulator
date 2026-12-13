/**
 * Swarm 3 parity between the phone Bank and Bank Pro.
 *
 * - ECO-2: both apps judge a loan on the same weekly income. Bank Pro counted
 *   the partner's household share and the phone Bank did not, so the same loan
 *   could be approved on one and refused on the other.
 * - APP-3: Bank Pro renders the weekly sponsored cash bonus with the same gate
 *   and the same grant as the phone Bank (owner decision, 13 Dec).
 * - APP-1: the phone Bank's CD lock line counts weeks of THIS life.
 *
 * Render-level: the assertions read the props the screens actually pass.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import BankApp from '@/components/mobile/BankApp';
import AdvancedBankApp from '@/components/computer/AdvancedBankApp';
import LoanQuoteModal from '@/components/banking/LoanQuoteModal';
import WatchAdRewardButton from '@/components/WatchAdRewardButton';
import * as BankingActions from '@/contexts/game/actions/BankingActions';
import { loanAffordabilityIncome } from '@/contexts/game/actions/LoanActions';
import { householdPartnerIncome } from '@/contexts/game/actions/weekly/applyIncome';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { BankAccount, GameState, Relationship } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(mutate);
  }, [mutate, set]);
  return <>{children}</>;
}

const SPOUSE: Relationship = {
  id: 'spouse-1',
  name: 'Pat',
  type: 'spouse',
  relationshipScore: 80,
  personality: 'friendly',
  gender: 'female',
  age: 30,
  income: 60_000,
};

const married = (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money: 5000 },
  relationships: [SPOUSE],
});

describe('ECO-2: one loan income on both bank apps', () => {
  it('the shared helper counts the spouse the tick pays', () => {
    const state = married(createTestGameState());
    const partner = householdPartnerIncome(state.relationships);
    expect(partner).toBeGreaterThan(0);
    const without = loanAffordabilityIncome({ ...state, relationships: [] });
    expect(loanAffordabilityIncome(state)).toBe(without + partner);
  });

  it('the phone Bank and Bank Pro hand the loan quote the same income, partner included', () => {
    const incomes: number[] = [];
    for (const App of [BankApp, AdvancedBankApp]) {
      const view = renderWithProviders(<Seed mutate={married}><App onBack={() => {}} /></Seed>);
      const modal = view.renderer.root.findByType(LoanQuoteModal);
      incomes.push(modal.props.weeklyIncome);
      expect(modal.props.weeklyIncome).toBe(loanAffordabilityIncome(modal.props.gameState));
      view.unmount();
    }
    expect(incomes[0]).toBe(incomes[1]);
    expect(incomes[0]).toBeGreaterThanOrEqual(householdPartnerIncome([SPOUSE]));
  });
});

describe('APP-3: Bank Pro has the weekly sponsored bonus', () => {
  const renderPro = (mutate: (s: GameState) => GameState) =>
    renderWithProviders(<Seed mutate={mutate}><AdvancedBankApp onBack={() => {}} /></Seed>);

  it('renders the same row on the overview and claims through the same handler', () => {
    const spy = jest.spyOn(BankingActions, 'claimAdCashBonus').mockImplementation(() => undefined as never);
    const view = renderPro((s) => s);
    const ad = view.renderer.root.findByType(WatchAdRewardButton);
    expect(ad.props.variant).toBe('row');
    expect(ad.props.placement).toBe('bank_bonus');
    expect(ad.props.disabled).toBe(false);
    expect(ad.props.label).toMatch(/^Watch ad/);
    act(() => { ad.props.onReward(); });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    view.unmount();
  });

  it('a claim this week (on either app) shows as claimed on Bank Pro', () => {
    const view = renderPro((s) => ({ ...s, settings: { ...s.settings, lastAdCashBonusWeek: s.weeksLived } }));
    const ad = view.renderer.root.findByType(WatchAdRewardButton);
    expect(ad.props.disabled).toBe(true);
    expect(ad.props.label).toBe('Cash bonus claimed');
    view.unmount();
  });

  it('the grant is atomic: two claims in one batch pay once and stamp the week', () => {
    let state = createTestGameState();
    state = { ...state, stats: { ...state.stats, money: 1000 } };
    const queue: Array<(p: GameState) => GameState> = [];
    const set = ((u: GameState | ((p: GameState) => GameState)) => {
      queue.push(typeof u === 'function' ? u : () => u);
    }) as React.Dispatch<React.SetStateAction<GameState>>;
    const amount = BankingActions.getAdCashBonusAmount(state);
    // Both taps read the same stale snapshot, as two taps in one React batch do.
    BankingActions.claimAdCashBonus(set, state);
    BankingActions.claimAdCashBonus(set, state);
    const after = queue.reduce((s, u) => u(s), state);
    expect(after.stats.money).toBe(1000 + amount);
    expect(after.settings.lastAdCashBonusWeek).toBe(state.weeksLived);
  });
});

describe('APP-1: the phone Bank CD lock line is a week of this life', () => {
  it('names the life week, not the absolute weeksLived', () => {
    const CD: BankAccount = {
      id: 'cd-1',
      name: 'Twelve-month CD',
      type: 'cd',
      balance: 5000,
      baseAPR: 0.05,
      openedWeek: 0,
      lockUntilWeek: 0,
    } as BankAccount;
    const mutate = (s: GameState): GameState => {
      const start = s.weeksLived;
      return {
        ...s,
        lifeStartWeek: start,
        banking: { ...s.banking!, accounts: [...s.banking!.accounts, { ...CD, openedWeek: start, lockUntilWeek: start + 52 }] },
      };
    };
    const view = renderWithProviders(<Seed mutate={mutate}><BankApp onBack={() => {}} /></Seed>);
    const cardButton = () =>
      view.renderer.root.findAll(
        (n) => n.props.testID === 'wallet-deck-card-account:cd-1' && n.props.accessibilityRole === 'button',
      )[0];
    act(() => cardButton().props.onPress()); // bring to the front
    act(() => cardButton().props.onPress()); // open the account page
    const withReason = view.renderer.root.findAll((n) => typeof n.props.withdrawDisabledReason === 'string');
    expect(withReason.length).toBeGreaterThan(0);
    // weeksLived + 52 for a life that began at weeksLived is week 53 of this life.
    expect(withReason[0].props.withdrawDisabledReason).toBe('Locked until week 53');
    view.unmount();
  });
});
