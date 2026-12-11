/**
 * Stage 2 S2D batch 2: the raw Modals moved onto `Sheet`.
 *
 * Same contract as batch 1: mount each surface visible, its own content
 * renders INSIDE the one Sheet, Android back (the Sheet's RN Modal
 * `onRequestClose`) calls the original handler exactly once, and the scrim
 * does nothing on the surfaces that never closed from a tap outside.
 *
 * The surfaces read the game through `useGameSelector`, so they mount under a
 * static game store (`fakeGameStore`); that also gives the Sheet its store, so
 * the nested AlertHost is the real one.
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Sheet from '@/components/ui/Sheet';
import AlertHost from '@/components/ui/AlertHost';
import { scrim } from '@/lib/config/theme';
import type { GameState } from '@/contexts/game/types';
import type { TestGameStateOverrides } from '../helpers/createTestGameState';
import { fakeGameStore, WithGameStore } from './helpers/fakeGameStore';

import YouthPillModal from '@/components/YouthPillModal';
import FamilyTreeModal from '@/components/FamilyTreeModal';
import Journal from '@/components/Journal';
import LifeTimelineModal from '@/components/LifeTimelineModal';
import IdentityCard from '@/components/IdentityCard';
import PrestigeInfoModal from '@/components/PrestigeInfoModal';
import PrestigeHistoryModal from '@/components/PrestigeHistoryModal';
import SmartNotificationCenter from '@/components/SmartNotificationCenter';

let mockGameState: GameState;

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => false;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/contexts/game/GameStateContext', () => ({
  useGameState: () => ({ gameState: mockGameState, setGameState: jest.fn() }),
}));
jest.mock('@/contexts/game/GameActionsContext', () => ({
  useGameActions: () => ({ saveGame: jest.fn() }),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockGameState, setGameState: jest.fn(), saveGame: jest.fn() }),
}));
jest.mock('@/utils/feedbackSystem', () => ({
  ...jest.requireActual('@/utils/feedbackSystem'),
  useFeedback: () => ({ buttonPress: jest.fn(), haptic: jest.fn() }),
}));
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;

const flat = (style: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const walk = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') Object.assign(out, s);
  };
  walk(style);
  return out;
};

const textIn = (node: ReactTestInstance): string =>
  node
    .findAll((n) => isHost(n, 'Text'))
    .map((n) => [].concat(n.props.children ?? []).join(''))
    .join(' | ');

function mount(ui: React.ReactElement, overrides: TestGameStateOverrides = {}): ReactTestRenderer {
  const store = fakeGameStore(overrides);
  mockGameState = store.getSnapshot();
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(<WithGameStore store={store}>{ui}</WithGameStore>);
  });
  if (!r) throw new Error('render failed');
  return r;
}

/** The surface's one visible Sheet, the RN Modal it presents, and its scrim. */
function sheetOf(r: ReactTestRenderer) {
  const sheets = r.root.findAllByType(Sheet).filter((s) => s.props.visible);
  expect(sheets).toHaveLength(1);
  const sheet = sheets[0];
  const modal = sheet.find((n) => isHost(n, 'Modal'));
  const scrimPress = sheet.find(
    (n) => isHost(n, 'Pressable') && flat(n.props.style).backgroundColor === scrim.modal,
  );
  // Inside a store the Sheet nests the real host, so a gameAlert raised
  // from the sheet presents from it.
  expect(sheet.findAllByType(AlertHost)).toHaveLength(1);
  return { sheet, modal, scrimPress };
}

const back = (modal: ReactTestInstance) =>
  act(() => {
    modal.props.onRequestClose();
  });
const tap = (node: ReactTestInstance) =>
  act(() => {
    node.props.onPress();
  });

/** A prop-driven surface: content inside, back closes once, scrim does nothing. */
function expectClosesOnBackOnly(r: ReactTestRenderer, onClose: jest.Mock, marker: string) {
  const { sheet, modal, scrimPress } = sheetOf(r);
  expect(textIn(sheet)).toContain(marker);
  tap(scrimPress);
  expect(onClose).not.toHaveBeenCalled();
  back(modal);
  expect(onClose).toHaveBeenCalledTimes(1);
  return sheet;
}

