/**
 * Codex review, PR #287: when `computeWeeklyIncome` throws, the guarded
 * fallback pays the streams the tick already computed, unmultiplied. It used
 * to drop the partner's share - a base stream exactly like salary - so a bad
 * bonus row cost a married player their household income for the week, in
 * cash and in the recap. The fallback now computes the share in its own guard.
 *
 * The tick is one 4k-line updater with no seam for forcing the aggregation to
 * throw, so the wiring is pinned at the source (the pattern the guardTick
 * suites use) and the stream itself is pinned on the real helper.
 */
import * as fs from 'fs';
import * as path from 'path';
import { householdPartnerIncome, PARTNER_INCOME_THRESHOLD } from '@/contexts/game/actions/weekly/applyIncome';
import type { GameState } from '@/contexts/game/types';

const src = fs.readFileSync(path.join(__dirname, '../../contexts/game/GameActionsContext.tsx'), 'utf8');

describe('weekly income fallback keeps the partner share', () => {
  it('computes the share in its own guard, outside the aggregation that threw', () => {
    expect(src).toMatch(
      /const fallbackPartnerIncome = finiteOrZero\(guardTick\('partnerIncomeFallback', \(\) => householdPartnerIncome\(prevState\.relationships\), 0\)\);/
    );
  });

  it('adds it to the unmultiplied total and reports it, instead of 0', () => {
    const block = /const unmultipliedIncome = ([\s\S]*?);\n/.exec(src)?.[1] ?? '';
    expect(block).toContain('fallbackPartnerIncome');
    expect(src).toMatch(/\{ partnerIncome: fallbackPartnerIncome, baseTotalIncome: unmultipliedIncome,/);
    expect(src).not.toMatch(/\{ partnerIncome: 0, baseTotalIncome: unmultipliedIncome,/);
  });

  it('is a real, positive stream for a qualifying partner', () => {
    const rels = [
      { id: 'p', name: 'Sam', type: 'spouse', relationshipScore: PARTNER_INCOME_THRESHOLD + 10, income: 52_000 },
    ] as unknown as GameState['relationships'];
    expect(householdPartnerIncome(rels)).toBeGreaterThan(0);
  });
});
