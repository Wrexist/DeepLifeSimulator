/**
 * Immersive Stage 8 (audit/S2.md §6 M3, plain rules): the prestige sheet.
 *
 * Presentation changed; the decision did not. These pin what the new sheet
 * promises: nothing loops on open, one primary whose label names the path,
 * the heir path explains itself in one plain line when it cannot act, the
 * confirm step is still required, and the existing prestige action is called
 * exactly once with the chosen path and heir.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import type { GameState, ChildInfo } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import PrestigeModal, { PRESTIGE_COPY } from '@/components/PrestigeModal';
import { isPrestigeSheetOpen, setPrestigeSheetOpen } from '@/utils/prestigeSheetGate';

let mockState: GameState;
let mockReduced = true;
const mockExecute = jest.fn();
const mockSave = jest.fn();
jest.mock('@/contexts/game', () => ({
  useGame: () => ({ gameState: mockState, executePrestige: mockExecute, saveGame: mockSave }),
}));
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (sel: (s: GameState) => unknown) => sel(mockState),
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));
// The real gate's contract: an ambient loop may run when the caller enables it
// and Reduce Motion is off (focus and app state are always "active" here).
jest.mock('@/hooks/useAmbientActive', () => {
  const active = (enabled = true) => enabled && !mockReduced;
  return { __esModule: true, useAmbientActive: active, default: active };
});
jest.mock('@/components/LifeStoryModal', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));
jest.mock('@/utils/haptics', () => ({
  haptic: { light: jest.fn(), medium: jest.fn(), heavy: jest.fn(), success: jest.fn(), selection: jest.fn(), warning: jest.fn(), error: jest.fn() },
}));
jest.mock('@/utils/gameAlert', () => ({ gameAlert: jest.fn() }));

function richLife(children: ChildInfo[] = []): GameState {
  const base = createTestGameState({ stats: { money: 1e9 } });
  return { ...base, family: { ...base.family, children } };
}

const maya = { id: 'kid-maya', name: 'Maya', age: 19, gender: 'female' } as ChildInfo;

const onClose = jest.fn();
beforeEach(() => onClose.mockClear());

function render(): TestRenderer.ReactTestRenderer {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => { r = TestRenderer.create(<PrestigeModal visible onClose={onClose} />); });
  return r;
}

const byId = (r: TestRenderer.ReactTestRenderer, id: string) =>
  // The host Pressable (it carries accessibilityState), not the Button wrapper.
  r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function' && n.props.accessibilityState !== undefined)[0];
const has = (r: TestRenderer.ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id).length > 0;
const text = (r: TestRenderer.ReactTestRenderer) => JSON.stringify(r.toJSON());
const primary = (r: TestRenderer.ReactTestRenderer) => byId(r, 'prestige-primary');

beforeEach(() => {
  mockReduced = true;
  mockExecute.mockReset();
  mockSave.mockReset();
});

afterEach(() => jest.restoreAllMocks());

describe('PrestigeModal (Stage 8, plain)', () => {
  it('starts no Animated.loop on open, with motion allowed', () => {
    mockReduced = false;
    mockState = richLife([maya]);
    const loop = jest.spyOn(Animated, 'loop');
    const r = render();
    expect(loop).not.toHaveBeenCalled();
    // And none when the heir path (and its picker) opens.
    act(() => byId(r, 'prestige-path-child').props.onPress());
    expect(loop).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('shows the payoff first: the points, then net worth, generation and legacy points; no caps, no "!"', () => {
    mockState = richLife();
    const r = render();
    const t = text(r);
    expect(t).toContain(PRESTIGE_COPY.pointsLabel);
    expect(has(r, 'prestige-points')).toBe(true);
    expect(has(r, 'prestige-fact-networth')).toBe(true);
    expect(has(r, 'prestige-fact-generation')).toBe(true);
    expect(has(r, 'prestige-fact-legacy')).toBe(true);
    expect(t).not.toMatch(/!/);
    expect(t).not.toMatch(/PRESTIGE|THE LEGACY|A NEW LIFE/);
    act(() => r.unmount());
  });

  it('names the path on the one primary: fresh start, then the chosen heir', () => {
    mockState = richLife([maya]);
    const r = render();
    expect(primary(r).props.accessibilityLabel).toBe(PRESTIGE_COPY.freshPrimary);
    act(() => byId(r, 'prestige-path-child').props.onPress());
    expect(primary(r).props.accessibilityLabel).toBe(PRESTIGE_COPY.heirPrimaryNoHeir);
    act(() => byId(r, 'heir-figure-kid-maya').props.onPress());
    expect(primary(r).props.accessibilityLabel).toBe('Prestige as Maya');
    expect(text(r)).toContain('Generation');
    act(() => r.unmount());
  });

  it('the heir path cannot act without an heir, and says why in one plain line', () => {
    // No children: the card is disabled and says so.
    mockState = richLife();
    let r = render();
    // A disabled card's Pressable takes no onPress, so find it by its state.
    const card = r.root.findAll((n) => n.props.testID === 'prestige-path-child' && n.props.accessibilityState !== undefined)[0];
    expect(card.props.disabled).toBe(true);
    expect(card.props.accessibilityState).toEqual({ disabled: true, selected: false });
    expect(text(r)).toContain(PRESTIGE_COPY.heirUnavailable);
    act(() => r.unmount());

    // Children, none chosen: the primary is disabled with the reason under it.
    mockState = richLife([maya]);
    r = render();
    act(() => byId(r, 'prestige-path-child').props.onPress());
    expect(primary(r).props.disabled).toBe(true);
    expect(text(r)).toContain(PRESTIGE_COPY.chooseHeir);
    act(() => primary(r).props.onPress());
    expect(has(r, 'prestige-confirm')).toBe(false);
    expect(mockExecute).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('still requires the confirm step, then calls the existing prestige action once', async () => {
    mockState = richLife([maya]);
    mockExecute.mockResolvedValue('saved');
    const r = render();
    act(() => byId(r, 'prestige-path-child').props.onPress());
    act(() => byId(r, 'heir-figure-kid-maya').props.onPress());

    act(() => primary(r).props.onPress());
    expect(mockExecute).not.toHaveBeenCalled();
    expect(has(r, 'prestige-confirm')).toBe(true);
    expect(text(r)).toContain(PRESTIGE_COPY.confirmTitle);

    await act(async () => { primary(r).props.onPress(); primary(r).props.onPress(); });
    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith('child', 'kid-maya');
    // Landed: the sheet closes (the root GenerationHandover celebrates once),
    // with no landed state of its own and no confetti.
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(has(r, 'prestige-landed')).toBe(false);
    expect(r.root.findAll((n) => typeof n.type === 'function' && n.type.name === 'ConfettiBurst')).toHaveLength(0);
    act(() => r.unmount());
  });
});

describe('PrestigeModal raises the prestige-sheet presentation flag', () => {
  beforeEach(() => setPrestigeSheetOpen(false));

  it('sets it while visible, clears it when hidden, and clears it on unmount', () => {
    mockState = richLife([maya]);
    let r!: TestRenderer.ReactTestRenderer;
    act(() => { r = TestRenderer.create(<PrestigeModal visible={false} onClose={onClose} />); });
    expect(isPrestigeSheetOpen()).toBe(false);
    act(() => r.update(<PrestigeModal visible onClose={onClose} />));
    expect(isPrestigeSheetOpen()).toBe(true);
    act(() => r.update(<PrestigeModal visible={false} onClose={onClose} />));
    expect(isPrestigeSheetOpen()).toBe(false);
    act(() => r.update(<PrestigeModal visible onClose={onClose} />));
    expect(isPrestigeSheetOpen()).toBe(true);
    act(() => r.unmount());
    expect(isPrestigeSheetOpen()).toBe(false);
  });
});

