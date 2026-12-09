import fs from 'fs';
import path from 'path';
import {
  getTabBarSafePadding,
  EVENT_PILL_BOTTOM_OFFSET,
  EVENT_PILL_MIN_HEIGHT,
  TAB_BAR_HEIGHT,
  COMPACT_WINDOW_HEIGHT,
  eventPillPlacement,
  tabBarHeightFor,
} from '@/utils/scaling';

/**
 * VIS-4: the floating "N decisions waiting" pill sits above the tab bar and
 * cannot be scrolled away. The tab screens' bottom padding only cleared the
 * bar, so the pill covered the last row of every tab (Profile's Settings and
 * Help buttons, the Apps explainer, Market's Passport copy).
 */
describe('tab screen bottom padding clears the decisions pill (VIS-4)', () => {
  it.each([0, 20, 34])('reserves room for the whole pill at inset %p', (inset) => {
    const pillTop = EVENT_PILL_BOTTOM_OFFSET + EVENT_PILL_MIN_HEIGHT + inset;
    expect(getTabBarSafePadding(inset)).toBeGreaterThanOrEqual(pillTop);
    // Still clears the bar itself.
    expect(getTabBarSafePadding(inset)).toBeGreaterThan(TAB_BAR_HEIGHT + inset);
  });

  it('the layout positions the pill from the same constants', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../app/(tabs)/_layout.tsx'), 'utf8');
    expect(src).toMatch(/eventPillPlacement\(windowHeight, insets\.bottom\)/);
    expect(src).toMatch(/bottom=\{eventPill\.bottom\}/);
    expect(src).toMatch(/compact=\{eventPill\.compact\}/);
    expect(src).toMatch(/height: tabBarHeightFor\(insets\.bottom\)/);
    expect(src).toMatch(/minHeight: EVENT_PILL_MIN_HEIGHT/);
  });
});

/**
 * VIS2-29: on an iPhone SE (667pt) the centred pill at the shared offset sat on
 * Home's "Find a job" button at rest. Compact heights dock it onto the tab bar
 * as the corner chip; tall screens are unchanged.
 */
describe('decisions pill placement on compact heights (VIS2-29)', () => {
  it.each([0, 20, 34])('a tall screen keeps the centred pill at the shared offset (inset %p)', (inset) => {
    expect(eventPillPlacement(844, inset)).toEqual({ bottom: EVENT_PILL_BOTTOM_OFFSET + inset, compact: false });
  });

  it.each([0, 20])('an SE-height screen docks a compact chip onto the tab bar (inset %p)', (inset) => {
    const placed = eventPillPlacement(667, inset);
    expect(placed.compact).toBe(true);
    // Sits on the bar's top edge, never inside it.
    expect(placed.bottom).toBeGreaterThanOrEqual(tabBarHeightFor(inset));
    // Lower than the floating position, so it no longer reaches the content row above.
    expect(placed.bottom).toBeLessThan(EVENT_PILL_BOTTOM_OFFSET + inset);
    // Still inside the reserved tail, so scrolled content clears it.
    expect(getTabBarSafePadding(inset)).toBeGreaterThanOrEqual(placed.bottom + EVENT_PILL_MIN_HEIGHT);
  });

  it('the threshold sits between SE (667) and the next size up (736)', () => {
    expect(COMPACT_WINDOW_HEIGHT).toBeGreaterThan(667);
    expect(COMPACT_WINDOW_HEIGHT).toBeLessThan(736);
    expect(eventPillPlacement(0).compact).toBe(false);
    expect(eventPillPlacement(Number.NaN).compact).toBe(false);
  });
});
