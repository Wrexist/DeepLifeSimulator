/**
 * Stage 0 (S1 U1, finding 3): the HUD cash chip read "$9...." on every frame
 * of a $9M life at 375pt. The chip now renders `formatHudMoney` (at most
 * HUD_MONEY_MAX_CHARS characters) and its pill, button and text box no longer
 * shrink below the text, so the row wraps before anything is clipped.
 *
 * The test renderer has no layout engine, so the width guarantee is pinned two
 * ways: the rendered string is short and complete, and nothing in the chain
 * from the row to the glyphs is allowed to squeeze it.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Animated, TouchableOpacity } from 'react-native';
import TopStatsBar from '@/components/TopStatsBar';
import { styles } from '@/components/TopStatsBarStyles';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { HUD_MONEY_MAX_CHARS } from '@/utils/moneyFormatting';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

let setState: ReturnType<typeof useSetGameState>;
function Probe() {
  setState = useSetGameState();
  return <TopStatsBar />;
}

function cashText(view: ReturnType<typeof renderWithProviders>): { text: string; node: ReturnType<typeof view.renderer.root.findByType> } {
  const button = view.renderer.root.findAllByType(TouchableOpacity)
    .find(node => String(node.props.accessibilityLabel ?? '').startsWith('Cash:'));
  if (!button) throw new Error('HUD cash chip not rendered');
  const node = button.findByType(Animated.Text);
  const flat = (c: unknown): string =>
    Array.isArray(c) ? c.map(flat).join('') : typeof c === 'string' || typeof c === 'number' ? String(c) : '';
  return { text: flat(node.props.children), node };
}

describe('HUD cash never truncates', () => {
  it.each<[number, string]>([
    [0, '$0'],
    [999, '$999'],
    [1_500, '$1,500'],
    [9_999_999, '$9.99M'],
    [13_737_000, '$13.7M'],
    [1_200_000_000, '$1.2B'],
    [-9_999_999, '-$9.99M'],
  ])('cash %p renders as %p, complete and within the width budget', (money, expected) => {
    const view = renderWithProviders(<Probe />);
    act(() => setState(prev => ({ ...prev, stats: { ...prev.stats, money } })));
    const { text } = cashText(view);
    expect(text).toBe(expected);
    expect(text).not.toMatch(/\.\.|…/);
    expect(text.length).toBeLessThanOrEqual(HUD_MONEY_MAX_CHARS);
    view.unmount();
  });

  it('nothing between the row and the glyphs can squeeze the cash figure', () => {
    const view = renderWithProviders(<Probe />);
    act(() => setState(prev => ({ ...prev, stats: { ...prev.stats, money: 9_999_999 } })));
    const { node } = cashText(view);
    const flatten = (st: unknown): Record<string, unknown> =>
      Array.isArray(st) ? Object.assign({}, ...st.map(flatten)) : (st && typeof st === 'object' ? st as Record<string, unknown> : {});
    const text = flatten(node.props.style) as { flexShrink?: number };
    expect(text.flexShrink).toBe(0);
    expect(styles.chipTextContainer.flexShrink).toBe(0);
    expect(styles.moneyChipCash.flexShrink).toBe(0);
    expect(styles.moneyChipTarget.flexShrink).toBe(0);
    // If both chips do not fit side by side, the row wraps: nothing clips.
    expect(styles.leftMoneySection.flexWrap).toBe('wrap');
    expect(styles.gemChipGroup.flexShrink).toBe(0);
    view.unmount();
  });
});
