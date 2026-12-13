/**
 * Family as a place (immersive Stage 6, S2 §2 L3 "Target: the family
 * portrait"): FamilyTab renders the portrait stage, a caption above it, ONE
 * tier-1 family action and one plain row per person, embedded in the Life tab
 * or in its own modal.
 */
import { getTabBarSafePadding } from '@/utils/scaling';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert, Animated, LayoutAnimation } from 'react-native';
import { useRouter } from 'expo-router';

import { createTestGameState } from '../helpers/createTestGameState';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { householdPartnerIncome } from '@/contexts/game/actions/weekly/applyIncome';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { LIFE_CHAPTERS } from '@/lib/progress/lifeChapters';
import { formatMoney } from '@/utils/moneyFormatting';

const mockSaveGame = jest.fn();
const mockMoveInTogether = jest.fn();
const mockHaveChild = jest.fn();
let mockGameState: GameState;
let mockReduced = false;

const mockSetGameState = jest.fn((updater: GameState | ((prev: GameState) => GameState)) => {
  mockGameState = typeof updater === 'function' ? updater(mockGameState) : updater;
});

jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({
    gameState: mockGameState,
    setGameState: mockSetGameState,
    saveGame: mockSaveGame,
    moveInTogether: mockMoveInTogether,
    haveChild: mockHaveChild,
  }),
}));
// The nested host needs the real GameProvider; nothing here is about it.
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FamilyTab = require('@/components/FamilyTab').default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Button = require('@/components/ui/Button').default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Glow = require('@/components/stage/Glow').default;

const SPOUSE: Relationship = {
  id: 'spouse_alex',
  name: 'Alex Rivera',
  type: 'spouse',
  relationshipScore: 88,
  personality: 'supportive',
  income: 60000,
  gender: 'female',
  age: 22,
} as Relationship;

const child = (id: string, name: string, age: number): ChildInfo =>
  ({ id, name, age, gender: 'male', happiness: 50, relationshipScore: 80 }) as ChildInfo;

function familyState(over: Partial<GameState> = {}, spouse: Partial<Relationship> = {}): GameState {
  const base = createTestGameState();
  const s = { ...SPOUSE, ...spouse };
  return {
    ...base,
    weeksLived: 40,
    stats: { ...base.stats, money: 20000 },
    relationships: [s],
    family: {
      ...base.family,
      spouse: s,
      children: [child('kid_jordan', 'Kid Jordan', 8), child('baby_sam', 'Baby Sam', 1), child('teen_ria', 'Teen Ria', 15)],
    },
    ...over,
  };
}

function alone(over: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return {
    ...base,
    relationships: [],
    family: { ...base.family, spouse: undefined, children: [] },
    ...over,
  };
}

let renderer: TestRenderer.ReactTestRenderer;
const mount = (el: React.ReactElement) => {
  act(() => {
    renderer = TestRenderer.create(el);
  });
  return renderer;
};
const json = () => JSON.stringify(renderer.toJSON());
const byTestId = (id: string) => renderer.root.findAll((n) => n.props?.testID === id && typeof n.type === 'string');

/** The figure testIDs in tree order. */
const figureOrder = () =>
  renderer.root
    .findAll(
      (n) =>
        typeof n.type === 'string' &&
        typeof n.props?.testID === 'string' &&
        n.props.testID.startsWith('family-figure-') &&
        !n.props.testID.startsWith('family-figure-press-'),
    )
    .map((n) => n.props.testID as string)
    .filter((id, i, all) => all.indexOf(id) === i);

beforeEach(() => {
  jest.clearAllMocks();
  mockReduced = false;
  mockGameState = familyState();
});

afterEach(() => {
  act(() => renderer?.unmount());
});

