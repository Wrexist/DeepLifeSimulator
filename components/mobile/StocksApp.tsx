import { uiPalette , getThemeColors, accent, actionColors } from '@/lib/config/theme';
/**
 * StocksApp - mobile stock trading, Apple Stocks DNA.
 *
 * A 3-tab loop plus a per-symbol detail page:
 *
 *   - Market: market-pulse summary strip + tappable SECTOR ROTATION board
 *     (surfaces each sector's momentum + weeks-remaining) + a sortable/filterable
 *     grouped watchlist (one card, hairline-separated dense rows).
 *   - Portfolio: value hero with day-change chip + mini trend, a sector
 *     ALLOCATION bar, a 6-stat grid, then grouped holdings + watchlist.
 *   - Orders: open/filled/closed summary, grouped open orders (visible Cancel
 *     buttons), grouped recent fills with status chips.
 *   - Detail (list -> detail sub-view): big quote + trend, your position, market
 *     data (previous close, yield, est. dividends, sector momentum), Trade CTA.
 *
 * Mechanics are unchanged - this pass only presents more of the existing state.
 * Order matching, sector rotation and dividends still run in the weekly tick.
 */

import { countOf } from '@/utils/grammar';
import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { BarChart3, Briefcase, Clock, X, Star } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import {
  responsiveFontSize,
  responsiveSpacing,
  responsiveBorderRadius,
  scale,
  responsiveWidth,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';

import { getGlassCard, getGlassIconContainer, getPlatformShadows } from '@/utils/glassmorphismStyles';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import StockRow, { Sparkline, ChangeChip, SECTOR_COLOR, SECTOR_LABEL } from '@/components/stocks/StockRow';
import StockTradeModal from '@/components/stocks/StockTradeModal';
import { sectorForSymbol, ALL_SECTORS, Sector } from '@/lib/stocks/sectors';
import { dividendYieldModifiers, playerDividendYield, quarterlyDividend } from '@/lib/stocks/dividends';
import {
  buyStockMarket,
  sellStockMarket,
  placeStockLimitOrder,
  placeStockStopOrder,
  type StockTradeOutcome,
  cancelStockOrder,
  toggleStockWatchlist,
} from '@/contexts/game/actions/StockActions';

import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { EmptyCard as EmptyText } from '@/components/ui/EmptyState';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import CollapsibleSection from '@/components/ui/CollapsibleSection';


type Theme = ReturnType<typeof getThemeColors>;

interface StocksAppProps {
  onBack: () => void;
}

type Tab = 'market' | 'portfolio' | 'orders';
type SortMode = 'symbol' | 'movers' | 'price';

interface OrderRecord {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit' | 'stop';
  amount: number;
  limitPrice?: number;
  stopPrice?: number;
  placedWeek: number;
  status: 'open' | 'filled' | 'cancelled' | 'expired';
  filledPrice?: number;
  filledWeek?: number;
}

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { id: 'market', label: 'Market', icon: BarChart3 },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'orders', label: 'Orders', icon: Clock },
];

/** Aggregate money - M/k abbreviations for portfolio-scale numbers. */

/** Per-share price - 2 decimals under $1k, whole dollars above. */
function formatPrice(n: number): string {
  if (!isFinite(n)) return '$0';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `$${n.toFixed(2)}`;
}

/**
 * Signed money for P/L lines. Anything under a dollar reads "$0" with no sign:
 * `formatMoney` floors, so a -$0.30 position printed "-$0" (PLAY-5).
 */
export function formatSignedMoney(n: number): string {
  if (!isFinite(n) || Math.abs(n) < 1) return '$0';
  return `${n > 0 ? '+' : ''}${formatMoney(n)}`;
}

