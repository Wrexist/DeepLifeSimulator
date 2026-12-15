/**
 * The real week loop writes v61 `history` once per tick, inside the guarded
 * block, deterministically (CLAUDE.md §4.3).
 */
import { runPersona } from '../helpers/earlyGameSim';
import { readSeries } from '@/lib/history/ring';

jest.setTimeout(120_000);

describe('history on the real tick', () => {
  it('writes one point per played week, stamped with weeksLived, and replays identically', async () => {
    const run = () => runPersona({ name: 'history', weeks: 4, seed: 7, policy: () => {} });
    const a = await run();
    const b = await run();
    const nw = readSeries(a.finalState.history, 'netWorth');
    expect(nw).toHaveLength(4);
    expect(nw[nw.length - 1].week).toBe(a.finalState.weeksLived);
    for (let i = 1; i < nw.length; i++) expect(nw[i].week).toBe(nw[i - 1].week + 1);
    expect(readSeries(a.finalState.history, 'health')).toHaveLength(4);
    expect(readSeries(a.finalState.history, 'cash').at(-1)?.value).toBe(Math.round(a.finalState.stats.money));
    expect(JSON.stringify(a.finalState.history)).toBe(JSON.stringify(b.finalState.history));
  });
});
