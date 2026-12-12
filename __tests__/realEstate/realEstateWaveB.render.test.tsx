/**
 * Stage 7 wave B, Real Estate (S3 B3, §1.3, §1.4, §1.6).
 *
 *   - a listing card draws the studio-night house kit (not the neon photo
 *     set), windows dark, with no filled button on the card and ONE muted
 *     effect line;
 *   - owned rows light the house's windows while somebody lives there and
 *     leave them dark while it stands empty;
 *   - an empty portfolio is the EmptyStage, its primary going to the listings;
 *   - a buy (or a move-in) that takes >= 5% of cash opens the AcquireSheet with
 *     the real cash before/after; a small one or a failed one does not.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, RealEstate } from '@/contexts/game/types';
import { colors } from '@/lib/config/theme';
import { PROPERTY_CATALOG } from '@/lib/realEstate/catalog';
import { getRentalTier } from '@/lib/realEstate/rentals';
import { studioNightArt } from '@/components/stage/studioNightArt';
import AcquireSheet from '@/components/stage/AcquireSheet';
import EmptyStage from '@/components/stage/EmptyStage';
import GlowMask from '@/components/stage/GlowMask';
import NumberHero from '@/components/ui/NumberHero';
import Button from '@/components/ui/Button';
import BuyPropertyModal from '@/components/realEstate/BuyPropertyModal';
import RealEstateApp, {
  acquireGetsSheet,
  listingEffectLine,
  listingSceneId,
  listingSpecLine,
  propertyOccupied,
} from '@/components/computer/RealEstateApp';
import { gameAlert } from '@/utils/gameAlert';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
/** The purchase moment opens MODAL_HANDOFF_MS after the buy modal closes (iOS modal handoff). */
const settleHandoff = () => act(async () => { await new Promise((r) => setTimeout(r, MODAL_HANDOFF_MS + 70)); });


jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn(),
}));
const alertMock = gameAlert as jest.MockedFunction<typeof gameAlert>;

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <RealEstateApp onBack={() => {}} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const tab = (root: ReactTestInstance, label: RegExp) =>
  press(
    root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && label.test(String(n.props.accessibilityLabel)),
    )[0],
  );
const byTestID = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props.testID === id);
const pressable = (root: ReactTestInstance, id: string) =>
  byTestID(root, id).find((n) => typeof n.props.onPress === 'function')!;

/** Every neon listing photo lived under assets/images/Real Estate/. */
const HOUSE_KIT = new Set(
  (['houseStudio', 'houseCondo', 'houseSuburban', 'houseTownhouse', 'housePenthouse', 'houseMansion'] as const).map(
    (k) => studioNightArt[k].base,
  ),
);

const catalog = (id: string) => PROPERTY_CATALOG.find((p) => p.id === id)!;

function owned(id: string, over: Partial<RealEstate> = {}): RealEstate {
  const c = catalog(id);
  return {
    ...c,
    owned: true,
    status: 'owner',
    purchasePrice: c.price,
    currentValue: c.price,
    condition: 90,
    purchasedWeek: 0,
    marketCycle: 'stable',
    ...over,
  };
}

beforeEach(() => alertMock.mockClear());

// ---- pure helpers -----------------------------------------------------------

describe('pure listing helpers', () => {
  it('maps each listing to a house-kit archetype by id, else by price', () => {
    expect(listingSceneId(catalog('studio-apt'))).toBe('houseStudio');
    expect(listingSceneId(catalog('mansion'))).toBe('houseMansion');
    expect(listingSceneId(catalog('penthouse'))).toBe('housePenthouse');
    for (const p of PROPERTY_CATALOG) expect(HOUSE_KIT.has(studioNightArt[listingSceneId(p)].base)).toBe(true);
  });

  it('occupied = your home or a paying tenant; vacant and idle are dark', () => {
    expect(propertyOccupied(owned('duplex', { currentResidence: true }))).toBe(true);
    expect(propertyOccupied(owned('duplex', { status: 'rented', tenant: { id: 't', name: 'T', satisfaction: 70, movedInWeek: 0, weeklyRent: 400 } }))).toBe(true);
    expect(propertyOccupied(owned('duplex', { status: 'rented' }))).toBe(false);
    expect(propertyOccupied(owned('duplex'))).toBe(false);
  });

  it('spec line from the listing; a commercial unit shows no bedrooms', () => {
    expect(listingSpecLine(catalog('sub-house'))).toBe('3 bd · 2 ba · 1,850 sqft');
    expect(listingSpecLine(catalog('studio-apt'))).toBe('Studio · 1 ba · 520 sqft');
    expect(listingSpecLine(catalog('warehouse'))).not.toMatch(/bd|ba/);
  });

  it('the effects are ONE line, labelled "as your home"', () => {
    expect(listingEffectLine(catalog('studio-apt'))).toBe('As your home: +3 comfort, +2 energy');
    expect(listingEffectLine(catalog('warehouse'))).not.toMatch(/comfort/);
  });

  it('the sheet threshold is 5% of cash before the buy', () => {
    expect(acquireGetsSheet(5_000, 100_000)).toBe(true);
    expect(acquireGetsSheet(4_999, 100_000)).toBe(false);
    expect(acquireGetsSheet(0, 100_000)).toBe(false);
  });
});

