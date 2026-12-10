/**
 * Item & Purchase Actions
 */
import React from 'react';
import { GameState, HackResult } from '../types';
import { logger } from '@/utils/logger';
import { updateMoney } from './MoneyActions';
import { trackBudgetSpend } from '@/lib/banking/operations';
import { trackMoneySpent, getDefaultStatistics } from '@/lib/statistics/statisticsTracker';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { getItemPurchasePrice } from '@/lib/economy/itemPricing';
import { formatMoney } from '@/utils/moneyFormatting';
import { rejectIfBlocked } from './_guards';
import { ITEM_SELL_RATE } from '@/lib/config/gameConstants';
import { mindsetEffects } from '@/lib/mindset/effects';
import { isItemOwned, PASSPORT_ITEM_ID } from '@/lib/travel/passport';

const log = logger.scope('ItemActions');

export const buyItem = (
  gameState: GameState,
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  itemId: string,
  deps: { updateMoney: typeof updateMoney }
) => {
  // P1-3: dead players can't shop.
  const blocked = rejectIfBlocked(gameState);
  if (blocked) return blocked;

  const item = (gameState.items || []).find(i => i.id === itemId);
  if (!item) {
    log.error(`Item not found: ${itemId}`);
    return { success: false, message: 'Item not found' };
  }

  // isItemOwned: a passport bought in the Travel app counts (APP2-5).
  if (isItemOwned(gameState, item) && !item.consumable) {
    return { success: false, message: 'Already owned' }; // Already owned non-consumable
  }

  // CRITICAL: Validate price calculation to prevent NaN/Infinity
  const basePrice = typeof item.price === 'number' && isFinite(item.price) && item.price >= 0 ? item.price : 0;
  const priceIndex = typeof gameState.economy?.priceIndex === 'number' && isFinite(gameState.economy.priceIndex) && gameState.economy.priceIndex > 0 ? gameState.economy.priceIndex : 1;
  
  // Inflation × the prestige Premium Access discount - the SAME helper the
  // market screen displays, so the price shown is the price charged (§4.4).
  const price = getItemPurchasePrice(
    basePrice,
    priceIndex,
    gameState.prestige?.unlockedBonuses,
    mindsetEffects(gameState).marketPrice,
  );
  
  // CRITICAL: Validate calculated price before comparison
  if (!isFinite(price) || price < 0) {
    log.error(`Invalid price calculated for item ${itemId}: ${price}`, { basePrice, priceIndex });
    return { success: false, message: 'Invalid item price' };
  }
  
  // CRITICAL: Validate money before comparison
  const currentMoney = typeof gameState.stats.money === 'number' && isFinite(gameState.stats.money) && gameState.stats.money >= 0 ? gameState.stats.money : 0;
  
  if (currentMoney < price) {
    const shortfall = price - currentMoney;
    return {
      success: false,
      message: `Need ${formatMoney(price)} - you have ${formatMoney(currentMoney)} (${formatMoney(shortfall)} short).`,
    };
  }

  // CRITICAL FIX: Combine money update and item update into a single atomic state update
  // This prevents race conditions where the second setGameState might overwrite the money update
  // ANTI-EXPLOIT: Re-check ownership + affordability inside the prev callback so
  // two rapid same-batch clicks don't both pass the outer gates above and
  // double-charge the player for one item.
  setGameState(prev => {
    const prevItem = (prev.items || []).find(i => i.id === itemId);
    if (prevItem && isItemOwned(prev, prevItem) && !prevItem.consumable) {
      return prev; // already owned by an earlier same-batch buy
    }
    // Validate and calculate new money value
    const prevMoney = typeof prev.stats.money === 'number' && !isNaN(prev.stats.money)
      ? prev.stats.money
      : 0;
    if (prevMoney < price) {
      return prev; // not enough money (e.g. an earlier same-batch buy drained it)
    }
    const newMoney = Math.max(0, prevMoney - price);
    const moneyChange = newMoney - prevMoney;

    // Update items
    const updatedItems = (prev.items || []).map(i =>
      i.id === itemId ? { ...i, owned: true } : i
    );

    // Update daily summary
    let dailySummary = prev.dailySummary;
    if (dailySummary) {
      dailySummary = {
        ...dailySummary,
        moneyChange: (dailySummary.moneyChange || 0) + moneyChange,
        totalMoneySpent: (dailySummary.totalMoneySpent || 0) + Math.max(0, -moneyChange),
        statsChange: { ...(dailySummary.statsChange || {}) },
        events: [...(dailySummary.events || [])],
      };
    }

    // Log significant transactions
    if (Math.abs(moneyChange) > 1000) {
      log.info(`Item purchase: ${moneyChange > 0 ? '+' : ''}${moneyChange} (Bought item: ${item.name})`);
    }

    // Budget tab: record shop purchases as lifestyle spending. Done inside the
    // updater so a bailed-out purchase (already owned / can't afford) records nothing.
    const banking = prev.banking?.budgetSpend
      ? trackBudgetSpend(prev.banking, prev.weeksLived ?? 0, 'lifestyle', price)
      : prev.banking;

    // VIS2-17: this updater writes money directly instead of going through
    // `updateMoney`, so it skipped the lifetime "spent" counter and Statistics
    // read "Spent $0" after a $5,000 computer. Same helper `updateMoney` uses.
    const lifetimeStatistics = trackMoneySpent(prev.lifetimeStatistics || getDefaultStatistics(), moneyChange);

    return {
      ...prev,
      banking,
      lifetimeStatistics,
      stats: {
        ...prev.stats,
        money: newMoney, // Explicitly set the new money value
      },
      items: updatedItems,
      dailySummary,
      // Special case for phone
      hasPhone: itemId === 'smartphone' ? true : prev.hasPhone,
      // Sticky "has owned a computer at some point" flag.
      //
      // `lib/depth/discoverySystem.ts:431` reads this to keep a computer-gated
      // discovery unlocked for a player who bought one and later sold it - but
      // NOTHING had ever written it, so that branch always saw `undefined` and
      // behaved exactly as if the special case were absent. Set on purchase and
      // deliberately NEVER cleared on sale: "previously owned" is the whole
      // point, and clearing it would re-lock knowledge the player already has.
      computerPreviouslyOwned:
        itemId === 'computer' ? true : prev.computerPreviouslyOwned,
    };
  });

  return { success: true, message: `Purchased ${item.name}` };
};

