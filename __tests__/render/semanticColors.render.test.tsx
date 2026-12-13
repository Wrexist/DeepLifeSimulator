import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text, Pressable } from 'react-native';
import { CashChip, HeaderChip } from '@/components/ui/AppHeader';
import { financeColors, getThemeColors, withAlpha } from '@/lib/config/theme';
import { weeklyStatDeltaPresentation, DIRECTION_COLOR } from '@/lib/config/statIdentity';

jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: jest.requireActual<typeof import('@/lib/config/theme')>('@/lib/config/theme').getThemeColors(true) }),
}));

/** jest.setup mocks StyleSheet.flatten as identity, so merge style arrays here. */
type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  // A Pressable's style may be a function of its press state; read the resting state.
  if (typeof style === 'function') return flat(style({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};

it('shows cash as a neutral chip with white text and preserves the optional action', () => {
  // S3 1.2: a balance is a number, not a verdict. No green tint.
  const theme = getThemeColors(true);
  const onPress = jest.fn();
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(<CashChip value="$500" onPress={onPress} />); });
  const chip = tree.root.findByType(HeaderChip);
  expect(chip.props).toMatchObject({ label: 'Cash', value: '$500' });
  expect(chip.props.tint).toBeUndefined();
  const pill = flat(tree.root.findByType(Pressable).props.style);
  expect(pill.backgroundColor).toBe(theme.surfaceElevated);
  expect(pill.borderColor).toBe(theme.border);
  expect(pill.backgroundColor).not.toBe(withAlpha(financeColors.cash, 0.14));
  expect(flat(tree.root.findByType(Text).props.style).color).toBe(theme.text);
  act(() => chip.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it.each([0, -0, NaN, Infinity])('makes an absent or zero weekly effect neutral (%s)', delta => {
  expect(weeklyStatDeltaPresentation(delta)).toEqual({ value: '0', sub: 'No change', tint: undefined });
});

it('expresses gains and losses with text and signs as well as color', () => {
  expect(weeklyStatDeltaPresentation(3)).toEqual({ value: '+3', sub: 'Weekly gain', tint: DIRECTION_COLOR.positive });
  expect(weeklyStatDeltaPresentation(-2)).toEqual({ value: '-2', sub: 'Weekly loss', tint: DIRECTION_COLOR.negative });
});
