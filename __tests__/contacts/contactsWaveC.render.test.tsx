/**
 * Stage 7 wave C, Contacts (audit/S3.md §A2, CLAUDE.md §4.7). Presentation
 * only: the catch-up still goes through the unchanged `recordInteraction`,
 * asserted on state.
 *
 *   - the hero is "Closest to you": the top three bonds on the plinth, the
 *     closest centred and larger, captioned "N close" where N is
 *     `closeCircle(state).length` from lib/social/closeness.ts;
 *   - no people: the empty plinth (`EmptyStage`);
 *   - rows carry a small bond ring: brand by default, `dangerText` for
 *     estranged, amber only when contact is overdue; the word is the ladder's;
 *   - summary numbers are white (no tint);
 *   - three segments (Personal / Network / Favors); the old Attention content
 *     leads Personal, its count rides as the Personal badge;
 *   - no mugs SceneCard;
 *   - the catch-up: a white "+N" chip, a light-haptic cue, and a rung crossing
 *     breathes that person's glow on the stage once.
 */
import React, { useEffect } from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Relationship } from '@/contexts/game/types';
import { accent, getThemeColors } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import { BOND, closeCircle } from '@/lib/social/closeness';
import { DEFAULT_ATTENTION_STALE_WEEKS } from '@/lib/contacts/aggregator';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import SceneCard from '@/components/ui/SceneCard';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import BondRing from '@/components/contacts/BondRing';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { bondRingColor, crossedUp, stageLineup } from '@/components/contacts/bondPresentation';
import ContactsApp from '@/components/mobile/ContactsApp';
import { cue } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));
jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn(() => ({ duration: 0 })) };
});

const HUE = appStageHue('contacts');
const WEEK = 400;

let getState: () => GameState;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <ContactsApp onBack={() => {}} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const rel = (over: Partial<Relationship> & { id: string }): Relationship => ({
  name: over.id,
  type: 'friend',
  relationshipScore: 50,
  personality: 'friendly',
  gender: 'female',
  age: 30,
  lastInteractionWeek: WEEK,
  ...over,
});

const withPeople = (relationships: Relationship[]) =>
  createTestGameState({ relationships, weeksLived: WEEK });

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);
const isText = (n: ReactTestInstance): boolean => (n.type as unknown) === 'Text';
const textOf = (node: ReactTestInstance): string =>
  node.findAll((n) => isText(n))
    .map((n) => n.props.children)
    .flat(Infinity)
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
const ringFor = (root: ReactTestInstance, id: string) => root.findAllByType(BondRing).find((r) => r.props.testID === `contact-ring-${id}`)!;
const stageOf = (root: ReactTestInstance) => root.findAllByType(AppStage).find((s) => s.props.testID === 'contacts-stage');

beforeEach(() => {
  (cue as jest.Mock).mockClear();
});

describe('the stage: "Closest to you"', () => {
  const people = [
    rel({ id: 'ana', relationshipScore: 92 }),
    rel({ id: 'ben', relationshipScore: 81 }),
    rel({ id: 'cai', relationshipScore: 64 }),
    rel({ id: 'dee', relationshipScore: 40 }),
  ];

  it('stands the same people the caption counts: children stay off the plinth', () => {
    const state = withPeople([
      rel({ id: 'kid', type: 'child', relationshipScore: 95 }),
      rel({ id: 'ana', relationshipScore: 70 }),
    ]);
    const { root, unmount } = mount(state);
    const onStage = root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('contacts-stage-person-') && (n.type as unknown) === 'View')
      .map((n) => String(n.props.testID).replace('contacts-stage-person-', ''));
    expect(onStage).toEqual(['ana']);
    expect(stageOf(root)!.props.number.value).toBe(closeCircle(state).length);
    unmount();
  });

  it('stands the top three bonds on the plinth, the closest centred and larger', () => {
    const state = withPeople(people);
    const { root, unmount } = mount(state);
    const stage = stageOf(root)!;
    expect(stage).toBeTruthy();
    expect(stage.props.source).toBe(studioNightArt.plinth.base);
    expect(stage.props.hue).toBe(HUE);
    const order = root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('contacts-stage-person-') && (n.type as unknown) === 'View')
      .map((n) => String(n.props.testID).replace('contacts-stage-person-', ''));
    // Second, first, third: the closest in the middle; the fourth is not on stage.
    expect(order).toEqual(['ben', 'ana', 'cai']);
    const faceSize = (id: string) =>
      flatten(byTestID(root, `contacts-stage-person-${id}`)[0].children
        .filter((c): c is ReactTestInstance => typeof c !== 'string')
        .find((c) => flatten(c.props.style).width !== undefined)?.props.style).width as number;
    expect(faceSize('ana')).toBeGreaterThan(faceSize('ben'));
    unmount();
  });

  it('captions the stage with the close-or-better count from closeness.ts', () => {
    const state = withPeople(people);
    const expected = closeCircle(state).length;
    expect(expected).toBe(3); // 92, 81, 64 are at or above BOND.close; the parents are not in this state.
    const { root, unmount } = mount(state);
    const number = stageOf(root)!.props.number;
    expect(number.value).toBe(expected);
    expect(number.format(expected)).toBe('3 close');
    expect(number.label).toBe('Closest to you');
    unmount();
  });

  it('shows the empty plinth when there is nobody', () => {
    const { root, unmount } = mount(withPeople([]));
    const empty = root.findAllByType(EmptyStage);
    expect(empty).toHaveLength(1);
    expect(empty[0].props.line).toBe('Your people will stand here');
    expect(empty[0].props.hue).toBe(HUE);
    expect(stageOf(root)).toBeUndefined();
    unmount();
  });

  it('has no mugs SceneCard any more', () => {
    const { root, unmount } = mount(withPeople(people));
    expect(root.findAllByType(SceneCard)).toHaveLength(0);
    unmount();
    const src = readFileSync(resolve(__dirname, '../../components/mobile/ContactsApp.tsx'), 'utf8');
    expect(src).not.toMatch(/import SceneCard|<SceneCard/);
    expect(src).not.toContain('contacts-modern');
  });
});

