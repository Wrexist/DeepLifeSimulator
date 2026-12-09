import fs from 'fs';
import path from 'path';
import {
  getTabBarSafePadding,
  EVENT_PILL_BOTTOM_OFFSET,
  EVENT_PILL_MIN_HEIGHT,
  TAB_BAR_HEIGHT,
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
    expect(src).toMatch(/bottom=\{EVENT_PILL_BOTTOM_OFFSET \+ insets\.bottom\}/);
    expect(src).toMatch(/minHeight: EVENT_PILL_MIN_HEIGHT/);
  });
});
