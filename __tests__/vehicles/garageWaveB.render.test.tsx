/**
 * Garage, Stage 7 wave B (audit/S3.md §B10, §1.3, §1.4, §1.6). Presentation
 * only: every purchase goes through the app's unchanged handler
 * (`purchaseVehicleWithAutoLoan`), and the licence gate is the same one.
 *
 *   - dealership cards stay at full brightness without a licence; the
 *     requirement is ONE banner on top and a lock + disabled state on Buy only;
 *   - the car stands on the slate plinth (stage, detail and every card), its
 *     wheels on the plinth's far rim, under the stage caption, no glow per card;
 *   - condition and fuel are two neutral bars, amber / red only when low, with
 *     the word;
 *   - an empty garage is the EmptyStage, its primary goes to the Dealership;
 *   - a buy worth >= MONEY_OUT_LARGE_SHARE of cash ends on the AcquireSheet
 *     with the real cash before/after; a smaller one does not; a failure keeps
 *     its gameAlert.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import VehicleApp, { vehicleBuyGetsSheet, vitalTone } from '@/components/computer/VehicleApp';
import CarOnPlinth, { carOnPlinthLayout, VEHICLE_GROUND_LINE } from '@/components/vehicles/CarOnPlinth';
import BuyVehicleModal from '@/components/vehicles/BuyVehicleModal';
import AcquireSheet from '@/components/stage/AcquireSheet';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import NumberHero from '@/components/ui/NumberHero';
import Button from '@/components/ui/Button';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MODAL_HANDOFF_MS, MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { accent, getThemeColors } from '@/lib/config/theme';
import { VEHICLE_TEMPLATES, createVehicleFromTemplate, getVehicleTemplate } from '@/lib/vehicles/vehicles';
import { VEHICLES_ART } from '@/lib/content/lifeArtAssets';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Vehicle } from '@/contexts/game/types';
import * as VehicleActions from '@/contexts/game/actions/VehicleActions';
import { gameAlert } from '@/utils/gameAlert';
import { formatMoney } from '@/utils/moneyFormatting';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
/** The purchase moment opens MODAL_HANDOFF_MS after the buy modal closes (iOS modal handoff). */
const settleHandoff = () => act(async () => { await new Promise((r) => setTimeout(r, MODAL_HANDOFF_MS + 70)); });


jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));

jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn(),
}));

// Icons render as their name, so a lock is findable as type 'Lock'.
jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

let getState: () => GameState;
function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}

type View = ReturnType<typeof renderWithProviders>;
const render = (mutate: (s: GameState) => GameState): View => {
  const view = renderWithProviders(<Seed mutate={mutate}><VehicleApp onBack={() => {}} /></Seed>);
  act(() => {});
  return view;
};

const SEDAN = getVehicleTemplate('economy_sedan')!;
const car = (id: string, over: Partial<Vehicle> = {}): Vehicle => ({
  ...createVehicleFromTemplate(getVehicleTemplate(id)!, 0),
  ...over,
});

const withState = (over: { money: number; license?: boolean; vehicles?: Vehicle[] }) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money: over.money, reputation: 100 },
  hasDriversLicense: over.license ?? true,
  hasPilotLicense: true,
  vehicles: over.vehicles ?? [],
  activeVehicleId: over.vehicles?.[0]?.id,
  loans: [],
});

const byTestID = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const tab = (root: ReactTestInstance, label: RegExp) =>
  press(
    root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && label.test(String(n.props.accessibilityLabel)),
    )[0],
  );
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
const textOf = (n: ReactTestInstance) => ([] as unknown[]).concat(n.props.children).join('');
const buyButton = (root: ReactTestInstance, id: string) =>
  root.findAllByType(Button).find((b) => b.props.testID === `dealer-buy-${id}`)!;
const theme = () => getThemeColors(!!getState().settings?.darkMode);

beforeEach(() => (gameAlert as jest.Mock).mockClear());
afterEach(() => jest.restoreAllMocks());

