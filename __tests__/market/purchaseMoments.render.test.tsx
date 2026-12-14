/**
 * IM3-04: Market items and the Travel passport announce a purchase by the ONE
 * shared size rule (`purchaseGetsMoment`). A buy worth a big share of cash
 * opens the AcquireSheet after the item sheet closes (the computer names what
 * it opens); a small buy stays a toast. The buy itself is unchanged: the
 * moment opens only after `buyItem` / `purchasePassport` committed.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { MarketScreenContent } from '@/app/(tabs)/market';
import TravelApp from '@/components/computer/TravelApp';
import ConfirmDialog from '@/components/ConfirmDialog';
import AcquireSheet from '@/components/stage/AcquireSheet';
import PossessionSheet from '@/components/market/PossessionSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { cue } from '@/utils/cue';
import fs from 'fs';
import path from 'path';
import { itemMomentPrice, itemPurchaseGetsMoment } from '@/lib/market/acquireMoment';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn((_t: string, _m?: string, buttons?: { onPress?: () => void }[]) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  }),
}));

jest.mock('@/utils/cue', () => ({
  ...jest.requireActual('@/utils/cue'),
  cue: jest.fn(),
}));

const settleHandoff = () => act(async () => { await new Promise((r) => setTimeout(r, MODAL_HANDOFF_MS + 70)); });

let getState: () => GameState;
function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}

type View = ReturnType<typeof renderWithProviders>;
const withMoney = (money: number) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money },
  items: s.items.map((i) => ({ ...i, owned: false })),
  travel: { ...(s.travel ?? { visitedDestinations: [], businessOpportunities: {}, travelHistory: [] }), passportOwned: false },
});
const pressable = (view: View, testID: string) =>
  view.renderer.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0];
const byLabel = (view: View, label: RegExp) =>
  view.renderer.root.findAll((n) => label.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function')[0];
const sheet = (view: View, testID: string) =>
  view.renderer.root.findAll((n) => n.type === AcquireSheet && n.props.testID === testID)[0];

beforeEach(() => { (cue as jest.Mock).mockClear(); });

describe('Market: the purchase moment', () => {
  it('the computer at most of your cash closes the item sheet and opens the AcquireSheet naming what it opens', async () => {
    const view = renderWithProviders(<Seed mutate={withMoney(6_000)}><MarketScreenContent embedded /></Seed>);
    act(() => {});
    act(() => pressable(view, 'market-item-computer').props.onPress());
    act(() => byLabel(view, /^Buy Computer/).props.onPress());
    const dialog = view.renderer.root.findByType(ConfirmDialog);
    await act(async () => { await dialog.props.onConfirm(); });

    // The buy committed exactly as before.
    expect(getState().items.find((i) => i.id === 'computer')!.owned).toBe(true);
    expect(getState().stats.money).toBe(1_000);
    // The item sheet closed first; the moment waits for the handoff.
    expect(view.renderer.root.findByType(PossessionSheet).props.visible).toBe(false);
    expect(sheet(view, 'market-acquire').props.visible).toBe(false);
    await settleHandoff();

    const s = sheet(view, 'market-acquire');
    expect(s.props.visible).toBe(true);
    expect(s.props.asset).toBe(studioNightArt.laptop.base);
    expect(s.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(s.props.title).toBe('Your computer is set up');
    expect(s.props.accentLine).toMatch(/This opens|open when you/);
    expect(s.props.cash).toEqual({ before: 6_000, after: 1_000 });
    // No toast on top of the sheet.
    expect(JSON.stringify(view.renderer.toJSON())).not.toContain('Purchased Computer.');
    view.unmount();
  });

  it('a small buy (a bike on a big balance) stays a toast: no moment', async () => {
    const view = renderWithProviders(<Seed mutate={withMoney(100_000)}><MarketScreenContent embedded /></Seed>);
    act(() => {});
    act(() => pressable(view, 'market-item-bike').props.onPress());
    act(() => byLabel(view, /^Buy Bike/).props.onPress());
    expect(getState().items.find((i) => i.id === 'bike')!.owned).toBe(true);
    await settleHandoff();
    expect(sheet(view, 'market-acquire')).toBeUndefined();
    expect(JSON.stringify(view.renderer.toJSON())).toContain('Purchased Bike.');
    view.unmount();
  });
});

describe('Market: one source for "gets a moment"', () => {
  it('market.tsx sizes the moment through itemPurchaseGetsMoment, as buyItem does', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'app', '(tabs)', 'market.tsx'), 'utf8');
    expect(src).toMatch(/itemPurchaseGetsMoment\(stateBefore, itemId\)/);
    expect(src).not.toMatch(/purchaseGetsMoment\(itemPrice/);
    expect(src).not.toMatch(/import \{[^}]*\bpurchaseGetsMoment\b[^}]*\} from '@\/lib\/config\/motion'/);
  });

  it('itemMomentPrice reads an invalid priceIndex as 1, so the gate and the sheet agree', () => {
    const base = withMoney(6_000)(createTestGameState());
    const sane = itemMomentPrice(base, 'computer');
    for (const bad of [0, -1, Number.NaN]) {
      const s: GameState = { ...base, economy: { ...base.economy, priceIndex: bad } };
      expect(itemMomentPrice(s, 'computer')).toBe(sane);
      expect(itemPurchaseGetsMoment(s, 'computer')).toBe(true);
    }
    expect(itemMomentPrice(base, 'no-such-item')).toBeNull();
  });
});

describe('Travel: the passport', () => {
  it('a passport worth a big share of cash ends on the AcquireSheet (it used to end in silence)', async () => {
    const view = renderWithProviders(<Seed mutate={withMoney(2_000)}><TravelApp onBack={() => {}} /></Seed>);
    act(() => {});
    act(() => byLabel(view, /^Purchase passport/).props.onPress());
    expect(getState().travel?.passportOwned).toBe(true);
    await settleHandoff();
    const s = sheet(view, 'travel-passport-acquire');
    expect(s.props.visible).toBe(true);
    expect(s.props.asset).toBe(studioNightArt.suitcase.base);
    expect(s.props.title).toBe('Passport issued');
    expect(s.props.cash.before).toBe(2_000);
    expect(s.props.cash.after).toBe(getState().stats.money);
    view.unmount();
  });

  it('a small passport buy gets the money-out cue and a toast, no sheet', async () => {
    const view = renderWithProviders(<Seed mutate={withMoney(1_000_000)}><TravelApp onBack={() => {}} /></Seed>);
    act(() => {});
    act(() => byLabel(view, /^Purchase passport/).props.onPress());
    expect(getState().travel?.passportOwned).toBe(true);
    await settleHandoff();
    expect(sheet(view, 'travel-passport-acquire')).toBeUndefined();
    expect(cue).toHaveBeenCalledWith('moneyOut', expect.objectContaining({ initiated: 'player', key: 'buy:passport' }));
    expect(JSON.stringify(view.renderer.toJSON())).toContain('Passport issued. International destinations are open.');
    view.unmount();
  });
});
