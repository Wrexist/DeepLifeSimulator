/**
 * Immersive 2 Stage C (IM3-01): the pure side of the life milestone watcher.
 * Ranking, one moment per week, and never re-firing on load, rewind, a jump,
 * a new life or a replayed week.
 */
import {
  LIFE_MILESTONE_RANK,
  diffLifeMilestones,
  lifeMilestoneFoldsBanner,
  lifeMilestoneSnapshot,
  markLifeMilestoneSeen,
  milestoneBannerIds,
  observeLifeMilestones,
  pendingLifeMilestone,
  pickWeeklyLifeMilestone,
  recordLifeMilestonePresented,
  resetLifeMilestones,
  sameLifeMilestoneSnapshot,
  type LifeMilestoneCandidate,
  type LifeMilestoneSnapshot,
} from '@/lib/moments/lifeMilestones';
import { createTestGameState } from '../helpers/createTestGameState';

const KEY = 'lin-a:1';

function snap(weeksLived: number, extra: Partial<LifeMilestoneSnapshot> = {}): LifeMilestoneSnapshot {
  return {
    lifeKey: KEY,
    weeksLived,
    degrees: [],
    jobId: null,
    jobPay: 0,
    millionaire: false,
    ambitionId: null,
    ambitionDone: false,
    chapters: [],
    ...extra,
  };
}

/** A week that produces all five milestones at once. */
const everything = (w: number): LifeMilestoneSnapshot =>
  snap(w, {
    degrees: ['bachelor'],
    jobId: 'engineer',
    jobPay: 900,
    millionaire: true,
    ambitionId: 'tycoon',
    ambitionDone: true,
    chapters: ['ch2_settling_in'],
  });

beforeEach(() => resetLifeMilestones());

describe('ranking', () => {
  it('is first $1M, then graduation, hired, ambition, chapter', () => {
    expect(LIFE_MILESTONE_RANK).toEqual(['first-million', 'graduation', 'hired', 'ambition', 'chapter']);
  });

  it('picks the highest-ranked candidate, whatever the order', () => {
    const c = (kind: LifeMilestoneCandidate['kind'], id: string): LifeMilestoneCandidate => ({ kind, id, refId: null, week: 5 });
    expect(pickWeeklyLifeMilestone([c('chapter', 'chapter:x'), c('hired', 'hired:y:5'), c('graduation', 'graduation:z')])?.kind).toBe(
      'graduation',
    );
    expect(pickWeeklyLifeMilestone([c('ambition', 'ambition:a'), c('first-million', 'first-million')])?.kind).toBe('first-million');
    expect(pickWeeklyLifeMilestone([])).toBeNull();
  });

  it('breaks a tie on the smaller id (two degrees the same week)', () => {
    const a: LifeMilestoneCandidate = { kind: 'graduation', id: 'graduation:b', refId: 'b', week: 5 };
    const b: LifeMilestoneCandidate = { kind: 'graduation', id: 'graduation:a', refId: 'a', week: 5 };
    expect(pickWeeklyLifeMilestone([a, b])?.id).toBe('graduation:a');
  });
});

describe('diff', () => {
  it('finds each milestone across one landed week', () => {
    const kinds = diffLifeMilestones(snap(10), everything(11)).map((c) => c.kind).sort();
    expect(kinds).toEqual(['ambition', 'chapter', 'first-million', 'graduation', 'hired']);
  });

  it('a better-paid job counts as hired; a worse one does not', () => {
    const was = snap(10, { jobId: 'retail', jobPay: 300 });
    expect(diffLifeMilestones(was, snap(11, { jobId: 'engineer', jobPay: 900 })).map((c) => c.kind)).toEqual(['hired']);
    expect(diffLifeMilestones(was, snap(11, { jobId: 'janitor', jobPay: 200 }))).toEqual([]);
  });

  it('a promotion in the same job is not a hire (it has its own sheet)', () => {
    expect(diffLifeMilestones(snap(10, { jobId: 'retail', jobPay: 300 }), snap(11, { jobId: 'retail', jobPay: 500 }))).toEqual([]);
  });

  it('is empty unless the step is exactly one week of the same life', () => {
    expect(diffLifeMilestones(snap(10), everything(10))).toEqual([]);
    expect(diffLifeMilestones(snap(10), everything(12))).toEqual([]);
    expect(diffLifeMilestones(snap(10), everything(9))).toEqual([]);
    expect(diffLifeMilestones(snap(10), { ...everything(11), lifeKey: 'lin-b:1' })).toEqual([]);
  });
});

