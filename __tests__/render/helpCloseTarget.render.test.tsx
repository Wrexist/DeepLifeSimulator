/**
 * Stage 2 shots: the Help sheet's close X measured 32x32 as drawn. Its raw
 * `hitSlop={10}` lifted that to 52, which clears 44 pt on a phone but not the
 * scaled 44 under the tablet clamp, and is the raw-pixel slop
 * `utils/touchTargets.ts` warns about. The slop is now
 * `hitSlopToMinTarget(drawn)`, so drawn + slop is a scaled 44 at any width.
 * Effective target asserted here from the rendered props, not from constants.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import HelpModal from '@/components/HelpModal';
import { MIN_TOUCH_TARGET } from '@/utils/touchTargets';
import { scale } from '@/utils/scaling';

let mockGameState: GameState;

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => true;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => {
    const { getThemeColors: themeFor, colors: all } = jest.requireActual('@/lib/config/theme');
    return { theme: themeFor(true), isDark: true, colors: all };
  },
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockGameState, setGameState: jest.fn(), saveGame: jest.fn() }),
  useGameState: () => ({ gameState: mockGameState, setGameState: jest.fn() }),
}));

const flat = (style: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const walk = (s: unknown) => {
    // A Pressable's style may be a function of its press state: read it at rest.
    if (typeof s === 'function') walk((s as (st: { pressed: boolean }) => unknown)({ pressed: false }));
    else if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') Object.assign(out, s);
  };
  walk(style);
  return out;
};

describe('Help sheet close X', () => {
  beforeEach(() => {
    mockGameState = createTestGameState();
    mockGameState.settings = { ...mockGameState.settings, darkMode: true };
  });

  it('drawn size + hitSlop is at least a scaled 44 pt on both axes', () => {
    let r: ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<HelpModal visible onClose={jest.fn()} />);
    });
    const root = (r as ReactTestRenderer).root;
    const x = root.find((n: ReactTestInstance) =>
      n.props.accessibilityLabel === 'Close' && typeof n.props.onPress === 'function' && n.props.hitSlop !== undefined);
    const pad = flat(x.props.style).padding as number;
    const glyph = x.find((n: ReactTestInstance) => typeof n.props.size === 'number').props.size as number;
    const drawn = glyph + pad * 2;
    const slop = x.props.hitSlop as { top: number; bottom: number; left: number; right: number };
    const min = scale(MIN_TOUCH_TARGET);
    expect(drawn + slop.top + slop.bottom).toBeGreaterThanOrEqual(min);
    expect(drawn + slop.left + slop.right).toBeGreaterThanOrEqual(min);
    // Not more than needed: the slop must not reach the search field 12 pt below.
    expect(slop.bottom).toBeLessThan(12);
    act(() => (r as ReactTestRenderer).unmount());
  });
});
