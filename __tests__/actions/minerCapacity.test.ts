/**
 * ECON-6 / jury D8 (2026-12-09): ONE rule set for buying a mining rig.
 *
 * The Mining app's Buy button created a default warehouse when there was none
 * and applied no capacity cap, while `resolveBuyMiner` (the action layer)
 * demanded a $50k warehouse and capped the fleet at `10 + (level-1)*5` - with
 * the warehouse buy and upgrade reachable only from the dev TestRunner. The
 * jury kept the shipped Buy behaviour and deleted the half-wired warehouse /
 * capacity rules, and the button now commits through `resolveBuyMiner` itself.
 *
 * These pin that the UI commit path and the action agree on the same state:
 * same accept or refuse, same charge, same rig count.
 */
import fs from 'fs';
import path from 'path';
import type React from 'react';
import * as company from '@/contexts/game/company';
import { buyMiner, resolveBuyMiner } from '@/contexts/game/company';
import { MINER_PRICES } from '@/lib/economy/constants';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const ROOT = path.join(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function batched(initial: GameState) {
  let state = initial;
  const setState = ((update: React.SetStateAction<GameState>) => {
    state = typeof update === 'function' ? (update as (s: GameState) => GameState)(state) : update;
  }) as React.Dispatch<React.SetStateAction<GameState>>;
  return { setState, get: () => state };
}

const withMoney = (money: number, warehouse?: GameState['warehouse']): GameState => {
  const base = createTestGameState();
  return { ...base, stats: { ...base.stats, money }, warehouse };
};

/** What the Mining app's Buy button commits, read from its source. */
const uiCommitBody = () => {
  const src = read('components/computer/BitcoinMiningApp.tsx');
  return src.slice(src.indexOf('const commitBuyMiner'), src.indexOf('const handleSellMiner'));
};

describe('the Buy button and the action share one rule set', () => {
  it('the UI commits through resolveBuyMiner, inside the updater, with no rules of its own', () => {
    const body = uiCommitBody();
    expect(body).toMatch(/setGameState\(\(prev\) => resolveBuyMiner\(prev, tierId, label, price\)\.state\)/);
    // No second, hand-written rule set left in the component.
    expect(body).not.toMatch(/applyMoneyDelta\(/);
    expect(body).not.toMatch(/prev\.warehouse \?\?/);
  });

  const cases: { name: string; state: () => GameState; tier: string }[] = [
    { name: 'no warehouse yet (first rig)', state: () => withMoney(10_000), tier: 'basic' },
    {
      name: 'a 600-rig fleet (above the deleted cap of 55)',
      state: () => withMoney(1_000_000, { level: 1, miners: { basic: 600 }, minerDurability: { basic: 40 } }),
      tier: 'basic',
    },
    { name: 'cannot afford it', state: () => withMoney(10), tier: 'basic' },
  ];

  it.each(cases)('$name: the action and the UI commit produce the same state', ({ state, tier }) => {
    const price = MINER_PRICES[tier];
    const snapshot = state();

    // The action layer (CompanyActionsContext.buyMiner -> company.buyMiner).
    const action = batched(snapshot);
    const result = buyMiner(snapshot, action.setState, tier, 'Basic Miner', price);

    // The UI's commit: exactly the updater BitcoinMiningApp dispatches.
    const ui = batched(snapshot);
    ui.setState((prev) => resolveBuyMiner(prev, tier, 'Basic Miner', price).state);

    expect(ui.get().stats.money).toBe(action.get().stats.money);
    expect(ui.get().warehouse).toEqual(action.get().warehouse);
    const bought = result.success;
    expect(action.get().stats.money).toBe(bought ? snapshot.stats.money - price : snapshot.stats.money);
  });

  it('the first rig creates the default warehouse and charges only the rig', () => {
    const snapshot = withMoney(10_000);
    const price = MINER_PRICES.basic;
    const res = resolveBuyMiner(snapshot, 'basic', 'Basic Miner', price);
    expect(res.success).toBe(true);
    expect(res.state.stats.money).toBe(10_000 - price);
    expect(res.state.warehouse).toMatchObject({ level: 1, selectedCrypto: 'btc', miners: { basic: 1 } });
  });

  it('a same-batch double tap with money for one rig buys one', () => {
    const price = MINER_PRICES.basic;
    const snapshot = withMoney(price + 1);
    const { setState, get } = batched(snapshot);
    const commit = () => setState((prev) => resolveBuyMiner(prev, 'basic', 'Basic Miner', price).state);
    commit();
    commit();
    expect(get().warehouse?.miners.basic).toBe(1);
    expect(get().stats.money).toBe(1);
  });
});

describe('the half-wired warehouse rules are gone', () => {
  it('company.ts exports no warehouse buy / upgrade', () => {
    const exported = Object.keys(company);
    for (const name of ['buyWarehouse', 'resolveBuyWarehouse', 'upgradeWarehouse', 'resolveUpgradeWarehouse']) {
      expect(exported).not.toContain(name);
    }
  });

  it('no production file still says "Warehouse is full"', () => {
    for (const rel of [
      'contexts/game/company.ts',
      'contexts/game/CompanyActionsContext.tsx',
      'components/computer/BitcoinMiningApp.tsx',
    ]) {
      expect(read(rel)).not.toMatch(/Warehouse is full/);
    }
  });

  it('the actions context no longer offers them', () => {
    const ctx = read('contexts/game/CompanyActionsContext.tsx');
    expect(ctx).not.toMatch(/\bbuyWarehouse\b/);
    expect(ctx).not.toMatch(/\bupgradeWarehouse\b/);
  });
});
