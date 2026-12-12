import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup from '@/components/DeathPopup';
import Button from '@/components/ui/Button';
import { lifeQuality } from '@/lib/legacy/lifeQuality';
import type { GameState } from '@/contexts/game/types';

/**
 * S2 M1 (immersive Stage 8): the death screen's numbers are a facts list,
 * label left and value right, and its one primary continues the story.
 * VIS2-3 (the half-width tiles broke "Generatio / n") is gone with the tiles:
 * generation is in the life line, net worth is the one NumberHero.
 * VIS2-7 still holds: the primary is the flat brand `Button`, never a purple
 * gradient.
 */
let latest: GameState | null = null;
function SeedDeath() {
  const { setGameState, gameState } = useGame();
  latest = gameState;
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

function textOf(node: { props: { children?: unknown } }): string {
  const c = node.props.children;
  return Array.isArray(c) ? c.join('') : String(c ?? '');
}

describe('render - DeathPopup facts and primary CTA', () => {
  it('states life quality, peak net worth and relationships as label/value rows', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const texts = renderer.root.findAllByType(Text);
    for (const label of ['Life quality', 'Peak net worth', 'Relationships']) {
      const node = texts.find((t) => textOf(t) === label);
      expect(node).toBeDefined();
      // The value is the other text in the same row.
      const row = node!.parent!;
      const value = row.findAllByType(Text).find((t) => t !== node);
      expect(value).toBeDefined();
    }
    const qualityLabel = texts.find((t) => textOf(t) === 'Life quality')!;
    const qualityValue = qualityLabel.parent!.findAllByType(Text).find((t) => t !== qualityLabel)!;
    expect(textOf(qualityValue)).toBe(`${lifeQuality(latest!).score}%`);
    // No caps labels and no exclamation marks in the chrome.
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toMatch(/"uppercase"/);
    expect(json).not.toContain('You Died');
    unmount();
  });

  it('with no heir, the one primary is "Start a new life", the flat brand Button', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const primaries = renderer.root
      .findAllByType(Button)
      .filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    expect(primaries[0].props.label).toBe('Start a new life');
    expect(primaries[0].props.testID).toBe('death-primary');
    unmount();
  });
});
