/**
 * Travel, Stage 7 wave C (audit/S3.md §B7, §1.3, §1.5, §1.6). Presentation
 * only: booking still goes through `travelTo` behind the same confirm alert,
 * and every refusal / confirmation that gates money keeps its gameAlert.
 *
 *   - destination cards are Airbnb cards: the art bleeds to the card's top
 *     edge at full width (`resizeMethod="resize"`), no button and no glow
 *     inside the card, the fare · length as the one white number, and the
 *     passport requirement as a small lock + muted "Passport" (no chip);
 *   - My Trip is a boarding pass: the destination code as a NumberHero,
 *     dates in game weeks, a dashed four-sided perforation;
 *   - a booking worth >= MONEY_OUT_LARGE_SHARE of cash ends on the
 *     AcquireSheet ("Bon voyage") with the real cash before/after; a smaller
 *     one gets the `moneyOut` cue and an inline line instead.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import TravelApp, { bookingGetsMoment } from '@/components/computer/TravelApp';
import AcquireSheet from '@/components/stage/AcquireSheet';
import Glow from '@/components/stage/Glow';
import NumberHero from '@/components/ui/NumberHero';
import Chip from '@/components/ui/Chip';
import Button from '@/components/ui/Button';
import { MODAL_HANDOFF_MS, MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { getThemeColors } from '@/lib/config/theme';
import { DESTINATIONS } from '@/lib/travel/destinations';
import { TRAVEL_ART } from '@/lib/content/lifeArtAssets';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { gameAlert } from '@/utils/gameAlert';
import { cue } from '@/utils/cue';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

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

jest.mock('@/utils/cue', () => ({
  ...jest.requireActual('@/utils/cue'),
  cue: jest.fn(),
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
  const view = renderWithProviders(<Seed mutate={mutate}><TravelApp onBack={() => {}} /></Seed>);
  act(() => {});
  return view;
};

const withMoney = (money: number, over: Partial<GameState> = {}) => (s: GameState): GameState => ({
  ...s,
  ...over,
  stats: { ...s.stats, money, happiness: 80, energy: 80 },
});

const host = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.props.testID === testID && typeof n.type === 'string');
const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}
/** Host / mocked-icon nodes carry their name as a string type. */
const isType = (n: ReactTestInstance, name: string) => (n.type as unknown) === name;
const textOf = (n: ReactTestInstance) => ([] as unknown[]).concat(n.props.children).join('');
const theme = () => getThemeColors(!!getState().settings?.darkMode);
const ONE_SIDED = /border(Left|Right|Top|Bottom)Width/;

beforeEach(() => {
  (gameAlert as jest.Mock).mockClear();
  (cue as jest.Mock).mockClear();
});

