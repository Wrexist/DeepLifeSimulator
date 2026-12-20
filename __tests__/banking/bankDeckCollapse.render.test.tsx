/**
 * TestFlight 2.23.0: on a fresh life the Bank's deck area above Deposit /
 * Withdraw showed EMPTY.
 *
 * Root cause: `AppStage`'s scroll collapse faded the stage over `[0, height]`
 * of scroll, from the first pixel. The SceneHeader ("Bank", "2 accounts")
 * sits ABOVE the stage in the same scroll content, so the deck reached
 * opacity 0 a header's height (`y`) before its slot left the screen: once the
 * title had scrolled away, a `y`-tall band of the slot stayed on screen with
 * nothing visible in it. The deck was rendered all along (one card per
 * account, the slab art, the balance), only faded out early. The collapse now
 * runs over `collapseWindow(y, height)` = `[y, y + height]`: fully visible
 * until the stage starts to leave, gone exactly when it has left.
 *
 * Render-level: the assertions read what the Bank actually mounts.
 */
import React from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { Animated } from 'react-native';
import BankApp from '@/components/mobile/BankApp';
import WalletDeck from '@/components/bank/WalletDeck';
import AppStage, { collapseWindow } from '@/components/stage/AppStage';
import LauncherStage, { SCREEN_TINT_INTENSITY } from '@/components/launcher/LauncherStage';
import HeroStage from '@/components/stage/HeroStage';
import GlowMask from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

type Mocked = { interpolate: jest.Mock };

const textOf = (n: ReactTestInstance): string =>
  [n.props.children].flat().filter((c) => typeof c === 'string' || typeof c === 'number').join('');

describe('collapseWindow', () => {
  it('runs from the stage reaching the top to the stage leaving it', () => {
    expect(collapseWindow(81, 268)).toEqual([81, 349]);
  });

  it('a stage at the top of its scroll content starts at 0; a bad offset reads as 0', () => {
    expect(collapseWindow(0, 120)).toEqual([0, 120]);
    expect(collapseWindow(Number.NaN, 120)).toEqual([0, 120]);
    expect(collapseWindow(-4, 120)).toEqual([0, 120]);
  });

  it('never builds an empty input range', () => {
    const [a, b] = collapseWindow(40, 0);
    expect(b).toBeGreaterThan(a);
  });
});

describe('Bank on a fresh life: the deck is there and fades only as it leaves', () => {
  it('mounts one card per account of a fresh life, each drawn from the card slab', () => {
    const fresh = createTestGameState();
    const view = renderWithProviders(<BankApp onBack={() => {}} />);
    const deck = view.renderer.root.findByType(WalletDeck);
    expect(deck.props.cards.map((c: { id: string }) => c.id)).toEqual(fresh.banking!.accounts.map((a) => a.id));
    // Each face draws the slab through GlowMask, and its name on the face.
    const slabs = deck.findAllByType(GlowMask);
    expect(slabs).toHaveLength(fresh.banking!.accounts.length);
    for (const s of slabs) expect(s.props.base).toBe(studioNightArt.card.base);
    const names = deck.findAll((n) => String(n.type) === 'Text').map(textOf);
    for (const a of fresh.banking!.accounts) expect(names).toContain(a.name);
    view.unmount();
  });

  it('fades over [header height, header height + stage height] of scroll, not [0, stage height]', () => {
    const view = renderWithProviders(<BankApp onBack={() => {}} />);
    const stage = view.renderer.root.findByType(AppStage);
    const scrollY = stage.props.scrollY as unknown as Mocked;
    const slot = view.renderer.root.find((n) => n.props.testID === 'bank-stage' && typeof n.props.onLayout === 'function');
    // The layout iOS reported for this stage: under an 81 pt header, 268 pt tall.
    scrollY.interpolate.mockClear();
    act(() => {
      slot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 81, width: 390, height: 268 } } });
    });
    const ranges = scrollY.interpolate.mock.calls.map(([cfg]) => cfg.inputRange);
    expect(ranges.length).toBeGreaterThan(0);
    for (const r of ranges) expect(r).toEqual([81, 349]);
    // At a scroll of one stage height (the screenshot), the stage is still
    // partly on screen and so still partly visible: the old range had it at 0.
    const opacity = scrollY.interpolate.mock.calls[0][0];
    expect(opacity.outputRange).toEqual([1, 0]);
    expect(268).toBeLessThan(opacity.inputRange[1]);
    view.unmount();
  });
});

describe('Apps tab stage (TestFlight 2.23.0: the phone was tiny and painted flat blue)', () => {
  it('draws the device at hero size with a subtle screen tint', () => {
    const view = renderWithProviders(<LauncherStage host="phone" visible />);
    const hero = view.renderer.root.findByType(HeroStage);
    expect(hero.props.size).toBe('hero');
    const mask = view.renderer.root.findByType(GlowMask);
    expect(mask.props.base).toBe(studioNightArt.phone.base);
    const [screen] = mask.props.parts;
    expect(screen.part).toBe('screen');
    expect(screen.intensity).toBe(SCREEN_TINT_INTENSITY);
    expect(SCREEN_TINT_INTENSITY).toBeLessThanOrEqual(0.35);
    view.unmount();
  });
});

// Keep the Animated mock honest: the test above reads interpolate calls off it.
it('the Animated mock records interpolate calls', () => {
  const v = new Animated.Value(0) as unknown as Mocked;
  v.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  expect(v.interpolate).toHaveBeenCalled();
});
