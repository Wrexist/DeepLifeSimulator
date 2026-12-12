/**
 * Stage 8: the generation handover proof against the REAL transitions.
 *
 * The other handover suites hand-build `previousLives`. These run the pure
 * state builders the game actually uses (`continueAsChild` for death -> heir,
 * `executePrestige` for both prestige paths) on a `createTestGameState()` life
 * and feed the before/after states through the same sighting the component
 * records, so a change to `buildLifeRecord` or to what a transition stamps
 * that breaks the proof fails here.
 */
import type { ChildInfo, GameState } from '@/contexts/game/types';
import { continueAsChild, executePrestige } from '@/lib/prestige/prestigeExecution';
import {
  markGenerationHandoverSeen,
  observeGeneration,
  pendingGenerationHandover,
  resetSessionMoments,
} from '@/lib/moments/sessionMoments';
import { generationSightingOf } from '@/components/moments/GenerationHandover';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

const START = 104;
const heir: ChildInfo = {
  id: 'kid-maya',
  name: 'Maya',
  type: 'child',
  relationshipScore: 80,
  personality: 'Calm',
  gender: 'female',
  age: 22,
};

function life(): GameState {
  const base = createTestGameState();
  const s = createTestGameState({
    lineageId: 'lin-lane',
    generationNumber: 1,
    weeksLived: START + 80,
    lifeStartWeek: START,
    userProfile: { ...base.userProfile, firstName: 'Ada', lastName: 'Lane', name: 'Ada Lane' },
    previousLives: [],
  });
  s.stats.money = 100_000_000; // far above every prestige threshold
  return { ...s, family: { ...s.family, children: [heir] } };
}

/** Watch `before`, then `after`, the way the mounted component would (same slot). */
function watch(before: GameState, after: GameState) {
  observeGeneration(generationSightingOf(before, 1));
  // Re-renders before the step are idempotent.
  observeGeneration(generationSightingOf(before, 1));
  observeGeneration(generationSightingOf(after, 1));
  return pendingGenerationHandover();
}

beforeEach(() => resetSessionMoments());

describe('generation handover on the real transitions', () => {
  it('death -> heir (`continueAsChild`): fires once, as an heir step without the prestige cue', () => {
    const before = life();
    const after = continueAsChild(before, heir.id);
    expect(after.lineageId).toBe(before.lineageId);
    const h = watch(before, after);
    expect(h).toMatchObject({
      kind: 'heir',
      viaPrestige: false,
      fromGeneration: 1,
      toGeneration: 2,
      previousName: 'Ada Lane',
    });
    // Once: further renders of the new life do not re-arm it after it is closed.
    markGenerationHandoverSeen(h!.id);
    observeGeneration(generationSightingOf(after, 1));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('prestige, fresh life (`executePrestige` reset): fires once, as a prestige step', () => {
    const before = life();
    const after = executePrestige(before, 'reset');
    expect(after).not.toBe(before); // the gate passed: a real prestige ran
    const h = watch(before, after);
    expect(h).toMatchObject({ kind: 'prestige', viaPrestige: true, fromGeneration: 1, previousName: 'Ada Lane' });
    markGenerationHandoverSeen(h!.id);
    observeGeneration(generationSightingOf(after, 1));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('prestige, heir path (`executePrestige` child): fires once, as an heir step that went through prestige', () => {
    const before = life();
    const after = executePrestige(before, 'child', heir.id);
    expect(after).not.toBe(before);
    const h = watch(before, after);
    // Same lineage, the next generation, and the prestige count rose.
    expect(h).toMatchObject({ kind: 'heir', viaPrestige: true, fromGeneration: 1, toGeneration: 2, previousName: 'Ada Lane' });
    markGenerationHandoverSeen(h!.id);
    observeGeneration(generationSightingOf(after, 1));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('the same transition seen from another slot never fires', () => {
    const before = life();
    const after = continueAsChild(before, heir.id);
    observeGeneration(generationSightingOf(before, 1));
    observeGeneration(generationSightingOf(after, 2));
    expect(pendingGenerationHandover()).toBeNull();
  });
});
