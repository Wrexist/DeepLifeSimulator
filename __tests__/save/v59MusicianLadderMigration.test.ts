/**
 * v59 (BAL-5, swarm pass 2, 2026-12-09): the musician's Recording Artist /
 * Rock Star pay drops from $1,090 / $2,120 to $800 / $1,400. Career ladders are
 * stored BY VALUE (the v53/v54/v57 rule), so without the migration a save that
 * already holds the musician career would keep paying the old numbers.
 */
import { runMigrations } from '@/utils/saveMigrations';
import { INITIAL_CAREERS } from '@/lib/careers/careerData';
import { STATE_VERSION } from '@/contexts/game/initialState';
import { createTestGameState } from '../helpers/createTestGameState';

type AnyState = Record<string, any>;

/** The musician ladder as v58 shipped it. */
const V58_MUSICIAN = [110, 130, 175, 575, 1090, 2120];

function v58Save(): AnyState {
  const s = JSON.parse(JSON.stringify(createTestGameState({ weeksLived: 600 }))) as AnyState;
  s.version = 58;
  const musician = s.careers.find((c: AnyState) => c.id === 'musician');
  musician.levels = musician.levels.map((lvl: AnyState, i: number) => ({ ...lvl, salary: V58_MUSICIAN[i] }));
  musician.level = 5;
  musician.progress = 61;
  musician.accepted = true;
  s.careers.push({ id: 'modded_career', levels: [{ name: 'Mod', salary: 9999 }], level: 0, progress: 0, accepted: false });
  return s;
}

const migrate = (s: AnyState) => runMigrations(JSON.parse(JSON.stringify(s)));

describe('v59 migration - the musician ladder', () => {
  it('the code ladder is the BAL-5 one', () => {
    const code = INITIAL_CAREERS.find((c) => c.id === 'musician')!;
    expect(code.levels.map((l) => l.salary)).toEqual([110, 130, 175, 575, 800, 1400]);
    expect(STATE_VERSION).toBeGreaterThanOrEqual(59);
  });

  it('a v58 save adopts the new pay and keeps every progress field', () => {
    const save = v58Save();
    expect(save.careers.find((c: AnyState) => c.id === 'musician').levels[5].salary).toBe(2120);

    const { state, errors } = migrate(save);
    expect(errors).toEqual([]);
    expect((state as AnyState).version).toBe(STATE_VERSION);
    const musician = (state as AnyState).careers.find((c: AnyState) => c.id === 'musician');
    expect(musician.levels.map((l: AnyState) => l.salary)).toEqual([110, 130, 175, 575, 800, 1400]);
    expect(musician).toMatchObject({ level: 5, progress: 61, accepted: true });
    // experienceRequired / description survive the adoption (only name and salary are adopted).
    expect(musician.levels[5].experienceRequired).toBe(170);
  });

  it('leaves unknown ids and the other ladders alone', () => {
    const save = v58Save();
    const others = (s: AnyState) =>
      s.careers.filter((c: AnyState) => c.id !== 'musician').map((c: AnyState) => c.levels.map((l: AnyState) => l.salary));
    const before = others(save);
    const after = others(migrate(save).state as AnyState);
    expect(after).toEqual(before);
    expect((migrate(save).state as AnyState).careers.find((c: AnyState) => c.id === 'modded_career').levels[0].salary).toBe(9999);
  });

  it('is idempotent on a save already at the new pay', () => {
    const once = migrate(v58Save()).state as AnyState;
    const twice = migrate({ ...once, version: 58 }).state as AnyState;
    expect(twice.careers).toEqual(once.careers);
  });
});
