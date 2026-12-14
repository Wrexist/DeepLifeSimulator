import { accent, colors } from '@/lib/config/theme';
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useNavigationReady } from '@/hooks/useNavigationReady';
import { deepEqual, shallowEqual, useGameSelector, useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import { useItemActions } from '@/contexts/game/ItemActionsContext';
import { listRentalOptions, rentHome, endRental, moveOutWarning, switchTierWarning } from '@/contexts/game/actions/RentalActions';
import { gameAlert } from '@/utils/gameAlert';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { scaledFoodRestore } from '@/lib/economy/foodSatiety';
import { getFoodPurchasePrice, getItemPurchasePrice } from '@/lib/economy/itemPricing';
import { PASSPORT_ITEM_ID } from '@/lib/travel/passport';
import { ShoppingBag, Apple, Home, Lock } from 'lucide-react-native';
import { getItemBadges, getUnlockDescription } from '@/utils/marketBadges';
import { deviceAppsLine } from '@/lib/progress/deviceApps';
import { useTranslation } from '@/hooks/useTranslation';
import { useToast } from '@/contexts/ToastContext';
import ConfirmDialog from '@/components/ConfirmDialog';
import MotionPressable from '@/components/ui/MotionPressable';
import DepthCard from '@/components/ui/DepthCard';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import { getTabBarSafePadding, scale } from '@/utils/scaling';
import { ITEM_SELL_RATE } from '@/lib/config/gameConstants';
import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import { formatMoney } from '@/utils/moneyFormatting';
import { cue } from '@/utils/cue';
import { netWorth } from '@/lib/progress/achievements';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { useTimerManager } from '@/hooks/useTimerManager';
import { acquireArtFor, acquireCopy, itemMomentPrice, itemPurchaseGetsMoment } from '@/lib/market/acquireMoment';
import { possessionMasks } from '@/components/market/PossessionArt';

import { styles } from '@/components/market/marketScreenStyles';
import EffectLine from '@/components/market/EffectLine';
import PossessionTile from '@/components/market/PossessionTile';
import PossessionSheet, { type PossessionSheetItem } from '@/components/market/PossessionSheet';
import HousingCard, { sceneWindowMasks, WINDOW_HUE } from '@/components/market/HousingCard';
import SatietyPips from '@/components/market/SatietyPips';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { rentalSceneId } from '@/lib/home/homeScene';
import { inflationLine, isHomeStepUp, weeklyRentLabel } from '@/lib/market/possessions';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import ErrorBoundary from '@/components/ErrorBoundary';
import { mindsetEffects } from '@/lib/mindset/effects';
import type { GameState } from '@/contexts/game/types';

type ItemRow = GameState['items'][number];
type FoodRow = GameState['foods'][number];

/**
 * VIS2-28: the compact formatter hid the cost of a small buy on a big balance
 * ("You'll have $3M remaining" after $5,000 at $3M). The remaining balance is
 * printed in whole dollars so the change is always visible.
 */
function formatExactDollars(amount: number): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '$0';
  const whole = Math.floor(Math.abs(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${whole}` : `$${whole}`;
}

function MarketScreen() {
  return (
    <ErrorBoundary>
      <MarketScreenContent />
    </ErrorBoundary>
  );
}

/**
 * One scrolling shop: Items → Food → Housing, under collapsible section
 * headers (the house pattern - persisted ids, live collapsed summaries).
 *
 * This replaces a 4-segment control that, embedded in the Life tab, stacked
 * directly under Life's own Health/Market/Stats control - 8 pills of chrome
 * before any content (UI overhaul audit, navigation problem #2). The Items
 * filter bar is gone with it: 4 chips filtering ~8 items, with a bespoke
 * empty-state escape because "Owned" reliably matched nothing on week 1.
 * Sections need neither - everything is on one shelf, reachable by scrolling.
 *
 * Gym is not here any more: a workout is an activity, not shopping, so the
 * card lives with the other activities on Health (components/health/GymCard).
 * The membership ITEM is still bought here.
 */
export function MarketScreenContent({ embedded = false }: { embedded?: boolean }) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const router = useRouter();
  // Redirects that run on this screen's first commit throw "Attempted to
  // navigate before mounting the Root Layout component" when this screen IS
  // the entry route (restored URL / deep link), which surfaces as the crash
  // screen. See hooks/useNavigationReady.ts.
  const navReady = useNavigationReady();
  // PERF-3 / C1-2: the slices this screen renders, not the whole state (an
  // identity selector re-rendered the shop on every commit anywhere in the
  // save). Handlers that need the whole save read it through the getter at
  // the moment they run.
  const gameState = useGameSelector(
    (s) => ({
      jailWeeks: s.jailWeeks,
      items: s.items,
      foods: s.foods,
      stats: s.stats,
      economy: s.economy,
      prestige: s.prestige,
      travel: s.travel,
      weeklyFoodPurchases: s.weeklyFoodPurchases,
      darkMode: s.settings.darkMode,
    }),
    shallowEqual,
  );
  const getGameState = useGameStateGetter();
  const setGameState = useSetGameState();
  const { buyItem, sellItem, buyFood } = useItemActions();
  // The life's Mindset market multiplier - the same factor buyItem / buyFood charge with.
  const marketMindsetMult = useGameSelector((s) => mindsetEffects(s).marketPrice);

  // Prevent staying on market screen when in prison - redirect to work tab.
  // Embedded (inside the Life tab) the layout owns the jail redirect, so skip it.
  useEffect(() => {
    if (embedded || !navReady) return;
    if (gameState.jailWeeks > 0) {
      router.replace('/(tabs)/work');
    }
  }, [embedded, navReady, gameState.jailWeeks, router]);
  const { darkMode } = gameState;
  const { showSuccess, showError, showInfo } = useToast();
  const [showSellConfirm, setShowSellConfirm] = useState<{ itemId: string; itemName: string; price: number } | null>(null);
  const [showPurchaseConfirm, setShowPurchaseConfirm] = useState<{ itemId: string; itemName: string; price: number } | null>(null);
  const [loadingStates, setLoadingStates] = useState<{ [key: string]: boolean }>({});
  // TXT-1: what a phone or computer purchase opens, read only while its confirm is up.
  const confirmDevice = showPurchaseConfirm?.itemId === 'computer' || showPurchaseConfirm?.itemId === 'smartphone'
    ? showPurchaseConfirm.itemId
    : null;
  const purchaseAppsLine = useGameSelector((s) => (confirmDevice ? deviceAppsLine(s, confirmDevice) : ''));

  // IM3-04: the last big buy, kept after Done so the sheet paints it through its exit.
  const [acquired, setAcquired] = useState<{
    itemId: string;
    name: string;
    price: number;
    before: number;
    after: number;
    appsLine?: string;
    description: string | null;
  } | null>(null);
  const [acquiredOpen, setAcquiredOpen] = useState(false);
  const { setTimeout: scheduleHandoff } = useTimerManager();

  const setLoading = (key: string, loading: boolean) => {
    setLoadingStates(prev => ({ ...prev, [key]: loading }));
  };

  const handlePurchase = async (itemId: string, itemName: string) => {
    setLoading(itemId, true);
    try {
      // Check if player can still afford it (in case something changed)
      const item = gameState.items.find(i => i.id === itemId);
      const itemPrice = item ? getItemPurchasePrice(item.price, gameState.economy?.priceIndex ?? 1, gameState.prestige?.unlockedBonuses, marketMindsetMult) : 0;
      if (!item || gameState.stats.money < itemPrice) {
        // Not an error - just a normal "you need more money" state. Use the
        // calmer info toast instead of the alarming red error toast.
        showInfo("Not enough money for this yet");
        setLoading(itemId, false);
        return;
      }

      // P2-8: buyItem applies its money + ownership change synchronously via
      // setGameState (and re-checks affordability atomically). Affordability is
      // already gated above, so confirm immediately - no arbitrary delay/jank.
      // A refusal (already owned, dead, lost the affordability re-check) has
      // shown its own "Purchase Failed" toast; a success toast on top of it
      // told the player both things at once.
      //
      // IM3-04: the announcement is sized by `itemPurchaseGetsMoment`, the
      // same call `buyItem` makes to decide whether the tap stays silent, read
      // on the state before the buy, so the two can never disagree (one price,
      // one priceIndex guard). A small buy keeps the toast (buyItem already fired its `commit`
      // cue); a big one (the computer that opens the Computer apps) closes the
      // item sheet and opens the AcquireSheet after MODAL_HANDOFF_MS. Neither
      // branch changes what the buy does or costs: both run only after
      // `buyItem` reported success.
      const stateBefore = getGameState();
      const cashBefore = stateBefore.stats.money;
      const getsMoment = itemPurchaseGetsMoment(stateBefore, itemId);
      const momentPrice = itemMomentPrice(stateBefore, itemId) ?? itemPrice;
      if (buyItem(itemId) !== false) {
        if (getsMoment) {
          setSheetOpen(false);
          setAcquired({
            itemId,
            name: itemName,
            price: momentPrice,
            before: cashBefore,
            after: Math.max(0, cashBefore - momentPrice),
            appsLine: itemId === 'computer' || itemId === 'smartphone' ? deviceAppsLine(getGameState(), itemId) : undefined,
            description: getUnlockDescription(itemId) ?? item.description ?? null,
          });
          scheduleHandoff(() => setAcquiredOpen(true), MODAL_HANDOFF_MS);
        } else {
          showSuccess(`Purchased ${itemName}.`);
        }
      }
    } catch {
      showError("Purchase failed");
    } finally {
      setLoading(itemId, false);
    }
  };

  const handleSell = async (itemId: string, itemName: string) => {
    setLoading(itemId, true);
    try {
      // P2-8: compute the sale price from CURRENT state (the item is still owned
      // here) BEFORE selling, then sell synchronously - no arbitrary delay, and
      // the "$0" race (reading the item after it's removed) can't happen.
      const sellPrice = parseFloat((getInflatedPrice(
        gameState.items.find(i => i.id === itemId)?.price || 0,
        gameState.economy?.priceIndex ?? 1
      ) * ITEM_SELL_RATE).toFixed(2));

      const netWorthBefore = netWorth(getGameState());
      if (sellItem(itemId) !== false) {
        showInfo(`Sold ${itemName} for ${formatMoney(sellPrice)}`);
        // SYSTEM §3.7 `moneyIn` (a sale): sound at >= 1% of net worth.
        cue('moneyIn', { amount: sellPrice, netWorth: netWorthBefore, initiated: 'player', key: `sell:item:${itemId}` });
      }
    } catch {
      showError("Sale failed");
    } finally {
      setLoading(itemId, false);
    }
  };

  // Memoized data with stable sorting. No filtering: the filter bar offered
  // four chips over ~8 items and is deleted (audit finding #2).
  const travelPassport = !!gameState.travel?.passportOwned;
  const sortedItems = useMemo(() =>
    [...(gameState.items || [])]
      // A passport bought in the Travel app is Owned here too (APP2-5).
      .map((i) => (i.id === PASSPORT_ITEM_ID && travelPassport && !i.owned ? { ...i, owned: true } : i))
      .sort((a, b) => {
        // Sort by price first, then by name for stability
        if (a.price !== b.price) return a.price - b.price;
        return a.name.localeCompare(b.name);
      }),
    [gameState.items, travelPassport]
  );

  const sortedFoods = useMemo(() =>
    [...(gameState.foods || [])].sort((a, b) => {
      // Sort by price first, then by name for stability
      if (a.price !== b.price) return a.price - b.price;
      return a.name.localeCompare(b.name);
    }),
    [gameState.foods]
  );

  // Memoize canAfford function
  // FOOD affordability: plain inflated price - `buyFood` charges exactly this
  // (ItemActionsContext), and the Premium Access discount is an ITEM-shop
  // effect, so gating food on the discounted figure would let the gate pass a
  // price the charge then rejects.
  // FOOD affordability: the price `resolveFoodPurchase` charges.
  const canAfford = useCallback((price: number) => gameState.stats.money >= getFoodPurchasePrice(price, gameState.economy?.priceIndex ?? 1, marketMindsetMult), [gameState.stats.money, gameState.economy?.priceIndex, marketMindsetMult]);
  // ITEM affordability: inflation × the prestige Premium Access discount - the
  // same helper buyItem charges with, so the card and the charge agree (§4.4).
  const canAffordItem = useCallback((price: number) => gameState.stats.money >= getItemPurchasePrice(price, gameState.economy?.priceIndex ?? 1, gameState.prestige?.unlockedBonuses, marketMindsetMult), [gameState.stats.money, gameState.economy?.priceIndex, gameState.prestige?.unlockedBonuses, marketMindsetMult]);

  const ownedCount = useMemo(
    () => sortedItems.filter(item => item.owned).length,
    [sortedItems]
  );

  // The possessions shelf (immersive Stage 6, S2 L2). Tapping a tile opens
  // the item's sheet; Buy and Sell live there and run the handlers below,
  // which are the Buy / Sell button handlers this shelf replaced, unchanged.
  // The id is kept after closing so the sheet paints its item through the exit.
  const [sheetItemId, setSheetItemId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openItem = useCallback((id: string) => { setSheetItemId(id); setSheetOpen(true); }, []);
  const closeItem = useCallback(() => setSheetOpen(false), []);

  const onBuyItem = (item: ItemRow) => {
    const itemPrice = getItemPurchasePrice(item.price, gameState.economy?.priceIndex ?? 1, gameState.prestige?.unlockedBonuses, marketMindsetMult);

    // Check if can afford before doing anything
    if (gameState.stats.money < itemPrice) {
      showInfo("Not enough money for this yet");
      return;
    }

    // Show confirmation for expensive items (>$1000)
    if (itemPrice > 1000) {
      setShowPurchaseConfirm({ itemId: item.id, itemName: item.name, price: itemPrice });
    } else {
      handlePurchase(item.id, item.name);
    }
  };

  const onSellItem = (item: ItemRow) => {
    const sellPrice = parseFloat((getInflatedPrice(item.price, gameState.economy?.priceIndex ?? 1) * ITEM_SELL_RATE).toFixed(2));
    const importantItems = ['computer', 'smartphone', 'suit', 'gym_membership', 'passport'];

    // Show confirmation for important items or expensive items (>$500)
    if (importantItems.includes(item.id) || sellPrice > 500) {
      setShowSellConfirm({ itemId: item.id, itemName: item.name, price: sellPrice });
    } else {
      handleSell(item.id, item.name);
    }
  };

  const ownsSmartphone = gameState.items.some(i => i.id === 'smartphone' && i.owned);
  const ownsComputer = gameState.items.some(i => i.id === 'computer' && i.owned);
  const hasGymMembership = gameState.items.some(i => i.id === 'gym_membership' && i.owned);

  /** What a tile and its sheet show for an item: the same prices the handlers charge. */
  const itemView = (item: ItemRow) => {
    const inflatedPrice = getItemPurchasePrice(item.price, gameState.economy?.priceIndex ?? 1, gameState.prestige?.unlockedBonuses, marketMindsetMult);
    // At most ONE badge - 'Recommended', plain text (audit finding #3).
    const badges = getItemBadges(
      { id: item.id, name: item.name, price: item.price, owned: item.owned, description: item.description },
      { money: gameState.stats.money, ownsSmartphone, ownsComputer, hasGymMembership }
    );
    const affordable = canAffordItem(item.price);
    return {
      inflatedPrice,
      badge: badges[0]?.label ?? null,
      affordable,
      // Raw interpolation printed "$20000" beside rows whose own confirm
      // dialog already said "$20K" - one convention, `formatMoney`.
      priceLabel: formatMoney(inflatedPrice),
      sellLabel: formatMoney(getInflatedPrice(item.price, gameState.economy?.priceIndex ?? 1) * ITEM_SELL_RATE),
      shortfallLabel: !item.owned && !affordable
        ? `${formatMoney(Math.max(0, inflatedPrice - gameState.stats.money))} more needed`
        : null,
    };
  };

  const renderItem = ({ item }: { item: ItemRow }) => {
    const view = itemView(item);
    return (
      <View key={item.id} style={styles.shelfCell}>
        <PossessionTile
          itemId={item.id}
          name={item.name}
          owned={item.owned}
          priceLabel={view.priceLabel}
          shortfallLabel={view.shortfallLabel}
          badge={view.badge}
          onPress={() => openItem(item.id)}
        />
      </View>
    );
  };

  const sheetSource = sheetItemId ? sortedItems.find(i => i.id === sheetItemId) ?? null : null;
  const sheetItem: PossessionSheetItem | null = (() => {
    if (!sheetSource) return null;
    const view = itemView(sheetSource);
    return {
      id: sheetSource.id,
      name: sheetSource.name,
      owned: sheetSource.owned,
      description: getUnlockDescription(sheetSource.id) ?? sheetSource.description ?? null,
      priceLabel: view.priceLabel,
      sellLabel: view.sellLabel,
      shortfallLabel: view.shortfallLabel,
      canAfford: view.affordable,
    };
  })();

  const renderFood = useCallback(({ item: food }: { item: FoodRow }, index: number, isLead = false) => {
    // Calculate happiness restore based on food quality (healthRestore / 2, rounded, minimum 1)
    const happinessRestore = Math.max(1, Math.round(food.healthRestore / 2));

    /**
     * What THIS meal actually restores, right now.
     *
     * The chips used to print the raw catalogue numbers while satiety (v48) was
     * quietly paying a fraction of them: past the third meal of a week, Instant
     * Ramen advertised "+4 Health / +8 Energy" on the card and delivered +2/+4,
     * then +1/+2 (screenshot report, 2026-09-04). The toast and the section
     * hint had been routed through the satiety helpers when v48 landed and this
     * card was missed - so the one surface a player reads BEFORE deciding to
     * spend was the one still quoting the pre-satiety values.
     *
     * Same helper, same input as `resolveFoodPurchase`, so the card, the toast
     * and the charge cannot disagree.
     */
    const eaten = gameState.weeklyFoodPurchases;
    const preview = {
      health: scaledFoodRestore(food.healthRestore, eaten),
      energy: scaledFoodRestore(food.energyRestore, eaten),
      happiness: scaledFoodRestore(happinessRestore, eaten),
    };

    const price = formatMoney(getFoodPurchasePrice(food.price, gameState.economy?.priceIndex ?? 1, marketMindsetMult));
    const affordable = canAfford(food.price);

    return (
      <React.Fragment key={food.id}>
        {index > 0 ? <View style={styles.rowDivider} /> : null}
        <MotionPressable
          testID={`market-food-${food.id}`}
          onPress={() => {
            if (canAfford(food.price)) {
              // The toast reports what the purchase ACTUALLY applied - the
              // satiety curve (v48) scales restores down after the third meal
              // of the week, and a toast quoting the catalogue values would be
              // the advertised-vs-actual bug all over again.
              const result = buyFood(food.id);
              if (result.success && result.applied) {
                // `buyFood` fires no cue of its own; the tap's confirmation
                // lands here, after the commit, never on a refusal.
                cue('confirm', { key: `buy:food:${food.id}` });
                // One short line. The full-strength toast lists the restores;
                // once satiety kicks in, the STATE is the news (the standing
                // header carries the detail), so the toast leads with it
                // instead of overflowing into a truncated "until next..." tail
                // (screenshot report, 2026-08-24).
                showSuccess(
                  result.hint
                    ? `Ate ${food.name}. ${result.hint}`
                    : `Ate ${food.name}. +${result.applied.health} health, +${result.applied.happiness} happiness, +${result.applied.energy} energy`
                );
              }
            } else {
              showInfo("Not enough money for this yet");
            }
          }}
          disabled={!affordable}
          accessibilityRole="button"
          accessibilityLabel={`Buy ${food.name}, ${price}`}
          accessibilityState={{ disabled: !affordable }}
          // When food leads (energy critical) the first meal says so.
          accessibilityHint={isLead ? 'Energy is critical: eat this first' : undefined}
          style={styles.foodRow}
        >
          <View style={styles.foodText}>
            <Text style={styles.foodName} numberOfLines={1}>{food.name}</Text>
            {/* What THIS meal pays now, as icon + number pairs: satiety-scaled
                through the same helper the charge uses. */}
            <EffectLine
              testID={`market-food-${food.id}-effects`}
              effects={[
                { key: 'health', value: preview.health },
                { key: 'energy', value: preview.energy },
                { key: 'happiness', value: preview.happiness },
              ]}
            />
          </View>
          {/**
            * F5. The price shown is the inflated one `canAfford` gates on and
            * `buyFood` charges. Money is white; a meal you cannot afford is a
            * gate (lock + secondary text), never red.
            */}
          <View style={styles.foodPrice}>
            {!affordable ? <Lock size={scale(12)} color={colors.dark.textSecondary} /> : null}
            <Text style={[styles.price, !affordable && styles.priceLocked]}>{price}</Text>
          </View>
        </MotionPressable>
      </React.Fragment>
    );
    // `weeklyFoodPurchases` drives the satiety-scaled chips above and
    // `priceIndex` the inflated price beside them - both were read in the body
    // and neither was declared, so the card kept rendering last week's numbers
    // after a meal (and last month's price after an inflation tick) until some
    // other dependency happened to change.
  }, [buyFood, canAfford, showSuccess, showInfo,
      gameState.weeklyFoodPurchases, gameState.economy?.priceIndex, marketMindsetMult]);

  // Pure and cheap over ~5 tiers, used by both the section body and the
  // collapsed summary. Compared by value so it re-renders only when a verdict
  // changes.
  const rentalOptions = useGameSelector((s) => listRentalOptions(s), deepEqual);
  const currentRental = rentalOptions.find((option) => option.current);

  // The "new home" moment (S2 L2 / M10): moving in, or up a tier, opens the
  // AcquireSheet on the home's own Home-stage scene instead of a toast. The
  // move itself is the unchanged `rentHome`; the sheet opens only after it
  // reported success. A step DOWN keeps the plain toast.
  // The last new home stays in state after Done so the sheet paints it through its exit.
  const [newHome, setNewHome] = useState<{ tierId: string; name: string; before: number; after: number; stats: { label: string; value: string }[] } | null>(null);
  const [newHomeOpen, setNewHomeOpen] = useState(false);

  const foodFirst = (gameState.stats?.energy ?? 100) <= CRITICAL_VITAL;
  const inflation = inflationLine(gameState.economy?.priceIndex);

  const itemsSection = (
    <>
    {/* ITEMS - the possessions shelf: two columns of objects, lit when owned. */}
    <CollapsibleSection
      id="market.items"
      title={t('market.items')}
      // VIS-13: neutral section tints, matching Health beside it.
      icon={<ShoppingBag size={scale(15)} color={accent.muted} />}
      tint={accent.muted}
      summary={`${ownedCount}/${sortedItems.length} owned`}
    >
      <View style={styles.shelf} testID="market-shelf">
        {sortedItems.map((item) => renderItem({ item }))}
      </View>
    </CollapsibleSection>

    </>
  );

  const foodSection = (
    <>
    {/* FOOD - one compact list under the week's satiety pips. */}
    <CollapsibleSection
      id="market.food"
      title={t('market.food')}
      icon={<Apple size={scale(15)} color={accent.muted} />}
      tint={accent.muted}
      summary={`${sortedFoods.length} meals`}
    >
      {foodFirst && (
        <Text style={styles.leadNote}>Energy is critical - eat before anything else.</Text>
      )}
      {/* Satiety state (v48) - shown BEFORE buying, so a reduced restore is
          never a surprise on the receipt. */}
      <SatietyPips eaten={gameState.weeklyFoodPurchases} />
      <DepthCard level="e1" padding="none" testID="market-food-list">
        {sortedFoods.map((food, i) => renderFood({ item: food }, i, foodFirst && i === 0))}
      </DepthCard>
    </CollapsibleSection>

    </>
  );

  const newHomeScene = newHome ? rentalSceneId(newHome.tierId) : null;

  return (
    <View style={[styles.container, darkMode && styles.containerDark]}>
      {/* Scrollable Content - one list, three sections, no sub-tab bar. */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          darkMode && styles.scrollContentDark,
          { paddingBottom: getTabBarSafePadding(insets.bottom) },
        ]}
        showsVerticalScrollIndicator={true}
      >
        <View style={[styles.content, darkMode && styles.contentDark]}>
          {/* Macro economy strip - a recession/boom/crash now affects prices,
              income, and markets, but was invisible outside buried sub-apps.
              Renders nothing in normal times. */}
          <EconomyEventBanner context="generic" />

          {/* Inflation - it moves EVERY price below it, so it sits at the top,
              but only once it is news (|index - 1| >= 1%), and as a neutral
              line: at 0% the old orange chip was noise in a warning colour. */}
          {inflation ? (
            <Text style={styles.inflationLine} testID="market-inflation">{inflation}</Text>
          ) : null}

          {/* FOOD LEADS WHEN ENERGY IS CRITICAL. Three sections of identical
              weight in a fixed order told a player running on empty to look
              at gym memberships first. The one state this screen can answer
              picks the order; nothing else about the sections changes, and
              their collapse state is remembered per id either way. */}
          {foodFirst ? foodSection : itemsSection}
          {foodFirst ? itemsSection : foodSection}

          {/* HOUSING. Renting used to live as tab 2 of the Real Estate app -
              which is DESKTOP-ONLY (a $5,000 computer) and gated at tier 3
              ("Finish Chapter 3"). So a player in their first 30 weeks, bleeding
              vitals and with nowhere to live, could not see that housing
              existed at all - even though a tenancy grants weekly health,
              happiness and energy and carries an eviction failure state.
              Market is always reachable, needs no device and has no tier gate,
              which is what a week-1 survival need requires.
              Stage 6: the ladder is Zillow-style cards drawn with the SAME
              scene the Home stage shows for each tenancy. */}
          <CollapsibleSection
            id="market.housing"
            title="Housing"
            icon={<Home size={scale(15)} color={accent.muted} />}
            tint={accent.muted}
            summary={currentRental ? currentRental.tier.name : 'Not renting'}
          >
            <Text style={styles.sectionDescription}>
              A roof gives you weekly health, happiness and energy. Rent is charged every week.
            </Text>
            {rentalOptions.map((option) => {
              const t2 = option.tier;
              const disabled = !option.current && !option.allowed;
              return (
                <HousingCard
                  key={t2.id}
                  tierId={t2.id}
                  name={t2.name}
                  rentLabel={weeklyRentLabel(formatMoney(t2.weeklyRent))}
                  current={option.current}
                  locked={disabled}
                  lockReason={option.reason}
                  // A tenancy's whole point is the weekly stat grant.
                  effects={[
                    { key: 'health', value: t2.health },
                    { key: 'energy', value: t2.energy },
                    { key: 'happiness', value: t2.happiness },
                  ]}
                  accessibilityLabel={`${t2.name}, ${formatMoney(t2.weeklyRent)} per week${option.current ? ', your home' : disabled && option.reason ? `, ${option.reason}` : ''}`}
                  onPress={() => {
                    // APP-3: moving out and swapping homes used to happen on
                    // one tap of the card. Both now say what changes first.
                    if (option.current) {
                      const doMoveOut = () => {
                        const r = endRental(setGameState, getGameState());
                        if (r.message) showInfo(r.message);
                      };
                      const warning = moveOutWarning(getGameState());
                      if (!warning) { doMoveOut(); return; }
                      gameAlert('Move out?', warning, [
                        { text: 'Stay', style: 'cancel' },
                        { text: 'Move out', style: 'destructive', onPress: doMoveOut },
                      ]);
                      return;
                    }
                    if (disabled) {
                      showError(option.reason || 'You cannot rent this yet.');
                      return;
                    }
                    const doRent = () => {
                      const before = getGameState();
                      const cashBefore = before.stats.money;
                      const r = rentHome(setGameState, before, t2.id);
                      if (!r.success) { showError(r.message); return; }
                      // Success is reported by `rentHome`'s result (the C-10
                      // pure resolver), so the sheet can never open on a
                      // refused move. The toast is the screen's, not the
                      // action's: the sheet REPLACES it for a step in or up
                      // (its accent line carries the same rent fact), so the
                      // player is not told twice.
                      if (isHomeStepUp(currentRental?.tier.weeklyRent, t2.weeklyRent)) {
                        setNewHome({
                          tierId: t2.id,
                          name: t2.name,
                          before: cashBefore,
                          after: cashBefore - t2.weeklyRent,
                          stats: [
                            { label: 'Health', value: `${t2.health >= 0 ? '+' : ''}${t2.health}/wk` },
                            { label: 'Energy', value: `${t2.energy >= 0 ? '+' : ''}${t2.energy}/wk` },
                            { label: 'Happiness', value: `${t2.happiness >= 0 ? '+' : ''}${t2.happiness}/wk` },
                          ],
                        });
                        setNewHomeOpen(true);
                      } else {
                        showSuccess(r.message);
                      }
                    };
                    const switchWarning = switchTierWarning(getGameState(), t2.id);
                    if (!switchWarning) { doRent(); return; }
                    gameAlert('Move house?', switchWarning, [
                      { text: 'Stay', style: 'cancel' },
                      { text: 'Move', onPress: doRent },
                    ]);
                  }}
                />
              );
            })}
          </CollapsibleSection>
        </View>
      </ScrollView>

      {/* The item's own page: the object, what it does, Buy or Sell. */}
      <PossessionSheet
        visible={sheetOpen}
        item={sheetItem}
        onClose={closeItem}
        loading={!!(sheetSource && loadingStates[sheetSource.id])}
        onBuy={() => { if (sheetSource) onBuyItem(sheetSource); }}
        onSell={() => { if (sheetSource) onSellItem(sheetSource); }}
      >
      {/* Sell Confirmation Dialog - nested in the item sheet, which is the
          only place a sale starts, so it presents from that Modal. */}
      {showSellConfirm && (
        <ConfirmDialog
          visible={true}
          title={`Sell ${showSellConfirm.itemName}?`}
          message={
            // Same value the Sell button prints, so the two must format the
            // same way - raw interpolation here read "$2500.5" under a button
            // saying "$2.5K".
            showSellConfirm.itemId === 'computer'
              ? `Are you sure you want to sell your ${showSellConfirm.itemName} for ${formatMoney(showSellConfirm.price)}?\n\nDon't worry - all your data (crypto, stocks, real estate, etc.) will be preserved and restored if you buy another computer later.`
              : showSellConfirm.itemId === 'smartphone'
                ? `Are you sure you want to sell your ${showSellConfirm.itemName} for ${formatMoney(showSellConfirm.price)}?\n\nYou'll lose access to all mobile apps until you buy another phone.`
                : showSellConfirm.itemId === 'gym_membership'
                  ? `Sell for ${formatMoney(showSellConfirm.price)}? Gym workouts and the membership's weekly benefits will stop until you buy it again.`
                  : showSellConfirm.itemId === 'passport'
                    ? `Sell for ${formatMoney(showSellConfirm.price)}? You will need another passport to book international travel.`
                    : `Are you sure you want to sell ${showSellConfirm.itemName} for ${formatMoney(showSellConfirm.price)}?`
          }
          confirmText="Sell"
          cancelText="Cancel"
          onConfirm={async () => {
            await handleSell(showSellConfirm.itemId, showSellConfirm.itemName);
            setShowSellConfirm(null);
          }}
          onCancel={() => setShowSellConfirm(null)}
          type="warning"
        />
      )}

      {/* Purchase Confirmation Dialog */}
      {showPurchaseConfirm && (
        <ConfirmDialog
          visible={true}
          title={`Purchase ${showPurchaseConfirm.itemName}?`}
          message={`This will cost ${formatMoney(showPurchaseConfirm.price)}. You'll have ${formatExactDollars(gameState.stats.money - showPurchaseConfirm.price)} remaining.${showPurchaseConfirm.itemId === 'computer' || showPurchaseConfirm.itemId === 'smartphone'
            ? `\n\n${purchaseAppsLine}`
            : ''
            }`}
          confirmText="Buy"
          cancelText="Cancel"
          onConfirm={async () => {
            await handlePurchase(showPurchaseConfirm.itemId, showPurchaseConfirm.itemName);
            setShowPurchaseConfirm(null);
          }}
          onCancel={() => setShowPurchaseConfirm(null)}
          type="default"
        />
      )}
      </PossessionSheet>

      {/* A big possession (IM3-04): the object on its stage, lit as yours,
          the cash counting down from the real before / after. */}
      {acquired ? (() => {
        const art = acquireArtFor(acquired.itemId);
        const copy = acquireCopy(acquired.itemId, acquired.name, { appsLine: acquired.appsLine, description: acquired.description });
        return (
          <AcquireSheet
            visible={acquiredOpen}
            onDone={() => setAcquiredOpen(false)}
            asset={studioNightArt[art].base}
            masks={possessionMasks(acquired.itemId, true)}
            assetLabel={acquired.name}
            kicker={copy.kicker}
            title={copy.title}
            accentLine={copy.accentLine}
            cash={{ before: acquired.before, after: acquired.after }}
            stats={[{ label: 'Price', value: formatMoney(acquired.price) }]}
            testID="market-acquire"
          />
        );
      })() : null}

      {/* New home: the Home stage's own scene, its window lighting up. */}
      {newHome && newHomeScene ? (
        <AcquireSheet
          visible={newHomeOpen}
          onDone={() => setNewHomeOpen(false)}
          asset={studioNightArt[newHomeScene].base}
          masks={sceneWindowMasks(newHomeScene, true)}
          assetLabel={newHome.name}
          hue={WINDOW_HUE}
          kicker="New home"
          title={newHome.name}
          accentLine="First week's rent paid. Keys are yours."
          cash={{ before: newHome.before, after: newHome.after }}
          stats={newHome.stats}
          testID="market-new-home"
        />
      ) : null}
    </View>
  );
}

export default React.memo(MarketScreen);
