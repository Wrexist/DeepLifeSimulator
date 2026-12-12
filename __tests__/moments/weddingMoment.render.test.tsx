/**
 * The wedding moment (immersive Stage 8, S2 M5): `WeddingPopup` on the
 * `MilestoneSheet` frame. Presentation only - these pin what the moment READS
 * from the life (the spouse, their bond, their annual income, where they met)
 * and the two writes it has always owned (the close and the self-clear).
 */
import React, { useEffect } from 'react';
import { Animated } from 'react-native';
import fs from 'fs';
import path from 'path';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { createTestGameState } from '../helpers/createTestGameState';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import WeddingPopup, { findSpouse, weddingAccentLine, weddingStats } from '@/components/WeddingPopup';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { accent } from '@/lib/config/theme';
import { getAge, weeksInThisLife } from '@/lib/progress/lifeChapters';
import { formatMoney } from '@/utils/moneyFormatting';
import type { GameState, Relationship } from '@/contexts/game/types';

const loopMock = Animated.loop as unknown as jest.Mock;

function person(over: Partial<Relationship> = {}): Relationship {
  return {
    id: 'rel-alex',
    name: 'Alex Rivera',
    type: 'spouse',
    relationshipScore: 88,
    personality: 'kind',
    gender: 'female',
    age: 27,
    ...over,
  };
}

describe('findSpouse', () => {
  it('prefers the spouse with that name, falls back to a partner, else null', () => {
    const friend = person({ id: 'f', type: 'friend' });
    const partner = person({ id: 'p', type: 'partner' });
    const spouse = person({ id: 's', type: 'spouse' });
    expect(findSpouse([friend, partner, spouse], 'Alex Rivera')?.id).toBe('s');
    expect(findSpouse([friend, partner], 'Alex Rivera')?.id).toBe('p');
    expect(findSpouse([friend], 'Alex Rivera')).toBeNull();
    expect(findSpouse([spouse], 'Someone Else')).toBeNull();
    expect(findSpouse(undefined, 'Alex Rivera')).toBeNull();
    expect(findSpouse([spouse], undefined)).toBeNull();
  });
});

describe('weddingAccentLine', () => {
  it('reads metAt (v51): where, and how many weeks ago in this life', () => {
    const metAt = { venue: 'work', label: 'at work', week: 10 };
    expect(weddingAccentLine(metAt, 51)).toBe('You met at work, 41 weeks ago');
    expect(weddingAccentLine(metAt, 11)).toBe('You met at work, 1 week ago');
    expect(weddingAccentLine(metAt, 10)).toBe('You met at work, this week');
  });
  it('says nothing without a record (never a fabricated origin)', () => {
    expect(weddingAccentLine(undefined, 50)).toBeUndefined();
  });
});

describe('weddingStats', () => {
  it('the spouse income per YEAR (the bond is the hero number, not repeated) (income is annual, CLAUDE.md 4.8), and the age', () => {
    expect(weddingStats(person({ income: 52000 }), 29.6)).toEqual([
      { label: 'Alex earns', value: `${formatMoney(52000)}/yr` },
      { label: 'Married at', value: '29' },
    ]);
  });
  it('omits income when the spouse has none recorded', () => {
    expect(weddingStats(person(), 30).map((s) => s.label)).toEqual(['Married at']);
  });
  it('without a spouse record, only the age', () => {
    expect(weddingStats(null, 30)).toEqual([{ label: 'Married at', value: '30' }]);
  });
});

// ---------------------------------------------------------------------------
// Render, through the real provider tree.
// ---------------------------------------------------------------------------

type Patch = Partial<Pick<GameState, 'showWeddingPopup' | 'weddingPartnerName' | 'relationships' | 'weeksLived' | 'lifeStartWeek'>>;

