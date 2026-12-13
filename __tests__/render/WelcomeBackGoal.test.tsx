import React from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import WelcomeBackPopup, { goalProgressText } from '@/components/WelcomeBackPopup';
import Button from '@/components/ui/Button';
import { fontScale } from '@/utils/scaling';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { WeeklyEvent } from '@/lib/events/engine';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true } as Record<string, unknown>, {
  get: (target, prop) => prop in target ? target[prop as string] : prop,
}));

beforeEach(() => mockPush.mockClear());

/** The jest StyleSheet mock's `flatten` is the identity, so merge arrays here. */
function flat(style: unknown): Record<string, unknown> {
  const parts = ([style] as unknown[]).flat(Infinity).filter((p): p is Record<string, unknown> => !!p && typeof p === 'object');
  return Object.assign({}, ...parts);
}


// Stage 10 P1-2: the goal moved from the only button to a secondary row, so this
// test now finds it by its "Next goal:" label (it used to be "Continue: <goal>").
it('closes the return summary once and opens the recommended goal from the goal row', () => {
  const close = jest.fn();
  const { renderer, unmount } = renderWithProviders(<WelcomeBackPopup visible onClose={close} />);
  const rows = renderer.root.findAll(node => typeof node.type === 'string' &&
    node.props.accessibilityRole === 'button' && String(node.props.accessibilityLabel).startsWith('Next goal:'));
  expect(rows).toHaveLength(1);
  act(() => rows[0].props.onPress());
  act(() => rows[0].props.onPress());
  expect(close).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush.mock.calls[0][0]).toMatch(/^\/\(tabs\)\//);
  unmount();
});

describe('Welcome back: a returning player can just continue (Stage 10 P1-2)', () => {
  it('has one primary "Continue" that closes the popup and navigates nowhere', () => {
    const close = jest.fn();
    const { renderer, unmount } = renderWithProviders(<WelcomeBackPopup visible onClose={close} />);
    try {
      const primaries = renderer.root.findAllByType(Button).filter(b => (b.props.emphasis ?? 'primary') === 'primary');
      expect(primaries).toHaveLength(1);
      expect(primaries[0].props.label).toBe('Continue');
      act(() => primaries[0].props.onPress());
      expect(close).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
    } finally { unmount(); }
  });

  it('uses no pipe separator and no label below the body size', () => {
    const { renderer, json, unmount } = renderWithProviders(<WelcomeBackPopup visible onClose={() => {}} />);
    try {
      expect(json).not.toMatch(/Week[^"]*\|/);
      expect(json).toMatch(/ · Age /);
      for (const label of ['Net worth', 'Life progress']) {
        const node = renderer.root.findAll(n => typeof n.type === 'string' && n.props.children === label)[0];
        expect(node).toBeDefined();
        expect(flat(node.props.style).fontSize as number).toBeGreaterThanOrEqual(fontScale(14));
      }
    } finally { unmount(); }
  });
});

describe('goalProgressText', () => {
  const base = { progressLabel: '$13M / $10M', current: 13_000_000, target: 10_000_000 };
  it('reads a goal at or past its target as reached, never as "$13M / $10M"', () => {
    expect(goalProgressText({ ...base, progress: 1 })).toBe('Target reached');
    // Even if the clamp were missing, an over-target measure still reads reached.
    expect(goalProgressText({ ...base, progress: 0.99 })).toBe('Target reached');
  });
  it('keeps the fraction for a goal still in progress', () => {
    expect(goalProgressText({ progressLabel: '$1,240 / $3,000', current: 1240, target: 3000, progress: 0.41 }))
      .toBe('$1,240 / $3,000');
  });
});

// HOME-4: the return summary counts the decisions the Decisions pill counts.
// Letters routed to DeepMail are not decisions waiting here.
describe('Welcome back: waiting decisions', () => {
  it('counts modal events only, not mail letters', () => {
    const ev = (id: string, channel?: 'mail'): WeeklyEvent => ({ id, description: id, choices: [], ...(channel ? { channel } : {}) });
    let setState!: ReturnType<typeof useSetGameState>;
    function Probe() {
      setState = useSetGameState();
      return <WelcomeBackPopup visible onClose={() => {}} />;
    }
    const { renderer, unmount } = renderWithProviders(<Probe />);
    try {
      act(() => setState((prev) => ({ ...prev, pendingEvents: [ev('a'), ev('b', 'mail'), ev('c', 'mail')] })));
      const json = JSON.stringify(renderer.toJSON());
      expect(json).not.toContain('3 events are waiting');
      expect(json).toMatch(/1 event is waiting|An event is waiting|decision is waiting/i);
    } finally { unmount(); }
  });
});
