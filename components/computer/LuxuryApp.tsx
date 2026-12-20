import { uiPalette, getThemeColors, accent } from '@/lib/config/theme';
/**
 * LuxuryApp - desktop "Luxury & Collectibles" screen.
 *
 * An aspirational late-game cash sink hosted as a computer mini-app (same model
 * as RealEstateApp / GamingApp): browse an auction catalogue, buy with in-game
 * cash, and keep owned trophies in a lit cabinet (each has weekly upkeep + a
 * happiness/prestige benefit). Stage 7 wave B (audit/S3.md §B11):
 *  - Browse: lots as catalogue cards (image, "Lot 01 · Entry", the price as
 *    the number, upkeep + prestige as one muted line). Tapping a lot opens the
 *    DETAIL SHEET, whose Buy is the one primary.
 *  - Collection: a two-column vitrine of slate plinths. Owned objects stand lit
 *    on theirs; the rest are dark silhouettes. The "n / 12" caption is the
 *    cabinet filling up, and the empty cabinet IS the empty state.
 *  - A buy worth >= MONEY_OUT_LARGE_SHARE of cash opens the AcquireSheet with
 *    the real cash before/after; a smaller one keeps the toast.
 *  - Buy/sell still route through the shared ConfirmDialog; shortfalls are a
 *    calm toast.
 *
 * Cash safety: buy/sell dispatch LuxuryActions, which route every cash move
 * through the canonical applyMoneyDelta (stats.money only - never a mirrored bank
 * balance). This component never mutates money directly.
 */

