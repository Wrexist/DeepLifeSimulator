/**
 * VIS-18 / VIS-20 / VIS-21 regression pins.
 *
 * VIS-18: the disabled onboarding CTA was the full brand gradient with a glow
 * and only the label greyed, so it read as a broken live button. Disabled is a
 * neutral surface with muted text and no brand fill.
 *
 * VIS-20: the shared SegmentedControl tinted its active pill with
 * `withAlpha(activeColor, 0.24)`, which over the navy inset turned amber/gold
 * into brown/olive. The active fill is now the neutral raised surface whatever
 * the caller's identity colour.
 *
 * VIS-21: SceneCard's decorative LifeLine ran full width behind the copy.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import type { ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import OnboardingFloatingButton from '@/components/onboarding/OnboardingFloatingButton';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { accent, actionColors, colors, withAlpha } from '@/lib/config/theme';
import { BUTTON_SKINS } from '@/components/ui/Button';

type FlatStyle = { backgroundColor?: string; shadowColor?: string; shadowOpacity?: number; color?: string; opacity?: number };
// The jest RN mock's StyleSheet.flatten is the identity, so flatten by hand.
const flat = (style: unknown): FlatStyle => {
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
};

function cta(disabled: boolean, icon?: React.ReactNode) {
  const result = renderWithProviders(
    <OnboardingFloatingButton title="Continue to identity" onPress={() => {}} disabled={disabled} icon={icon} />,
  );
  const button = result.renderer.root.findAll(
    (n: ReactTestInstance) => n.props?.testID === 'onboarding-cta' && n.props?.style !== undefined,
  )[0];
  // The CTA is THE system Button (S1 O8): its Pressable takes a style function.
  const raw = button.props.style;
  const style = flat(typeof raw === 'function' ? raw({ pressed: false }) : raw);
  return { ...result, button, style };
}

/*
 * Stage 9 (S1 O8) moved the CTA onto the system `Button` (primary, lg). The
 * VIS-18 point still holds and is what these pin: a disabled CTA must not
 * look live. It is now the Button's own inert state - half opacity, announced
 * disabled, no shadow, and no trailing glyph - instead of a hand-rolled grey
 * skin (the assertions on `surfaceElevated` / muted label were updated on
 * purpose with that change).
 */
describe('VIS-18: the disabled onboarding CTA does not look live', () => {
  it('is dimmed, announced disabled and has no glow when disabled', () => {
    const { style, button, unmount } = cta(true);
    expect(style.opacity).toBe(0.5);
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(style.shadowColor).toBeUndefined();
    unmount();
  });

  it('wears the flat primary fill when enabled', () => {
    const { style, button, unmount } = cta(false);
    expect(style.backgroundColor).toBe(BUTTON_SKINS.primary.fill);
    expect(style.backgroundColor).toBe(actionColors.primary);
    expect(style.opacity).toBe(1);
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false }));
    unmount();
  });

  it('drops the trailing icon while disabled', () => {
    const Glyph = () => null;
    const live = cta(false, <Glyph />);
    expect(live.renderer.root.findAllByType(Glyph)).toHaveLength(1);
    live.unmount();
    const off = cta(true, <Glyph />);
    expect(off.renderer.root.findAllByType(Glyph)).toHaveLength(0);
    off.unmount();
  });
});

describe('VIS-20: the active segment fill is neutral for every identity colour', () => {
  it.each([accent.amber, accent.gold, accent.info])('activeColor %s', (activeColor) => {
    const { renderer, unmount } = renderWithProviders(
      <SegmentedControl<'a' | 'b'>
        value="a"
        onChange={() => {}}
        activeColor={activeColor}
        segments={[{ key: 'a', label: 'Personal' }, { key: 'b', label: 'Work' }]}
      />,
    );
    const tabs = renderer.root.findAll(
      (n: ReactTestInstance) => n.props?.accessibilityRole === 'tab' && typeof n.props?.onPress === 'function',
    );
    const active = flat(tabs[0].props.style);
    expect(active.backgroundColor).not.toBe(withAlpha(activeColor, 0.24));
    expect([colors.dark.surfaceElevated, colors.light.surface]).toContain(active.backgroundColor);
    unmount();
  });
});

describe('VIS-21: decorative line art stays out of the text', () => {
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

  it('SceneCard confines the LifeLine to the art column', () => {
    const src = read('components/ui/SceneCard.tsx');
    expect(src).toMatch(/line:\s*\{[^}]*width:\s*ART_WIDTH/);
    expect(src).not.toMatch(/line:\s*\{[^}]*width:\s*'100%'/);
  });

  it('IdentityCard no longer paints a LifeLine behind the net-worth row', () => {
    expect(read('components/IdentityCard.tsx')).not.toMatch(/<LifeLine/);
  });
});
