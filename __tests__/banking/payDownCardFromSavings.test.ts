/**
 * ECO-7 for cards (swarm 3 F1b-4). `payDownCard` treated BOTH mirror accounts
 * as cash, so a payment from the savings mirror was capped by and charged to
 * `stats.money` while `bankSavings` stayed whole. It also checked only
 * `showDeathPopup` directly; it now uses the shared `isPlayerBlocked` guard
 * like `prepayLoan`. Gate and charge run in one updater (§4.4).
 */
import { payDownCard } from '@/contexts/game/actions/BankingActions';
import { LEGACY_CHECKING_ACCOUNT_ID, LEGACY_SAVINGS_ACCOUNT_ID } from '@/lib/banking/operations';
import { createSetGameStateStub } from '../helpers/setGameStateStub';
import { createTestGameState } from '../helpers/createTestGameState';
import type { CreditCard, GameState } from '@/contexts/game/types';

const card: CreditCard = {
  id: 'card1', name: 'Card', tier: 'basic' as CreditCard['tier'], creditLimit: 10_000, balance: 4_000,
  baseAPR: 0.2, rewardsRate: 0, rewardsType: 'cashback' as CreditCard['rewardsType'], pendingRewards: 0,
  openedWeek: 0, minCreditScore: 0,
};

function withCard(over: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return {
    ...base,
    stats: { ...base.stats, money: 3_000 },
    bankSavings: 2_500,
    banking: {
      ...base.banking!,
      accounts: [
        // Stale mirrors on purpose: the live pools are cash 3,000 / savings 2,500.
        { id: LEGACY_CHECKING_ACCOUNT_ID, type: 'checking', name: 'Checking', balance: 0, baseAPR: 0, openedWeek: 0 },
        { id: LEGACY_SAVINGS_ACCOUNT_ID, type: 'savings', name: 'Savings', balance: 99_999, baseAPR: 0.02, openedWeek: 0 },
      ],
      creditCards: [card],
    },
    ...over,
  };
}

describe('payDownCard funding pools', () => {
  it('from the savings mirror: takes from bankSavings, leaves cash alone, capped by live savings (failed before)', () => {
    const stub = createSetGameStateStub(withCard());
    payDownCard(stub.setGameState, 'card1', LEGACY_SAVINGS_ACCOUNT_ID, 4_000);
    const next = stub.current();
    expect(next.stats.money).toBe(3_000);
    expect(next.bankSavings).toBe(0);
    expect(next.banking!.creditCards[0].balance).toBe(1_500);
  });

  it('from checking: still charges cash, not savings', () => {
    const stub = createSetGameStateStub(withCard());
    payDownCard(stub.setGameState, 'card1', LEGACY_CHECKING_ACCOUNT_ID, 1_000);
    const next = stub.current();
    expect(next.stats.money).toBe(2_000);
    expect(next.bankSavings).toBe(2_500);
    expect(next.banking!.creditCards[0].balance).toBe(3_000);
  });

  it('a double tap in one batch cannot pay more than savings holds', () => {
    const stub = createSetGameStateStub(withCard());
    payDownCard(stub.setGameState, 'card1', LEGACY_SAVINGS_ACCOUNT_ID, 2_000);
    payDownCard(stub.setGameState, 'card1', LEGACY_SAVINGS_ACCOUNT_ID, 2_000);
    const next = stub.current();
    expect(next.bankSavings).toBe(0);
    expect(next.banking!.creditCards[0].balance).toBe(1_500);
    expect(next.stats.money).toBe(3_000);
  });

  it('does nothing once the player is dead', () => {
    const s = withCard({ showDeathPopup: true });
    const stub = createSetGameStateStub(s);
    payDownCard(stub.setGameState, 'card1', LEGACY_SAVINGS_ACCOUNT_ID, 1_000);
    expect(stub.current()).toBe(s);
  });
});
