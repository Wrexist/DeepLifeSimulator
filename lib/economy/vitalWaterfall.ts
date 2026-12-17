/**
 * The breakdown sheets as a picture of the cause (Immersive 2 IM4-01).
 *
 * The HUD breakdown sheets already list WHY a vital will move ("Natural decay
 * -2", "No place to live -4"), each row read from the projection the weekly
 * tick is pinned to (`vitalDrift`, `computeHousingWellbeing`,
 * `closeCircleHappiness`, `projectWeeklyHappiness`). A player still had to add
 * the rows up in their head. This module turns those rows into a waterfall:
 * the value now, one step per row in the order the tick applies them, and the
 * projected value at the end.
 *
 * It computes NO game number. Every step is a row the sheet already shows and
 * the end is the projection the sheet already prints. When the end is not the
 * plain sum of the rows (the 0-100 clamp, the happiness taper), the gap is drawn
 * as its own named step rather than hidden, so the picture never disagrees
 * with the hero beside it.
 */

/** One row of a breakdown sheet, as a signed weekly change. */
export interface WaterfallStep {
  id: string;
  label: string;
  delta: number;
}

export type WaterfallBarKind = 'start' | 'gain' | 'loss' | 'end';

export interface WaterfallBar {
  id: string;
  label: string;
  kind: WaterfallBarKind;
  /** Where the bar starts and stops on the value axis. */
  from: number;
  to: number;
  /** Signed change for a step; the absolute value for start / end. */
  value: number;
}

export interface WaterfallModel {
  bars: WaterfallBar[];
  /** Axis extent, always including 0. */
  min: number;
  max: number;
  start: number;
  end: number;
}

/**
 * The order the weekly tick applies the vital writers in
 * (`GameActionsContext` nextWeek): energy regen, owned items, natural decay,
 * the job, the diet plan, study stress, housing, relationships, diseases. Rows
 * the sheets show that have no tick position sort last, in sheet order.
 */
export const VITAL_TICK_ORDER = [
  'rest',
  'items',
  'decay',
  'job',
  'diet',
  'education',
  'home',
  'bonds',
  'disease',
] as const;

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Sort steps into tick order. Stable: same-rank steps keep their sheet order. */
export function orderByTick<T extends { id: string }>(steps: readonly T[]): T[] {
  const rank = (id: string): number => {
    const base = id.split(':')[0];
    const i = (VITAL_TICK_ORDER as readonly string[]).indexOf(base);
    return i === -1 ? VITAL_TICK_ORDER.length : i;
  };
  return steps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s.id) - rank(b.s.id) || a.i - b.i)
    .map(({ s }) => s);
}

export interface BuildWaterfallInput {
  start: number;
  steps: readonly WaterfallStep[];
  /** The projected value the sheet's hero prints. */
  end: number;
  /** Names the gap when `end` is not start + sum(steps). Default "Other". */
  adjustmentLabel?: string;
  /** Draw the start bar. Off for a flow that starts from nothing (cash flow). */
  showStart?: boolean;
  startLabel?: string;
  endLabel?: string;
}

/**
 * Build the bars. Zero rows are dropped (a step of nothing is not a cause). A
 * gap of half a unit or more between the running sum and `end` becomes one
 * extra step, so the last connector always lands on the end bar.
 */
export function buildWaterfall(input: BuildWaterfallInput): WaterfallModel {
  const start = finite(input.start);
  const end = finite(input.end);
  const showStart = input.showStart !== false;
  const bars: WaterfallBar[] = [];

  if (showStart) {
    bars.push({ id: 'start', label: input.startLabel ?? 'Now', kind: 'start', from: 0, to: start, value: start });
  }

  let running = start;
  for (const step of input.steps) {
    const delta = finite(step.delta);
    if (delta === 0) continue;
    bars.push({
      id: step.id,
      label: step.label,
      kind: delta > 0 ? 'gain' : 'loss',
      from: running,
      to: running + delta,
      value: delta,
    });
    running += delta;
  }

  const gap = end - running;
  if (Math.abs(gap) >= 0.5) {
    bars.push({
      id: 'adjust',
      label: input.adjustmentLabel ?? 'Other',
      kind: gap > 0 ? 'gain' : 'loss',
      from: running,
      to: end,
      value: gap,
    });
  }

  bars.push({ id: 'end', label: input.endLabel ?? 'Next week', kind: 'end', from: 0, to: end, value: end });

  let min = 0;
  let max = 0;
  for (const b of bars) {
    min = Math.min(min, b.from, b.to);
    max = Math.max(max, b.from, b.to);
  }
  return { bars, min, max, start, end };
}

/**
 * What names the gap between the plain sum and the projection on a 0-100
 * vital: the cap, the floor, or (happiness only) the taper.
 */
export function vitalAdjustmentLabel(end: number, sumEnd: number, taperLabel?: string): string {
  if (end >= 100 && sumEnd > 100) return 'Capped at 100';
  if (end <= 0 && sumEnd < 0) return 'Stops at 0';
  return taperLabel ?? 'Other';
}

const signed = (n: number, format: (n: number) => string): string =>
  n > 0 ? `+${format(n)}` : n < 0 ? `-${format(Math.abs(n))}` : format(0);

/**
 * The waterfall in words, for screen readers (the chart's text summary):
 * "Now 72. Natural decay -2. No place to live -4. Next week 66."
 */
