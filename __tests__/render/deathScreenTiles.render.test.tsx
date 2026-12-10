import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { Text, View } from 'react-native';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup from '@/components/DeathPopup';
import { actionColors } from '@/lib/config/theme';

/**
 * VIS2-3: the half-width Net Worth / Generation tiles broke words
 * ("Generatio / n", "$3.42 / M"). Each label and value is one line now, the
 * value shrinks to fit, and the icon sits above the text.
 * VIS2-7: "Start New Life" is the flat brand primary, not a purple gradient.
 */
function SeedDeath() {
  const { setGameState } = useGame();
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      stats: { ...prev.stats, health: 0, money: 3_420_000 },
    }));
  }, [setGameState]);
  return null;
}

/** The jest RN mock's StyleSheet.flatten is the identity; merge arrays here. */
function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

function textOf(node: { props: { children?: unknown } }): string {
  const c = node.props.children;
  return Array.isArray(c) ? c.join('') : String(c ?? '');
}

describe('render - DeathPopup summary tiles and primary CTA', () => {
  it('the tile label and value never wrap, and the value shrinks to fit', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const texts = renderer.root.findAllByType(Text);
    const label = texts.find((t) => textOf(t) === 'Generation');
    expect(label).toBeDefined();
    expect(label!.props.numberOfLines).toBe(1);
    const tile = label!.parent!.parent!;
    const value = tile.findAllByType(Text).find((t) => t !== label)!;
    expect(value.props.numberOfLines).toBe(1);
    expect(value.props.adjustsFontSizeToFit).toBe(true);

    const netWorthLabel = texts.find((t) => textOf(t) === 'Net Worth')!;
    expect(netWorthLabel.props.numberOfLines).toBe(1);
    const netWorthValue = netWorthLabel.parent!.findAllByType(Text).find((t) => t !== netWorthLabel)!;
    expect(netWorthValue.props.numberOfLines).toBe(1);
    expect(netWorthValue.props.adjustsFontSizeToFit).toBe(true);
    unmount();
  });

  it('Start New Life is the flat primary fill, not the old purple gradient', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const title = renderer.root.findAllByType(Text).find((t) => textOf(t) === 'Start New Life');
    expect(title).toBeDefined();
    // The nearest ancestor that paints a background is the button's fill.
    let fill = title!.parent;
    while (fill && !(fill.type === View && flat(fill.props.style).backgroundColor)) fill = fill.parent;
    expect(fill).toBeTruthy();
    expect(flat(fill!.props.style).backgroundColor).toBe(actionColors.primary);
    expect(JSON.stringify(fill!.props.style)).not.toMatch(/#7C4DFF|#5B2BE0/i);
    unmount();
  });
});