/** Signed percent (fraction in), "0.0%" when it rounds to zero. */
export function formatSignedPct(frac: number, digits = 1): string {
  const pct = frac * 100;
  if (!isFinite(pct) || Number(pct.toFixed(digits)) === 0) return `${(0).toFixed(digits)}%`;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(digits)}%`;
}

/**
 * The portfolio's move since the last weekly tick.
 *
 * Shares bought since the tick (filled at the current `weeksLived`) did not
 * live through last week's price, so their baseline is what was paid, not
 * last week's close. Crediting them the whole week's move showed "+$50 this
 * week" on a position bought minutes ago and down $20 after commission, while
 * the detail screen said "-$0" (PLAY-5).
 */
export function portfolioWeekChangeFor(
  holdings: readonly { symbol: string; shares: number; currentPrice: number }[],
  lastWeekPrices: Record<string, { price: number } | undefined> | undefined,
  orderHistory: readonly { symbol: string; side: string; status: string; amount: number; filledPrice?: number; filledWeek?: number }[],
  weeksLived: number,
): number {
  // Shares and cost bought since the last tick, per symbol.
  const fresh = new Map<string, { shares: number; cost: number }>();
  for (const o of orderHistory) {
    if (o.side !== 'buy' || o.status !== 'filled' || o.filledWeek !== weeksLived) continue;
    const price = o.filledPrice;
    if (typeof price !== 'number' || !isFinite(price) || price <= 0 || !isFinite(o.amount) || o.amount <= 0) continue;
    const key = o.symbol.toUpperCase();
    const acc = fresh.get(key) ?? { shares: 0, cost: 0 };
    acc.shares += o.amount / price;
    acc.cost += o.amount;
    fresh.set(key, acc);
  }
  return holdings.reduce((sum, h) => {
    if (!isFinite(h.shares) || h.shares <= 0 || !isFinite(h.currentPrice)) return sum;
    const key = h.symbol.toUpperCase();
    const bought = fresh.get(key);
    const newShares = bought ? Math.min(h.shares, bought.shares) : 0;
    const oldShares = h.shares - newShares;
    let change = 0;
    if (newShares > 0 && bought) change += newShares * (h.currentPrice - bought.cost / bought.shares);
    const prev = lastWeekPrices?.[key]?.price;
    if (oldShares > 0 && typeof prev === 'number' && isFinite(prev)) change += oldShares * (h.currentPrice - prev);
    return sum + change;
  }, 0);
}

function StocksAppInner({ onBack }: StocksAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const dividendMods = useMemo(() => dividendYieldModifiers(gameState), [gameState]);
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  const stocks = gameState.stocks;
  const cash = gameState.stats?.money ?? 0;
  const holdings = stocks?.holdings ?? [];
  const watchlist = stocks?.watchlist ?? [];
  const openOrders = stocks?.openOrders ?? [];
  const orderHistory = stocks?.orderHistory ?? [];
  const sectorSnapshots = stocks?.sectorSnapshots ?? [];
  const realizedGains = stocks?.realizedGains ?? 0;
  const totalDividends = stocks?.totalDividends ?? 0;
  const dividendsThisYear = stocks?.dividendsThisYear ?? 0;

  // Land on the player's own position once they hold anything: the market
  // strip (advancing / declining / owned) is the same for everyone, the
  // portfolio is theirs (Program 4).
  const [activeTab, setActiveTab] = useState<Tab>(() => (holdings.length > 0 ? 'portfolio' : 'market'));
  const [tradeTarget, setTradeTarget] = useState<{ symbol: string; price: number } | null>(null);
  const [detailSymbol, setDetailSymbol] = useState<string | null>(null);
  const [sectorFilter, setSectorFilter] = useState<Sector | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('symbol');

  const marketData = useMemo(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getAllStockSymbols, getStockInfo } = require('@/lib/economy/stockMarket');
      const symbols: string[] = getAllStockSymbols();
      return symbols.map((sym) => {
        const info = getStockInfo(sym);
        return { symbol: sym, price: info.price, dividendYield: info.dividendYield };
      });
    } catch {
      return [] as { symbol: string; price: number; dividendYield: number }[];
    }
  }, [gameState.weeksLived]);

  const sectorStateFor = useCallback(
    (symbol: string): 'strong' | 'neutral' | 'weak' => {
      const sector = sectorForSymbol(symbol);
      const snap = sectorSnapshots.find((s) => s.sector === sector);
      return (snap?.state ?? 'neutral') as 'strong' | 'neutral' | 'weak';
    },
    [sectorSnapshots]
  );

  const portfolioValue = useMemo(() => holdings.reduce((s, h) => s + h.shares * h.currentPrice, 0), [holdings]);
  const costBasis = useMemo(() => holdings.reduce((s, h) => s + h.shares * h.averagePrice, 0), [holdings]);
  const unrealized = portfolioValue - costBasis;

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  const handleTrade = useCallback(
    (input: { side: 'buy' | 'sell'; type: 'market' | 'limit' | 'stop'; amount: number; limitPrice?: number; stopPrice?: number }) => {
      if (!tradeTarget) return;
      const { symbol, price } = tradeTarget;
      let outcome: StockTradeOutcome | null = null;
      if (input.type === 'market') {
        outcome = input.side === 'buy'
          ? buyStockMarket(setGameState, symbol, input.amount, price, gameState)
          : sellStockMarket(setGameState, symbol, input.amount, price, gameState);
      } else if (input.type === 'limit' && input.limitPrice != null) {
        outcome = placeStockLimitOrder(setGameState, symbol, input.side, input.amount, input.limitPrice, gameState);
      } else if (input.type === 'stop' && input.stopPrice != null) {
        outcome = placeStockStopOrder(setGameState, symbol, input.side, input.amount, input.stopPrice, gameState);
      }
      if (!outcome) return;
      // Say what happened either way (APP-8). A refused order keeps the sheet
      // open so the player can fix the amount instead of hunting in Orders.
      if (!outcome.ok) {
        gameAlert('Order not placed', outcome.message);
        return;
      }
      queueSave();
      setTradeTarget(null);
      gameAlert(input.type === 'market' ? 'Order filled' : 'Order placed', outcome.message);
    },
    [tradeTarget, setGameState, gameState, queueSave]
  );

  // Week-over-week change per symbol. lastWeekPrices is written by the weekly tick.
  const lastWeekPrices = stocks?.lastWeekPrices;
  const changeFor = useCallback(
    (symbol: string, price: number): number | undefined => {
      const prev = lastWeekPrices?.[symbol.toUpperCase()]?.price;
      if (typeof prev !== 'number' || !isFinite(prev) || prev <= 0 || !isFinite(price)) return undefined;
      return (price - prev) / prev;
    },
    [lastWeekPrices]
  );

  const openDetail = useCallback((symbol: string) => setDetailSymbol(symbol), []);

  const watchedSet = useMemo(() => new Set(watchlist.map((s) => s.toUpperCase())), [watchlist]);
  const isWatched = useCallback((symbol: string) => watchedSet.has(symbol.toUpperCase()), [watchedSet]);
  const toggleWatch = useCallback(
    (symbol: string) => {
      toggleStockWatchlist(setGameState, symbol);
      queueSave();
    },
    [setGameState, queueSave]
  );

  // Portfolio week change (from last week's holding prices - real, not fabricated).
  const weeksLivedNow = gameState.weeksLived ?? 0;
  const portfolioWeekChange = useMemo(
    () => portfolioWeekChangeFor(holdings, lastWeekPrices, orderHistory, weeksLivedNow),
    [holdings, lastWeekPrices, orderHistory, weeksLivedNow]
  );
  const portfolioWeekPct = portfolioValue - portfolioWeekChange > 0 ? portfolioWeekChange / (portfolioValue - portfolioWeekChange) : undefined;

  const marketStats = useMemo(() => {
    let up = 0;
    let down = 0;
    for (const s of marketData) {
      const c = changeFor(s.symbol, s.price);
      if (c != null && c > 0) up++;
      else if (c != null && c < 0) down++;
    }
    const owned = holdings.filter((h) => h.shares > 0).length;
    return { total: marketData.length, up, down, owned };
  }, [marketData, changeFor, holdings]);

  const sectorBoard = useMemo(
    () =>
      ALL_SECTORS.map((sec) => {
        const count = marketData.filter((s) => sectorForSymbol(s.symbol) === sec).length;
        const snap = sectorSnapshots.find((x) => x.sector === sec);
        return {
          sector: sec,
          count,
          state: (snap?.state ?? 'neutral') as 'strong' | 'neutral' | 'weak',
          weeks: snap?.weeksRemaining,
        };
      }),
    [marketData, sectorSnapshots]
  );

  const visibleMarket = useMemo(() => {
    let list = marketData.slice();
    if (sectorFilter) list = list.filter((s) => sectorForSymbol(s.symbol) === sectorFilter);
    if (sortMode === 'symbol') list.sort((a, b) => a.symbol.localeCompare(b.symbol));
    else if (sortMode === 'price') list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Math.abs(changeFor(b.symbol, b.price) ?? 0) - Math.abs(changeFor(a.symbol, a.price) ?? 0));
    return list;
  }, [marketData, sectorFilter, sortMode, changeFor]);

  const watchItems = useMemo(
    () =>
      watchlist
        .map((sym) => marketData.find((s) => s.symbol === sym))
        .filter((m): m is { symbol: string; price: number; dividendYield: number } => !!m),
    [watchlist, marketData]
  );

  const allocation = useMemo(() => {
    if (portfolioValue <= 0) return [] as { symbol: string; value: number; sector: Sector }[];
    return holdings
      .map((h) => ({ symbol: h.symbol, value: h.shares * h.currentPrice, sector: sectorForSymbol(h.symbol) }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [holdings, portfolioValue]);

  // --- Renderers ----------------------------------------------------------

  /**
   * VIS2-25: a zero is neutral. A green "0 Advancing" or red "0 Declining"
   * says good/bad about nothing, and a strip that is ALL zeros only repeats
   * the empty state under it, so those strips are not mounted at all.
   */
  const tintIf = (n: number, tint: string) => (n !== 0 ? tint : undefined);
  const marketStripEmpty = marketStats.up === 0 && marketStats.down === 0 && marketStats.owned === 0;
  const portfolioStripEmpty = costBasis === 0 && unrealized === 0 && realizedGains === 0 && totalDividends === 0;

  const renderMarket = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      <EconomyEventBanner context="generic" />

      {marketStripEmpty ? null : (
        <StatStrip
          items={[
            { label: 'Advancing', value: marketStats.up, tint: tintIf(marketStats.up, accent.success) },
            { label: 'Declining', value: marketStats.down, tint: tintIf(marketStats.down, accent.danger) },
            { label: 'You own', value: marketStats.owned, tint: tintIf(marketStats.owned, accent.purple) },
          ]}
        />
      )}

      <CollapsibleSection
        id="stocks.sectorRotation"
        title="Sector rotation"
        defaultCollapsed
        summary={sectorFilter ? SECTOR_LABEL[sectorFilter] : `${sectorBoard.length} sectors`}
        style={{ marginBottom: 0 }}
      >
        <View style={styles.sectorGrid}>
          {sectorBoard.map((b) => (
            <SectorTile
              key={b.sector}
              theme={theme}
              darkMode={darkMode}
              data={b}
              active={sectorFilter === b.sector}
              onPress={() => setSectorFilter(sectorFilter === b.sector ? null : b.sector)}
            />
          ))}
        </View>
      </CollapsibleSection>

      <View style={{ gap: responsiveSpacing.sm }}>
        <View style={styles.listHeader}>
          <SectionTitle title={sectorFilter ? `${SECTOR_LABEL[sectorFilter]} stocks` : 'All stocks'} />
          {sectorFilter && (
            <TouchableOpacity
              onPress={() => setSectorFilter(null)}
              style={styles.clearChip}
              accessibilityRole="button"
              accessibilityLabel="Clear sector filter"
            >
              <X size={scale(12)} color={accent.purple} />
              <Text style={[styles.clearChipText, { color: accent.purple }]}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.sortRow}>
          {(['symbol', 'movers', 'price'] as SortMode[]).map((m) => {
            const active = sortMode === m;
            return (
              <TouchableOpacity
                key={m}
                onPress={() => setSortMode(m)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.sortChip, active ? { backgroundColor: 'rgba(168,85,247,0.16)' } : { backgroundColor: theme.surfaceElevated }]}
              >
                <Text style={[styles.sortChipText, { color: active ? accent.purple : theme.textMuted }]}>
                  {m === 'symbol' ? 'A–Z' : m === 'movers' ? 'Movers' : 'Price'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.sortChipText, { color: theme.textMuted }]}>Illustrative trends · quotes update weekly</Text>

        {visibleMarket.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            No stocks in this sector.
          </EmptyText>
        ) : (
          <GroupCard theme={theme} darkMode={darkMode}>
            {visibleMarket.map((s, i) => {
              const holding = holdings.find((h) => h.symbol.toUpperCase() === s.symbol.toUpperCase());
              return (
                <StockRow
                  key={s.symbol}
                  symbol={s.symbol}
                  price={s.price}
                  changePct={changeFor(s.symbol, s.price)}
                  dividendYield={s.dividendYield}
                  shares={holding?.shares}
                  averagePrice={holding?.averagePrice}
                  sectorState={sectorStateFor(s.symbol)}
                  darkMode={darkMode}
                  grouped
                  isLast={i === visibleMarket.length - 1}
                  onPress={() => openDetail(s.symbol)}
                  watched={isWatched(s.symbol)}
                  onToggleWatch={() => toggleWatch(s.symbol)}
                />
              );
            })}
          </GroupCard>
        )}
      </View>
    </View>
  );

  const renderPortfolio = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {/* Recipe B hero - the ONE focal gradient surface of this tab (purple identity) */}
      <HeroCard theme={theme} darkMode={darkMode}>
        <View style={styles.heroTopRow}>
          <View
            style={[
              getGlassIconContainer(darkMode, 44),
              { backgroundColor: 'rgba(168,85,247,0.15)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.30)' },
            ]}
          >
            <Briefcase size={scale(22)} color={accent.purple} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heroLabel, { color: theme.textMuted }]}>Portfolio value</Text>
            <Text style={[styles.heroValue, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {formatMoney(portfolioValue)}
            </Text>
          </View>
        </View>

        <View style={styles.heroChips}>
          <View style={styles.heroChipGroup}>
            {/* E14 L3: the pill only when there is a week-on-week change; the
                dollar caption beside it stays. */}
            <ChangeChip changePct={portfolioWeekPct} darkMode={darkMode} size="md" />
            <Text style={[styles.heroChipLabel, { color: theme.textMuted }]}>
              {formatSignedMoney(portfolioWeekChange)} this week
            </Text>
          </View>
          <Text style={[styles.heroUnrealized, { color: unrealized >= 0 ? accent.success : accent.danger }]} numberOfLines={1}>
            {formatSignedMoney(unrealized)}
            {costBasis > 0 ? ` · ${formatSignedPct(unrealized / costBasis)}` : ''} unrealized
          </Text>
        </View>

        {portfolioValue > 0 && (
          <Sparkline
            changePct={portfolioWeekPct}
            color={portfolioWeekChange >= 0 ? accent.success : accent.danger}
            width={responsiveWidth(64)}
            height={scale(40)}
          />
        )}
      </HeroCard>

      {allocation.length > 0 && (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Allocation" />
          <View style={[getGlassCard(darkMode, 6), styles.allocCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.allocBar}>
              {allocation.map((a) => (
                <View key={a.symbol} style={{ width: `${Math.max(2, (a.value / portfolioValue) * 100)}%`, backgroundColor: SECTOR_COLOR[a.sector] }} />
              ))}
            </View>
            <View style={styles.allocLegend}>
              {allocation.slice(0, 4).map((a) => (
                <View key={a.symbol} style={styles.allocLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: SECTOR_COLOR[a.sector] }]} />
                  <Text style={[styles.legendText, { color: theme.textSecondary }]} numberOfLines={1}>
                    {a.symbol}
                  </Text>
                  <Text style={[styles.legendPct, { color: theme.textMuted }]}>{((a.value / portfolioValue) * 100).toFixed(0)}%</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {portfolioStripEmpty ? null : (
      <StatStrip
        items={[
          { label: 'Cost basis', value: formatMoney(costBasis) },
          {
            label: 'Unrealized',
            value: formatSignedMoney(unrealized),
            tint: unrealized > 0 ? accent.success : unrealized < 0 ? accent.danger : undefined,
          },
          { label: 'Realized', value: formatMoney(realizedGains), tint: realizedGains < 0 ? accent.danger : undefined },
          { label: 'Dividends', value: formatMoney(totalDividends), sub: `${formatMoney(dividendsThisYear)} this year` },
        ]}
      />
      )}

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle
          title="Holdings"
          right={<Text style={{ color: theme.textMuted, fontSize: responsiveFontSize.sm }}>{`${holdings.filter((h) => h.shares > 0).length} positions`}</Text>}
        />
        {holdings.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            You don&apos;t hold any stocks yet.
          </EmptyText>
        ) : (
          <GroupCard theme={theme} darkMode={darkMode}>
            {holdings.map((h, i) => {
              const m = marketData.find((x) => x.symbol === h.symbol);
              return (
                <StockRow
                  key={h.symbol}
                  symbol={h.symbol}
                  price={h.currentPrice}
                  changePct={changeFor(h.symbol, h.currentPrice)}
                  shares={h.shares}
                  averagePrice={h.averagePrice}
                  dividendYield={m?.dividendYield}
                  sectorState={sectorStateFor(h.symbol)}
                  darkMode={darkMode}
                  grouped
                  isLast={i === holdings.length - 1}
                  onPress={() => openDetail(h.symbol)}
                  watched={isWatched(h.symbol)}
                  onToggleWatch={() => toggleWatch(h.symbol)}
                />
              );
            })}
          </GroupCard>
        )}
      </View>

      {watchItems.length > 0 && (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Watchlist" />
          <GroupCard theme={theme} darkMode={darkMode}>
            {watchItems.map((m, i) => (
              <StockRow
                key={m.symbol}
                symbol={m.symbol}
                price={m.price}
                changePct={changeFor(m.symbol, m.price)}
                dividendYield={m.dividendYield}
                sectorState={sectorStateFor(m.symbol)}
                darkMode={darkMode}
                grouped
                isLast={i === watchItems.length - 1}
                onPress={() => openDetail(m.symbol)}
                watched={isWatched(m.symbol)}
                onToggleWatch={() => toggleWatch(m.symbol)}
              />
            ))}
          </GroupCard>
        </View>
      )}
    </View>
  );

  const renderOrders = () => {
    const filled = orderHistory.filter((o) => o.status === 'filled').length;
    const closed = orderHistory.filter((o) => o.status === 'cancelled' || o.status === 'expired').length;
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {openOrders.length === 0 && filled === 0 && closed === 0 ? null : (
          <StatStrip
            items={[
              { label: 'Open', value: openOrders.length, tint: tintIf(openOrders.length, accent.purple) },
              { label: 'Filled', value: filled, tint: tintIf(filled, accent.success) },
              { label: 'Closed', value: closed },
            ]}
          />
        )}

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Open orders" />
          {openOrders.length === 0 ? (
            <EmptyText theme={theme} darkMode={darkMode}>
              No open orders.
            </EmptyText>
          ) : (
            <GroupCard theme={theme} darkMode={darkMode}>
              {openOrders.map((o, i) => (
                <OrderRow
                  key={o.id}
                  theme={theme}
                  order={o}
                  isLast={i === openOrders.length - 1}
                  onCancel={() => {
                    gameAlert('Cancel order?', `${o.side} ${o.symbol}`, [
                      { text: 'Keep', style: 'cancel' },
                      {
                        text: 'Cancel',
                        style: 'destructive',
                        onPress: () => {
                          cancelStockOrder(setGameState, o.id);
                          queueSave();
                        },
                      },
                    ]);
                  }}
                />
              ))}
            </GroupCard>
          )}
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Recent fills" />
          {orderHistory.length === 0 ? (
            <EmptyText theme={theme} darkMode={darkMode}>
              No fills yet.
            </EmptyText>
          ) : (
            <GroupCard theme={theme} darkMode={darkMode}>
              {orderHistory.slice(0, 12).map((o, i, arr) => (
                <OrderRow key={o.id} theme={theme} order={o} isLast={i === arr.length - 1} />
              ))}
            </GroupCard>
          )}
        </View>
      </View>
    );
  };

  const renderDetail = () => {
    const symbol = detailSymbol as string;
    const m = marketData.find((x) => x.symbol.toUpperCase() === symbol.toUpperCase());
    const holding = holdings.find((h) => h.symbol.toUpperCase() === symbol.toUpperCase());
    const price = m?.price ?? holding?.currentPrice ?? 0;
    const dividendYield = m?.dividendYield ?? 0;
    const changePct = changeFor(symbol, price);
    const sector = sectorForSymbol(symbol);
    const state = sectorStateFor(symbol);
    const snap = sectorSnapshots.find((s) => s.sector === sector);
    const weeks = snap?.weeksRemaining;
    // BUG FIX: previous close was reconstructed by dividing the live price by
    // (1 + changePct) - a lossy round-trip that drifts from the real prior price.
    // Read the authoritative value the weekly tick stored in lastWeekPrices;
    // fall back to the back-calc only when that snapshot is missing.
    const storedPrevClose = lastWeekPrices?.[symbol.toUpperCase()]?.price;
    const prevClose = typeof storedPrevClose === 'number' && isFinite(storedPrevClose) && storedPrevClose > 0
      ? storedPrevClose
      : (changePct != null && isFinite(changePct) && changePct > -1 ? price / (1 + changePct) : undefined);
    const shares = holding?.shares ?? 0;
    const avg = holding?.averagePrice ?? 0;
    const owned = shares > 0;
    const marketValue = shares * price;
    const positionCost = shares * avg;
    const positionPnl = marketValue - positionCost;
    const positionPnlPct = positionCost > 0 ? positionPnl / positionCost : undefined;
    // The yield the tick PAYS this player (policy, Investing skill, Mindset).
    const estQuarterly = quarterlyDividend(shares, price, playerDividendYield(dividendYield, dividendMods));
    const estAnnual = estQuarterly * 4;
    const up = (changePct ?? 0) > 0;
    const down = (changePct ?? 0) < 0;
    const sparkColor = up ? accent.success : down ? accent.danger : accent.info;
    const momentum = state === 'strong' ? 'Sector strong' : state === 'weak' ? 'Sector weak' : 'Sector neutral';
    const watched = isWatched(symbol);

    const marketRows: { label: string; value: string; color?: string }[] = [
      { label: 'Last price', value: formatPrice(price) },
      ...(prevClose != null ? [{ label: 'Previous close', value: formatPrice(prevClose) }] : []),
      // E14 L3: like the hero pill, no row at all until there is a prior price.
      ...(changePct != null && isFinite(changePct)
        ? [{
            label: 'Week change',
            value: `${changePct >= 0 ? '+' : ''}${(changePct * 100).toFixed(2)}%`,
            color: changePct > 0 ? accent.success : changePct < 0 ? accent.danger : theme.textMuted,
          }]
        : []),
      { label: 'Dividend yield', value: dividendYield > 0 ? `${(dividendYield * 100).toFixed(2)}%` : 'None' },
      ...(owned && estAnnual > 0 ? [{ label: 'Est. annual income', value: formatMoney(estAnnual) }] : []),
      { label: 'Sector', value: `${SECTOR_LABEL[sector]} · ${state}` },
    ];

    const positionRows: { label: string; value: string; color?: string }[] = [
      { label: 'Shares', value: shares.toFixed(2) },
      { label: 'Avg cost', value: formatPrice(avg) },
      { label: 'Cost basis', value: formatMoney(positionCost) },
      { label: 'Market value', value: formatMoney(marketValue) },
      {
        label: 'Unrealized P/L',
        value: `${formatSignedMoney(positionPnl)}${positionPnlPct != null ? ` · ${formatSignedPct(positionPnlPct)}` : ''}`,
        color: positionPnl >= 0 ? accent.success : accent.danger,
      },
      ...(estQuarterly > 0 ? [{ label: 'Est. quarterly dividend', value: formatMoney(estQuarterly) }] : []),
    ];

    return (
      <View style={{ flex: 1 }}>
        <AppHeader
          title={symbol}
          onBack={() => setDetailSymbol(null)}
          backLabel="Back to stocks"
          right={<CashChip value={formatMoney(cash)} />}
        />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom), gap: responsiveSpacing.lg }}
        >
          <HeroCard theme={theme} darkMode={darkMode}>
            <Text style={[styles.heroLabel, { color: theme.textMuted }]}>
              {SECTOR_LABEL[sector]} · {momentum}
              {weeks != null && state !== 'neutral' ? ` · ${weeks}w left` : ''}
            </Text>
            <Text style={[styles.detailPrice, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {formatPrice(price)}
            </Text>
            {/* E14 L3: no prior price means no change to show, so neither the
                pill nor a bare "this week" caption (StockRow's VIS2-25 rule). */}
            {changePct != null && isFinite(changePct) ? (
              <View style={styles.heroChipGroup} testID="stock-detail-change">
                <ChangeChip changePct={changePct} darkMode={darkMode} size="md" />
                <Text style={[styles.heroChipLabel, { color: theme.textMuted }]}>
                  this week{prevClose != null ? ` · prev ${formatPrice(prevClose)}` : ''}
                </Text>
              </View>
            ) : null}
            <Sparkline symbol={symbol} changePct={changePct} color={sparkColor} width={responsiveWidth(64)} height={scale(56)} strokeWidth={2.5} />
            <Text style={[styles.heroChipLabel, { color: theme.textMuted }]}>Illustrative trend · not price history</Text>
          </HeroCard>

          {owned && (
            <View style={{ gap: responsiveSpacing.sm }}>
              <SectionTitle title="Your position" />
              <InfoCard theme={theme} darkMode={darkMode} rows={positionRows} />
            </View>
          )}

          <View style={{ gap: responsiveSpacing.sm }}>
            <SectionTitle title="Market data" />
            <InfoCard theme={theme} darkMode={darkMode} rows={marketRows} />
          </View>

          <View style={styles.ctaRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => toggleWatch(symbol)}
              style={[
                styles.watchPill,
                {
                  borderColor: watched ? 'rgba(245,158,11,0.55)' : theme.border,
                  backgroundColor: watched ? 'rgba(245,158,11,0.14)' : theme.surface,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: watched }}
              accessibilityLabel={watched ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
            >
              <Star size={scale(16)} color={watched ? accent.warning : theme.textMuted} fill={watched ? accent.warning : 'transparent'} />
              <Text style={[styles.watchPillText, { color: watched ? accent.warning : theme.textSecondary }]}>
                {watched ? 'Watching' : 'Watch'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setTradeTarget({ symbol, price })}
              style={[styles.tradeCta, styles.tradeCtaFlex, getPlatformShadows(5, 0.3, 2, 8)]}
              accessibilityRole="button"
              accessibilityLabel={`Trade ${symbol}`}
            >
              <View style={[styles.tradeCtaFill, { backgroundColor: actionColors.primary }]}>
                <Text style={styles.tradeCtaText}>{owned ? `Trade ${symbol} · ${shares.toFixed(2)} sh` : `Trade ${symbol}`}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      {detailSymbol ? (
        renderDetail()
      ) : (
        <>
          <AppHeader title="Stocks" onBack={onBack} right={<CashChip value={formatMoney(cash)} />} />

          <SegmentedControl
            segments={TABS.map((t) => ({ key: t.id, label: t.label, icon: t.icon }))}
            value={activeTab}
            onChange={setActiveTab}
            activeColor={accent.purple}
            style={styles.tabs}
          />

          <ScrollView
            style={{ flex: 1 }}
            // Clear the floating tab bar so the bottom rows stay tappable.
            contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
          >
            {activeTab === 'market' && renderMarket()}
            {activeTab === 'portfolio' && renderPortfolio()}
            {activeTab === 'orders' && renderOrders()}
          </ScrollView>
        </>
      )}

      <StockTradeModal
        visible={!!tradeTarget}
        symbol={tradeTarget?.symbol ?? null}
        reservedCash={(stocks?.openOrders ?? []).filter(o => o.status === 'open' && o.side === 'buy').reduce((sum, o) => sum + o.amount * 1.02, 0)}
        reservedUnits={(stocks?.openOrders ?? []).filter(o => o.status === 'open' && o.side === 'sell' && o.symbol.toUpperCase() === tradeTarget?.symbol.toUpperCase()).reduce((sum, o) => sum + o.amount, 0)}
        midPrice={tradeTarget?.price ?? 0}
        cash={cash}
        ownedShares={tradeTarget ? holdings.find((h) => h.symbol.toUpperCase() === tradeTarget.symbol.toUpperCase())?.shares ?? 0 : 0}
        darkMode={darkMode}
        onClose={() => setTradeTarget(null)}
        onSubmit={handleTrade}
      />
    </View>
  );
}

// --- Small presentational helpers -----------------------------------------

/** Recipe B hero shell - purple identity wash + glow blob + dark-only hairline. */
function HeroCard({ theme, darkMode, children }: { theme: Theme; darkMode: boolean; children: React.ReactNode }) {
  return (
    <View
      style={[
        getGlassCard(darkMode, 12),
        {
          backgroundColor: theme.surface,
          borderColor: darkMode ? theme.glassBorder : theme.border,
          borderWidth: 1,
          borderRadius: responsiveBorderRadius['2xl'],
        },
      ]}
    >
      <View style={styles.heroInner}>
        <View pointerEvents="none" style={styles.heroBlob} />
        {darkMode && <View pointerEvents="none" style={styles.heroHairline} />}
        <View style={{ gap: responsiveSpacing.sm }}>{children}</View>
      </View>
    </View>
  );
}

/** One grouped card wrapping hairline-separated rows (list-group pattern). */
function GroupCard({ theme, darkMode, children }: { theme: Theme; darkMode: boolean; children: React.ReactNode }) {
  return (
    <View style={[getGlassCard(darkMode, 6), styles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.groupClip}>{children}</View>
    </View>
  );
}

/** Label/value rows inside a grouped card - used by the detail sub-view. */
function InfoCard({ theme, darkMode, rows }: { theme: Theme; darkMode: boolean; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <View style={[getGlassCard(darkMode, 6), styles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.groupClip}>
        {rows.map((r, i) => (
          <View
            key={r.label}
            style={[styles.infoRow, i < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}
          >
            <Text style={[styles.infoLabel, { color: theme.textMuted }]}>{r.label}</Text>
            <Text style={[styles.infoValue, { color: r.color ?? theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {r.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Dense horizontal stat bar with vertical hairline dividers. */
/** Tappable sector-momentum tile - filters the market list by sector. */
function SectorTile({
  theme,
  darkMode,
  data,
  active,
  onPress,
}: {
  theme: Theme;
  darkMode: boolean;
  data: { sector: Sector; count: number; state: 'strong' | 'neutral' | 'weak'; weeks?: number };
  active: boolean;
  onPress: () => void;
}) {
  const stateColor = data.state === 'strong' ? accent.success : data.state === 'weak' ? accent.danger : theme.textMuted;
  const glyph = data.state === 'strong' ? '↑' : data.state === 'weak' ? '↓' : '•';
  const word = data.state === 'strong' ? 'Strong' : data.state === 'weak' ? 'Weak' : 'Neutral';
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${SECTOR_LABEL[data.sector]} sector, ${word}, ${data.count} stocks${
        data.weeks != null && data.state !== 'neutral' ? `, ${countOf(data.weeks, 'week')} left` : ''
      }`}
      style={[
        getGlassCard(darkMode, 6),
        styles.sectorTile,
        { backgroundColor: theme.surface, borderColor: active ? 'rgba(168,85,247,0.5)' : theme.border, borderWidth: active ? 1.5 : 1 },
      ]}
    >
      <View style={styles.sectorTileHead}>
        <View style={[styles.legendDot, { backgroundColor: SECTOR_COLOR[data.sector] }]} />
        <Text style={[styles.sectorTileName, { color: theme.text }]} numberOfLines={1}>
          {SECTOR_LABEL[data.sector]}
        </Text>
      </View>
      <Text style={[styles.sectorTileState, { color: stateColor }]}>
        {glyph} {word}
      </Text>
      <Text style={[styles.sectorTileMeta, { color: theme.textMuted }]} numberOfLines={1}>
        {data.count} stocks{data.weeks != null && data.state !== 'neutral' ? ` · ${data.weeks}w` : ''}
      </Text>
    </TouchableOpacity>
  );
}

