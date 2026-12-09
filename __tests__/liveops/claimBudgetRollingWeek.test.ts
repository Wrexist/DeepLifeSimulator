/**
 * The weekly claim budget against the calendar that is actually scheduled.
 *
 * `publishedCalendar.test.ts` checks events that are claimable at the SAME
 * instant. The budget is a ROLLING 7-day window (`entriesInWindow`), so two
 * events that never overlap can still land in one budget week: claim one on its
 * last grace day and the next on its first day. That player is refused the
 * second reward (`budget_exhausted`) after completing it, which is the broken
 * promise the budget comment warns about.
 *
 * This checks the stronger property for every stage, across the published
 * calendar and the compiled catalogue together (the device merges them): no
 * 7-day window touches claimable intervals worth more than WEEKLY_BUDGET_GEMS.
 * The year-long returning-player event is checked separately below.
 * The budget mechanism itself (refuse, never scale) is pinned in
 * lib/liveops/__tests__/claim.test.ts; rewards.ts is unchanged since the 2.18.0
 * binary, so the same cap applies to players on the shipped build.
 */
import fs from 'fs';
import path from 'path';
import { resolvePayload } from '@/lib/liveops/remote';
import { windowFor } from '@/lib/liveops/schedule';
import { bundleValueInGems, fitsBudget, WEEKLY_BUDGET_GEMS, type BudgetEntry } from '@/lib/liveops/rewards';
import { PROGRESSION_STAGES } from '@/lib/analytics/progression';
import type { LiveEventDefinition } from '@/lib/liveops/types';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const FILE = path.resolve(__dirname, '..', '..', 'support-site', 'liveops.json');
const all = resolvePayload(JSON.parse(fs.readFileSync(FILE, 'utf-8')), 'remote').events;
// Pinned to the audit date so the test is not time-dependent: windows that had
// already closed by then can no longer be claimed by anybody.
const FROM = Date.parse('2026-12-09T00:00:00Z');
const events = all.filter((e) => windowFor(e)!.claimUntil > FROM);

function targets(e: LiveEventDefinition, stage: string): boolean {
  const s = e.eligibility?.stages;
  return !s || s.length === 0 || (s as readonly string[]).includes(stage);
}

describe('the weekly claim budget covers every rolling week of the calendar', () => {
  it('has events from both calendars to check (the control)', () => {
    expect(events.length).toBeGreaterThan(10);
  });

  it.each([...PROGRESSION_STAGES])('%s: no 7-day window is owed more than the budget', (stage) => {
    // Every window that could be worst starts at some event's opening or ends
    // at some event's claim deadline.
    const anchors = events.flatMap((e) => {
      const w = windowFor(e)!;
      return [w.startsAt, w.claimUntil - WEEK].filter((t) => t + WEEK > FROM);
    });
    let worst = { total: 0, ids: [] as string[] };
    for (const t of anchors) {
      const touching = events.filter((e) => {
        const w = windowFor(e)!;
        return e.kind !== 'returning' && targets(e, stage) && w.startsAt < t + WEEK && w.claimUntil > t;
      });
      const total = touching.reduce((sum, e) => sum + bundleValueInGems(e.rewards), 0);
      if (total > worst.total) worst = { total, ids: touching.map((e) => `${e.id}:${bundleValueInGems(e.rewards)}`) };
    }
    expect({ stage, ...worst, fits: worst.total <= WEEKLY_BUDGET_GEMS }).toEqual({
      stage,
      ...worst,
      fits: true,
    });
  });

  it('the returning-player event can always wait out a refusal', () => {
    // `welcome_back_footing` is open all year and stacks on top of any week,
    // so it is left out of the strict check above. That is safe only because
    // a refused claim stays claimable, and the budget window is one week: its
    // window must leave more than a week to try again.
    for (const e of events.filter((x) => x.kind === 'returning')) {
      const w = windowFor(e)!;
      expect({ id: e.id, roomToRetry: w.claimUntil - FROM > 2 * WEEK }).toEqual({ id: e.id, roomToRetry: true });
      expect(bundleValueInGems(e.rewards)).toBeLessThan(WEEKLY_BUDGET_GEMS / 4);
    }
  });

  it('a completionist who claims everything back to back is never refused', () => {
    // Walk each stage day by day, claiming every event the moment it opens and
    // again at the last moment of its grace, through the same `fitsBudget` the
    // claim path calls.
    for (const stage of PROGRESSION_STAGES) {
      for (const timing of ['earliest', 'latest'] as const) {
        const ledger: BudgetEntry[] = [];
        const claims = events
          .filter((e) => targets(e, stage))
          .map((e) => {
            const w = windowFor(e)!;
            return { e, at: timing === 'earliest' ? w.startsAt : w.claimUntil - 1 };
          })
          .sort((a, b) => a.at - b.at);
        const refused: string[] = [];
        for (const { e, at } of claims) {
          if (!fitsBudget(e.rewards, ledger, at)) {
            refused.push(e.id);
            continue;
          }
          ledger.push({ at, value: bundleValueInGems(e.rewards) });
        }
        expect({ stage, timing, refused }).toEqual({ stage, timing, refused: [] });
      }
    }
  });

  it('the budget does refuse a bundle that would overspend the week (negative control)', () => {
    const at = Date.parse('2027-02-01T00:00:00Z');
    const ledger: BudgetEntry[] = [{ at: at - WEEK / 2, value: WEEKLY_BUDGET_GEMS - 100 }];
    expect(fitsBudget([{ kind: 'gems', amount: 100 }], ledger, at)).toBe(true);
    expect(fitsBudget([{ kind: 'gems', amount: 101 }], ledger, at)).toBe(false);
    // A week later the earlier payout has rolled out of the window.
    expect(fitsBudget([{ kind: 'gems', amount: 101 }], ledger, at + WEEK)).toBe(true);
  });
});

describe('seasonal content concerns (2026-12-09 jury)', () => {
  const byId = (id: string) => events.find((e) => e.id === id);

  it('Lunar New Year does not ask a brand-new life for savings', () => {
    const lunar = byId('lunar_new_year_prosperity');
    expect(lunar).toBeDefined();
    expect(lunar!.eligibility?.stages).not.toContain('new');
    const cash = lunar!.objectives.find((o) => o.objectiveId === 'cash_on_hand');
    expect(cash?.target ?? 0).toBeLessThanOrEqual(4_000);
  });

  it("Valentine's is completable by a single player", () => {
    const valentine = byId('valentines_good_company');
    expect(valentine).toBeDefined();
    expect(valentine!.objectives.map((o) => o.objectiveId)).not.toContain('is_married');
  });

  it('no seasonal event is offered to a stage that cannot finish it yet', () => {
    // A `new` life has fewer than 4 weeks, so any weeks_this_life >= 4 target is
    // out of reach for the whole time it is in that stage.
    for (const e of events.filter((x) => x.kind === 'seasonal')) {
      const weeks = e.objectives.find((o) => o.objectiveId === 'weeks_this_life')?.target ?? 0;
      if (weeks >= 4) expect({ id: e.id, offeredToNew: targets(e, 'new') }).toEqual({ id: e.id, offeredToNew: false });
    }
  });
});