describe('Stage 2 S2D batch 2: surfaces now present through Sheet', () => {
  it('YouthPillModal', () => {
    const onClose = jest.fn();
    const r = mount(<YouthPillModal visible onClose={onClose} />);
    expectClosesOnBackOnly(r, onClose, 'Youth Pill');
    act(() => r.unmount());
  });

  it('FamilyTreeModal', () => {
    const onClose = jest.fn();
    const r = mount(<FamilyTreeModal visible onClose={onClose} />);
    expectClosesOnBackOnly(r, onClose, 'Family Tree');
    act(() => r.unmount());
  });

  it('LifeTimelineModal is a bottom Sheet', () => {
    const onClose = jest.fn();
    const r = mount(<LifeTimelineModal visible onClose={onClose} />);
    const sheet = expectClosesOnBackOnly(r, onClose, 'This Life');
    expect(sheet.props.variant).toBe('bottom');
    act(() => r.unmount());
  });

  it('PrestigeInfoModal', () => {
    const onClose = jest.fn();
    const r = mount(<PrestigeInfoModal visible onClose={onClose} />);
    expectClosesOnBackOnly(r, onClose, 'Prestige Bonuses');
    act(() => r.unmount());
  });

  it('PrestigeHistoryModal', () => {
    const onClose = jest.fn();
    const r = mount(<PrestigeHistoryModal visible onClose={onClose} />);
    expectClosesOnBackOnly(r, onClose, 'Prestige History');
    act(() => r.unmount());
  });

  it('SmartNotificationCenter is a bottom Sheet', () => {
    const onClose = jest.fn();
    const r = mount(<SmartNotificationCenter visible onClose={onClose} />);
    const sheet = expectClosesOnBackOnly(r, onClose, 'Smart Notifications');
    expect(sheet.props.variant).toBe('bottom');
    act(() => r.unmount());
  });

  it('Journal entry detail: opens from a row into a Sheet; back closes it', () => {
    const r = mount(<Journal compact />, {
      journal: [{ id: 'j1', atWeek: 3, title: 'First job', details: 'Started at the diner.', tags: [] }],
    });
    expect(r.root.findAllByType(Sheet).filter((s) => s.props.visible)).toHaveLength(0);
    const row = r.root
      .findAllByType(TouchableOpacity)
      .find((n) => n.findAllByType(Text).some((t) => t.children.includes('First job')));
    if (!row) throw new Error('journal row not rendered');
    tap(row);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(textIn(sheet)).toContain('Started at the diner.');
    tap(scrimPress);
    expect(r.root.findAllByType(Sheet).filter((s) => s.props.visible)).toHaveLength(1);
    back(modal);
    expect(r.root.findAllByType(Sheet).filter((s) => s.props.visible)).toHaveLength(0);
    act(() => r.unmount());
  });

  it('IdentityCard info sheet: the cash-flow row opens it; back closes it', () => {
    const r = mount(<IdentityCard />, { educations: [], loans: [], realEstate: [] });
    const details = r.root.findByProps({ accessibilityLabel: 'Details' });
    if (!details.props.accessibilityState.expanded) tap(details);
    const cashButton = r.root
      .findAllByType(TouchableOpacity)
      .find((n) => n.findAllByType(Text).some((t) => t.children.some((c) => typeof c === 'string' && /cash flow/i.test(c))));
    if (!cashButton) throw new Error('cash-flow row not reachable');
    tap(cashButton);
    const { sheet, modal } = sheetOf(r);
    expect(sheet.props.testID).toBe('identity-info-sheet');
    back(modal);
    expect(r.root.findAllByType(Sheet).filter((s) => s.props.visible)).toHaveLength(0);
    act(() => r.unmount());
  });
});
