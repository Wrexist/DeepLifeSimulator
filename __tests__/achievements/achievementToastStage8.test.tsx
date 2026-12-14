/**
 * Immersive Stage 8 (S2 M8): the achievement toast shows the achievement's OWN
 * art, starting as its silhouette and lighting to colour over
 * `duration.reveal`; Reduce Motion shows it lit at once. Rarity is the only
 * hue (the glow behind the thumb); the eight category hues and the gradient
 * are gone. Level-ups keep a neutral glyph, and the `reward > 0` gate still
 * keeps non-achievements out.
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import AchievementToast, {
  AchievementToastCard,
  TOAST_SILHOUETTE,
  toastArtFor,
  type AchievementData,
} from '@/components/anim/AchievementToast';
import { showAchievementToast, showLevelUpToast } from '@/utils/achievementToast';
import { duration } from '@/lib/config/motion';
import { RARITY_GLOW } from '@/lib/profile/profileHall';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { haptic } from '@/utils/haptics';
import { resetCueHistory } from '@/utils/cue';

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (sel: (s: unknown) => unknown) => sel({ settings: {} }),
}));
jest.mock('@/utils/haptics', () => ({ haptic: { success: jest.fn() } }));
jest.mock('@/utils/accessibility', () => ({ announceTransient: jest.fn() }));
jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
const mockFire = jest.fn();
jest.mock('@/hooks/useCue', () => {
  const useCue = () => mockFire;
  return { __esModule: true, useCue, default: useCue };
});
// Bundled art resolves to '' under jest; give every id a real source.
jest.mock('@/lib/config/achievementArtwork', () => ({
  achievementArtwork: new Proxy(
    {},
    { get: (_t, k) => (typeof k === 'string' && k.startsWith('art_') ? { uri: `${k}.webp` } : undefined) },
  ),
}));

const reducedMock = useReducedMotion as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;

const mounted: ReactTestRenderer[] = [];
function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  mounted.push(r!);
  return r!;
}
function host(r: ReactTestRenderer, id: string): ReactTestInstance[] {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
}
function flat(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
type MockValue = { setValue: jest.Mock };
/** The veil's last target: the Animated mock holds no value, so read the last write. */
function veilTarget(r: ReactTestRenderer): number {
  const [node] = host(r, 'achievement-toast-silhouette');
  const v = flat(node.props.style).opacity as MockValue;
  const writes: { order: number; value: number }[] = [];
  v.setValue.mock.calls.forEach((c, i) =>
    writes.push({ order: v.setValue.mock.invocationCallOrder[i], value: c[0] as number }),
  );
  timingMock.mock.calls.forEach((c, i) => {
    if (c[0] === v) writes.push({ order: timingMock.mock.invocationCallOrder[i], value: (c[1] as { toValue: number }).toValue });
  });
  writes.sort((a, b) => a.order - b.order);
  return writes[writes.length - 1].value;
}

const epicData: AchievementData = { title: 'Tycoon', category: 'money', reward: 200, id: 'art_tycoon', rarity: 'epic' };
const commonData: AchievementData = { title: 'First Gig', category: 'work', reward: 10, id: 'art_first_gig', rarity: 'common' };

beforeEach(() => {
  reducedMock.mockReturnValue(false);
  timingMock.mockClear();
  mockFire.mockClear();
  (haptic.success as jest.Mock).mockClear();
  // The success haptic goes through cue() (IM1-03), whose de-dupe spans tests.
  resetCueHistory();
});
afterEach(() => {
  while (mounted.length) {
    const r = mounted.pop()!;
    act(() => r.unmount());
  }
});

