/**
 * IM4-06: the Work tab's ladder strip and "Career so far" ribbon.
 *
 *   - pure: the ladder reads the held career's levels at the pay payroll uses,
 *     lights the held rung, and says what the next rung takes (or the top);
 *   - pure: the ribbon is one segment per careerHistory entry, oldest first,
 *     with the v42 title and a fallback that invents nothing;
 *   - render: both show on the Work tab for an employed life; tapping a
 *     segment shows that job's totals.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { CareerHistoryEntry, GameState } from '@/contexts/game/types';
import { paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { careerLadder, careerRibbon } from '@/lib/work/careerLadder';
import { getPromotionEligibility, PROMOTION_MIN_PERFORMANCE } from '@/lib/careers/promotionGating';
import { formatMoney } from '@/utils/moneyFormatting';
import { accent } from '@/lib/config/theme';
import { __resetSectionCollapseForTests } from '@/utils/sectionCollapse';
import { rungHeightShare } from '@/components/work/CareerLadderStrip';
import { ribbonDetail } from '@/components/work/CareerHistoryRibbon';
import Work from '@/app/(tabs)/work';

function employed(level: number, history: CareerHistoryEntry[] = []): GameState {
  const base = createTestGameState();
  const s = createTestGameState({
    currentJob: 'software',
    careers: base.careers.map((c) =>
      c.id === 'software' ? { ...c, accepted: true, applied: false, level, progress: 42 } : { ...c, applied: false, accepted: false },
    ),
  });
  return { ...s, lifetimeStatistics: { ...s.lifetimeStatistics!, careerHistory: history } };
}

describe('careerLadder (pure)', () => {
  it('one rung per level at the paid weekly rate, the held rung lit', () => {
    const state = employed(1);
    const job = state.careers.find((c) => c.id === 'software')!;
    const view = careerLadder(state, job)!;
    expect(view.rungs).toHaveLength(job.levels.length);
    view.rungs.forEach((r, i) => expect(r.weeklyPay).toBe(paidWeeklySalaryForLevel(state, job, i)));
    expect(view.rungs.filter((r) => r.held).map((r) => r.index)).toEqual([1]);
    expect(view.rungs[0].reached).toBe(true);
    expect(view.rungs[2].reached).toBe(false);
    expect(view.nextLine).toContain(`Next: ${job.levels[2].name}, ${formatMoney(view.rungs[2].weeklyPay)}/wk.`);
    // One source: the line is getPromotionEligibility's own reason.
    expect(view.nextLine).toContain(getPromotionEligibility(job, state.weeksLived).reason!);
  });

  it('names every gate still missing, including the review (juror P2-5)', () => {
    const state: GameState = { ...employed(0), weeksLived: 200 };
    const job = state.careers.find((c) => c.id === 'software')!;
    const gated = {
      ...job,
      progress: 42,
      performance: PROMOTION_MIN_PERFORMANCE - 10,
      startedWeeksLived: 195,
      levels: job.levels.map((l, i) => (i === 1 ? { ...l, experienceRequired: 20 } : l)),
    };
    const line = careerLadder(state, gated)!.nextLine;
    expect(line).toContain('Promotion progress must reach 100% (now 42%).');
    expect(line).toContain(`reach ${PROMOTION_MIN_PERFORMANCE} performance (now ${PROMOTION_MIN_PERFORMANCE - 10})`);
    expect(line).toContain('Need 20 weeks in this career');
    // Full progress, a weak review: the review is what holds it, and the line says so.
    const review = careerLadder(state, { ...gated, progress: 100, startedWeeksLived: 0 })!.nextLine;
    expect(review).toContain('Your review is too weak to promote');
    expect(review).not.toContain('Promotion progress must reach');
    // Every gate met: ready, matching the promote action.
    const ready = { ...gated, progress: 100, performance: 80, startedWeeksLived: 0 };
    expect(getPromotionEligibility(ready, state.weeksLived).eligible).toBe(true);
    expect(careerLadder(state, ready)!.nextLine).toMatch(/Ready to promote\.$/);
  });

  it('the top rung says so, with its pay', () => {
    const state = employed(0);
    const job = state.careers.find((c) => c.id === 'software')!;
    const top = { ...job, level: job.levels.length - 1 };
    const view = careerLadder(state, top)!;
    expect(view.atTop).toBe(true);
    expect(view.nextLine).toBe(`Top of the ladder · ${formatMoney(view.rungs[view.heldIndex].weeklyPay)}/wk`);
  });

  it('null without a ladder', () => {
    expect(careerLadder(createTestGameState(), undefined)).toBeNull();
  });

  it('bar heights scale with pay and never vanish', () => {
    expect(rungHeightShare(500, 1_000)).toBe(0.5);
    expect(rungHeightShare(0, 1_000)).toBe(0.12);
    expect(rungHeightShare(10, 1_000)).toBe(0.12);
    expect(rungHeightShare(1_000, 0)).toBe(0.12);
  });
});

describe('careerRibbon (pure)', () => {
  const careers = createTestGameState().careers;
  it('oldest first, shares by weeks, the v42 title, the open job current', () => {
    const segs = careerRibbon(
      [
        { job: 'software', weeks: 30, earnings: 90_000, startWeek: 400, title: 'Senior Developer' },
        { job: 'fast_food', weeks: 10, earnings: 2_000, startWeek: 300, endWeek: 310, title: 'Cashier' },
        { job: 'fast_food', weeks: 0, earnings: 0, startWeek: 390, endWeek: 390 },
      ],
      careers,
    );
    expect(segs.map((s) => s.title)).toEqual(['Cashier', 'Senior Developer']);
    expect(segs[0].share).toBeCloseTo(0.25);
    expect(segs[1].current).toBe(true);
    expect(segs[0].current).toBe(false);
  });

  it('an entry without a title falls back to the career name, never an invented one', () => {
    const job = careers.find((c) => c.id === 'software')!;
    const [seg] = careerRibbon([{ job: 'software', weeks: 5, earnings: 100, startWeek: 1 }], careers);
    expect(seg.title).toBe(job.levels[job.level].name);
    const [unknown] = careerRibbon([{ job: 'mystery_job', weeks: 5, earnings: 100, startWeek: 1, endWeek: 6 }], careers);
    expect(unknown.title).toBe('mystery_job');
  });

  it('the detail line', () => {
    expect(ribbonDetail({ key: 'k', title: 'Cashier', weeks: 1, earnings: 500, share: 1, current: false })).toBe(
      'Cashier: 1 week, earned $500',
    );
    expect(ribbonDetail({ key: 'k', title: 'Dev', weeks: 12, earnings: 0, share: 1, current: true })).toBe(
      'Dev: 12 weeks, earned $0 so far',
    );
  });
});

function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(() => state); }, [set, state]);
  return null;
}
function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <Work />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);
const textOf = (node: ReactTestInstance): string =>
  node
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [].concat(n.props.children).filter((c) => typeof c === 'string' || typeof c === 'number').join(''))
    .join('|');

beforeEach(() => __resetSectionCollapseForTests());

describe('Work tab: the ladder and the career so far', () => {
  it('shows the ladder with the held rung lit and the ribbon from careerHistory', () => {
    const state = employed(1, [
      { job: 'fast_food', weeks: 10, earnings: 2_000, startWeek: 300, endWeek: 310, title: 'Cashier' },
      { job: 'software', weeks: 20, earnings: 40_000, startWeek: 320, title: 'Developer' },
    ]);
    const { root, unmount } = mount(state);
    expect(byTestID(root, 'work-ladder').length).toBeGreaterThan(0);
    const held = byTestID(root, 'work-ladder-rung-1')[0];
    const flat = Object.assign({}, ...[].concat(held.props.style).filter(Boolean));
    expect(flat.backgroundColor).toBe(accent.brand);
    const ribbon = byTestID(root, 'work-career-ribbon')[0];
    expect(textOf(ribbon)).toContain('Developer: 20 weeks, earned $40K so far');

    const cashier = root.findAll(
      (n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('work-career-ribbon-segment-fast_food') && typeof n.props.onPress === 'function',
    )[0];
    act(() => { cashier.props.onPress(); });
    expect(textOf(byTestID(root, 'work-career-ribbon')[0])).toContain('Cashier: 10 weeks, earned $2,000');
    unmount();
  });

  it('no job and no history: neither shows', () => {
    const base = createTestGameState();
    const s = createTestGameState({ currentJob: undefined, careers: base.careers.map((c) => ({ ...c, accepted: false, applied: false })) });
    const state = { ...s, lifetimeStatistics: { ...s.lifetimeStatistics!, careerHistory: [] } };
    const { root, unmount } = mount(state);
    expect(byTestID(root, 'work-career-progress')).toHaveLength(0);
    unmount();
  });
});