function Seed({ patch }: { patch: Patch }) {
  const set = useSetGameState();
  useEffect(() => {
    set((prev) => ({ ...prev, ...patch }));
    // Seed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

let latest: GameState = createTestGameState();
function Probe() {
  latest = useGameSelector((s) => s);
  return null;
}

function mount(patch: Patch) {
  const r = renderWithProviders(
    <>
      <Seed patch={patch} />
      <WeddingPopup />
      <Probe />
    </>,
  );
  act(() => {});
  return r;
}

function sheetOf(root: ReactTestInstance): ReactTestInstance {
  return root.find((n) => n.props.id === 'wedding' && n.props.tone !== undefined);
}

describe('render - the wedding moment', () => {
  const base = createTestGameState();
  const start = base.lifeStartWeek ?? base.weeksLived;
  const spouse = person({ income: 52000, metAt: { venue: 'work', label: 'at work', week: 9 } });
  const married: Patch = {
    showWeddingPopup: true,
    weddingPartnerName: 'Alex Rivera',
    relationships: [spouse],
    lifeStartWeek: start,
    weeksLived: start + 50,
  };

  it('a celebrate, unqueued, once-a-life moment on the wide plinth in amber', () => {
    const { renderer, unmount } = mount(married);
    const s = sheetOf(renderer.root);
    expect(s.props.tone).toBe('celebrate');
    expect(s.props.interrupt).toBe(false);
    expect(s.props.visible).toBe(true);
    expect(s.props.asset).toBe(studioNightArt.plinthWide.base);
    expect(s.props.hue).toBe(accent.amber);
    expect(s.props.kicker).toBe('Married');
    expect(s.props.title).toBe('You married Alex Rivera');
    expect(s.props.ctaLabel).toBeUndefined(); // the frame's plain "Done"
    expect(s.props.cue).toBe('levelUp');
    expect(s.props.motes).toBe(true);
    unmount();
  });

  it('reads the life: bond settled (no invented pre-wedding value), metAt, annual income, age', () => {
    const { renderer, unmount } = mount(married);
    const s = sheetOf(renderer.root);
    expect(s.props.number).toMatchObject({ value: 88, label: 'Bond' });
    expect(s.props.number.from).toBeUndefined();
    expect(s.props.number.format(88)).toBe('88%');
    expect(s.props.accentLine).toBe(`You met at work, ${weeksInThisLife(latest) - 9} weeks ago`);
    expect(s.props.stats).toEqual([
      { label: 'Alex earns', value: `${formatMoney(52000)}/yr` },
      { label: 'Married at', value: `${Math.floor(getAge(latest))}` },
    ]);
    unmount();
  });

  it('stands the player and the spouse side by side on the plinth', () => {
    const { renderer, unmount } = mount(married);
    const ids = (id: string) =>
      renderer.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id).length;
    expect(ids('wedding-couple')).toBe(1);
    expect(ids('wedding-figure-player')).toBe(1);
    expect(ids('wedding-figure-spouse')).toBe(1);
    unmount();
  });

  it('no spouse record: a figure-less stage, no number, no metAt line, still closable', () => {
    const { renderer, unmount } = mount({ ...married, relationships: [] });
    const s = sheetOf(renderer.root);
    expect(s.props.figures).toBeUndefined();
    expect(s.props.number).toBeUndefined();
    expect(s.props.accentLine).toBeUndefined();
    expect(s.props.title).toBe('You married Alex Rivera');
    unmount();
  });

  it('Done hides the sheet at once, then clears BOTH fields in one updater after its exit', () => {
    jest.useFakeTimers();
    try {
      const { renderer, unmount } = mount(married);
      const primary = renderer.root.find(
        (n) => n.props.testID === 'wedding-moment-primary' && typeof n.props.onPress === 'function',
      );
      act(() => {
        primary.props.onPress();
        primary.props.onPress();
      });
      // The sheet animates out while still mounted (Codex review, PR 302).
      expect(sheetOf(renderer.root).props.visible).toBe(false);
      expect(latest.showWeddingPopup).toBe(true);
      act(() => {
        jest.advanceTimersByTime(MODAL_HANDOFF_MS);
      });
      expect(latest.showWeddingPopup).toBe(false);
      expect(latest.weddingPartnerName).toBeUndefined();
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('unmounted inside the exit window (death takes the screen), the flag is still cleared', () => {
    jest.useFakeTimers();
    try {
      let hide: () => void = () => undefined;
      function Host() {
        const [shown, setShown] = React.useState(true);
        hide = () => setShown(false);
        return shown ? <WeddingPopup /> : null;
      }
      const { renderer, unmount } = renderWithProviders(
        <>
          <Seed patch={married} />
          <Host />
          <Probe />
        </>,
      );
      act(() => {});
      const primary = renderer.root.find(
        (n) => n.props.testID === 'wedding-moment-primary' && typeof n.props.onPress === 'function',
      );
      act(() => primary.props.onPress());
      expect(latest.showWeddingPopup).toBe(true);
      // The death popup takes the screen: only the wedding leaves the tree.
      act(() => hide());
      expect(latest.showWeddingPopup).toBe(false);
      expect(latest.weddingPartnerName).toBeUndefined();
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('the moment adds no Animated.loop of its own', () => {
    loopMock.mockClear();
    const { unmount } = mount(married);
    // HeroStage's ambient-gated idle drift is the frame's only loop.
    expect(loopMock.mock.calls.length).toBeLessThanOrEqual(1);
    unmount();
  });
});

describe('source - the old wedding popup is gone', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'WeddingPopup.tsx'), 'utf8');
  it('no gradient, scatter, loops, raw Modal, reward bullets, caps title or hex', () => {
    expect(src).not.toMatch(/Gradient/);
    expect(src).not.toMatch(/weddingScatter|PartyPopper|Sparkles/);
    expect(src).not.toMatch(/Animated\.loop/);
    expect(src).not.toMatch(/<Modal\b/);
    expect(src).not.toMatch(/TouchableOpacity/);
    expect(src).not.toMatch(/Wedding Rewards|YOU'RE MARRIED/);
    expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
    expect(src).not.toMatch(/rgba?\(/);
    expect(src).toMatch(/<MilestoneSheet/);
  });
});