describe('the thumb: silhouette to lit', () => {
  it('starts as the art silhouette and lights over duration.reveal', () => {
    const r = render(<AchievementToastCard data={commonData} />);
    const [art] = host(r, 'achievement-toast-art');
    expect(art.props.source).toEqual({ uri: 'art_first_gig.webp' });
    const [veil] = host(r, 'achievement-toast-silhouette');
    expect(veil.props.source).toEqual({ uri: 'art_first_gig.webp' });
    expect(flat(veil.props.style).tintColor).toBe(TOAST_SILHOUETTE);
    const timing = timingMock.mock.calls.find((c) => c[0] === flat(veil.props.style).opacity);
    expect(timing).toBeDefined();
    expect((timing![1] as { duration: number }).duration).toBe(duration.reveal);
    expect(veilTarget(r)).toBe(0);
  });

  it('Reduce Motion: lit at once, no fade', () => {
    reducedMock.mockReturnValue(true);
    const r = render(<AchievementToastCard data={commonData} />);
    const [veil] = host(r, 'achievement-toast-silhouette');
    expect(timingMock.mock.calls.some((c) => c[0] === flat(veil.props.style).opacity)).toBe(false);
    expect(veilTarget(r)).toBe(0);
  });

  it('rarity is the only hue: the glow behind the thumb', () => {
    const r = render(<AchievementToastCard data={epicData} />);
    const glow = r.root.find((n) => n.props.testID === 'achievement-toast-glow' && n.props.hue !== undefined);
    expect(glow.props.hue).toBe(RARITY_GLOW.epic);
    const json = JSON.stringify(r.toJSON());
    for (const hex of ['#8B5CF6', '#10B981', '#F59E0B', '#3B82F6', '#EC4899', '#EF4444', '#06B6D4', '#6366F1']) {
      expect(json).not.toContain(hex);
    }
    expect(r.root.findAll((n) => typeof n.type === 'function' && /Gradient/.test(n.type.name ?? ''))).toHaveLength(0);
  });

  it('uses the passed art over the catalogue lookup', () => {
    expect(toastArtFor({ ...commonData, art: { uri: 'icon.png' } })).toEqual({ uri: 'icon.png' });
    expect(toastArtFor({ ...commonData, kind: 'levelup' })).toBeUndefined();
  });
});

describe('feedback', () => {
  it('common: one success haptic from the toast (the claim handler no longer fires one), no levelUp cue', () => {
    render(<AchievementToastCard data={commonData} />);
    expect(haptic.success).toHaveBeenCalledTimes(1);
    expect(mockFire).not.toHaveBeenCalled();
  });

  it('a level-up (no claim behind it) gets the success haptic', () => {
    render(<AchievementToastCard data={{ ...commonData, kind: 'levelup', reward: 0 }} />);
    expect(haptic.success).toHaveBeenCalledTimes(1);
    expect(mockFire).not.toHaveBeenCalled();
  });

  it("epic: cue('levelUp') instead of the bare haptic", () => {
    render(<AchievementToastCard data={epicData} />);
    expect(mockFire).toHaveBeenCalledWith('levelUp');
    expect(haptic.success).not.toHaveBeenCalled();
  });
});

describe('the root toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a level-up still shows, with a neutral glyph and no art', () => {
    const r = render(<AchievementToast />);
    act(() => showLevelUpToast('Pickpocketing', 'Pickpocketing reached level 4'));
    const json = JSON.stringify(r.toJSON());
    expect(json).toContain('Level up');
    expect(json).toContain('Pickpocketing reached level 4');
    expect(host(r, 'achievement-toast-silhouette')).toHaveLength(0);
    expect(r.root.findAll((n) => n.props.testID === 'achievement-toast-glyph').length).toBeGreaterThan(0);
  });

  it('the gate still blocks reward 0', () => {
    const r = render(<AchievementToast />);
    act(() => showAchievementToast('Tip: save money', 'general', 0));
    expect(r.toJSON()).toBeNull();
  });

  it('an achievement with an id shows its art and "+N gems"', () => {
    const r = render(<AchievementToast />);
    act(() => showAchievementToast('First Gig', 'work', 10, { id: 'art_first_gig', rarity: 'common' }));
    expect(JSON.stringify(r.toJSON())).toMatch(/"\+",\s*"10",\s*" gems"/);
    expect(host(r, 'achievement-toast-silhouette')).toHaveLength(1);
    act(() => {
      jest.advanceTimersByTime(3400);
    });
    expect(r.toJSON()).toBeNull();
  });
});
