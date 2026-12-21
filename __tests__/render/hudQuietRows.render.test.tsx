/**
 * Immersive Stage 2 (S2C, S1 U1): the HUD in two quiet rows.
 *
 *   row 1  cash · gems · season + date line · Next week
 *   row 2  vital rings (number beside) · age / lineage · settings · store
 *
 * Pinned here: the bar's height by arithmetic (112 pt at the 375 pt
 * baseline, from ~203), the structure of each row, the quiet-chrome rules
 * (glass bar, one fill, no one-sided borders, tonal quick actions), row 1
 * fitting a 375 pt phone, and the vital rings easing over `duration.reveal`
 * with the standard curve - and jumping under Reduce Motion.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Animated, Pressable } from 'react-native';
import TopStatsBar, { describeHudDate, HUD_MONTHS_LONG } from '@/components/TopStatsBar';
import {
  styles,
  HUD_HEIGHT,
  HUD_ROW_HEIGHT,
  HUD_PAD_V,
  HUD_ROW_GAP,
  HUD_ITEM_GAP,
  NEXT_WEEK_HEIGHT,
  NEXT_WEEK_SLOP,
  QUICK_ACTION_HEIGHT,
} from '@/components/TopStatsBarStyles';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { createTestGameState } from '../helpers/createTestGameState';
import { accentSplit, actionColors, duration, easing, elevationStyle, glass, glassOpaque } from '@/lib/config/theme';
import { MIN_TOUCH_TARGET } from '@/utils/touchTargets';
import { scale } from '@/utils/scaling';
import { resolveCalendar } from '@/utils/weekCounters';
import * as fs from 'fs';
import * as path from 'path';

let mockReducedMotion = false;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReducedMotion }));

let setState: ReturnType<typeof useSetGameState>;
function Probe() {
  setState = useSetGameState();
  return <TopStatsBar />;
}

type Node = ReturnType<ReturnType<typeof renderWithProviders>['renderer']['root']['findByProps']>;
type Style = Record<string, unknown>;
// A Pressable's style may be a function of its press state; read it at rest.
const flatten = (st: unknown): Style =>
  typeof st === 'function' ? flatten((st as (s: { pressed: boolean }) => unknown)({ pressed: false })) :
  Array.isArray(st) ? st.reduce<Style>((acc, s) => ({ ...acc, ...flatten(s) }), {}) : (st && typeof st === 'object' ? st as Style : {});

function labelsIn(node: Node): string[] {
  return node.findAllByType(Pressable).map((n) => String(n.props.accessibilityLabel ?? ''));
}

beforeEach(() => { mockReducedMotion = false; });
afterEach(() => { jest.restoreAllMocks(); });

describe('the HUD is two rows of one touch target each', () => {
  it('is 112 pt tall at the 375 pt baseline, by arithmetic', () => {
    expect(HUD_ROW_HEIGHT).toBe(scale(MIN_TOUCH_TARGET));
    expect(HUD_HEIGHT).toBe(HUD_PAD_V * 2 + HUD_ROW_HEIGHT * 2 + HUD_ROW_GAP);
    expect(HUD_HEIGHT).toBe(scale(8) * 3 + scale(44) * 2);
    // The bar is a fixed height (not a minHeight that content can push past),
    // and each row is exactly one target tall.
    const bar = styles.container as Style;
    expect(bar.height).toBe(HUD_HEIGHT);
    expect(bar.minHeight).toBeUndefined();
    expect((styles.row as Style).height).toBe(HUD_ROW_HEIGHT);
  });

  it('puts cash, gems, the date and Next week on row 1; vitals, settings and store on row 2', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const row1 = labelsIn(r.renderer.root.findByProps({ testID: 'hud-row-1' }));
    const row2 = labelsIn(r.renderer.root.findByProps({ testID: 'hud-row-2' }));

    expect(row1.some((l) => l.startsWith('Cash:'))).toBe(true);
    expect(row1.some((l) => l.startsWith('Gems:'))).toBe(true);
    expect(row1).toContain('Buy gems');
    expect(row1.some((l) => /week \d, age \d+\. .*season$/.test(l))).toBe(true);
    expect(row1).toContain('Advance to next week');

    for (const stat of ['Health', 'Happiness', 'Energy']) {
      expect(row2.some((l) => new RegExp(`^${stat} \\d+ of 100`).test(l))).toBe(true);
    }
    expect(row2).toContain('Open Settings');
    expect(row2).toContain('Open Shop');
    // Nothing interactive leaked into the wrong row.
    expect(row1).not.toContain('Open Settings');
    expect(row2).not.toContain('Advance to next week');
    r.unmount();
  });

  it('the season disc is gone: the date line itself opens the season sheet', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const dateLine = r.renderer.root.findByProps({ testID: 'hud-date-line' });
    expect(String(dateLine.props.accessibilityLabel)).toMatch(/season$/);
    expect(flatten(dateLine.props.style).minHeight).toBe(scale(MIN_TOUCH_TARGET));
    // Exactly one season control in the bar.
    const seasonControls = r.renderer.root.findAllByType(Pressable)
      .filter((n) => /season$/.test(String(n.props.accessibilityLabel ?? '')));
    expect(seasonControls).toHaveLength(1);
    act(() => dateLine.props.onPress());
    expect(r.renderer.root.findAllByProps({ testID: 'season-info-modal' }).length).toBeGreaterThan(0);
    r.unmount();
  });

  it('shows the date as one short line, with the full date spoken', () => {
    // The game stores the FULL month name; the line abbreviates it, the spoken
    // form keeps it (stage-2 shots: "February ..." cut the week off at 375).
    expect(describeHudDate({ month: 'February', week: 4, year: 2025, age: 20 })).toEqual({
      line: 'Feb · wk 4',
      spoken: 'February 2025, week 4, age 20',
    });
    expect(describeHudDate({ month: 1, week: 1, year: 2025, age: 20 })).toEqual({
      line: 'Jan · wk 1',
      spoken: 'January 2025, week 1, age 20',
    });
    for (const [i, long] of HUD_MONTHS_LONG.entries()) {
      const fromName = describeHudDate({ month: long, week: 2 });
      expect(fromName.line).toBe(`${long.slice(0, 3)} · wk 2`);
      expect(fromName.spoken.startsWith(`${long} `)).toBe(true);
      expect(describeHudDate({ month: i + 1, week: 2 }).line).toBe(fromName.line);
    }
    // A legacy "March Week 2" shape still resolves to the month.
    expect(describeHudDate({ month: 'March Week 2', week: 2 }).line).toBe('Mar · wk 2');
    // Week is clamped to the 1-5 week-of-month, never the absolute counter.
    expect(describeHudDate({ month: 12, week: 9, year: 2030, age: 41 }).line).toBe('Dec · wk 5');
    // No month: the line drops it rather than printing a word that cannot fit.
    expect(describeHudDate(undefined).line).toBe('wk 1');
  });

  it('HOME-1: a fifth week reads as week 5, not a second week 4', () => {
    const wk4 = describeHudDate({ month: 'January', week: 4, year: 2025, age: 20 });
    const wk5 = describeHudDate({ month: 'January', week: 5, year: 2025, age: 20 });
    expect(wk5.line).toBe('Jan · wk 5');
    expect(wk5.line).not.toBe(wk4.line);
    expect(wk5.spoken).not.toBe(wk4.spoken);
    expect(wk5.spoken).not.toMatch(/of 4/);
  });

  it('HOME-1: every consecutive week of a year shows a different HUD line', () => {
    // The calendar the tick stores (`date.week = resolveCalendar(...).weekOfMonth`).
    const lineAt = (weeks: number) => {
      const cal = resolveCalendar(weeks, 1);
      return describeHudDate({ month: cal.monthNumber, week: cal.weekOfMonth, year: 2025, age: 20 }).line;
    };
    let fifthWeeks = 0;
    for (let w = 0; w < 104; w++) {
      expect(lineAt(w + 1)).not.toBe(lineAt(w));
      if (resolveCalendar(w, 1).weekOfMonth === 5) fifthWeeks++;
    }
    // The case the clamp hid: four fifth weeks a year.
    expect(fifthWeeks).toBe(8);
  });

  it('the month list is the one the game writes', () => {
    // initialState seeds 'January'; the week tick advances through its own
    // local list. Both must be the list the HUD abbreviates.
    const src = fs.readFileSync(path.join(__dirname, '../../contexts/game/GameActionsContext.tsx'), 'utf8');
    const m = /const monthNames = \[([^\]]+)\]/.exec(src);
    expect(m).not.toBeNull();
    const tickMonths = (m as RegExpExecArray)[1].split(',').map((x) => x.trim().replace(/^'|'$/g, ''));
    expect(tickMonths).toEqual([...HUD_MONTHS_LONG]);
    expect(HUD_MONTHS_LONG).toContain(createTestGameState().date.month);
  });

  it('a first life shows no "Gen 1"; a lineage shows its generation and prestige', () => {
    const view = renderWithProviders(<Probe />);
    expect(view.renderer.root.findAllByProps({ testID: 'hud-lineage' })).toHaveLength(0);
    expect(view.json).toContain('Age');
    expect(view.json).not.toContain('Gen 1');

    act(() => setState((prev) => ({
      ...prev,
      generationNumber: 2,
      prestige: { ...(prev.prestige ?? {}), prestigeLevel: 1 } as NonNullable<typeof prev.prestige>,
    })));
    const lineage = view.renderer.root.findAllByProps({ testID: 'hud-lineage' });
    expect(lineage.length).toBeGreaterThan(0);
    const text = JSON.stringify(view.renderer.toJSON());
    expect(text).toContain('Gen 2 · P1');
    view.unmount();
  });
});

describe('quiet chrome', () => {
  it('sits on glass.bar with the e2 shadow and no one-sided border', () => {
    const bar = styles.container as Style;
    expect(bar.backgroundColor).toBe(glass.bar);
    expect(bar).toMatchObject(elevationStyle('e2') as Style);
    // Hard Rule #7, for the whole sheet: no style sets a single side's border.
    const src = fs.readFileSync(path.join(__dirname, '../../components/TopStatsBarStyles.ts'), 'utf8');
    expect(src).not.toMatch(/border(Top|Bottom|Left|Right)Width/);
    expect(src).not.toMatch(/border(Top|Bottom|Left|Right)Color/);
  });

  it('has exactly one filled control: Next week', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const filled = r.renderer.root.findAll((n) => {
      const bg = flatten(n.props?.style).backgroundColor;
      return typeof bg === 'string' && (bg === actionColors.primary || bg === '#2563EB');
    }).filter((n) => typeof n.type === 'string');
    expect(filled).toHaveLength(1);
    const next = r.renderer.root.findAllByType(Pressable)
      .find((n) => n.props.accessibilityLabel === 'Advance to next week')!;
    expect(next.findAll((n) => flatten(n.props?.style).backgroundColor === actionColors.primary).length).toBeGreaterThan(0);
    r.unmount();
  });

  it('the vital quick actions are an opaque glass popover of tonal buttons, not blue fills', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const energy = r.renderer.root.findAllByType(Pressable)
      .find((n) => /^Energy \d+ of 100/.test(String(n.props.accessibilityLabel ?? '')))!;
    act(() => energy.props.onLongPress());
    const rest = r.renderer.root.findAllByType(Pressable).find((n) => n.props.accessibilityLabel === 'Rest')!;
    expect(rest).toBeDefined();
    const fills = rest.findAll((n) => typeof n.type === 'string' && flatten(n.props?.style).backgroundColor !== undefined)
      .map((n) => flatten(n.props.style).backgroundColor);
    expect(fills).toContain(accentSplit.tint);
    expect(fills).not.toContain('#2563EB');
    // Opaque: the popover opens over the identity card and no blur is drawn,
    // so the translucent glass let the name read through (stage-2 shots).
    expect((styles.quickActionsContainer as Style).backgroundColor).toBe(glassOpaque.sheet);
    expect((styles.quickActionsContainer as Style).backgroundColor).not.toBe(glass.sheet);
    expect((styles.quickActionContent as Style).borderWidth).toBe(1);
    expect((styles.quickActionText as Style).color).toBe(accentSplit.brandText);
    r.unmount();
  });
});

describe('row 1 fits a 375 pt and a 393 pt phone without wrapping', () => {
  /**
   * The test renderer has no text layout, so this is a width BUDGET: the
   * style constants as they resolve at each width (TopStatsBarStyles re-read
   * under a mocked window), plus text widths. Fixed strings are MEASURED
   * (Inter, tabular figures, stage2/S2C.md). The date line is COMPUTED from
   * every month the game can store, through `describeHudDate`, with Inter
   * Regular's advance widths at 14 pt (no kerning, so it errs wide; SF Pro is
   * narrower still). The old budget took "May · wk 4" as the widest line and
   * never saw that the stored month is "February", which rendered
   * "February ..." with the week cut off.
   */
  const MEASURED_14PT = {
    gemsLateGame: 39.9, // "1,060", 14 pt semibold, tnum
    nextWeekLabel: 68.9, // "Next week", 14 pt semibold
  };
  const CASH_LATE_GAME_20PT = 75.0; // "$14.4M", 20 pt semibold, tnum
  /** Inter Regular advance widths at 14 pt (fontTools, hmtx, tnum figures). */
  const INTER_REGULAR_14: Record<string, number> = {
    ' ': 3.76, '·': 4.03, '1': 9.08, '2': 9.08, '3': 9.08, '4': 9.08,
    A: 9.66, D: 10.1, F: 8.26, J: 7.99, M: 12.65, N: 10.55, O: 10.71, S: 8.98,
    a: 7.86, b: 8.57, c: 8.0, e: 8.16, g: 8.59, k: 7.68, l: 3.39, n: 8.27,
    o: 8.39, p: 8.57, r: 5.27, t: 4.58, u: 8.28, v: 7.87, w: 11.46, y: 7.87,
  };
  const width14 = (text: string) => [...text].reduce((sum, ch) => {
    const adv = INTER_REGULAR_14[ch];
    // A glyph with no advance must fail loudly, not count as zero width.
    if (adv === undefined) throw new Error(`no advance width for ${JSON.stringify(ch)} in "${text}"`);
    return sum + adv;
  }, 0);

  /** Every line the date can show: each stored month at its widest week. */
  const dateLines = HUD_MONTHS_LONG.map((month) => describeHudDate({ month, week: 4 }).line);
  const widestDate = dateLines.reduce((a, b) => (width14(b) > width14(a) ? b : a));

  type HudStyles = typeof import('@/components/TopStatsBarStyles');
  function stylesAt(width: number): { mod: HudStyles; scaleAt: (n: number) => number } {
    let mod: HudStyles | undefined;
    let scaleAt: ((n: number) => number) | undefined;
    jest.isolateModules(() => {
      const RN = jest.requireMock('react-native') as { Dimensions: { get: jest.Mock } };
      RN.Dimensions.get.mockReturnValue({ width, height: 852, scale: 3, fontScale: 1 });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('@/components/TopStatsBarStyles') as HudStyles;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      scaleAt = (require('@/utils/scaling') as typeof import('@/utils/scaling')).scale;
    });
    return { mod: mod as HudStyles, scaleAt: scaleAt as (n: number) => number };
  }
  afterAll(() => {
    const RN = jest.requireMock('react-native') as { Dimensions: { get: jest.Mock } };
    RN.Dimensions.get.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  });

  it('every date line is a 3-letter month, and the widest is computed, not assumed', () => {
    for (const line of dateLines) expect(line).toMatch(/^[A-Z][a-z]{2} · wk 4$/);
    // Sanity on the table: May measured 69.1 with kerning in S2C; the
    // advance sum must sit at or above it.
    expect(width14('May · wk 4')).toBeGreaterThanOrEqual(69.1);
    // And the full name that shipped is far wider than what the line holds.
    expect(width14('February · wk 4')).toBeGreaterThan(width14(widestDate) + 25);
  });

  it.each([375, 393])('at %p pt: the typical late-game row with the widest real month fits', (width) => {
    const { mod, scaleAt } = stylesAt(width);
    const st = mod.styles;
    const font = (style: unknown) => flatten(style).fontSize as number;
    const available = width - mod.HUD_PAD_H * 2;
    const gemContent = flatten(st.gemBalanceContent);
    const cash = CASH_LATE_GAME_20PT * font(st.cashText) / 20;
    const gems = (gemContent.paddingLeft as number) + scaleAt(12) + (flatten(st.chipIcon).marginRight as number)
      + MEASURED_14PT.gemsLateGame * font(st.chipText) / 14 + (gemContent.paddingRight as number)
      + (flatten(st.gemPurchaseTarget).width as number);
    const dateText = width14(widestDate) * font(st.dateText) / 14;
    const date = scaleAt(12) + (flatten(st.dateLine).gap as number) + dateText;
    const next = Math.max(
      flatten(st.nextWeekButton).minWidth as number,
      MEASURED_14PT.nextWeekLabel * font(st.nextWeekLabel) / 14 + (flatten(st.nextWeekButton).paddingHorizontal as number) * 2,
    );
    // Four items in the row, three gaps; the date's auto margin is the slack.
    const total = cash + gems + date + next + mod.HUD_ITEM_GAP * 3;
    expect(Math.ceil(total)).toBeLessThanOrEqual(Math.floor(available));
  });

  /**
   * Row 2 had no budget, and on a 393 pt iPhone it printed the age as "A..."
   * (owner TestFlight shots, 2026-12-20): three ring + number pairs and two
   * 44 pt discs left the age less than its own width. Text widths here are
   * Inter advance sums, erring wide: "100" at 16 pt semibold tnum is 3 x 10.0,
   * "Age 85" at 12 pt medium is A 8.3 + g 7.4 + e 7.0 + space 3.2 + 2 x 7.4.
   */
  it.each([375, 393])('at %p pt: row 2 holds three full vitals, "Age 85" and both discs', (width) => {
    const { mod } = stylesAt(width);
    const st = mod.styles;
    const font = (style: unknown) => flatten(style).fontSize as number;
    const available = width - mod.HUD_PAD_H * 2;
    const number = 30.0 * font(st.vitalRingValue) / 16;
    const vital = mod.HUD_RING_SIZE + (flatten(st.vitalRingTouchable).columnGap as number) + number;
    const vitals = vital * 3 + (flatten(st.vitalsRingRow).columnGap as number) * 2;
    const age = 40.7 * font(st.lifeMetaText) / 12;
    const discs = (flatten(st.iconButton).width as number) * 2;
    // vitals | spacer | age | discs: three gaps, one handed back by the
    // collapsed spacer's negative margin.
    const gaps = mod.HUD_ITEM_GAP * 3 + (flatten(st.spacer).marginRight as number);
    const total = vitals + age + discs + gaps;
    expect(Math.ceil(total)).toBeLessThanOrEqual(Math.floor(available));
  });

  it('nothing on row 1 wraps, and the date line is the only thing that yields', () => {
    expect((styles.row as Style).flexWrap).toBe('nowrap');
    expect((styles.dateLine as Style).flexShrink).toBe(1);
    expect((styles.dateLine as Style).marginLeft).toBe('auto');
    expect((styles.moneyChipTarget as Style).flexShrink).toBe(0);
    expect((styles.gemChipGroup as Style).flexShrink).toBe(0);
    expect((styles.nextWeekContainer as Style).flexShrink).toBe(0);
  });
});

