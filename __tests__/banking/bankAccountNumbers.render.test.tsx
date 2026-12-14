/**
 * IM4-07: numbers never truncate on the Bank account page.
 *
 * The account page showed "$9,282,..." in its facts grid: the balance sat in a
 * third-width StatTile, shrank to its minimum scale and was then cut off. The
 * balance is the stage number already, so the grid no longer repeats it, and
 * the one other money value (minimum balance) is a full-width KeyValueRow,
 * which wraps instead of truncating. Rendered at a long value.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import BankApp from '@/components/mobile/BankApp';
import StatStrip from '@/components/ui/StatStrip';
import KeyValueRow from '@/components/ui/KeyValueRow';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { BankAccount, GameState } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(mutate);
  }, [mutate, set]);
  return <>{children}</>;
}

const BIG = 9_282_387_123.28;
const BIG_MIN = 1_234_567_890.12;

const ACCOUNT: BankAccount = {
  id: 'hy-1',
  name: 'High yield',
  type: 'savings',
  balance: BIG,
  baseAPR: 0.04,
  minBalance: BIG_MIN,
  openedWeek: 0,
} as BankAccount;

const texts = (node: ReactTestInstance): string[] =>
  node
    .findAll((n) => typeof n.type === 'string' && n.children.some((c) => typeof c === 'string'))
    .map((n) => n.children.filter((c) => typeof c === 'string').join(''));

it('the account page shows a long balance and minimum in full, with no clipped value', () => {
  const mutate = (s: GameState): GameState => ({
    ...s,
    banking: { ...s.banking!, accounts: [...s.banking!.accounts, { ...ACCOUNT, openedWeek: s.weeksLived }] },
  });
  const view = renderWithProviders(<Seed mutate={mutate}><BankApp onBack={() => {}} /></Seed>);
  const card = () =>
    view.renderer.root.findAll((n) => n.props.testID === 'wallet-deck-card-account:hy-1' && n.props.accessibilityRole === 'button')[0];
  act(() => card().props.onPress()); // bring to the front
  act(() => card().props.onPress()); // open the account page

  const details = view.renderer.root.findAll((n) => n.props.testID === 'bank-account-details')[0];
  expect(details).toBeTruthy();

  // The strip holds only short tokens; no money in a third-width tile.
  const strip = details.findByType(StatStrip);
  const stripLabels = strip.props.items.map((i: { label: string }) => i.label);
  expect(stripLabels).toEqual(['Type', 'Interest APR', 'Opened']);
  for (const item of strip.props.items as { value: string | number }[]) {
    expect(String(item.value)).not.toMatch(/\$/);
  }

  // The minimum balance is a full-width row, written out in full.
  const rows = details.findAllByType(KeyValueRow);
  const min = rows.find((r) => r.props.label === 'Minimum balance');
  expect(min?.props.value).toBe('$1,234,567,890.12');
  // A row value has no line clamp, so it wraps rather than ending in "...".
  const valueText = min!.findAll((n) => typeof n.type === 'string' && n.children.includes('$1,234,567,890.12'))[0];
  expect(valueText.props.numberOfLines).toBeUndefined();

  // Nothing on the page reads as a clipped number.
  expect(texts(view.renderer.root).some((t) => /\d[,.]?\.\.\.|…/.test(t))).toBe(false);
  view.unmount();
});