describe('Destination cards (Airbnb)', () => {
  it('art at the top edge, full width; no button and no glow inside; the price is the white number', () => {
    const view = render(withMoney(100_000));
    const root = view.renderer.root;
    for (const d of DESTINATIONS) {
      const card = host(root, `travel-card-${d.id}`)[0];
      expect(card).toBeTruthy();
      // The card opens the detail itself; nothing inside it is a button.
      expect(card.props.accessibilityRole).toBe('button');
      const inner = card.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button');
      expect(inner.filter((n) => n !== card)).toHaveLength(0);
      expect(card.findAllByType(Button)).toHaveLength(0);
      // No glow per card (S3 §1.6).
      expect(card.findAllByType(Glow)).toHaveLength(0);

      // The card has no padding, so the art frame (its first child) bleeds to
      // the top edge; the frame and the image are full width.
      const cardStyle = flatten(typeof card.props.style === 'function' ? card.props.style({ pressed: false }) : card.props.style);
      expect(cardStyle.padding).toBeUndefined();
      expect(cardStyle.overflow).toBe('hidden');
      const art = host(card, `travel-card-art-${d.id}`)[0];
      expect(art).toBeTruthy();
      expect(art.props.source).toBe(TRAVEL_ART[d.id]);
      expect(art.props.resizeMethod).toBe('resize');
      expect(flatten(art.props.style).width).toBe('100%');
      const frame = art.parent!;
      expect(flatten(frame.props.style).width).toBe('100%');

      // "$X · N wk" in white (theme.text), never green.
      const price = host(card, `travel-card-price-${d.id}`)[0];
      expect(textOf(price)).toMatch(/^\$[\d,.KM]+ · \d+ wks?$/);
      expect(flatten(price.props.style).color).toBe(theme().text);
    }
    view.unmount();
  });

  it('the passport requirement is a small lock + muted "Passport", no chip', () => {
    const view = render(withMoney(100_000));
    const root = view.renderer.root;
    const international = DESTINATIONS.filter((d) => d.requirements?.items?.includes('passport'));
    expect(international.length).toBeGreaterThan(0);
    for (const d of international) {
      const card = host(root, `travel-card-${d.id}`)[0];
      expect(card.findAllByType(Chip)).toHaveLength(0);
      const pass = host(card, `travel-card-passport-${d.id}`)[0];
      expect(pass.findAll((n) => isType(n, 'Lock'))).toHaveLength(1);
      const word = pass.findAll((n) => isType(n, 'Text') && textOf(n) === 'Passport')[0];
      expect(flatten(word.props.style).color).toBe(theme().textMuted);
      // No fill behind it.
      expect(flatten(pass.props.style).backgroundColor).toBeUndefined();
    }
    // A domestic card says nothing about a passport.
    const local = host(root, 'travel-card-local_resort')[0];
    expect(host(local, 'travel-card-passport-local_resort')).toHaveLength(0);
    view.unmount();
  });
});

describe('My Trip: the boarding pass', () => {
  it('shows the destination code as a NumberHero, the game weeks, and a four-sided perforation', () => {
    const view = render((s) => ({
      ...withMoney(10_000)(s),
      weeksLived: 300,
      lifeStartWeek: 0,
      travel: {
        ...s.travel,
        visitedDestinations: [],
        passportOwned: true,
        businessOpportunities: {},
        travelHistory: [],
        currentTrip: { destinationId: 'paris', startWeek: 299, returnWeek: 301 },
      },
    }));
    const root = view.renderer.root;
    // The seed lands after the first render, so open the tab by hand.
    press(root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && /My Trip/.test(String(n.props.accessibilityLabel)),
    )[0]);
    const pass = host(root, 'travel-pass')[0];
    expect(pass).toBeTruthy();
    const code = root.findAllByType(NumberHero).find((n) => n.props.testID === 'travel-pass-code')!;
    expect(code).toBeTruthy();
    expect(code.props.format(0)).toBe('CDG');
    expect(code.props.size ?? 'hero').toBe('hero');
    expect(pass.findAll((n) => isType(n, 'Text') && textOf(n) === 'CDG').length).toBeGreaterThan(0);
    // Dates are weeks of this life (formatLifeWeek, IM4-02): absolute 299
    // on a life that began at 0 is its 300th week.
    const all = pass.findAll((n) => isType(n, 'Text')).map(textOf).join('|');
    expect(all).toContain('Week 300');
    expect(all).toContain('Week 302');
    // The perforation: dashed, drawn on all four sides, never one-sided.
    const perf = flatten(host(root, 'travel-pass-perforation')[0].props.style);
    expect(perf.borderStyle).toBe('dashed');
    expect(perf.borderWidth).toBeGreaterThan(0);
    expect(Object.keys(perf).some((k) => ONE_SIDED.test(k))).toBe(false);
    view.unmount();
  });
});

