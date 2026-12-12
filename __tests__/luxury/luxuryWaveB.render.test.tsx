/**
 * Luxury, Stage 7 wave B (audit/S3.md §B11, §1.3, §1.4, §1.6). Presentation
 * only: every money assertion goes through the app's unchanged buy handler
 * (`purchaseLuxuryItem`), spied, not replaced.
 *
 *   - lots are catalogue cards: muted "Lot 01 · Entry" kicker, the price as the
 *     number, upkeep + prestige as one muted line, NO button on the card;
 *   - the detail sheet holds the one primary, and it reaches the same action;
 *   - the Collection tab is a cabinet: owned objects lit, unowned objects a
 *     tinted silhouette said as "Not owned"; the caption is "n / 12";
 *   - a buy worth >= MONEY_OUT_LARGE_SHARE of cash opens the AcquireSheet with
 *     the real cash before/after; a smaller one does not.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import LuxuryApp, {
  CABINET_GLOW_MAX,
  lotKicker,
  lotUpkeepLine,
  luxuryBuyGetsSheet,
} from '@/components/computer/LuxuryApp';
import AcquireSheet from '@/components/stage/AcquireSheet';
import * as cueModule from '@/utils/cue';
import AppStage from '@/components/stage/AppStage';
import EmptyState from '@/components/ui/EmptyState';
import Glow from '@/components/stage/Glow';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ConfirmDialog';
import { LUXURY_CATALOG } from '@/lib/luxury';
import { MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import * as LuxuryActions from '@/contexts/game/actions/LuxuryActions';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));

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
  const view = renderWithProviders(<Seed mutate={mutate}><LuxuryApp onBack={() => {}} /></Seed>);
  act(() => {});
  return view;
};

const withState = (money: number, luxuryItems: string[] = []) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money },
  luxuryItems,
  luxuryHoldings: Object.fromEntries(luxuryItems.map((id) => [id, { acquiredWeek: 0 }])),
});

const byTestID = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 520)); });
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
const primaries = (root: ReactTestInstance) =>
  root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');

const ENTRY = LUXURY_CATALOG[0];

afterEach(() => jest.restoreAllMocks());

describe('Browse: lots are catalogue cards', () => {
  it('kicker, price number and one muted line; no button on any card', () => {
    const view = render(withState(100_000_000));
    const root = view.renderer.root;
    expect(lotKicker(ENTRY)).toMatch(/^Lot 01 · [A-Z][a-z]+$/);
    expect(lotUpkeepLine(ENTRY)).toMatch(/^\$[\d,.KMB]+\/wk upkeep · \+\d+ prestige$/);

    const card = byTestID(root, `luxury-lot-${ENTRY.id}`)[0];
    const texts = card.findAll((n) => String(n.type) === 'Text').map((n) => [].concat(n.props.children).join(''));
    expect(texts).toEqual(expect.arrayContaining([lotKicker(ENTRY), ENTRY.name, lotUpkeepLine(ENTRY)]));
    // No per-card Buy: the card is ONE pressable, and no Button sits inside it.
    expect(card.findAllByType(Button)).toHaveLength(0);
    expect(card.findAll((n) => /^Buy /.test(String(n.props.accessibilityLabel ?? '')))).toHaveLength(0);
    // Nothing on the closed browse screen is a primary; no glow per card.
    expect(primaries(root)).toHaveLength(0);
    expect(card.findAllByType(Glow)).toHaveLength(0);
    // Card art downsamples on Android (S3 §1.6).
    const img = card.findAll((n) => String(n.type) === 'Image')[0];
    expect(img.props.resizeMethod).toBe('resize');
    view.unmount();
  });

  it('the detail sheet has ONE primary, and it reaches the same purchase action', async () => {
    const spy = jest.spyOn(LuxuryActions, 'purchaseLuxuryItem');
    const view = render(withState(ENTRY.price * 100));
    const root = view.renderer.root;
    press(byTestID(root, `luxury-lot-${ENTRY.id}`)[0]);
    const ps = primaries(root);
    expect(ps).toHaveLength(1);
    expect(ps[0].props.testID).toBe('luxury-sheet-buy');
    press(ps[0]);
    await settle();
    const dialog = root.findAllByType(ConfirmDialog).find((d) => d.props.visible)!;
    expect(dialog).toBeTruthy();
    act(() => { dialog.props.onConfirm(); });
    expect(spy).toHaveBeenCalledWith(expect.anything(), expect.any(Function), ENTRY.id);
    expect(getState().luxuryItems).toContain(ENTRY.id);
    view.unmount();
  });
});

describe('Collection: a lit cabinet', () => {
  it('owned objects are lit; unowned are dimmed and said as "Not owned"', () => {
    const owned = [LUXURY_CATALOG[0].id, LUXURY_CATALOG[3].id];
    const view = render(withState(1_000, owned));
    const root = view.renderer.root;
    tab(root, /Collection/);

    const stage = root.findAllByType(AppStage).find((s) => s.props.testID === 'luxury-cabinet-stage')!;
    expect(stage.props.number.format(stage.props.number.value)).toBe(`2 / ${LUXURY_CATALOG.length}`);

    for (const item of LUXURY_CATALOG) {
      const isOwned = owned.includes(item.id);
      const bay = byTestID(root, `luxury-plinth-${item.id}`)[0];
      expect(bay.props.accessibilityLabel).toBe(`${item.name}, ${isOwned ? 'owned' : 'Not owned'}`);
      const object = flatten(byTestID(root, `luxury-plinth-${item.id}-object`)[0].props.style);
      if (isOwned) {
        expect(object.tintColor).toBeUndefined();
        expect(root.findAll((n) => n.type === Glow && n.props.testID === `luxury-plinth-${item.id}-glow`)).toHaveLength(1);
      } else {
        // The art is an opaque 2:1 picture, so a tint made a slate box; an
        // unowned object is the same picture, dimmed (Stage 7B review S2).
        expect(object.tintColor).toBeUndefined();
        expect(object.opacity).toBeCloseTo(0.32);
      }
    }
    view.unmount();
  });

  it('empty: the cabinet of silhouettes IS the empty state (no EmptyState disc)', () => {
    const view = render(withState(1_000));
    const root = view.renderer.root;
    tab(root, /Collection/);
    expect(root.findAllByType(EmptyState)).toHaveLength(0);
    const stage = root.findAllByType(AppStage).find((s) => s.props.testID === 'luxury-cabinet-stage')!;
    expect(stage.props.number.format(0)).toBe(`0 / ${LUXURY_CATALOG.length}`);
    expect(root.findAll((n) => typeof n.type === 'string' && /^luxury-plinth-[a-z_]+$/.test(String(n.props.testID)))).toHaveLength(LUXURY_CATALOG.length);
    view.unmount();
  });

  it(`more than ${CABINET_GLOW_MAX} owned: the per-plinth glows go`, () => {
    const owned = LUXURY_CATALOG.slice(0, CABINET_GLOW_MAX + 1).map((i) => i.id);
    const view = render(withState(1_000, owned));
    const root = view.renderer.root;
    tab(root, /Collection/);
    expect(root.findAll((n) => n.type === Glow && /^luxury-plinth-/.test(String(n.props.testID)))).toHaveLength(0);
    view.unmount();
  });
});

describe('Buying: the AcquireSheet after a large buy only', () => {
  it('the threshold is MONEY_OUT_LARGE_SHARE of cash before the buy', () => {
    expect(luxuryBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE, 100)).toBe(true);
    expect(luxuryBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE - 0.01, 100)).toBe(false);
  });

  async function buy(view: View) {
    const root = view.renderer.root;
    press(byTestID(root, `luxury-lot-${ENTRY.id}`)[0]);
    press(primaries(root)[0]);
    await settle();
    const dialog = root.findAllByType(ConfirmDialog).find((d) => d.props.visible)!;
    act(() => { dialog.props.onConfirm(); });
    await settle();
  }

  it('a large buy opens the sheet with the art and the real cash before/after', async () => {
    const cash = ENTRY.price * 2;
    const view = render(withState(cash));
    await buy(view);
    expect(getState().stats.money).toBe(cash - ENTRY.price);
    const sheet = view.renderer.root.findAllByType(AcquireSheet)[0];
    expect(sheet).toBeTruthy();
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.title).toBe('Added to your collection');
    expect(sheet.props.cash).toEqual({ before: cash, after: cash - ENTRY.price });
    view.unmount();
  });

  it('a small buy keeps the toast and fires the money-out cue: no sheet', async () => {
    const spy = jest.spyOn(cueModule, 'cue');
    const view = render(withState(ENTRY.price * 100));
    await buy(view);
    expect(getState().luxuryItems).toContain(ENTRY.id);
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(spy).toHaveBeenCalledWith('moneyOut', expect.objectContaining({ amount: ENTRY.price, initiated: 'player' }));
    spy.mockRestore();
    view.unmount();
  });
});
