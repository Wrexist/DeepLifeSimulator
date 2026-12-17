/**
 * IM4-01: the pure half of the breakdown waterfalls (lib/economy/vitalWaterfall).
 * The model computes no game number: steps are the sheet's rows, the end is
 * the sheet's projection, and any gap between them is drawn as a named step.
 */
import {
  buildWaterfall,
  cashFlowWaterfall,
  orderByTick,
  vitalAdjustmentLabel,
  vitalBreakdownPicture,
  waterfallSummary,
  whyItMoved,
} from '@/lib/economy/vitalWaterfall';

describe('buildWaterfall', () => {
  it('start, one bar per non-zero step with a running total, end', () => {
    const m = buildWaterfall({
      start: 72,
      steps: [
        { id: 'decay', label: 'Natural decay', delta: -2 },
        { id: 'pending', label: 'Pending', delta: 0 },
        { id: 'home', label: 'No place to live', delta: -4 },
      ],
      end: 66,
    });
    expect(m.bars.map((b) => b.id)).toEqual(['start', 'decay', 'home', 'end']);
    expect(m.bars[1]).toMatchObject({ kind: 'loss', from: 72, to: 70, value: -2 });
    expect(m.bars[2]).toMatchObject({ kind: 'loss', from: 70, to: 66 });
    expect(m.bars[3]).toMatchObject({ kind: 'end', from: 0, to: 66, value: 66 });
    expect(m.min).toBe(0);
    expect(m.max).toBe(72);
  });

  it('names the gap when the end is not the plain sum (the cap)', () => {
    const m = buildWaterfall({
      start: 95,
      steps: [{ id: 'rest', label: 'Rest', delta: 40 }],
      end: 100,
      adjustmentLabel: 'Capped at 100',
    });
    const adj = m.bars.find((b) => b.id === 'adjust')!;
    expect(adj).toMatchObject({ label: 'Capped at 100', kind: 'loss', from: 135, to: 100, value: -35 });
    expect(m.bars[m.bars.length - 1].to).toBe(100);
  });

  it('without a start bar for a flow from nothing', () => {
    const m = buildWaterfall({ start: 0, showStart: false, steps: [{ id: 'a', label: 'A', delta: 5 }], end: 5 });
    expect(m.bars.map((b) => b.kind)).toEqual(['gain', 'end']);
  });

  it('survives non-finite input', () => {
    const m = buildWaterfall({ start: NaN, steps: [{ id: 'x', label: 'X', delta: Infinity }], end: NaN });
    expect(m.bars.map((b) => b.id)).toEqual(['start', 'end']);
  });
});

describe('orderByTick', () => {
  it('puts rows in the order the tick applies them, stable within a rank', () => {
    const rows = [
      { id: 'home' },
      { id: 'disease:Flu' },
      { id: 'decay' },
      { id: 'pending' },
      { id: 'rest' },
      { id: 'disease:Cold' },
      { id: 'job' },
    ];
    expect(orderByTick(rows).map((r) => r.id)).toEqual([
      'rest',
      'decay',
      'job',
      'home',
      'disease:Flu',
      'disease:Cold',
      'pending',
    ]);
  });
});

describe('whyItMoved', () => {
  const steps = [
    { id: 'decay', label: 'Natural decay', delta: -1 },
    { id: 'home', label: 'No place to live', delta: -4 },
    { id: 'bonds', label: 'Alex', delta: 2 },
  ];
  it('a fall names the biggest drain', () => {
    expect(whyItMoved({ shownChange: -3, steps })).toBe('Down 3 next week. Biggest drain: No place to live (-4).');
  });
  it('a rise names the biggest lift, never a drain', () => {
    expect(whyItMoved({ shownChange: 2, steps })).toBe('Up 2 next week. Biggest lift: Alex (+2).');
  });
  it('a hold at the cap says so', () => {
    expect(whyItMoved({ shownChange: 0, steps: [{ id: 'rest', label: 'Week Progression', delta: 40 }], end: 100 })).toBe(
      'Stays at 100 next week. Biggest lift: Week Progression (+40).',
    );
  });
  it('nothing moving says so plainly', () => {
    expect(whyItMoved({ shownChange: 0, steps: [] })).toBe('No change next week.');
  });
  it('plain copy: no exclamation mark, no em dash', () => {
    const line = whyItMoved({ shownChange: -3, steps });
    expect(line).not.toMatch(/[!—]/);
  });
});

describe('waterfallSummary (the text alternative)', () => {
  it('reads every bar in order with signs', () => {
    const m = buildWaterfall({ start: 72, steps: [{ id: 'home', label: 'No place to live', delta: -4 }], end: 68 });
    expect(waterfallSummary(m)).toBe('Now 72. No place to live -4. Next week 68.');
  });
});

describe('vitalAdjustmentLabel', () => {
  it('cap, floor, then the caller label', () => {
    expect(vitalAdjustmentLabel(100, 130)).toBe('Capped at 100');
    expect(vitalAdjustmentLabel(0, -5)).toBe('Stops at 0');
    expect(vitalAdjustmentLabel(82, 85, 'Gains count for less when happy')).toBe('Gains count for less when happy');
  });
});

describe('vitalBreakdownPicture', () => {
  it('ends on the projection the sheet prints, and the reason agrees with it', () => {
    const p = vitalBreakdownPicture(
      [
        { id: 'home', label: 'No place to live', value: -4 },
        { id: 'decay', label: 'Natural Decay', value: -2 },
      ],
      50,
      44,
    );
    expect(p.steps.map((s) => s.id)).toEqual(['decay', 'home']);
    expect(p.model.bars[p.model.bars.length - 1].to).toBe(44);
    expect(p.model.bars.some((b) => b.id === 'adjust')).toBe(false);
    expect(p.reason).toBe('Down 6 next week. Biggest drain: No place to live (-4).');
  });
});

describe('cashFlowWaterfall', () => {
  it('splits the bonuses out of income and ends on the tick net', () => {
    const m = cashFlowWaterfall({ incomeEarned: 1_300, expensesPaid: 900, netChange: 400, luckyBonus: 200, streakBonus: 100 })!;
    expect(m.bars.map((b) => [b.id, b.value])).toEqual([
      ['pay', 1_000],
      ['lucky', 200],
      ['streak', 100],
      ['expenses', -900],
      ['end', 400],
    ]);
  });
  it('draws a residual when the tick clamped expenses', () => {
    const m = cashFlowWaterfall({ incomeEarned: 100, expensesPaid: 0, netChange: 150 })!;
    expect(m.bars.find((b) => b.id === 'adjust')).toMatchObject({ label: 'Other cash moves', value: 50 });
  });
  it('null for a week that moved no cash, or no week yet', () => {
    expect(cashFlowWaterfall(undefined)).toBeNull();
    expect(cashFlowWaterfall({ incomeEarned: 0, expensesPaid: 0, netChange: 0 })).toBeNull();
  });
});