describe('the vital rings ease over duration.reveal', () => {
  // The harness mocks Animated (jest.setup.js): values are jest.fn() bags and
  // `timing` records its config, which is exactly what is asserted here.
  type MockValue = { setValue: jest.Mock; stopAnimation: jest.Mock };
  const ringValue = (view: ReturnType<typeof renderWithProviders>, key: string): MockValue =>
    view.renderer.root.findByProps({ testID: `hud-ring-${key}` }).props.progress as MockValue;

  it('animates from the previous value to the new one with the reveal token and the emphasized curve (SYSTEM 3.8)', () => {
    const view = renderWithProviders(<Probe />);
    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, health: 80 } })));
    const progress = ringValue(view, 'health');
    jest.mocked(Animated.timing).mockClear();
    progress.setValue.mockClear();

    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, health: 40 } })));

    const call = jest.mocked(Animated.timing).mock.calls
      .find(([value, config]) => value === (progress as unknown) && config.toValue === 40);
    expect(call).toBeDefined();
    expect(call![1].duration).toBe(duration.reveal);
    expect(call![1].easing).toBe(easing.emphasized);
    // From where the ring was: the in-flight value is stopped (it keeps its
    // current position) and never set straight to the target.
    expect(progress.stopAnimation).toHaveBeenCalled();
    expect(progress.setValue).not.toHaveBeenCalledWith(40);
    view.unmount();
  });

  it('under Reduce Motion the ring jumps to the final value with no timing at all', () => {
    mockReducedMotion = true;
    const view = renderWithProviders(<Probe />);
    const progress = ringValue(view, 'energy');
    jest.mocked(Animated.timing).mockClear();
    progress.setValue.mockClear();

    act(() => setState((prev) => ({ ...prev, stats: { ...prev.stats, energy: 33 } })));

    expect(jest.mocked(Animated.timing).mock.calls.some(([value]) => value === (progress as unknown))).toBe(false);
    expect(progress.setValue).toHaveBeenCalledWith(33);
    view.unmount();
  });

  it('the HUD no longer snaps its vitals with duration 0', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../components/TopStatsBar.tsx'), 'utf8');
    expect(src).not.toMatch(/duration:\s*0\b/);
    expect(src).toMatch(/duration: duration\.reveal/);
  });
});

