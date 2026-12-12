/**
 * PromotionCelebrationModal (immersive Stage 8, S2 W5 / M9): a thin wrapper
 * over `MilestoneSheet`, tone `celebrate`, not an interruption (the player
 * tapped Promote). The frame's own behaviour (timeline, latch, Reduce Motion)
 * is pinned in `momentSheets.render.test.tsx`; this file pins what the
 * promotion feeds it and that the old hand-rolled celebration is gone.
 */
import React from 'react';
import { Animated } from 'react-native';
import fs from 'fs';
import path from 'path';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import PromotionCelebrationModal, {
  promotionRaise,
  promotionStats,
} from '@/components/work/PromotionCelebrationModal';
import { accent } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MOMENT_COUNT_TICKS, momentTimeline } from '@/components/stage/MomentSheet';
import { isCelebrationOnScreen, __resetCelebrationGateForTests } from '@/utils/celebrationGate';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';
import { resetCueHistory } from '@/utils/cue';
import type { PromotionDetails } from '@/contexts/game/types';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

const reducedMock = useReducedMotion as jest.Mock;
const loopMock = Animated.loop as unknown as jest.Mock;
const mockHaptic = jest.mocked(haptic);
const mockPlaySound = jest.mocked(soundManager.playSound);
const sounds = (id: string) => mockPlaySound.mock.calls.filter(([s]) => s === id).length;

const promotion: PromotionDetails = {
  careerId: 'software',
  fromTitle: 'Mid-Level Developer',
  toTitle: 'Senior Software Engineer',
  fromSalary: 1450,
  toSalary: 2310,
  level: 3,
  topLevel: 5,
  isTopRank: false,
};

const ID = 'promotion-celebration';
const mounted: ReactTestRenderer[] = [];