import { cue } from '@/utils/cue';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  type ImageSourcePropType,
  Pressable,
} from 'react-native';
import { Crown, Gem, ShoppingBag } from 'lucide-react-native';
import {
  RowGlyph,
  rowGlyph,
  LUXURY_COLLECTION_GLYPH,
  LUXURY_COLLECTION_TIER,
  ROW_GLYPH_FALLBACK,
} from '@/components/ui/rowGlyphs';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import ConfirmDialog from '@/components/ConfirmDialog';
import usePressableScale from '@/hooks/usePressableScale';
import { useTimerManager } from '@/hooks/useTimerManager';
import {
  responsiveFontSize,
  responsiveSpacing,
  responsiveBorderRadius,
  scale,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';

import { getGlassCard } from '@/utils/glassmorphismStyles';
import { formatMoney } from '@/utils/moneyFormatting';
import { logger } from '@/utils/logger';
import { useToast } from '@/contexts/ToastContext';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import ProgressBar from '@/components/ui/ProgressBar';
import Button from '@/components/ui/Button';
import AppStage from '@/components/stage/AppStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import EmptyStage from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MODAL_HANDOFF_MS, purchaseGetsMoment } from '@/lib/config/motion';
import { appStageHue } from '@/lib/config/appIdentity';
import BaseModal from '@/components/ui/BaseModal';
import {
  LUXURY_CATALOG,
  type LuxuryItem,
  getOwnedLuxuryItems,
  getTotalLuxuryMarketValue,
  getTotalLuxuryUpkeep,
  getTotalLuxuryValue,
  getTotalLuxuryPrestige,
  getLuxuryHoldingValue,
  luxuryItemHappiness,
  getCondition,
  getItemPremium,
  getExpectedWeeklyLoss,
  getRestoreCost,
  CONDITION_POOR,
  isLuxuryLifeComplete,
  getAllCollectionProgress,
  getLuxuryTitle,
  LUXURY_LIFE_MIN_ITEMS,
  LUXURY_LIFE_VALUE_THRESHOLD,
  verbsForItem,
  getVerbAvailability,
  isHostingVenue,
  getGuestList,
  getHostingAvailability,
  quoteEvent,
  EVENT_TIERS,
} from '@/lib/luxury';
import { mindsetEffects } from '@/lib/mindset/effects';
import {
  hostLuxuryEvent,
  performLuxuryVerb,
  purchaseLuxuryItem,
  restoreLuxuryItem,
  sellLuxuryItem,
  setLuxuryInsurance,
} from '@/contexts/game/actions/LuxuryActions';
import { luxuryArtFor, luxuryTierVisual } from '@/components/computer/luxury/luxuryArt';

// Identity (S3 §1.1, Stage 7): the champagne hue from APP_IDENTITY lives ONLY
// in the AppStage pool and the active segment icon. It was `accent.info` blue,
// on chips, bars and icons. Actions use the one global accent: the detail
// sheet's Buy is the one primary and a lot card carries no button at all.
// Emerald = a set complete (a real state); amber = an item in poor condition.
const HUE = appStageHue('luxury');

const EMERALD = accent.success;
const AMBER = accent.warning;

/**
 * Unowned objects in the cabinet: the same art, dimmed. The luxury art is an
 * opaque 2:1 picture, so a `tintColor` silhouette came out as a slate
 * rectangle (Stage 7B screenshots); a dim picture reads as "on display, not
 * yours" until the transparent regenerations land and a true silhouette works.
 */
const UNOWNED_OPACITY = 0.32;
/** Above this many owned objects, the per-plinth glows go (the stage pool stays). */
export const CABINET_GLOW_MAX = 6;
/**
 * ConfirmDialog is an RN Modal and so is the AcquireSheet: a swap in one commit
 * strands the closing layer on iOS (tasks/lessons.md 2026-09-25), so the sheet
 * opens after the same settle the detail sheet already waits for.
 */
const MODAL_SETTLE_MS = MODAL_HANDOFF_MS;
/** Cabinet bay geometry. */
const BAY_STAGE_H = scale(118);
/**
 * The plinth is a 512 px square whose disc fills the full width but only
 * rows 147-333 (the rest is transparent; measured on the art reset's slate
 * disc, 2026-12-20; the baked disc was 163-366). Drawn square at this width, its disc
 * is as wide as the bay; it is pulled down so the disc's lower edge (65% down
 * the image) lands on the bay floor. A 46 pt tall box showed a 46 pt disc.
 */
const BAY_PLINTH_W = scale(130);
const BAY_OBJECT_W = scale(124);
const BAY_PLINTH_DROP = BAY_PLINTH_W * (1 - 333 / 512);
const BAY_PLINTH_H = BAY_PLINTH_W * ((333 - 147) / 512);
const BAY_POOL = scale(150);

type IconType = React.ComponentType<{ size?: number; color?: string }>;
type ThemeColors = ReturnType<typeof getThemeColors>;
type Tab = 'browse' | 'collection';

const TABS: { key: Tab; label: string; icon: IconType }[] = [
  { key: 'browse', label: 'Browse', icon: ShoppingBag },
  { key: 'collection', label: 'Collection', icon: Gem },
];

const clampUnit = (n: number): number => Math.max(0, Math.min(1, isFinite(n) ? n : 0));

const TIER_WORD: Record<LuxuryItem['tier'], string> = {
  entry: 'Entry',
  premium: 'Premium',
  elite: 'Elite',
  ultra: 'Ultra',
};

/** "Lot 01 · Entry" - the catalogue position and the tier, as one muted kicker. */
export function lotKicker(item: LuxuryItem): string {
  const index = LUXURY_CATALOG.findIndex((i) => i.id === item.id);
  const lot = String((index >= 0 ? index : 0) + 1).padStart(2, '0');
  return `Lot ${lot} · ${TIER_WORD[item.tier] ?? item.tier}`;
}

/** "$120/wk upkeep · +2 prestige" - what owning it costs and pays, one muted line. */
export function lotUpkeepLine(item: LuxuryItem): string {
  return `${formatMoney(item.weeklyUpkeep)}/wk upkeep · +${item.prestige} prestige`;
}

/** S3 §1.3: a buy worth this share of cash (before the buy) or more gets the AcquireSheet. */
export function luxuryBuyGetsSheet(price: number, cashBefore: number): boolean {
  return purchaseGetsMoment(price, cashBefore);
}

/** The lot's artwork, or the studio-night gem when an id ever ships without art. */
const lotSource = (item: LuxuryItem): ImageSourcePropType => luxuryArtFor(item.id) ?? studioNightArt.gem.base;

/** The lot's artwork at its own 2:1 shape, on the art canvas. Decorative: the card names it. */
function LotArt({ item, testID }: { item: LuxuryItem; testID?: string }) {
  return (
    <View style={styles.lotArt} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image
        source={lotSource(item)}
        style={styles.fill}
        resizeMode="contain"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
        testID={testID}
      />
    </View>
  );
}

/**
 * Catalogue card - an auction lot (S3 §B11). The image is the card; under it
 * the muted lot kicker, the name, the price as the number (white), and upkeep
 * plus prestige as ONE muted line. No Buy here: several lots share a viewport
 * and none of them may be the primary, so the whole card opens the detail
 * sheet, whose Buy is the one primary. No glow per card (S3 §1.6).
 */
function LuxuryCard({
  item,
  darkMode,
  theme,
  onOpen,
}: {
  item: LuxuryItem;
  darkMode: boolean;
  theme: ThemeColors;
  onOpen: (item: LuxuryItem) => void;
}) {
  const press = usePressableScale({ scale: 0.97, haptic: false });
  const kicker = lotKicker(item);
  const line = lotUpkeepLine(item);

  return (
    <press.AnimatedView style={press.animatedStyle}>
      <Pressable
        onPress={() => onOpen(item)}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${kicker}. ${item.name}, ${formatMoney(item.price)}. ${line}. View details`}
        testID={`luxury-lot-${item.id}`}
        style={({ pressed }) => [getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.9 }]}
      >
        <LotArt item={item} />
        <View style={styles.cardBody}>
          <Text style={[styles.kicker, { color: theme.textMuted }]} numberOfLines={1}>
            {kicker}
          </Text>
          <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={[styles.lotPrice, { color: theme.text }]} numberOfLines={1}>
            {formatMoney(item.price)}
          </Text>
          <Text style={[styles.mutedLine, { color: theme.textMuted }]} numberOfLines={1}>
            {line}
          </Text>
        </View>
      </Pressable>
    </press.AnimatedView>
  );
}

/**
 * One vitrine bay: a slate plinth with its object. Owned = the art, lit by a
 * single static quiet glow (when `glow`); not owned = the same art as a dark
 * silhouette, said in words for screen readers. Either opens the detail sheet.
 */
function CabinetPlinth({
  item,
  isOwned,
  glow,
  theme,
  onOpen,
}: {
  item: LuxuryItem;
  isOwned: boolean;
  glow: boolean;
  theme: ThemeColors;
  onOpen: (item: LuxuryItem) => void;
}) {
  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${isOwned ? 'owned' : 'Not owned'}`}
      testID={`luxury-plinth-${item.id}`}
      style={({ pressed }) => [styles.bay, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.bayStage} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        {isOwned && glow ? (
          <Glow size={BAY_POOL} hue={HUE} intensity="quiet" style={styles.bayPool} testID={`luxury-plinth-${item.id}-glow`} />
        ) : null}
        <Image
          source={studioNightArt.plinth.base}
          style={styles.bayPlinth}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
        />
        {/* Absolute like the plinth and drawn after it, so it paints on top
            everywhere (react-native-web paints a positioned plinth over an
            in-flow object whatever its zIndex). */}
        <View style={styles.bayObjectSlot}>
        <Image
          source={lotSource(item)}
          style={[styles.bayObject, isOwned ? null : styles.baySilhouette]}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          testID={`luxury-plinth-${item.id}-object`}
        />
        </View>
      </View>
      <Text style={[styles.bayName, { color: isOwned ? theme.text : theme.textMuted }]} numberOfLines={2}>
        {item.name}
      </Text>
    </Pressable>
  );
}

/**
 * Legacy tier chip (blue / violet / gold / rose). No screen renders it any more:
 * S3 §B11 retired tier colour for the muted "Lot 01 · Entry" kicker. Kept only
 * because `__tests__/render/vis2LayoutAndAccent.render.test.tsx` (VIS2-18)
 * imports it; delete both together (Owner).
 */
export function TierChip({ tv, theme }: { tv: ReturnType<typeof luxuryTierVisual>; theme: ThemeColors }) {
  return (
    <View style={[styles.tierChip, { backgroundColor: theme.surface, borderColor: tv.accentBorder }]} testID="luxury-tier-chip">
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tv.accentSoft }]} />
      <Text style={[styles.tierChipText, { color: tv.accent }]}>{tv.label}</Text>
    </View>
  );
}

