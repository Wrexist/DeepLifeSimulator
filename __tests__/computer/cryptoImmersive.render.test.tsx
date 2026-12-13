/**
 * Crypto as a Coinbase-style app (immersive Stage 7 wave A, S3 §B2).
 * Presentation only: every money assertion goes through the app's unchanged
 * buy handler and the shared resolver.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import BitcoinMiningApp, { rigBuyGetsSheet } from '@/components/computer/BitcoinMiningApp';
import RegimeBanner from '@/components/crypto/RegimeBanner';
import AppStage from '@/components/stage/AppStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import GlowMask from '@/components/stage/GlowMask';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { appStageHue } from '@/lib/config/appIdentity';
import { accent, getThemeColors } from '@/lib/config/theme';
import { MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { MINER_PRICES } from '@/lib/economy/constants';
import { formatMoney, formatMoneyCompact } from '@/utils/moneyFormatting';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  // Answer every confirmation with its last (affirmative) button.
  gameAlert: jest.fn((_t: string, _m?: string, buttons?: { onPress?: () => void }[]) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  }),
}));

let getState: () => GameState;
function Seed({ children, mutate }: { children: React.ReactNode; mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(mutate); }, [mutate, set]);
  return <>{children}</>;
}

type View = ReturnType<typeof renderWithProviders>;
const render = (mutate: (s: GameState) => GameState): View =>
  renderWithProviders(<Seed mutate={mutate}><BitcoinMiningApp onBack={() => {}} /></Seed>);

const withMoney = (money: number, miners: Record<string, number> = {}) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money },
  warehouse: { level: 1, miners, selectedCrypto: 'btc' },
});

const pressByLabel = (view: View, label: string) => {
  const node = view.renderer.root.findAll(
    (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function',
  )[0];
  expect(node).toBeTruthy();
  act(() => { node.props.onPress(); });
};
const byTestID = (view: View, testID: string) => view.renderer.root.findAll((n) => n.props.testID === testID);
const stage = (view: View, testID: string) =>
  view.renderer.root.findAll((n) => n.type === AppStage && n.props.testID === testID)[0];

describe('Trade: Coinbase rows', () => {
  it('every coin row draws the baked coin glyph, no letter disc, on the grouped card surface', () => {
    const view = render(withMoney(1000));
    const cryptos = getState().cryptos;
    expect(cryptos.length).toBeGreaterThan(1);
    for (const coin of cryptos) {
      const glyph = byTestID(view, `coin-row-${coin.id}-glyph`)[0];
      expect(glyph).toBeTruthy();
      expect(glyph.props.source).toBe(studioNightArt.coin.base);
      // The row itself has no fill of its own (it was surfaceElevated).
      const row = byTestID(view, `coin-row-${coin.id}`).find((n) => typeof n.props.onPress === 'function')!;
      const style = typeof row.props.style === 'function' ? row.props.style({ pressed: false }) : row.props.style;
      const flat = JSON.stringify(style);
      expect(flat).not.toContain('backgroundColor');
    }
    // The rows sit in one grouped e1 card.
    const list = view.renderer.root.findAll((n) => n.type === DepthCard && n.props.testID === 'crypto-markets')[0];
    expect(list.props.level).toBe('e1');
    // No symbol-only text disc: the ticker appears only as part of the sub line.
    const discTexts = view.renderer.root.findAll(
      (n) => typeof n.props.children === 'string' && cryptos.some((c) => n.props.children === c.symbol),
    );
    expect(discTexts).toHaveLength(0);
    view.unmount();
  });

  it('a flat coin gets a muted pill; a falling one uses dangerText, never accent.danger', () => {
    const view = render((s) => ({
      ...withMoney(1000)(s),
      cryptos: s.cryptos.map((c) => (c.id === 'eth' ? { ...c, changePercent: -3.5 } : { ...c, changePercent: 0 })),
    }));
    const muted = getThemeColors(true).textMuted;
    const pillText = (id: string) => {
      const pill = byTestID(view, `coin-row-${id}-pill`)[0];
      return JSON.stringify(pill.props.children.props.style);
    };
    expect(pillText('eth')).toContain(accent.dangerText);
    expect(pillText('eth')).not.toContain(accent.danger);
    expect(pillText('btc')).toContain(muted);
    view.unmount();
  });

  it('regimes are per coin: each row names its own, and no single "Market:" line claims the whole market', () => {
    const view = render(withMoney(1000));
    expect(byTestID(view, 'crypto-regime-line')).toHaveLength(0);
    const json = JSON.stringify(view.renderer.toJSON());
    expect(json).not.toMatch(/Market: /);
    expect(json).toMatch(/"BTC"," · (stable|volatile|bull run|bear)"/);
    view.unmount();
  });

  it('RegimeBanner names its coin, keeps the description visible and has no card chrome', () => {
    for (const regime of ['stable', 'volatile', 'bull', 'bear'] as const) {
      const view = renderWithProviders(<RegimeBanner regime={regime} symbol="ETH" darkMode />);
      const json = JSON.stringify(view.renderer.toJSON());
      expect(json).not.toMatch(/borderWidth/);
      expect(json).toContain('ETH');
      expect(json).toMatch(/drift|volatility|swings/i);
      view.unmount();
    }
  });
});

describe('Coin detail', () => {
  it('the coin stands on an AppStage over the gold pool, price as the caption, Place Order is the primary', () => {
    const view = render(withMoney(1000));
    const btc = getState().cryptos.find((c) => c.id === 'btc')!;
    pressByLabel(view, `${btc.name}, ${btc.symbol}, $${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}, ${btc.changePercent > 0 ? '+' : ''}${btc.changePercent.toFixed(2)}% this week`);
    const coinStage = stage(view, 'crypto-coin-stage');
    expect(coinStage).toBeTruthy();
    expect(coinStage.props.source).toBe(studioNightArt.coin.base);
    expect(coinStage.props.hue).toBe(appStageHue('bitcoin'));
    expect(coinStage.props.number.value).toBe(btc.price);

    const placeOrder = view.renderer.root.findAll((n) => n.type === Button && n.props.testID === 'crypto-place-order')[0];
    expect(placeOrder.props.emphasis).toBe('primary');
    // One primary in the viewport.
    const primaries = view.renderer.root.findAll((n) => n.type === Button && (n.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    view.unmount();
  });
});

describe('Mine: the rig stage', () => {
  const ledActive = (view: View) => {
    const mask = view.renderer.root.findAll(
      (n) => n.type === GlowMask && n.props.testID === 'crypto-rig-stage-hero-mask',
    )[0];
    expect(mask).toBeTruthy();
    const parts = mask.props.parts as { part: string; active: boolean; hue: string }[];
    expect(parts.map((p) => p.part)).toEqual(['led']);
    // The lit part keeps its own light colour; the gold is the pool's.
    expect(parts[0].hue).toBe(accent.brand);
    return parts[0].active;
  };

  it('LEDs are lit while rigs run', () => {
    const view = render(withMoney(1000, { basic: 2 }));
    pressByLabel(view, 'Mine');
    const rigStage = stage(view, 'crypto-rig-stage');
    expect(rigStage.props.source).toBe(studioNightArt.serverRack.base);
    expect(rigStage.props.hue).toBe(appStageHue('bitcoin'));
    expect(ledActive(view)).toBe(true);
    expect(rigStage.props.number.label).toBe('Mining yield');
    view.unmount();
  });

  it('LEDs are dark with no rigs', () => {
    const view = render(withMoney(1000));
    pressByLabel(view, 'Mine');
    expect(ledActive(view)).toBe(false);
    view.unmount();
  });
});

describe('Buying a rig: the AcquireSheet', () => {
  it('the threshold is MONEY_OUT_LARGE_SHARE of cash before the buy', () => {
    expect(rigBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE, 100)).toBe(true);
    expect(rigBuyGetsSheet(100 * MONEY_OUT_LARGE_SHARE - 0.01, 100)).toBe(false);
  });

  it('a large buy opens the sheet with the rack lit and the real cash before/after', () => {
    const price = MINER_PRICES.advanced;
    const cash = price * 3;
    const view = render(withMoney(cash));
    pressByLabel(view, 'Mine');
    pressByLabel(view, `Buy Advanced Miner miner for ${formatMoneyCompact(price)}`);
    expect(getState().stats.money).toBe(cash - price);
    expect(getState().warehouse?.miners?.advanced).toBe(1);
    const sheet = view.renderer.root.findAllByType(AcquireSheet)[0];
    expect(sheet).toBeTruthy();
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.asset).toBe(studioNightArt.serverRack.base);
    expect(sheet.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(sheet.props.cash).toEqual({ before: cash, after: cash - price });
    view.unmount();
  });

  it('a small buy keeps the inline update: no sheet', () => {
    const view = render(withMoney(1_000_000));
    pressByLabel(view, 'Mine');
    pressByLabel(view, `Buy Basic Miner miner for ${formatMoneyCompact(MINER_PRICES.basic)}`);
    expect(getState().warehouse?.miners?.basic).toBe(1);
    expect(view.renderer.root.findAllByType(AcquireSheet)).toHaveLength(0);
    view.unmount();
  });

});

describe('Portfolio: the number stage', () => {
  it('a number-only AppStage with the portfolio value and its unrealized delta', () => {
    const view = render(withMoney(1000));
    pressByLabel(view, 'Portfolio');
    const s = stage(view, 'crypto-portfolio-stage');
    expect(s.props.source).toBeUndefined();
    expect(s.props.hue).toBe(appStageHue('bitcoin'));
    expect(s.props.number.label).toBe('Portfolio value');
    expect(s.props.number.delta.caption).toBe('unrealized');
    view.unmount();
  });

  // Acceptance §4: the holding row showed the coin PRICE on the right and cut
  // the position's value off the end of a one-line meta ("65.493 · $2,…").
  it('a holding row puts the position value on the right and the price in a meta that may wrap', () => {
    const view = render((s) => ({
      ...withMoney(1000)(s),
      cryptos: s.cryptos.map((c) => (c.id === 'btc' ? { ...c, owned: 65.493, price: 40_872 } : c)),
    }));
    pressByLabel(view, 'Portfolio');
    const holdings = view.renderer.root.findAll((n) => n.type === DepthCard && n.props.testID === 'crypto-holdings')[0];
    expect(holdings).toBeTruthy();
    const right = holdings.findAll((n) => n.props.testID === 'coin-row-btc-right' && typeof n.type === 'string')[0]
      ?? holdings.findAll((n) => n.props.testID === 'coin-row-btc-right')[0];
    expect(right.props.children).toBe(formatMoney(65.493 * 40_872));
    const meta = holdings.findAll((n) => n.props.testID === 'coin-row-btc-meta')[0];
    expect(meta.props.numberOfLines).toBe(2);
    expect(JSON.stringify(meta.props.children)).toContain('65.493 at $40,872');
    // The market list (Trade) keeps the price on the right.
    pressByLabel(view, 'Trade');
    const marketRight = byTestID(view, 'coin-row-btc-right')[0];
    expect(marketRight.props.children).toBe('$40,872');
    view.unmount();
  });
});
