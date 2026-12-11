/**
 * The money figure must stay readable while it changes.
 *
 * `AnimatedMoney` used to override the text colour for 650ms after a change -
 * green on a gain, red on a loss. Its only call site is the HUD money chip,
 * which sits on a GREEN gradient (`#16A34A` -> `#22C55E`), so a gain painted
 * green text onto a green pill and the player could not read their own balance
 * for two thirds of a second. Reported from TestFlight.
 *
 * The balance is the single most-read number in the game. A change emphasis
 * must never cost legibility of the thing it is emphasising.
 */
import * as fs from 'fs';
import * as path from 'path';
import { styles as topStatsBarStyles } from '@/components/TopStatsBarStyles';
import { glass } from '@/lib/config/theme';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('the HUD money chip stays legible', () => {
  it('renders its text white', () => {
    expect((topStatsBarStyles.chipText as { color?: string }).color).toBe('#FFFFFF');
  });

  it('AnimatedMoney never overrides the caller-set colour', () => {
    const src = read('components/ui/AnimatedMoney.tsx');
    // No direction tint, and nothing else writing `color` into the rendered
    // style array. The base `styles.text` colour is a fallback the caller
    // overrides; a tint applied AFTER `style` is what broke this.
    expect(src).not.toMatch(/accent\.success/);
    expect(src).not.toMatch(/accent\.danger/);
    expect(src).not.toMatch(/tint \? \{ color: tint \}/);
  });

  it('still acknowledges a change - the pop is what replaced the tint', () => {
    const src = read('components/ui/AnimatedMoney.tsx');
    expect(src).toMatch(/Animated\.sequence/);
    expect(src).toMatch(/toValue: 1\.12/);
  });

  it('the figure really is on a solid dark surface (why a direction tint would be invisible)', () => {
    // Phase 2 flattened the chip's gradient; Program 4 moved it to the neutral
    // elevated surface; Stage 2 (S2C) removed the pill entirely - the cash is
    // white text straight on the HUD's glass bar, which is dark in both themes
    // at 0.88 alpha. The legibility argument is unchanged: white on a dark
    // fill, and a red/green tint on it would be low-contrast text.
    const src = read('components/TopStatsBar.tsx');
    expect(src).toMatch(/style=\{styles\.cashText\}/);
    expect((topStatsBarStyles.cashText as { color?: string }).color).toBe('#FFFFFF');
    const bar = topStatsBarStyles.container as { backgroundColor?: string };
    expect(bar.backgroundColor).toBe(glass.bar);
    // No tinted pill behind the number any more (S1 U1: no tinted pills).
    expect(topStatsBarStyles).not.toHaveProperty('moneyChipCash');
  });
});
