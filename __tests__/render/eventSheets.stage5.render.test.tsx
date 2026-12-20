/**
 * Immersive Stage 5 (S1 N5 / N6): the weekly event and Life Moment sheets.
 *
 *   - the weekly event: a stage with the category object, the type as a
 *     kicker in its semantic colour, each choice row carrying its OWN effect
 *     chips (the separate "Choice Effects" block is gone), press-to-preview
 *     of the HUD rings, and the existing gates (unaffordable choice disabled);
 *   - the Life Moment: titled with the moment's own noun, the person it is
 *     about on the plinth when the life holds them, the same rows and preview.
 */
import React from 'react';
import { Image, Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import WeeklyEventModal from '@/components/WeeklyEventModal';
import LifeMomentModal from '@/components/LifeMomentModal';
import { EVENT_TONE_COLOR } from '@/lib/events/eventStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { __resetRingPreviewForTests, getRingPreview } from '@/utils/ringPreview';
import type { GameState } from '@/contexts/game/types';
import type { LifeMoment } from '@/lib/lifeMoments/types';
import { createTestGameState } from '../helpers/createTestGameState';

const mockSetGameState = jest.fn();
const mockResolveEvent = jest.fn();
const mockSaveGame = jest.fn();
let mockGameState: GameState;
const mockAvatar = jest.fn();

jest.mock('@/contexts/GameContext', () => ({
  useGameState: () => ({ gameState: mockGameState, setGameState: mockSetGameState }),
  useGameActions: () => ({ resolveEvent: mockResolveEvent, saveGame: mockSaveGame }),
}));
jest.mock('@/components/avatar/CharacterAvatar', () => (props: Record<string, unknown>) => {
  mockAvatar(props);
  return null;
});

type PendingEvent = GameState['pendingEvents'][number];

function withEvent(event: Partial<PendingEvent> & { id: string }, money = 1000): GameState {
  return createTestGameState({
    weeksLived: 20,
    stats: { money, happiness: 50 },
    pendingEvents: [{ description: 'Something happens.', ...event } as PendingEvent],
  });
}

function mount(el: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r!;
}

const textOf = (n: ReactTestInstance): string =>
  n
    .findAll((x) => x.type === Text)
    .map((t) => t.children.filter((c) => typeof c === 'string').join(''))
    .join(' | ');

/** The composite choice row (MotionPressable) by testID. */
function row(r: ReactTestRenderer, testID: string): ReactTestInstance {
  const hits = r.root.findAll((n) => n.props.testID === testID && typeof n.props.onPressIn === 'function');
  if (hits.length === 0) throw new Error(`no row ${testID}`);
  return hits[0];
}

const twoChoiceEvent = {
  id: 'friend_advice',
  description: 'Your friend needs advice about a big life decision.',
  choices: [
    { id: 'support', text: 'Support them', effects: { stats: { happiness: 5, energy: -3 } } },
    { id: 'honest', text: 'Be honest', effects: { stats: { health: -2 }, money: -20 } },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  __resetRingPreviewForTests();
});

describe('WeeklyEventModal - Stage 5 sheet', () => {
  it('is a bottom sheet with no "Choice Effects" block; each row carries its own chips', () => {
    mockGameState = withEvent(twoChoiceEvent);
    const r = mount(<WeeklyEventModal />);
    const sheet = r.root.findAll((n) => n.props.testID === 'weekly-event-sheet' && n.props.variant)[0];
    expect(sheet.props.variant).toBe('bottom');
    expect(JSON.stringify(r.toJSON())).not.toMatch(/Choice Effects/i);

    const support = textOf(row(r, 'weekly-event-choice-support'));
    const honest = textOf(row(r, 'weekly-event-choice-honest'));
    expect(support).toContain('Support them');
    expect(support).toContain('Energy -3');
    expect(support).not.toContain('-$20');
    expect(honest).toContain('Be honest');
    expect(honest).toContain('-$20');
    expect(honest).toContain('Health -2');
    expect(honest).not.toContain('Energy -3');

    // Each chip is read once: exactly one Text on screen shows it.
    const chipTexts = r.root.findAll(
      (n) => n.type === Text && n.children.some((c) => typeof c === 'string' && c.includes('Energy -3')),
    );
    expect(chipTexts).toHaveLength(1);
    // The row's label carries its chips for VoiceOver.
    expect(row(r, 'weekly-event-choice-honest').props.accessibilityLabel).toContain('-$20');
    act(() => r.unmount());
  });

  it('press in lights the touched rings; press out clears them', () => {
    mockGameState = withEvent(twoChoiceEvent);
    const r = mount(<WeeklyEventModal />);
    act(() => row(r, 'weekly-event-choice-support').props.onPressIn());
    expect(getRingPreview()).toEqual(['happiness', 'energy']);
    act(() => row(r, 'weekly-event-choice-support').props.onPressOut());
    expect(getRingPreview()).toEqual([]);
    act(() => row(r, 'weekly-event-choice-honest').props.onPressIn());
    expect(getRingPreview()).toEqual(['health']);
    act(() => r.unmount());
  });

  it('choosing clears the preview, and so does unmount', () => {
    mockGameState = withEvent(twoChoiceEvent);
    const r = mount(<WeeklyEventModal />);
    act(() => row(r, 'weekly-event-choice-support').props.onPressIn());
    act(() => row(r, 'weekly-event-choice-support').props.onPress());
    expect(mockResolveEvent).toHaveBeenCalledWith('friend_advice', 'support');
    expect(getRingPreview()).toEqual([]);

    act(() => row(r, 'weekly-event-choice-honest').props.onPressIn());
    expect(getRingPreview()).toEqual(['health']);
    act(() => r.unmount());
    expect(getRingPreview()).toEqual([]);
  });

  it.each([
    ['good', 'Good News', { id: 'surprise_windfall', choices: [{ id: 'a', text: 'Take it', effects: { money: 100 } }] }],
    ['warning', 'Heads Up', twoChoiceEvent],
    ['bad', 'Bad News', { id: 'medical_emergency', choices: [{ id: 'a', text: 'Go', effects: { money: -10 } }] }],
    ['bad', 'Economic Event', { id: 'market_crash', choices: [{ id: 'a', text: 'Hold', effects: {} }] }],
  ] as const)('the %s kicker reads "%s" in its semantic colour', (tone, label, event) => {
    mockGameState = withEvent(event as Partial<PendingEvent> & { id: string });
    const r = mount(<WeeklyEventModal />);
    const k = r.root.findAll((n) => n.type === Text && n.props.testID === 'weekly-event-kicker')[0];
    expect(k.props.children).toBe(label);
    const style = Object.assign({}, ...[k.props.style].flat(Infinity).filter(Boolean));
    expect(style.color).toBe(EVENT_TONE_COLOR[tone].kicker);
    act(() => r.unmount());
  });

  it('stages the event category object', () => {
    mockGameState = withEvent({ id: 'medical_emergency', choices: [{ id: 'a', text: 'Go', effects: {} }] });
    const r = mount(<WeeklyEventModal />);
    const art = r.root.findAll((n) => n.type === Image && n.props.testID === 'weekly-event-stage-art')[0];
    expect(art.props.source).toBe(studioNightArt.pillBottle.base);
    act(() => r.unmount());
  });

  it('an unaffordable choice is still disabled and says what it needs', () => {
    mockGameState = withEvent(
      {
        id: 'unexpected_bill',
        choices: [
          { id: 'pay', text: 'Pay in full', effects: { money: -5000 } },
          { id: 'skip', text: 'Ignore it', effects: { stats: { happiness: -5 } } },
        ],
      },
      100,
    );
    const r = mount(<WeeklyEventModal />);
    const pay = row(r, 'weekly-event-choice-pay');
    expect(pay.props.disabled).toBe(true);
    expect(pay.props.accessibilityLabel).toContain('Need $5,000');
    expect(row(r, 'weekly-event-choice-skip').props.disabled).toBe(false);
    act(() => r.unmount());
  });

  it('a malformed event still auto-dismisses and renders nothing', () => {
    mockGameState = withEvent({ id: 'broken', choices: [] });
    const r = mount(<WeeklyEventModal />);
    expect(r.toJSON()).toBeNull();
    expect(mockSetGameState).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });
});

describe('LifeMomentModal - Stage 5 sheet', () => {
  const partnerMoment: LifeMoment = {
    id: 'life_moment_x_1',
    situation: 'Your partner asks you to back up a small white lie to their family tonight.',
    category: 'social',
    createdAt: 0,
    choices: [
      { id: 'cover', text: 'Cover for them', quickEffect: [{ stat: 'happiness', amount: 4, label: '+4 Happiness' }] },
      { id: 'honest', text: 'Stay honest', quickEffect: [{ stat: 'money', amount: -10, label: '-$10' }] },
    ],
  };

  function withMoment(m: LifeMoment, extra: Partial<GameState> = {}): GameState {
    const base = createTestGameState({ stats: { money: 1000, happiness: 50 } });
    return {
      ...base,
      ...extra,
      lifeMoments: { ...(base.lifeMoments || {}), pendingMoment: m } as GameState['lifeMoments'],
    };
  }

  const partner = (base: GameState) =>
    [{ ...(base.relationships?.[0] ?? {}), id: 'p1', name: 'Alex', type: 'partner', gender: 'female', age: 31 }] as GameState['relationships'];

  it('titles the moment from its data and stands the partner as a bust, no plinth', () => {
    const base = createTestGameState();
    mockGameState = withMoment(partnerMoment, { relationships: partner(base) });
    const r = mount(<LifeMomentModal />);
    const title = r.root.findAll((n) => n.type === Text && n.props.testID === 'life-moment-title')[0];
    expect(title.props.children).toBe('Alex asks a favour');
    expect(JSON.stringify(r.toJSON())).not.toContain('"Life Moment"');
    expect(r.root.findAll((n) => n.props.testID === 'life-moment-avatar').length).toBeGreaterThan(0);
    expect(mockAvatar).toHaveBeenCalledWith(expect.objectContaining({ seed: 'p1', sex: 'female', age: 31 }));
    // No object art under the person: the stage holds only the bust.
    expect(r.root.findAll((n) => n.type === Image && n.props.testID === 'life-moment-stage-art')).toHaveLength(0);
    const sheet = r.root.findAll((n) => n.props.testID === 'life-moment-sheet' && n.props.variant)[0];
    expect(sheet.props.variant).toBe('bottom');
    act(() => r.unmount());
  });

  it('without a person, the category object and no avatar', () => {
    mockGameState = withMoment(partnerMoment, { relationships: [] });
    const r = mount(<LifeMomentModal />);
    expect(r.root.findAll((n) => n.props.testID === 'life-moment-avatar')).toHaveLength(0);
    expect(mockAvatar).not.toHaveBeenCalled();
    const title = r.root.findAll((n) => n.type === Text && n.props.testID === 'life-moment-title')[0];
    expect(title.props.children).toBe('A favour for your partner');
    const art = r.root.findAll((n) => n.type === Image && n.props.testID === 'life-moment-stage-art')[0];
    expect(art.props.source).toBe(studioNightArt.phone.base);
    act(() => r.unmount());
  });

  it('a moment with no headline keeps the old title', () => {
    mockGameState = withMoment({ ...partnerMoment, situation: 'Something unheard of.' });
    const r = mount(<LifeMomentModal />);
    const title = r.root.findAll((n) => n.type === Text && n.props.testID === 'life-moment-title')[0];
    expect(title.props.children).toBe('Life Moment');
    act(() => r.unmount());
  });

  it('press-to-preview: in lights, out clears, choose clears, unmount clears', () => {
    mockGameState = withMoment(partnerMoment);
    const r = mount(<LifeMomentModal />);
    act(() => row(r, 'life-moment-choice-cover').props.onPressIn());
    expect(getRingPreview()).toEqual(['happiness']);
    act(() => row(r, 'life-moment-choice-cover').props.onPressOut());
    expect(getRingPreview()).toEqual([]);
    // Money touches no ring.
    act(() => row(r, 'life-moment-choice-honest').props.onPressIn());
    expect(getRingPreview()).toEqual([]);

    act(() => row(r, 'life-moment-choice-cover').props.onPressIn());
    act(() => row(r, 'life-moment-choice-cover').props.onPress());
    expect(mockSetGameState).toHaveBeenCalledTimes(1);
    expect(getRingPreview()).toEqual([]);

    act(() => row(r, 'life-moment-choice-cover').props.onPressIn());
    act(() => r.unmount());
    expect(getRingPreview()).toEqual([]);
  });

  it('each choice row carries its own chips; an unaffordable one is disabled', () => {
    mockGameState = withMoment({
      ...partnerMoment,
      choices: [
        { id: 'big', text: 'Go all in', quickEffect: [{ stat: 'money', amount: -5000, label: '-$5,000' }] },
        { id: 'small', text: 'Pass', quickEffect: [{ stat: 'happiness', amount: -5, label: '-5 Happiness' }] },
      ],
    });
    const r = mount(<LifeMomentModal />);
    const big = row(r, 'life-moment-choice-big');
    expect(big.props.disabled).toBe(true);
    expect(textOf(big)).toContain('Need $5,000');
    expect(textOf(row(r, 'life-moment-choice-small'))).toContain('Pass');
    act(() => r.unmount());
  });
});