function ui(props: Partial<React.ComponentProps<typeof PromotionCelebrationModal>> = {}) {
  return <PromotionCelebrationModal visible promotion={promotion} onClose={() => {}} {...props} />;
}
function render(props: Partial<React.ComponentProps<typeof PromotionCelebrationModal>> = {}) {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui(props));
  });
  if (!r) throw new Error('render failed');
  mounted.push(r);
  return r;
}
function host(r: ReactTestRenderer, id: string): ReactTestInstance {
  return r.root.find((n) => typeof n.type === 'string' && n.props.testID === id);
}
function sheet(r: ReactTestRenderer): ReactTestInstance {
  return r.root.find((n) => n.props.id === 'promotion' && n.props.tone !== undefined);
}
function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}
/** Every rendered string, joined (RN splits interpolated text into children). */
function text(r: ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (node == null || node === false) return;
    if (typeof node === 'string' || typeof node === 'number') {
      out.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const children = (node as { children?: unknown }).children;
    if (children) walk(children);
  };
  walk(r.toJSON());
  return out.join('');
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetCueHistory();
  __resetCelebrationGateForTests();
  reducedMock.mockReturnValue(false);
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('render - PromotionCelebrationModal on the moment frame', () => {
  it('feeds MilestoneSheet a celebrate, player-started moment on the briefcase', () => {
    const r = render();
    const s = sheet(r);
    expect(s.props.tone).toBe('celebrate');
    expect(s.props.interrupt).toBe(false);
    expect(s.props.asset).toBe(studioNightArt.briefcase.base);
    expect(s.props.masks).toEqual([
      { part: 'clasp', source: studioNightArt.briefcase.masks.clasp, active: true },
    ]);
    expect(s.props.hue).toBe(accent.gold);
    expect(s.props.cue).toBe('levelUp');
    expect(s.props.cueOptions).toBeUndefined();
    // Promotions repeat: motes are for once-a-life moments.
    expect(s.props.motes).toBeFalsy();
  });

  it('title is the new rung, the accent line the old one, the kicker PROMOTED', () => {
    const r = render();
    advance(5000);
    const t = text(r);
    expect(t).toContain('PROMOTED');
    expect(t).toContain('Senior Software Engineer');
    expect(t).toContain('was Mid-Level Developer');
    expect(host(r, `${ID}-title`).props.accessibilityRole).toBe('header');
  });

  it('the number is the weekly pay, counting from the old to the new with ticks', () => {
    const s = sheet(render());
    expect(s.props.number).toMatchObject({ value: 2310, from: 1450, label: 'NEW WEEKLY PAY', ticks: true });
    expect(s.props.number.format(2310)).toBe('$2,310');
  });

  it('ticks lightly across the count and fires the level-up cue once at the land', () => {
    render();
    const { landAt } = momentTimeline('celebrate');
    advance(landAt - 1);
    expect(mockHaptic.light).toHaveBeenCalledTimes(MOMENT_COUNT_TICKS);
    expect(sounds('level_up')).toBe(0);
    advance(1);
    expect(sounds('level_up')).toBe(1);
    advance(5000);
    expect(sounds('level_up')).toBe(1);
  });

  it('stats: the raise per week, the rank, the pay per year', () => {
    expect(promotionStats(promotion)).toEqual([
      { label: 'Raise', value: '+$860/wk' },
      { label: 'Rank', value: '4 of 6' },
      { label: 'Per year', value: `${formatMoney(120120)}/yr` },
    ]);
    const r = render();
    const t = text(r);
    expect(t).toContain('+$860/wk');
    expect(t).toContain('4 of 6');
    expect(t).toContain(`${formatMoney(120120)}/yr`);
  });

  it('a pay cut never reads as a negative raise', () => {
    expect(promotionRaise({ ...promotion, toSalary: 1000 })).toBe(0);
  });

  it('the top of the ladder has its own kicker', () => {
    const t = text(render({ promotion: { ...promotion, level: 5, isTopRank: true } }));
    expect(t).toContain('TOP OF THE LADDER');
    expect(t).not.toContain('PROMOTED');
    expect(t).toContain('6 of 6');
  });

  it('the primary closes once, even on a same-batch double tap', () => {
    const onClose = jest.fn();
    const r = render({ onClose });
    const primary = r.root.find(
      (n) => n.props.testID === `${ID}-primary` && typeof n.props.onPress === 'function',
    );
    act(() => {
      primary.props.onPress();
      primary.props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when hidden or without a promotion', () => {
    expect(render({ visible: false }).toJSON()).toBeNull();
    expect(render({ promotion: null }).toJSON()).toBeNull();
  });

  it('nothing loops while it is open', () => {
    render();
    advance(5000);
    // HeroStage's ambient-gated idle drift is the frame's only loop.
    expect(loopMock.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('Reduce Motion: the new pay at once, settled, and the cue still fires', () => {
    reducedMock.mockReturnValue(true);
    const r = render();
    const num = r.root.find((n) => n.props.testID === `${ID}-number` && n.props.countUp !== undefined);
    expect(num.props.value).toBe(2310);
    expect(num.props.countUp).toBe(false);
    expect(sounds('level_up')).toBe(1);
    expect(mockHaptic.light).not.toHaveBeenCalled();
    expect(loopMock).not.toHaveBeenCalled();
  });

  it('holds the review prompt back while it is on screen', () => {
    expect(isCelebrationOnScreen()).toBe(false);
    const r = render();
    expect(isCelebrationOnScreen()).toBe(true);
    act(() => r.update(ui({ visible: false, promotion: null })));
    expect(isCelebrationOnScreen()).toBe(false);
  });

  it('does not hold the review prompt back when it never showed', () => {
    render({ visible: false });
    expect(isCelebrationOnScreen()).toBe(false);
  });
});

describe('source - the old celebration is gone', () => {
  const src = fs.readFileSync(
    path.join(__dirname, '..', '..', 'components', 'work', 'PromotionCelebrationModal.tsx'),
    'utf8',
  );
  it('no gradient, rays, confetti, raw Modal, loops or hex literals', () => {
    expect(src).not.toMatch(/Gradient/);
    expect(src).not.toMatch(/ConfettiBurst/);
    expect(src).not.toMatch(/Animated\.loop/);
    expect(src).not.toMatch(/<Modal\b/);
    expect(src).not.toMatch(/TouchableOpacity/);
    expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
    expect(src).not.toMatch(/rgba?\(/);
    expect(src).toMatch(/<MilestoneSheet/);
  });
});
