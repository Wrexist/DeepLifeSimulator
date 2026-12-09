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

type FlatStyle = { backgroundColor?: string; shadowColor?: string; shadowOpacity?: number; color?: string };
// The jest RN mock's StyleSheet.flatten is the identity, so flatten by hand.
const flat = (style: unknown): FlatStyle => {
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
};

function cta(disabled: boolean) {
  const result = renderWithProviders(
    <OnboardingFloatingButton title="Continue to identity" onPress={() => {}} disabled={disabled} />,
  );
  const button = result.renderer.root.findAll(
    (n: ReactTestInstance) => n.props?.testID === 'onboarding-cta' && n.props?.style !== undefined,
  )[0];
  return { ...result, style: flat(button.props.style) };
}

describe('VIS-18: the disabled onboarding CTA is a neutral surface', () => {
  it('has no brand background and no glow when disabled', () => {
    const { style, unmount } = cta(true);
    expect(style.backgroundColor).toBe(colors.dark.surfaceElevated);
    expect(style.backgroundColor).not.toBe(actionColors.primary);
    expect(style.shadowColor).toBeUndefined();
    unmount();
  });

  it('wears the flat brand fill when enabled', () => {
    const { style, unmount } = cta(false);
    expect(style.backgroundColor).toBe(actionColors.primary);
    unmount();
  });

  it('mutes the label when disabled', () => {
    const { renderer, unmount } = renderWithProviders(
      <OnboardingFloatingButton title="Continue" onPress={() => {}} disabled />,
    );
    const label = renderer.root.findAll(
      (n: ReactTestInstance) => n.props?.children === 'Continue' && n.props?.style !== undefined,
    )[0];
    expect(flat(label.props.style).color).toBe(colors.dark.textMuted);
    unmount();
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