describe('rows: the bond as a small ring', () => {
  it('brand by default, dangerText when estranged, amber only when overdue', () => {
    const state = withPeople([
      rel({ id: 'warm', relationshipScore: 70 }),
      rel({ id: 'gone', relationshipScore: BOND.estranged - 5 }),
      rel({ id: 'late', relationshipScore: 70, lastInteractionWeek: WEEK - DEFAULT_ATTENTION_STALE_WEEKS }),
    ]);
    const { root, unmount } = mount(state);
    expect(ringFor(root, 'warm').props.color).toBe(accent.brand);
    expect(ringFor(root, 'warm').props.word).toBe('close');
    expect(ringFor(root, 'gone').props.color).toBe(accent.dangerText);
    expect(ringFor(root, 'gone').props.word).toBe('estranged');
    expect(ringFor(root, 'gone').props.wordColor).toBe(accent.dangerText);
    expect(ringFor(root, 'late').props.color).toBe(accent.warning);
    // The ladder is not a traffic light: no green, no gold, anywhere on a ring.
    for (const ring of root.findAllByType(BondRing)) {
      expect([accent.success, accent.gold]).not.toContain(ring.props.color);
    }
    unmount();
  });

  it('pure colour rule', () => {
    expect(bondRingColor(50, false)).toBe(accent.brand);
    expect(bondRingColor(95, false)).toBe(accent.brand);
    expect(bondRingColor(10, true)).toBe(accent.dangerText);
    expect(bondRingColor(50, true)).toBe(accent.warning);
    expect(crossedUp(59, 61)).toBe(true);
    expect(crossedUp(61, 64)).toBe(false);
    expect(stageLineup([{ strength: 1 }, { strength: 3 }, { strength: 2 }]).map((c) => c.strength)).toEqual([2, 3, 1]);
  });

  it('a row tap opens the profile (the old chevron toggle)', () => {
    const { root, unmount } = mount(withPeople([rel({ id: 'warm', relationshipScore: 70 })]));
    const row = root.findAll((n) => n.props.accessibilityLabel === 'warm, open profile' && typeof n.props.onPress === 'function')[0];
    expect(row).toBeTruthy();
    press(row);
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Call with warm').length).toBeGreaterThan(0);
    unmount();
  });

  it('keeps the summary numbers white', () => {
    const { root, unmount } = mount(withPeople([rel({ id: 'a', relationshipScore: 85 }), rel({ id: 'b', relationshipScore: 40 })]));
    const strips = root.findAllByType(StatStrip);
    expect(strips.length).toBeGreaterThan(0);
    for (const item of strips[0].props.items) expect(item.tint).toBeUndefined();
    expect(strips[0].props.items.map((i: { label: string }) => i.label)).toEqual(['People', 'Avg bond']);
    unmount();
  });
});