// ---- listings --------------------------------------------------------------

describe('Browse: a listing is the house kit, not a neon photo, and carries no button', () => {
  it('draws a house-kit asset with no lit windows, the price as a white NumberHero, one chip', () => {
    const { root, unmount } = mount(createTestGameState({ stats: { ...createTestGameState().stats, money: 1_000 } }));
    tab(root, /Browse/);
    for (const p of PROPERTY_CATALOG) {
      const art = byTestID(root, `realestate-listing-${p.id}-art`)[0];
      expect(art).toBeDefined();
      expect(HOUSE_KIT.has(art.props.source)).toBe(true);
      expect(art.props.resizeMethod).toBe('resize');
      const price = root.findAllByType(NumberHero).find((n) => n.props.testID === `realestate-listing-${p.id}-price`)!;
      expect(price.props.size).toBe('large');
      expect(price.props.tint).toBeUndefined();
    }
    // A listing has nobody living in it: no mask is lit anywhere on the tab.
    for (const m of root.findAllByType(GlowMask)) {
      expect(m.props.parts.every((part: { active: boolean }) => !part.active)).toBe(true);
    }
    unmount();
  });

  it('no filled button per card: the card itself is the only control, and Buy lives on the listing page', () => {
    const { root, unmount } = mount(createTestGameState());
    tab(root, /Browse/);
    const card = byTestID(root, 'realestate-listing-duplex')[0];
    expect(card.findAllByType(Button)).toHaveLength(0);
    const buttons = card.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button',
    );
    expect(buttons).toHaveLength(1);
    expect(String(buttons[0].props.accessibilityLabel)).not.toMatch(/^Buy /);
    expect(root.findAll((n) => typeof n.type === 'string' && /^Buy /.test(String(n.props.accessibilityLabel)))).toHaveLength(0);

    press(pressable(root, 'realestate-listing-duplex'));
    const buy = root.findAllByType(Button).find((b) => b.props.testID === 'realestate-detail-buy')!;
    expect(buy.props.emphasis).toBe('primary');
    unmount();
  });

  it('the effect line is one muted line, not a row of green chips', () => {
    const { root, unmount } = mount(createTestGameState());
    tab(root, /Browse/);
    const lines = byTestID(root, 'realestate-listing-studio-apt-effects').filter((n) => typeof n.type === 'string');
    expect(lines).toHaveLength(1);
    const style = [lines[0].props.style].flat(Infinity).reduce((a: object, s: object) => ({ ...a, ...s }), {}) as { color?: string };
    expect([colors.dark.textMuted, colors.light.textMuted]).toContain(style.color);
    expect(lines[0].props.numberOfLines).toBe(1);
    unmount();
  });
});

// ---- portfolio -------------------------------------------------------------

describe('Portfolio: occupied houses are lit, vacant ones dark; nothing owned is the EmptyStage', () => {
  it('row thumbs: your home lit, an untenanted rental dark', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      realEstate: [
        owned('mansion', { currentResidence: true }),
        owned('duplex', { status: 'rented', rentMode: 'longTerm' }),
        owned('sub-house', { status: 'rented', rentMode: 'longTerm', tenant: { id: 't', name: 'Ana', satisfaction: 70, movedInWeek: 0, weeklyRent: 900 } }),
      ],
      stats: { ...base.stats, money: 10_000 },
    });
    const { root, unmount } = mount(state);
    const thumb = (id: string) => root.findAllByType(GlowMask).find((m) => m.props.testID === `realestate-row-${id}-art`)!;
    // The vacant duplex is the "needs attention" lead; its row still renders.
    expect(thumb('mansion').props.parts[0].active).toBe(true);
    expect(thumb('sub-house').props.parts[0].active).toBe(true);
    expect(thumb('duplex').props.parts[0].active).toBe(false);
    expect(root.findAllByType(EmptyStage)).toHaveLength(0);
    unmount();
  });

  it('an empty portfolio renders the EmptyStage, whose primary opens the listings', () => {
    const { root, unmount } = mount(createTestGameState());
    const empty = root.findAllByType(EmptyStage);
    expect(empty).toHaveLength(1);
    expect(empty[0].props.line).toBe('Your first place goes here');
    act(() => { empty[0].props.action.onPress(); });
    expect(byTestID(root, 'realestate-listing-studio-apt').length).toBeGreaterThan(0);
    unmount();
  });
});