describe('embedded in the Life tab', () => {
  it('has no close button, no modal header and the same content', () => {
    mount(<FamilyTab embedded />);
    const closes = renderer.root.findAll((n) => n.props?.accessibilityLabel === 'Close');
    expect(closes).toHaveLength(0);
    expect(json()).not.toContain('"Family"');
    // The content is all there.
    expect(byTestId('family-stage').length).toBe(1);
    expect(byTestId('family-lead-card').length).toBe(1);
  });

  it('the embedded list clears the floating tab bar (review S1)', () => {
    mount(<FamilyTab embedded />);
    const scroll = renderer.root.findAll((n) => n.props?.contentContainerStyle !== undefined)[0];
    const flat = Object.assign({}, ...([scroll.props.contentContainerStyle] as unknown[]).flat(3).filter(Boolean) as object[]);
    expect(flat.paddingBottom).toBe(getTabBarSafePadding(0));
  });

  it('the modal mode keeps its header and close', () => {
    const onClose = jest.fn();
    mount(<FamilyTab onClose={onClose} />);
    expect(json()).toContain('"Family"');
    const close = renderer.root.find(
      (n) => n.props?.accessibilityLabel === 'Close' && typeof n.props?.onPress === 'function',
    );
    act(() => close.props.onPress());
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the portrait stage', () => {
  it('stands the player, then the spouse, then the children oldest first', () => {
    mount(<FamilyTab embedded />);
    expect(figureOrder()).toEqual([
      'family-figure-player',
      'family-figure-spouse_alex',
      'family-figure-teen_ria',
      'family-figure-kid_jordan',
      'family-figure-baby_sam',
    ]);
  });

  it('a younger child stands smaller', () => {
    mount(<FamilyTab embedded />);
    const width = (id: string) => {
      const node = renderer.root.find((n) => typeof n.type === 'string' && n.props?.testID === id);
      return Object.assign({}, ...[node.props.style].flat(3).filter(Boolean)).width as number;
    };
    expect(width('family-figure-baby_sam')).toBeLessThan(width('family-figure-kid_jordan'));
    expect(width('family-figure-kid_jordan')).toBeLessThan(width('family-figure-teen_ria'));
  });

  it('the lamp glows warm (ambient) with a close bond', () => {
    mount(<FamilyTab embedded />);
    const lamp = renderer.root.findAllByType(Glow).find((g) => g.props.testID === 'family-stage-lamp');
    expect(lamp?.props.intensity).toBe('ambient');
    expect(json()).toContain('The lamp is lit');
  });

  it('the lamp is low when nobody is close', () => {
    mockGameState = familyState({}, { relationshipScore: 40 });
    mount(<FamilyTab embedded />);
    const lamp = renderer.root.findAllByType(Glow).find((g) => g.props.testID === 'family-stage-lamp');
    expect(lamp?.props.intensity).toBe('quiet');
  });

  it('tapping a child figure opens that child', () => {
    mount(<FamilyTab embedded />);
    const figure = renderer.root.find(
      (n) => n.props?.testID === 'family-figure-press-kid_jordan' && typeof n.props?.onPress === 'function',
    );
    act(() => figure.props.onPress());
    // The existing child sheet, now open on that child.
    const modal = renderer.root.find((n) => n.props?.animationType === 'slide' && n.props?.transparent === true);
    expect(modal.props.visible).toBe(true);
    expect(modal.findAll((n) => n.props?.children === 'Kid Jordan').length).toBeGreaterThan(0);
  });
});

describe('the child sheet (WLP-5)', () => {
  const openSheet = (id: string) => {
    const figure = renderer.root.find(
      (n) => n.props?.testID === `family-figure-press-${id}` && typeof n.props?.onPress === 'function',
    );
    act(() => figure.props.onPress());
    return renderer.root.find((n) => n.props?.animationType === 'slide' && n.props?.transparent === true);
  };
  const texts = (node: TestRenderer.ReactTestInstance) =>
    node.findAll((n) => typeof n.props?.children === 'string').map((n) => n.props.children as string);

  it('an adult child reads "High school", never the stored enum "highSchool"', () => {
    const base = familyState();
    const adult = { ...child('kid_jordan', 'Kid Jordan', 20), educationLevel: 'highSchool' } as ChildInfo;
    mockGameState = { ...base, family: { ...base.family, children: [adult] } };
    mount(<FamilyTab embedded />);
    const sheet = texts(openSheet('kid_jordan'));
    expect(sheet).toContain('High school');
    expect(sheet).not.toContain('highSchool');
  });

  it('a school-age minor reads "In school", not "None"', () => {
    const base = familyState();
    const kid = { ...child('kid_jordan', 'Kid Jordan', 8), educationLevel: 'highSchool' } as ChildInfo;
    mockGameState = { ...base, family: { ...base.family, children: [kid] } };
    mount(<FamilyTab embedded />);
    const sheet = texts(openSheet('kid_jordan'));
    expect(sheet).toContain('In school');
    expect(sheet).not.toContain('None');
  });
});

describe('the caption', () => {
  it('is household mood as the one number, with bond, children and ANNUAL income', () => {
    mount(<FamilyTab embedded />);
    const text = json();
    expect(text).toContain('Household mood');
    const annual = householdPartnerIncome(mockGameState.relationships) * WEEKS_PER_YEAR;
    expect(annual).toBeGreaterThan(0);
    expect(text).toContain(formatMoney(annual));
    // Named as what it is: the partner's contribution, not household income
    // (acceptance §4: "$364/yr household income" beside "$1,500/yr").
    expect(text).toContain(' · partner contributes ');
    expect(text).not.toContain('household income');
    // One unit for one household: no weekly figure anywhere on the screen.
    expect(text).not.toMatch(/\/wk|per week|Income\/wk/);
  });
});

describe('child rows', () => {
  it('the mood and bond line may wrap, so the bond is never cut to "bond 8…"', () => {
    mount(<FamilyTab embedded />);
    const lines = renderer.root.findAll(
      (n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('family-child-line-') && typeof n.type === 'string',
    );
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      expect(l.props.numberOfLines).toBe(2);
      expect(String(l.props.children)).toMatch(/bond \d+%$/);
    }
  });
});

describe('the one family action', () => {
  it('is ONE primary button, and it calls the existing handler', () => {
    mount(<FamilyTab embedded />);
    const primaries = renderer.root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    expect(primaries[0].props.label).toBe('Try for a baby');

    mockHaveChild.mockReturnValue({
      success: true,
      title: 'Baby on the way',
      message: 'You and Alex Rivera are expecting a girl. She is due in about 10 weeks.',
    });
    act(() => primaries[0].props.onPress());
    // The existing handleHaveChild confirm, then the existing action.
    const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Have a child?');
    // TXT-5: one casing for the action, on the card and in the confirm.
    expect(buttons[1].text).toBe('Try for a baby');
    act(() => buttons[1].onPress());
    expect(mockHaveChild).toHaveBeenCalledWith('spouse_alex');
    expect(mockSaveGame).toHaveBeenCalled();
    // WLP-7: the outcome is shown by the screen, through the game's alert
    // (which falls back to Alert.alert with no host mounted, as here).
    const [doneTitle, doneMessage] = (Alert.alert as jest.Mock).mock.calls[1];
    expect(doneTitle).toBe('Baby on the way');
    expect(doneMessage).toContain('due in about 10 weeks');
  });

  it('a refused attempt is explained in the game alert and saves nothing (WLP-7)', () => {
    mount(<FamilyTab embedded />);
    const primaries = renderer.root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    mockHaveChild.mockReturnValue({ success: false, title: 'Family planning', message: 'Keep at least $5,000 in cash.' });
    act(() => primaries[0].props.onPress());
    const [, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    act(() => buttons[1].onPress());
    expect(mockSaveGame).not.toHaveBeenCalled();
    const [title, message] = (Alert.alert as jest.Mock).mock.calls[1];
    expect(title).toBe('Family planning');
    expect(message).toBe('Keep at least $5,000 in cash.');
  });

  it('a partner leads with the available step; the rest stay reachable as plain rows', () => {
    const base = createTestGameState();
    const partner = { ...SPOUSE, id: 'p1', type: 'partner', relationshipScore: 65, livingTogether: false } as Relationship;
    mockGameState = { ...base, relationships: [partner], family: { ...base.family, spouse: undefined, children: [] } };
    mount(<FamilyTab embedded />);
    const primaries = renderer.root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    expect(primaries[0].props.label).toBe('Propose');
    // Move in (available) and the locked baby stay on screen, with the reason.
    const text = json();
    expect(text).toContain('Move in together');
    expect(text).toContain('Move in together or get engaged first');
  });

  it('the old full-width blue spouse row is gone', () => {
    mount(<FamilyTab embedded />);
    const rows = renderer.root.findAll(
      (n) => n.props?.accessibilityLabel === 'Try for a baby' && n.props?.accessibilityRole === 'button' && typeof n.type === 'string',
    );
    // Only the Button's own pressable, no second ActionRow with the same action.
    expect(rows.length).toBeLessThanOrEqual(1);
  });
});

describe('the empty state', () => {
  it('stands the player beside a dashed silhouette, with the meet-someone action', () => {
    mockGameState = alone({
      completedChapters: [LIFE_CHAPTERS[0].id],
      items: createTestGameState().items.map((i) => (i.id === 'smartphone' ? { ...i, owned: true } : i)),
    });
    const push = jest.fn();
    (useRouter as jest.Mock).mockReturnValue({ push, replace: jest.fn(), back: jest.fn() });
    mount(<FamilyTab embedded />);

    const silhouette = byTestId('family-stage-silhouette');
    expect(silhouette).toHaveLength(1);
    const style = Object.assign({}, ...[silhouette[0].props.style].flat(3).filter(Boolean));
    expect(style.borderStyle).toBe('dashed');
    expect(style.borderWidth).toBe(1);
    // All four sides, never a one-sided border (Hard Rule #7).
    expect(Object.keys(style).filter((k) => /^border(Left|Right|Top|Bottom)Width$/.test(k))).toEqual([]);

    const cta = renderer.root.findAllByType(Button).find((b) => b.props.testID === 'family-find-partner');
    expect(cta?.props.label).toBe('Meet someone in Contacts');
    act(() => cta!.props.onPress());
    expect(push).toHaveBeenCalledWith('/(tabs)/apps?app=contacts');

    // The path is a 3-step line.
    const steps = renderer.root.find((n) => n.props?.testID === 'family-path' && typeof n.type === 'string');
    expect(steps.children).toHaveLength(3);
  });
});

describe('diegetic motion', () => {
  // FamilyTab is React.memo and the mocked `useGame` is not a context, so a
  // state change alone would not re-render it here; a fresh prop stands in
  // for the context update the app delivers.
  const rerender = () => renderer.update(<FamilyTab embedded onClose={() => {}} />);
  const addChild = () => {
    mockGameState = {
      ...mockGameState,
      family: { ...mockGameState.family, children: [...(mockGameState.family?.children ?? []), child('new_kid', 'New Kid', 0)] },
    };
    act(() => rerender());
  };

  it('a newborn slides on and the row opens up for them', () => {
    mount(<FamilyTab embedded />);
    // The first render never animates.
    expect(Animated.timing).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, useNativeDriver: true, duration: 400 }));
    (Animated.timing as jest.Mock).mockClear();
    addChild();
    expect(figureOrder()).toContain('family-figure-new_kid');
    expect(LayoutAnimation.configureNext).toHaveBeenCalled();
    expect(Animated.timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, useNativeDriver: true }),
    );
  });

  it('a departed member fades off, then their slot closes', () => {
    mount(<FamilyTab embedded />);
    (Animated.timing as jest.Mock).mockClear();
    mockGameState = {
      ...mockGameState,
      family: { ...mockGameState.family, children: (mockGameState.family?.children ?? []).filter((c) => c.id !== 'baby_sam') },
    };
    act(() => rerender());
    expect(Animated.timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, useNativeDriver: true }),
    );
    // The mocked timing lands at once, so the figure is gone.
    expect(figureOrder()).not.toContain('family-figure-baby_sam');
  });

  it('Reduce Motion: arrivals and departures jump, nothing animates', () => {
    mockReduced = true;
    mount(<FamilyTab embedded />);
    (Animated.timing as jest.Mock).mockClear();
    (LayoutAnimation.configureNext as jest.Mock).mockClear();
    addChild();
    expect(figureOrder()).toContain('family-figure-new_kid');
    mockGameState = {
      ...mockGameState,
      family: { ...mockGameState.family, children: (mockGameState.family?.children ?? []).filter((c) => c.id !== 'kid_jordan') },
    };
    act(() => rerender());
    expect(figureOrder()).not.toContain('family-figure-kid_jordan');
    expect(Animated.timing).not.toHaveBeenCalled();
    expect(LayoutAnimation.configureNext).not.toHaveBeenCalled();
  });
});
