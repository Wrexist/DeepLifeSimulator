/**
 * IM4-08: the life ribbon is on the Profile tab itself, under the hall and
 * above the menu rows, and "See all N" opens the full ribbon of those N.
 */
import React, { useEffect } from 'react';
import { Image, Text } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import Progression from '@/app/(tabs)/progression';
import LifeRibbon, { RIBBON_ROWS_SHOWN } from '@/components/profile/LifeRibbon';
import LifeRibbonSheet from '@/components/profile/LifeRibbonSheet';
import Chip from '@/components/ui/Chip';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}
const host = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const textOf = (n: ReactTestInstance): string => [n.props.children].flat().join('');

const travelled = (s: GameState): GameState => ({
  ...s,
  weeksLived: 400,
  lifeStartWeek: 100,
  journal: [],
  eventLog: [],
  travel: {
    visitedDestinations: [],
    passportOwned: false,
    businessOpportunities: {},
    ...s.travel,
    travelHistory: Array.from({ length: 10 }, (_, i) => ({
      destinationId: ['paris', 'tokyo', 'bali', 'rome', 'london', 'dubai', 'sydney', 'cancun', 'iceland', 'safari'][i],
      week: 150 + i * 10,
      year: 2025,
    })),
  },
});

describe('LifeRibbon', () => {
  it('shows the newest milestones with their object and week of this life, the rest behind See all', () => {
    const onSeeAll = jest.fn();
    const state = travelled(createTestGameState());
    const view = renderWithProviders(<LifeRibbon state={state} darkMode onSeeAll={onSeeAll} />);
    const root = view.renderer.root;
    const rows = root.findAll((n) => typeof n.type === 'string' && /^profile-ribbon-/.test(String(n.props.testID)));
    expect(rows).toHaveLength(RIBBON_ROWS_SHOWN);
    // Newest first: safari (week 240) leads.
    expect(rows[0].props.testID).toBe('profile-ribbon-trip:safari');
    const first = rows[0].findAllByType(Text).map(textOf);
    expect(first).toContain('First trip to African Safari');
    // Absolute 240 on a life that began at 100 is its 141st week.
    expect(first.some((t) => t.includes('Week 141'))).toBe(true);
    // A trip carries the suitcase bake.
    expect(rows[0].findAllByType(Image)[0].props.source).toBe(studioNightArt.suitcase.base);
    const all = root.findByType(Chip);
    expect(all.props.label).toBe('See all 10');
    act(() => all.props.onPress());
    expect(onSeeAll).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('a fresh life gets a line about what will appear, and no See all', () => {
    const state = createTestGameState({ journal: [], eventLog: [] });
    const view = renderWithProviders(<LifeRibbon state={state} darkMode onSeeAll={() => {}} />);
    expect(host(view.renderer.root, 'profile-life-ribbon-empty')).toHaveLength(1);
    expect(view.renderer.root.findAllByType(Chip)).toHaveLength(0);
    view.unmount();
  });
});

describe('Profile tab', () => {
  it('puts the ribbon under the hall and above the menu rows', () => {
    const view = renderWithProviders(<Seed mutate={travelled}><Progression /></Seed>);
    act(() => {});
    const root = view.renderer.root;
    const order = root
      .findAll((n) => typeof n.type === 'string' && ['profile-life-ribbon', 'profile-tools-group', 'profile-legacy-group'].includes(String(n.props.testID)))
      .map((n) => n.props.testID);
    expect(order[0]).toBe('profile-life-ribbon');
    expect(order).toContain('profile-tools-group');
    // "See all 10" opens the full ribbon: the same ten items, not the This
    // Life timeline (a different list, juror P2-3).
    const chip = root.findByType(LifeRibbon).findByType(Chip);
    expect(chip.props.label).toBe('See all 10');
    act(() => chip.props.onPress());
    const sheet = root.findByType(LifeRibbonSheet);
    const sheetRows = sheet.findAll((n) => typeof n.type === 'string' && /^life-ribbon-sheet-row-/.test(String(n.props.testID)));
    expect(sheetRows).toHaveLength(10);
    expect(root.findAll((n) => n.props.testID === 'life-timeline-sheet')).toHaveLength(0);
    view.unmount();
  });
});