/** Grouped order row (open orders show a Cancel button; fills show a status chip). */
function OrderRow({ theme, order, isLast, onCancel }: { theme: Theme; order: OrderRecord; isLast: boolean; onCancel?: () => void }) {
  const o = order;
  const sideColor = o.side === 'buy' ? accent.success : accent.danger;
  const statusColor = o.status === 'filled' ? accent.success : o.status === 'open' ? accent.purple : theme.textMuted;
  return (
    // Hard Rule #7: this row carried the buy/sell side as a scale(3) bar down
    // its left edge - a side accent bar, banned by name even though it is a
    // View rather than a border. The colour moves onto a faint row tint.
    //
    // Kept weak on purpose: the title below already reads "BUY AAPL" /
    // "SELL AAPL" in plain text, so the side is stated, not merely coloured.
    // The borderBottom stays - a neutral hairline row divider is one of the
    // rule's explicit structural exceptions.
    <View style={[
      styles.orderRow,
      { backgroundColor: `${sideColor}0F` },
      !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
    ]}>
      <View style={styles.orderContent}>
        <View style={{ flex: 1 }}>
          <View style={styles.orderTitleRow}>
            <Text style={[styles.orderTitle, { color: theme.text }]} numberOfLines={1}>
              {o.side.toUpperCase()} {o.symbol}
            </Text>
            <View style={[styles.typeChip, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={[styles.typeChipText, { color: theme.textSecondary }]}>{o.type}</Text>
            </View>
            {!onCancel && (
              <View style={[styles.statusChip, { backgroundColor: `${statusColor}22` }]}>
                <Text style={[styles.statusChipText, { color: statusColor }]}>{o.status}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.orderMeta, { color: theme.textMuted }]} numberOfLines={1}>
            {o.side === 'buy' ? formatMoney(o.amount) : `${o.amount} sh`}
            {o.limitPrice != null ? ` · limit ${formatMoney(o.limitPrice)}` : ''}
            {o.stopPrice != null ? ` · stop ${formatMoney(o.stopPrice)}` : ''}
            {o.filledPrice != null ? ` · filled ${formatMoney(o.filledPrice)} · w${o.filledWeek}` : ` · placed w${o.placedWeek}`}
          </Text>
        </View>
        {onCancel && (
          <TouchableOpacity
            onPress={onCancel}
            style={[styles.cancelBtn, { borderColor: `${accent.danger}59` }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Cancel ${o.side} order for ${o.symbol}`}
          >
            <X size={scale(13)} color={accent.danger} />
            <Text style={[styles.cancelBtnText, { color: accent.danger }]}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function StocksApp(props: StocksAppProps) {
  return (
    <ErrorBoundary>
      <StocksAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginHorizontal: responsiveSpacing.md, marginBottom: responsiveSpacing.sm },

  // Grouped list card
  groupCard: { borderRadius: responsiveBorderRadius.xl, borderWidth: 1 },
  groupClip: { borderRadius: responsiveBorderRadius.xl, overflow: 'hidden' },

  // Market list controls
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clearChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(3),
    paddingHorizontal: responsiveSpacing.sm,
    minHeight: Math.max(44, touchTargets.minimum),
    borderRadius: responsiveBorderRadius.full,
    backgroundColor: 'rgba(168,85,247,0.14)',
  },
  clearChipText: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  sortRow: { flexDirection: 'row', gap: responsiveSpacing.xs },
  sortChip: { flex: 1, minHeight: Math.max(44, touchTargets.minimum), alignItems: 'center', justifyContent: 'center', borderRadius: responsiveBorderRadius.lg },
  sortChipText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  // Sector board
  sectorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm },
  sectorTile: { flexBasis: '48%', flexGrow: 1, borderRadius: responsiveBorderRadius.xl, padding: responsiveSpacing.md, gap: scale(3) },
  sectorTileHead: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  sectorTileName: { fontSize: responsiveFontSize.sm, fontWeight: '600', flexShrink: 1 },
  sectorTileState: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  sectorTileMeta: { fontSize: responsiveFontSize.xs },

  // Hero (Recipe B)
  heroInner: {
    borderRadius: responsiveBorderRadius['2xl'],
    overflow: 'hidden',
    padding: responsiveSpacing.lg,
  },
  heroBlob: {
    position: 'absolute',
    top: -scale(48),
    right: -scale(36),
    width: scale(150),
    height: scale(150),
    borderRadius: scale(75),
    backgroundColor: 'rgba(168,85,247,0.10)',
  },
  heroHairline: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  heroLabel: { fontSize: responsiveFontSize.xs, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  heroValue: { fontSize: responsiveFontSize['4xl'], fontWeight: '700', fontVariant: ['tabular-nums'] },
  detailPrice: { fontSize: responsiveFontSize['4xl'], fontWeight: '700', fontVariant: ['tabular-nums'] },
  heroChips: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  heroChipGroup: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs, flexShrink: 1 },
  heroChipLabel: { fontSize: responsiveFontSize.xs, flexShrink: 1 },
  heroUnrealized: { fontSize: responsiveFontSize.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // Allocation
  allocCard: { borderRadius: responsiveBorderRadius.xl, borderWidth: 1, padding: responsiveSpacing.md, gap: responsiveSpacing.sm },
  allocBar: { flexDirection: 'row', height: scale(12), borderRadius: responsiveBorderRadius.full, overflow: 'hidden' },
  allocLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm },
  allocLegendItem: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  legendDot: { width: scale(8), height: scale(8), borderRadius: scale(4) },
  legendText: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  legendPct: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'] },

  // Stat grid


  // Info rows (detail)
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  infoLabel: { fontSize: responsiveFontSize.sm, flexShrink: 0 },
  infoValue: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },

  // Order rows. (The scale(3) `stripe` that lived here is gone - Hard Rule #7;
  // the side now shows as a faint row tint plus the existing BUY/SELL title.)
  orderRow: { flexDirection: 'row', alignItems: 'stretch' },
  orderContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  orderTitleRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  orderTitle: { fontSize: responsiveFontSize.sm, fontWeight: '600', flexShrink: 1 },
  typeChip: { paddingHorizontal: responsiveSpacing.xs, paddingVertical: 1, borderRadius: responsiveBorderRadius.sm },
  typeChipText: { fontSize: responsiveFontSize.xs, fontWeight: '600', textTransform: 'capitalize' },
  statusChip: { paddingHorizontal: responsiveSpacing.xs, paddingVertical: 1, borderRadius: responsiveBorderRadius.sm },
  statusChipText: { fontSize: responsiveFontSize.xs, fontWeight: '600', textTransform: 'capitalize' },
  orderMeta: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(3),
    paddingHorizontal: responsiveSpacing.sm,
    minHeight: touchTargets.minimum,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
  },
  cancelBtnText: { fontSize: responsiveFontSize.xs, fontWeight: '600' },

  // Trade CTA (detail) + watch pill row
  ctaRow: { flexDirection: 'row', alignItems: 'stretch', gap: responsiveSpacing.sm },
  tradeCta: { borderRadius: responsiveBorderRadius.full },
  tradeCtaFlex: { flex: 1 },
  watchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    minHeight: touchTargets.minimum,
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  watchPillText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  tradeCtaFill: {
    borderRadius: responsiveBorderRadius.full,
    minHeight: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.md,
    paddingHorizontal: responsiveSpacing.lg,
  },
  tradeCtaText: { color: uiPalette.white, fontSize: responsiveFontSize.md, fontWeight: '600' },});
