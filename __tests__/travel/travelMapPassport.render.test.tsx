/**
 * IM4-02: Travel gets a map, a stamp book and a pass for the last trip.
 * Presentation only: every pin, stamp and pass row is read from saved
 * travel data, and a place with no record shows no date.
 */
import React, { useEffect } from 'react';
import { Image, Text } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import TravelApp from '@/components/computer/TravelApp';
import TravelMap, { travelMapLabel, travelMapPins } from '@/components/travel/TravelMap';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent } from '@/lib/config/theme';
import { DESTINATIONS } from '@/lib/travel/destinations';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));
jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}
const render = (mutate: (s: GameState) => GameState) => {
  const view = renderWithProviders(<Seed mutate={mutate}><TravelApp onBack={() => {}} /></Seed>);
  act(() => {});
  return view;
};
const host = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const textOf = (n: ReactTestInstance): string => [n.props.children].flat().join('');
const texts = (n: ReactTestInstance) => n.findAllByType(Text).map(textOf).join('|');
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
const goTo = (root: ReactTestInstance, tab: string) =>
  act(() => { root.findByType(SegmentedControl).props.onChange(tab); });

const travelled = (s: GameState): GameState => ({
  ...s,
  weeksLived: 400,
  lifeStartWeek: 100,
  stats: { ...s.stats, money: 50_000 },
  travel: {
    ...s.travel,
    passportOwned: true,
    businessOpportunities: {},
    visitedDestinations: ['paris', 'tokyo'],
    travelHistory: [
      { destinationId: 'paris', week: 150, year: 2025 },
      { destinationId: 'tokyo', week: 300, year: 2027 },
    ],
    currentTrip: undefined,
  },
});

describe('TravelMap', () => {
  it('pins the 14 places on the map, lit only where the life has been', () => {
    const pins = travelMapPins(['paris'], 'bali');
    expect(pins).toHaveLength(DESTINATIONS.filter((d) => d.country !== 'Local').length);
    expect(pins.find((p) => p.id === 'paris')!.state).toBe('visited');
    expect(pins.find((p) => p.id === 'bali')!.state).toBe('current');
    expect(pins.find((p) => p.id === 'rome')!.state).toBe('unvisited');
    expect(travelMapLabel(pins)).toBe('World map, 14 places. visited: Paris. on a trip in Bali');
    expect(travelMapLabel(travelMapPins([]))).toBe('World map, 14 places. none visited yet');
  });

  it('draws the bake and lights a visited pin in the accent, never an unvisited one', () => {
    const view = renderWithProviders(<TravelMap testID="m" visited={['paris']} mutedColor="#777777" />);
    const root = view.renderer.root;
    const img = root.findAllByType(Image)[0];
    expect(img.props.source).toBe(studioNightArt.travelMap.base);
    const lit = host(root, 'm-pin-paris')[0];
    const litColors = lit.findAll((n) => typeof n.type === 'string').map((n) => flatten(n.props.style).backgroundColor);
    expect(litColors).toContain(accent.brand);
    const dim = host(root, 'm-pin-rome')[0];
    const dimColors = dim.findAll((n) => typeof n.type === 'string').map((n) => flatten(n.props.style).backgroundColor);
    expect(dimColors).not.toContain(accent.brand);
    // A picture, not a set of buttons; no pin takes touches.
    expect(lit.props.pointerEvents).toBe('none');
    view.unmount();
  });

  it('sits on the Destinations tab', () => {
    const view = render(travelled);
    expect(host(view.renderer.root, 'travel-map')).toHaveLength(1);
    view.unmount();
  });
});

describe('Passport: the stamp book', () => {
  it('shows every destination, inks the visited ones with their week of this life', () => {
    const view = render(travelled);
    const root = view.renderer.root;
    goTo(root, 'history');
    expect(textOf(host(root, 'travel-stamp-count')[0])).toBe(`2 of ${DESTINATIONS.length} stamped`);
    for (const d of DESTINATIONS) expect(host(root, `travel-stamp-${d.id}`)).toHaveLength(1);
    // Absolute 150 on a life that began at 100 is its 51st week.
    expect(textOf(host(root, 'travel-stamp-week-paris')[0])).toBe('Week 51');
    expect(textOf(host(root, 'travel-stamp-week-tokyo')[0])).toBe('Week 201');
    expect(textOf(host(root, 'travel-stamp-week-rome')[0]).trim()).toBe('');
    view.unmount();
  });

  it('is a book, not an empty state, for a life that never travelled', () => {
    const view = render((s) => ({ ...s, travel: { passportOwned: false, businessOpportunities: {}, ...s.travel, visitedDestinations: [], travelHistory: [], currentTrip: undefined } }));
    const root = view.renderer.root;
    goTo(root, 'history');
    expect(textOf(host(root, 'travel-stamp-count')[0])).toBe(`0 of ${DESTINATIONS.length} stamped`);
    view.unmount();
  });
});

describe('My Trip when not travelling', () => {
  it('shows the last trip as a pass with its real departure week', () => {
    const view = render(travelled);
    const root = view.renderer.root;
    goTo(root, 'trip');
    const pass = host(root, 'travel-last-pass')[0];
    expect(pass).toBeTruthy();
    const all = texts(pass);
    expect(all).toContain('Last trip');
    expect(all).toContain('Week 201');
    expect(all).toContain('Tokyo');
    view.unmount();
  });

  it('stands an empty stage when the life never left home', () => {
    const view = render((s) => ({ ...s, travel: { passportOwned: false, businessOpportunities: {}, ...s.travel, visitedDestinations: [], travelHistory: [], currentTrip: undefined } }));
    const root = view.renderer.root;
    goTo(root, 'trip');
    expect(host(root, 'travel-trip-empty')).toHaveLength(1);
    expect(host(root, 'travel-last-pass')).toHaveLength(0);
    view.unmount();
  });
});
