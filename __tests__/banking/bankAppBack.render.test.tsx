/**
 * Swarm 3 U3-1 (APP-2 for the banks) and APP-11.
 *
 * - Android back inside the phone Bank or Bank Pro closes the open account,
 *   tax or credit page and leaves the app open. It only closes the app when no
 *   page is open (the launcher's own fallback, not tested here).
 * - The tax year label counts years of THIS life: an age-20 character in their
 *   first week reads "Year 1", not the absolute "Year 3".
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import BankApp from '@/components/mobile/BankApp';
import AdvancedBankApp from '@/components/computer/AdvancedBankApp';
import AppHeader from '@/components/ui/AppHeader';
import SectionTitle from '@/components/ui/SectionTitle';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { AppBackContext, createAppBackRegistry } from '@/hooks/useAppBack';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { lifeTaxYear } from '@/lib/economy/lifeTaxYear';
import { taxYearOf } from '@/lib/economy/taxLedger';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(mutate);
  }, [mutate, set]);
  return <>{children}</>;
}

// An age-20 life one week in: weeksLived is seeded at 104 (CLAUDE.md §4.2).
const age20WeekOne = (s: GameState): GameState => ({ ...s, weeksLived: 105, lifeStartWeek: 104 });

const byLabel = (root: ReactTestInstance, label: string | RegExp) =>
  root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)),
  )[0];
const headerTitles = (root: ReactTestInstance) => root.findAllByType(AppHeader).map((h) => h.props.title as string);

describe('lifeTaxYear (APP-11)', () => {
  it('starts at 1 in the year the life began and rolls over with the ledger', () => {
    expect(taxYearOf(105)).toBe(3);
    expect(lifeTaxYear(105, 104)).toBe(1);
    expect(lifeTaxYear(157, 104)).toBe(2); // week 157 opens absolute year 4
    expect(lifeTaxYear(10, undefined)).toBe(1);
    expect(lifeTaxYear(60, 0)).toBe(2);
  });
});

describe('phone Bank: back steps out of one page at a time', () => {
  const mount = () => {
    const reg = createAppBackRegistry();
    const onBack = jest.fn();
    const view = renderWithProviders(
      <AppBackContext.Provider value={reg}>
        <Seed mutate={age20WeekOne}><BankApp onBack={onBack} /></Seed>
      </AppBackContext.Provider>,
    );
    act(() => {});
    return { reg, onBack, root: view.renderer.root, unmount: view.unmount };
  };

  it('registers nothing on the landing screen', () => {
    const { reg, unmount } = mount();
    expect(reg.size()).toBe(0);
    unmount();
  });

  it('tax page: back closes it, not the app, and the year is this life\'s', () => {
    const { reg, onBack, root, unmount } = mount();
    act(() => byLabel(root, 'View tax breakdown').props.onPress());
    expect(headerTitles(root)).toContain('Tax · Year 1');
    expect(reg.size()).toBe(1);
    act(() => { expect(reg.handle()).toBe(true); });
    expect(headerTitles(root).some((t) => t.startsWith('Tax'))).toBe(false);
    expect(onBack).not.toHaveBeenCalled();
    expect(reg.size()).toBe(0);
    unmount();
  });

  it('credit page: back closes it, not the app', () => {
    const { reg, onBack, root, unmount } = mount();
    act(() => byLabel(root, /^Credit score .*View full credit report$/).props.onPress());
    expect(headerTitles(root)).toContain('Credit Report');
    act(() => { expect(reg.handle()).toBe(true); });
    expect(headerTitles(root)).not.toContain('Credit Report');
    expect(onBack).not.toHaveBeenCalled();
    unmount();
  });
});

describe('Bank Pro: back steps out of one page at a time', () => {
  const mount = () => {
    const reg = createAppBackRegistry();
    const onBack = jest.fn();
    const view = renderWithProviders(
      <AppBackContext.Provider value={reg}>
        <Seed mutate={age20WeekOne}><AdvancedBankApp onBack={onBack} /></Seed>
      </AppBackContext.Provider>,
    );
    act(() => {});
    return { reg, onBack, root: view.renderer.root, unmount: view.unmount };
  };

  it('credit page: back closes it, not the app', () => {
    const { reg, onBack, root, unmount } = mount();
    expect(reg.size()).toBe(0);
    const chip = root.findAll(
      (n) => typeof n.props.onPress === 'function' && n.props.label === 'Credit score' && n.props.value != null,
    )[0];
    act(() => chip.props.onPress());
    expect(headerTitles(root)).toContain('Credit Report');
    expect(reg.size()).toBe(1);
    act(() => { expect(reg.handle()).toBe(true); });
    expect(headerTitles(root)).not.toContain('Credit Report');
    expect(headerTitles(root)).toContain('Bank Pro');
    expect(onBack).not.toHaveBeenCalled();
    unmount();
  });

  // Owner decision (swarm 3): page first, then tab back to overview, then the app.
  it('back from a non-overview tab returns to Overview before the app closes', () => {
    const { reg, onBack, root, unmount } = mount();
    const tabs = () => root.findByType(SegmentedControl);
    act(() => tabs().props.onChange('accounts'));
    expect(tabs().props.value).toBe('accounts');
    expect(reg.size()).toBe(1);
    act(() => { expect(reg.handle()).toBe(true); });
    expect(tabs().props.value).toBe('overview');
    expect(onBack).not.toHaveBeenCalled();
    // On Overview nothing is registered, so the launcher's own back closes the app.
    expect(reg.size()).toBe(0);
    unmount();
  });

  it('with a page open on a non-overview tab, the page closes first, then the tab', () => {
    const { reg, onBack, root, unmount } = mount();
    const tabs = () => root.findByType(SegmentedControl);
    act(() => tabs().props.onChange('tax'));
    const chip = root.findAll(
      (n) => typeof n.props.onPress === 'function' && n.props.label === 'Credit score' && n.props.value != null,
    )[0];
    // The score chip sits in the header, on every tab.
    act(() => chip.props.onPress());
    expect(headerTitles(root)).toContain('Credit Report');
    expect(reg.size()).toBe(1);
    act(() => { expect(reg.handle()).toBe(true); });
    expect(headerTitles(root)).not.toContain('Credit Report');
    expect(tabs().props.value).toBe('tax');
    act(() => { expect(reg.handle()).toBe(true); });
    expect(tabs().props.value).toBe('overview');
    expect(reg.size()).toBe(0);
    expect(onBack).not.toHaveBeenCalled();
    unmount();
  });

  it('the Tax tab labels the year of this life', () => {
    const { root, unmount } = mount();
    act(() => root.findByType(SegmentedControl).props.onChange('tax'));
    const titles = root.findAllByType(SectionTitle).map((n) => n.props.title as string);
    expect(titles).toContain('Tax year 1');
    expect(titles).not.toContain('Tax year 3');
    unmount();
  });
});
