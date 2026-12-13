/**
 * Swarm 3 U1-2. The welcome-back sheet drew its icons in six decorative hues
 * (green, red, amber, sky, blue, purple) that meant nothing, and carried two
 * unused animation values (a glow and a pulse). Icons are neutral now; colour
 * is kept for the one row that warns.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import WelcomeBackPopup from '@/components/WelcomeBackPopup';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Relationship } from '@/contexts/game/types';
import { accent, uiPalette } from '@/lib/config/theme';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as Record<string, unknown>, {
  get: (target, prop) => prop in target ? target[prop as string] : prop,
}));

const ICONS = ['DollarSign', 'Heart', 'TrendingUp', 'CalendarClock', 'Mail', 'BookOpen'];
const NEUTRAL = new Set<string>([uiPalette.muted, uiPalette.lightMuted]);

function Seed({ mutate }: { mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return null;
}

const iconNodes = (root: ReactTestInstance) =>
  root.findAll((n) => typeof n.type === 'string' && ICONS.includes(n.type));

const partner: Relationship = {
  id: 'p1',
  name: 'Sam',
  type: 'partner',
  relationshipScore: 30,
  personality: 'friendly',
  gender: 'female',
  age: 30,
};

describe('WelcomeBackPopup icon colours (U1-2)', () => {
  it('every info and stat icon is neutral', () => {
    const { renderer, unmount } = renderWithProviders(<WelcomeBackPopup visible onClose={() => {}} />);
    try {
      const icons = iconNodes(renderer.root);
      expect(icons.length).toBeGreaterThanOrEqual(3);
      for (const icon of icons) expect(NEUTRAL.has(icon.props.color)).toBe(true);
    } finally { unmount(); }
  });

  it('the neglected-partner row keeps the caution colour, and only that row', () => {
    const mutate = (s: GameState): GameState => ({ ...s, relationships: [partner] });
    const { renderer, unmount } = renderWithProviders(
      <>
        <Seed mutate={mutate} />
        <WelcomeBackPopup visible onClose={() => {}} />
      </>,
    );
    act(() => {});
    try {
      const coloured = iconNodes(renderer.root).filter((n) => !NEUTRAL.has(n.props.color));
      expect(coloured).toHaveLength(1);
      expect(coloured[0].type).toBe('Heart');
      expect(coloured[0].props.color).toBe(accent.warning);
    } finally { unmount(); }
  });

  it('has no hex colour literals and no glow or pulse animation', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'WelcomeBackPopup.tsx'), 'utf8');
    expect(src).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(src).not.toMatch(/glowAnim|pulseAnim/);
  });
});
