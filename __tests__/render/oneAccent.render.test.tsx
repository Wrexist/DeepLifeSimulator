/**
 * One accent app-wide (swarm pass 2: VIS2-7, 8, 9, 10, 11, 34).
 *
 * The owner's bar is Apple/Linear: ONE brand accent for primary actions, and
 * green/amber/red only where they mean success/warning/danger. Each block
 * below pins one surface that used to bring its own colour.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import GradientButton, { GRADIENT_BUTTON_FILLS } from '@/components/ui/GradientButton';
import SegmentedControl from '@/components/ui/SegmentedControl';
import Scenarios from '@/app/(onboarding)/Scenarios';
import Perks from '@/app/(onboarding)/Perks';
import Progression from '@/app/(tabs)/progression';
import SettingsModal from '@/components/SettingsModal';
import HobbiesModal, { PRACTICE_BUTTON, PURSUIT_ICONS } from '@/components/HobbiesModal';
import { getDifficultyColor } from '@/lib/scenarios/scenarioDefinitions';
import { PURSUITS } from '@/lib/pursuits/pursuitMastery';
import { accent, actionColors, colors } from '@/lib/config/theme';

type StyleLike = Record<string, unknown> | StyleLike[] | null | undefined | false;

function flatten(style: unknown): Record<string, unknown> {
  if (!style) return {};
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flatten((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) {
    return (style as StyleLike[]).reduce<Record<string, unknown>>((acc, s) => ({ ...acc, ...flatten(s) }), {});
  }
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

function backgroundsByTestIdPrefix(
  root: { findAll: (p: (n: { props: Record<string, unknown> }) => boolean) => { props: Record<string, unknown> }[] },
  prefix: string
): unknown[] {
  return root
    .findAll((n) => typeof n.props.testID === 'string' && (n.props.testID as string).startsWith(prefix))
    .map((n) => flatten(n.props.style).backgroundColor);
}

describe('VIS2-7: the shared CTA is one flat brand fill', () => {
  it.each([
    ['career green', ['#34D399', '#10B981', '#047857'] as [string, string, string], '#10B981'],
    ['crime red', ['#F87171', '#DC2626', '#991B1B'] as [string, string, string], '#DC2626'],
    ['street blue', ['#60A5FA', '#3B82F6', '#1D4ED8'] as [string, string, string], '#3B82F6'],
  ])('a %s caller still gets the brand primary', (_name, palette, glow) => {
    const { renderer, json, unmount } = renderWithProviders(
      <GradientButton label="Apply" onPress={() => undefined} colors={palette} glow={glow} />
    );
    const fills = backgroundsByTestIdPrefix(renderer.root, 'gradient-button-fill');
    expect(fills).toEqual([actionColors.primary]);
    // No SVG gradient stop carries a caller colour any more.
    expect(json).not.toContain(palette[1]);
    unmount();
  });

  it('secondary emphasis is the brand tint, not the caller colour', () => {
    const { renderer, unmount } = renderWithProviders(
      <GradientButton label="Apply" onPress={() => undefined} colors={['#F87171', '#DC2626', '#991B1B']} glow="#DC2626" emphasis="secondary" />
    );
    expect(backgroundsByTestIdPrefix(renderer.root, 'gradient-button-fill')).toEqual([GRADIENT_BUTTON_FILLS.secondaryBg]);
    unmount();
  });
});

describe('VIS2-11: one difficulty colour map for both scenario tabs', () => {
  it("a life path's 'Medium' and a challenge's 'medium' resolve to the same colour", () => {
    expect(getDifficultyColor('Medium')).toBe(getDifficultyColor('medium'));
    expect(getDifficultyColor('Easy')).toBe(getDifficultyColor('easy'));
    expect(getDifficultyColor('Hard')).toBe(getDifficultyColor('hard'));
  });

  it('uses only the semantic ladder (no blue, no purple)', () => {
    expect(getDifficultyColor('easy')).toBe(accent.success);
    expect(getDifficultyColor('medium')).toBe(accent.warning);
    expect(getDifficultyColor('hard')).toBe(accent.danger);
    expect(getDifficultyColor('expert')).toBe(accent.danger);
  });
});

describe('VIS2-10: onboarding tab switchers use the shared SegmentedControl', () => {
  it.each([
    ['Scenarios', Scenarios],
    ['Perks', Perks],
  ])('%s renders exactly one SegmentedControl', (_name, Screen) => {
    const { renderer, unmount } = renderWithProviders(<Screen />);
    expect(renderer.root.findAllByType(SegmentedControl)).toHaveLength(1);
    unmount();
  });
});

describe('VIS2-9: Profile "Tools & more" chips share one neutral colour', () => {
  it('every tool chip has the same background', () => {
    const { renderer, unmount } = renderWithProviders(<Progression />);
    const fills = backgroundsByTestIdPrefix(renderer.root, 'tool-chip-');
    expect(fills.length).toBeGreaterThanOrEqual(5);
    expect(new Set(fills).size).toBe(1);
    unmount();
  });
});

describe('VIS2-8: Settings toggle rows use the neutral chip', () => {
  it('no toggle chip is green, and they all match the action rows', () => {
    const { renderer, unmount } = renderWithProviders(<SettingsModal visible onClose={() => undefined} />);
    const fills = backgroundsByTestIdPrefix(renderer.root, 'setting-toggle-chip-');
    expect(fills.length).toBeGreaterThan(0);
    for (const fill of fills) expect(fill).toBe(colors.dark.surfaceInset);
    unmount();
  });
});

describe('VIS2-34: hobbies use line icons and one tonal Practice button', () => {
  it('every pursuit has an icon from the app icon set', () => {
    for (const p of PURSUITS) expect(PURSUIT_ICONS[p.id]).toBeDefined();
  });

  it('renders no emoji art and one Practice colour for every hobby', () => {
    const { renderer, json, unmount } = renderWithProviders(<HobbiesModal visible onClose={() => undefined} />);
    for (const p of PURSUITS) expect(json).not.toContain(p.emoji);
    const practice = backgroundsByTestIdPrefix(renderer.root, 'hobby-practice-');
    expect(practice.length).toBe(PURSUITS.length);
    // Enabled buttons share the tonal brand fill; none is a per-hobby colour.
    for (const fill of practice) {
      expect(PURSUITS.map((p) => p.color)).not.toContain(fill);
    }
    expect(practice).toContain(PRACTICE_BUTTON.background);
    act(() => undefined);
    unmount();
  });
});
