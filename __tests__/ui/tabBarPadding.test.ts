import fs from 'fs';
import path from 'path';
import {
  getTabBarSafePadding,
  EVENT_PILL_MIN_HEIGHT,
  TAB_BAR_HEIGHT,
  eventPillPlacement,
  tabBarHeightFor,
} from '@/utils/scaling';

const layoutSrc = () => fs.readFileSync(path.join(__dirname, '../../app/(tabs)/_layout.tsx'), 'utf8');

/**
 * VIS-4: the "N decisions waiting" pill cannot be scrolled away, so the tab
 * screens' bottom padding must clear the bar AND the pill, or the pill covers
 * the last row of every tab.
 */
describe('tab screen bottom padding clears the decisions pill (VIS-4)', () => {
  it.each([0, 20, 34])('reserves room for the whole docked pill at inset %p', (inset) => {
    const pillTop = eventPillPlacement(inset).bottom + EVENT_PILL_MIN_HEIGHT;
    expect(getTabBarSafePadding(inset)).toBeGreaterThanOrEqual(pillTop);
    // Still clears the bar itself.
    expect(getTabBarSafePadding(inset)).toBeGreaterThan(TAB_BAR_HEIGHT + inset);
  });

  it('the layout positions the pill from the same constants', () => {
    const src = layoutSrc();
    expect(src).toMatch(/eventPillPlacement\(insets\.bottom\)/);
    expect(src).toMatch(/bottom=\{eventPill\.bottom\}/);
    expect(src).toMatch(/height: tabBarHeightFor\(insets\.bottom\)/);
    expect(src).toMatch(/minHeight: EVENT_PILL_MIN_HEIGHT/);
  });
});

/**
 * Acceptance P1-4 / S1 N4: the pill floated mid-content at a fixed offset and
 * covered prices, titles and launcher icons; on SE it shrank to a round badge on
 * the primary buttons. It is now docked to the tab bar's top edge at every
 * height, labelled, and hidden on Home (which has its own Decisions row).
 */
describe('decisions pill is docked to the tab bar (S1 N4)', () => {
  it.each([0, 20, 34])('sits on the bar top edge, never inside the bar (inset %p)', (inset) => {
    const { bottom } = eventPillPlacement(inset);
    const barTop = tabBarHeightFor(inset);
    expect(bottom).toBeGreaterThanOrEqual(barTop);
    // Docked: within a hairline-gap of the bar, not floating up into the content.
    expect(bottom - barTop).toBeLessThanOrEqual(8);
  });

  it('has one placement for every screen height (no SE corner badge)', () => {
    const src = layoutSrc();
    expect(src).not.toMatch(/compact=\{|compact \?/);
    expect(src).not.toMatch(/useWindowDimensions/);
    // Spans the bar's content width rather than centring a floating chip.
    expect(src).toMatch(/left: layoutSpace\.md,\s*right: layoutSpace\.md/);
    // The label is always spelled out.
    expect(src).toMatch(/const label = `\$\{count\} decision\$\{count === 1 \? '' : 's'\} waiting`/);
  });

  it('hides on Home, where the ranked Decisions row replaces it', () => {
    const src = layoutSrc();
    // The render behaviour (shows off Home, hides while Home's stage is
    // focused) is covered by __tests__/render/homeDecisionsInbox.
    expect(src).toMatch(/!isInPrison && !homeStageVisible/);
    // Tapping still opens the same inbox.
    expect(src).toMatch(/onPress=\{\(\) => setEventInboxOpen\(true\)\}/);
  });
});
