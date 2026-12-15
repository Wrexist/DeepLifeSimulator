/**
 * IM2 W9: the Contacts "Somebody new" card stands in the place the meeting
 * venue names, and a contact's "About them" shows where you met from
 * `metAt.venue` (v51). A contact with no recorded origin shows no place.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Relationship } from '@/contexts/game/types';
import ContactsApp from '@/components/mobile/ContactsApp';
import DatePlaceStage from '@/components/social/DatePlaceStage';
import { currentIntroduction, MEET_WINDOW_WEEKS } from '@/lib/social/meetPeople';
import { meetVenuePlace } from '@/lib/social/datePlaces';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(() => state); }, [set, state]);
  return null;
}
function mount(state: GameState) {
  const r = renderWithProviders(<><Seed state={state} /><ContactsApp onBack={() => {}} /></>);
  act(() => {});
  return r;
}
const rel = (over: Partial<Relationship> & { id: string }): Relationship => ({
  name: over.id, type: 'friend', relationshipScore: 50, personality: 'friendly', gender: 'female', age: 30, lastInteractionWeek: 500, ...over,
});

it('the meet card shows the scene of the venue somebody is at, or none when no room is that venue', () => {
  const base = createTestGameState({ weeksLived: 500 });
  const state = { ...base, lifeStartWeek: 500 - MEET_WINDOW_WEEKS * 2 } as GameState;
  const intro = currentIntroduction(state);
  expect(intro).not.toBeNull();
  const r = mount(state);
  const stage = r.renderer.root.findAllByType(DatePlaceStage).find((s) => s.props.testID === 'contacts-meet-place');
  const place = meetVenuePlace(intro!.venue.id);
  if (place) {
    expect(stage).toBeDefined();
    expect(stage!.props.place).toBe(place);
  } else {
    // Work, building, street: no room stands for them, so no place is drawn.
    expect(stage).toBeUndefined();
  }
  r.unmount();
});

const pressLabel = (r: ReturnType<typeof mount>, label: string) => {
  const n = r.renderer.root.findAll((x) => x.props.accessibilityLabel === label && typeof x.props.onPress === 'function')[0];
  act(() => n.props.onPress());
};

it('a contact met at the gym shows the gym in "About them"; one with no recorded origin shows no place', () => {
  const state = createTestGameState({
    weeksLived: 500,
    relationships: [
      rel({ id: 'met-w3', name: 'Mia Hale', metAt: { venue: 'gym', label: 'at the gym', week: 20 } }),
      rel({ id: 'old-friend', name: 'Old Friend' }),
    ],
  });
  const r = mount(state);
  pressLabel(r, 'Mia Hale, open profile');
  pressLabel(r, 'About them');
  const met = r.renderer.root.findAllByType(DatePlaceStage).find((s) => s.props.testID === 'contact-met-place-met-w3');
  expect(met).toBeDefined();
  expect(met!.props.place).toBe('destinationGym');
  expect(met!.props.accessibilityLabel).toBe('Where you met: at the gym.');
  pressLabel(r, 'Mia Hale, close profile');
  pressLabel(r, 'Old Friend, open profile');
  const abouts = r.renderer.root.findAll((x) => x.props.accessibilityLabel === 'About them' && typeof x.props.onPress === 'function');
  if (abouts[0]?.props.accessibilityState?.expanded === false) act(() => abouts[0].props.onPress());
  const ids = r.renderer.root.findAllByType(DatePlaceStage).map((s) => s.props.testID);
  expect(ids).not.toContain('contact-met-place-old-friend');
  r.unmount();
});

it('a contact met at work shows no place: a cafe there would invent where they met', () => {
  const state = createTestGameState({
    weeksLived: 500,
    relationships: [rel({ id: 'met-w4', name: 'Sam Reed', metAt: { venue: 'work', label: 'at work', week: 21 } })],
  });
  const r = mount(state);
  pressLabel(r, 'Sam Reed, open profile');
  pressLabel(r, 'About them');
  const ids = r.renderer.root.findAllByType(DatePlaceStage).map((s) => s.props.testID);
  expect(ids).not.toContain('contact-met-place-met-w4');
  r.unmount();
});