describe('Booking: the moment after a big booking only; refusals unchanged', () => {
  it('the threshold is the shared MONEY_OUT_LARGE_SHARE rule', () => {
    expect(bookingGetsMoment(100 * MONEY_OUT_LARGE_SHARE, 100)).toBe(true);
    expect(bookingGetsMoment(100 * MONEY_OUT_LARGE_SHARE - 0.01, 100)).toBe(false);
    expect(bookingGetsMoment(0, 100)).toBe(false);
  });

  function book(view: View, id = 'local_resort') {
    const root = view.renderer.root;
    press(host(root, `travel-card-${id}`)[0]);
    const btn = root.findAllByType(Button).find((b) => b.props.testID === 'travel-book')!;
    expect(btn.props.emphasis).toBe('primary');
    press(btn);
    // The confirm alert that gates the money is unchanged.
    expect(gameAlert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = (gameAlert as jest.Mock).mock.calls[0];
    expect(title).toBe('Travel to Local Resort?');
    expect(buttons.map((b: { text: string }) => b.text)).toEqual(['Cancel', 'Book trip']);
    return buttons as { text: string; onPress?: () => void }[];
  }

  it('a big booking opens AcquireSheet ("Bon voyage") with the real cash before/after', async () => {
    const cash = 2_000;
    const view = render(withMoney(cash));
    const buttons = book(view);
    act(() => { buttons[1].onPress!(); });
    const after = getState().stats.money;
    const fare = cash - after;
    expect(fare).toBeGreaterThan(0);
    expect(getState().travel?.currentTrip?.destinationId).toBe('local_resort');
    // Not before the handoff (iOS modal freeze).
    expect(view.renderer.root.findAllByType(AcquireSheet)[0].props.visible).toBe(false);
    await settleHandoff();
    const sheet = view.renderer.root.findAllByType(AcquireSheet)[0];
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.title).toBe('Bon voyage');
    expect(sheet.props.asset).toBe(TRAVEL_ART.local_resort);
    expect(sheet.props.cash).toEqual({ before: cash, after });
    // No success alert on top of the moment.
    expect(gameAlert).toHaveBeenCalledTimes(1);
    expect(cue).not.toHaveBeenCalledWith('moneyOut', expect.anything());
    view.unmount();
  });

  it('a small booking: no sheet, the moneyOut cue and an inline line', async () => {
    const cash = 10_000_000;
    const view = render(withMoney(cash));
    const buttons = book(view);
    act(() => { buttons[1].onPress!(); });
    await settleHandoff();
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(cue).toHaveBeenCalledWith('moneyOut', expect.objectContaining({ amount: cash - getState().stats.money, cash }));
    const line = host(view.renderer.root, 'travel-booked-line')[0];
    expect(line.findAll((n) => isType(n, 'Text')).map(textOf).join('')).toMatch(/^Booked Local Resort · \$/);
    expect(gameAlert).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('Cancel charges nothing and opens nothing', async () => {
    const cash = 2_000;
    const view = render(withMoney(cash));
    const buttons = book(view);
    expect(buttons[0].onPress).toBeUndefined();
    await settleHandoff();
    expect(getState().stats.money).toBe(cash);
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    view.unmount();
  });

  it('a destination you cannot afford keeps Book disabled with its reason', () => {
    const view = render(withMoney(10));
    press(host(view.renderer.root, 'travel-card-local_resort')[0]);
    const btn = view.renderer.root.findAllByType(Button).find((b) => b.props.testID === 'travel-book')!;
    expect(btn.props.disabled).toBe(true);
    expect(btn.props.label).toBe('Not enough cash');
    view.unmount();
  });

  it('the passport purchase keeps its confirm alert', () => {
    const view = render(withMoney(100_000));
    const passportBtn = view.renderer.root.findAll(
      (n) => typeof n.type === 'string' && /Purchase passport/.test(String(n.props.accessibilityLabel)),
    )[0];
    press(passportBtn);
    const [title, , buttons] = (gameAlert as jest.Mock).mock.calls[0];
    expect(title).toBe('Purchase passport?');
    expect(buttons.map((b: { text: string }) => b.text)).toEqual(['Cancel', 'Buy']);
    view.unmount();
  });
});