export function waterfallSummary(
  model: WaterfallModel,
  format: (n: number) => string = (n) => `${Math.round(n)}`,
): string {
  return model.bars
    .map((b) =>
      b.kind === 'start' || b.kind === 'end'
        ? `${b.label} ${format(b.value)}.`
        : `${b.label} ${signed(b.value, format)}.`,
    )
    .join(' ');
}

export interface WhyItMovedInput {
  /** The change the hero shows (projected minus current, rounded). */
  shownChange: number;
  steps: readonly WaterfallStep[];
  /** Projected value, for "Stays at 100". */
  end?: number;
  format?: (n: number) => string;
}

/**
 * One plain sentence naming the biggest driver of next week's move.
 *
 *   "Down 5 next week. Biggest drain: No place to live (-4)."
 *   "Up 3 next week. Biggest lift: Your housing (+5)."
 *   "Stays at 100 next week. Biggest lift: Week Progression (+40)."
 *   "No change next week."
 *
 * The driver is the largest row in the direction of the move, so a rise is
 * never explained by a drain. At a hold it is the largest row either way.
 */
export function whyItMoved(input: WhyItMovedInput): string {
  const format = input.format ?? ((n: number) => `${Math.round(n)}`);
  const change = Math.round(finite(input.shownChange));
  const live = input.steps.filter((s) => finite(s.delta) !== 0);
  const pick = (pool: readonly WaterfallStep[]): WaterfallStep | undefined =>
    pool.reduce<WaterfallStep | undefined>(
      (best, s) => (!best || Math.abs(s.delta) > Math.abs(best.delta) ? s : best),
      undefined,
    );
  const driverText = (s: WaterfallStep | undefined): string => {
    if (!s) return '';
    const kind = s.delta > 0 ? 'Biggest lift' : 'Biggest drain';
    return ` ${kind}: ${s.label} (${signed(s.delta, format)}).`;
  };

  if (change < 0) {
    return `Down ${format(Math.abs(change))} next week.${driverText(pick(live.filter((s) => s.delta < 0)))}`;
  }
  if (change > 0) {
    return `Up ${format(change)} next week.${driverText(pick(live.filter((s) => s.delta > 0)))}`;
  }
  if (live.length === 0) return 'No change next week.';
  const end = input.end;
  const head =
    end != null && Number.isFinite(end) && end >= 100
      ? 'Stays at 100 next week.'
      : end != null && Number.isFinite(end) && end <= 0
        ? 'Stays at 0 next week.'
        : 'No change next week.';
  return `${head}${driverText(pick(live))}`;
}

/** The fields of `GameState.weekResult` a cash-flow waterfall reads. */
export interface WeekCashResult {
  incomeEarned?: number;
  expensesPaid?: number;
  netChange?: number;
  luckyBonus?: number;
  streakBonus?: number;
}

/**
 * Last week's cash flow as waterfall steps, read from the recap the tick wrote
 * (`weekResult`): pay and other income, the lucky and streak bonuses (which
 * the tick folds into `incomeEarned`, so they are split out of it here, not
 * added on top), and what left the wallet. The end is the tick's own
 * `netChange`. Null when the week moved no cash.
 */
export function cashFlowWaterfall(result: WeekCashResult | null | undefined): WaterfallModel | null {
  if (!result) return null;
  const income = Math.max(0, finite(result.incomeEarned));
  const expenses = Math.max(0, finite(result.expensesPaid));
  const net = finite(result.netChange);
  const lucky = Math.max(0, finite(result.luckyBonus));
  const streak = Math.max(0, finite(result.streakBonus));
  if (income === 0 && expenses === 0 && net === 0) return null;
  const pay = Math.max(0, income - lucky - streak);
  return buildWaterfall({
    start: 0,
    showStart: false,
    steps: [
      { id: 'pay', label: 'Pay and income', delta: Math.round(pay) },
      { id: 'lucky', label: 'Lucky bonus', delta: Math.round(Math.min(lucky, income)) },
      { id: 'streak', label: 'Play streak', delta: Math.round(Math.min(streak, Math.max(0, income - lucky))) },
      { id: 'expenses', label: 'Bills and spending', delta: -Math.round(expenses) },
    ],
    end: Math.round(net),
    adjustmentLabel: 'Other cash moves',
    endLabel: 'Net',
  });
}

/** A breakdown-sheet row as the vital modals hold it. */
export interface VitalRow {
  /** The row's tick position (`VITAL_TICK_ORDER`), optionally `base:detail`. */
  id: string;
  label: string;
  value: number;
}

/**
 * The waterfall and the "why it moved" line for one 0-100 vital, from the
 * rows a breakdown sheet already shows and the projection it already prints.
 * `taperLabel` names a gap that is neither the cap nor the floor (happiness's
 * gain taper).
 */
export function vitalBreakdownPicture(
  rows: readonly VitalRow[],
  current: number,
  projected: number,
  taperLabel?: string,
): { model: WaterfallModel; reason: string; steps: WaterfallStep[] } {
  const steps = orderByTick(rows.map((r) => ({ id: r.id, label: r.label, delta: finite(r.value) })));
  const now = Math.round(finite(current));
  const end = Math.round(finite(projected));
  const sumEnd = now + steps.reduce((acc, s) => acc + s.delta, 0);
  const model = buildWaterfall({
    start: now,
    steps,
    end,
    adjustmentLabel: vitalAdjustmentLabel(end, sumEnd, taperLabel),
  });
  const reason = whyItMoved({ shownChange: end - now, steps, end });
  return { model, reason, steps };
}
