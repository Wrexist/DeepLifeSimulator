/**
 * Stage 8: the session record behind the birth moment
 * (lib/moments/sessionMoments.ts). Presentation memory only: a moment exists
 * for something that happened while this session watched, never for history
 * already in the save.
 */
import {
  classifyGenerationStep,
  lifeKeyOf,
  markBirthsSeen,
  markGenerationHandoverSeen,
  observeGeneration,
  pendingBirths,
  pendingGenerationHandover,
  resetSessionMoments,
  type GenerationSighting,
} from '@/lib/moments/sessionMoments';
import { createTestGameState } from '../helpers/createTestGameState';

beforeEach(() => resetSessionMoments());

const LIFE = 'lin-a:1';

describe('lifeKeyOf', () => {
  it('is lineageId:generationNumber', () => {
    const s = createTestGameState({ lineageId: 'lin-x', generationNumber: 3 });
    expect(lifeKeyOf(s)).toBe('lin-x:3');
  });
  it('degrades a missing lineage or generation', () => {
    expect(lifeKeyOf(null)).toBe('unknown-lineage:1');
  });
});

describe('pendingBirths', () => {
  it('the first sighting is a baseline: births already in the save never show', () => {
    const kids = [
      { id: 'old', birthWeeksLived: 90 },
      { id: 'same-week', birthWeeksLived: 100 },
    ];
    expect(pendingBirths(LIFE, 100, kids)).toEqual([]);
  });

  it('a child born after the baseline is pending until seen', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [{ id: 'sam', birthWeeksLived: 101 }];
    expect(pendingBirths(LIFE, 101, kids)).toEqual(['sam']);
    // Deferred by the budget: still pending on a later week.
    expect(pendingBirths(LIFE, 105, kids)).toEqual(['sam']);
    markBirthsSeen(LIFE, ['sam']);
    expect(pendingBirths(LIFE, 105, kids)).toEqual([]);
  });

  it('twins (the same birth week) are one group', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [
      { id: 'b', birthWeeksLived: 110 },
      { id: 'a', birthWeeksLived: 110 },
    ];
    expect(pendingBirths(LIFE, 110, kids)).toEqual(['a', 'b']);
  });

  it('two births in different weeks show one after the other, earliest first', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [
      { id: 'late', birthWeeksLived: 130 },
      { id: 'early', birthWeeksLived: 120 },
    ];
    expect(pendingBirths(LIFE, 130, kids)).toEqual(['early']);
    markBirthsSeen(LIFE, ['early']);
    expect(pendingBirths(LIFE, 130, kids)).toEqual(['late']);
  });

  it('ignores children without a finite birth week', () => {
    pendingBirths(LIFE, 100, []);
    expect(pendingBirths(LIFE, 120, [{ id: 'x' }, { id: 'y', birthWeeksLived: Number.NaN }])).toEqual([]);
  });

  it('keeps a record per life: a new life baselines on its own', () => {
    pendingBirths(LIFE, 100, []);
    const heirKids = [{ id: 'g2', birthWeeksLived: 400 }];
    // Generation 2 is first seen at 400: its existing child is history.
    expect(pendingBirths('lin-a:2', 400, heirKids)).toEqual([]);
    // Back on the first life, its own baseline still applies.
    expect(pendingBirths(LIFE, 150, [{ id: 'sam', birthWeeksLived: 140 }])).toEqual(['sam']);
  });

  it('marking an unknown life does nothing', () => {
    expect(() => markBirthsSeen('nobody:1', ['x'])).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Generation handover (S2 M2 / M3)
// ---------------------------------------------------------------------------

/** Ada, generation 1, 80 weeks in, slot 1. */
function ada(over: Partial<GenerationSighting> = {}): GenerationSighting {
  return {
    lineageId: 'lin-a',
    generationNumber: 1,
    totalPrestiges: 0,
    slot: 1,
    name: 'Ada Lane',
    weeksPlayed: 80,
    lastPreviousLife: null,
    ...over,
  };
}
/** Maya, Ada's heir (the death -> heir path: `continueAsChild`). */
function maya(over: Partial<GenerationSighting> = {}): GenerationSighting {
  return {
    lineageId: 'lin-a',
    generationNumber: 2,
    totalPrestiges: 0,
    slot: 1,
    name: 'Maya Lane',
    weeksPlayed: 0,
    lastPreviousLife: { name: 'Ada Lane', generation: 1, weeksLivedAtEnd: 80 },
    ...over,
  };
}
/** A fresh prestige from Ada: a new lineage, the prestige count + 1. */
function reborn(over: Partial<GenerationSighting> = {}): GenerationSighting {
  return {
    lineageId: 'lin-b',
    generationNumber: 1,
    totalPrestiges: 1,
    slot: 1,
    name: 'Noor Vale',
    weeksPlayed: 0,
    lastPreviousLife: { name: 'Ada Lane', generation: 1, weeksLivedAtEnd: 80 },
    ...over,
  };
}

describe('generation handover', () => {
  it('the first sighting is a baseline and never fires', () => {
    observeGeneration(maya());
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('the heir path fires once, counting from the old generation, naming the old life', () => {
    observeGeneration(ada());
    observeGeneration(maya());
    const h = pendingGenerationHandover();
    expect(h).toEqual({
      id: 'lin-a:2',
      kind: 'heir',
      viaPrestige: false,
      fromGeneration: 1,
      toGeneration: 2,
      previousName: 'Ada Lane',
    });
    // Idempotent per render.
    observeGeneration(maya());
    expect(pendingGenerationHandover()?.id).toBe('lin-a:2');
    markGenerationHandoverSeen('lin-a:2');
    expect(pendingGenerationHandover()).toBeNull();
    observeGeneration(maya({ weeksPlayed: 1 }));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('the prestige child path is an heir step that went through executePrestige', () => {
    observeGeneration(ada());
    observeGeneration(maya({ totalPrestiges: 1 }));
    expect(pendingGenerationHandover()).toMatchObject({ kind: 'heir', viaPrestige: true });
  });

  it('a fresh prestige fires (new lineage, prestige count + 1)', () => {
    observeGeneration(ada());
    observeGeneration(reborn());
    expect(pendingGenerationHandover()).toMatchObject({
      id: 'lin-b:1',
      kind: 'prestige',
      viaPrestige: true,
      fromGeneration: 1,
      toGeneration: 1,
    });
  });

  it('follows the life as it is played: the proof uses the latest weeks', () => {
    observeGeneration(ada({ weeksPlayed: 79 }));
    observeGeneration(ada({ weeksPlayed: 80 }));
    observeGeneration(maya());
    expect(pendingGenerationHandover()?.kind).toBe('heir');
  });

  it('a load of another lineage never fires, even one prestige ahead', () => {
    observeGeneration(ada());
    // Another save: its last previous life is not the one we were watching.
    observeGeneration(
      reborn({ lastPreviousLife: { name: 'Someone Else', generation: 4, weeksLivedAtEnd: 300 } }),
    );
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('a slot switch never fires, even with a matching record', () => {
    observeGeneration(ada());
    observeGeneration(maya({ slot: 2 }));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('a save with no record of the old life never fires', () => {
    observeGeneration(ada());
    observeGeneration(maya({ lastPreviousLife: null }));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('a jump of more than one generation is a load, not a handover', () => {
    observeGeneration(ada());
    observeGeneration(maya({ generationNumber: 3 }));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('a record from a different week of the old life is not this handover', () => {
    observeGeneration(ada());
    observeGeneration(maya({ lastPreviousLife: { name: 'Ada Lane', generation: 1, weeksLivedAtEnd: 60 } }));
    expect(pendingGenerationHandover()).toBeNull();
  });

  it('never invents the previous name', () => {
    observeGeneration(ada({ name: undefined }));
    observeGeneration(maya({ lastPreviousLife: { generation: 1, weeksLivedAtEnd: 80 } }));
    const h = pendingGenerationHandover();
    expect(h?.kind).toBe('heir');
    expect(h && 'previousName' in h).toBe(false);
  });

  it('classifyGenerationStep: the same life is no step', () => {
    expect(classifyGenerationStep(ada(), ada({ weeksPlayed: 81 }))).toBeNull();
  });
});
