import { getThemeColors, accent, withAlpha, actionColors } from '@/lib/config/theme';
/**
 * BitcoinMiningApp - desktop crypto trading + mining dashboard.
 *
 * Coinbase DNA (immersive Stage 7, S3 §B2):
 *   - Trade: one muted regime line under the market header + Coinbase coin
 *     rows (32 pt baked coin glyph, name, price, sparkline, signed pill) on a
 *     grouped card, then a coin DETAIL page (`AppStage` with the coin over the
 *     gold pool, price as the caption, price-history line, spread, cost basis)
 *     whose one primary opens the place-order modal (market / limit / stop),
 *     open-order book, fill history.
 *   - Mine: the rig stage (`AppStage`, the baked server rack whose LED strip is
 *     lit while rigs run; caption = weekly mining output), a mining-target
 *     picker, and rig cards with durability bars that open a rig DETAIL page
 *     (the rack again, per-model hashrate/repair-cost/durability + buy). A rig
 *     bought for at least `MONEY_OUT_LARGE_SHARE` of cash opens the
 *     `AcquireSheet` with the rack's LEDs lighting.
 *   - Portfolio: a number-only `AppStage` (portfolio value + unrealized delta),
 *     tainted-BTC + halving notices, realized/basis stat grid, holdings rows
 *     (→ coin detail), DCA schedules.
 *
 * Colour: Crypto is a SYSTEM app, so its gold identity hue
 * (`appStageHue('bitcoin')`) lives only in the stage pools and the active
 * segment icon. Actions use the one global accent; semantic colour only means
 * good / bad / warning.
 *
 * Price evolution + order matching + DCA execution happen in lib/crypto/weeklyTick.ts
 * (called from GameActionsContext.nextWeek). This file is just the view layer
 * dispatching CryptoTradingActions; no business logic / economy changes live here.
 * Hashrate figures are fixed per-model hardware specs (presentation only).
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, LayoutChangeEvent, Pressable } from 'react-native';
import Svg, { Polyline, Path } from 'react-native-svg';
import {
  TrendingUp,
  Hammer,
  Briefcase,
  Plus,
  Zap,
  Activity,
  AlertTriangle,
  Wrench,
  ChevronRight,
  Rocket,
  Coins,
  Gauge,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Crypto, CryptoOrderSide, CryptoOrderType } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, getAppScreenBottomPadding, touchTargets } from '@/utils/scaling';

import { getGlassCard } from '@/utils/glassmorphismStyles';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import Chip from '@/components/ui/Chip';
import KeyValueRow from '@/components/ui/KeyValueRow';
import ProgressBar from '@/components/ui/ProgressBar';
import SectionTitle from '@/components/ui/SectionTitle';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import AppStage from '@/components/stage/AppStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { appStageHue } from '@/lib/config/appIdentity';
import { purchaseGetsMoment, PRESSED_OPACITY } from '@/lib/config/motion';
import { useToast } from '@/contexts/ToastContext';
import { initialGameState } from '@/contexts/game/initialState';
import { MINER_PRICES } from '@/lib/economy/constants';
import { MINER_REPAIR_COSTS } from '@/contexts/game/actions/weekly/applyMiningWarehouse';
import { estimateWeeklyMining, MINING_USD_CAP } from '@/lib/crypto/estimateWeeklyMining';
import { minerDurabilityYieldFactor, MINER_FULL_YIELD_DURABILITY } from '@/lib/crypto/miningEarnings';
import { managementLevels, passiveIncomeEfficiency } from '@/lib/economy/passiveIncome';
import { netWorth } from '@/lib/progress/achievements';
import {
  repairRig,
  setAutoRepair,
  buyMinerUpgrade,
  joinMiningPool,
  leaveMiningPool,
  stakeCrypto,
  claimStakingRewards,
  upgradeEnergySystem,
  upgradeAutomation,
  MINER_UPGRADE_DEFINITIONS,
  MINING_POOLS,
  ENERGY_TYPES,
} from '@/contexts/game/actions/MiningActions';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { sellMiner, sellAllMiners, resolveBuyMiner } from '@/contexts/game/company';

import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import CoinRow, { historyDirection } from '@/components/crypto/CoinRow';
import RegimeBanner from '@/components/crypto/RegimeBanner';
import OrderRow from '@/components/crypto/OrderRow';
import DCARuleRow from '@/components/crypto/DCARuleRow';
import PlaceOrderModal from '@/components/crypto/PlaceOrderModal';
import DCAModal from '@/components/crypto/DCAModal';

import {
  buyCryptoMarket,
  sellCryptoMarket,
  placeLimitOrder,
  placeStopOrder,
  cancelCryptoOrder,
  addCryptoDCA,
  removeCryptoDCA,
} from '@/contexts/game/actions/CryptoTradingActions';

import { formatMoneyCompact } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { EmptyCard as EmptyText } from '@/components/ui/EmptyState';
import { withArticle } from '@/utils/grammar';
import { rackLightLevel } from '@/lib/crypto/rigStage';

/**
 * Crypto's identity hue (APP_IDENTITY gold). A SYSTEM app's hue goes in two
 * places only: the stage pools and the active segment icon (S3 §1.1).
 *
 * It replaces `accent.amber`, which used to tint chips, buttons, icons and a
 * card wash as "the app's colour": an orange borrowed from the warning family.
 */
const HUE = appStageHue('bitcoin');
/** Warning means warning: the tainted-BTC notice and an under-funded auto-repair. */
const WARNING = accent.warning;
/** Selection on the picker chips is the one global accent, not the app's hue. */
const SELECT_TINT = accent.brandText;
/** Rig LEDs keep their own light colour; the gold belongs to the pool. */
const LED_LIGHT = accent.brand;

/**
 * The rig stage's LED strip: dark at 0 rigs, lit in proportion to the rigs
 * online (`rackLightLevel`, IM2 W7). `true` is a full rack (the acquire moment).
 */
export function rigLedMasks(rigsOnline: number | boolean) {
  const level = rigsOnline === true ? 1 : rigsOnline === false ? 0 : rackLightLevel(rigsOnline);
  return [{ part: 'led', source: studioNightArt.serverRack.masks.led, active: level > 0, intensity: level || 1, hue: LED_LIGHT }] as const;
}

/** S3 §1.3: a buy worth this share of cash or more gets the AcquireSheet. */
export function rigBuyGetsSheet(price: number, cashBefore: number): boolean {
  return purchaseGetsMoment(price, cashBefore);
}

interface BitcoinMiningAppProps {
  onBack: () => void;
}

type Tab = 'trade' | 'mine' | 'upgrades' | 'portfolio';
// Presentational sub-views (list -> detail) over EXISTING data. No new mechanics.
type SubView =
  | { kind: 'rig'; tierId: string }
  | { kind: 'coin'; coinId: string }
  | null;

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { id: 'trade', label: 'Trade', icon: TrendingUp },
  { id: 'mine', label: 'Mine', icon: Hammer },
  { id: 'upgrades', label: 'Upgrades', icon: Rocket },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
];

// Weekly staking reward rates by lock period - mirror stakeCrypto in MiningActions
// so the APY readout matches what the action actually stamps on a position.
const STAKING_RATES: Record<number, number> = { 1: 0.001, 2: 0.0015, 3: 0.002, 4: 0.0025 };

// Values mirror warehouseMinerEarnings in lib/economy/passiveIncome.ts so the
// "estimated weekly yield" is accurate - and all 8 economy tiers are buyable
// (the top 3 were defined in the economy but missing from this UI).
// `hashrate` (TH/s) is a fixed per-model hardware spec used only for display
// (a mining rig's headline number) - it is NOT game state and drives nothing.
/** A rig at or above this price asks before it is bought. */
const MINER_CONFIRM_THRESHOLD = 10_000;

const MINER_TIERS: { id: string; label: string; weeklyEarnings: number; hashrate: number }[] = [
  { id: 'basic',      label: 'Basic Miner',      weeklyEarnings: 22,     hashrate: 95 },
  { id: 'advanced',   label: 'Advanced Miner',   weeklyEarnings: 105,    hashrate: 420 },
  { id: 'pro',        label: 'Pro Miner',        weeklyEarnings: 438,    hashrate: 1750 },
  { id: 'industrial', label: 'Industrial Miner', weeklyEarnings: 1575,   hashrate: 6300 },
  { id: 'quantum',    label: 'Quantum Miner',    weeklyEarnings: 7000,   hashrate: 28000 },
  { id: 'mega',       label: 'Mega Miner',       weeklyEarnings: 35000,  hashrate: 140000 },
  { id: 'giga',       label: 'Giga Miner',       weeklyEarnings: 140000, hashrate: 560000 },
  { id: 'tera',       label: 'Tera Miner',       weeklyEarnings: 700000, hashrate: 2800000 },
];