interface LuxuryAppProps {
  onBack: () => void;
}

function LuxuryAppInner({ onBack }: LuxuryAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  // The life's Mindset luxury multiplier - the factor the weekly tick applies.
  const luxuryJoyMult = mindsetEffects(gameState).luxuryHappiness;
  const insets = useSafeAreaInsets();
  const timers = useTimerManager();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  // Land on what the player OWNS once they own anything - the Garage rule.
  // Hard-wired to the shop, a collector with twelve trophies was greeted by a
  // catalogue of things to buy under a thin progress bar (Program 4).
  const [tab, setTab] = useState<Tab>(() =>
    (gameState.luxuryItems?.length ?? 0) > 0 ? 'collection' : 'browse'
  );
  const [sheetItem, setSheetItem] = useState<LuxuryItem | null>(null);
  const [pendingBuy, setPendingBuy] = useState<LuxuryItem | null>(null);
  const [pendingSell, setPendingSell] = useState<LuxuryItem | null>(null);
  // The big-buy AcquireSheet (S3 §1.3). The last acquisition stays in state
  // after Done so the sheet paints it through its exit.
  const [acquired, setAcquired] = useState<{ item: LuxuryItem; before: number; after: number } | null>(null);
  const [acquiredOpen, setAcquiredOpen] = useState(false);

  // Normalize like the action layer: NaN money would render "Need $0 more" and
  // Infinity would pass every affordability check, so clamp to a finite,
  // non-negative figure before any comparison consumes it.
  const rawCash = gameState.stats?.money;
  const cash = typeof rawCash === 'number' && Number.isFinite(rawCash) ? Math.max(0, rawCash) : 0;
  const ownedIds = gameState.luxuryItems;

  const owned = useMemo(() => getOwnedLuxuryItems(ownedIds), [ownedIds]);
  const ownedIdSet = useMemo(() => new Set(owned.map((i) => i.id)), [owned]);
  const browseList = useMemo(() => LUXURY_CATALOG.filter((i) => !ownedIdSet.has(i.id)), [ownedIdSet]);

  // Holdings-aware: the headline collection value must match what the items
  // would actually sell for, and what net worth counts them at.
  const collectionValue = useMemo(
    () => getTotalLuxuryMarketValue(ownedIds, gameState.luxuryHoldings),
    [ownedIds, gameState.luxuryHoldings],
  );
  const stickerValue = useMemo(() => getTotalLuxuryValue(ownedIds), [ownedIds]);
  const weeklyUpkeep = useMemo(() => getTotalLuxuryUpkeep(ownedIds), [ownedIds]);
  const totalPrestige = useMemo(() => getTotalLuxuryPrestige(ownedIds), [ownedIds]);
  const lifeComplete = useMemo(() => isLuxuryLifeComplete(ownedIds), [ownedIds]);

  const queueSave = useCallback(() => {
    // A failed post-transaction save must not be invisible - surface it in
    // diagnostics even though the UI flow continues either way.
    saveGame().catch((error) => {
      logger.error('[LUXURY] Failed to save after transaction:', error);
    });
  }, [saveGame]);

  // The app-wide toast host (ToastContext) replaces the hand-rolled banner +
  // timer this screen used to own.
  const { showInfo } = useToast();
  const showToast = useCallback((message: string) => showInfo(message), [showInfo]);

  // ── Buy / sell flow (routed through ConfirmDialog + LuxuryActions) ──────────

  // The item sheet is a BaseModal (an RN Modal underneath), and ConfirmDialog is
  // another Modal. Opening the confirm while the sheet is still mounted can leave
  // the sheet's backdrop intercepting touches on iOS (the same stacked-modal
  // hazard the rewarded-ad flow works around), so the timer stays: sheet CTAs
  // stash the intent, dismiss the sheet, and promote the intent to a
  // ConfirmDialog once the native teardown has had time to settle. BaseModal
  // exposes no `onDismiss`, so the tracked timeout is now the only settler -
  // `settleSheetConfirm` is idempotent either way.
  const afterSheetConfirm = useRef<{ kind: 'buy' | 'sell'; item: LuxuryItem } | null>(null);
  const settleSheetConfirm = useCallback(() => {
    const next = afterSheetConfirm.current;
    afterSheetConfirm.current = null;
    if (!next) return;
    if (next.kind === 'buy') setPendingBuy(next.item);
    else setPendingSell(next.item);
  }, []);
  const requestFromSheet = useCallback(
    (kind: 'buy' | 'sell', item: LuxuryItem) => {
      if (kind === 'buy' && cash < item.price) {
        // Calm info toast (repo convention), never a red error.
        showToast(`You need ${formatMoney(item.price - cash)} more to buy the ${item.name}.`);
        return;
      }
      afterSheetConfirm.current = { kind, item };
      setSheetItem(null);
      timers.setTimeout(settleSheetConfirm, MODAL_SETTLE_MS);
    },
    [cash, showToast, timers, settleSheetConfirm],
  );

  const confirmBuy = useCallback(() => {
    const item = pendingBuy;
    setPendingBuy(null);
    if (!item) return;
    // Cash BEFORE the buy decides the moment (S3 §1.3); the action is unchanged.
    const before = cash;
    const result = purchaseLuxuryItem(gameState, setGameState, item.id);
    if (result.success) {
      queueSave();
      setSheetItem(null);
      if (luxuryBuyGetsSheet(item.price, before)) {
        // The action charges exactly `item.price` (applyMoneyDelta), so this
        // is the real cash after, not an estimate.
        setAcquired({ item, before, after: Math.max(0, before - item.price) });
        timers.setTimeout(() => setAcquiredOpen(true), MODAL_SETTLE_MS);
      } else {
        // A small charge still gets the money-out cue (S3 §1.3).
        cue('moneyOut', { amount: item.price, cash: before, initiated: 'player', key: `buy:luxury:${item.id}` });
        showToast(`Bought the ${item.name}.`);
      }
    } else {
      showToast(result.message);
    }
  }, [pendingBuy, cash, gameState, setGameState, queueSave, showToast, timers]);

  /** Run a luxury verb - race the horse, book a track day, loan the diamond. */
  const runVerb = useCallback(
    (verbId: string) => {
      const result = performLuxuryVerb(gameState, setGameState, verbId);
      // The outcome message IS the feedback - a win, a crash, a loan confirmed.
      showToast(result.message);
      if (result.success) queueSave();
    },
    [gameState, setGameState, queueSave, showToast],
  );

  /**
   * Insure / un-insure, and restore. These actions shipped with the Phase-5 risk
   * system and had ZERO call sites anywhere in the app, so the weekly incident
   * roll was one-way value destruction with no counterplay - the player could
   * watch a collection degrade and had no button to do anything about it.
   * 2026-07-28 audit reach-2.
   */
  const runInsure = useCallback(
    (itemId: string, insured: boolean) => {
      const result = setLuxuryInsurance(gameState, setGameState, itemId, insured);
      showToast(result.message);
      if (result.success) queueSave();
    },
    [gameState, setGameState, queueSave, showToast],
  );

  const runRestore = useCallback(
    (itemId: string) => {
      const result = restoreLuxuryItem(gameState, setGameState, itemId);
      showToast(result.message);
      if (result.success) queueSave();
    },
    [gameState, setGameState, queueSave, showToast],
  );

  /** Throw something at a venue you own. */
  const runHost = useCallback(
    (itemId: string, tier: string) => {
      const result = hostLuxuryEvent(gameState, setGameState, itemId, tier);
      showToast(result.message);
      if (result.success) queueSave();
    },
    [gameState, setGameState, queueSave, showToast],
  );

  const confirmSell = useCallback(() => {
    const item = pendingSell;
    setPendingSell(null);
    if (!item) return;
    const result = sellLuxuryItem(gameState, setGameState, item.id);
    if (result.success) {
      queueSave();
      setSheetItem(null);
      // The action returns the amount it actually paid (re-priced inside its
      // updater), so quote that instead of recomputing a second answer here.
      showToast(result.message);
    } else {
      showToast(result.message);
    }
  }, [pendingSell, gameState, setGameState, queueSave, showToast]);

  // ── Stateless render helpers (called as functions - no remount churn) ───────

  // "Luxury Life" progress - real progress computed from state/selectors. The
  // Browse tab's stage (Stage 7 wave A): number-only (wave B brings the
  // cabinet), the collectible count as the caption, the trophy-value route as
  // the muted line, one neutral bar. Replaces the Recipe B trophy disc.
  const renderLuxuryLife = () => {
    const itemFrac = clampUnit(owned.length / LUXURY_LIFE_MIN_ITEMS);
    const valueFrac = clampUnit(stickerValue / LUXURY_LIFE_VALUE_THRESHOLD);
    const frac = lifeComplete ? 1 : Math.max(itemFrac, valueFrac);
    return (
      <View style={styles.stageBlock}>
        <AppStage
          testID="luxury-stage"
          hue={HUE}
          number={{
            value: owned.length,
            label: 'Luxury Life',
            format: (n) => (lifeComplete ? 'Achieved' : `${n} / ${LUXURY_LIFE_MIN_ITEMS} collectibles`),
            testID: 'luxury-stage-count',
          }}
        />
        {lifeComplete ? null : (
          <Text style={[styles.heroSub, { color: theme.textMuted }]} numberOfLines={1}>
            or {formatMoney(stickerValue)} / {formatMoney(LUXURY_LIFE_VALUE_THRESHOLD)} in trophies
          </Text>
        )}
        <ProgressBar value={frac} color={lifeComplete ? EMERALD : accent.brand} label={`Luxury Life ${Math.round(frac * 100)} percent`} />
      </View>
    );
  };

  /**
   * The Collection tab's stage: a lit cabinet (S3 §B11). The caption is the
   * cabinet filling up ("1 / 12"); under it a two-column vitrine of slate
   * plinths, one per catalogue lot, owned objects lit and the rest as
   * silhouettes. With nothing owned this IS the empty state - every plinth
   * waiting - so there is no separate EmptyState disc.
   */
  const renderCabinet = () => {
    const glowEach = owned.length <= CABINET_GLOW_MAX;
    return (
      <View style={styles.stageBlock}>
        <AppStage
          testID="luxury-cabinet-stage"
          hue={HUE}
          number={{
            value: owned.length,
            label: 'Collection',
            format: (n) => `${n} / ${LUXURY_CATALOG.length}`,
            testID: 'luxury-cabinet-count',
          }}
        />
        {owned.length === 0 ? (
          <Text style={[styles.heroSub, { color: theme.textMuted }]}>
            Every plinth is waiting. A collectible pays happiness and prestige every week you own it.
          </Text>
        ) : null}
        <View style={styles.vitrine} testID="luxury-cabinet">
          {LUXURY_CATALOG.map((item) => (
            <CabinetPlinth
              key={item.id}
              item={item}
              isOwned={ownedIdSet.has(item.id)}
              glow={glowEach}
              theme={theme}
              onOpen={setSheetItem}
            />
          ))}
        </View>
      </View>
    );
  };

  /**
   * Collection showcase - ONE card. It used to stack two heroes (Luxury Life
   * progress + a collection summary) and seven set rows above the first trophy,
   * so the thing the tab is named after was three screens down. The three
   * numbers stay; the sets fold, and the fold's summary still says how many
   * are complete.
   */
  const renderCollectionSummary = () => {
    const progress = getAllCollectionProgress(gameState.luxuryItems);
    const title = getLuxuryTitle(gameState.luxuryItems);
    const completeCount = progress.filter((p) => p.complete).length;

    return (
      <View
        style={[
          getGlassCard(darkMode, 6),
          styles.summaryCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <SectionTitle title="Collection" subtitle={title ?? undefined} />
        <StatStrip
          items={[
            { label: 'Collection value', value: formatMoney(collectionValue) },
            { label: 'Upkeep/wk', value: formatMoney(weeklyUpkeep) },
            // The count alone (APP-7): "/6" here beside the cabinet's "/ 12"
            // read as two different catalogue sizes. The Luxury Life target
            // (6) is the Browse tab's stage.
            { label: 'Owned', value: `${owned.length}`, sub: `+${totalPrestige} prestige` },
          ]}
        />

        <CollapsibleSection
          id="luxury-collections"
          title="Collections"
          compact
          defaultCollapsed
          summary={`${completeCount} of ${progress.length} complete`}
        >
          <View style={styles.setList}>
            {progress.map((p) => (
              <View key={p.collection.id} style={styles.setRow}>
                <View style={styles.setHead}>
                  <View style={styles.setGlyph}>
                    <RowGlyph
                      icon={rowGlyph(LUXURY_COLLECTION_GLYPH, p.collection.id, ROW_GLYPH_FALLBACK.luxuryCollection)}
                      color={theme.textSecondary}
                      testID={`luxury-collection-glyph-${p.collection.id}`}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.setName, { color: theme.text }]} numberOfLines={1}>
                      {p.collection.name}
                      {LUXURY_COLLECTION_TIER[p.collection.id] ? (
                        <Text style={{ color: theme.textMuted }}>{` · ${LUXURY_COLLECTION_TIER[p.collection.id]}`}</Text>
                      ) : null}
                    </Text>
                    <Text style={[styles.setDesc, { color: theme.textMuted }]} numberOfLines={2}>
                      {p.complete ? `Complete - you are ${p.collection.title}.` : p.collection.description}
                    </Text>
                  </View>
                  <Text style={[styles.setCount, { color: p.complete ? EMERALD : theme.textMuted }]}>
                    {p.owned}/{p.total}
                  </Text>
                </View>
                <ProgressBar
                  value={p.total > 0 ? clampUnit(p.owned / p.total) : 0}
                  color={p.complete ? EMERALD : accent.brand}
                  label={`${p.collection.name} ${p.owned} of ${p.total}`}
                />
              </View>
            ))}
          </View>
        </CollapsibleSection>
      </View>
    );
  };

  // Item detail sheet (bottom sheet) - large artwork, full stats, cost of
  // ownership, and Buy/Sell. Only mounted when an item is selected.
  const renderSheet = () => {
    if (!sheetItem) return null;
    const item = sheetItem;
    const isOwned = ownedIdSet.has(item.id);
    const resale = getLuxuryHoldingValue(item, gameState.luxuryHoldings?.[item.id]);
    const affordable = cash >= item.price;
    const kicker = `${lotKicker(item)}${isOwned ? ' · Owned' : ''}`;

    // ONE primary per viewport: Buy when it is affordable. A sale is a
    // secondary (its confirm dialog carries the caution), and a shortfall stays
    // pressable so it still explains itself with the calm toast.
    const cta = isOwned ? (
      <Button
        label={`Sell ${formatMoney(resale)}`}
        emphasis="secondary"
        size="lg"
        fullWidth
        onPress={() => requestFromSheet('sell', item)}
        accessibilityLabel={`Sell ${item.name} for ${formatMoney(resale)}`}
        testID="luxury-sheet-sell"
      />
    ) : (
      <Button
        label={affordable ? `Buy ${formatMoney(item.price)}` : `Need ${formatMoney(item.price - cash)} more`}
        emphasis={affordable ? 'primary' : 'secondary'}
        size="lg"
        fullWidth
        onPress={() => requestFromSheet('buy', item)}
        accessibilityLabel={
          affordable ? `Buy ${item.name} for ${formatMoney(item.price)}` : `Not enough cash for ${item.name}`
        }
        testID="luxury-sheet-buy"
      />
    );

    return (
      <BaseModal
        visible
        onClose={() => setSheetItem(null)}
        title={item.name}
        variant="bottom"
        scrollable
        footer={cta}
      >
        <View style={styles.sheetBody}>
              <View style={[styles.sheetHeroBox, { borderColor: theme.border }]}>
                <LotArt item={item} />
              </View>

              <View style={styles.sheetHead}>
                <Text style={[styles.kicker, { color: theme.textMuted }]} numberOfLines={1}>
                  {kicker}
                </Text>
                <Text style={[styles.sheetPrice, { color: theme.text }]} numberOfLines={1}>
                  {formatMoney(item.price)}
                </Text>
                <Text style={[styles.mutedLine, { color: theme.textMuted }]}>
                  {lotUpkeepLine(item)} · +{luxuryItemHappiness(item.happiness, luxuryJoyMult)} happiness
                </Text>
              </View>

              <Text style={[styles.sheetDesc, { color: theme.textSecondary }]}>{item.description}</Text>

              {/* Total cost of ownership. */}
              <View style={[styles.ownershipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <View style={styles.ownershipRow}>
                  <Text style={[styles.ownershipLabel, { color: theme.textMuted }]}>Purchase price</Text>
                  <Text style={[styles.ownershipValue, { color: theme.text }]}>{formatMoney(item.price)}</Text>
                </View>
                <View style={styles.ownershipRow}>
                  <Text style={[styles.ownershipLabel, { color: theme.textMuted }]}>Weekly upkeep</Text>
                  <Text style={[styles.ownershipValue, { color: theme.text }]}>{formatMoney(item.weeklyUpkeep)}/wk</Text>
                </View>
                <View style={styles.ownershipRow}>
                  <Text style={[styles.ownershipLabel, { color: theme.textMuted }]}>Resale value</Text>
                  <Text style={[styles.ownershipValue, { color: theme.text }]}>{formatMoney(resale)}</Text>
                </View>
                <View style={[styles.ownershipRow, styles.ownershipTotalRow, { borderTopColor: theme.border }]}>
                  <Text style={[styles.ownershipLabel, { color: theme.textSecondary }]}>First-year cost</Text>
                  <Text style={[styles.ownershipValue, { color: theme.text }]}>
                    {formatMoney(item.price + item.weeklyUpkeep * 52)}
                  </Text>
                </View>
              </View>

              {/* VERBS - the things you can DO with it. A trophy that can only
                  be bought and sold is the least interactive object in the game
                  despite being the most expensive. Shown only when owned. */}
              {/* HOSTING - the collection becomes a social life. The rest of
                  what you own decides who turns up, so a broader collection is
                  a better room and every unrelated trophy improves every party. */}
              {isOwned && isHostingVenue(item.id) ? (
                <View style={[styles.ownershipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                  <Text style={[styles.verbLabel, { color: theme.text }]}>Entertain</Text>
                  <Text style={[styles.verbDesc, { color: theme.textMuted }]}>
                    {getGuestList(gameState).summary}
                  </Text>
                  {EVENT_TIERS.map((spec) => {
                    const quote = quoteEvent(gameState, item.id, spec.tier);
                    const availability = getHostingAvailability(gameState, item.id, spec.tier);
                    if (!quote) return null;
                    return (
                      <Pressable
                        key={spec.tier}
                        disabled={!availability.available}
                        onPress={() => runHost(item.id, spec.tier)}
                        style={({ pressed }) => [styles.verbRow, !availability.available && styles.verbRowDisabled, pressed && { opacity: (availability.available ? 0.85 : 1) }]}
                        accessibilityRole="button"
                        accessibilityLabel={`${spec.label} for ${formatMoney(quote.cost)}`}
                      >
                        <View style={styles.verbInfo}>
                          <Text style={[styles.verbLabel, { color: theme.text }]}>{spec.label}</Text>
                          <Text style={[styles.verbDesc, { color: theme.textMuted }]} numberOfLines={2}>
                            {availability.available
                              ? `+${quote.reputation} reputation · ${quote.guestsReached} guests`
                              : availability.reason}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.verbCta,
                            { color: availability.available ? accent.brandText : theme.textMuted },
                          ]}
                        >
                          {formatMoney(quote.cost)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* CARE - condition, insurance and restoration. The weekly risk
                  roll can damage or destroy an item; this is where the player
                  answers it. Without these controls the risk system was pure
                  loss with no decision attached (reach-2). */}
              {isOwned ? (() => {
                const holding = gameState.luxuryHoldings?.[item.id];
                const condition = getCondition(holding);
                const insured = holding?.insured === true;
                const premium = getItemPremium(item, holding);
                const expectedLoss = getExpectedWeeklyLoss(item, holding);
                const restoreCost = getRestoreCost(item, holding);
                const conditionColor =
                  condition < CONDITION_POOR ? AMBER : theme.text;
                return (
                  <View style={[styles.ownershipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                    <View style={styles.ownershipRow}>
                      <Text style={[styles.ownershipLabel, { color: theme.textMuted }]}>Condition</Text>
                      <Text style={[styles.ownershipValue, { color: conditionColor }]}>
                        {Math.round(condition)}%
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => runInsure(item.id, !insured)}
                      style={({ pressed }) => [styles.verbRow, pressed && { opacity: 0.85 }]}
                      accessibilityRole="button"
                      accessibilityLabel={insured ? `Cancel insurance on ${item.name}` : `Insure ${item.name}`}
                    >
                      <View style={styles.verbInfo}>
                        <Text style={[styles.verbLabel, { color: theme.text }]}>
                          {insured ? 'Cancel insurance' : 'Insure it'}
                        </Text>
                        <Text style={[styles.verbDesc, { color: theme.textMuted }]} numberOfLines={2}>
                          {insured
                            ? `Costing ${formatMoney(premium)}/wk. Claims cover all but the deductible.`
                            : `${formatMoney(premium)}/wk against an average ${formatMoney(expectedLoss)}/wk of risk.`}
                        </Text>
                      </View>
                      <Text style={[styles.verbCta, { color: accent.brandText }]}>
                        {insured ? 'Stop' : formatMoney(premium)}
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={restoreCost <= 0}
                      onPress={() => runRestore(item.id)}
                      style={({ pressed }) => [styles.verbRow, restoreCost <= 0 && styles.verbRowDisabled, pressed && { opacity: (restoreCost > 0 ? 0.85 : 1) }]}
                      accessibilityRole="button"
                      accessibilityLabel={
                        restoreCost > 0 ? `Repair ${item.name} for ${formatMoney(restoreCost)}` : `${item.name} needs no repair`
                      }
                    >
                      <View style={styles.verbInfo}>
                        <Text style={[styles.verbLabel, { color: theme.text }]}>Repair</Text>
                        <Text style={[styles.verbDesc, { color: theme.textMuted }]} numberOfLines={2}>
                          {restoreCost > 0
                            ? 'Bring it back to pristine. Condition is part of what it sells for.'
                            : 'Already in perfect condition.'}
                        </Text>
                      </View>
                      <Text style={[styles.verbCta, { color: restoreCost > 0 ? accent.brandText : theme.textMuted }]}>
                        {restoreCost > 0 ? formatMoney(restoreCost) : '-'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })() : null}

              {isOwned && verbsForItem(item.id).length > 0 ? (
                <View style={[styles.ownershipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                  {verbsForItem(item.id).map((verb) => {
                    const availability = getVerbAvailability(verb, gameState);
                    return (
                      <Pressable
                        key={verb.id}
                        disabled={!availability.available}
                        onPress={() => runVerb(verb.id)}
                        style={({ pressed }) => [styles.verbRow, !availability.available && styles.verbRowDisabled, pressed && { opacity: (availability.available ? 0.85 : 1) }]}
                        accessibilityRole="button"
                        accessibilityLabel={verb.label}
                      >
                        <View style={styles.verbInfo}>
                          <Text style={[styles.verbLabel, { color: theme.text }]}>{verb.label}</Text>
                          <Text style={[styles.verbDesc, { color: theme.textMuted }]} numberOfLines={2}>
                            {availability.available ? verb.description : availability.reason}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.verbCta,
                            { color: availability.available ? accent.brandText : theme.textMuted },
                          ]}
                        >
                          {verb.cost > 0 ? formatMoney(verb.cost) : 'Go'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

        </View>
      </BaseModal>
    );
  };

  // ── Screen ──────────────────────────────────────────────────────────────────

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader
        title="Luxury & Collectibles"
        onBack={onBack}
        right={<CashChip value={formatMoney(cash)} />}
      />

      <SegmentedControl
        segments={TABS.map((t) => ({
          key: t.key,
          label: t.key === 'collection' ? `Collection (${owned.length})` : t.label,
          icon: t.icon,
        }))}
        value={tab}
        onChange={setTab}
        activeColor={HUE}
        style={styles.tabs}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{
          padding: responsiveSpacing.md,
          paddingBottom: getAppScreenBottomPadding(insets.bottom),
          gap: responsiveSpacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'browse' ? (
          <>
            {renderLuxuryLife()}
            <SectionTitle title="Lots" />
            {browseList.length > 0 ? (
              browseList.map((item) => (
                <LuxuryCard key={item.id} item={item} darkMode={darkMode} theme={theme} onOpen={setSheetItem} />
              ))
            ) : (
              <EmptyStage
                testID="luxury-browse-empty"
                hue={HUE}
                line="You own every lot in the catalogue."
                action={{ label: 'Open collection', onPress: () => setTab('collection') }}
              />
            )}
          </>
        ) : (
          <>
            {renderCabinet()}
            {owned.length > 0 ? renderCollectionSummary() : null}
          </>
        )}
      </ScrollView>

      {renderSheet()}

      {/* Purchase confirm. */}
      <ConfirmDialog
        visible={!!pendingBuy}
        type="default"
        title={pendingBuy ? `Buy the ${pendingBuy.name}?` : ''}
        message={
          pendingBuy
            ? `${formatMoney(pendingBuy.price)} upfront, then ${formatMoney(pendingBuy.weeklyUpkeep)}/wk upkeep. You'll have ${formatMoney(Math.max(0, cash - pendingBuy.price))} left.`
            : ''
        }
        confirmText="Buy"
        cancelText="Cancel"
        icon={<Crown size={scale(28)} color={uiPalette.white} strokeWidth={2.2} />}
        onConfirm={confirmBuy}
        onCancel={() => setPendingBuy(null)}
      />

      {/* Resale confirm - amber (cautionary, lossy but reversible), not the red
          destructive path. A sold trophy can be re-bought, so `warning` fits. */}
      <ConfirmDialog
        visible={!!pendingSell}
        type="warning"
        title={pendingSell ? `Sell the ${pendingSell.name}?` : ''}
        message={
          pendingSell
            ? `You'll get ${formatMoney(getLuxuryHoldingValue(pendingSell, gameState.luxuryHoldings?.[pendingSell.id]))} back - ${Math.round((getLuxuryHoldingValue(pendingSell, gameState.luxuryHoldings?.[pendingSell.id]) / pendingSell.price) * 100)}% of the ${formatMoney(pendingSell.price)} you paid.`
            : ''
        }
        confirmText="Sell"
        cancelText="Keep"
        onConfirm={confirmSell}
        onCancel={() => setPendingSell(null)}
      />

      {/* A big buy (>= MONEY_OUT_LARGE_SHARE of cash): the object takes its
          place in the cabinet, the cash counts down from the real before/after. */}
      {acquired ? (
        <AcquireSheet
          visible={acquiredOpen}
          onDone={() => setAcquiredOpen(false)}
          asset={lotSource(acquired.item)}
          assetLabel={acquired.item.name}
          hue={HUE}
          kicker={lotKicker(acquired.item)}
          title="Added to your collection"
          accentLine={acquired.item.name}
          cash={{ before: acquired.before, after: acquired.after }}
          stats={[
            { label: 'Upkeep', value: `${formatMoney(acquired.item.weeklyUpkeep)}/wk` },
            { label: 'Prestige', value: `+${acquired.item.prestige}` },
          ]}
          testID="luxury-acquire"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginHorizontal: responsiveSpacing.md, marginBottom: responsiveSpacing.sm },
  summaryCard: { borderWidth: 1, borderRadius: responsiveBorderRadius.xl, padding: responsiveSpacing.md, gap: responsiveSpacing.sm },
  setList: { gap: responsiveSpacing.sm, paddingTop: responsiveSpacing.xs },
  sheetBody: { gap: responsiveSpacing.md },

  // Tabs.
  scroll: { flex: 1 },

  // The Browse tab's stage block (AppStage + muted line + bar).
  stageBlock: { gap: responsiveSpacing.sm },
  heroSub: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'], paddingHorizontal: responsiveSpacing.md },
  setRow: { gap: responsiveSpacing.xs },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  setGlyph: { width: scale(28), alignItems: 'center', justifyContent: 'center' },
  setName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  setDesc: { fontSize: responsiveFontSize.sm, marginTop: scale(2) },
  setCount: { fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // Lot card (catalogue).
  card: { borderWidth: 1, borderRadius: responsiveBorderRadius.xl, overflow: 'hidden' },
  lotArt: { width: '100%', aspectRatio: 2, backgroundColor: uiPalette.artCanvas, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  cardBody: { padding: responsiveSpacing.md, gap: scale(4) },
  kicker: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  cardName: { fontSize: responsiveFontSize.md, fontWeight: '600', lineHeight: responsiveFontSize.md * 1.3 },
  lotPrice: { fontSize: responsiveFontSize.xl, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: scale(2) },
  mutedLine: { fontSize: responsiveFontSize.sm, fontVariant: ['tabular-nums'] },

  // Legacy tier chip (TierChip, test-only).
  tierChip: {
    position: 'absolute',
    top: scale(10),
    left: scale(10),
    paddingHorizontal: scale(8),
    paddingVertical: 3,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tierChipText: { fontSize: responsiveFontSize.xs, fontWeight: '600' },

  // The cabinet: two columns of plinth bays.
  vitrine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: responsiveSpacing.md },
  bay: { width: '48%', alignItems: 'center', minHeight: touchTargets.minimum },
  bayStage: { width: '100%', height: BAY_STAGE_H, alignItems: 'center', justifyContent: 'flex-end' },
  bayPool: { position: 'absolute', top: BAY_STAGE_H / 2 - BAY_POOL / 2, alignSelf: 'center' },
  bayPlinth: { position: 'absolute', bottom: -BAY_PLINTH_DROP, width: BAY_PLINTH_W, height: BAY_PLINTH_W },
  bayObject: {
    // Explicit size: '78%' + aspectRatio let react-native-web size the box from
    // the image's natural height (384 pt), so each object floated a row up.
    width: BAY_OBJECT_W,
    height: BAY_OBJECT_W / 2,
    // Stand on the disc's top surface, and paint above the (absolute) plinth
    // on web too, where positioned boxes otherwise paint over in-flow ones.

    borderRadius: responsiveBorderRadius.md,
  },
  // Its base rests at the back of the disc's top, so a dimmed (see-through)
  // unowned piece does not show the plinth through itself.
  bayObjectSlot: { position: 'absolute', left: 0, right: 0, bottom: BAY_PLINTH_H * 0.8, alignItems: 'center' },
  baySilhouette: { opacity: UNOWNED_OPACITY },
  bayName: { marginTop: responsiveSpacing.xs, fontSize: responsiveFontSize.sm, fontWeight: '600', textAlign: 'center' },

  // Detail sheet.
  sheetHeroBox: { width: '100%', borderRadius: responsiveBorderRadius.xl, borderWidth: 1, overflow: 'hidden' },
  sheetHead: { gap: scale(4) },
  sheetPrice: { fontSize: responsiveFontSize['3xl'], fontWeight: '600', fontVariant: ['tabular-nums'] },
  sheetDesc: { fontSize: responsiveFontSize.sm, lineHeight: responsiveFontSize.sm * 1.5 },
  ownershipCard: { borderWidth: 1, borderRadius: responsiveBorderRadius.lg, padding: responsiveSpacing.md, gap: responsiveSpacing.sm },
  verbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    paddingVertical: scale(6),
    minHeight: touchTargets.minimum,
  },
  verbRowDisabled: { opacity: 0.5 },
  verbInfo: { flex: 1 },
  verbLabel: { fontSize: responsiveFontSize.base, fontWeight: '600' },
  verbDesc: { fontSize: responsiveFontSize.sm, fontWeight: '600', marginTop: scale(2) },
  verbCta: { fontSize: responsiveFontSize.base, fontWeight: '600' },
  ownershipRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ownershipTotalRow: { borderTopWidth: 1, paddingTop: responsiveSpacing.sm },
  ownershipLabel: { fontSize: responsiveFontSize.sm, fontWeight: '500' },
  ownershipValue: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

export default function LuxuryApp(props: LuxuryAppProps) {
  return (
    <ErrorBoundary>
      <LuxuryAppInner {...props} />
    </ErrorBoundary>
  );
}
