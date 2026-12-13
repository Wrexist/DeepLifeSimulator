/**
 * VIS-5: the HUD wallet chip clipped cash to "$4,7…" once the gem count had
 * two digits. The gem '+' took a 44pt-wide LAYOUT box for a 16pt badge and the
 * wallet chip beside it paid for that width. The box is now drawn narrow and
 * the difference comes back as hitSlop, so the touch target is unchanged.
 */
import React from 'react';
import { Pressable } from 'react-native';
import TopStatsBar from '@/components/TopStatsBar';
import { scale } from '@/utils/scaling';
import { MIN_TOUCH_TARGET } from '@/utils/touchTargets';
import { actionColors } from '@/lib/config/theme';
import { renderWithProviders } from './helpers/renderWithProviders';

/** The jest RN mock's StyleSheet.flatten is the identity; merge arrays here. */
type Style = Record<string, unknown>;
function flatten(style: unknown): Style {
  // A Pressable's style may be a function of its press state; read it at rest.
  if (typeof style === 'function') return flatten((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
}

it('the gem + gives its layout width back to the wallet without shrinking its target', () => {
  const r = renderWithProviders(<TopStatsBar />);
  const buyGems = r.renderer.root.findAllByType(Pressable)
    .find((node) => node.props.accessibilityLabel === 'Buy gems');
  expect(buyGems).toBeDefined();

  const style = flatten(buyGems!.props.style) as { width: number; minHeight: number };
  const slop = buyGems!.props.hitSlop as { left: number; right: number };

  // Drawn narrower than a full touch target - that width belongs to the cash.
  expect(style.width).toBeLessThan(scale(MIN_TOUCH_TARGET));
  // ...but the tappable area is still at least 44pt wide and tall.
  expect(style.width + slop.left + slop.right).toBeGreaterThanOrEqual(scale(MIN_TOUCH_TARGET));
  expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  r.unmount();
});

it('Next week is the brand primary, the same fill as the first-session coach CTA (VIS-6)', () => {
  const r = renderWithProviders(<TopStatsBar />);
  const next = r.renderer.root.findAllByType(Pressable)
    .find((node) => node.props.accessibilityLabel === 'Advance to next week');
  expect(next).toBeDefined();
  const fills = next!.findAll((n) => {
    return flatten(n.props.style).backgroundColor === actionColors.primary;
  });
  expect(fills.length).toBeGreaterThan(0);
  r.unmount();
});