function formatPrice(n: number): string {
  if (!isFinite(n) || n <= 0) return '-';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function formatCoin(n: number): string {
  if (!isFinite(n)) return '0';
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(3);
  return n.toFixed(6);
}

function formatHashrate(th: number): string {
  if (!isFinite(th) || th <= 0) return '0 TH/s';
  if (th >= 1_000_000) return `${(th / 1_000_000).toFixed(2)} EH/s`;
  if (th >= 1_000) return `${(th / 1_000).toFixed(th >= 100_000 ? 0 : 1)} PH/s`;
  return `${Math.round(th)} TH/s`;
}

// Durability -> rig status band (bar colour, text colour, label). The red band
// starts where output starts to fall (`MINER_FULL_YIELD_DURABILITY`). `color`
// is for graphics (the durability bar); `text` is AA on a card, so the red
// band's words use `dangerText`, never `accent.danger`.
function healthBand(h: number): { color: string; text: string; label: string } {
  if (h >= 70) return { color: accent.success, text: accent.success, label: 'Online' };
  if (h >= MINER_FULL_YIELD_DURABILITY) return { color: accent.warning, text: accent.warning, label: 'Degrading' };
  return { color: accent.danger, text: accent.dangerText, label: 'Needs repair' };
}

/** A signed number's colour: green up, `dangerText` down (AA on a card), muted at 0. */
function signedTint(n: number): string | undefined {
  if (!isFinite(n) || n === 0) return undefined;
  return n > 0 ? accent.success : accent.dangerText;
}

function BitcoinMiningAppInner({ onBack }: BitcoinMiningAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);
  const market = gameState.cryptoMarket ?? initialGameState.cryptoMarket!;
  const banking = gameState.banking ?? initialGameState.banking;
  const lifeStartWeek = gameState.lifeStartWeek;

  // Land on the rig console once a rig exists: a miner's question is "what
  // did my rigs do", and the trade tab (the only tab with no hero) answered
  // it for nobody (Program 4).
  const [activeTab, setActiveTab] = useState<Tab>(() =>
    Object.values(gameState.warehouse?.miners ?? {}).some((n) => (n || 0) > 0) ? 'mine' : 'trade'
  );
  const [subView, setSubView] = useState<SubView>(null);
  useAppBack(subView != null, () => setSubView(null));
  const [orderCoin, setOrderCoin] = useState<Crypto | null>(null);
  const [showDCA, setShowDCA] = useState(false);
  // Upgrades tab local selection state (which rig tier to upgrade; staking picker).
  const [upgradeTierId, setUpgradeTierId] = useState<string>('basic');
  const [stakeCoinId, setStakeCoinId] = useState<string>('btc');
  const [stakeLockWeeks, setStakeLockWeeks] = useState<number>(1);
  // The rig AcquireSheet (S3 §1.3). The last rig stays in state after Done so
  // the sheet paints it through its exit (the market.tsx new-home pattern).
  const [acquiredRig, setAcquiredRig] = useState<{ label: string; before: number; after: number; owned: number; weekly: number } | null>(null);
  const [acquiredRigOpen, setAcquiredRigOpen] = useState(false);
  const { showSuccess } = useToast();

  const cash = gameState.stats?.money ?? 0;
  // Old/migrated saves can lack the cryptos array - guard every read.
  const cryptos = gameState.cryptos ?? [];
  // Inflation index - the enhanced-mining actions charge getInflatedPrice(cost),
  // so the Upgrades tab reads the same index to show/gate against the real price.
  const priceIndex =
    typeof gameState.economy?.priceIndex === 'number' && isFinite(gameState.economy.priceIndex) && gameState.economy.priceIndex > 0
      ? gameState.economy.priceIndex
      : 1;

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  // --- Portfolio derived values --------------------------------------------
  const portfolioTotalValue = useMemo(
    () => cryptos.reduce((sum, c) => sum + (c.owned ?? 0) * (c.price ?? 0), 0),
    [gameState.cryptos]
  );
  const portfolioCostBasis = useMemo(
    () =>
      Object.values(market.costBasis ?? {}).reduce(
        (sum, cb) => sum + (cb?.totalCost ?? 0),
        0
      ),
    [market.costBasis]
  );
  const portfolioUnrealizedPL = portfolioTotalValue - portfolioCostBasis;

  // --- Mining derived values -----------------------------------------------
  const ownedMiners = gameState.warehouse?.miners ?? {};
  const minerDurability = gameState.warehouse?.minerDurability ?? {};
  const difficultyMultiplier = gameState.warehouse?.difficultyMultiplier ?? 1;
  const totalMiners = useMemo(
    () => Object.values(ownedMiners).reduce((sum, n) => sum + (n || 0), 0),
    [ownedMiners]
  );
  const totalHashrate = useMemo(() => {
    let total = 0;
    for (const tier of MINER_TIERS) {
      total += (ownedMiners[tier.id] ?? 0) * tier.hashrate;
    }
    return total;
  }, [ownedMiners]);
  // Fleet health = count-weighted average of owned miners' durability
  // (durability defaults to 100 for owned-but-not-yet-degraded miners).
  const fleetHealth = useMemo(() => {
    let units = 0;
    let sum = 0;
    for (const tier of MINER_TIERS) {
      const count = ownedMiners[tier.id] ?? 0;
      if (count > 0) {
        const dur = minerDurability[tier.id] ?? 100;
        sum += dur * count;
        units += count;
      }
    }
    return units > 0 ? sum / units : 0;
  }, [ownedMiners, minerDurability]);
  const fleetBand = healthBand(fleetHealth);

  // Mining target (the crypto warehouse miners mint) + its live market.
  const mineTargetId = gameState.warehouse?.selectedCrypto ?? 'btc';
  const mineTargetCoin = cryptos.find((c) => c.id === mineTargetId);
  const mineTargetMarket = market.coinMarkets[mineTargetId];

  // --- Honest per-coin mining estimate (shared estimator) ------------------
  // The old static $/wk assumed BTC at difficulty 1.0, so mining XRP showed the
  // same figure as BTC. `estimateWeeklyMining` is the single source of truth the
  // tick also uses, so switching the mining target / crossing a halving visibly
  // changes the projection (per-coin multiplier × 0.5^halving × price − electricity,
  // capped at $100K/wk).
  const halvingCount = market.halvingCount ?? 0;
  const warehouseForEstimate = gameState.warehouse;
  const mineEstimate = useMemo(
    () => estimateWeeklyMining(warehouseForEstimate, cryptos, mineTargetId, halvingCount),
    [warehouseForEstimate, gameState.cryptos, mineTargetId, halvingCount]
  );
  // Gross USD/wk the fleet would earn if it mined BTC instead - powers the
  // "vs BTC" hint so the player can see how much yield the target coin trades away.
  const btcEstimateUsd = useMemo(
    () => estimateWeeklyMining(warehouseForEstimate, cryptos, 'btc', halvingCount).usdPerWeek,
    [warehouseForEstimate, gameState.cryptos, halvingCount]
  );
  // ECO-4: the tick scales minted coins by the same net-worth soft cap every
  // other passive stream pays, so say so on the hero once it bites.
  const miningKeptPct = useMemo(
    () => Math.round(passiveIncomeEfficiency(netWorth(gameState), managementLevels(gameState.companies)) * 100),
    [gameState]
  );
  const vsBtcPct =
    mineTargetId !== 'btc' && btcEstimateUsd > 0
      ? Math.round((mineEstimate.usdPerWeek / btcEstimateUsd) * 100)
      : null;
  // Per-1-unit gross USD/wk for the SELECTED coin (rig cards). Linear in count
  // below the $100K cap, so it honestly reflects difficulty + halving + coin price.
  const perUnitYield = useCallback(
    (tierId: string): number => {
      const base = warehouseForEstimate ?? { level: 1, miners: {} };
      const synthetic = { ...base, miners: { [tierId]: 1 }, selectedCrypto: mineTargetId };
      return estimateWeeklyMining(synthetic, cryptos, mineTargetId, halvingCount).usdPerWeek;
    },
    [warehouseForEstimate, gameState.cryptos, mineTargetId, halvingCount]
  );
  // Actual-fleet gross USD/wk for one tier (rig detail) - applies the $100K cap.
  const fleetYieldForTier = useCallback(
    (tierId: string, count: number): number => {
      if (count <= 0) return 0;
      const base = warehouseForEstimate ?? { level: 1, miners: {} };
      const synthetic = { ...base, miners: { [tierId]: count }, selectedCrypto: mineTargetId };
      return estimateWeeklyMining(synthetic, cryptos, mineTargetId, halvingCount).usdPerWeek;
    },
    [warehouseForEstimate, gameState.cryptos, mineTargetId, halvingCount]
  );
  // Fleet gross output hard-caps at $100K/wk. Past the cap another rig adds cash
  // drain (price + electricity) but ZERO extra yield, so Buy must be disabled and
  // the marginal yield shown honestly (≈$0), not the uncapped per-unit figure.
  const fleetAtCap = mineEstimate.grossUsd >= MINING_USD_CAP;
  // Honest marginal USD/wk of adding ONE more of a tier to the CURRENT fleet -
  // below the cap this equals the linear per-unit yield; at the cap it collapses
  // to ~0 because the whole-fleet gross is already clamped.
  const marginalYield = useCallback(
    (tierId: string): number => {
      const base = warehouseForEstimate ?? { level: 1, miners: {} };
      const current = (base.miners as Record<string, number> | undefined)?.[tierId] ?? 0;
      const synthetic = {
        ...base,
        miners: { ...(base.miners ?? {}), [tierId]: current + 1 },
        selectedCrypto: mineTargetId,
      };
      const after = estimateWeeklyMining(synthetic, cryptos, mineTargetId, halvingCount).usdPerWeek;
      return Math.max(0, after - mineEstimate.usdPerWeek);
    },
    [warehouseForEstimate, gameState.cryptos, mineTargetId, halvingCount, mineEstimate.usdPerWeek]
  );

  // --- Handlers ------------------------------------------------------------
  const handleBack = () => {
    // Sub-views (rig / coin detail) pop back to their tab first; only the
    // top-level state exits the app. Back button renders on EVERY screen state.
    if (subView) {
      setSubView(null);
      return;
    }
    onBack();
  };

  const openCoin = (coinId: string) => {
    setSubView({ kind: 'coin', coinId });
  };

  const handlePlaceOrder = (input: {
    side: CryptoOrderSide;
    type: CryptoOrderType;
    amount: number;
    limitPrice?: number;
    stopPrice?: number;
  }) => {
    if (!orderCoin) return;
    let outcome: { ok: boolean; message: string } | null = null;
    if (input.type === 'market') {
      outcome = input.side === 'buy'
        ? buyCryptoMarket(setGameState, orderCoin.id, input.amount, gameState)
        : sellCryptoMarket(setGameState, orderCoin.id, input.amount, gameState);
    } else if (input.type === 'limit' && input.limitPrice != null) {
      outcome = placeLimitOrder(setGameState, orderCoin.id, input.side, input.amount, input.limitPrice, gameState);
    } else if (input.type === 'stop' && input.stopPrice != null) {
      outcome = placeStopOrder(setGameState, orderCoin.id, input.side, input.amount, input.stopPrice, gameState);
    }
    if (!outcome) return;
    // Say what happened either way (APP-8); a refusal keeps the sheet open.
    if (!outcome.ok) {
      gameAlert('Order not placed', outcome.message);
      return;
    }
    queueSave();
    setOrderCoin(null);
    // A fill is a small confirmation, not a decision: a toast, not a modal.
    showSuccess(`${input.type === 'market' ? 'Order filled' : 'Order placed'}. ${outcome.message}`);
  };

  const handleBuyMiner = (tierId: string) => {
    const price = MINER_PRICES[tierId];
    if (price == null || cash < price) {
      gameAlert('Not enough money', `You need ${formatMoneyCompact(price)} to buy this miner.`);
      return;
    }
    // Rigs run to $50M and resell at half, while selling one already asked
    // first. A big buy asks too (APP-10): over $10K or a tenth of your cash.
    if (price >= MINER_CONFIRM_THRESHOLD || price > cash * 0.1) {
      const label = MINER_TIERS.find((t) => t.id === tierId)?.label ?? 'rig';
      gameAlert('Buy rig', `Buy one ${label} for ${formatMoneyCompact(price)}? You'll have ${formatMoneyCompact(cash - price)} left. Rigs sell back for half.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Buy', onPress: () => commitBuyMiner(tierId, price) },
      ]);
      return;
    }
    commitBuyMiner(tierId, price);
  };

  const commitBuyMiner = (tierId: string, price: number) => {
    // ECON-6 / jury D8: the button commits through the same pure resolver the
    // action layer uses, so there is ONE rule set for buying a rig. It
    // re-checks affordability against `prev` (a same-batch double tap buys
    // once), debits through applyMoneyDelta, creates the default warehouse on
    // the first rig, and joins the tier's durability as a count-weighted
    // average (APP2-4).
    const label = MINER_TIERS.find((t) => t.id === tierId)?.label ?? 'rig';
    // Presentation only: the same pure resolver, run on this render's state,
    // says whether the buy goes through and what cash it leaves. It decides
    // nothing - the updater below re-checks against `prev` as before - it only
    // picks the moment shown afterwards (AcquireSheet for a big buy, S3 §1.3).
    // Known limit (review N1): the preview reads render-time state, so a
    // same-batch double tap previews twice from the same state. The updater
    // still buys once; the sheet only shows the same (true) single purchase.
    const preview = resolveBuyMiner(gameState, tierId, label, price);
    setGameState((prev) => resolveBuyMiner(prev, tierId, label, price).state);
    queueSave();
    if (preview.success && rigBuyGetsSheet(price, cash)) {
      setAcquiredRig({
        label,
        before: cash,
        after: preview.state.stats.money,
        owned: preview.state.warehouse?.miners?.[tierId] ?? 0,
        weekly: perUnitYield(tierId),
      });
      setAcquiredRigOpen(true);
    }
  };

  // PLAYER REPORT (BBQ, 2026-08-21): "Crypto: unable to remove/sell purchased
  // mines." The action layer had `sellMiner` all along - no screen ever called
  // it, so a rig could only ever be bought. Sell at half the CURRENT catalog
  // price (the same number the Buy button shows), confirmed before it fires.
  const handleSellMiner = (tierId: string, label: string) => {
    const price = MINER_PRICES[tierId];
    if (price == null) return;
    const owned = gameState.warehouse?.miners?.[tierId] ?? 0;
    if (owned <= 0) {
      gameAlert('Nothing to sell', `You don't own ${withArticle(label)}.`);
      return;
    }
    const proceeds = Math.floor(price * 0.5);
    gameAlert('Sell rig', `Sell one ${label} for ${formatMoneyCompact(proceeds)}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sell',
        style: 'destructive',
        onPress: () => {
          const res = sellMiner(gameState, setGameState, tierId, label, price);
          gameAlert(res.success ? 'Rig sold' : 'Cannot sell', res.message ?? '');
          if (res.success) queueSave();
        },
      },
    ]);
  };

  // "One at a time is not enough, needs a sell all option" (BBQ, 2026-09-01).
  // Unwinding the 600-rig fleet that prompted the report was 600 confirms.
  const handleSellAllMiners = (tierId: string, label: string) => {
    const price = MINER_PRICES[tierId];
    if (price == null) return;
    const owned = gameState.warehouse?.miners?.[tierId] ?? 0;
    if (owned <= 0) {
      gameAlert('Nothing to sell', `You don't own ${withArticle(label)}.`);
      return;
    }
    const proceeds = Math.floor(price * 0.5) * owned;
    gameAlert(
      'Sell all rigs',
      `Sell all ${owned} ${label}${owned === 1 ? '' : 's'} for ${formatMoneyCompact(proceeds)}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Sell all ${owned}`,
          style: 'destructive',
          onPress: () => {
            const res = sellAllMiners(gameState, setGameState, tierId, label, price);
            gameAlert(res.success ? 'Rigs sold' : 'Cannot sell', res.message ?? '');
            if (res.success) queueSave();
          },
        },
      ]
    );
  };

  const handleSelectMineTarget = (coinId: string) => {
    setGameState((prev) => ({
      ...prev,
      warehouse: prev.warehouse
        ? { ...prev.warehouse, selectedCrypto: coinId }
        : { level: 1, miners: {}, selectedCrypto: coinId },
    }));
    queueSave();
  };

  // Manual repair - restores one rig tier to 100% and debits the displayed USD
  // cost. The action re-checks affordability atomically (double-tap safe).
  const handleRepairRig = (tierId: string) => {
    const res = repairRig(gameState, setGameState, tierId);
    if (!res.success) {
      if (res.message) gameAlert('Repair', res.message);
      return;
    }
    queueSave();
  };

  // Auto-repair toggle - arms the already-implemented tick that repairs sub-50%
  // rigs each week, paid from the chosen crypto. Enabling needs a funding coin
  // (defaults to the current mining target).
  const autoRepairEnabled = !!gameState.warehouse?.autoRepairEnabled;
  const autoRepairCryptoId = gameState.warehouse?.autoRepairCryptoId ?? mineTargetId;

  // What auto-repair will actually do on the next tick, mirroring
  // `applyMiningWarehouse`: only rigs under 50%, paid cheapest-first out of the
  // funding coin's USD worth.
  const autoRepairStatus = React.useMemo(() => {
    const eligible = MINER_TIERS.filter(
      (t) => (ownedMiners[t.id] ?? 0) > 0 && (minerDurability[t.id] ?? 100) < 50,
    );
    const coin = cryptos.find((c) => c.id === autoRepairCryptoId);
    const owned = coin && isFinite(coin.owned) && coin.owned > 0 ? coin.owned : 0;
    const price = coin && isFinite(coin.price) && coin.price > 0 ? coin.price : 0;
    const budgetUsd = owned * price;

    if (eligible.length === 0) {
      return {
        ok: true,
        message: `Nothing to repair - no rig is under 50% health yet. Fleet is at ${fleetHealth}%.`,
      };
    }
    const bill = eligible.reduce((sum, t) => {
      const dur = minerDurability[t.id] ?? 100;
      return sum + (MINER_REPAIR_COSTS[t.id] || 0) * ((100 - dur) / 100) * (ownedMiners[t.id] ?? 0);
    }, 0);

    if (budgetUsd <= 0) {
      return {
        ok: false,
        message: `${eligible.length} rig${eligible.length > 1 ? 's' : ''} need repair (~$${Math.round(bill).toLocaleString('en-US')}), but you hold no ${autoRepairCryptoId.toUpperCase()} to pay with.`,
      };
    }
    if (budgetUsd < bill) {
      return {
        ok: false,
        message: `${eligible.length} rig${eligible.length > 1 ? 's' : ''} need ~$${Math.round(bill).toLocaleString('en-US')}; your ${autoRepairCryptoId.toUpperCase()} covers $${Math.round(budgetUsd).toLocaleString('en-US')}, so they will be partly repaired.`,
      };
    }
    return {
      ok: true,
      message: `${eligible.length} rig${eligible.length > 1 ? 's' : ''} will be fully repaired next week for ~$${Math.round(bill).toLocaleString('en-US')} in ${autoRepairCryptoId.toUpperCase()}.`,
    };
  }, [ownedMiners, minerDurability, cryptos, autoRepairCryptoId, fleetHealth]);
  const handleToggleAutoRepair = () => {
    const res = setAutoRepair(gameState, setGameState, {
      enabled: !autoRepairEnabled,
      cryptoId: autoRepairCryptoId,
    });
    if (!res.success) {
      if (res.message) gameAlert('Auto-repair', res.message);
      return;
    }
    queueSave();
  };
  const handleSelectAutoRepairCrypto = (coinId: string) => {
    const res = setAutoRepair(gameState, setGameState, { enabled: true, cryptoId: coinId });
    if (!res.success) {
      if (res.message) gameAlert('Auto-repair', res.message);
      return;
    }
    queueSave();
  };

  // --- Upgrades tab handlers (enhanced mining progression) -----------------
  // Each round-trips a real MiningActions call (atomic, double-tap-safe) then
  // defers a save (queueSave). Honest disabled states are enforced in the render.
  const handleBuyMinerUpgrade = (upgradeId: string, minerId: string) => {
    const res = buyMinerUpgrade(gameState, setGameState, upgradeId, minerId);
    if (!res.success) {
      if (res.message) gameAlert('Miner upgrade', res.message);
      return;
    }
    queueSave();
  };
  const handleJoinPool = (poolId: string) => {
    const res = joinMiningPool(gameState, setGameState, poolId);
    if (!res.success) {
      if (res.message) gameAlert('Mining pool', res.message);
      return;
    }
    queueSave();
  };
  const handleLeavePool = () => {
    const res = leaveMiningPool(gameState, setGameState);
    if (!res.success) {
      if (res.message) gameAlert('Mining pool', res.message);
      return;
    }
    queueSave();
  };
  // Takes the coin id from the caller: the Staking panel renders (and labels
  // the buttons with) `effectiveStakeCoinId` - which falls back to the first
  // coin the player actually owns - so staking must use that same id. Reading
  // the raw `stakeCoinId` state here staked its 'btc' default even when the
  // panel showed a different coin, failing with "Invalid stake amount" for
  // players who hold no BTC.
  const handleStake = (fraction: number, coinId: string) => {
    const coin = cryptos.find((c) => c.id === coinId);
    const owned = coin?.owned ?? 0;
    // Round to avoid a float overshoot ever exceeding `owned` (stakeCrypto rejects
    // amount > owned). 100% stakes the full balance; lower fractions a slice of it.
    const amount = fraction >= 1 ? owned : Math.min(owned, owned * fraction);
    const res = stakeCrypto(gameState, setGameState, coinId, amount, stakeLockWeeks);
    if (!res.success) {
      if (res.message) gameAlert('Staking', res.message);
      return;
    }
    queueSave();
  };
  const handleClaimStaking = () => {
    const res = claimStakingRewards(gameState, setGameState);
    if (res.message) gameAlert('Staking', res.message);
    if (res.success) queueSave();
  };
  const handleUpgradeEnergy = (energyType: 'solar' | 'wind' | 'hybrid') => {
    const res = upgradeEnergySystem(gameState, setGameState, energyType);
    if (!res.success) {
      if (res.message) gameAlert('Energy system', res.message);
      return;
    }
    queueSave();
  };
  const handleUpgradeAutomation = () => {
    const res = upgradeAutomation(gameState, setGameState);
    if (!res.success) {
      if (res.message) gameAlert('Automation', res.message);
      return;
    }
    queueSave();
  };

  // One grouped card of Coinbase rows (normal card surface, hairline dividers).
  const renderCoinList = (coins: Crypto[], testID: string, variant: 'market' | 'holding' = 'market') => (
    <DepthCard level="e1" padding="none" testID={testID}>
      {coins.map((coin, i) => (
        <CoinRow
          key={coin.id}
          coin={coin}
          market={market.coinMarkets[coin.id]}
          darkMode={darkMode}
          showHoldings
          variant={variant}
          divider={i < coins.length - 1}
          onPress={() => openCoin(coin.id)}
        />
      ))}
    </DepthCard>
  );

  // --- Render: TRADE -------------------------------------------------------
  const renderTrade = () => {
    const heldCount = cryptos.filter((c) => c.owned > 0).length;
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* Trade is a list, not a stage: Coinbase opens on its rows. */}
        <EconomyEventBanner context="crypto" />

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle
            title="Markets"
            right={<Text style={[styles.subText, { color: theme.textMuted }]}>{cryptos.length} coins · {heldCount} held</Text>}
          />
          {/* Regimes are per coin: each row names its own (CoinRow), and the
              coin page carries the full line. No single "Market:" line here. */}
          {renderCoinList(cryptos, 'crypto-markets')}
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle
            title="Open orders"
            right={<Text style={[styles.subText, { color: theme.textMuted }]}>{(market.openOrders ?? []).length} active</Text>}
          />
          {(market.openOrders ?? []).length === 0 ? (
            <EmptyText theme={theme} darkMode={darkMode}>
              No open orders. Tap a coin above to open its chart and place a market, limit, or stop order.
            </EmptyText>
          ) : (
            (market.openOrders ?? []).map((o) => (
              <OrderRow
                key={o.id}
                order={o}
                darkMode={darkMode}
                lifeStartWeek={lifeStartWeek}
                onCancel={() => {
                  cancelCryptoOrder(setGameState, o.id);
                  queueSave();
                }}
              />
            ))
          )}
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Recent fills" />
          {(market.orderHistory ?? []).length === 0 ? (
            <EmptyText theme={theme} darkMode={darkMode}>No fills yet.</EmptyText>
          ) : (
            (market.orderHistory ?? []).slice(0, 5).map((o) => (
              <OrderRow key={o.id} order={o} darkMode={darkMode} lifeStartWeek={lifeStartWeek} />
            ))
          )}
        </View>
      </View>
    );
  };

  // --- Render: MINE --------------------------------------------------------
  const renderMine = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {/* The rig stage: the baked server rack, its LED strip lit while rigs
          run (in its own light colour; the gold is the pool). The caption is
          the fleet's weekly output, above the art, never over it. */}
      <AppStage
        source={studioNightArt.serverRack.base}
        masks={rigLedMasks(totalMiners)}
        hue={HUE}
        number={{
          value: mineEstimate.usdPerWeek,
          format: (n) => `${formatMoneyCompact(n)}/wk`,
          label: 'Mining yield',
        }}
        accessibilityLabel={totalMiners > 0 ? `Server rack, ${totalMiners} rig${totalMiners === 1 ? '' : 's'} running` : 'Server rack, no rigs running'}
        testID="crypto-rig-stage"
      />
      <View style={{ gap: responsiveSpacing.xs }}>
        <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
          {totalMiners} rig{totalMiners === 1 ? '' : 's'} online · {formatHashrate(totalHashrate)} · mining {mineTargetId.toUpperCase()}
          {vsBtcPct != null ? ` · ${vsBtcPct}% of BTC` : ''}
        </Text>
        <View style={styles.pillRow}>
          <Chip
            label={`Difficulty ${difficultyMultiplier.toFixed(1)}×`}
            icon={<Activity size={scale(11)} color={theme.textMuted} />}
          />
          <Chip
            label={`Power ${formatMoneyCompact(mineEstimate.electricityUsd)}/wk`}
            icon={<Zap size={scale(11)} color={theme.textMuted} />}
          />
          {miningKeptPct < 100 && <Chip label={`Wealth cap: ${miningKeptPct}% kept`} />}
          <Chip
            label={totalMiners > 0 ? `${fleetBand.label} ${Math.round(fleetHealth)}%` : 'No rigs'}
            tint={totalMiners > 0 ? fleetBand.text : undefined}
          />
        </View>
      </View>

      {/* Mining target picker - keeps the existing selectedCrypto radio, now with
          a live readout of the coin miners are minting. */}
      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="Mining target" />
        <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
          Minting {mineTargetCoin?.name ?? mineTargetId.toUpperCase()}
          {mineTargetMarket ? ` · ${mineTargetMarket.regime} regime` : ''} · {formatPrice(mineTargetCoin?.price ?? 0)}
        </Text>
        <View style={styles.chipRow}>
          {cryptos.map((c) => (
            <Chip
              key={c.id}
              label={c.symbol}
              tint={SELECT_TINT}
              size="md"
              selected={mineTargetId === c.id}
              onPress={() => handleSelectMineTarget(c.id)}
              accessibilityLabel={`Mine ${c.name ?? c.symbol ?? c.id}`}
            />
          ))}
        </View>
      </View>

      {/* Auto-repair - arms the weekly tick that restores sub-50% rigs to 100%,
          paid from the chosen crypto. Turns durability from one-way decay into a
          managed resource. */}
      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle
          title="Auto-repair"
          right={
            <Chip
              label={autoRepairEnabled ? 'On' : 'Off'}
              icon={<Wrench size={scale(12)} color={autoRepairEnabled ? SELECT_TINT : theme.textMuted} />}
              tint={SELECT_TINT}
              selected={autoRepairEnabled}
              size="md"
              onPress={handleToggleAutoRepair}
              accessibilityLabel={`Weekly auto-repair, ${autoRepairEnabled ? 'on' : 'off'}`}
            />
          }
        />
        <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
          {autoRepairEnabled
            ? `Each week, rigs below 50% health are repaired - cheapest first - for as much as your ${autoRepairCryptoId.toUpperCase()} balance covers.`
            : 'Rigs lose 2–5% health per week, and below 50% their output falls. Enable to auto-restore worn rigs from a crypto of your choice.'}
        </Text>
        {/*
          Player report: "Auto repair in the crypto page does not work."
          It does, but two things made it look broken and neither was visible:

            1. It only touches rigs UNDER 50% health. At 2-5% decay per week
               that is 10-25 weeks of arming the toggle and watching nothing
               happen.
            2. It is BUDGETED by the funding coin. With a zero balance of the
               selected crypto it silently repairs nothing - no message, no
               log, no difference from the feature being broken.

          The caption above also used to promise rigs were "restored to 100%",
          which is only true when the balance covers the full bill.

          So state, every week, exactly what will happen next tick.
        */}
        {autoRepairEnabled && (
          <Text style={[styles.mineCaption, { color: autoRepairStatus.ok ? theme.textMuted : WARNING }]}>
            {autoRepairStatus.message}
          </Text>
        )}
        {autoRepairEnabled && (
          <View style={styles.chipRow}>
            {cryptos.map((c) => (
              <Chip
                key={c.id}
                label={c.symbol}
                tint={SELECT_TINT}
                size="md"
                selected={autoRepairCryptoId === c.id}
                onPress={() => handleSelectAutoRepairCrypto(c.id)}
                accessibilityLabel={`Fund auto-repair with ${c.name ?? c.symbol ?? c.id}`}
              />
            ))}
          </View>
        )}
      </View>

      {/* Rig hardware cards - status LED + spec chips + durability bar. The card
          opens a rig DETAIL page; the Buy button keeps its exact handler. */}
      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle
            title="Rigs"
            right={<Text style={[styles.subText, { color: theme.textMuted }]}>{formatHashrate(totalHashrate)} total</Text>}
          />
        {MINER_TIERS.map((tier) => {
          const owned = ownedMiners[tier.id] ?? 0;
          const price = MINER_PRICES[tier.id];
          const buyDisabled = cash < price || fleetAtCap;
          // Honest marginal yield for this tier - collapses to ~$0 at the cap.
          const tierMarginal = marginalYield(tier.id);
          const dur = owned > 0 ? (minerDurability[tier.id] ?? 100) : 0;
          const band = healthBand(dur);
          return (
            <Pressable
              key={tier.id}
              onPress={() => setSubView({ kind: 'rig', tierId: tier.id })}
              accessibilityRole="button"
              accessibilityLabel={`View ${tier.label} rig details. ${owned} owned.`}
              // The Buy button is drawn inside this row; an accessible row hides
              // it from VoiceOver, so buying is also a custom action here.
              accessibilityActions={buyDisabled ? undefined : [{ name: 'buy', label: `Buy ${tier.label} miner for ${formatMoneyCompact(price)}` }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'buy' && !buyDisabled) handleBuyMiner(tier.id);
              }}
              style={({ pressed }) => [getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
            >
              <View style={styles.rigHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.minerName, { color: theme.text }]}>{tier.label}</Text>
                  {/* The two spec pills (hashrate, per-unit yield) moved to the
                      rig detail page this row already opens - the list row is
                      the fleet's status, not its datasheet. */}
                  <Text style={[styles.rigStatus, { color: owned > 0 ? band.text : theme.textMuted }]}>
                    {owned > 0
                      ? `${band.label} · ${Math.round(dur)}% health · ${formatMoneyCompact(tierMarginal)}/wk each`
                      : `Not deployed · ${formatHashrate(tier.hashrate)}`}
                  </Text>
                </View>
                <Chip label={`×${owned}`} tint={SELECT_TINT} selected={owned > 0} accessibilityLabel={`${owned} owned`} />
                <ChevronRight size={scale(16)} color={theme.textMuted} />
              </View>

              {owned > 0 && <ProgressBar value={dur / 100} color={band.color} label={`${tier.label} durability`} />}

              <Pressable
                disabled={buyDisabled}
                onPress={() => handleBuyMiner(tier.id)}
                style={({ pressed }) => [styles.buyBtn,
                  { backgroundColor: buyDisabled ? theme.surfaceElevated : withAlpha(actionColors.primary, 0.16) }, pressed && { opacity: PRESSED_OPACITY }]}
                accessibilityRole="button"
                accessibilityLabel={
                  fleetAtCap
                    ? 'Fleet at $100K per week cap - buying adds no yield'
                    : `Buy ${tier.label} miner for ${formatMoneyCompact(price)}`
                }
                accessibilityState={{ disabled: buyDisabled }}
              >
                {/* Same action as the rig sheet's flat blue Buy: accent-tinted, white label (the accent is too dark for text on a card; a text-safe brand token is Stage 1). */}
                <Plus size={scale(13)} color={buyDisabled ? theme.textMuted : theme.text} />
                <Text style={[styles.buyBtnText, { color: buyDisabled ? theme.textMuted : theme.text }]}>
                  {fleetAtCap ? 'Fleet at $100K/wk cap' : `Buy · ${formatMoneyCompact(price)}`}
                </Text>
              </Pressable>

            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // --- Render: UPGRADES (enhanced mining progression) ----------------------
  // Surfaces the four previously-orphaned MiningActions tracks: per-tier miner
  // upgrades, mining pools, staking, energy, and automation. Every button
  // round-trips a real action + queueSave with honest disabled states.
  const renderUpgrades = () => {
    const warehouse = gameState.warehouse;
    const ownedTiers = MINER_TIERS.filter((t) => (ownedMiners[t.id] ?? 0) > 0);
    const hasRigs = ownedTiers.length > 0;
    // Effective upgrade target tier - fall back to the first owned rig so the
    // picker never points at a tier the player doesn't own.
    const effectiveTierId = ownedTiers.some((t) => t.id === upgradeTierId)
      ? upgradeTierId
      : ownedTiers[0]?.id ?? 'basic';
    const upgradeDefs = Object.values(MINER_UPGRADE_DEFINITIONS).flat();
    const existingUpgrades = warehouse?.upgrades ?? [];
    const upgradeLevelFor = (upgradeId: string) =>
      existingUpgrades.find((u) => u.id === upgradeId && u.minerId === effectiveTierId)?.level ?? 0;
    // Mirrors buyMinerUpgrade's diminishing-cost curve + inflation, so the price
    // shown is exactly what will be charged.
    const upgradeNextCost = (baseCost: number, level: number) =>
      getInflatedPrice(level === 0 ? baseCost : Math.round(baseCost * Math.pow(1.5, level)), priceIndex);

    const activePoolId = warehouse?.activePool;

    const stakingPositions = warehouse?.stakingPositions ?? [];
    const stakeableCoins = cryptos.filter((c) => (c.owned ?? 0) > 0);
    const effectiveStakeCoinId = stakeableCoins.some((c) => c.id === stakeCoinId)
      ? stakeCoinId
      : stakeableCoins[0]?.id ?? 'btc';
    const stakeCoin = cryptos.find((c) => c.id === effectiveStakeCoinId);
    const stakeOwned = stakeCoin?.owned ?? 0;

    const currentEnergy = warehouse?.energyType ?? 'standard';

    const automationLevel = warehouse?.automationLevel ?? 0;
    const automationMaxed = automationLevel >= 5;
    const automationCost = getInflatedPrice(Math.round(25000 * Math.pow(1.8, automationLevel)), priceIndex);
    const automationDisabled = automationMaxed || cash < automationCost;

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* Miner upgrades - per owned tier (efficiency / power / durability / cooling). */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle
            title="Miner upgrades"
            right={<Text style={[styles.subText, { color: theme.textMuted }]}>+yield · −power</Text>}
          />
          {!hasRigs ? (
            <EmptyText theme={theme} darkMode={darkMode}>
              Deploy a rig in the Mine tab first - upgrades boost the rigs you own.
            </EmptyText>
          ) : (
            <>
              <Text style={[styles.mineCaption, { color: theme.textMuted }]}>Upgrading fleet</Text>
              <View style={styles.chipRow}>
                {ownedTiers.map((t) => (
                  <Chip
                    key={t.id}
                    label={t.label}
                    tint={SELECT_TINT}
                    size="md"
                    selected={effectiveTierId === t.id}
                    onPress={() => setUpgradeTierId(t.id)}
                    accessibilityLabel={`Upgrade ${t.label}`}
                  />
                ))}
              </View>
              {upgradeDefs.map((def) => {
                const level = upgradeLevelFor(def.id);
                const maxed = level >= def.maxLevel;
                const cost = upgradeNextCost(def.baseCost, level);
                const disabled = maxed || cash < cost;
                return (
                  <View key={def.id} style={[getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={styles.rigHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.minerName, { color: theme.text }]}>{def.name}</Text>
                        <Text style={[styles.rigStatus, { color: theme.textMuted }]}>{def.description}</Text>
                      </View>
                      <Chip label={`Lv ${level}/${def.maxLevel}`} tint={SELECT_TINT} selected={level > 0} />
                    </View>
                    <Pressable
                      disabled={disabled}
                      onPress={() => handleBuyMinerUpgrade(def.id, effectiveTierId)}
                      style={({ pressed }) => [styles.buyBtn, { backgroundColor: disabled ? theme.surfaceElevated : accent.tint }, pressed && { opacity: PRESSED_OPACITY }]}
                      accessibilityRole="button"
                      accessibilityLabel={maxed ? `${def.name} at maximum level` : `Buy ${def.name} for ${formatMoneyCompact(cost)}`}
                      accessibilityState={{ disabled }}
                    >
                      <Plus size={scale(13)} color={disabled ? theme.textMuted : accent.brandText} />
                      <Text style={[styles.buyBtnText, { color: disabled ? theme.textMuted : accent.brandText }]}>
                        {maxed ? 'Maxed out' : cash < cost ? `Need ${formatMoneyCompact(cost)}` : `Upgrade · ${formatMoneyCompact(cost)}`}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* Mining pools - join/leave, with bonus/fee/net shown honestly. */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle
            title="Mining pools"
            right={
              activePoolId ? (
                <Chip
                  label="Leave pool"
                  tint={SELECT_TINT}
                  size="md"
                  onPress={handleLeavePool}
                  accessibilityLabel="Leave the active mining pool"
                />
              ) : undefined
            }
          />
          <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
            Pools boost the coin you mine ({mineTargetId.toUpperCase()}). Net = bonus × (1 − fee); above 1.00× beats solo.
          </Text>
          {MINING_POOLS.map((pool) => {
            const net = pool.bonusMultiplier * (1 - pool.fee);
            const isActive = pool.id === activePoolId;
            const matches = pool.cryptoId === mineTargetId;
            const disabled = isActive || !matches;
            return (
              <View key={pool.id} style={[getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.rigHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.minerName, { color: theme.text }]}>{pool.name}</Text>
                    <Text style={[styles.rigStatus, { color: theme.textMuted }]}>for {pool.cryptoId.toUpperCase()}</Text>
                  </View>
                  {isActive ? <Chip label="Active" tone="success" /> : null}
                  <Chip label={`net ${net.toFixed(2)}×`} tone={net >= 1 ? 'success' : 'danger'} />
                </View>
                <View style={styles.specRow}>
                  <Chip label={`Bonus +${Math.round((pool.bonusMultiplier - 1) * 100)}%`} />
                  <Chip label={`Fee ${Math.round(pool.fee * 100)}%`} />
                </View>
                <Pressable
                  disabled={disabled}
                  onPress={() => handleJoinPool(pool.id)}
                  style={({ pressed }) => [styles.buyBtn, { backgroundColor: disabled ? theme.surfaceElevated : accent.tint }, pressed && { opacity: PRESSED_OPACITY }]}
                  accessibilityRole="button"
                  accessibilityLabel={isActive ? `${pool.name} is your active pool` : `Join ${pool.name}`}
                  accessibilityState={{ disabled }}
                >
                  <Text style={[styles.buyBtnText, { color: disabled ? theme.textMuted : accent.brandText }]}>
                    {isActive ? 'Active pool' : matches ? 'Join pool' : `Mine ${pool.cryptoId.toUpperCase()} to join`}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Staking - lock crypto for weekly rewards; claim on maturity. */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle
            title="Staking"
            right={
              stakingPositions.length > 0 ? (
                <Chip
                  label="Claim rewards"
                  icon={<Coins size={scale(12)} color={SELECT_TINT} />}
                  tint={SELECT_TINT}
                  size="md"
                  onPress={handleClaimStaking}
                  accessibilityLabel="Claim matured staking rewards"
                />
              ) : undefined
            }
          />
          <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
            Lock crypto to earn weekly rewards. Longer locks pay more; principal returns at maturity.
          </Text>

          {stakingPositions.map((pos, i) => {
            const sym = cryptos.find((c) => c.id === pos.cryptoId)?.symbol ?? pos.cryptoId.toUpperCase();
            return (
              <Chip
                key={`${pos.cryptoId}-${i}`}
                label={`${formatCoin(pos.amount)} ${sym} · ${pos.lockWeeks}w · ${(pos.rewardRate * 100).toFixed(2)}%/wk`}
                style={styles.stakePosition}
              />
            );
          })}

          {stakeableCoins.length === 0 ? (
            <EmptyText theme={theme} darkMode={darkMode}>Buy some crypto in the Trade tab to stake it here.</EmptyText>
          ) : (
            <View style={[getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.mineCaption, { color: theme.textMuted }]}>Coin</Text>
              <View style={styles.chipRow}>
                {stakeableCoins.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.symbol}
                    tint={SELECT_TINT}
                    size="md"
                    selected={effectiveStakeCoinId === c.id}
                    onPress={() => setStakeCoinId(c.id)}
                    accessibilityLabel={`Stake ${c.symbol}`}
                  />
                ))}
              </View>
              <Text style={[styles.mineCaption, { color: theme.textMuted }]}>Lock period</Text>
              <View style={styles.chipRow}>
                {[1, 2, 3, 4].map((wk) => (
                  <Chip
                    key={wk}
                    label={`${wk}w · ${(STAKING_RATES[wk] * 100).toFixed(2)}%`}
                    tint={SELECT_TINT}
                    size="md"
                    selected={stakeLockWeeks === wk}
                    onPress={() => setStakeLockWeeks(wk)}
                    accessibilityLabel={`${wk} week lock at ${(STAKING_RATES[wk] * 100).toFixed(2)} percent weekly`}
                  />
                ))}
              </View>
              <Text style={[styles.mineCaption, { color: theme.textMuted }]}>
                Holding {formatCoin(stakeOwned)} {stakeCoin?.symbol ?? ''}
              </Text>
              <View style={styles.specRow}>
                {([0.25, 0.5, 1] as const).map((f) => (
                  <Pressable
                    key={f}
                    disabled={stakeOwned <= 0}
                    onPress={() => handleStake(f, effectiveStakeCoinId)}
                    style={({ pressed }) => [styles.buyBtn, { flex: 1, backgroundColor: stakeOwned <= 0 ? theme.surfaceElevated : accent.tint }, pressed && { opacity: PRESSED_OPACITY }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Stake ${f === 1 ? 'the maximum' : `${f * 100} percent`} of ${stakeCoin?.symbol ?? 'holdings'}`}
                    accessibilityState={{ disabled: stakeOwned <= 0 }}
                  >
                    <Text style={[styles.buyBtnText, { color: stakeOwned <= 0 ? theme.textMuted : accent.brandText }]}>{f === 1 ? 'Max' : `${f * 100}%`}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Energy system - one-time install cuts weekly power cost. */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Energy system" />
          <Text style={[styles.mineCaption, { color: theme.textMuted }]}>Cleaner energy cuts weekly power costs. One-time install.</Text>
          {(['solar', 'wind', 'hybrid'] as const).map((et) => {
            const energy = ENERGY_TYPES[et];
            const installed = currentEnergy === et;
            const cost = getInflatedPrice(energy.cost, priceIndex);
            const disabled = installed || cash < cost;
            return (
              <View key={et} style={[getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.rigHeader}>
                  <Zap size={scale(15)} color={installed ? accent.success : theme.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.minerName, { color: theme.text }]}>{energy.name}</Text>
                    <Text style={[styles.rigStatus, { color: theme.textMuted }]}>−{Math.round(energy.efficiency * 100)}% power cost</Text>
                  </View>
                  {installed ? <Chip label="Installed" tint={SELECT_TINT} selected /> : null}
                </View>
                <Pressable
                  disabled={disabled}
                  onPress={() => handleUpgradeEnergy(et)}
                  style={({ pressed }) => [styles.buyBtn, { backgroundColor: disabled ? theme.surfaceElevated : accent.tint }, pressed && { opacity: PRESSED_OPACITY }]}
                  accessibilityRole="button"
                  accessibilityLabel={installed ? `${energy.name} already installed` : `Install ${energy.name} for ${formatMoneyCompact(cost)}`}
                  accessibilityState={{ disabled }}
                >
                  <Text style={[styles.buyBtnText, { color: disabled ? theme.textMuted : accent.brandText }]}>
                    {installed ? 'Installed' : cash < cost ? `Need ${formatMoneyCompact(cost)}` : `Install · ${formatMoneyCompact(cost)}`}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Automation - +2% fleet yield per level, up to 5. */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Automation" />
          <Text style={[styles.mineCaption, { color: theme.textMuted }]}>Each level adds +2% mining yield across the whole fleet.</Text>
          <View style={[getGlassCard(darkMode, 6), styles.rigCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rigHeader}>
              <Gauge size={scale(15)} color={theme.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.minerName, { color: theme.text }]}>Automation</Text>
                <Text style={[styles.rigStatus, { color: theme.textMuted }]}>+{automationLevel * 2}% fleet yield</Text>
              </View>
              <Chip label={`${automationLevel}/5`} tint={SELECT_TINT} selected />
            </View>
            <Pressable
              disabled={automationDisabled}
              onPress={handleUpgradeAutomation}
              style={({ pressed }) => [styles.buyBtn, { backgroundColor: automationDisabled ? theme.surfaceElevated : accent.tint }, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="button"
              accessibilityLabel={automationMaxed ? 'Automation at maximum level' : `Upgrade automation for ${formatMoneyCompact(automationCost)}`}
              accessibilityState={{ disabled: automationDisabled }}
            >
              <Plus size={scale(13)} color={automationDisabled ? theme.textMuted : accent.brandText} />
              <Text style={[styles.buyBtnText, { color: automationDisabled ? theme.textMuted : accent.brandText }]}>
                {automationMaxed ? 'Maxed out' : cash < automationCost ? `Need ${formatMoneyCompact(automationCost)}` : `Upgrade · ${formatMoneyCompact(automationCost)}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  // --- Render: PORTFOLIO ---------------------------------------------------
  const renderPortfolio = () => {
    // Halving countdown: BTC halves every ~208 weeks (4 game years) of game time.
    // The halving is fully wired: the crypto weekly tick fires it at 208w
    // (lib/crypto/weeklyTick.ts) and applyMiningCryptos scales the mined reward by
    // 0.5^halvingCount - this UI lights up the countdown to that event.
    const HALVING_INTERVAL_WEEKS = 208;
    // An absent marker means "no halving yet this life": the tick stamps the
    // current week rather than halving (lib/crypto/weeklyTick.ts). Reading it
    // as 0 showed "0 weeks to halving" on every start older than 22.
    const recorded = market.lastHalvingWeek;
    const lastHalving = typeof recorded === 'number' && Number.isFinite(recorded) && recorded <= gameState.weeksLived
      ? recorded
      : gameState.weeksLived;
    const nextHalvingWeek = lastHalving + HALVING_INTERVAL_WEEKS;
    const weeksToHalving = Math.max(0, nextHalvingWeek - gameState.weeksLived);

    // Dirty-BTC indicator: dirty BTC sits in the dark-web wallet; exchanges refuse it.
    const dirtyBtc = gameState.darkWeb?.dirtyBtc ?? 0;
    const btcPrice = cryptos.find((c) => c.id === 'btc')?.price ?? 0;
    const dirtyBtcUSD = dirtyBtc * btcPrice;

    return (
    <View style={{ gap: responsiveSpacing.lg }}>
      {/* Wallet: the portfolio value as the number, no object (S3 §B2). The
          BTC balance it used to repeat is the BTC row under Holdings. */}
      <AppStage
        hue={HUE}
        number={{
          value: portfolioTotalValue,
          format: formatMoneyCompact,
          label: 'Portfolio value',
          delta: { value: portfolioUnrealizedPL, caption: 'unrealized' },
        }}
        testID="crypto-portfolio-stage"
      />

      {dirtyBtc > 0 && (
        // Hard Rule #7: the caution accent was a scale(4) amber bar down the
        // left edge, clipped by borderRadius.xl + overflow:hidden. Its comment
        // argued it was fine because it was thin - the rule bans the shape, not
        // the thickness. Amber moves onto the full border, and the warning
        // headline inside is already amber.
        <View style={[getGlassCard(darkMode, 6), styles.noticeCard, { backgroundColor: theme.surface, borderColor: WARNING }]}>
          <View style={styles.noticeBody}>
            <View style={styles.noticeTitleRow}>
              <AlertTriangle size={scale(14)} color={WARNING} />
              <Text style={[styles.dirtyTitle, { color: WARNING }]}>
                {dirtyBtc.toFixed(4)} ₿ tainted ({formatMoneyCompact(dirtyBtcUSD)})
              </Text>
            </View>
            <Text style={[styles.subText, { color: theme.textMuted }]}>
              Exchanges refuse dirty BTC. Launder it in the Onion app before it can be sold here.
            </Text>
          </View>
        </View>
      )}

      <View style={[getGlassCard(darkMode, 6), styles.noticeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.noticeBody}>
          <View style={styles.noticeTitleRow}>
            <Hammer size={scale(14)} color={theme.textMuted} />
            <Text style={[styles.dirtyTitle, { color: theme.text }]}>
              Next halving in {weeksToHalving} {weeksToHalving === 1 ? 'week' : 'weeks'}
            </Text>
          </View>
          <Text style={[styles.subText, { color: theme.textMuted }]}>
            BTC supply halves every ~4 years. Historically a bull-regime catalyst.
          </Text>
        </View>
      </View>

      <StatStrip
        items={[
          { label: 'Cost basis', value: formatMoneyCompact(portfolioCostBasis) },
          {
            label: 'Realized YTD',
            value: formatMoneyCompact(market.realizedGainsThisYear),
            tint: market.realizedGainsThisYear < 0 ? accent.dangerText : undefined,
          },
          {
            label: 'Lifetime realized',
            value: formatMoneyCompact(market.totalRealizedGains),
            tint: market.totalRealizedGains < 0 ? accent.dangerText : undefined,
          },
        ]}
      />

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="Holdings" />
        {cryptos.filter((c) => c.owned > 0).length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>You don&apos;t hold any crypto yet.</EmptyText>
        ) : (
          renderCoinList(cryptos.filter((c) => c.owned > 0), 'crypto-holdings', 'holding')
        )}
      </View>

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle
          title="DCA schedules"
          right={
            <Chip
              label="Schedule"
              icon={<Plus size={scale(12)} color={SELECT_TINT} />}
              tint={SELECT_TINT}
              size="md"
              onPress={() => setShowDCA(true)}
              accessibilityLabel="Schedule a new DCA crypto purchase"
            />
          }
        />
        {(market.dcaRules ?? []).length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            Schedule recurring buys from a bank account to dollar-cost average into a coin.
          </EmptyText>
        ) : (
          (market.dcaRules ?? []).map((rule) => (
            <DCARuleRow
              key={rule.id}
              rule={rule}
              currentWeek={gameState.weeksLived}
              darkMode={darkMode}
              onDelete={() => {
                removeCryptoDCA(setGameState, rule.id);
                queueSave();
              }}
            />
          ))
        )}
      </View>
    </View>
    );
  };

  // --- Render: RIG DETAIL (sub-view) ---------------------------------------
  const renderRigDetail = (tierId: string) => {
    const tier = MINER_TIERS.find((t) => t.id === tierId);
    if (!tier) {
      return (
        <EmptyText theme={theme} darkMode={darkMode}>Rig not found. Tap Back to return.</EmptyText>
      );
    }
    const owned = ownedMiners[tier.id] ?? 0;
    const price = MINER_PRICES[tier.id];
    const canAfford = cash >= price;
    const dur = owned > 0 ? (minerDurability[tier.id] ?? 100) : 0;
    const band = healthBand(dur);
    // Fleet + per-unit yields now reflect the SELECTED mining coin (honest -
    // difficulty × halving × coin price × electricity), not the old BTC-at-1.0 static.
    const fleetYield = fleetYieldForTier(tier.id, owned);
    const unitYield = perUnitYield(tier.id);
    const fleetHash = owned * tier.hashrate;
    const repairFull = MINER_REPAIR_COSTS[tier.id] ?? 0;
    // Repair cost scales with damage + unit count (mirrors applyMiningWarehouse).
    const repairNow = owned > 0 ? repairFull * ((100 - dur) / 100) * owned : 0;
    const canRepair = owned > 0 && dur < 100 && repairNow > 0 && cash >= repairNow;

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* This model on the rack: its LEDs lit while units of it run; the
            caption is the model's hashrate, above the art. */}
        <AppStage
          source={studioNightArt.serverRack.base}
          masks={rigLedMasks(owned)}
          hue={HUE}
          number={{ value: tier.hashrate, format: formatHashrate, label: 'Mining rig' }}
          accessibilityLabel={owned > 0 ? `${tier.label}, ${owned} running` : `${tier.label}, not deployed`}
          testID="crypto-rig-detail-stage"
        />
        <View style={{ gap: responsiveSpacing.xs }}>
          <Text style={[styles.mineCaption, { color: owned > 0 ? band.text : theme.textMuted }]}>
            {owned > 0 ? `${band.label} · ${Math.round(dur)}% health` : 'Not deployed'}
          </Text>
          <View style={styles.pillRow}>
            <Chip
              label={`${formatMoneyCompact(unitYield)}/wk per unit`}
              icon={<Zap size={scale(11)} color={theme.textMuted} />}
              accessibilityLabel={`${formatMoneyCompact(unitYield)} per week in ${mineTargetId.toUpperCase()} per unit`}
            />
          </View>
        </View>

        {/* Four cards became three: unit price is the Buy button's own label. */}
        <StatStrip
          items={[
            { label: 'Owned', value: owned },
            { label: 'Fleet hashrate', value: formatHashrate(fleetHash) },
            { label: 'Fleet yield', value: `${formatMoneyCompact(fleetYield)}/wk` },
          ]}
        />

        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Condition" />
          <View style={[getGlassCard(darkMode, 6), styles.conditionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {owned > 0 ? (
              <>
                <View style={styles.conditionRow}>
                  <Text style={[styles.conditionLabel, { color: theme.textMuted }]}>Durability</Text>
                  <Text style={[styles.conditionValue, { color: band.text }]}>{Math.round(dur)}%</Text>
                </View>
                <ProgressBar value={dur / 100} color={band.color} label="Durability" />
                <View style={styles.conditionRow}>
                  <Text style={[styles.conditionLabel, { color: theme.textMuted }]}>Output</Text>
                  <Text style={[styles.conditionValue, { color: band.text }]}>
                    {Math.round(minerDurabilityYieldFactor(dur) * 100)}%
                  </Text>
                </View>
                <View style={styles.conditionRow}>
                  <View style={styles.conditionInline}>
                    <Activity size={scale(12)} color={theme.textMuted} />
                    <Text style={[styles.conditionLabel, { color: theme.textMuted }]}>Network difficulty</Text>
                  </View>
                  <Text style={[styles.conditionValue, { color: theme.text }]}>{difficultyMultiplier.toFixed(1)}×</Text>
                </View>
                {/* Repair CTA - the old "$X" readout is now an actionable inset
                    chip (single loud CTA reserved for Buy). Restores durability to
                    100% and debits the displayed cost. Disabled at full health. */}
                <Pressable
                  disabled={!canRepair}
                  onPress={() => handleRepairRig(tier.id)}
                  style={({ pressed }) => [styles.buyBtn,
                    { backgroundColor: canRepair ? accent.tint : theme.surfaceElevated, marginTop: responsiveSpacing.xs }, pressed && { opacity: PRESSED_OPACITY }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Repair ${tier.label} for ${formatMoneyCompact(repairNow)}`}
                  accessibilityState={{ disabled: !canRepair }}
                >
                  <Wrench size={scale(13)} color={canRepair ? accent.brandText : theme.textMuted} />
                  <Text style={[styles.buyBtnText, { color: canRepair ? accent.brandText : theme.textMuted }]}>
                    {dur >= 100
                      ? 'Fully repaired'
                      : cash < repairNow
                        ? `Repair · need ${formatMoneyCompact(repairNow)}`
                        : `Repair now · ${formatMoneyCompact(repairNow)}`}
                  </Text>
                </Pressable>
              </>
            ) : (
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No units deployed. Rigs lose 2–5% health per week; below 50% their output falls, down to a quarter at 0%.
                Full repair runs {formatMoneyCompact(repairFull)} per unit at 0%.
              </Text>
            )}
          </View>
        </View>

        <Button
          emphasis="primary"
          size="lg"
          fullWidth
          disabled={!canAfford || fleetAtCap}
          testID="crypto-rig-buy"
          label={
            fleetAtCap
              ? 'Fleet at $100K/wk cap'
              : canAfford
                ? `Buy ${tier.label} · ${formatMoneyCompact(price)}`
                : `Need ${formatMoneyCompact(price)}`
          }
          accessibilityLabel={
            fleetAtCap
              ? 'Fleet at $100K per week cap - buying adds no yield'
              : `Buy ${tier.label} miner for ${formatMoneyCompact(price)}`
          }
          onPress={() => handleBuyMiner(tier.id)}
        />

        {/* Sell - the removal half of rig ownership (BBQ report). It used to sit
            beside Buy on every row of the Mine list, which put two money buttons
            on eight cards; it belongs on the page you open to manage one model.
            Same handler, same 50%-of-catalogue quote, same confirm. */}
        {owned > 0 ? (
          <Button
            emphasis="destructive"
            fullWidth
            onPress={() => handleSellMiner(tier.id, tier.label)}
            label={`Sell · ${formatMoneyCompact(Math.floor(price * 0.5))}`}
            accessibilityLabel={`Sell one ${tier.label} for ${formatMoneyCompact(Math.floor(price * 0.5))}`}
          />
        ) : null}

        {/* Sell all - only worth a second button once one-at-a-time is tedious,
            so it appears from the second unit up. */}
        {owned > 1 ? (
          <Button
            emphasis="destructive"
            fullWidth
            onPress={() => handleSellAllMiners(tier.id, tier.label)}
            label={`Sell all ${owned} · ${formatMoneyCompact(Math.floor(price * 0.5) * owned)}`}
            accessibilityLabel={`Sell all ${owned} ${tier.label} rigs for ${formatMoneyCompact(Math.floor(price * 0.5) * owned)}`}
          />
        ) : null}
      </View>
    );
  };

  // --- Render: COIN DETAIL (sub-view) --------------------------------------
  const renderCoinDetail = (coinId: string) => {
    const coin = cryptos.find((c) => c.id === coinId);
    if (!coin) {
      return (
        <EmptyText theme={theme} darkMode={darkMode}>Coin not found. Tap Back to return.</EmptyText>
      );
    }
    const cm = market.coinMarkets[coinId];
    const cb = market.costBasis?.[coinId];
    const change = coin.changePercent ?? 0;
    const ownedUsd = coin.owned * coin.price;
    const avgCost = cb && cb.totalShares > 0 ? cb.totalCost / cb.totalShares : 0;
    const unrealized = cb ? ownedUsd - cb.totalCost : 0;
    const history = cm?.priceHistory ?? [];
    const chartDir = historyDirection(history);
    const chartColor = chartDir === 'up' ? accent.success : chartDir === 'down' ? accent.danger : theme.textMuted;

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* The coin on its stage over the gold pool; the price is the
            caption number, above the art (never text over art). */}
        <AppStage
          source={studioNightArt.coin.base}
          hue={HUE}
          number={{ value: coin.price, format: formatPrice, label: `${coin.symbol} · ${coin.name}` }}
          accessibilityLabel={`${coin.name} coin`}
          testID="crypto-coin-stage"
        />

        {cm && (
          <RegimeBanner regime={cm.regime} symbol={coin.symbol} darkMode={darkMode} />
        )}

        {/* Price history: green up, red down, muted when flat. */}
        <DepthCard level="e1" padding="compact" testID="crypto-coin-chart">
          <Sparkline history={history} height={scale(116)} color={chartColor} fillColor={withAlpha(chartColor, 0.12)} />
        </DepthCard>

        {/* The three numbers a position is judged on. The other three (spread,
            position value, average cost) are reference figures, so they read as
            key/value rows rather than six competing cards. */}
        <StatStrip
          items={[
            {
              label: 'Weekly change',
              value: `${change > 0 ? '+' : ''}${change.toFixed(2)}%`,
              tint: signedTint(change),
            },
            { label: `Holdings (${coin.symbol})`, value: formatCoin(coin.owned) },
            {
              label: 'Unrealized P/L',
              value: cb ? `${unrealized >= 0 ? '+' : ''}${formatMoneyCompact(unrealized)}` : '-',
              tint: cb ? signedTint(unrealized) : undefined,
            },
          ]}
        />

        <View style={[getGlassCard(darkMode, 6), styles.kvCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {[
            { label: 'Bid/ask spread', value: cm ? `${(cm.bidAskSpread * 100).toFixed(2)}%` : '-' },
            { label: 'Position value', value: formatMoneyCompact(ownedUsd) },
            { label: 'Avg cost', value: avgCost > 0 ? formatPrice(avgCost) : '-' },
          ].map((row, i, all) => (
            <KeyValueRow key={row.label} label={row.label} value={row.value} divider={i < all.length - 1} />
          ))}
        </View>

        {/* The one primary on this page: the global accent, not the app's gold. */}
        <Button
          emphasis="primary"
          size="lg"
          fullWidth
          label={`Place Order · ${coin.symbol}`}
          accessibilityLabel={`Place an order for ${coin.name}`}
          onPress={() => setOrderCoin(coin)}
          testID="crypto-place-order"
        />
      </View>
    );
  };

  const detailTitle =
    subView?.kind === 'rig'
      ? (MINER_TIERS.find((t) => t.id === subView.tierId)?.label ?? 'Rig')
      : subView?.kind === 'coin'
        ? (cryptos.find((c) => c.id === subView.coinId)?.name ?? 'Coin')
        : 'Crypto';

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      <AppHeader
        title={detailTitle}
        onBack={handleBack}
        backLabel={subView ? 'Back to Crypto' : 'Back'}
        right={<CashChip value={formatMoneyCompact(cash)} />}
      />

      {/* Tab strip only anchors the top-level views; detail pages are anchored by
          their own hero card. */}
      {!subView && (
        <SegmentedControl<Tab>
          segments={TABS.map((t) => ({ key: t.id, label: t.label, icon: t.icon }))}
          value={activeTab}
          onChange={setActiveTab}
          activeColor={HUE}
          style={styles.tabBar}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
      >
        {subView?.kind === 'rig'
          ? renderRigDetail(subView.tierId)
          : subView?.kind === 'coin'
            ? renderCoinDetail(subView.coinId)
            : activeTab === 'trade'
              ? renderTrade()
              : activeTab === 'mine'
                ? renderMine()
                : activeTab === 'upgrades'
                  ? renderUpgrades()
                  : renderPortfolio()}
      </ScrollView>

      <PlaceOrderModal
        visible={!!orderCoin}
        coin={cryptos.find(c => c.id === orderCoin?.id) ?? null}
        reservedCash={(market.openOrders ?? []).filter(o => o.status === 'open' && o.side === 'buy').reduce((sum, o) => sum + o.amount * 1.01, 0)}
        reservedUnits={(market.openOrders ?? []).filter(o => o.status === 'open' && o.side === 'sell' && o.cryptoId === orderCoin?.id).reduce((sum, o) => sum + o.amount, 0)}
        cash={cash}
        darkMode={darkMode}
        onClose={() => setOrderCoin(null)}
        onSubmit={handlePlaceOrder}
      />

      <DCAModal
        visible={showDCA}
        cashAvailable={cash}
        cryptos={cryptos}
        accounts={banking?.accounts ?? []}
        darkMode={darkMode}
        onClose={() => setShowDCA(false)}
        onSubmit={(input) => {
          addCryptoDCA(setGameState, input);
          queueSave();
          setShowDCA(false);
        }}
      />

      {/* A big rig buy: the rack's LED strip lights as it becomes yours. */}
      {acquiredRig ? (
        <AcquireSheet
          visible={acquiredRigOpen}
          onDone={() => setAcquiredRigOpen(false)}
          asset={studioNightArt.serverRack.base}
          masks={rigLedMasks(true)}
          assetLabel={`${acquiredRig.label} server rack`}
          hue={HUE}
          kicker="New rig"
          title={acquiredRig.label}
          accentLine="Racked and mining from next week."
          cash={{ before: acquiredRig.before, after: acquiredRig.after }}
          stats={[
            { label: 'Owned', value: `×${acquiredRig.owned}` },
            { label: 'Per rig', value: `${formatMoneyCompact(acquiredRig.weekly)}/wk` },
          ]}
          testID="crypto-rig-acquire"
        />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Presentational building blocks (composed locally; Slate Glass recipes).
// ---------------------------------------------------------------------------

/** SVG price sparkline. Uses REAL history only; a single point renders a flat
 *  baseline (never fabricates a history array). Width is measured on layout. */
function Sparkline({
  history,
  height,
  color,
  fillColor,
}: {
  history: { price: number }[];
  height: number;
  color: string;
  fillColor: string;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - w) > 1) setW(next);
  };
  const prices = (history ?? []).map((p) => p.price).filter((n) => isFinite(n));
  const pad = 3;
  const h = Math.max(1, height);

  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;

  let body: React.ReactNode = null;
  if (w > 0) {
    if (prices.length < 2 || max === min) {
      // Real history has <2 points or no variation yet - a flat baseline
      // (never a fabricated history array).
      const y = (h / 2).toFixed(1);
      body = (
        <Svg width={w} height={h}>
          <Polyline points={`${pad},${y} ${(w - pad).toFixed(1)},${y}`} stroke={color} strokeWidth={2} fill="none" strokeOpacity={0.5} />
        </Svg>
      );
    } else {
      const range = max - min || 1;
      const n = prices.length;
      const xAt = (i: number) => pad + (i / (n - 1)) * (w - pad * 2);
      const yAt = (p: number) => pad + (1 - (p - min) / range) * (h - pad * 2);
      const pts = prices.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p).toFixed(1)}`).join(' ');
      const areaD =
        `M ${xAt(0).toFixed(1)},${(h - pad).toFixed(1)} ` +
        prices.map((p, i) => `L ${xAt(i).toFixed(1)},${yAt(p).toFixed(1)} `).join('') +
        `L ${xAt(n - 1).toFixed(1)},${(h - pad).toFixed(1)} Z`;
      body = (
        <Svg width={w} height={h}>
          <Path d={areaD} fill={fillColor} />
          <Polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      );
    }
  }

  return (
    <View onLayout={onLayout} style={{ width: '100%', height: h }}>
      {body}
    </View>
  );
}

export default function BitcoinMiningApp(props: BitcoinMiningAppProps) {
  return (
    <ErrorBoundary>
      <BitcoinMiningAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  kvCard: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    paddingHorizontal: responsiveSpacing.md,
  },
  stakePosition: { alignSelf: 'flex-start' },
  noticeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },
  // Segmented control (getGlassCategoryTabsContainer applied inline) sits
  // directly under the top bar and anchors the screen.
  tabBar: {
    flexDirection: 'row',
    gap: scale(4),
    marginHorizontal: responsiveSpacing.md,
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.sm,
  },
  subText: {
    fontSize: responsiveFontSize.xs,
    marginTop: 2,
  },
  emptyText: {
    fontSize: responsiveFontSize.sm,
    opacity: 0.6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(6),
    marginTop: responsiveSpacing.sm,
  },
  mineCaption: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'] },
  // Rig hardware card.
  rigCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  rigHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  rigStatus: { fontSize: responsiveFontSize.xs, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  specRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(6),
  },
  minerName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  buyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: touchTargets.minimum,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
  },
  buyBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  // LED status dot.
  // Durability bar.
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.xs,
  },
  // Rig detail condition card.
  conditionCard: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },
  conditionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  conditionInline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  conditionLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  conditionValue: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  // Notice cards (tainted BTC / halving) - Recipe A. Outer carries shadow +
  // radius + fill + border; noticeInner clips the caution stripe to the radius.
  noticeCard: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },
  noticeBody: {
    flex: 1,
    padding: responsiveSpacing.md,
    gap: 4,
  },
  dirtyTitle: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
