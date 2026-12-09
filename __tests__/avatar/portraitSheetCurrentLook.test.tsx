/**
 * VIS2-13: "Your look" must not claim a custom-avatar character is wearing a
 * portrait. The sheet used to seed the picker with Ember, so the preview showed
 * a stranger with a check mark on a character who had never picked a portrait.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import PortraitSheet from '@/components/avatar/PortraitSheet';
import PortraitPicker from '@/components/onboarding/PortraitPicker';
import { PORTRAITS } from '@/lib/avatar/portraits';

let mockState: GameState = createTestGameState();

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: <T,>(sel: (s: GameState) => T) => sel(mockState),
  useSetGameState: () => jest.fn(),
}));
jest.mock('@/contexts/game/GameActionsContext', () => ({
  useGameActions: () => ({ saveGame: jest.fn(async () => undefined) }),
}));
jest.mock('@/components/ui/BaseModal', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/avatar/VectorAvatar', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => false, default: () => false }));

function mount(avatarId: string | undefined) {
  const base = createTestGameState();
  mockState = createTestGameState({ userProfile: { ...base.userProfile, avatarId } });
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(<PortraitSheet onClose={() => undefined} />); });
  return tree;
}

describe('VIS2-13: Your look shows the current look', () => {
  it('a custom-avatar character sees their own avatar and no selected portrait', () => {
    const tree = mount(undefined);
    expect(tree.root.findAllByType(PortraitPicker)).toHaveLength(0);
    const selected = tree.root.findAll((n) => n.props?.accessibilityState?.selected === true);
    expect(selected).toHaveLength(0);
    // With the picker closed, the preview is the only non-circular avatar.
    const previews = tree.root.findAll((n) => n.props?.source !== undefined && n.props?.circular === false);
    expect(previews.length).toBeGreaterThan(0);
    expect(previews[0].props.source.avatarId).toBeUndefined();
    expect(JSON.stringify(tree.toJSON())).toContain('Your custom avatar');
    expect(JSON.stringify(tree.toJSON())).not.toContain('Use this portrait');
    act(() => tree.unmount());
  });

  it('a portrait character sees their own portrait selected', () => {
    const id = PORTRAITS[2].id;
    const tree = mount(id);
    expect(tree.root.findByType(PortraitPicker).props.value).toBe(id);
    act(() => tree.unmount());
  });
});
