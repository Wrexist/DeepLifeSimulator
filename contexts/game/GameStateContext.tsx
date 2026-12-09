import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { GameState } from './types';
import { logger } from '@/utils/logger';
import { settleAdultOutcome } from '@/lib/legacy/childSimulation';
import { safeSetItem } from '@/utils/safeStorage';
import { REVIVE_GEM_COST } from '@/lib/config/gameConstants';
import { ratchetWealthPeak } from '@/lib/progress/wealthRatchet';
import { GameStoreContext, GameStore } from './useGameSelector';

interface GameStateContextType {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  updateGameState: React.Dispatch<React.SetStateAction<GameState>>;
  currentSlot: number;
  setCurrentSlot: (slot: number) => void;
  /**
   * Hand the life to the chosen heir. Returns false - and changes nothing, the
   * death screen stays up - when the transition cannot be built (SAVE-4).
   */
  /**
   * Resolves true once the heir transition has been COMMITTED, false when
   * nothing was (no heir could be built, either against the committed state or
   * against the newer state React applies the update to).
   */
  startNewLifeFromLegacy: (childId: string, options?: { mindsetId?: string | null }) => Promise<boolean>;
  reviveCharacter: () => void;
  /** Spend a banked Revival Pack (MON-5). No-op unless dead AND one is banked. */
  reviveWithPack: () => void;
}

const GameStateContext = createContext<GameStateContextType | undefined>(undefined);

export function useGameState() {
  const context = useContext(GameStateContext);
  if (!context) {
    throw new Error('useGameState must be used within GameStateProvider');
  }
  return context;
}

interface GameStateProviderProps {
  children: ReactNode;
  initialState: GameState;
  initialSlot?: number;
}

