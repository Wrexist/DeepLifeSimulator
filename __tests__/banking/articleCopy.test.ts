/**
 * C2-2 (swarm 3): two banking refusals built "a" + a data name and printed
 * "for a auto loan" and "You already have a Everyday Checking account".
 * Both go through `withArticle` now.
 */
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { quoteLoan } from '@/lib/banking/operations';
import { openNewAccount } from '@/contexts/game/actions/BankingActions';

describe('banking refusals use the right indefinite article', () => {
  it('an auto loan refused on credit score reads "an auto loan"', () => {
    const base = createTestGameState();
    const banking = { ...base.banking!, creditScore: { ...base.banking!.creditScore, score: 300 } };
    const quote = quoteLoan(banking, [], { principal: 5_000, termWeeks: 52, type: 'auto', weeklyIncome: 10_000 });
    expect(quote.rejected).toBe(true);
    expect('reason' in quote && quote.reason).toMatch(/for an auto loan$/);
  });

  it('a personal loan keeps "a"', () => {
    const base = createTestGameState();
    const banking = { ...base.banking!, creditScore: { ...base.banking!.creditScore, score: 300 } };
    const quote = quoteLoan(banking, [], { principal: 5_000, termWeeks: 52, type: 'personal', weeklyIncome: 10_000 });
    expect('reason' in quote && quote.reason).toMatch(/for a personal loan$/);
  });

  it('a second checking account named "Everyday Checking" is refused with "an Everyday Checking"', () => {
    const base = createTestGameState();
    const owned = {
      ...base.banking!.accounts.find((a) => a.type === 'checking')!,
      id: 'player-checking-1',
    };
    const state: GameState = createTestGameState({
      banking: { ...base.banking!, accounts: [...base.banking!.accounts, owned] },
    });
    const set = jest.fn();
    const result = openNewAccount(state, set, {
      type: 'checking',
      name: 'Everyday Checking',
      initialDeposit: 0,
      baseAPR: 0,
    });
    expect(result.success).toBe(false);
    expect(result.message).toBe('You already have an Everyday Checking account.');
    expect(set).not.toHaveBeenCalled();
  });
});