export const sellItem = (
  gameState: GameState,
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  itemId: string,
  deps: { updateMoney: typeof updateMoney }
) => {
  // P1-3 / H-9: dead or blocked players can't sell.
  const blocked = rejectIfBlocked(gameState);
  if (blocked) return blocked;

  const item = (gameState.items || []).find(i => i.id === itemId);
  if (!item) {
    log.error(`Item not found: ${itemId}`);
    return { success: false, message: 'Item not found' };
  }

  if (!isItemOwned(gameState, item)) {
    return { success: false, message: 'Item not owned' };
  }

  // CRITICAL: Validate price calculation to prevent NaN/Infinity
  const basePrice = typeof item.price === 'number' && isFinite(item.price) && item.price >= 0 ? item.price : 0;
  const priceIndex = typeof gameState.economy?.priceIndex === 'number' && isFinite(gameState.economy.priceIndex) && gameState.economy.priceIndex > 0 ? gameState.economy.priceIndex : 1;
  
  // ITEM_SELL_RATE, not a literal 0.5: the constant existed with ZERO code
  // consumers, so tuning it there was a silent no-op.
  const sellPrice = getInflatedPrice(basePrice, priceIndex) * ITEM_SELL_RATE;
  
  // CRITICAL: Validate calculated price before use
  if (!isFinite(sellPrice) || sellPrice < 0) {
    log.error(`Invalid sell price calculated for item ${itemId}: ${sellPrice}`, { basePrice, priceIndex });
    return { success: false, message: 'Invalid item sell price' };
  }

  // CRITICAL FIX: Combine money update and item update into a single atomic state update
  setGameState(prev => {
    // ANTI-EXPLOIT (H-9): re-check ownership INSIDE the updater. Without this,
    // two rapid same-batch Sell taps both read owned:true from the stale outer
    // snapshot and both credit sellPrice while the item flips to unowned once -
    // a repeatable money printer. Mirror the buyItem ownership re-check.
    const prevItem = (prev.items || []).find(i => i.id === itemId);
    if (!prevItem || !isItemOwned(prev, prevItem)) {
      return prev; // already sold by an earlier same-batch tap
    }
    // Validate and calculate new money value
    const prevMoney = typeof prev.stats.money === 'number' && !isNaN(prev.stats.money)
      ? prev.stats.money 
      : 0;
    const newMoney = prevMoney + sellPrice;
    const moneyChange = sellPrice;

    // Update items - set owned to false
    const updatedItems = (prev.items || []).map(i => 
      i.id === itemId ? { ...i, owned: false } : i
    );
    // Selling the passport ends it in BOTH places, or the Travel app's flag
    // kept international travel open after the sale (APP2-5).
    const travel = itemId === PASSPORT_ITEM_ID && prev.travel?.passportOwned
      ? { ...prev.travel, passportOwned: false }
      : prev.travel;

    // Update daily summary
    let dailySummary = prev.dailySummary;
    if (dailySummary) {
      dailySummary = {
        ...dailySummary,
        moneyChange: (dailySummary.moneyChange || 0) + moneyChange,
        // P1-4: selling an item converts an asset to cash - NOT income - so it
        // must not count toward the daily "earn $X" gem challenges.
        totalMoneyEarned: (dailySummary.totalMoneyEarned || 0),
        statsChange: { ...(dailySummary.statsChange || {}) },
        events: [...(dailySummary.events || [])],
      };
    }

    // Log significant transactions
    if (Math.abs(moneyChange) > 1000) {
      log.info(`Item sale: +${moneyChange} (Sold item: ${item.name})`);
    }

    return {
      ...prev,
      stats: {
        ...prev.stats,
        money: newMoney, // Explicitly set the new money value
      },
      items: updatedItems,
      travel,
      dailySummary,
      // Special case for phone
      hasPhone: itemId === 'smartphone' ? false : prev.hasPhone,
      // Stamp on SALE as well as purchase, so the flag self-heals on saves made
      // before it had a writer: a player who bought a computer back then and
      // sells it now still keeps their computer-gated discoveries. Selling is
      // precisely the moment the flag starts to matter, so recording it here
      // needs no migration and covers every existing save.
      computerPreviouslyOwned:
        itemId === 'computer' ? true : prev.computerPreviouslyOwned,
    };
  });

  return { success: true, message: `Sold ${item.name}` };
};


