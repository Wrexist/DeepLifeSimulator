/**
 * Press feedback at render (Immersive 2, IM1).
 *
 * The static guard (`__tests__/tooling/pressFeedbackGuard.test.ts`) proves
 * every Pressable's props carry a pressed state; this proves what the state
 * DRAWS on two of the swept surfaces: a plain control dims to
 * `PRESSED_OPACITY` while held and is untouched at rest, and a wallet card (a
 * lit object in a stack, where a dim would show the cards behind it) gives
 * to `PRESS_SCALE` instead.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import CommunityRewardPopup from '@/components/CommunityRewardPopup';
import WalletDeck, { walletCardsFor } from '@/components/bank/WalletDeck';
import { PRESSED_OPACITY, PRESS_SCALE } from '@/lib/config/motion';
import { DISCORD_JOIN_REWARD_MONEY } from '@/lib/config/gameConstants';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from './helpers/renderWithProviders';

type Node = TestRenderer.ReactTestInstance;
type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const styleWhen = (n: Node, pressed: boolean): Style => {
  const s = n.props.style;
  return flat(typeof s === 'function' ? s({ pressed }) : s);
};
// The jest RN mock renders Pressable as a host element named 'Pressable',
// so its props (style function included) arrive unresolved. The Sheet's scrim
// (`accessible={false}`) is a press-exempt backdrop, so it is left out.
const pressables = (root: Node) =>
  root.findAll(
    (n) => (n.type as unknown) === 'Pressable' && typeof n.props.onPress === 'function' && n.props.accessible !== false,
  );

describe('press feedback', () => {
  it('every control on the community reward sheet dims while held, and only then', () => {
    const { renderer, unmount } = renderWithProviders(
      <CommunityRewardPopup visible rewardAmount={DISCORD_JOIN_REWARD_MONEY} onJoin={() => {}} onDismiss={() => {}} />,
    );
    const nodes = pressables(renderer.root);
    // Close, Join, the invite link row and Maybe later.
    expect(nodes.length).toBeGreaterThanOrEqual(4);
    for (const n of nodes) {
      expect(typeof n.props.style).toBe('function');
      expect(styleWhen(n, true).opacity).toBe(PRESSED_OPACITY);
      expect(styleWhen(n, false).opacity).not.toBe(PRESSED_OPACITY);
    }
    unmount();
  });

  it('a wallet card gives under the thumb instead of dimming', () => {
    const accounts = createTestGameState().banking!.accounts;
    const cards = walletCardsFor(accounts, [], []);
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<WalletDeck cards={cards} frontKey={null} onSelect={() => {}} onOpen={() => {}} />);
    });
    const nodes = pressables(r.root);
    expect(nodes.length).toBe(cards.length);
    for (const n of nodes) {
      const held = styleWhen(n, true);
      expect(held.transform).toEqual([{ scale: PRESS_SCALE }]);
      expect(held.opacity).toBeUndefined();
      expect(styleWhen(n, false).transform).toBeUndefined();
    }
    act(() => r.unmount());
  });
});
