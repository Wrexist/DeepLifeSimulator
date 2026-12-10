/**
 * VIS2-17: Statistics said "Spent $0" after buying a $5,000 computer. `buyItem`
 * writes money directly in its updater, so it skipped the lifetime "spent"
 * counter that `updateMoney` keeps.
 */
import { buyItem, sellItem } from '@/contexts/game/actions/ItemActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { createTestGameState } from '../helpers/createTestGameState';
import { getDefaultStatistics } from '@/lib/statistics/statisticsTracker';
import { createSetGameStateStub } from '../helpers/setGameStateStub';

const deps = { updateMoney };

function stateWithComputer(owned: boolean) {
  return createTestGameState({
    stats: { money: 10_000 },
    items: [{ id: 'computer', name: 'Computer', price: 5_000, owned, description: '' }],
    lifetimeStatistics: { ...getDefaultStatistics(), totalMoneySpent: 100 },
  });
}

describe('VIS2-17: buying an item counts as money spent', () => {
  it('adds the price paid to lifetimeStatistics.totalMoneySpent', () => {
    const start = stateWithComputer(false);
    const stub = createSetGameStateStub(start);
    const res = buyItem(start, stub.setGameState, 'computer', deps);
    expect(res.success).toBe(true);
    const after = stub.current();
    const paid = start.stats.money - after.stats.money;
    expect(paid).toBeGreaterThan(0);
    expect(after.lifetimeStatistics?.totalMoneySpent).toBe(100 + paid);
  });

  it('a rejected same-batch second buy adds nothing', () => {
    const start = stateWithComputer(false);
    const stub = createSetGameStateStub(start);
    buyItem(start, stub.setGameState, 'computer', deps);
    const once = stub.current().lifetimeStatistics?.totalMoneySpent;
    buyItem(start, stub.setGameState, 'computer', deps);
    expect(stub.current().lifetimeStatistics?.totalMoneySpent).toBe(once);
  });

  it('selling is not spending (and not income)', () => {
    const start = stateWithComputer(true);
    const stub = createSetGameStateStub(start);
    sellItem(start, stub.setGameState, 'computer', deps);
    expect(stub.current().lifetimeStatistics?.totalMoneySpent).toBe(100);
    expect(stub.current().lifetimeStatistics?.totalMoneyEarned).toBe(start.lifetimeStatistics?.totalMoneyEarned);
  });
});
