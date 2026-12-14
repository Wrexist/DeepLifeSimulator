/**
 * Immersive 2 Stage C cleanup (IM3-03): moving in from Contacts is the
 * FamilyStepMoment 'moved in' (the FamilyTab pattern), not an inline flash.
 * The move itself is unchanged (asserted on state); a refusal keeps its line.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Relationship } from '@/contexts/game/types';
import ContactsApp from '@/components/mobile/ContactsApp';
import FamilyStepMoment from '@/components/moments/FamilyStepMoment';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

const WEEK = 400;
let getState: () => GameState;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(() => state); }, [set, state]);
  return null;
}

const partner = (score: number): Relationship => ({
  id: 'lover_alex',
  name: 'Alex',
  type: 'partner',
  relationshipScore: score,
  personality: 'Warm',
  gender: 'male',
  age: 31,
  lastInteractionWeek: WEEK,
});

function mount(housed: boolean) {
  const state = createTestGameState({
    relationships: [partner(95)],
    weeksLived: WEEK,
    rental: housed ? { tierId: 'shared-room', startedWeek: WEEK - 10 } : undefined,
    realEstate: [],
  });
  const r = renderWithProviders(<><Seed state={state} /><ContactsApp onBack={() => {}} /></>);
  act(() => {});
  const root = r.renderer.root;
  const row = root.findAll((n) => n.props.accessibilityLabel === 'Alex, open profile' && typeof n.props.onPress === 'function')[0];
  expect(row).toBeTruthy();
  act(() => { row.props.onPress(); });
  const findBtn = () => root.findAll((n: ReactTestInstance) => n.props.label === 'Move in together' && typeof n.props.onPress === 'function')[0];
  // The section remembers being opened (by id) across mounts; open it only if shut.
  if (!findBtn()) {
    const section = root.findAll((n) => n.props.accessibilityLabel === 'Relationship' && typeof n.props.onPress === 'function')[0];
    expect(section).toBeTruthy();
    act(() => { section.props.onPress(); });
  }
  const btn = findBtn();
  expect(btn).toBeTruthy();
  act(() => { btn.props.onPress(); });
  return { root, unmount: r.unmount };
}

const step = (root: ReactTestInstance) => root.findAllByType(FamilyStepMoment)[0]?.props.step;

describe('Contacts: move in is a moment', () => {
  it('a successful move-in opens the moved-in moment', () => {
    const { root, unmount } = mount(true);
    expect(getState().relationships.find((r) => r.id === 'lover_alex')?.livingTogether).toBe(true);
    expect(step(root)).toEqual({ kind: 'movedIn', partnerId: 'lover_alex', partnerName: 'Alex' });
    unmount();
  });

  it('a refusal keeps its inline line and shows no moment', () => {
    const { root, unmount } = mount(false);
    expect(getState().relationships.find((r) => r.id === 'lover_alex')?.livingTogether).toBeFalsy();
    expect(step(root)).toBeNull();
    expect(JSON.stringify(root.findAll((n) => (n.type as unknown) === 'Text').map((n) => n.props.children))).toContain('somewhere to live first');
    unmount();
  });
});
