import { colors } from '@/lib/config/theme';
import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { Modal, View, Text, ScrollView, Share, Pressable } from 'react-native';
import { lazyAsyncStorage as AsyncStorage } from '@/utils/storageWrapper';
import { useRouter } from 'expo-router';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { NEW_LIFE_SLOT_UNSET } from '@/src/features/onboarding/slotSafety';
import { useGame } from '@/contexts/GameContext';
import { useGemStore, type GemStoreTab } from '@/contexts/GemStoreContext';
import { IAP_PRODUCTS } from '@/utils/iapConfig';
import {
  getRewindCost,
  isRewindTargetBeforeDeath,
  rewindAmbitionGemTakeBack,
  rewindToCheckpoint,
} from '@/lib/timeMachine/checkpointSystem';
import { iapService } from '@/services/IAPService';
import { safeSettings, safeStats, safeDate, safeUserProfile } from '@/utils/safeGameState';
import { Heart, RotateCcw, Award, BookOpen, Share2, Gem, ChevronRight } from 'lucide-react-native';
import { childParentSources } from '@/lib/avatar/family';
import { calculatePrestigePoints } from '@/lib/prestige/prestigePoints';
import { defaultPrestigeData, getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { RIBBONS } from '@/lib/legacy/ribbonSystem';
import { netWorth as computeNetWorth } from '@/lib/progress/achievements';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { simulateChildrenToAdulthood } from '@/lib/legacy/childSimulation';
import { calculateChildInheritance } from '@/lib/prestige/childStats';
import type { ChildInfo } from '@/contexts/game/types';
import { MINDSET_TRAITS, MindsetId } from '@/lib/mindset/config';
import { logger } from '@/utils/logger';
import { formatMoney } from '@/utils/moneyFormatting';
import { REVIVE_GEM_COST } from '@/lib/config/gameConstants';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import { resolveHomeScene } from '@/lib/home/homeScene';

import LifeStoryModal from './LifeStoryModal';
import ObituaryShareCard, { CARD_EXPORT_WIDTH } from '@/components/ObituaryShareCard';
import { shareViewAsImage } from '@/utils/shareImage';
import type { Obituary } from '@/lib/legacy/obituaryGenerator';
import { createStyles } from '@/components/DeathPopupStyles';
import { explainVitalDeath } from '@/lib/economy/deathCauses';
import { suspendLifeAutosave, resumeLifeAutosave } from '@/utils/autosaveSuspension';
import { stashNewLifeCarryOver } from '@/utils/newLifeCarryOver';
import { characterName } from '@/utils/characterName';
import { lifeQuality } from '@/lib/legacy/lifeQuality';
import { geneticTraitViews, type GeneticTraitView } from '@/lib/legacy/genetics';
import { earnedCapstones, capstoneLegacyBonus } from '@/lib/legacy/lifeCapstone';
import DeathHero, { type DeathSceneId } from '@/components/death/DeathHero';
import HeirPicker, { type HeirCandidate } from '@/components/heir/HeirPicker';
import AlertHost from '@/components/ui/AlertHost';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import { scale } from '@/utils/scaling';
import { gameAlert } from '@/utils/gameAlert';
import { countOf } from '@/utils/grammar';

/** The screen is the night scene in both themes (DeathPopupStyles). */
const ink = colors.dark;

function DeathPopup() {
  const { gameState, setGameState, startNewLifeFromLegacy, reviveCharacter, reviveWithPack, currentSlot, saveGame } = useGame();
  const router = useRouter();
  // The new life has to be told which slot it belongs in. This screen used to
  // navigate into onboarding without setting one, so the flow fell back to the
  // context default (slot 1) and wrote the fresh character over whatever was
  // there - the save-loss a player reported after a prestiged run vanished.
  const { setState: setOnboardingState } = useOnboarding();
  // App-level IAP store launcher - used to bridge out of "not enough gems"
  // dead-ends (revive / rewind) without auto-opening or blocking the death flow.
  // `isStoreOpen` lets the death Modal SUPPRESS itself while the store's own RN
  // Modal is presented (stacked-modal safety), then re-present when it closes.
  const { openStore, isStoreOpen } = useGemStore();
  // R2-A: death is the worst place to crash - onRequestClose is gated, so a
  // settings/stats/date NPE soft-locks the player. Pull through safe accessors.
  const settings = safeSettings(gameState);
  const date = safeDate(gameState);
  const { deathReason } = gameState;

  const [showLifeStory, setShowLifeStory] = useState(false);
  const [selectedHeirId, setSelectedHeirId] = useState<string | null>(null);
  const [selectedMindset] = useState<MindsetId | null>(
    (gameState.mindset?.activeTraitId as MindsetId | null) || null
  );
  const inheritedMindsetName = MINDSET_TRAITS.find((t) => t.id === selectedMindset)?.name ?? null;

  // The Revival Pack row prefers the store's localized price. The catalog loads
  // async, and a first death can render before it resolves, so subscribe to the
  // IAP service and re-render when the products land - otherwise the row is
  // stuck on the config USD fallback until some unrelated re-render (the
  // GemShopModal.tsx:160 pattern). Presentation only.
  const [iapProducts, setIapProducts] = useState(() => iapService.getProducts());
  useEffect(() => {
    setIapProducts(iapService.getProducts());
    const unsubscribe = iapService.addListener((s) => setIapProducts(s.products));
    return unsubscribe;
  }, []);

  // The night scene in both themes; built once (DeathPopupStyles).
  const styles = useMemo(() => createStyles(settings.darkMode), [settings.darkMode]);

  // `computeInheritance` values the estate through the canonical `netWorth`,
  // which reads far more than cash, bank, property, stocks and loans (companies,
  // crypto, vehicles, luxury items, bank accounts...). The narrow dependency
  // list it had (P1-6) let the figure go stale when any of those changed, and
  // the death screen's state barely moves while it is up, so it keys on the
  // whole state (SOC-4).
  const inheritanceSummary = useMemo(() => computeInheritance(gameState), [gameState]);

  // SOC-4: what the heir is actually paid, stated next to the estate, from the
  // same `calculateChildInheritance` the transition uses - so the copy follows
  // the rate if it ever changes. Probed far above its low-estate cap.
  const heirShare = useMemo(() => {
    const probe = 1_000_000_000;
    const pct = (amount: number) => Math.round((amount / probe) * 100);
    return {
      base: pct(calculateChildInheritance(probe)),
      max: pct(calculateChildInheritance(probe, { educationLevel: 'specialized', careerPath: 'professional' } as ChildInfo)),
    };
  }, []);
  const familyBusinessCount = inheritanceSummary.familyBusinessIds.length;

  const heirs = useMemo(() => {
    if (!gameState.family?.children || gameState.family.children.length === 0) return [];

    // SOC-1: minors are simulated to 18 and adults whose outcome was never
    // settled are settled with the same rolls, so the preview matches the
    // transition for both.
    const simulatedChildren = simulateChildrenToAdulthood(gameState.family.children, gameState);

    // E14 L6: each heir's genes, the same `geneticTraitViews` FamilyTab reads,
    // so every effect named is one the heir transition applies (the heir's
    // `geneticTraits` become `activeTraits`, lib/prestige/heirKin.ts).
    return simulatedChildren.map((child: any) => {
      // SOC-4: the real payout function, not an inline copy of it.
      const childInheritance = calculateChildInheritance(inheritanceSummary.totalNetWorth, child);

      return {
        id: child.id,
        name: child.name || 'Unknown',
        age: Math.max(18, Math.floor(child.age || 18)),
        child: child,
        inheritance: childInheritance,
        educationLevel: child.educationLevel,
        careerPath: child.careerPath,
        savings: child.savings || 0,
        genesLine: heirGenesLine(geneticTraitViews(child.geneticTraits)),
        geneNames: geneticTraitViews(child.geneticTraits).slice(0, 3).map((v) => v.name),
      };
    });
  }, [gameState, inheritanceSummary]);

  /**
   * Rewind targets.
   *
   * "Before Death" is filtered out. It is no longer created (see
   * `applyAutoCheckpoint`), but every save written before that change still
   * carries one, and offering it would keep the exploit alive for exactly the
   * players who already have it: a 500-gem rewind that returns a living
   * character one week older, which is what Revive charges thousands for and
   * what the $2.99 Revival Pack sells.
   *
   * Filtered rather than migrated away. The snapshot is harmless sitting in the
   * save, it rotates out of the 5-slot ring on its own as year checkpoints
   * accumulate, and deleting player data to fix a pricing mistake is a trade
   * worth not making.
   */
  //
  // SAV-2: a checkpoint from the week of death is filtered too. Saves written
  // before the tick stopped minting one still carry it, and it is the dying
  // state under an "Age N" label. `rewindToCheckpoint` refuses it as well.
  const checkpoints = useMemo(
    () =>
      (gameState.checkpoints ?? []).filter(
        (cp) =>
          cp?.label !== 'Before Death' &&
          isRewindTargetBeforeDeath(
            { showDeathPopup: gameState.showDeathPopup, weeksLived: gameState.weeksLived },
            cp,
          ),
      ),
    [gameState.checkpoints, gameState.showDeathPopup, gameState.weeksLived]
  );
  const rewindCost = useMemo(() => {
    try {
      return getRewindCost(
        gameState.timeMachineUsesThisLife ?? 0,
        !!gameState.goldUpgrades?.time_machine,
        !!gameState.goldUpgrades?.chronomaster,
      );
    } catch {
      return 500;
    }
  }, [gameState.timeMachineUsesThisLife, gameState.goldUpgrades?.time_machine, gameState.goldUpgrades?.chronomaster]);
  const lifeRibbon = useMemo(() => {
    try {
      const { classifyLife } = require('@/lib/legacy/ribbonSystem');
      return classifyLife(gameState);
    } catch {
      return null;
    }
  }, [gameState]);

  // Dynasty context for the Legacy tab - the sell for the NEXT life. Both
  // numbers were always computed and never shown at life end: the ribbon
  // catalogue is a 26-strong collection whose count rendered only inside a
  // modal behind IdentityCard, and the best-previous-life comparison existed
  // solely in LegacyTimeline. This is the one moment the player is deciding
  // whether a next life is worth starting (2026-08-25 retention audit).
  // MP13: the non-wealth capstones this life completed. `applyDeathRibbon`
  // already paid the legacy points forward during the tick; this names them so
  // the player can see what the completion was worth.
  const capstones = useMemo(() => earnedCapstones(gameState), [gameState]);

  const dynastyContext = useMemo(() => {
    try {
      const discovered = (gameState.ribbonCollection?.discoveredIds ?? []).length;
      const lives = gameState.previousLives ?? [];
      const bestLife = lives.reduce<{ netWorth: number; generation: number } | null>(
        (best, life) => {
          const value = typeof life?.netWorth === 'number' ? life.netWorth : 0;
          return !best || value > best.netWorth
            ? { netWorth: value, generation: life?.generation ?? 1 }
            : best;
        },
        null,
      );
      return {
        ribbonsDiscovered: discovered,
        ribbonsTotal: RIBBONS.length,
        bestLife,
        thisLifeNetWorth: Math.round(computeNetWorth(gameState)),
      };
    } catch {
      return null;
    }
  }, [gameState]);

  const continuingLegacyRef = useRef(false);
  const handleContinueLegacy = useCallback(async () => {
    if (!selectedHeirId) {
      gameAlert('No heir selected', 'Choose who carries on first.');
      return;
    }

    // SAVE-4: the heir transition, the inherited mindset and the death-screen
    // clear are one state change inside `startNewLifeFromLegacy`. When it
    // cannot build the heir nothing is committed: the player stays on the
    // death screen and nothing is saved. Clearing the death here regardless
    // used to revive the dead character for free and persist it.
    // One transition at a time: a second tap would rebuild from the heir the
    // first one committed, find no such child and report a false failure.
    if (continuingLegacyRef.current) return;
    continuingLegacyRef.current = true;
    let started = false;
    try {
      // Resolves once the update is applied: false also covers a rebuild that
      // failed against a newer state, which used to read as success and
      // leave the tap silently doing nothing (review N4).
      started = await startNewLifeFromLegacy(selectedHeirId, { mindsetId: selectedMindset });
    } finally {
      continuingLegacyRef.current = false;
    }
    if (!started) {
      gameAlert('Error', 'Failed to continue legacy. Please try again.');
      return;
    }
    setSelectedHeirId(null);

    try {
      // Same reason as the rewind path: without the yield this persists the
      // state as it was BEFORE the heir transition - showDeathPopup still true,
      // so the next load reopens the death screen on an already-continued
      // legacy. 2026-07-28 audit save-1.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await saveGame(true);
    } catch (error) {
      // The heir is already the life in play; a failed write is retried by the
      // next save. Do not resurrect the death screen over a living heir.
      logger.error('Failed to save after starting new life from legacy:', error);
    }
  }, [selectedHeirId, selectedMindset, startNewLifeFromLegacy, saveGame]);

  // MON-5: spend the banked Revival Pack. Offered ABOVE the gem revive because
  // it is already paid for - making someone spend 15,000 gems while holding an
  // unused pack would be the second way this product could take money for
  // nothing.
  const handleReviveWithPack = useCallback(() => {
    reviveWithPack();
  }, [reviveWithPack]);

  // ── Store bridge (stacked-modal safety) ────────────────────────────────────
  // The gem store is an app-root RN Modal. Opening it while THIS death Modal is
  // still presented is the exact iOS stacked-modal hazard this PR fixed for the
  // rewarded ad + LuxuryApp sheet. So we SUPPRESS the death Modal first
  // (visible → false via a local flag), let its native teardown settle, then
  // open the store from the Modal's onDismiss - with a tracked-timer fallback
  // for Android (no onDismiss). When the store closes, `isStoreOpen` flips false
  // and the death Modal re-presents automatically; its state lives in game state
  // (showDeathPopup), so re-showing is clean and loses nothing.
  const [storeBridging, setStoreBridging] = useState(false);
  const pendingStoreRef = useRef(false);
  const storeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Which store tab the pending bridge should land on - and, optionally, which
  // product's purchase confirm the store should open on arrival. Refs rather
  // than state because `flushPendingStore` is also the Modal's `onDismiss`
  // handler, which must stay callable with no arguments.
  const pendingStoreTabRef = useRef<GemStoreTab>('gems');
  const pendingStorePurchaseIdRef = useRef<string | undefined>(undefined);

  const flushPendingStore = useCallback(() => {
    if (!pendingStoreRef.current) return;
    pendingStoreRef.current = false;
    if (storeTimerRef.current) {
      clearTimeout(storeTimerRef.current);
      storeTimerRef.current = null;
    }
    openStore(pendingStoreTabRef.current, {
      purchaseProductId: pendingStorePurchaseIdRef.current,
    });
  }, [openStore]);

  // Quiet bridge for the out-of-gems dead-ends: flip suppression + arm the
  // fallback so the death Modal dismisses, THEN the store opens. Never
  // auto-invoked - only fired by an explicit tap.
  const bridgeToStore = useCallback(
    (tab: GemStoreTab = 'gems', purchaseProductId?: string) => {
      pendingStoreTabRef.current = tab;
      pendingStorePurchaseIdRef.current = purchaseProductId;
      pendingStoreRef.current = true;
      setStoreBridging(true);
      if (storeTimerRef.current) clearTimeout(storeTimerRef.current);
      storeTimerRef.current = setTimeout(flushPendingStore, 600);
    },
    [flushPendingStore]
  );

  const handleGetMoreGems = useCallback(() => bridgeToStore('gems'), [bridgeToStore]);

  // Defined below the store bridge because the short-on-gems branch needs it.
  // The row stays pressable when unaffordable (see the actions comment), and
  // that tap must lead somewhere: the same "Get Gems" dialog + bridge the
  // rewind row uses, not a silent nothing.
  const handleRevive = useCallback(() => {
    const reviveCost = REVIVE_GEM_COST;
    if (safeStats(gameState).gems >= reviveCost) {
      reviveCharacter();
      return;
    }
    gameAlert(
      'Not enough gems',
      `You need ${reviveCost.toLocaleString('en-US')} gems to revive.`,
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Get gems', onPress: () => bridgeToStore('gems') },
      ]
    );
  }, [gameState, reviveCharacter, bridgeToStore]);

  const priceOf = (productId: string): string | undefined => {
    const product = iapProducts.find((p) => p?.productId === productId);
    const localized = product?.displayPrice ?? product?.localizedPrice ?? product?.price;
    // OSM-3 (swarm 3): the store's price only. The config USD figure used to
    // fill in when the catalog had not loaded (offline, non-US storefront, a
    // missing SKU), so the row read "$2.99" and opened a store that said
    // "Store unavailable". A stale USD figure is a false price (the paywall
    // rule, SubscriptionModal); with no store price the cash row is hidden.
    return typeof localized === 'string' && localized.trim().length > 0 ? localized : undefined;
  };

  /**
   * Which cash revive to offer.
   *
   * `REVIVE_NOW` is a CONSUMABLE, so it can be bought every time it is spent -
   * that is the whole point, and it is what makes this row permanent rather
   * than a one-time offer that vanishes after a single purchase.
   *
   * It is offered only when the store ACTUALLY has it, not merely when the
   * config knows its id. The catalog is the source of truth here: until the
   * product exists in App Store Connect and Play (an owner action - see
   * docs/IAP-SETUP.md) the row would be a button that can only ever say
   * "Item Unavailable". When it is absent we fall back to exactly today's
   * behaviour, the one-time Revival Pack, so shipping this ahead of the store
   * changes nothing rather than breaking something.
   */
  const repeatableReviveAvailable = useMemo(
    () => iapProducts.some((p) => p?.productId === IAP_PRODUCTS.REVIVE_NOW),
    [iapProducts],
  );
  const cashReviveProductId = repeatableReviveAvailable
    ? IAP_PRODUCTS.REVIVE_NOW
    : IAP_PRODUCTS.REVIVAL_PACK;
  const cashRevivePrice = priceOf(cashReviveProductId);
  const cashReviveTitle = repeatableReviveAvailable ? 'Revive now' : 'Revival Pack';
  const cashReviveSubtitle = repeatableReviveAvailable
    ? 'Come back to life and keep this run going.'
    : 'Revive without spending gems. One-time purchase.';

  /**
   * When to show it. The charge is a BOOLEAN, not a quantity, so a second
   * purchase while one is already banked would take the money and grant
   * nothing - `hasBankedRevive` is what prevents that, and the player is shown
   * the better offer ("Use Revival Pack - Free") in its place. Once they spend
   * it the row returns, which is what "always there" means for a one-at-a-time
   * charge.
   *
   * The one-time pack keeps its extra condition: it can genuinely only be
   * bought once per account, so it hides for good once owned. The repeatable
   * SKU has no such limit and therefore no such check.
   */
  const hasBankedRevive = gameState.revivalPack === true;
  const showCashRevive =
    !hasBankedRevive &&
    !!cashRevivePrice &&
    (repeatableReviveAvailable || !settings.hasRevivalPack);

  /**
   * Buy the Revival Pack with real money.
   *
   * Lands on the `perks` tab, where the pack lives, and deep-links straight
   * to the pack's own purchase confirm (`purchaseProductId`) - tapping the
   * row means "buy this", not "browse a tab that contains it". It still
   * deliberately does NOT run the purchase inline: `GemShopModal` owns the
   * whole flow - store loading, localized pricing, receipt verification,
   * entitlement grant, restore - and a second copy of that on the death
   * screen would be a second set of rules for taking someone's money. The
   * deep link only opens the modal's standard confirm for this SKU.
   *
   * Buying while dead banks the charge (`revivalPack: true`), so the death
   * screen re-presents with "Use Revival Pack" waiting at the top. That is the
   * same one-shot machinery the pack has always used, reached from the one
   * place it was never reachable from.
   */
  const handleBuyRevivalPack = useCallback(
    () => bridgeToStore('perks', cashReviveProductId),
    [bridgeToStore, cashReviveProductId]
  );

  // Re-present the death Modal once the store closes. The bridge flag is cleared
  // only when the store is DOWN, so `visible` never flickers true mid-bridge.
  useEffect(() => {
    if (!isStoreOpen) setStoreBridging(false);
  }, [isStoreOpen]);

  // Cancel any pending fallback on unmount.
  useEffect(
    () => () => {
      if (storeTimerRef.current) clearTimeout(storeTimerRef.current);
      pendingStoreRef.current = false;
    },
    [],
  );

  const handleRewind = useCallback((checkpointId: string) => {
    try {
      const cost = getRewindCost(
        gameState.timeMachineUsesThisLife ?? 0,
        !!gameState.goldUpgrades?.time_machine,
        !!gameState.goldUpgrades?.chronomaster,
      );
      const gems = gameState.stats?.gems ?? 0;
      if (gems < cost) {
        gameAlert(
          'Not enough gems',
          `You need ${cost.toLocaleString('en-US')} gems to rewind.`,
          [
            { text: 'Not now', style: 'cancel' },
            // Same pending+dismiss bridge as the revive path - the native Alert
            // dismisses on button press, then the death Modal suppresses and the
            // store opens once teardown settles.
            { text: 'Get gems', onPress: () => bridgeToStore() },
          ]
        );
        return;
      }
      // A Life Ambition claimed since the checkpoint is undone too, and the gems
      // it paid go back with it (lib/timeMachine/checkpointSystem.ts). Say so.
      const ambitionGems: number = rewindAmbitionGemTakeBack(gameState, checkpointId);
      const ambitionNote = ambitionGems > 0
        ? ` The Life Ambition you completed since then is undone too, and its ${ambitionGems.toLocaleString('en-US')} gems go with it.`
        : '';
      gameAlert(
        'Rewind time',
        `Spend ${cost.toLocaleString('en-US')} gems to rewind? You'll lose all progress after this checkpoint.${ambitionNote}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Rewind',
            onPress: async () => {
              // Corruption pre-check only (the snapshot may be unparseable) -
              // NOT the authoritative rewind. This path is user-initiated and
              // rare, so recomputing is cheap.
              if (!rewindToCheckpoint(gameState, checkpointId)) {
                gameAlert('Error', 'Failed to rewind. Checkpoint may be corrupted.');
                return;
              }
              // Charge and restore ATOMICALLY, against `prev`, not the stale
              // render snapshot. `rewindToCheckpoint` reads the gem cost,
              // re-checks affordability and debits inside this updater, so a
              // double-tap in one batch cannot double-charge (the `reviveWithPack`
              // pattern, §4.4). The `showDeathPopup` guard is what makes the
              // second tap a no-op: the first rewind clears it. And because the
              // restore now merges account entitlements off `prev`
              // (carryAccountLevelEntitlements), a purchase that landed while
              // this dialog was open is preserved rather than wiped by the old
              // `setGameState(() => restored)` full replace off a dead snapshot.
              setGameState((prev) => {
                if (!prev.showDeathPopup) return prev;
                return rewindToCheckpoint(prev, checkpointId) ?? prev;
              });
              // saveGame reads gameStateRef, which is only synced by a
              // post-commit effect - calling it in this same synchronous
              // segment persists the PRE-rewind (dead) state, and the gems
              // were already spent. Yield one macrotask so React commits and
              // the ref catches up first (the 2026-07-14 stale-save-after-
              // commit lesson; 2026-07-28 audit save-1).
              await new Promise<void>((resolve) => setTimeout(resolve, 0));
              await saveGame(true);
            },
          },
        ]
      );
    } catch (err) {
      logger.error('[TIME_MACHINE] Rewind failed:', err);
    }
  }, [gameState, setGameState, saveGame, bridgeToStore]);

  const performStartNewGame = useCallback(async () => {
    try {
      // SAVE2-3: suspend the ambient autosave FIRST, before the death flags are
      // cleared below. It used to be suspended only after the slot was deleted,
      // so for the whole archive / carry-over / snapshot / delete sequence the
      // 2-minute autosave and the AppState background force-save were free to
      // write this character with `showDeathPopup: false` and no
      // `deathReason` - a LIVING copy of the dead life. Landing before the
      // delete, that copy survived an app kill as a revived character
      // (background the app on this tap, then kill it); landing after, it
      // re-filled the slot the new life needs.
      suspendLifeAutosave('death -> start new game');
      setGameState(prev => ({
        ...prev,
        showDeathPopup: false,
        deathReason: undefined,
      }));

      // Remember the life before erasing it (2026-08-24, §52). Death WITHOUT
      // an heir was the one ending that left no record anywhere - the heir and
      // prestige paths append to previousLives, this path deleted the slot.
      // Out-of-save archive (utils/lifeArchive.ts): memory only, no mechanics,
      // never blocks the new life on failure.
      try {
        const [{ buildLifeRecord }, { appendToLifeArchive }] = await Promise.all([
          import('@/lib/legacy/lifeRecord'),
          import('@/utils/lifeArchive'),
        ]);
        await appendToLifeArchive(buildLifeRecord(gameState));
      } catch {
        // archive is best-effort
      }

      // Bank what the player KEEPS before anything is deleted: gems and every
      // IAP entitlement. This path rebuilds from onboarding, which spreads
      // `initialGameState`, so without this record the new life starts with 0
      // gems and no purchases - the fresh start was the one life transition
      // that burned them (prestige and the heir path both carry them). The
      // record is one-shot and consumed by the next new-life build.
      await stashNewLifeCarryOver(gameState);

      if (currentSlot) {
        // Snapshot the life we are about to erase FIRST. This path deleted the
        // slot outright, so a player who tapped "Start New Game" by mistake -
        // or who did not realise it wipes the slot - had no way back.
        // Rotation-exempt, so it is not evicted by the next few autosaves.
        //
        // Snapshot and delete under the save lock (SAVE2-3): suspension stops
        // new saves, not one already writing, and a save that lands after the
        // delete puts the buried life back in the slot.
        const { saveLoadMutex } = await import('@/utils/saveLoadMutex');
        const slotLock = await saveLoadMutex.acquire('save');
        try {
          const { snapshotOutgoingSave } = await import('@/utils/saveBackup');
          await snapshotOutgoingSave(currentSlot, 'before_overwrite');

          // CRASH FIX (A-1): Delete all double-buffer keys for this slot
          const { deleteSaveSlot } = await import('@/utils/saveValidation');
          await deleteSaveSlot(currentSlot);
        } finally {
          saveLoadMutex.release(slotLock);
        }
        // Clear the cached slot summary too so SaveSlots can't show the dead
        // character as a playable slot. AWAITED before the navigation below -
        // the next screen reads this cache, so the invalidation must land
        // first. Errors swallowed (must not block starting the new life).
        await import('@/utils/saveSlotMeta').then((m) => m.deleteSaveSlotMeta(currentSlot)).catch(() => {});
        await AsyncStorage.removeItem('lastSlot');
        // The slot we just emptied is exactly where this life's successor
        // belongs - the player stays in the slot they were playing. Set it
        // explicitly; the onboarding write refuses an unset slot rather than
        // guessing one.
        // R3-S1: stop the app-wide autosave writing this dead character back
        // into the slot we just emptied. Without it the next tick (or simply
        // backgrounding the app mid-scenario-pick) restores the life and
        // `lastSlot`, and `resolveNewLifeSlot` then refuses the slot because it
        // "holds" the character the player just buried.
        suspendLifeAutosave('death -> new life in onboarding');
        setOnboardingState((prev) => ({ ...prev, slot: currentSlot }));
        router.replace('/(onboarding)/Scenarios');
        return;
      }

      // No current slot (shouldn't happen, but a death with no slot marker is
      // survivable): send them to the picker instead of into a write that would
      // have to guess.
      setOnboardingState((prev) => ({ ...prev, slot: NEW_LIFE_SLOT_UNSET }));
      suspendLifeAutosave('death -> save slots');
      router.replace('/(onboarding)/SaveSlots');
    } catch (error) {
      if (__DEV__) {
        logger.error('Failed to start new game:', error);
      }
      // Put the death back exactly as it was - reason included, or a later
      // save records a death with no cause - and only then let the ambient
      // autosave run again: the character is still the life in play.
      setGameState(prev => ({
        ...prev,
        showDeathPopup: true,
        deathReason: prev.deathReason ?? gameState.deathReason,
      }));
      resumeLifeAutosave();
    }
  }, [setGameState, currentSlot, router, setOnboardingState, gameState]);

  // Say what "Start New Life" actually costs BEFORE doing it - and no more.
  //
  // What it costs is the DYNASTY: prestige level and points, legacy points and
  // the Dynasty Tree, Legacy Contracts and the ribbon collection. That reset is
  // the entire difference between a fresh start and prestige / choosing an heir.
  //
  // What it does NOT cost, since `stashNewLifeCarryOver` above, is anything the
  // player OWNS: gems and every IAP entitlement carry into the new life. This
  // dialog used to warn that it erased them, and it was telling the truth -
  // which made it disclosed rather than acceptable. Do not put gems or
  // purchases back in this list without also removing the carry-over.
  //
  // The warning scales down to going straight through when there is no dynasty
  // to lose, which is the common case for a first life.
  const handleStartNewGame = useCallback(() => {
    const prestiges = gameState.prestige?.totalPrestiges ?? 0;
    const legacyPoints = gameState.legacyPoints ?? 0;
    const ribbons = gameState.ribbonCollection?.discoveredIds?.length ?? 0;
    const lost: string[] = [];
    if (prestiges > 0) lost.push('your prestige level and points');
    if (legacyPoints > 0) lost.push('legacy points and the Dynasty Tree');
    if (ribbons > 0) lost.push('your ribbon collection');
    if (lost.length === 0) {
      void performStartNewGame();
      return;
    }
    gameAlert(
      'Start a completely new life?',
      `This is a fresh start, not an heir: it permanently erases ${lost.join(', ')}. ` +
        'Your gems and anything you have purchased carry over, and this life will be ' +
        'remembered in your archive. To keep your dynasty, choose an heir or prestige instead.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Erase and start over', style: 'destructive', onPress: () => void performStartNewGame() },
      ],
    );
  }, [gameState, performStartNewGame]);

  // The obituary is computed once per death screen and feeds both the share
  // text and the off-screen image card, so the two always agree.
  const obituary = useMemo(() => {
    try {
      const { generateObituary } = require('@/lib/legacy/obituaryGenerator');
      return generateObituary(gameState) as Obituary;
    } catch (err) {
      logger.error('Failed to build obituary:', err);
      return null;
    }
  }, [gameState]);
  const shareCardRef = useRef<View>(null);

  const handleShareObituary = useCallback(async () => {
    if (!obituary) return;
    try {
      // A picture of the life first; it is what gets reposted. Text is the
      // floor for web, older binaries without the native modules, and any
      // capture failure (utils/shareImage.ts).
      const sharedImage = await shareViewAsImage(shareCardRef, {
        message: obituary.shareText,
        title: obituary.headline,
        width: CARD_EXPORT_WIDTH,
      });
      if (sharedImage) return;
      await Share.share({
        message: obituary.shareText,
        title: obituary.headline,
      });
    } catch (err) {
      logger.error('Failed to share obituary:', err);
    }
  }, [obituary]);

  const handleShowLifeStory = useCallback(() => setShowLifeStory(true), []);
  const handleHideLifeStory = useCallback(() => setShowLifeStory(false), []);

  if (!gameState.showDeathPopup) return null;

  const vitalDeath = explainVitalDeath(gameState);
  const age = Math.floor(date.age);
  // Weeks in THIS life, not the absolute counter: `weeksLived` is seeded from
  // the starting age (§4.2), so the raw value read "2 yrs lived" for an age-20
  // character who died in week one, and "7 yrs" for an age-25 one. Found by
  // photographing the death flow in the 2026-09-04 release audit.
  const weeksLived = weeksInThisLife(gameState);
  const generation = gameState.generationNumber || 1;

  // The cause, once. This used to be a subtitle ("Your body could no longer
  // carry on") over a message saying the same thing ("Your body finally gave
  // out"); S2 M1 merged the two into the first line of "What happened".
  const deathMessage =
    deathReason === 'health'
      ? 'Your body finally gave out.'
      : deathReason === 'happiness'
      ? 'You lost the will to go on.'
      : deathReason === 'age'
      ? `You died peacefully of natural causes at ${age}.`
      : 'Your life has ended.';

  // Calculate life summary statistics. Reads the LIVE claimed store - the
  // deprecated `achievements[].completed` flag is never set in play, so the
  // death screen told every player they had achieved nothing. GP-3.
  const claimedIds = gameState.claimedProgressAchievements || [];
  const totalAchievements = claimedIds.length;

  const completedEducation = (gameState.educations || []).filter(e => e.completed);
  const highestEducation = completedEducation.length > 0
    ? completedEducation[completedEducation.length - 1]
    : null;

  const currentJob = gameState.currentJob
    ? gameState.careers?.find(job => job.id === gameState.currentJob) || gameState.streetJobs?.find(j => j.id === gameState.currentJob)
    : null;

  const ownedProperties = (gameState.realEstate || []).filter(p => p.owned);
  const ownedCompanies = gameState.companies || [];

  const spouse = gameState.family?.spouse;
  const children = gameState.family?.children || [];

  const totalNetWorth = inheritanceSummary.totalNetWorth;

  // Additional life statistics
  const lifetimeStats = gameState.prestige?.lifetimeStats;
  const totalRelationships = (gameState.relationships || []).length;
  const maxNetWorth = lifetimeStats?.maxNetWorth || totalNetWorth;

  // Calculate career level if available
  const careerLevel = currentJob && 'level' in currentJob && typeof currentJob.level === 'number'
    ? currentJob.level + 1
    : null;

  const canAffordRevive = safeStats(gameState).gems >= REVIVE_GEM_COST;
  const canAffordRewind = (gameState.stats?.gems ?? 0) >= rewindCost;

  // The name the player gave this character, not the `userProfile.name` handle
  // (which defaults to "player"). Shared resolver - see utils/characterName.ts.
  const displayName = characterName(gameState) || 'Unknown Soul';
  const profile = safeUserProfile(gameState);

  // A real score over the whole life, not the final tick's happiness. It is the
  // number under the arc, and a number this final is one the player will check.
  const quality = lifeQuality(gameState);

  // The stage: the home this life ended in, at night. A death with no home
  // (homeless), or a scene that fails to resolve, gets the stone memorial -
  // this screen must render whatever the save looks like.
  let stageScene: DeathSceneId = 'memorial';
  let stageLights: { window: boolean; screen: boolean; lamp: boolean } | undefined;
  let stageLabel = 'A stone memorial with lilies laid at its foot.';
  try {
    const home = resolveHomeScene(gameState);
    if (home.kind !== 'city') {
      stageScene = home.sceneId;
      stageLights = home.lights;
      stageLabel = `${home.title}, at night. The lights go out one by one.`;
    }
  } catch (err) {
    logger.warn('[DeathPopup] home scene unavailable, showing the memorial', { error: String(err) });
  }

  // The heirs as the shared picker reads them (S2 M2). Inheritance is what
  // the transition actually pays (`createChildGameState`): the estate share
  // and the heir's own savings, each clamped at zero - the same sum
  // PrestigeModal shows.
  const parentSources = childParentSources(gameState);
  const candidates: HeirCandidate[] = heirs.map(({ child, inheritance, savings, educationLevel, careerPath, age: heirAge, geneNames }) => ({
    id: child.id,
    name: child.name || 'Unknown',
    age: heirAge,
    gender: child.gender,
    line: [
      `Age ${heirAge}`,
      educationLevel && educationLevel !== 'none'
        ? educationLevel === 'university' ? 'University' : educationLevel === 'specialized' ? 'Specialized' : 'High school'
        : null,
      careerPath
        ? careerPath === 'entrepreneur' ? 'Entrepreneur' : careerPath === 'professional' ? 'Professional' : careerPath === 'whiteCollar' ? 'White collar' : 'Blue collar'
        : null,
    ].filter(Boolean).join(' · '),
    inheritance: Math.max(0, inheritance) + Math.max(0, savings || 0),
    genes: geneNames,
    source: parentSources,
  }));
  const selectedHeir = heirs.find((h) => h.id === selectedHeirId) ?? null;
  const canContinueLegacy = heirs.length > 0 && !!selectedHeir;

  const ribbonIsNew =
    !!lifeRibbon && lifeRibbon.hidden && !gameState.ribbonCollection?.discoveredIds?.includes(lifeRibbon.id);
  const capstoneBonus = capstones.length > 0 ? capstoneLegacyBonus(gameState) : 0;

  const fact = (label: string, value: React.ReactNode, last = false) => (
    <View key={label} style={[styles.factRow, last && styles.factRowLast]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={2}>{value}</Text>
    </View>
  );

  const lifeFacts: [string, string][] = [];
  if (currentJob) {
    lifeFacts.push(['Final career', ('name' in currentJob ? currentJob.name : currentJob.levels?.[currentJob.level]?.name) || 'Unknown']);
  }
  if (careerLevel) lifeFacts.push(['Career level', String(careerLevel)]);
  if (highestEducation) lifeFacts.push(['Education', highestEducation.name || 'None']);
  lifeFacts.push(['Family', `${spouse ? `Married to ${spouse.name}` : 'Single'} · ${countOf(children.length, 'child', 'children')}`]);
  if (ownedProperties.length > 0) lifeFacts.push(['Properties', countOf(ownedProperties.length, 'property', 'properties')]);
  if (ownedCompanies.length > 0) lifeFacts.push(['Companies', countOf(ownedCompanies.length, 'company', 'companies')]);
  if (totalAchievements > 0) lifeFacts.push(['Achievements', String(totalAchievements)]);

  const estateFacts: [string, string][] = [
    ['Cash', formatMoney(inheritanceSummary.cash)],
    ['Savings', formatMoney(inheritanceSummary.bankSavings)],
  ];
  if (inheritanceSummary.realEstateIds.length > 0) estateFacts.push(['Properties', String(inheritanceSummary.realEstateIds.length)]);
  if (inheritanceSummary.companyIds.length > 0) estateFacts.push(['Companies', String(inheritanceSummary.companyIds.length)]);
  if (inheritanceSummary.debts > 0) estateFacts.push(['Debts', `-${formatMoney(inheritanceSummary.debts)}`]);

  // One row per way to keep this life. Every priced row stays PRESSABLE when
  // it cannot be afforded and dims only its price: a `disabled` row would
  // swallow the tap that is the only route into the "not enough gems ->
  // store" bridge the handlers implement.
  type KeepRow = {
    key: string;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    price?: string;
    priceGem?: boolean;
    short?: boolean;
    chevron?: boolean;
    onPress: () => void;
    accessibilityLabel: string;
    accessibilityHint?: string;
  };
  const neutralIcon = ink.textSecondary;
  const keepRows: KeepRow[] = [];
  // MON-5: the banked pack first, because it is already paid for.
  if (hasBankedRevive) {
    keepRows.push({
      key: 'pack',
      icon: <Heart size={scale(18)} color={neutralIcon} />,
      title: 'Use your Revival Pack',
      subtitle: 'Already paid for.',
      price: 'Free',
      onPress: handleReviveWithPack,
      accessibilityLabel: 'Use your Revival Pack to come back to life',
    });
  }
  keepRows.push({
    key: 'gems',
    icon: <Heart size={scale(18)} color={neutralIcon} />,
    title: 'Revive',
    subtitle: 'Come back to this life.',
    price: REVIVE_GEM_COST.toLocaleString('en-US'),
    priceGem: true,
    short: !canAffordRevive,
    onPress: handleRevive,
    accessibilityLabel: `Revive for ${REVIVE_GEM_COST.toLocaleString('en-US')} gems`,
    accessibilityHint: !canAffordRevive ? 'Not enough gems' : undefined,
  });
  // Revive with real money: shown only while it can still be bought (see
  // `showCashRevive`). Its price is the store's own, unchanged.
  if (showCashRevive) {
    keepRows.push({
      key: 'cash',
      icon: <Heart size={scale(18)} color={neutralIcon} />,
      title: cashReviveTitle,
      subtitle: cashReviveSubtitle,
      price: cashRevivePrice,
      onPress: handleBuyRevivalPack,
      accessibilityLabel: `${cashReviveTitle} for ${cashRevivePrice}, revive without spending gems`,
    });
  }
  // The store bridge: a row you can tap, never something that happens to you.
  keepRows.push({
    key: 'store',
    icon: <Gem size={scale(18)} color={neutralIcon} />,
    title: 'Get more gems',
    subtitle: 'Opens the gem shop.',
    chevron: true,
    onPress: handleGetMoreGems,
    accessibilityLabel: 'Get more gems in the shop',
  });
  // Time Machine - rewind to a checkpoint, cheaper than revive.
  checkpoints.slice().reverse().forEach((cp: { id: string; label: string; age: number }) => {
    keepRows.push({
      key: `rewind-${cp.id}`,
      icon: <RotateCcw size={scale(18)} color={neutralIcon} />,
      title: 'Rewind time',
      subtitle: `Back to ${cp.label.toLowerCase()}`,
      price: rewindCost.toLocaleString('en-US'),
      priceGem: true,
      short: !canAffordRewind,
      onPress: () => handleRewind(cp.id),
      accessibilityLabel: `Rewind time to ${cp.label}, age ${cp.age}, for ${rewindCost.toLocaleString('en-US')} gems`,
      accessibilityHint: !canAffordRewind ? 'Not enough gems' : undefined,
    });
  });

  return (
    <>
    <Modal
      visible={!isStoreOpen && !storeBridging}
      transparent
      animationType="fade"
      statusBarTranslucent={true}
      presentationStyle="overFullScreen"
      hardwareAccelerated={true}
      onDismiss={flushPendingStore}
    >
      <View style={styles.container} testID="death-screen">
        {/* Off-screen source for the share image. Never seen or touched; it
            only exists so shareViewAsImage has a laid-out view to capture. */}
        {obituary ? (
          <View style={offscreenStyle} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <ObituaryShareCard ref={shareCardRef} card={obituary.card} />
          </View>
        ) : null}

        {/* One scroll surface, full screen: the place, then the words, then
            the choices. Nothing pinned: a pinned footer is what once left the
            scroll area zero-high on a small phone. */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={true}
          bounces={true}
        >
          {/* The life's home at night, its lights going out (S2 M1). */}
          <DeathHero
            testID="death-stage"
            scene={stageScene}
            lit={stageLights}
            mood={quality.mood}
            accessibilityLabel={stageLabel}
            figure={{ source: profile, seed: displayName, sex: profile.sex || 'male', age }}
          />

          <View style={styles.body}>
            {/* Identity card - the name, not "Player": `userProfile.name` is
                the HANDLE and defaults to that string. `characterName` is the
                one resolver, shared with mail. */}
            <Text style={styles.name} numberOfLines={2} accessibilityRole="header" testID="death-name">
              {displayName}
            </Text>
            <Text style={styles.lifeLine} testID="death-life-line">
              {`Age ${age} · ${weeksLived.toLocaleString('en-US')} ${weeksLived === 1 ? 'week' : 'weeks'} · Generation ${generation}`}
            </Text>

            <NumberHero
              testID="death-net-worth"
              size="hero"
              label="Net worth"
              value={totalNetWorth}
              style={styles.netWorth}
            />

            <View style={[styles.facts, styles.section]}>
              {fact('Life quality', `${quality.score}%`)}
              {fact('Peak net worth', formatMoney(maxNetWorth))}
              {fact('Relationships', String(totalRelationships), true)}
            </View>

            {/* What happened. Fair failure (Program 7): a vital death says
                what sat at zero, what was pulling it down - the same drains
                the weekly recap named - and where the fix was. */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>What happened</Text>
              <DepthCard level="inset" testID="death-cause">
                <Text style={styles.causeLine}>{deathMessage}</Text>
                {vitalDeath ? (
                  <View accessible accessibilityLabel={`${vitalDeath.what} ${vitalDeath.why} ${vitalDeath.fix}`}>
                    <Text style={styles.causeDetail}>{vitalDeath.what}</Text>
                    {vitalDeath.why ? <Text style={styles.causeDetail}>{vitalDeath.why}</Text> : null}
                    <Text style={styles.causeDetail}>{vitalDeath.fix}</Text>
                  </View>
                ) : null}
              </DepthCard>
            </View>

            {/* The ribbon: one row. The ribbon and the score are two readings
                of the same life; MP13's capstones say what completion paid. */}
            {lifeRibbon ? (
              <View style={styles.ribbonRow} testID="death-ribbon">
                <View style={styles.ribbonBadge}>
                  <Award size={scale(18)} color={ink.textSecondary} />
                </View>
                <View style={styles.ribbonText}>
                  <Text style={styles.ribbonName}>
                    {ribbonIsNew ? `New ribbon: ${lifeRibbon.name}` : lifeRibbon.name}
                  </Text>
                  <Text style={styles.ribbonDetail}>
                    {capstoneBonus > 0
                      ? `${capstones.map((cap) => cap.name).join(' · ')} · +${capstoneBonus} legacy points`
                      : lifeRibbon.description}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Who carries on (S2 M2): the shared picker, inline. */}
            {heirs.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Who carries on</Text>
                <HeirPicker
                  testID="death-heir-picker"
                  candidates={candidates}
                  selectedId={selectedHeir ? selectedHeir.id : null}
                  onSelect={setSelectedHeirId}
                  player={{ name: displayName, profile, sex: profile.sex || 'male', age }}
                  mindsetLine={inheritedMindsetName ? `Inherits your ${inheritedMindsetName} mindset` : undefined}
                />
                {selectedHeir?.genesLine ? (
                  <Text testID={`heir-genes-${selectedHeir.id}`} style={styles.note}>
                    {selectedHeir.genesLine}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* The one primary continues the story. */}
            <View style={styles.primary}>
              {canContinueLegacy && selectedHeir ? (
                <>
                  <Button
                    testID="death-primary"
                    label={`Continue as ${selectedHeir.name}`}
                    onPress={handleContinueLegacy}
                    size="lg"
                    fullWidth
                  />
                  <Button
                    testID="death-new-life"
                    label="Start a new life"
                    emphasis="plain"
                    onPress={handleStartNewGame}
                    fullWidth
                  />
                </>
              ) : (
                <Button
                  testID="death-primary"
                  label="Start a new life"
                  onPress={handleStartNewGame}
                  size="lg"
                  fullWidth
                />
              )}
            </View>

            {/* Keep this life: every revive and rewind, one card, prices
                unchanged. */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Keep this life</Text>
              <DepthCard level="e1" padding="compact" testID="death-keep-life">
                {keepRows.map((row, i) => (
                  <Pressable
                    key={row.key}
                    testID={`death-keep-${row.key}`}
                    style={({ pressed }) => [styles.optionRow, i === keepRows.length - 1 && styles.optionRowLast, pressed && { opacity: 0.85 }]}
                    onPress={row.onPress}

                    accessibilityRole="button"
                    accessibilityLabel={row.accessibilityLabel}
                    accessibilityHint={row.accessibilityHint}
                  >
                    <View style={styles.optionIcon}>{row.icon}</View>
                    <View style={styles.optionText}>
                      <Text style={styles.optionTitle}>{row.title}</Text>
                      <Text style={styles.optionSubtitle}>{row.subtitle}</Text>
                    </View>
                    {row.price ? (
                      <View style={[styles.optionPrice, row.short && styles.optionPriceShort]}>
                        {row.priceGem ? <Gem size={scale(13)} color={neutralIcon} /> : null}
                        <Text style={styles.optionPriceText}>{row.price}</Text>
                      </View>
                    ) : null}
                    {row.chevron ? <ChevronRight size={scale(18)} color={neutralIcon} /> : null}
                  </Pressable>
                ))}
              </DepthCard>
            </View>

            <View style={styles.plainRow}>
              <Button
                testID="death-read-story"
                label="Read story"
                emphasis="plain"
                icon={<BookOpen size={scale(16)} color={ink.textSecondary} />}
                onPress={handleShowLifeStory}
              />
              <Button
                testID="death-share"
                label="Share"
                emphasis="plain"
                icon={<Share2 size={scale(16)} color={ink.textSecondary} />}
                onPress={handleShareObituary}
              />
            </View>

            {/* The life in facts. */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your life</Text>
              <View style={styles.facts}>
                {lifeFacts.map(([label, value], i) => fact(label, value, i === lifeFacts.length - 1))}
              </View>
            </View>

            {/* ENGAGEMENT: Prestige Points Preview - reframes death as investment */}
            {(() => {
              /**
               * F1: quote the REAL award, not a lookalike.
               *
               * This preview used its own formula, which shared not one term
               * with `calculatePrestigePoints`, the function that actually
               * awards the points. This number is shown at the exact moment
               * the player decides whether to prestige, and `PrestigeModal`
               * already calls the real function.
               */
              // LATE-10: measured on the figure `executePrestige` gates and
              // pays on (`prestigeNetWorth`), not the estate value, which
              // drops family businesses and vaulted items and so hid or
              // understated this block.
              const prestigeWorth = prestigeNetWorth(gameState);
              const earnedPoints = calculatePrestigePoints(
                gameState,
                prestigeWorth,
                gameState.prestige || defaultPrestigeData,
                'reset',
              ).total;
              // "What prestiging this life would have banked" is only
              // true of a life that could have prestiged. Below the
              // threshold `executePrestige` is a no-op, so the honest
              // figure is zero.
              const couldHavePrestiged =
                prestigeWorth >= getPrestigeThreshold((gameState.prestige || defaultPrestigeData).prestigeLevel);
              const canBuySmallInheritance = earnedPoints >= 500;
              const canBuyStatBoost = earnedPoints >= 1000;
              const canBuyModestInheritance = earnedPoints >= 2000;
              return couldHavePrestiged && earnedPoints > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Prestige points earned</Text>
                  <Text style={styles.causeLine}>{`${earnedPoints.toLocaleString('en-US')} pts`}</Text>
                  {/* Honest about the mechanics: neither button on THIS
                      screen awards these points. Prestige is a while-alive
                      action; the heir path carries your existing balance
                      unchanged and the fresh start wipes it. */}
                  <Text style={styles.note}>
                    What prestiging this life would have banked. Prestige happens while alive, from the
                    home screen. An heir keeps the points you already have.
                  </Text>
                  {canBuySmallInheritance ? <Text style={styles.note}>+$10,000 starting money (500 pts)</Text> : null}
                  {canBuyStatBoost ? <Text style={styles.note}>+5 starting fitness (1,000 pts)</Text> : null}
                  {canBuyModestInheritance ? <Text style={styles.note}>+$50,000 starting money (2,000 pts)</Text> : null}
                </View>
              ) : null;
            })()}

            {/* Your estate. SOC-4: this used to be titled "Inheritance
                Breakdown", which told the player these assets pass to the
                heir. They do not: the heir is paid a cash share of the
                estate's value. */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your estate</Text>
              <View style={styles.facts}>
                {estateFacts.map(([label, value], i) => fact(label, value, i === estateFacts.length - 1))}
              </View>
              <Text style={styles.note}>
                {`Your heir receives ${heirShare.base}% of the estate's value (${formatMoney(inheritanceSummary.totalNetWorth)}) in cash, up to ${heirShare.max}% for a well-educated professional, plus their own savings. They do not inherit your properties or other companies.`}
                {familyBusinessCount > 0
                  ? ` ${familyBusinessCount === 1 ? 'Your family business passes' : `Your ${familyBusinessCount} family businesses pass`} to them intact.`
                  : ''}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Legacy bonuses</Text>
              <View style={styles.facts}>
                {fact('Income', `+${((inheritanceSummary.legacyBonuses.incomeMultiplier - 1) * 100).toFixed(1)}%`)}
                {fact('Learning', `+${((inheritanceSummary.legacyBonuses.learningMultiplier - 1) * 100).toFixed(1)}%`)}
                {fact('Reputation', `+${inheritanceSummary.legacyBonuses.reputationBonus}`, true)}
              </View>
            </View>

            {/* Your dynasty - what continuing is FOR: ribbon collection
                progress and the family record to beat. Hidden when there is
                nothing to say (first life, no ribbons yet). */}
            {dynastyContext &&
              (dynastyContext.ribbonsDiscovered > 0 || dynastyContext.bestLife) ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Your dynasty</Text>
                  <View style={styles.facts}>
                    {dynastyContext.ribbonsDiscovered > 0
                      ? fact('Ribbons discovered', `${dynastyContext.ribbonsDiscovered} / ${dynastyContext.ribbonsTotal}`, !dynastyContext.bestLife)
                      : null}
                    {dynastyContext.bestLife
                      ? fact(`Family record (generation ${dynastyContext.bestLife.generation})`, formatMoney(dynastyContext.bestLife.netWorth))
                      : null}
                    {dynastyContext.bestLife
                      ? fact(
                          'This life',
                          `${formatMoney(dynastyContext.thisLifeNetWorth)}${dynastyContext.thisLifeNetWorth > dynastyContext.bestLife.netWorth ? ' · new record' : ''}`,
                          true,
                        )
                      : null}
                  </View>
                </View>
              ) : null}
          </View>
        </ScrollView>
      </View>

      {/* NESTED inside this presented Modal (the GemShopModal ->
          OfferCenterModal pattern): on iOS a sibling root Modal cannot present
          while this one is up - the root VC is already presenting, so the
          presentation is silently refused. Rendered as a sibling, "Read story"
          was a button that did nothing. */}
      <LifeStoryModal visible={showLifeStory} onClose={handleHideLifeStory} />

      {/* Same nesting for the in-game alerts. Every dialog this screen raises
          (the "erase and start over?" confirm, the rewind confirm, "No heir
          selected") goes through gameAlert, and the root AlertHost's sibling
          Modal is refused the same way - which made "Start New Life" a dead
          button for any player with meta to warn about. This nested host
          registers on top of the gameAlert stack while the death screen is
          presented, so its dialogs present from THIS Modal's view controller. */}
      <AlertHost />
    </Modal>
    {/*
      F2: `PrestigeModal` is deliberately NOT rendered here, and must not be.
      It was - with `visible={showPrestigeModal}` against a state nothing ever
      set to true, so it was unreachable dead wiring rather than a feature.

      It should stay unreachable from this screen. `PrestigeModal` calls
      `executePrestige(path, childId)` on confirm, which rebuilds the save; the
      death screen already owns that transition through `startNewLifeFromLegacy`
      and the heir picker. Two competing paths to end the same life, both live
      at once, is how the heir flow loses a save. The points preview above now
      quotes the real `calculatePrestigePoints` figure, which is what a player
      opened this modal to see.
    */}
    </>
  );
}


export default React.memo(DeathPopup);

/**
 * E14 L6: the one line an heir row shows about genes, or null when the heir
 * has none. Built from `geneticTraitViews`, whose effect copy is generated
 * from what the game applies (§4.9), so nothing here is hand-written.
 */
export function heirGenesLine(views: GeneticTraitView[]): string | null {
  if (views.length === 0) return null;
  const parts = views.map((v) => (v.lines.length > 0 ? `${v.name} (${v.lines.join(', ')})` : v.name));
  return `Genes: ${parts.join(' · ')}`;
}

// Far outside the window, so the share card is laid out (and capturable)
// without ever being visible.
const offscreenStyle = { position: 'absolute' as const, left: -10000, top: 0 };