// ---- the buy moment --------------------------------------------------------

function buyStudio(root: ReactTestInstance, tier: 'cash' | 'standard' = 'cash') {
  tab(root, /Browse/);
  press(pressable(root, 'realestate-listing-studio-apt'));
  press(pressable(root, 'realestate-detail-buy'));
  const modal = root.findByType(BuyPropertyModal);
  expect(modal.props.visible).toBe(true);
  act(() => { modal.props.onConfirm({ tier, term: '30y', asResidence: true }); });
}

const sheet = (root: ReactTestInstance) => root.findAllByType(AcquireSheet).find((s) => s.props.testID === 'realestate-acquire');

describe('Buy: the AcquireSheet after a large successful purchase only', () => {
  it('a cash buy worth >= 5% of cash opens the sheet with the house, lit windows, real cash before/after', async () => {
    const base = createTestGameState();
    const { root, unmount } = mount(createTestGameState({ stats: { ...base.stats, money: 200_000 } }));
    buyStudio(root);
    // Not in the same commit as the buy modal closing.
    expect(sheet(root)?.props.visible ?? false).toBe(false);
    await settleHandoff();
    const s = sheet(root)!;
    expect(s).toBeDefined();
    expect(s.props.visible).toBe(true);
    expect(s.props.title).toBe('Keys are yours');
    expect(s.props.asset).toBe(studioNightArt.houseStudio.base);
    expect(s.props.masks.length).toBeGreaterThan(0);
    expect(s.props.masks.every((m: { part: string; active: boolean }) => m.part === 'window' && m.active)).toBe(true);
    expect(s.props.cash).toEqual({ before: 200_000, after: 105_000 });
    expect(alertMock).not.toHaveBeenCalledWith('Keys are yours', expect.anything());
    act(() => { s.props.onDone(); });
    expect(sheet(root)!.props.visible).toBe(false);
    unmount();
  });

  it('a buy under 5% of cash gets no sheet (the existing confirmation instead)', () => {
    const base = createTestGameState();
    const { root, unmount } = mount(createTestGameState({ stats: { ...base.stats, money: 5_000_000 } }));
    buyStudio(root);
    expect(sheet(root)).toBeUndefined();
    expect(alertMock).toHaveBeenCalledWith('Keys are yours', expect.any(String));
    unmount();
  });

  it('a refused buy gets no sheet and keeps its alert', () => {
    const base = createTestGameState();
    const { root, unmount } = mount(createTestGameState({ stats: { ...base.stats, money: 1_000 } }));
    buyStudio(root);
    expect(sheet(root)).toBeUndefined();
    expect(alertMock).toHaveBeenCalledWith('Purchase', expect.any(String));
    unmount();
  });
});

describe('Rent: "Moved in" on the same sheet when the first week is >= 5% of cash', () => {
  const tier = getRentalTier('shared-room')!;
  const rent = (root: ReactTestInstance) => {
    tab(root, /Rent/);
    press(root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === `Rent the ${tier.name}`)[0]);
  };

  it('a large first week opens the sheet with the real charge', () => {
    const base = createTestGameState();
    const { root, unmount } = mount(createTestGameState({ stats: { ...base.stats, money: 500 }, rental: undefined }));
    rent(root);
    const s = sheet(root)!;
    expect(s).toBeDefined();
    expect(s.props.title).toBe('Moved in');
    expect(s.props.cash).toEqual({ before: 500, after: 500 - tier.weeklyRent });
    expect(s.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    unmount();
  });

  it('a small one keeps the existing confirmation, no sheet', () => {
    const base = createTestGameState();
    const { root, unmount } = mount(createTestGameState({ stats: { ...base.stats, money: 100_000 }, rental: undefined }));
    rent(root);
    expect(sheet(root)).toBeUndefined();
    expect(alertMock).toHaveBeenCalledWith('Moved in', expect.any(String));
    unmount();
  });
});