describe('HUD touch targets are 44 pt EFFECTIVE (drawn + hitSlop), without overlapping a neighbour', () => {
  const min = scale(MIN_TOUCH_TARGET);

  it('quick-action buttons are drawn 44 pt tall and carry no slop into the next button', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const health = r.renderer.root.findAllByType(Pressable)
      .find((n) => /^Health \d+ of 100/.test(String(n.props.accessibilityLabel ?? '')))!;
    act(() => health.props.onLongPress());
    const buttons = r.renderer.root.findAllByType(Pressable)
      .filter((n) => ['Eat Healthy', 'Exercise'].some((l) => String(n.props.accessibilityLabel ?? '').startsWith(l)));
    // Two stacked buttons: the case where a slop would reach the neighbour.
    expect(buttons).toHaveLength(2);
    expect(QUICK_ACTION_HEIGHT).toBeGreaterThanOrEqual(min);
    for (const b of buttons) {
      expect(b.props.hitSlop).toBeUndefined();
      const content = b.findAll((n) => typeof n.type === 'string' && flatten(n.props?.style).minHeight !== undefined);
      expect(content.map((n) => flatten(n.props.style).minHeight)).toContain(QUICK_ACTION_HEIGHT);
    }
    r.unmount();
  });

  it('Next week: 36 pt drawn + slop reaches 44 pt, inside its row and short of the date line', () => {
    const r = renderWithProviders(<TopStatsBar />);
    const next = r.renderer.root.findAllByType(Pressable)
      .find((n) => n.props.accessibilityLabel === 'Advance to next week')!;
    expect(next.props.hitSlop).toEqual(NEXT_WEEK_SLOP);
    expect(flatten(styles.nextWeekButton).height).toBe(NEXT_WEEK_HEIGHT);
    expect(NEXT_WEEK_HEIGHT + NEXT_WEEK_SLOP.top + NEXT_WEEK_SLOP.bottom).toBeGreaterThanOrEqual(min);
    // Width: minWidth 84 already clears 44 without slop.
    expect(flatten(styles.nextWeekButton).minWidth as number).toBeGreaterThanOrEqual(min);
    // Vertical slop stays inside the 44 pt row the pill is centred in...
    expect(NEXT_WEEK_SLOP.top).toBeLessThanOrEqual((HUD_ROW_HEIGHT - NEXT_WEEK_HEIGHT) / 2);
    // ...and the left slop never crosses the row gap into the date line.
    expect(NEXT_WEEK_SLOP.left).toBeLessThan(HUD_ITEM_GAP);
    r.unmount();
  });
});