describe('three segments, nothing lost', () => {
  it('Personal / Network / Favors, with the attention count on Personal and its cards on top', () => {
    const state = withPeople([
      rel({ id: 'fine', relationshipScore: 70 }),
      rel({ id: 'cold', relationshipScore: 30, lastInteractionWeek: WEEK - 12 }),
    ]);
    const { root, unmount } = mount(state);
    const seg = root.findAllByType(SegmentedControl)[0];
    expect(seg.props.segments.map((s: { key: string }) => s.key)).toEqual(['personal', 'network', 'favors']);
    expect(seg.props.segments[0].label).toBe('Personal 1');
    expect(seg.props.activeColor).toBe(HUE);
    const section = byTestID(root, 'contacts-needs-attention');
    expect(section).toHaveLength(1);
    expect(textOf(section[0])).toContain('Needs attention · 1');
    expect(byTestID(root, 'contact-triage-cold').length).toBeGreaterThan(0);
    expect(root.findAll((n) => n.props.accessibilityLabel === 'Call cold to reconnect' && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
    unmount();
  });
});

describe('the catch-up moment', () => {
  it('a call lands a white "+N" chip and a light-haptic cue', () => {
    const state = withPeople([rel({ id: 'cold', relationshipScore: 30, lastInteractionWeek: WEEK - 12 })]);
    const { root, unmount } = mount(state);
    const call = root.findAll((n) => n.props.accessibilityLabel === 'Call cold to reconnect' && typeof n.props.onPress === 'function')[0];
    press(call);
    act(() => {});
    const after = getState().relationships.find((r) => r.id === 'cold')!.relationshipScore;
    expect(after).toBeGreaterThan(30);
    const chip = byTestID(root, 'contact-delta-cold')[0];
    expect(textOf(chip)).toBe(`+${Math.round(after - 30)}`);
    const text = chip.findAll(isText)[0];
    expect(flatten(text.props.style).color).toBe(getThemeColors(!!state.settings?.darkMode).text);
    expect(cue).toHaveBeenCalledWith('confirm', expect.objectContaining({ soundEnabled: false }));
    // The row's ring sweeps from where it was.
    expect(ringFor(root, 'cold').props.from).toBe(30);
    unmount();
  });

  it('crossing a rung breathes that person on the stage once', () => {
    const state = withPeople([rel({ id: 'near', relationshipScore: BOND.close - 1, lastInteractionWeek: WEEK - 12 })]);
    const { root, unmount } = mount(state);
    // Not at risk (the bond is above the triage floor), so the call is the profile's own.
    press(root.findAll((n) => n.props.accessibilityLabel === 'near, open profile' && typeof n.props.onPress === 'function')[0]);
    press(root.findAll((n) => n.props.accessibilityLabel === 'Call with near' && typeof n.props.onPress === 'function')[0]);
    act(() => {});
    const after = getState().relationships.find((r) => r.id === 'near')!.relationshipScore;
    expect(after).toBeGreaterThanOrEqual(BOND.close);
    expect(cue).toHaveBeenCalledWith('levelUp', expect.anything());
    const person = byTestID(root, 'contacts-stage-person-near')[0];
    const glows = person.findAllByType(Glow);
    expect(glows).toHaveLength(1);
    expect(glows[0].props.intensity).toBe('active');
    expect(glows[0].props.animated).toBeUndefined(); // one breath, never the loop
    unmount();
  });
});

describe('review fixes (Stage 7C)', () => {
  it('a ring only sweeps on a catch-up: the sweep runs only when `from` is given', () => {
    const src = readFileSync(resolve(__dirname, '../../components/contacts/BondRing.tsx'), 'utf8');
    // Every non-catch-up change snaps to its target instead of animating.
    expect(src).toMatch(/if \(reduced \|\| start === target \|\| from === undefined\) \{\s*\n\s*setShown\(target\);/);
    jest.useFakeTimers();
    const base = jest.getTimerCount();
    const plain = renderWithProviders(<BondRing value={70} color={accent.brand} word="close" />);
    const afterPlain = jest.getTimerCount();
    plain.unmount();
    const sweep = renderWithProviders(<BondRing value={90} from={40} color={accent.brand} word="trusted" />);
    const afterSweep = jest.getTimerCount();
    sweep.unmount();
    jest.useRealTimers();
    // The catch-up adds one more timer (its sweep) than a plain ring does.
    expect(afterSweep - base).toBeGreaterThan(afterPlain - base);
  });

  it('the catch-up watch is disarmed after a beat when nothing changed', () => {
    const src = readFileSync(resolve(__dirname, '../../components/mobile/ContactsApp.tsx'), 'utf8');
    // The first commit after the action decides, and a no-op call is cleared.
    expect(src).toMatch(/pendingCatchUp\.current = null;\s*\n\s*if \(!now \|\| now\.strength === pending\.before\) return;/);
    expect(src).toMatch(/if \(pendingCatchUp\.current\?\.id === contactId\) pendingCatchUp\.current = null;/);
  });
});
