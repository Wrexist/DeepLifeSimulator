/**
 * The Market as a place (immersive Stage 6, S2 L2): the possessions shelf,
 * the food list under its satiety pips, the housing ladder drawn with Home's
 * own scenes, and the "new home" moment. Presentation only: every assertion
 * that touches money goes through the screen's unchanged handlers.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { MarketScreenContent } from '@/app/(tabs)/market';
import ConfirmDialog from '@/components/ConfirmDialog';
import GlowMask from '@/components/stage/GlowMask';
import HeroStage from '@/components/stage/HeroStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import PossessionSheet from '@/components/market/PossessionSheet';
import HousingCard from '@/components/market/HousingCard';
import DepthCard from '@/components/ui/DepthCard';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { rentalSceneId } from '@/lib/home/homeScene';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import * as cueModule from '@/utils/cue';

jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  // Answer every confirmation with its last (affirmative) button.
  gameAlert: jest.fn((_t: string, _m?: string, buttons?: { onPress?: () => void }[]) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  }),
}));

let getState: () => GameState;
let setState: ReturnType<typeof useSetGameState>;
function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  setState = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { setState(mutate); }, [mutate]);
  return <>{children}</>;
}

type View = ReturnType<typeof renderWithProviders>;
const render = (mutate: (s: GameState) => GameState): View =>
  renderWithProviders(<Seed mutate={mutate}><MarketScreenContent embedded /></Seed>);

const pressable = (view: View, testID: string) =>
  view.renderer.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0];
const byLabel = (view: View, label: string) =>
  view.renderer.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const maskOf = (view: View, testID: string) =>
  view.renderer.root.findAll((n) => n.type === GlowMask && n.props.testID === testID)[0];
const own = (ids: string[], money = 0) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money },
  items: s.items.map((i) => ({ ...i, owned: ids.includes(i.id) })),
});

describe('possessions shelf', () => {
  it('an owned phone is lit and says Owned; an unowned laptop is dark and shows its price', () => {
    const view = render(own(['smartphone'], 0));
    const phone = maskOf(view, 'market-item-smartphone-art-mask');
    expect(phone.props.parts.map((p: { part: string; active: boolean }) => [p.part, p.active])).toEqual([['screen', true]]);
    const laptop = maskOf(view, 'market-item-computer-art-mask');
    expect(laptop.props.parts.every((p: { active: boolean }) => !p.active)).toBe(true);
    const json = JSON.stringify(view.renderer.toJSON());
    expect(json).toContain('Owned');
    expect(json).toContain(`$${(5000).toLocaleString('en-US')}`);
    expect(json).toContain('more needed');
    view.unmount();
  });

  it('the gym membership is a gym bag whose fob lights when it is yours (IM2 W4)', () => {
    const view = render(own(['gym_membership'], 0));
    const parts = maskOf(view, 'market-item-gym_membership-art-mask').props.parts as { part: string; active: boolean; hue: string }[];
    expect(parts.map((p) => [p.part, p.active])).toEqual([['chip', true]]);
    view.unmount();
  });

  it('bike, guitar, suit and passport stand as real objects: dark when unowned, lit when owned (IM2 W4)', () => {
    const expected: Record<string, string> = { bike: 'lamp', guitar: 'inlay', suit: 'clasp', passport: 'seal' };
    const dark = render(own([], 0));
    for (const [id, part] of Object.entries(expected)) {
      const stage = dark.renderer.root.findAll((n) => n.type === HeroStage && n.props.testID === `market-item-${id}-art`);
      expect(stage.length).toBeGreaterThan(0);
      expect(dark.renderer.root.findAll((n) => n.props.testID === `market-item-${id}-art-well`)).toHaveLength(0);
      const parts = maskOf(dark, `market-item-${id}-art-mask`).props.parts as { part: string; active: boolean }[];
      expect(parts.map((p) => [p.part, p.active])).toEqual([[part, false]]);
    }
    dark.unmount();
    const lit = render(own(Object.keys(expected), 0));
    for (const [id, part] of Object.entries(expected)) {
      const parts = maskOf(lit, `market-item-${id}-art-mask`).props.parts as { part: string; active: boolean }[];
      expect(parts.map((p) => [p.part, p.active])).toEqual([[part, true]]);
    }
    lit.unmount();
  });

  it('the tile face has no Sell; Sell lives in the sheet and runs the same confirmation and sale', async () => {
    const view = render(own(['passport'], 0));
    const item = getState().items.find((i) => i.id === 'passport')!;
    expect(byLabel(view, 'Sell Passport')).toBeUndefined();
    act(() => pressable(view, 'market-item-passport').props.onPress());
    expect(view.renderer.root.findByType(PossessionSheet).props.visible).toBe(true);
    act(() => byLabel(view, 'Sell Passport').props.onPress());
    const dialog = view.renderer.root.findByType(ConfirmDialog);
    expect(dialog.props.message).toContain('international travel');
    await act(async () => { await dialog.props.onConfirm(); });
    expect(getState().items.find((i) => i.id === 'passport')!.owned).toBe(false);
    expect(getState().stats.money).toBe(item.price * 0.5);
    // The sheet stays open on the now-unowned item (no Modal torn down under the dialog).
    expect(view.renderer.root.findByType(PossessionSheet).props.visible).toBe(true);
    view.unmount();
  });

  it('Buy in the sheet keeps the affordability gate', () => {
    const view = render(own([], 0));
    act(() => pressable(view, 'market-item-bike').props.onPress());
    const buy = byLabel(view, `Buy Bike for $${(450).toLocaleString('en-US')}`);
    expect(buy.props.disabled).toBe(true);
    view.unmount();
  });
});

describe('food list', () => {
  it('the satiety pips read weeklyFoodPurchases', () => {
    const view = render((s) => ({ ...s, weeklyFoodPurchases: 1 }));
    const json = JSON.stringify(view.renderer.toJSON());
    expect(json).toContain('Full strength: 2 of 3 meals left this week');
    expect(view.renderer.root.findAll((n) => n.props.testID === 'market-satiety-pip-full' && typeof n.type === 'string')).toHaveLength(2);
    expect(view.renderer.root.findAll((n) => n.props.testID === 'market-satiety-pip-spent' && typeof n.type === 'string')).toHaveLength(1);
    expect(json).not.toContain('RESTORES');
    view.unmount();
  });

  it('buying a meal keeps its handler and fires the confirm cue once committed', () => {
    const spy = jest.spyOn(cueModule, 'cue');
    const view = render((s) => ({ ...s, stats: { ...s.stats, money: 10_000 }, weeklyFoodPurchases: 0 }));
    const food = getState().foods[0];
    act(() => pressable(view, `market-food-${food.id}`).props.onPress());
    expect(getState().weeklyFoodPurchases).toBe(1);
    expect(spy).toHaveBeenCalledWith('confirm', expect.anything());
    spy.mockRestore();
    view.unmount();
  });
});

describe('housing ladder', () => {
  it('each card draws the scene Home uses for that tier; the current home is selected and lit', () => {
    const view = render((s) => ({ ...s, stats: { ...s.stats, money: 1000 }, rental: { tierId: 'rented-studio', startedWeek: 0 } }));
    const cards = view.renderer.root.findAllByType(HousingCard);
    expect(cards.length).toBeGreaterThan(1);
    for (const card of cards) {
      const tierId = card.props.tierId as string;
      const stage = card.findAll((n) => n.type === HeroStage)[0];
      expect(stage.props.source).toBe(studioNightArt[rentalSceneId(tierId)].base);
      const lit = (stage.props.masks as { active: boolean }[]).some((m) => m.active);
      const depth = card.findByType(DepthCard);
      expect(lit).toBe(tierId === 'rented-studio');
      expect(depth.props.selected).toBe(tierId === 'rented-studio');
    }
    view.unmount();
  });

  it('moving in opens the new-home sheet on that scene, with no duplicate toast', () => {
    const view = render((s) => ({ ...s, rental: undefined, overdueBalance: 0, stats: { ...s.stats, money: 1000 } }));
    act(() => pressable(view, 'market-home-shared-room').props.onPress());
    expect(getState().rental?.tierId).toBe('shared-room');
    const sheet = view.renderer.root.findByType(AcquireSheet);
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.asset).toBe(studioNightArt[rentalSceneId('shared-room')].base);
    expect(sheet.props.cash).toEqual({ before: 1000, after: 955 });
    expect(JSON.stringify(view.renderer.toJSON())).not.toContain('Moved into the');
    view.unmount();
  });

  it('a refused move opens nothing', () => {
    const view = render((s) => ({ ...s, rental: undefined, overdueBalance: 0, stats: { ...s.stats, money: 0 } }));
    act(() => pressable(view, 'market-home-shared-room').props.onPress());
    expect(getState().rental).toBeUndefined();
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    view.unmount();
  });

  it('a step down is a plain move: no sheet', () => {
    const view = render((s) => ({ ...s, stats: { ...s.stats, money: 1000 }, rental: { tierId: 'rented-studio', startedWeek: 0 } }));
    act(() => pressable(view, 'market-home-shared-room').props.onPress());
    expect(getState().rental?.tierId).toBe('shared-room');
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    view.unmount();
  });
});

describe('inflation line', () => {
  it('is hidden under 1% and shown, neutral, from 1%', () => {
    const quiet = render((s) => ({ ...s, economy: { ...s.economy, priceIndex: 1.005 } as GameState['economy'] }));
    expect(quiet.renderer.root.findAll((n) => n.props.testID === 'market-inflation')).toHaveLength(0);
    quiet.unmount();
    const loud = render((s) => ({ ...s, economy: { ...s.economy, priceIndex: 1.04 } as GameState['economy'] }));
    expect(JSON.stringify(loud.renderer.toJSON())).toContain('Prices +4% from inflation');
    loud.unmount();
  });
});
