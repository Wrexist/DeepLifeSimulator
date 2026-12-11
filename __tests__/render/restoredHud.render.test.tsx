import React from 'react';
import { act } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';
import TopStatsBar from '@/components/TopStatsBar';
import { renderWithProviders } from './helpers/renderWithProviders';
import { styles, HUD_ITEM_GAP } from '@/components/TopStatsBarStyles';

/**
 * Owner feedback (2026-09-17): the compact disclosure HUD that replaced the
 * two-column layout was not wanted. This pins that every utility stays a
 * DIRECT control (no "More controls" disclosure) and the vitals keep their
 * long-press quick actions.
 *
 * Stage 2 (S2C, S1 U1) moved the bar to two quiet rows: Shop and Settings are
 * discs on row 2, and the season control is now the date line on row 1
 * (still one tap to the season sheet). The row structure itself is pinned in
 * hudQuietRows.render.test.tsx.
 */
it('keeps every HUD utility a direct control, with long-press quick actions', () => {
  const r = renderWithProviders(<TopStatsBar />);
  const button = (label: string) => r.renderer.root.findAllByType(TouchableOpacity)
    .find(node => node.props.accessibilityLabel === label);
  // A11Y-1: a vital ring's label now carries its value ("Health 72 of 100").
  const vital = (stat: string) => r.renderer.root.findAllByType(TouchableOpacity)
    .find(node => /^\w+ \d+ of \d+/.test(node.props.accessibilityLabel ?? '')
      && node.props.accessibilityLabel.startsWith(`${stat} `));

  // Direct controls, no disclosure.
  expect(button('Open Shop')).toBeDefined();
  expect(button('Open Settings')).toBeDefined();
  expect(button('More controls')).toBeUndefined();

  expect(button('Advance to next week')).toBeDefined();
  expect(vital('Health')).toBeDefined();
  // The season control: the date line, a direct 44 pt control.
  const season = r.renderer.root.findAllByType(TouchableOpacity)
    .filter(node => / season$/.test(node.props.accessibilityLabel ?? ''));
  expect(season).toHaveLength(1);

  // Purchase and readout have separate, non-nested touch ownership.
  const buyGems = button('Buy gems')!;
  const gemBalance = r.renderer.root.findAllByType(TouchableOpacity)
    .find(node => node.props.accessibilityLabel?.startsWith('Gems:'))!;
  expect(buyGems).toBeDefined();
  expect(gemBalance.findAllByType(TouchableOpacity)).not.toContain(buyGems);
  // Drawn narrow (VIS-5); the hitSlop brings the TARGET to 44 pt wide. The
  // right slop must stay inside the row gap: the date line is a LATER sibling
  // and would win any overlap, so a wider right slop is not target at all.
  // The left slop overlaps the gem balance, which opens the same wallet.
  const slop = buyGems.props.hitSlop as { left: number; right: number };
  expect(slop.right).toBeLessThanOrEqual(HUD_ITEM_GAP);
  expect(styles.gemPurchaseTarget.width + slop.left + slop.right).toBeGreaterThanOrEqual(44);
  expect(styles.gemPurchaseTarget.minHeight).toBeGreaterThanOrEqual(44);
  expect(styles.gemBalanceTarget.minWidth).toBeGreaterThanOrEqual(44);
  expect(styles.gemBalanceTarget.minHeight).toBeGreaterThanOrEqual(44);

  // Long press still opens the vital quick actions in the floating container.
  act(() => vital('Energy')!.props.onLongPress());
  expect(button('Rest')).toBeDefined();
  // Each ring offers only actions that raise its own stat: eating restores no
  // energy, so the Energy ring no longer offers it.
  expect(button('Eat')).toBeUndefined();
  expect(button('Eat Healthy')).toBeUndefined();
  expect(styles.quickActionsContainer.position).toBe('absolute');

  act(() => vital('Energy')!.props.onLongPress());
  expect(button('Rest')).toBeUndefined();

  // Health: Rest adds no health (and costs happiness), so it is not here.
  act(() => vital('Health')!.props.onLongPress());
  expect(button('Eat Healthy')).toBeDefined();
  expect(button('Exercise')).toBeDefined();
  expect(button('Rest')).toBeUndefined();
  act(() => vital('Health')!.props.onLongPress());

  r.unmount();
});