export function GameStateProvider({ 
  children, 
  initialState, 
  initialSlot = 1 
}: GameStateProviderProps) {
  const [gameState, setGameState] = useState<GameState>(initialState);
  const [currentSlot, setCurrentSlot] = useState<number>(initialSlot);
  // Slot selection is an imperative event. Publish it immediately so a delayed
  // purchase cannot mutate the previous slot while React batches the switch.
  // GameState itself remains commit-published through the selector mirror.
  const selectedSlotRef = useRef<number>(initialSlot);

  // --- Selector channel (Sprint 2) -----------------------------------------
  // An external-store mirror of `gameState` so `useGameSelector` consumers can
  // subscribe to slices and re-render only when their slice changes. This is
  // purely additive - `useGameState()`/`useGame()` below are unchanged.
  //
  // The mirror is seeded once (lazy init) and thereafter advanced ONLY from the
  // `useLayoutEffect` below. M11: it used to also be written from the render
  // body, on the theory that a synchronous write "never tears". It does the
  // opposite. A render is not a commit: React discards renders (StrictMode
  // double-invokes, an interrupted/rebased lane is thrown away), so a
  // render-phase write publishes state that may never commit - and every
  // `useGameSelector` consumer would then be reading a value that
  // `useGameState()` consumers never see. The two channels must agree, and the
  // only moment they provably do is after the commit that produced the state.
  const mirrorRef = useRef<{ state: GameState; listeners: Set<() => void> } | null>(null);
  if (mirrorRef.current === null) {
    mirrorRef.current = { state: gameState, listeners: new Set() };
  }
  // Stable store object (created once) - its identity never changes, so the
  // GameStoreContext provider never causes re-renders on its own. Its
  // setGameState forwards through a ref to the wrapped setter declared below
  // (stable useCallback), giving write access without a state subscription.
  const setterRef = useRef<React.Dispatch<React.SetStateAction<GameState>>>(() => {});
  const storeRef = useRef<GameStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = {
      subscribe: (listener: () => void) => {
        mirrorRef.current!.listeners.add(listener);
        return () => {
          mirrorRef.current!.listeners.delete(listener);
        };
      },
      getSnapshot: () => mirrorRef.current!.state,
      getSlotSnapshot: () => selectedSlotRef.current,
      setGameState: (update) => setterRef.current(update),
    };
  }
  // The single sync point: advance the mirror and notify selector subscribers
  // after the commit that produced `gameState`. `useLayoutEffect` (not
  // `useEffect`) so the publish happens before the browser/host paints, i.e.
  // selector consumers never show a frame of stale data.
  useLayoutEffect(() => {
    const mirror = mirrorRef.current;
    if (!mirror) return;
    mirror.state = gameState;
    mirror.listeners.forEach((l) => l());
  }, [gameState]);
  // -------------------------------------------------------------------------

  // Wrapper for setGameState - respects user's dark mode preference (no longer forced).
  // CRITICAL: short-circuit on identity. Actions use `return prev` to mean "no change"
  // (e.g. rejecting an overdraw); bumping updatedAt on no-ops cascades whole-app re-renders.
  //
  // It is also where the wealth high-water mark is taken. That belongs here and
  // nowhere else: `peakNetWorth` is the floor under progressive disclosure
  // (`wealthMark` → `unlockTier`), it was previously stamped only by the week
  // tick, and money moves through hundreds of updaters that never touch
  // MoneyActions - so this is the one point every writer passes through. See
  // `lib/progress/wealthRatchet.ts` for why it is liquid-only and O(1). It runs
  // AFTER the identity short-circuit so a `return prev` no-op stays a no-op.
  const wrappedSetGameState = React.useCallback<React.Dispatch<React.SetStateAction<GameState>>>(
    (update) => {
      setGameState(prev => {
        const newState = typeof update === 'function' ? update(prev) : update;
        if (newState === prev) return prev;
        const now = Date.now();
        const nextUpdatedAt = Math.max(now, (prev.updatedAt || 0) + 1);
        return ratchetWealthPeak({
          ...newState,
          updatedAt: nextUpdatedAt,
        });
      });
    },
    []
  );
  // Keep the store's forwarding setter pointed at the wrapped setter.
  setterRef.current = wrappedSetGameState;

  const setCurrentSlotSafe = useCallback((slot: number) => {
    const normalizedSlot = slot >= 1 && slot <= 3 ? slot : 1;
    selectedSlotRef.current = normalizedSlot;
    setCurrentSlot(normalizedSlot);
    // Keep both keys in sync for legacy consumers.
    void safeSetItem('currentSlot', String(normalizedSlot));
    void safeSetItem('lastSlot', String(normalizedSlot));
  }, []);

  // NO mount-effect write here. There used to be one - `void safeSetItem(
  // 'currentSlot', String(currentSlot))` on every change INCLUDING the first -
  // and since `initialSlot` defaults to 1 and `GameProvider` never passes it,
  // every launch overwrote the marker the previous session left with "1"
  // before any load had run. The key looked authoritative and always read 1.
  // Two consumers prefer it over `lastSlot`: CloudSyncService uploaded under
  // slot_1, and IAPService credited a purchase to slot 1's save - so a paying
  // player's real slot never received what they bought.
  // `setCurrentSlotSafe` already persists on every real change, so the effect
  // only ever added the boot-time clobber. 2026-07-29 audit SAVE-OW-5.

  // Alias for backwards compatibility
  const updateGameState = wrappedSetGameState;

  // Start new life from legacy (continue as child)
  //
  // SAVE-4: the heir transition and the death-screen clear are ONE state
  // change. They used to be three updaters: this one caught every error and
  // returned the dead parent unchanged, then the death screen's own updaters
  // cleared `showDeathPopup`/`deathReason` on that same parent and saved it - a
  // free revive. Now the clear (and the inherited mindset) ride only on a
  // successfully built heir, and the caller learns the outcome synchronously:
  // the build is done first against the latest committed state, outside any
  // updater (CLAUDE.md 4.1), and that result is what gets committed.
  //
  // The outcome is a promise settled BY the updater, because only the updater
  // knows what is committed: when another update lands between the snapshot
  // and this one, the heir is rebuilt from that newer state, and if that
  // rebuild fails nothing is committed. Resolving `true` once the snapshot
  // build succeeded told the death screen a transition happened that never
  // did (review N4).
  const startNewLifeFromLegacy = useCallback((childId: string, options?: { mindsetId?: string | null }): Promise<boolean> => {
    const mindsetId = options?.mindsetId ?? null;
    const buildHeirState = (prev: GameState): GameState | null => {
      try {
        const family = prev.family;
        const children = family?.children || [];
        const selectedChild = children.find(c => !!c && c.id === childId);

        if (!family || !selectedChild) {
          logger.error('[startNewLifeFromLegacy] Child not found:', childId);
          return null;
        }

        // SOC-1: an adult child whose education/career was never settled (an
        // older save, or one who came of age before the tick settled it) gets
        // the same coming-of-age rolls a minor sibling gets, so both inherit
        // alike. A minor is simulated inside `continueAsChild`.
        const settledChild = settleAdultOutcome(selectedChild, prev);
        const source: GameState = settledChild === selectedChild
          ? prev
          : { ...prev, family: { ...family, children: children.map(c => (c === selectedChild ? settledChild : c)) } };

        // Continue as child WITHOUT prestiging (only increment generation)
        const { continueAsChild } = require('@/lib/prestige/prestigeExecution');
        const newGameState: GameState = continueAsChild(source, childId);

        logger.info(`[startNewLifeFromLegacy] Started new life as child: ${settledChild.name}`);
        return {
          ...newGameState,
          ...(mindsetId ? { mindset: { activeTraitId: mindsetId, traits: [mindsetId] } } : {}),
          showDeathPopup: false,
          deathReason: undefined,
        };
      } catch (error) {
        logger.error('[startNewLifeFromLegacy] Error:', error);
        return null;
      }
    };

    const snapshot = mirrorRef.current?.state;
    if (!snapshot) return Promise.resolve(false);
    const built = buildHeirState(snapshot);
    if (!built) return Promise.resolve(false);
    return new Promise<boolean>((settle) => {
      wrappedSetGameState(prev => {
        if (prev === snapshot) {
          settle(true);
          return built;
        }
        // Something committed in between: rebuild from what React holds. A
        // failure there leaves the (still dead) life exactly as it is, and
        // the caller is told nothing was committed.
        const rebuilt = buildHeirState(prev);
        settle(rebuilt !== null);
        return rebuilt ?? prev;
      });
    });
  }, [wrappedSetGameState]);

  // Revive character
  // Uses functional update to avoid stale state closures
  const reviveCharacter = useCallback(() => {
    // Use the shared constant the DeathPopup gates on, so the button enable
    // condition and the actual charge can never drift apart (L8).
    const reviveCost = REVIVE_GEM_COST;

    wrappedSetGameState(prev => {
      /**
       * R4-MON-2: the character must still be DEAD.
       *
       * The affordability half of this gate was already re-checked against
       * `prev`, but nothing re-checked `showDeathPopup`. `handleRevive` has no
       * in-flight guard and its button carries only
       * `disabled={!canAffordRevive}`, computed from a stale render snapshot -
       * and this provider is a plain `useState`, so two taps landing in one
       * React batch both passed the outer gate and both updaters ran. The
       * second saw `prev.gems` still above the cost (30,000 -> 15,000 -> 0) and
       * charged again.
       *
       * At the time this shipped the cost was 15,000 - the exact contents of
       * the $49.99 gem pack - so a double tap cost a player real money for one
       * revive, with nothing in state marking the second charge as anomalous.
       * CLAUDE.md §4.4.
       */
      if (!prev.showDeathPopup) {
        logger.warn('[reviveCharacter] Ignored: character is not currently dead');
        return prev;
      }

      if ((prev.stats.gems || 0) < reviveCost) {
        logger.warn('[reviveCharacter] Not enough gems to revive');
        return prev;
      }

      logger.info('[reviveCharacter] Character revived');
      return {
        ...prev,
        showDeathPopup: false,
        deathReason: undefined,
        // P2-3: cure active diseases on revive. Without this, a disease that
        // caused the death is still present at full severity and re-applies its
        // lethal penalty on the very next tick - re-killing the player and
        // consuming another 15,000-gem revive with no progress.
        diseases: [],
        stats: {
          ...prev.stats,
          health: 100,
          happiness: 100,
          energy: 100,
          gems: (prev.stats.gems || 0) - reviveCost,
        },
        happinessZeroWeeks: 0,
        healthZeroWeeks: 0,
      };
    });
  }, [wrappedSetGameState]);

  /**
   * Spend a banked Revival Pack instead of gems (MON-5).
   *
   * The $2.99 pack used to revive at the INSTANT of purchase: `applyBenefit`
   * wrote health/happiness/energy straight onto the state and cleared the death
   * popup. Bought while alive - which is when the store is reachable - that was
   * a permanent no-op. The player paid and received nothing, forever.
   *
   * `revivalPack: boolean` has been on GameState since the beginning with a
   * default of `false`, read by nothing and written by nothing. It is exactly
   * the shape the owner chose (2026-08-02: one banked revive, consumed on
   * death), so the fix is to start using the field rather than adding one.
   *
   * Atomic in the same way `reviveCharacter` above is, and for the same reason
   * (§4.4): BOTH gates and the decrement live inside one updater. This provider
   * is a plain `useState`, so two taps in one React batch both clear the outer
   * render's `disabled` check - and a pack consumed twice is a free extra life,
   * the mirror of the double-charge bug that shape already caused here once.
   */
  const reviveWithPack = useCallback(() => {
    wrappedSetGameState(prev => {
      if (!prev.showDeathPopup) {
        logger.warn('[reviveWithPack] Ignored: character is not currently dead');
        return prev;
      }

      if (!prev.revivalPack) {
        logger.warn('[reviveWithPack] Ignored: no banked Revival Pack');
        return prev;
      }

      logger.info('[reviveWithPack] Revival Pack consumed');
      return {
        ...prev,
        revivalPack: false,
        showDeathPopup: false,
        deathReason: undefined,
        // Same P2-3 disease cure as the gem revive. Without it the disease that
        // killed the player re-applies its lethal penalty on the next tick and
        // eats the revive for nothing - which for a PAID one-shot is worse.
        diseases: [],
        stats: {
          ...prev.stats,
          health: 100,
          happiness: 100,
          energy: 100,
        },
        happinessZeroWeeks: 0,
        healthZeroWeeks: 0,
      };
    });
  }, [wrappedSetGameState]);

  const value = useMemo<GameStateContextType>(() => ({
    gameState,
    setGameState: wrappedSetGameState,
    updateGameState,
    currentSlot,
    setCurrentSlot: setCurrentSlotSafe,
    startNewLifeFromLegacy,
    reviveCharacter,
    reviveWithPack,
  }), [gameState, wrappedSetGameState, updateGameState, currentSlot, setCurrentSlotSafe, startNewLifeFromLegacy, reviveCharacter, reviveWithPack]);

  return (
    <GameStoreContext.Provider value={storeRef.current}>
      <GameStateContext.Provider value={value}>
        {children}
      </GameStateContext.Provider>
    </GameStoreContext.Provider>
  );
}
