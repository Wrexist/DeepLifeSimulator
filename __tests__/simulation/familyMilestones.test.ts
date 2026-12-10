/**
 * A family life reaches marriage on the real tick (swarm pass 2, E7 / BAL-9).
 *
 * Before the harness could move in, no persona ever reached marriage: the
 * romance and family personas held a partner from week ~33 to week 250 and
 * never proposed, because `proposeMarriage` needs `livingTogether` and the
 * simulator had no way to move in. So weddings, children, the grandchild roll
 * and heir inheritance had no persona coverage at all (CLAUDE.md §4.8: "a
 * persona that never reaches a system cannot measure it").
 *
 * This gate pins the path itself, not a balance number: FAMILY-FOCUSED, playing
 * only through the production actions (move in, propose, book the wedding, the
 * tick holds it), is married by week 150. If the game blocks that path, this
 * fails - and the fix belongs in the game, not in this assertion.
 *
 * One life, seed 1, run until the wedding (or week 150, whichever is first).
 * In the normal suite on purpose (not RUN_* gated): it is the only thing
 * standing in front of the marriage path. Measured 2026-12-10: moved in and
 * engaged at week 34, married at week 38 (courthouse), first child born ~week
 * 89 and a second ~week 139 when the life is run on to 150. Children are
 * reported, not gated, until those numbers have been looked at.
 */
import fs from 'fs';
import { runPersona, type SimResult } from '../helpers/earlyGameSim';
import { SOCIAL_PERSONAS } from '../helpers/socialPersonas';

// Exercise real saves against read-after-write storage rather than the UI stub.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual<typeof import('../helpers/statefulAsyncStorage')>('../helpers/statefulAsyncStorage')
    .createStatefulAsyncStorageMock(),
);

jest.setTimeout(10 * 60 * 1000);

const WEEKS = 150;
let family: SimResult;

beforeAll(async () => {
  const spec = SOCIAL_PERSONAS['FAMILY-FOCUSED'];
  family = await runPersona({
    name: 'FAMILY-FOCUSED',
    scenarioId: spec.scenarioId,
    seed: 1,
    weeks: WEEKS,
    policy: spec.make(),
    stopWhen: (s) => (s.relationships ?? []).some((r) => r?.type === 'spouse'),
  });
  if (process.env.DUMP) {
    // The soak convention (CLAUDE.md §4.3): jest swallows console output.
    fs.writeFileSync(process.env.DUMP, JSON.stringify(family.rows.map((r) => ({ week: r.week, romance: r.romance, children: r.children, cash: r.cash, health: r.health, notes: r.notes })), null, 1));
  }
});

/** The first week a row shows `stage`, or null. */
function firstWeek(r: SimResult, stage: string): number | null {
  return r.rows.find((row) => row.romance === stage)?.week ?? null;
}

describe('FAMILY-FOCUSED reaches marriage through the production actions', () => {
  it('is alive for the whole run', () => {
    expect(family.died).toBe(false);
  });

  it('moves in, proposes and is married by week 150', () => {
    const notes = family.rows.flatMap((row) => row.notes);
    // Each milestone happened through its action, in order.
    expect(notes).toContain('moved in');
    expect(notes.some((n) => n.startsWith('proposed'))).toBe(true);
    expect(notes.some((n) => n.startsWith('wedding booked'))).toBe(true);

    const engaged = firstWeek(family, 'engaged');
    const married = firstWeek(family, 'spouse');
    expect(engaged).not.toBeNull();
    expect(married).not.toBeNull();
    expect(married!).toBeGreaterThan(engaged!);
    expect(married!).toBeLessThanOrEqual(WEEKS);

    // The tick's wedding wrote a real spouse record and the family slot.
    const s = family.finalState;
    const spouse = (s.relationships ?? []).find((r) => r?.type === 'spouse');
    expect(spouse).toBeDefined();
    expect(s.family?.spouse?.id).toBe(spouse!.id);
  });
});
