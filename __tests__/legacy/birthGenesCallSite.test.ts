/**
 * SOC-5 follow-up: the week loop hands the birth the parent's state, so a
 * newborn carries its genes from its birth week instead of waiting for the
 * first aging pass. `applyPregnancyProgression` accepts the parent as an
 * optional third argument (unit-tested in geneticsWiring.test.ts); this pins
 * that the one production caller actually passes it.
 */

import fs from 'fs';
import path from 'path';

const SOURCE = fs.readFileSync(
  path.join(__dirname, '..', '..', 'contexts', 'game', 'GameActionsContext.tsx'),
  'utf8',
);

describe('birth genes at the call site', () => {
  it('every applyPregnancyProgression call in the week loop passes the parent state', () => {
    const calls = SOURCE.match(/applyPregnancyProgression\(([^)]*)\)/g) || [];
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      const args = call.slice(call.indexOf('(') + 1, -1).split(',').map((a) => a.trim()).filter(Boolean);
      expect(`${call}: ${args.length}`).toBe(`${call}: 3`);
      expect(args[2]).toBe('prevState');
    }
  });
});