describe('session record', () => {
  it('the first sighting is a baseline: a loaded save never fires', () => {
    observeLifeMilestones(everything(200));
    expect(pendingLifeMilestone(KEY)).toBeNull();
    observeLifeMilestones(everything(200));
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('a landed week gives ONE moment, the top-ranked; the rest stay banners', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    expect(pendingLifeMilestone(KEY)?.kind).toBe('first-million');
    markLifeMilestoneSeen(KEY, 'first-million');
    // The week's other milestones never follow as sheets.
    expect(pendingLifeMilestone(KEY)).toBeNull();
    observeLifeMilestones(everything(11));
    expect(pendingLifeMilestone(KEY)).toBeNull();
    observeLifeMilestones(everything(12));
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('is idempotent across re-renders of the same state', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    expect(pendingLifeMilestone(KEY)?.id).toBe('graduation:bachelor');
  });

  it('a deferred moment stays pending across later weeks, and holds its place', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    observeLifeMilestones(snap(12, { degrees: ['bachelor'], chapters: ['ch3_on_the_rise'] }));
    expect(pendingLifeMilestone(KEY)?.id).toBe('graduation:bachelor');
    markLifeMilestoneSeen(KEY, 'graduation:bachelor');
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('a rewind re-baselines, and replaying the week does not show the moment again', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    markLifeMilestoneSeen(KEY, 'graduation:bachelor');
    // Time Machine: back to week 9, then play forward through the same week.
    observeLifeMilestones(snap(9));
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('a rewind drops an unseen pending moment for good', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    expect(pendingLifeMilestone(KEY)).not.toBeNull();
    observeLifeMilestones(snap(8));
    expect(pendingLifeMilestone(KEY)).toBeNull();
    observeLifeMilestones(snap(9));
    observeLifeMilestones(snap(10));
    observeLifeMilestones(snap(11, { degrees: ['bachelor'] }));
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('a jump of several weeks (a later save of the same life) fires nothing', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(30));
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });

  it('a new life (heir, prestige, another slot) baselines on its own', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones({ ...everything(11), lifeKey: 'lin-a:2' });
    expect(pendingLifeMilestone('lin-a:2')).toBeNull();
    expect(pendingLifeMilestone(KEY)).toBeNull();
  });
});

describe('snapshot of a real state', () => {
  it('reads graduated programmes, the job and the chapters', () => {
    const base = createTestGameState({ lineageId: 'lin-s', generationNumber: 3, weeksLived: 400 });
    const state = createTestGameState({
      lineageId: 'lin-s',
      generationNumber: 3,
      weeksLived: 400,
      completedChapters: ['ch2_settling_in', 'ch1_fresh_start'],
      educations: [
        ...(base.educations ?? []).map((e) => ({ ...e, completed: false })),
        { id: 'done', name: 'Done', description: '', cost: 0, duration: 10, completed: true, weeksRemaining: 0 },
        { id: 'inherited', name: 'Inherited', description: '', cost: 0, duration: 10, completed: true },
      ],
    });
    const s = lifeMilestoneSnapshot(state);
    expect(s.lifeKey).toBe('lin-s:3');
    expect(s.weeksLived).toBe(400);
    expect(s.degrees).toEqual(['done']);
    expect(s.chapters).toEqual(['ch1_fresh_start', 'ch2_settling_in']);
    expect(sameLifeMilestoneSnapshot(s, lifeMilestoneSnapshot(state))).toBe(true);
    expect(sameLifeMilestoneSnapshot(s, { ...s, weeksLived: 401 })).toBe(false);
  });

  it('first-million comes from buildMilestones (peak net worth)', () => {
    const rich = createTestGameState();
    rich.lifetimeStatistics = { ...(rich.lifetimeStatistics ?? {}), peakNetWorth: 1_200_000 } as typeof rich.lifetimeStatistics;
    expect(lifeMilestoneSnapshot(rich).millionaire).toBe(true);
    expect(lifeMilestoneSnapshot(createTestGameState()).millionaire).toBe(false);
  });
});

describe('banner fold: the sheet stands in for its own banner, nothing else', () => {
  it('maps each kind to the banner id that announces it', () => {
    const c = (kind: LifeMilestoneCandidate['kind'], refId: string | null): LifeMilestoneCandidate => ({ kind, id: 'x', refId, week: 1 });
    expect(milestoneBannerIds(c('graduation', 'bachelor'))).toEqual(['education-complete-bachelor']);
    expect(milestoneBannerIds(c('hired', 'engineer'))).toEqual(['hired-engineer']);
    expect(milestoneBannerIds(c('ambition', 'tycoon'))).toEqual(['ambition-fulfilled-tycoon']);
    expect(milestoneBannerIds(c('chapter', 'ch2'))).toEqual(['chapter-complete-ch2']);
    expect(milestoneBannerIds(c('first-million', null))).toEqual(['first_million']);
  });

  it('folds only the shown milestone, only for its week, and still after the dismissal', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    expect(pendingLifeMilestone(KEY)?.kind).toBe('first-million');
    recordLifeMilestonePresented(KEY, 'first-million');
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(true);
    // The week's other milestones keep their banners.
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'education-complete-bachelor')).toBe(false);
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'hired-engineer')).toBe(false);
    // Another week, another life: nothing folds.
    expect(lifeMilestoneFoldsBanner(KEY, 12, 'first_million')).toBe(false);
    expect(lifeMilestoneFoldsBanner('other:1', 11, 'first_million')).toBe(false);
    markLifeMilestoneSeen(KEY, 'first-million');
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(true);
  });

  it('P2-1: a pending sheet that has not been granted the slot folds nothing', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    expect(pendingLifeMilestone(KEY)?.kind).toBe('first-million');
    // Deferred by the budget (or held): the banner stays.
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(false);
  });

  it('P2-1: a pending sheet dropped by a rewind/jump before it showed loses nothing', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    observeLifeMilestones(snap(5)); // rewind drops the pending moment
    expect(pendingLifeMilestone(KEY)).toBeNull();
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(false);
    // A late grant for the dropped id is ignored.
    recordLifeMilestonePresented(KEY, 'first-million');
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(false);
  });

  it('P2-1: a grant for another id, or another life, folds nothing', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    recordLifeMilestonePresented(KEY, 'graduation:bachelor');
    recordLifeMilestonePresented('other:1', 'first-million');
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(false);
  });

  it('P2-1: a sheet granted on a later week folds only its own landing week', () => {
    observeLifeMilestones(snap(10));
    observeLifeMilestones(everything(11));
    observeLifeMilestones(everything(12)); // still pending, deferred
    recordLifeMilestonePresented(KEY, 'first-million');
    expect(lifeMilestoneFoldsBanner(KEY, 11, 'first_million')).toBe(true);
    expect(lifeMilestoneFoldsBanner(KEY, 12, 'first_million')).toBe(false);
  });

  it('a load (baseline) or an unobserved life folds nothing', () => {
    observeLifeMilestones(everything(200));
    expect(lifeMilestoneFoldsBanner(KEY, 200, 'first_million')).toBe(false);
    expect(lifeMilestoneFoldsBanner('never-seen:1', 5, 'hired-engineer')).toBe(false);
  });
});