describe('Dealership without a licence', () => {
  it('cards keep full brightness; one banner on top; every Buy is locked and disabled', () => {
    const view = render(withState({ money: 1_000_000, license: false }));
    const root = view.renderer.root;
    tab(root, /Dealership/);

    // ONE banner, and it comes before every card.
    const banners = byTestID(root, 'vehicle-license-banner');
    expect(banners).toHaveLength(1);

    for (const t of VEHICLE_TEMPLATES) {
      const card = byTestID(root, `dealer-card-${t.id}`)[0];
      expect(card).toBeTruthy();
      // Nothing inside the card is faded: no opacity under 1 on any node.
      const faded = card.findAll((n) => typeof n.type === 'string' && Number(flatten(n.props.style).opacity ?? 1) < 1);
      expect(faded).toHaveLength(0);
      // The card itself is not a (disabled) button; the lock is on Buy only.
      expect(card.props.accessibilityRole).toBeUndefined();
      const buy = buyButton(root, t.id);
      expect(buy.props.disabled).toBe(true);
      expect(buy.props.emphasis).toBe('secondary');
      expect((buy.props.icon as React.ReactElement).type).toBe('Lock');
      // VoiceOver hears why it is disabled, not just "Buy".
      expect(buy.props.accessibilityLabel).toMatch(/license needed|locked/);
    }
    view.unmount();
  });

  it('with a licence the Buy is live, unlocked, tonal, and opens the financing sheet', () => {
    const view = render(withState({ money: 1_000_000 }));
    const root = view.renderer.root;
    tab(root, /Dealership/);
    expect(byTestID(root, 'vehicle-license-banner')).toHaveLength(0);
    const buy = buyButton(root, SEDAN.id);
    expect(buy.props.disabled).toBe(false);
    expect((buy.props.icon as React.ReactElement).type).not.toBe('Lock');
    // No card holds a primary: the financing sheet owns it.
    const card = byTestID(root, `dealer-card-${SEDAN.id}`)[0];
    expect(card.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary')).toHaveLength(0);
    press(buy);
    expect(root.findAllByType(BuyVehicleModal)[0].props.visible).toBe(true);
    view.unmount();
  });

  it('a card is the car on its plinth, the name, the price and one muted spec line; no glow', () => {
    const view = render(withState({ money: 1_000_000 }));
    const root = view.renderer.root;
    tab(root, /Dealership/);
    const card = byTestID(root, `dealer-card-${SEDAN.id}`)[0];
    expect(card.findAllByType(CarOnPlinth)).toHaveLength(1);
    expect(card.findAllByType(Glow)).toHaveLength(0);
    const texts = card.findAll((n) => String(n.type) === 'Text').map(textOf);
    expect(texts).toEqual(expect.arrayContaining([SEDAN.name, formatMoney(SEDAN.price)]));
    const spec = byTestID(root, `dealer-spec-${SEDAN.id}`)[0];
    expect(textOf(spec)).toMatch(new RegExp(`^${SEDAN.type} · ${SEDAN.maxSpeed} mph · \\$[\\d,]+/wk upkeep`));
    // Card art downsamples on Android (S3 §1.6).
    for (const img of card.findAll((n) => String(n.type) === 'Image')) expect(img.props.resizeMethod).toBe('resize');
    view.unmount();
  });
});

describe('The car stands on the plinth', () => {
  it('the garage stage holds the active car on plinthWide, under the caption', () => {
    const view = render(withState({ money: 50_000, vehicles: [car('sports_coupe')] }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    const stage = root.findAllByType(AppStage).find((s) => s.props.testID === 'vehicle-stage')!;
    // No source: the car is a child, not the stage's art, so the number
    // caption sits above it and never on it.
    expect(stage.props.source).toBeUndefined();
    expect(stage.props.number.label).toBe('Fleet value');
    const pair = stage.findAllByType(CarOnPlinth)[0];
    expect(pair.props.id).toBe('sports_coupe');
    const host = stage.findAll((n) => typeof n.type === 'string');
    const captionAt = host.indexOf(stage.findAllByType(NumberHero)[0].findAll((n) => typeof n.type === 'string')[0]);
    const carAt = host.indexOf(byTestID(stage, 'vehicle-stage-car')[0]);
    expect(captionAt).toBeGreaterThanOrEqual(0);
    expect(carAt).toBeGreaterThan(captionAt);

    // Plinth behind, car in front, wheels on the far rim.
    const plinth = byTestID(stage, 'vehicle-stage-car-plinth')[0];
    const frame = byTestID(stage, 'vehicle-stage-car-car')[0];
    expect(plinth.props.source).toBe(studioNightArt.plinthWide.base);
    expect(host.indexOf(frame)).toBeGreaterThan(host.indexOf(plinth));
    const f = flatten(frame.props.style);
    const p = flatten(plinth.props.style);
    const width = Number(p.width);
    const L = carOnPlinthLayout(width, 'sports_coupe');
    expect(Number(f.top) + Number(f.height)).toBeCloseTo(L.farRim, 5);
    // The car overlaps the plinth's box (it stands ON it, not above it).
    expect(Number(f.top) + Number(f.height)).toBeGreaterThan(Number(p.top));
    expect(frame.findAll((n) => String(n.type) === 'Image')[0].props.source).toBe(VEHICLES_ART.sports_coupe);
    view.unmount();
  });

  it('every bake has a measured ground line, so no car floats', () => {
    for (const id of Object.keys(VEHICLES_ART)) expect(VEHICLE_GROUND_LINE[id]).toBeGreaterThan(0.6);
    // The layout puts the wheels exactly on the far rim for every one.
    for (const id of Object.keys(VEHICLES_ART)) {
      const L = carOnPlinthLayout(240, id);
      expect(L.wheelLine).toBeCloseTo(L.farRim, 5);
      expect(L.plinth.top).toBeGreaterThan(-L.plinth.size);
    }
  });
});

describe('Condition and fuel: two neutral bars, coloured only when low', () => {
  it('the ladder', () => {
    expect(vitalTone('fuel', 80, 'N')).toEqual({ color: 'N', word: null, textColor: null });
    expect(vitalTone('fuel', 30, 'N')).toMatchObject({ color: accent.warning, word: 'Low' });
    expect(vitalTone('fuel', 10, 'N')).toMatchObject({ color: accent.danger, word: 'Very low', textColor: accent.dangerText });
    expect(vitalTone('condition', 90, 'N').word).toBeNull();
    expect(vitalTone('condition', 50, 'N')).toMatchObject({ color: accent.warning, word: 'Worn' });
    expect(vitalTone('condition', 20, 'N')).toMatchObject({ color: accent.danger, word: 'Needs repair' });
  });

  it('a healthy car: both bars and values neutral, no word', () => {
    const view = render(withState({ money: 50_000, vehicles: [car('economy_sedan', { condition: 95, fuelLevel: 90 })] }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    for (const kind of ['condition', 'fuel']) {
      const row = byTestID(root, `vehicle-vital-${kind}`)[0];
      const bar = row.findAll((n) => n.props.accessibilityRole === 'progressbar' && typeof n.type === 'string')[0];
      const fill = bar.findAll((n) => typeof n.type === 'string' && n !== bar)[0];
      expect(flatten(fill.props.style).backgroundColor).toBe(theme().textSecondary);
      const value = byTestID(root, `vehicle-vital-${kind}-value`)[0];
      expect(flatten(value.props.style).color).toBe(theme().textSecondary);
      expect(textOf(value)).toMatch(/^\d+%$/);
    }
    view.unmount();
  });

  it('a low car: the bars turn amber / red and say the word', () => {
    const view = render(withState({ money: 50_000, vehicles: [car('economy_sedan', { condition: 50, fuelLevel: 10 })] }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    const cond = byTestID(root, 'vehicle-vital-condition-value')[0];
    const fuel = byTestID(root, 'vehicle-vital-fuel-value')[0];
    expect(textOf(cond)).toBe('Worn · 50%');
    expect(flatten(cond.props.style).color).toBe(accent.warning);
    expect(textOf(fuel)).toBe('Very low · 10%');
    expect(flatten(fuel.props.style).color).toBe(accent.dangerText);
    view.unmount();
  });
});

describe('Your Vehicles rows', () => {
  // Acceptance §4: beside the Active chip the model name cut to "Compact Hatchb…".
  it('the model name may take two lines rather than truncating', () => {
    const view = render(withState({ money: 50_000, vehicles: [car('compact_hatchback')] }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    const names = root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('fleet-name-') && typeof n.type === 'string');
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n.props.numberOfLines).toBe(2);
    view.unmount();
  });
});

describe('Empty garage', () => {
  it('is the EmptyStage, and its one primary goes to the Dealership', () => {
    const view = render(withState({ money: 50_000 }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    const empty = root.findAllByType(EmptyStage)[0];
    expect(empty).toBeTruthy();
    expect(empty.props.line).toBe('Your first car goes here');
    expect(empty.props.action.label).toBe('Go to Dealership');
    expect(root.findAllByType(AppStage)).toHaveLength(0);
    act(() => { empty.props.action.onPress(); });
    expect(byTestID(root, `dealer-card-${SEDAN.id}`)).toHaveLength(1);
    view.unmount();
  });

  it('without a licence the banner yields the primary to the EmptyStage', () => {
    const view = render(withState({ money: 50_000, license: false }));
    const root = view.renderer.root;
    tab(root, /Garage/);
    const primaries = root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries.map((b) => b.props.label)).toEqual(['Go to Dealership']);
    view.unmount();
  });
});

describe('Buying: the AcquireSheet after a large buy only', () => {
  it('the threshold is MONEY_OUT_LARGE_SHARE of cash before the buy', () => {
    expect(vehicleBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE, 100)).toBe(true);
    expect(vehicleBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE - 0.01, 100)).toBe(false);
    expect(vehicleBuyGetsSheet(0, 100)).toBe(false);
  });

  function buy(view: View, id = SEDAN.id) {
    const root = view.renderer.root;
    tab(root, /Dealership/);
    press(buyButton(root, id));
    const modal = root.findAllByType(BuyVehicleModal)[0];
    act(() => { modal.props.onConfirm('cash', '5y'); });
  }

  it('a large buy opens the sheet with the car art and the real cash before/after', async () => {
    const spy = jest.spyOn(VehicleActions, 'purchaseVehicleWithAutoLoan');
    const cash = 50_000;
    const view = render(withState({ money: cash }));
    buy(view);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(getState().stats.money).toBe(cash - SEDAN.price);
    expect(gameAlert).not.toHaveBeenCalled();
    await settleHandoff();
    const sheet = view.renderer.root.findAllByType(AcquireSheet)[0];
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.title).toBe('New ride');
    expect(sheet.props.asset).toBe(VEHICLES_ART[SEDAN.id]);
    expect(sheet.props.cash).toEqual({ before: cash, after: cash - SEDAN.price });
    expect(sheet.props.stats[0]).toEqual({ label: 'Paid today', value: formatMoney(SEDAN.price) });
    // It replaces the old alert.
    expect(gameAlert).not.toHaveBeenCalled();
    view.unmount();
  });

  it('a small buy: no sheet, no alert, the garage shows the car inline', () => {
    const cash = SEDAN.price / MONEY_OUT_LARGE_SHARE * 10;
    const view = render(withState({ money: cash }));
    buy(view);
    expect((getState().vehicles ?? []).map((v) => v.id)).toContain(SEDAN.id);
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(gameAlert).not.toHaveBeenCalled();
    const stage = view.renderer.root.findAllByType(AppStage).find((s) => s.props.testID === 'vehicle-stage')!;
    expect(stage.findAllByType(CarOnPlinth)[0].props.id).toBe(SEDAN.id);
    view.unmount();
  });

  it('a refused buy keeps its gameAlert and opens no sheet', () => {
    const view = render(withState({ money: 1_000 }));
    buy(view);
    expect(gameAlert).toHaveBeenCalledWith('Purchase', expect.any(String));
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(getState().vehicles).toHaveLength(0);
    view.unmount();
  });
});
