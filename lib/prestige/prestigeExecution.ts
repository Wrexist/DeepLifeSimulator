import { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { mintId } from '@/utils/uniqueId';
import { PrestigeData, PrestigeRecord, defaultPrestigeData, getPrestigeThreshold } from './prestigeTypes';
import { carryAccountLevelEntitlements } from './accountEntitlements';
import { calculatePrestigePoints, calculateLifetimeStats } from './prestigePoints';
import { collectNewlyEarnedPrestigeAchievements } from './prestigeAchievements';
/**
 * SANCTIONED layering exception (audit H6). `initialGameState` is DATA, not
 * behaviour — a fresh save shape that this module spreads twice to build the
 * next life. Moving it into `lib/` is out of scope (it is a protected file and
 * the single source of truth for `STATE_VERSION`), and the alternative,
 * injecting it as a parameter, would ripple through `GameActionsContext`,
 * `lib/devtools/simulations.ts` and ~20 test call sites for no structural gain:
 * the caller would just be reading the same module one layer up and handing it
 * back down. Nothing here can close a cycle either: `initialState.ts`'s only
 * `lib/prestige` import is `prestigeTypes`, a leaf this module already imports
 * directly, so the edge is shared-leaf and not a knot.
 */
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { initialGameState } from '@/contexts/game/initialState';
import { netWorth } from '@/lib/progress/achievements';
import { getEarnedAchievementCount, getEarnedAchievementNames } from '@/lib/progress/earnedAchievements';
import { FamilyMemberNode , FamilyTree } from '@/lib/legacy/familyTree';
import { getScenario, isScenarioCompleted } from '@/lib/scenarios/scenarioDefinitions';
import { projectScenarioState } from '@/lib/scenarios/progress';
import { MAX_PRESTIGE_HISTORY } from './prestigeConstants';
import { ADULTHOOD_AGE, computeWeeksLived } from '@/lib/config/gameConstants';
import { settleAdultOutcome, simulateChildToAge } from '@/lib/legacy/childSimulation';
import { applyHeirStartingBonuses } from '@/lib/legacy/legacyShop';
import { applyDynastyTransition } from '@/lib/dynasty/transition';
import { applyStartingBonuses, applyLegacyBonuses } from '@/lib/prestige/applyBonuses';
import { capLegacyBonuses } from '@/lib/legacy/legacyBonuses';
import { applyUnlockBonuses } from '@/lib/prestige/applyUnlocks';
import { generateChildMemories, calculateChildInheritance, calculateChildStats } from './childStats';
import { computeInheritance, estateValue, isCarriedFamilyBusinessLoan } from '@/lib/legacy/inheritance';
import { appendLifeRecord, buildLifeRecord } from '@/lib/legacy/lifeRecord';
import { createDefaultCompanyOverlay } from '@/lib/business/hustleLogic';
import { pregnancyBlocksSplitMessage } from '@/lib/dating/familyPlanning';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { prestigeNetWorth } from './prestigeNetWorth';
import { buildHeirChildren, findHeirCoParent } from './heirKin';
import { applyGeneticStartingStats, geneticTraitsOf, rollChildGenes } from '@/lib/legacy/genetics';
import { FIRST_PRESTIGE_REWARD_ID, isRewardPaid, paidRewardIdsOf, unionRewardIds } from '@/lib/progress/paidRewards';


/**
 * A company carried into the next life (a family business), minus its
 * `foundedWeek` (v56). That week belongs to the old life's counter, which the
 * next life restarts, so carrying it put the 26-week IPO lock in the middle of
 * the new life on a business held for years. Absent reads as old enough.
 */
function inheritedCompany<C extends { foundedWeek?: number }>(company: C): C {
  const copy = { ...company };
  delete copy.foundedWeek;
  return copy;
}

/**
 * SOC-8: a pregnancy lives only on the partner/spouse record, and both prestige
 * builders rebuild `relationships` from scratch, so prestiging mid-pregnancy
 * erased a named, announced baby without a word. The same rule every other
 * relationship-removing path follows (`lib/dating/familyPlanning.ts`): the
 * relationship - and so the prestige - waits for the birth. Returns the reason
 * to show, or null when nothing blocks. The modal reads this same function.
 */
export function prestigePregnancyBlock(gameState: GameState): string | null {
  const expecting = (gameState.relationships ?? []).find(r =>
    (r.type === 'partner' || r.type === 'spouse') && r.isPregnant);
  return expecting ? pregnancyBlocksSplitMessage(expecting.name || 'Your partner') : null;
}

/**
 * Execute prestige - reset character based on chosen path
 * @param gameState Current game state
 * @param chosenPath 'reset' to age 18 or 'child' to continue as child
 * @param childId Optional child ID if choosing child path
 * @returns New game state after prestige
 */
export function executePrestige(
  gameState: GameState,
  chosenPath: 'reset' | 'child',
  childId?: string
): GameState {
  const currentNetWorth = netWorth(gameState);
  // LATE-1: the gate and the points read what THIS life is worth, without the
  // family businesses it inherited - otherwise a carried business re-qualified
  // every new life at week 0 and prestige could be chained for free.
  const earnedNetWorth = prestigeNetWorth(gameState);
  const prestigeData = gameState.prestige || defaultPrestigeData;

  // Model-layer gate (M-4): the net-worth requirement was enforced ONLY in
  // PrestigeModal — executePrestige trusted its caller, so any non-modal entry
  // point (or a modified client) could prestige at $0 net worth and still mint
  // prestige points and first-prestige gems. Re-validate here, matching the
  // modal which gates both the reset and child paths.
  if (earnedNetWorth < getPrestigeThreshold(prestigeData.prestigeLevel)) {
    return gameState; // below threshold — no-op
  }

  // SOC-8: never erase an unborn child. Same no-op contract as the threshold.
  if (prestigePregnancyBlock(gameState)) {
    return gameState;
  }

  // Calculate prestige points earned
  const pointsBreakdown = calculatePrestigePoints(
    gameState,
    earnedNetWorth,
    prestigeData,
    chosenPath
  );

  // Update lifetime stats
  const updatedLifetimeStats = calculateLifetimeStats(
    gameState,
    prestigeData.lifetimeStats
  );

  // Create prestige record
  const earnedAchievementNames = getEarnedAchievementNames(gameState);
  const prestigeRecord: PrestigeRecord = {
    prestigeNumber: prestigeData.totalPrestiges + 1,
    netWorthAtPrestige: currentNetWorth,
    ageAtPrestige: Math.floor(gameState.date?.age || 18),
    // Weeks played in THIS life (LATE-8), the same figure as the life record's
    // `weeksLivedAtEnd` - not the absolute counter, which an heir or a late
    // start seeds from their starting age.
    weeksLived: weeksSinceLifeStart(gameState.weeksLived, gameState.lifeStartWeek),
    prestigePointsEarned: pointsBreakdown.total,
    timestamp: Date.now(),
    chosenPath,
    childId: chosenPath === 'child' ? childId : undefined,
    keyAchievements: earnedAchievementNames.slice(0, 5), // Top 5 achievements
  };

  // STABILITY FIX: Cap prestige history to last MAX_PRESTIGE_HISTORY records to prevent unbounded growth
  // Older prestiges are rarely accessed, so keeping only recent history is sufficient
  // 
  // SAFETY: This is safe because:
  // - PrestigeHistoryModal.tsx displays history but doesn't require full history
  // - No other code depends on complete history (only displays recent records)
  // - Old records are truly archival (rarely accessed after many prestiges)
  // - Constant extracted to prestigeConstants.ts for easy tuning
  //
  // FUTURE BUG RISK: If any code assumes complete history exists, it will break.
  // Mitigation: PrestigeHistoryModal already handles empty history gracefully.
  const updatedHistory = [...prestigeData.prestigeHistory, prestigeRecord];
  const cappedHistory = updatedHistory.length > MAX_PRESTIGE_HISTORY
    ? updatedHistory.slice(-MAX_PRESTIGE_HISTORY) // Keep only last N records
    : updatedHistory;

  // Update prestige data
  const updatedPrestigeData: PrestigeData = {
    prestigeLevel: prestigeData.prestigeLevel + 1,
    prestigePoints: prestigeData.prestigePoints + pointsBreakdown.total,
    totalPrestiges: prestigeData.totalPrestiges + 1,
    lifetimeStats: updatedLifetimeStats,
    unlockedBonuses: [...prestigeData.unlockedBonuses], // Preserve unlocked bonuses
    prestigeHistory: cappedHistory,
    // H-5: record how many achievements have now been credited toward points so
    // they can't be farmed again on the next prestige. Two things are required for
    // this to actually close the farm:
    //   1. Credit from the SAME source `calculatePrestigePoints` reads
    //      (`getEarnedAchievementCount` / claimedProgressAchievements). The old
    //      deprecated `achievements[].completed` source is never set in normal
    //      play, so the stamp was always 0 and the guard no-oped.
    //   2. The stamp must be a MONOTONIC high-water mark. claimedProgressAchievements
    //      resets to [] each prestige, so writing the raw current-life count would
    //      let a low-achievement life erode the stamp below the lifetime peak and
    //      let the next life re-credit the difference (a throttled but real farm) —
    //      and it would strip honest players of credit for genuinely new
    //      achievements. Math.max keeps it non-decreasing: points are only ever
    //      paid for pushing the peak per-life earned count higher.
    achievementsCreditedForPoints: Math.max(
      prestigeData.achievementsCreditedForPoints ?? 0,
      getEarnedAchievementCount(gameState)
    ),
    // Preserve the prestige-achievement claimed store across the reset. This
    // object is rebuilt field-by-field (not spread), so without carrying it over
    // every prestige would reset the store and re-award each achievement — the
    // award pass below relies on it to stay one-time / idempotent.
    claimedPrestigeAchievements: [...(prestigeData.claimedPrestigeAchievements ?? [])],
    // Preserve the cross-life one-time-payout stamps across the reset. Like the
    // prestige-achievement store above, this object is rebuilt field-by-field
    // (not spread), so these MUST be carried over explicitly — otherwise every
    // prestige would clear them and re-enable the ambition/achievement gem farms.
    claimedAmbitions: [...(prestigeData.claimedAmbitions ?? [])],
    claimedAchievementIds: [...(prestigeData.claimedAchievementIds ?? [])],
    // Save v60 (SOC-5): the one-time gem rewards ledger absorbs this life's
    // completed chapters and records that the account's first prestige has
    // happened. Like the stamps above, it must be carried explicitly.
    paidRewardIds: unionRewardIds(paidRewardIdsOf(gameState), [FIRST_PRESTIGE_REWARD_ID]),
  };

  // Award challenge scenario gems only on first prestige
  let gemsToAward = 0;
  // "First" means the ACCOUNT's first (SOC-5, owner decision 1): Restart Game
  // resets `totalPrestiges`, so on its own it re-armed this bonus every time.
  // The paid-rewards ledger crosses that boundary with the gems.
  const isFirstPrestige = prestigeData.totalPrestiges === 0
    && !isRewardPaid(gameState, FIRST_PRESTIGE_REWARD_ID);

  if (isFirstPrestige) {
    // Award the chosen challenge scenario's gems if it was completed.
    //
    // The projection is SHARED with the live ScenarioChallengeCard
    // (`projectScenarioState`, lib/scenarios/progress.ts) so what the card
    // shows as met during play is exactly what pays here. The mapping used to
    // be inlined at this site and carries three hard-won fixes documented on
    // the shared function: careers keep `level` (GL-4 — Political Dynasty was
    // unwinnable without it), achievements come from the live earned system
    // (the deprecated catalogue's `completed` flag has no writer), and
    // bankSavings uses `nonMirrorDeposits` (R4 — a raw account sum
    // double-counted the two mirror accounts).
    //
    // ONLY the challenge this life actually chose pays (LIFE-3, owner decision
    // 2026-10-22). This used to walk every SCENARIOS entry and pay each one
    // whose conditions happened to hold, so a life-path player who never
    // picked a challenge collected hundreds of premium gems for runs they had
    // not started, and the challenge picker did not decide what paid. The
    // chosen run is `scenarioId` (`challengeScenarioId` has no writer); a
    // life-path id is not in the challenge catalogue, so it pays nothing.
    const chosen = gameState.scenarioId ? getScenario(gameState.scenarioId) : undefined;
    if (chosen && isScenarioCompleted(chosen.id, projectScenarioState(gameState))) {
      gemsToAward += chosen.rewards?.gems || 0;
    }
  }

  // Create new game state based on path
  let newGameState: GameState;

  if (chosenPath === 'reset') {
    newGameState = createResetGameState(gameState, updatedPrestigeData);
  } else {
    // Validate childId for child prestige path
    if (!childId) {
      throw new Error('childId is required when choosing child prestige path');
    }
    const children = gameState.family?.children || [];
    if (!children.find(c => c.id === childId)) {
      throw new Error(
        `Child with ID "${childId}" not found in family. ` +
        `Available children: ${children.map(c => c.id).join(', ') || 'none'}`
      );
    }
    newGameState = createChildGameState(gameState, updatedPrestigeData, childId);
  }

  // Add gems to the new game state if any were earned
  if (gemsToAward > 0) {
    newGameState.stats.gems = (newGameState.stats.gems || 0) + gemsToAward;
  }

  // --- Award prestige achievements (idempotent) ------------------------------
  // Evaluate against a MERGED view of the life that just ended plus the freshly
  // updated prestige accumulators:
  //   • old life (gameState): stats / loans / relationships / educations - lets
  //     the "prestige with 100 stats / zero debt / all educations / 20+
  //     relationships" conditions read the ending life (post-reset stats would
  //     be wrong).
  //   • new prestige data + previousLives (newGameState): incremented
  //     totalPrestiges, preserved unlockedBonuses, and the just-appended life
  //     with weeksLivedAtEnd/netWorth - lets the count / speed / net-worth
  //     conditions read the accumulators.
  // The claimed store (carried into updatedPrestigeData) makes each award
  // one-time and gives existing veterans a one-shot retroactive catch-up on
  // their next prestige.
  const updatedPrestige = newGameState.prestige;
  if (updatedPrestige) {
    const evalState: GameState = {
      ...gameState,
      prestige: updatedPrestige,
      previousLives: newGameState.previousLives,
    };
    const { newlyAwarded, pointsAwarded } = collectNewlyEarnedPrestigeAchievements(evalState);
    if (newlyAwarded.length > 0) {
      const alreadyClaimed = updatedPrestige.claimedPrestigeAchievements ?? [];
      newGameState.prestige = {
        ...updatedPrestige,
        prestigePoints: updatedPrestige.prestigePoints + pointsAwarded,
        claimedPrestigeAchievements: [
          ...alreadyClaimed,
          ...newlyAwarded.map(a => a.id),
        ],
      };
    }
  }

  return newGameState;
}

/** A deep copy of the outgoing life's Mindset, or `fallback` when it has none. */
function copyMindset(
  mindset: GameState['mindset'],
  fallback: GameState['mindset'],
): GameState['mindset'] {
  if (!mindset || typeof mindset !== 'object' || typeof mindset.activeTraitId !== 'string') return fallback;
  try {
    return JSON.parse(JSON.stringify(mindset)) as GameState['mindset'];
  } catch {
    return { ...mindset };
  }
}

/**
 * A fully independent copy of `initialGameState`.
 *
 * The old shape here spread the top level and hand-cloned only
 * `stats`/`date`/`settings`, so every OTHER nested default (`politics`,
 * `socialMedia`, `travel`, the arrays…) was the module singleton shared by
 * reference - the exact aliasing hazard `createTestGameState` documents. No
 * production write mutates those in place today, which is why it never bit;
 * a deep clone removes the trap instead of trusting that to stay true.
 * Same guarded pattern as `repairGameState` (utils/saveValidation.ts).
 */
function freshInitialState(): GameState {
  try {
    return typeof structuredClone === 'function'
      ? structuredClone(initialGameState)
      : (JSON.parse(JSON.stringify(initialGameState)) as GameState);
  } catch {
    return { ...initialGameState, stats: { ...initialGameState.stats }, date: { ...initialGameState.date }, settings: { ...initialGameState.settings } };
  }
}

/**
 * ANTI-EXPLOIT: loans tied to a carried family business cross the life
 * boundary with it. Without this, prestige is debt-shedding: borrow the maximum
 * against the company, prestige, keep the company and lose the debt - free
 * money every cycle. Both builders carry family businesses, so both call this;
 * the reset path used to carry the companies and start with empty `loans`,
 * which is exactly that move. Mutates `newState`.
 */
function carryFamilyBusinessLoans(
  oldState: GameState,
  newState: GameState,
  familyBusinessCompanyIds: readonly string[],
): void {
  if (!Array.isArray(oldState.loans) || oldState.loans.length === 0) return;
  // Business-type loans AND any loan tied to a carried family business.
  const transferredLoans = oldState.loans.filter(loan =>
    isCarriedFamilyBusinessLoan(loan, familyBusinessCompanyIds)
  );
  if (transferredLoans.length > 0) {
    newState.loans = [...(newState.loans || []), ...transferredLoans.map(loan => ({ ...loan }))];
  }
}

/**
 * ANTI-EXPLOIT (LATE-11): a carried family business keeps its stock listing.
 *
 * Both builders rebuild `hustleApp` from `initialGameState`, so a carried
 * company arrived with no overlay, the first Hustle action minted a PRIVATE
 * default one, and `ipoListedCompanyIds` (per life, v56) was empty - so the
 * same company could be floated again every life, and its owner was silently
 * restored to 100% of a company that was 60% public (`companyOwnerShare`).
 * A listed carried company now arrives public, with the kept share, and is
 * recorded as already floated this life. The earnings clock is re-based on
 * the new life's counter (`weeksLived` is per life). Mutates `newState`.
 */
function carryFamilyBusinessListings(
  oldState: GameState,
  newState: GameState,
  familyBusinessCompanyIds: readonly string[],
): void {
  const weeksLived = newState.weeksLived ?? 0;
  const listed: string[] = [];
  const overlays = { ...(newState.hustleApp?.companies ?? {}) };
  for (const id of familyBusinessCompanyIds) {
    const oldIpo = oldState.hustleApp?.companies?.[id]?.ipo;
    const wasListed = oldIpo?.status === 'public' || (oldState.ipoListedCompanyIds ?? []).includes(id);
    if (!wasListed) continue;
    listed.push(id);
    if (oldIpo?.status === 'public') {
      overlays[id] = {
        ...createDefaultCompanyOverlay(id, weeksLived),
        ipo: {
          ...oldIpo,
          recentEarnings: [],
          listedWeek: weeksLived,
          lastEarningsWeek: weeksLived,
        },
      };
    }
  }
  if (listed.length === 0) return;
  newState.ipoListedCompanyIds = Array.from(new Set([...(newState.ipoListedCompanyIds ?? []), ...listed]));
  if (newState.hustleApp) {
    newState.hustleApp = { ...newState.hustleApp, companies: overlays };
  }
}

/**
 * Create new game state for reset path (age 18, fresh start)
 */
function createResetGameState(
  oldState: GameState,
  prestigeData: PrestigeData
): GameState {
  const newState: GameState = freshInitialState();

  // A purchase belongs to the PLAYER, not the character. `settings` above comes
  // from initialGameState, so without this every purchased entitlement flag -
  // Remove Ads, lifetime premium, the nine gem-bought gold upgrades, unspent
  // youth pills - was erased by prestige AND by the ungated death -> heir flow.
  // Carrying the DeepLife+ claim stamps also closes the printer that let a
  // player re-mint the 500-gem welcome bonus once per prestige.
  // 2026-07-30 audit MON-1/2/3, ECON-R1-01/02.
  carryAccountLevelEntitlements(oldState, newState);

  // Preserve prestige data
  newState.prestige = prestigeData;
  newState.prestigeAvailable = false; // Reset availability

  // Preserve gems
  newState.stats.gems = oldState.stats.gems;

  // Preserve achievements
  newState.achievements = JSON.parse(JSON.stringify(oldState.achievements || []));

  // Preserve progress
  newState.progress = JSON.parse(JSON.stringify(oldState.progress || { achievements: [] }));

  // SOC-4: keep the Mindset. It is picked once at onboarding and there is no
  // in-game way to pick it again, so dropping it here left every Mindset seam
  // neutral for the whole next life. The reset path is the same character; the
  // heir path inherits it, exactly as the death screen's heir flow does
  // (CLAUDE.md §4.9).
  newState.mindset = copyMindset(oldState.mindset, newState.mindset);

  // Preserve lineage data
  // NOTE: Generation is NOT incremented on prestige reset - only when continuing as child
  // This allows players to prestige multiple times without increasing generation
  newState.generationNumber = oldState.generationNumber || 1; // Keep same generation on prestige reset
  // A reset is a NEW LIFE, so it gets a new lineage id. The id is only ever read
  // as the per-life salt (`lifeSalt`, utils/seededRoll.ts) and as the id of an
  // EMPTY family tree below - the preserved tree JSON keeps its own. Carrying
  // the old id over with the same generation replayed every seeded roll of the
  // previous reset life: the same illnesses, the same market, the same
  // cliffhangers, on the same weeks. Program 8.
  newState.lineageId = mintId('life');
  newState.ancestors = [...(oldState.ancestors || [])];

  /**
   * C-11: legacy points and purchases are lineage data, so they survive a
   * prestige RESET too - otherwise prestiging would silently destroy them, the
   * same class of bug as the entitlement wipe above (MON-1/2/3).
   *
   * The heir STARTING BONUSES are deliberately NOT applied here. Every upgrade
   * is worded "Your heir starts with…", and a reset is the same character
   * starting over, not a new generation. The purchase is not wasted - it is
   * permanent and applies to every future heir.
   *
   * `Array.isArray`, not `|| []`: spreading a corrupt non-array value (an
   * object from a hand-edited save) throws, and a throw here aborts the reset.
   */
  newState.legacyPoints = oldState.legacyPoints || 0;
  newState.legacyUpgrades = Array.isArray(oldState.legacyUpgrades) ? [...oldState.legacyUpgrades] : [];

  // Family businesses are LINEAGE assets and must survive the reset path too.
  // The heir path has carried them (with a generationsHeld increment) since the
  // "Preserve family businesses on prestige" fix, but this path silently
  // dropped them - so the same player lost their family business, and with it
  // the entire legacy_business income bonus (which pays per generationsHeld),
  // simply by choosing "start fresh" instead of "continue as heir".
  // generationsHeld is NOT incremented here: a reset is the same character
  // starting over, not a new generation (matching generationNumber above).
  if (oldState.familyBusinesses && oldState.familyBusinesses.length > 0) {
    newState.familyBusinesses = oldState.familyBusinesses.map(fb => ({ ...fb }));
    const carriedIds = oldState.familyBusinesses.map(fb => fb.companyId);
    const carriedCompanies = (oldState.companies || []).filter(c => carriedIds.includes(c.id));
    if (carriedCompanies.length > 0) {
      newState.companies = [
        ...(newState.companies || []),
        ...carriedCompanies.map(inheritedCompany),
      ];
    }
    // The debt goes with the business - same rule, same helper as the heir path.
    carryFamilyBusinessLoans(oldState, newState, carriedIds);
    carryFamilyBusinessListings(oldState, newState, carriedIds);
  }

  // Legacy Pass is SEASONAL (account-level), not per-life - preserve it across
  // prestige so a reset doesn't wipe the player's battle-pass progress.
  if (oldState.legacyPass) {
    newState.legacyPass = {
      ...oldState.legacyPass,
      claimedFreeTiers: [...(oldState.legacyPass.claimedFreeTiers || [])],
      claimedPremiumTiers: [...(oldState.legacyPass.claimedPremiumTiers || [])],
      ownedCosmetics: [...(oldState.legacyPass.ownedCosmetics || [])],
    };
  }
  
  // BUG FIX: Properly preserve family tree data to prevent reverting to default
  if (oldState.familyTreeData) {
    try {
      // Deep clone family tree data to ensure it's preserved
      newState.familyTreeData = JSON.parse(JSON.stringify(oldState.familyTreeData));
    } catch (error) {
      // If parsing fails, try to preserve as-is
      newState.familyTreeData = oldState.familyTreeData;
    }
  } else {
    // Initialize empty family tree if none exists
    const familyTree = new FamilyTree(newState.lineageId);
    newState.familyTreeData = familyTree.toJSON();
  }

  // Preserve memories
  newState.memories = [...(oldState.memories || [])];

  // Preserve previous lives AND append the life that just ended. This was
  // copy-only before, so previousLives stayed permanently empty and the whole
  // Legacy Timeline UI, the IdentityCard generations counter, and the
  // secret_full_circle event never populated. The record itself is built by
  // the ONE shared builder (lib/legacy/lifeRecord.ts) so this path and the
  // heir path below cannot drift - and so the life-quality score, ribbon,
  // career history and family facts the death screen computes stop being
  // discarded at the only moment they can still be captured. Capped at
  // MAX_PREVIOUS_LIVES inside the shared append.
  newState.previousLives = appendLifeRecord(oldState.previousLives, buildLifeRecord(oldState));

  // Preserve ribbon collection across prestiges
  newState.ribbonCollection = oldState.ribbonCollection;

  // Preserve discovered secrets across prestiges
  newState.discoveredSecrets = oldState.discoveredSecrets;

  // BUG FIX: Calculate and set legacy bonuses for lineage display
  // Legacy bonuses should be calculated from previous life's net worth and achievements
  // This ensures the "Inherited Bonuses" section shows correct values
  const previousNetWorth = netWorth(oldState);
  const completedAchievements = getEarnedAchievementCount(oldState);
  
  const incomeMultiplier = 1 + Math.min(Math.max(previousNetWorth, 0), 10_000_000) / 10_000_000 / 10; // up to +10%
  const learningMultiplier = 1 + Math.min(completedAchievements, 20) / 200; // up to +10%
  const reputationBonus = Math.min(Math.floor((oldState.stats?.reputation || 0) / 10), 20);
  
  newState.legacyBonuses = capLegacyBonuses({
    incomeMultiplier,
    learningMultiplier,
    reputationBonus,
  });

  // Preserve character name and profile when resetting (keep same character)
  if (oldState.userProfile) {
    newState.userProfile = {
      ...newState.userProfile,
      name: oldState.userProfile.name || newState.userProfile.name,
      firstName: oldState.userProfile.firstName || newState.userProfile.firstName,
      lastName: oldState.userProfile.lastName || newState.userProfile.lastName,
      sex: oldState.userProfile.sex || oldState.userProfile.gender || newState.userProfile.sex,
      gender: oldState.userProfile.gender || oldState.userProfile.sex || newState.userProfile.gender,
      sexuality: oldState.userProfile.sexuality || newState.userProfile.sexuality,
      seekingGender: oldState.userProfile.seekingGender || newState.userProfile.seekingGender,
    };
  }

  // Preserve the chosen Life Ambition - the prestige RESET keeps the SAME
  // character, so their aspiration carries over. Milestones + reward-claimed
  // are already reset via initialGameState, so it's a fresh run of the same
  // ambition. Without this, ambitionId was wiped and the feature went
  // permanently dark after the first prestige (there is no in-game re-picker).
  // The child/heir path deliberately does NOT copy it (the heir never chose one).
  if (oldState.ambitionId) {
    newState.ambitionId = oldState.ambitionId;
  }

  // BUG FIX: Preserve scenarioId to prevent "unknown" scenario title
  if (oldState.scenarioId) {
    newState.scenarioId = oldState.scenarioId;
  }
  
  // CRITICAL FIX: Preserve challengeScenarioId for challenge completion tracking
  if (oldState.challengeScenarioId) {
    newState.challengeScenarioId = oldState.challengeScenarioId;
  }

  // BUG FIX: Continue year progression instead of resetting to 2025.
  // `date.year` is the CURRENT calendar year - the weekly tick has already
  // advanced it through every year of the old life - so the new life simply
  // starts the next January. (SOC-2: this used to add the years lived again,
  // so a reset at 60 in 2067 jumped to 2110, compounding on every reset.)
  const previousYear = oldState.date?.year || 2025;
  const newYear = previousYear + 1;

  // Apply starting bonuses (will be handled by bonus application system)
  // For now, just set age to 18
  newState.date = {
    year: newYear,
    month: 'January',
    week: 1,
    age: 18,
  };
  // A fresh 18-year-old starts the counter at 0, which `initialGameState`
  // already gives - stamped explicitly so the baseline is stated rather than
  // inherited, and so this path reads the same as the heir one below.
  newState.weeksLived = computeWeeksLived(18);
  newState.lifeStartWeek = newState.weeksLived;
  // The event-spacing marker starts at the same baseline. `initialGameState`
  // has none, and the engine falls back to 0, so an heir starting at 20 read as
  // 104 weeks without an event and got a forced pity event on the first tick.
  newState.lastEventWeeksLived = newState.weeksLived;

  // BUG FIX: Apply starting bonuses and unlock bonuses after creating new state
  const unlockedBonuses = prestigeData.unlockedBonuses || [];
  let finalState = applyStartingBonuses(newState, unlockedBonuses);
  finalState = applyUnlockBonuses(finalState, unlockedBonuses);
  
  // Apply legacy bonuses (from previous generations).
  // `legacy_wealth` pays a share of the ESTATE, not raw net worth: family
  // businesses, their loans and vaulted items are carried in kind and must not
  // also be paid in cash (SOC-3, the LATE-3 rule in lib/legacy/inheritance.ts).
  finalState = applyLegacyBonuses(finalState, unlockedBonuses, estateValue(oldState), oldState);

  // LAST. Carries the lineage state both paths share (Legacy Contract claims,
  // the Dynasty), settles the Trials this life was lived under and starts the
  // ones sworn for the next. It runs after every bonus above on purpose: a
  // Trial's handicap is a floor on the new life, and a starting bonus applied
  // afterwards would quietly undo it.
  return applyDynastyTransition(oldState, finalState);
}

/** Bond an heir starts with toward the family carried in (the seeded parents' value). */
const HEIR_FAMILY_BOND = 50;
/** Nobody older than this is carried into the heir's life as a living relative. */
const HEIR_FAMILY_MAX_AGE = 100;

/**
 * The family an heir is born into (SOC-6, jury D4).
 *
 * The heir used to start with no relationships at all: every type was dropped,
 * so the surviving parent and every sibling vanished - while the comment above
 * the drop said they were kept, and Chapter 2's "call your mother", Contacts
 * and the support wire all started from nothing.
 *
 * - The heir's other parent becomes their `parent`: the spouse or partner
 *   the heir was born to (`findHeirCoParent`, LATE-6 / SOC-6b), not simply
 *   whoever the deceased was married to at the end.
 * - The other children become `friend` records (there is no sibling type, and
 *   adding one would be a schema change). Minors are skipped: a `friend` can
 *   be asked for money and invited out, which is wrong for a child, and
 *   inventing a coming-of-age for them is state nobody chose.
 * - With no surviving co-parent, the seeded parent from `initialGameState` that
 *   is NOT the deceased's gender stands in, so the dead parent is not
 *   resurrected as "Mom"/"Dad".
 *
 * Every record is BUILT, not copied: fresh ids (never the heir's, the
 * spouse's or a child's own), ages moved forward by the years the handover
 * spans, a fresh bond, and none of the old record's dating, pregnancy or
 * money-request bookkeeping. Pure and deterministic - no roll, no clock.
 */
export function buildHeirFamily(
  oldState: GameState,
  heir: ChildInfo,
  yearsPassed: number,
  heirAge: number,
): Relationship[] {
  const gen = (oldState.generationNumber || 1) + 1;
  const years = Number.isFinite(yearsPassed) ? Math.max(0, Math.floor(yearsPassed)) : 0;
  const validAge = (age: unknown): age is number => typeof age === 'number' && Number.isFinite(age) && age >= 0;
  const family: Relationship[] = [];

  const coParent = findHeirCoParent(oldState, heir);
  const coParentAge = coParent && validAge(coParent.age) ? Math.floor(coParent.age) + years : undefined;
  const coParentSurvives =
    !!coParent && typeof coParent.name === 'string' && coParent.name.length > 0 &&
    coParentAge !== undefined && coParentAge <= HEIR_FAMILY_MAX_AGE;

  if (coParent && coParentSurvives) {
    family.push({
      id: `heir-g${gen}-parent-${coParent.id}`,
      name: coParent.name,
      type: 'parent',
      relationshipScore: HEIR_FAMILY_BOND,
      personality: coParent.personality || 'caring',
      gender: coParent.gender === 'female' ? 'female' : 'male',
      age: coParentAge,
      ...(coParent.profilePicture ? { profilePicture: coParent.profilePicture } : {}),
    });
  } else {
    const deceasedGender = oldState.userProfile?.gender || oldState.userProfile?.sex;
    for (const seed of initialGameState.relationships || []) {
      if (seed.type !== 'parent' || seed.gender === deceasedGender) continue;
      family.push({
        ...seed,
        id: `heir-g${gen}-${seed.id}`,
        relationshipScore: HEIR_FAMILY_BOND,
        // The seeds are written for an 18-year-old; keep the same gap.
        age: heirAge + Math.max(0, seed.age - ADULTHOOD_AGE),
      });
    }
  }

  for (const sibling of oldState.family?.children || []) {
    if (!sibling || sibling.id === heir.id) continue;
    if (typeof sibling.name !== 'string' || sibling.name.length === 0 || !validAge(sibling.age)) continue;
    const age = Math.floor(sibling.age) + years;
    if (age < ADULTHOOD_AGE || age > HEIR_FAMILY_MAX_AGE) continue;
    family.push({
      id: `heir-g${gen}-sibling-${sibling.id}`,
      name: sibling.name,
      type: 'friend',
      relationshipScore: HEIR_FAMILY_BOND,
      personality: sibling.personality || 'friendly',
      gender: sibling.gender === 'female' ? 'female' : 'male',
      age,
      ...(sibling.profilePicture ? { profilePicture: sibling.profilePicture } : {}),
    });
  }

  return family;
}

/**
 * Continue as child without prestiging (only increment generation)
 * Used when continuing legacy from death popup
 */
export function continueAsChild(
  gameState: GameState,
  childId: string
): GameState {
  const children = gameState.family?.children || [];
  let selectedChild = children.find(c => c.id === childId);

  if (!selectedChild) {
    throw new Error(`Child ${childId} not found`);
  }

  // Simulate child to age 18 if they're younger
  if ((selectedChild.age || 0) < ADULTHOOD_AGE) {
    selectedChild = simulateChildToAge(selectedChild, gameState, ADULTHOOD_AGE);
  } else {
    // SOC-1: an adult child who came of age during the parent's life gets the
    // same coming-of-age education/career a minor heir is simulated into.
    selectedChild = settleAdultOutcome(selectedChild, gameState);
  }

  // Preserve prestige data WITHOUT incrementing it - no points, no prestige
  // count, no new record. But the LIFETIME ledger must still absorb the life
  // that just ended: `lifetimeStats` previously updated only inside
  // `executePrestige`, so a dynasty played through deaths (never prestiging)
  // accrued NOTHING toward the weeks/peak-net-worth Legacy Contracts and
  // `maxNetWorth` under-reported forever (2026-08-25 retention audit). The
  // two paths are disjoint - a life ends through exactly one of them - so
  // accumulating here cannot double-count.
  const basePrestige = gameState.prestige || defaultPrestigeData;
  const prestigeData: PrestigeData = {
    ...basePrestige,
    lifetimeStats: calculateLifetimeStats(gameState, basePrestige.lifetimeStats),
    // Save v60 (SOC-5): the heir's life starts with an empty `completedChapters`
    // while the gems carry, so the ledger absorbs the chapters this life paid.
    paidRewardIds: paidRewardIdsOf(gameState),
  };

  // Create new state using createChildGameState but with preserved prestige
  return createChildGameState(gameState, prestigeData, childId);
}

/**
 * Create new game state for child path (continue as child)
 */
function createChildGameState(
  oldState: GameState,
  prestigeData: PrestigeData,
  childId?: string
): GameState {
  const children = oldState.family?.children || [];
  let selectedChild = childId 
    ? children.find(c => c.id === childId)
    : children[0];

  if (!selectedChild) {
    // Fallback to reset if no child found
    return createResetGameState(oldState, prestigeData);
  }

  // SOC-5: the heir's genes - stamped at birth or on the first aging pass, or
  // rolled here from the same inputs for a child the tick never reached. They
  // become the new life's `activeTraits`, scale its starting stats below, and
  // are carried on the heir's record so the heir's own children inherit them.
  const heirGenes = Array.isArray(selectedChild.geneticTraits)
    ? geneticTraitsOf(selectedChild.geneticTraits)
    : rollChildGenes(oldState, String(selectedChild.id));
  selectedChild = { ...selectedChild, geneticTraits: heirGenes };

  // SOC-10: the heir's age when the parent's life ENDED, captured before the
  // simulation below ages them to 18. Reading it afterwards made every minor
  // heir look 18 already, so no years passed and the family tree recorded them
  // as born up to 18 years late (a newborn heir "born" when the parent was 4).
  const ageAtHandover =
    typeof selectedChild.age === 'number' && Number.isFinite(selectedChild.age)
      ? Math.max(0, Math.floor(selectedChild.age))
      : ADULTHOOD_AGE;

  // Simulate child to age 18 if they're younger
  if ((selectedChild.age || 0) < ADULTHOOD_AGE) {
    selectedChild = simulateChildToAge(selectedChild, oldState, ADULTHOOD_AGE);
  } else {
    selectedChild = settleAdultOutcome(selectedChild, oldState);
  }

  // Start with a fully independent copy - see `freshInitialState` above.
  const newState: GameState = freshInitialState();

  // A purchase belongs to the PLAYER, not the character. `settings` above comes
  // from initialGameState, so without this every purchased entitlement flag -
  // Remove Ads, lifetime premium, the nine gem-bought gold upgrades, unspent
  // youth pills - was erased by prestige AND by the ungated death -> heir flow.
  // Carrying the DeepLife+ claim stamps also closes the printer that let a
  // player re-mint the 500-gem welcome bonus once per prestige.
  // 2026-07-30 audit MON-1/2/3, ECON-R1-01/02.
  carryAccountLevelEntitlements(oldState, newState);

  // Preserve prestige data
  newState.prestige = prestigeData;
  newState.prestigeAvailable = false;

  // Preserve gems
  newState.stats.gems = oldState.stats.gems;

  // Preserve achievements
  newState.achievements = JSON.parse(JSON.stringify(oldState.achievements || []));

  // Preserve progress
  newState.progress = JSON.parse(JSON.stringify(oldState.progress || { achievements: [] }));

  // SOC-4: keep the Mindset. It is picked once at onboarding and there is no
  // in-game way to pick it again, so dropping it here left every Mindset seam
  // neutral for the whole next life. The reset path is the same character; the
  // heir path inherits it, exactly as the death screen's heir flow does
  // (CLAUDE.md §4.9).
  newState.mindset = copyMindset(oldState.mindset, newState.mindset);

  // Preserve lineage data
  newState.generationNumber = (oldState.generationNumber || 1) + 1; // Increment generation for child
  newState.lineageId = oldState.lineageId || 'initial-lineage';
  newState.ancestors = [...(oldState.ancestors || [])];

  /**
   * C-11: Legacy Points and what they bought are LINEAGE data, not character
   * data, so both carry. `legacyPoints` is the lifetime total earned and
   * `legacyUpgrades` the ids bought; the spendable balance is the difference,
   * so carrying both means the heir keeps accumulating rather than starting
   * from zero with their parent's purchases already deducted.
   *
   * Bounded by construction: the upgrades are once-per-id unlocks from a fixed
   * catalogue, so no amount of accumulation makes generation N strictly
   * stronger than generation N-1 forever. Compounding power is prestige's job.
   */
  newState.legacyPoints = oldState.legacyPoints || 0;
  newState.legacyUpgrades = Array.isArray(oldState.legacyUpgrades) ? [...oldState.legacyUpgrades] : [];
  // What they BOUGHT is applied much further down, after the inheritance and
  // the heir's rolled stats are merged in - see `applyHeirStartingBonuses`.

  // Legacy Pass is SEASONAL (account-level) - carry it to the heir too.
  if (oldState.legacyPass) {
    newState.legacyPass = {
      ...oldState.legacyPass,
      claimedFreeTiers: [...(oldState.legacyPass.claimedFreeTiers || [])],
      claimedPremiumTiers: [...(oldState.legacyPass.claimedPremiumTiers || [])],
      ownedCosmetics: [...(oldState.legacyPass.ownedCosmetics || [])],
    };
  }

  // BUG FIX: Preserve scenarioId to prevent "unknown" scenario title
  if (oldState.scenarioId) {
    newState.scenarioId = oldState.scenarioId;
  }
  
  // CRITICAL FIX: Preserve challengeScenarioId for challenge completion tracking
  if (oldState.challengeScenarioId) {
    newState.challengeScenarioId = oldState.challengeScenarioId;
  }
  
  // Add prestiged character to family tree
  const currentNetWorth = netWorth(oldState);
  const currentAge = Math.floor(oldState.date?.age || 18);
  const currentYear = oldState.date?.year || 2025;
  const birthYear = currentYear - currentAge;
  
  // Initialize or get existing family tree
  let familyTree: FamilyTree;
  if (oldState.familyTreeData) {
    familyTree = FamilyTree.fromJSON(oldState.familyTreeData);
  } else {
    familyTree = new FamilyTree(newState.lineageId);
  }
  
  // Create FamilyMemberNode for the prestiged character
  //
  // An heir is ALREADY in the tree: the previous transition added them as a
  // living child node (no `deathYear`, `parents` pointing at their parent). That
  // node is this character, so it is completed in place rather than duplicated.
  //
  // Otherwise (the founder, or a tree from before this fix) a node is minted,
  // deterministic in the LIFE, not the wall clock (Program 14), and unique per
  // GENERATION. It used to be keyed on `prestige.totalPrestiges`, which the
  // death -> heir flow (`continueAsChild`) never increments - so the second
  // succession reused the first one's id, `addMember` overwrote the
  // grandparent with the parent, and the parent's own child node ended up
  // pointing at itself as its parent (LATE-4).
  const currentGeneration = oldState.generationNumber || 1;
  const existingSelf = Object.values(familyTree.members).find(
    (m) =>
      !!m &&
      m.generation === currentGeneration &&
      m.deathYear === undefined &&
      m.finalStats === undefined &&
      // A reset prestige keeps the generation and the tree but starts a
      // DIFFERENT person, so the living node must also be this character.
      m.firstName === (oldState.userProfile?.firstName || 'Player') &&
      m.lastName === (oldState.userProfile?.lastName || 'Unknown'),
  );
  const prestigedCharacterId =
    existingSelf?.id ?? `prestige_${oldState.lineageId ?? 'unknown'}_g${currentGeneration}`;
  const prestigedCharacter: FamilyMemberNode = {
    id: prestigedCharacterId,
    firstName: oldState.userProfile?.firstName || 'Player',
    lastName: oldState.userProfile?.lastName || 'Unknown',
    generation: oldState.generationNumber || 1,
    birthYear: birthYear,
    deathYear: currentYear, // Prestige year becomes "death" year
    parents: existingSelf?.parents ? [...existingSelf.parents] : [],
    children: oldState.family?.children?.map(c => c.id) || [],
    spouse: oldState.family?.spouse?.id,
    traits: oldState.activeTraits || [],
    finalStats: {
      money: oldState.stats.money,
      health: oldState.stats.health,
      happiness: oldState.stats.happiness,
      energy: oldState.stats.energy,
      fitness: oldState.stats.fitness,
      reputation: oldState.stats.reputation,
    },
    occupation: (() => {
      if (!oldState.currentJob) return 'Unknown';
      const career = oldState.careers?.find(c => c.id === oldState.currentJob);
      if (career && career.levels && career.levels.length > 0) {
        // career.level is 0-indexed everywhere else (salary reads levels[level]
        // directly). The old `level - 1` mislabeled every promoted career one
        // rung low in the family tree. Clamp into bounds.
        const currentLevel = career.levels[Math.min(Math.max(0, career.level), career.levels.length - 1)] || career.levels[0];
        return currentLevel.name || 'Unknown';
      }
      return 'Unknown';
    })(),
    netWorth: currentNetWorth,
    causeOfDeath: 'Prestige',
    // Live store - the dead flag made every obituary and legacy summary list
    // no achievements at all. GP-3.
    achievements: [...(oldState.claimedProgressAchievements || [])],
    gender: (oldState.userProfile?.gender || oldState.userProfile?.sex || 'male') as 'male' | 'female',
    avatarSeed: `${oldState.userProfile?.firstName}_${oldState.userProfile?.lastName}_${birthYear}`,
  };
  
  // Add parent to family tree
  familyTree.addMember(prestigedCharacter);
  
  // CRITICAL: Create child node in family tree with proper parent relationship
  const childAge = Math.max(ADULTHOOD_AGE, Math.floor(selectedChild.age || ADULTHOOD_AGE));
  // Born when they were really born - from the age at the handover, not the
  // simulated one (SOC-10).
  const childBirthYear = currentYear - ageAtHandover;
  const childNodeId = selectedChild.id;
  
  const childNode: FamilyMemberNode = {
    id: childNodeId,
    firstName: selectedChild.name.split(' ')[0] || selectedChild.name,
    lastName: oldState.userProfile?.lastName || 'Unknown',
    generation: (oldState.generationNumber || 1) + 1,
    birthYear: childBirthYear,
    parents: [prestigedCharacterId], // Link to parent
    children: [],
    spouse: undefined,
    // The heir's own genes - never the parent's scenario traits (`fit`, `tough`).
    traits: [...heirGenes],
    finalStats: undefined, // Will be set when this child dies/prestiges
    occupation: selectedChild.careerPath || (selectedChild.educationLevel === 'university' ? 'Student' : 'Unknown'),
    netWorth: selectedChild.savings || 0,
    achievements: [],
    gender: (selectedChild.gender || 'male') as 'male' | 'female',
    avatarSeed: `${selectedChild.name}_${childBirthYear}`,
  };
  
  // Add child to family tree
  familyTree.addMember(childNode);
  
  // Update parent's children array to include this child
  const updatedParent = familyTree.getMember(prestigedCharacterId);
  if (updatedParent && !updatedParent.children.includes(childNodeId)) {
    updatedParent.children.push(childNodeId);
    familyTree.addMember(updatedParent);
  }
  
  // Update family tree data
  newState.familyTreeData = familyTree.toJSON();

  // Preserve memories and add child-specific memories
  const childMemories = generateChildMemories(selectedChild, oldState, newState.generationNumber);
  newState.memories = [...(oldState.memories || []), ...childMemories];

  // Preserve previous lives AND append the life that just ended (heir path),
  // so the Legacy Timeline and generations counter populate across generations.
  // Same shared builder and same capped append as the reset path.
  newState.previousLives = appendLifeRecord(oldState.previousLives, buildLifeRecord(oldState));

  // Preserve ribbon collection and discovered secrets across legacy transitions
  newState.ribbonCollection = oldState.ribbonCollection;
  newState.discoveredSecrets = oldState.discoveredSecrets;

  // Set character to child (age already calculated above)
  newState.userProfile = {
    ...newState.userProfile,
    firstName: selectedChild.name.split(' ')[0] || selectedChild.name,
    lastName: oldState.userProfile?.lastName || newState.userProfile.lastName,
    name: selectedChild.name,
    sex: selectedChild.gender || oldState.userProfile?.sex || 'male',
    gender: selectedChild.gender || oldState.userProfile?.gender || 'male',
  };

  // BUG FIX: Continue year progression instead of resetting to 2025.
  // The heir takes over in the year they reach `childAge`: the same year for an
  // adult heir, and the years the simulation lived through for a minor one
  // (SOC-10 - this used to resolve to `currentYear` for every heir).
  const newYear = Math.max(currentYear, childBirthYear + childAge);

  // Set age
  newState.date = {
    year: newYear,
    month: 'January',
    week: 1,
    age: childAge,
  };

  // `weeksLived` must agree with that age. `newState` is spread from
  // `initialGameState`, whose `weeksLived` is 0, so an heir who takes over at
  // 20 carried `age: 20` with `weeksLived: 0` - a combination
  // `aiIntegrityChecks` already flags ("weeks lived inconsistent with age"),
  // and one that would make every age-derived read disagree with the counter
  // for the whole of that life.
  //
  // `lifeStartWeek` is stamped to the same value so "weeks into THIS life"
  // starts at 0 for the heir, exactly as it does for a new character (v43).
  newState.weeksLived = computeWeeksLived(childAge);
  newState.lifeStartWeek = newState.weeksLived;
  // The event-spacing marker starts at the same baseline. `initialGameState`
  // has none, and the engine falls back to 0, so an heir starting at 20 read as
  // 104 weeks without an event and got a forced pity event on the first tick.
  newState.lastEventWeeksLived = newState.weeksLived;

  // Calculate inheritance using computeInheritance for proper calculation
  // This includes heirloom bonuses and proper net worth calculation
  const inheritanceSummary = computeInheritance(oldState);
  
  // inheritanceSummary.totalNetWorth is the ESTATE (`estateValue`): the
  // canonical net worth of everything that does not pass down in kind - so
  // stocks, crypto and vehicles count, and family businesses (carried as live
  // companies below) are not paid a second time in cash.
  const parentNetWorth = inheritanceSummary.totalNetWorth;
  
  // Calculate child-specific inheritance with education/career bonuses
  // This gives 10% of net worth (with bonuses for educated children)
  const childInheritance = calculateChildInheritance(parentNetWorth, selectedChild);
  
  // Add child's personal savings to inheritance.
  // EDGE-3: never below zero. An insolvent estate (debts over assets) made
  // `childInheritance` negative, and the heir opened the new life with negative
  // cash - breaking the `stats.money >= 0` invariant the arrears system is
  // built on. The loans themselves stay behind with the estate (the new life
  // starts with none but the family-business ones), so the heir inherits $0,
  // not the debt.
  const totalInheritance = Math.max(0, childInheritance) + Math.max(0, selectedChild.savings || 0);
  
  // Use inheritance summary's legacy bonuses (includes heirloom bonuses)
  newState.legacyBonuses = inheritanceSummary.legacyBonuses;
  
  // Update dynasty stats if available
  if (inheritanceSummary.updatedDynastyStats) {
    newState.dynastyStats = inheritanceSummary.updatedDynastyStats;
  }

  // Add new heirlooms if generated
  if (inheritanceSummary.newHeirloom && newState.dynastyStats) {
    newState.dynastyStats.heirlooms = inheritanceSummary.updatedHeirlooms;
  }

  // v13 Pulse: hatch the new life with a follower head start derived from
  // dynasty's accumulated peak followers. Formula: floor(carry × 0.001).
  // 1M lifetime peak across generations → ~1,000 starter followers next life.
  const carry = newState.dynastyStats?.pulseLifetimeFollowersCarry ?? 0;
  const starterFollowers = Math.floor(carry * 0.001);
  if (starterFollowers > 0 && newState.socialMedia) {
    newState.socialMedia = {
      ...newState.socialMedia,
      followers: (newState.socialMedia.followers || 0) + starterFollowers,
    };
  }
  
  // CRITICAL FIX: Set money to inheritance amount
  // This ensures the child receives the calculated inheritance
  newState.stats.money = totalInheritance;

  // The heir starts unmarried (the deceased's partner is not theirs), but keeps
  // any children they already had (LATE-5): births recorded during the parent's
  // life as `grandchildren` on the heir's record become the heir's own.
  const heirChildren = buildHeirChildren(
    oldState,
    selectedChild,
    newYear - currentYear,
    newState.weeksLived,
    newState.generationNumber,
  );
  newState.family = {
    spouse: undefined,
    children: heirChildren.children,
  };
  // SOC-5: the genes the heir was born with. A fresh life's `activeTraits` is
  // empty (`freshInitialState`), so this holds genetic ids only; scenario
  // traits are a founder's, picked at onboarding.
  newState.activeTraits = [...heirGenes];

  // The deceased's own relationship RECORDS (spouse/partner/friend/parent/ex)
  // must NOT carry over - otherwise the heir starts already dating the
  // deceased's romantic partner, inherits stale-age "friends", keeps the wrong
  // parents, and a leaked pregnant partner produces a negative pregnancy
  // duration (stuck pregnant forever). What the heir gets instead is the family
  // they were born into, built fresh: the surviving parent and the adult
  // siblings (SOC-6, see `buildHeirFamily`).
  const DROP_FOR_HEIR = new Set(['spouse', 'partner', 'child', 'friend', 'parent', 'ex']);
  newState.relationships = [
    ...(oldState.relationships || []).filter(
      r => !DROP_FOR_HEIR.has(r.type) && r.id !== selectedChild.id
    ),
    ...buildHeirFamily(oldState, selectedChild, newYear - currentYear, childAge),
    ...heirChildren.relationships,
  ];
  // Born into, not met: none of them came through a relationship door, so they
  // are kept OUT of the met-record (v58). Absent would seed it from the list
  // above; an explicit empty record says "nobody met yet" for this life.
  newState.metRelationshipIds = [];

  // BUG FIX: Preserve family businesses on prestige
  // Family businesses should be inherited, not lost
  if (oldState.familyBusinesses && oldState.familyBusinesses.length > 0) {
    newState.familyBusinesses = oldState.familyBusinesses.map(fb => ({
      ...fb,
      generationsHeld: (fb.generationsHeld || 0) + 1,
    }));
    
    // Preserve companies that are family businesses
    const familyBusinessCompanyIds = oldState.familyBusinesses.map(fb => fb.companyId);
    const familyBusinessCompanies = (oldState.companies || []).filter(c => 
      familyBusinessCompanyIds.includes(c.id)
    );
    
    if (familyBusinessCompanies.length > 0) {
      // Merge with existing companies (avoid duplicates)
      const existingCompanyIds = new Set((newState.companies || []).map(c => c.id));
      const newCompanies = familyBusinessCompanies.filter(c => !existingCompanyIds.has(c.id)).map(inheritedCompany);
      newState.companies = [...(newState.companies || []), ...newCompanies];
    }

    carryFamilyBusinessLoans(oldState, newState, familyBusinessCompanyIds);
    carryFamilyBusinessListings(oldState, newState, familyBusinessCompanyIds);
  }

  // BUG FIX: Use calculateChildStats for proper stat calculation with percentages
  // This ensures stats are calculated properly and can be displayed with %
  // SOC-5: genes scale the rolled stats (clamped 0-100) BEFORE the Dynasty
  // Tree head start and any Trial, so a Trial's ceiling still lands last.
  const childStats = applyGeneticStartingStats(calculateChildStats(selectedChild, oldState, prestigeData), heirGenes);
  
  // Apply calculated child stats (includes parent influence, age bonus, prestige bonus)
  newState.stats = {
    ...newState.stats,
    ...childStats,
    money: totalInheritance, // Override money with inheritance
  };

  // C-11: the Dynasty Tree purchases, applied ONCE and only HERE - after the
  // two writes above that REPLACE money and the rolled stats. They used to be
  // applied near the top of this function, onto the fresh clone, and both
  // writes above then threw them away: a measured heir holding all 19 upgrades
  // ($111M of cash, +75 reputation, +40 health...) started identical to one
  // holding none (2026-10-17). Also after `weeksLived` is seeded from the
  // heir's age, which the timed buffs date their expiry from (§4.2).
  //
  // Before the prestige-point bonuses and the dynasty transition: a Trial
  // (Pauper's Vow, Frail Vessel) is a ceiling on the new life and must be
  // written last, or a bought head start would quietly undo it.
  const heirState = applyHeirStartingBonuses(newState, newState.legacyUpgrades);

  // BUG FIX: Apply starting bonuses and unlock bonuses after creating new state (child path)
  const unlockedBonuses = prestigeData.unlockedBonuses || [];
  let finalState = applyStartingBonuses(heirState, unlockedBonuses);
  finalState = applyUnlockBonuses(finalState, unlockedBonuses);
  
  // Apply legacy bonuses (from previous generations). The estate, not raw net
  // worth, for the same reason as the reset path (SOC-3).
  finalState = applyLegacyBonuses(finalState, unlockedBonuses, estateValue(oldState), oldState);

  // Same hook, same reason, as the reset path - so the death → heir flow
  // (`continueAsChild`, which lands here without going through
  // `executePrestige`) cannot skip a settlement the prestige path pays.
  return applyDynastyTransition(oldState, finalState);
}

