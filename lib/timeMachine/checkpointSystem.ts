/**
 * Time Machine / Checkpoint System
 *
 * Auto-saves checkpoints at key moments (every "year" of WEEKS_PER_YEAR weeks,
 * and right before death). Players can rewind to checkpoints for gems
 * with escalating cost. Cheaper than revive (15K gems) but loses more progress.
 *
 * Max 5 checkpoints to limit save size (~50-100KB each).
 */
import type { GameState } from '@/contexts/game/types';
import { logger } from '@/utils/logger';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { runMigrations } from '@/utils/saveMigrations';
import { repairGameState } from '@/utils/saveValidation';
import { carryAccountLevelEntitlements } from '@/lib/prestige/accountEntitlements';
import { LIFE_AMBITIONS } from '@/lib/ambitions/catalog';
import { YOUTH_PILL_AGE } from '@/lib/progress/youthPill';
import { truncateHistory } from '@/lib/history/ring';

/**
 * How many rewind targets a life keeps.
 *
 * Five, until the save was measured: each snapshot is most of a copy of the
 * game state, so five of them were 81% of a 914 KB file. Three is a 40% cut in
 * the single largest thing in the save.
 *
 * Three is also enough for the feature as priced. `getRewindCost` doubles per
 * use within a life — 500, 1,000, 2,000 — so a fourth and fifth target cost
 * 8,000 and 16,000 gems, more than reviving outright at `REVIVE_GEM_COST`.
 * They were targets almost nobody could reach the price of, kept at roughly
 * 100 KB each.
 */
export const MAX_CHECKPOINTS = 3;
export const BASE_REWIND_COST = 500;
export const COST_MULTIPLIER = 2;

/**
 * A checkpoint snapshot.
 *
 * - New checkpoints store the state slice as a plain object — when the parent
 *   GameState is JSON.stringify'd for save, the snapshot serializes natively
 *   without double-encoding the inner JSON (which adds ~30-50% size in escape
 *   sequences). MAX_CHECKPOINTS=5 in a ~100KB state previously meant ~150KB
 *   of redundant escapes inside every save.
 * - Legacy saves may contain `snapshot: string` (JSON-encoded). `rewindToCheckpoint`
 *   handles both transparently.
 */
export type CheckpointSnapshot = Partial<GameState> | string;

export interface Checkpoint {
  id: string;
  label: string;
  weeksLived: number;
  age: number;
  timestamp: number;
  snapshot: CheckpointSnapshot;
}

/**
 * Heavy, re-derivable collections dropped from checkpoint snapshots.
 *
 * A checkpoint is a full clone of the game state, and in a long game the bulk of
 * a snapshot is cosmetic history — the event log and the Pulse social feed with
 * its notification + comment caches. None of it is gameplay-critical (money,
 * stats, assets, relationships, career, education, inventory and progression
 * flags are all kept). On restore, `rewindToCheckpoint` runs the save-repair
 * pipeline, which re-defaults these fields, so dropping them from the frozen
 * snapshot is lossless for gameplay while removing most of its serialized size.
 *
 * ## Why `cryptoMarket` is on the list
 *
 * Measured, not guessed: at five years lived a snapshot is ~170 KB and
 * `cryptoMarket` is ~37 KB of it — 22%, second only to mail. Almost all of that
 * is `coinMarkets[*].priceHistory`, a 100-week chart series per coin.
 *
 * It is also the wrong thing to restore. `cryptoMarket` is MARKET simulation —
 * regime, spread, price history. The player's actual position lives in
 * `cryptos[].owned` and is untouched by this. So rewinding used to roll the
 * market back too, handing the player a known-outcome window they had already
 * watched play out: rewind to before the crash, then trade it. Letting the
 * market stay where it is fixes that and costs 37 KB per snapshot. "Where it
 * is" includes the PRICE: `cryptos[].price` and the stock board's
 * `stocks.savedMarketPrices` are carried from the live state too
 * (`carryLiveMarketPrices`, ECO-1), so the save, the chart and the module-level
 * stock board all show one price.
 *
 * `repairGameState` lists `cryptoMarket` in its `subsystemObjects` recovery, so
 * an absent slice is restored to a valid default on load — the same mechanism
 * `eventLog` already relies on.
 *
 * ## Why `mail` is on the list, and what had to be fixed to put it there
 *
 * The largest field in a snapshot — ~39 KB of 170 KB. Mail is a paper trail:
 * payslips, statements and receipts about weeks the rewind is undoing anyway,
 * so restoring them would reinstate documents describing a history that no
 * longer happened.
 *
 * The catch is that mail also carries DECISIONS with deadlines, and
 * `pendingEvents` is not stripped. A routed letter-event would therefore
 * survive the rewind with no inbox to render it in — invisible in both
 * surfaces until `applyMailLapse` handed it back at its deadline, which is the
 * exact silent failure `lib/events/routing.ts` was written to prevent.
 *
 * So `rewindToCheckpoint` now clears `channel` on any restored mail-routed
 * event, handing it to `WeeklyEventModal` instead. Stripping mail without that
 * would have traded 39 KB for a decision the player can never make.
 *
 * ## `jailActivities`, and where the stripping stops
 *
 * Pure catalogue — id, name, description, costs and gains, no player state —
 * and `repairGameState` lists it in `catalogArrays`, so it is re-seeded from
 * `initialGameState` on restore. Free to drop.
 *
 * The next two by size are NOT, and the difference is worth stating because it
 * is invisible from the field name:
 *
 *   - `streetJobs` (8.5 KB) carries `progress` — rank progress toward the next
 *     tier of each job.
 *   - `darkWebItems` (2.8 KB) carries `owned` — items bought with BTC.
 *
 * Both look like catalogues and both sit in `repairGameState`'s `catalogArrays`
 * list, which restores them WHOLESALE from defaults when absent. Stripping
 * either would have quietly reset the player's crime progress or repossessed
 * their purchases on every rewind, and reported it as a successful repair.
 * `achievements` and `dietPlans` (`active`) have the same shape.
 *
 * ## `history` (v61)
 *
 * The weekly chart buffers, up to ~15 KB, would be copied into each of the
 * three checkpoints. They are dropped instead, and `rewindToCheckpoint`
 * truncates the LIVE buffer to the restored week: everything the restored life
 * had lived up to that point that the live buffer still holds, and nothing
 * after it. Never a week that did not happen in the restored timeline.
 */
const CHECKPOINT_STRIPPED_TOP_LEVEL_KEYS = [
  'eventLog',
  'cryptoMarket',
  'mail',
  'jailActivities',
  'history',
] as const;
const CHECKPOINT_STRIPPED_SOCIAL_KEYS = ['recentPosts', 'notifications', 'commentThreads'] as const;

/**
 * Strip the heavy re-derivable collections from a checkpoint snapshot, in place.
 *
 * Crash-safe: never throws on a malformed snapshot — it returns whatever it was
 * given. Used both when creating a checkpoint and, at load time, to re-slim
 * checkpoints saved before slimming existed (see repairGameState).
 */
export function slimCheckpointSnapshot<T extends Record<string, any>>(snapshot: T): T {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  try {
    for (const key of CHECKPOINT_STRIPPED_TOP_LEVEL_KEYS) {
      if (key in snapshot) delete snapshot[key];
    }
    const social = snapshot.socialMedia;
    if (social && typeof social === 'object') {
      for (const key of CHECKPOINT_STRIPPED_SOCIAL_KEYS) {
        if (key in social) delete social[key];
      }
    }
  } catch {
    // Malformed snapshot — leave it untouched rather than break checkpoint creation/load.
  }
  return snapshot;
}

/**
 * Create a checkpoint from the current game state.
 * Strips the checkpoints field from the snapshot to prevent recursion,
 * and other transient fields (popup flags, weekResult) that aren't needed for restore.
 * Heavy, re-derivable history/feed collections are then dropped via
 * slimCheckpointSnapshot to keep the snapshot small.
 */
export function createCheckpoint(
  state: GameState,
  label: string
): Checkpoint {
  // Remove checkpoints and other transient data from snapshot to save space
  // Destructure known transient fields from GameState — remaining fields form the snapshot
  const { checkpoints, weekResult, showDeathPopup, showZeroStatPopup, pendingCliffhanger, ...snapshotData } = state;

  // PRUNE FIRST, THEN CLONE.
  //
  // This used to deep-clone the WHOLE state and slim the clone afterwards — so
  // the expensive pass ran over exactly the heavy, re-derivable collections it
  // was about to throw away (eventLog up to 500 entries, lifeMilestones up to
  // 200, memories, the Pulse feed…). And it runs INSIDE the `setGameState`
  // updater, once per game-year, on the Next Week tap: a JS-thread stall
  // proportional to full save size, doubled under React 19 StrictMode in dev.
  //
  // Slimming a shallow copy first means the clone only covers what is kept.
  // Order is safe because `slimCheckpointSnapshot` only DELETES top-level and
  // `socialMedia` keys — it never reads or mutates nested values — and the
  // shallow copy below keeps `state` itself untouched.
  // 2026-07-30 audit PERF-4.
  const shallow: Record<string, any> = { ...snapshotData };
  if (shallow.socialMedia && typeof shallow.socialMedia === 'object') {
    // The one nested object slimming touches needs its own copy, or the delete
    // would strip these keys from the LIVE state.
    shallow.socialMedia = { ...shallow.socialMedia };
  }
  slimCheckpointSnapshot(shallow);

  // Deep-clone so the checkpoint is a point-in-time snapshot. A shallow copy
  // shares sub-object references with the live state, which means later
  // mutations would leak into the "frozen" checkpoint and break rewind.
  // We use JSON round-trip rather than structuredClone so the output is
  // guaranteed to match what save serialization will see.
  //
  // audit-allow-clone: fires once per game-YEAR, not per tick, and only over
  // the already-slimmed subset. A checkpoint must be detached from live state
  // or a later mutation leaks into it and breaks rewind.
  const frozen = JSON.parse(JSON.stringify(shallow)) as Partial<GameState>;

  return {
    // Deterministic in the LIFE (Program 14). This was
    // `cp_<weeksLived>_<Date.now()>`, so replaying the same life produced a
    // different checkpoint id every time — the last field to diverge when two
    // identical persona runs were diffed week by week. A checkpoint is minted at
    // most once per game YEAR, so `weeksLived` alone already identifies it, and
    // the lineage keeps two lives in the same slot apart.
    id: `cp_${state.lineageId ?? 'unknown'}_${state.weeksLived ?? 0}`,
    label,
    weeksLived: state.weeksLived ?? 0,
    age: Math.floor(state.date?.age ?? 18),
    timestamp: Date.now(),
    snapshot: frozen,
  };
}

/**
 * Add a checkpoint to the state, maintaining the max limit.
 */
export function addCheckpoint(
  existingCheckpoints: Checkpoint[],
  newCheckpoint: Checkpoint
): Checkpoint[] {
  // Ids are `cp_<lineage>_<weeksLived>`, so replaying a stretch after a rewind
  // mints the SAME id again at the same year boundary. Appending made two
  // entries share an id: the death screen listed both (duplicate React keys)
  // and `rewindToCheckpoint`'s `find` resolved the new one to the OLD
  // timeline's snapshot. The newer snapshot replaces the older one.
  const updated = [
    ...existingCheckpoints.filter((c) => c?.id !== newCheckpoint.id),
    newCheckpoint,
  ];

  // Keep only the most recent MAX_CHECKPOINTS
  while (updated.length > MAX_CHECKPOINTS) {
    updated.shift();
  }

  return updated;
}

/**
 * Get the gem cost to rewind to a checkpoint.
 * Cost doubles with each use this life.
 *
 * The Time Machine gold upgrade halves the cost - turns the 25,000-gem
 * upgrade into a real economic value-add (was previously a flag set on
 * purchase that nothing read). The Chronomaster upgrade goes further and makes
 * every rewind free (the top-tier gem sink), so it takes precedence.
 */
export function getRewindCost(
  usesThisLife: number,
  hasTimeMachineUpgrade = false,
  hasFreeRewinds = false,
): number {
  if (hasFreeRewinds) return 0;
  const baseCost = BASE_REWIND_COST * Math.pow(COST_MULTIPLIER, usesThisLife);
  return hasTimeMachineUpgrade ? Math.floor(baseCost / 2) : baseCost;
}

/**
 * A `weeksLived` claim marker carried onto a rewound life: the live value,
 * clamped to the restored `weeksLived`. Carrying it verbatim would sit in the
 * restored life's future and refuse every claim for the replayed weeks; the
 * snapshot's own value re-arms a claim already paid. Clamped, the restored life
 * must play one week before the next claim - the same cadence as never having
 * rewound.
 */
function clampedWeekMarker(live: unknown, restoredWeeksLived: unknown): number | undefined {
  if (typeof live !== 'number' || !Number.isFinite(live)) return undefined;
  const cap = typeof restoredWeeksLived === 'number' && Number.isFinite(restoredWeeksLived) ? restoredWeeksLived : live;
  return Math.min(live, cap);
}

/**
 * An additive claim set merged across a rewind: every id the LIVE life holds,
 * then any the snapshot holds that the live one somehow lacks. Never drops an
 * id from either side - dropping one is exactly the re-opened claim this file
 * exists to prevent. `undefined` when neither side has an array, so an absent
 * key stays absent.
 */
function unionClaimIds(live: unknown, restored: unknown): string[] | undefined {
  if (!Array.isArray(live) && !Array.isArray(restored)) return undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of [live, restored]) {
    if (!Array.isArray(list)) continue;
    for (const id of list) {
      if (typeof id === 'string' && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

/**
 * Claim ledgers are one-way, like the Live Ops ledger: a rewind must never
 * re-open a reward the player was already paid. The snapshot holds the day key,
 * epoch mark, week marker and streak of the claim BEFORE the ones made since,
 * so restoring them re-armed the daily login gems (and the DeepLife+ daily
 * drop's week gate, and every milestone / Legacy Pass tier claimed since) while
 * the gems they paid carried forward. Mutates `restored`.
 *
 * The same held for achievements, life chapters and the weekly challenge: all
 * three pay GEMS, which carry forward, and their claim records lived only in
 * the snapshot, so every one claimed since the checkpoint paid a second time on
 * the replay - and with Chronomaster a rewind is free, so it could be repeated.
 *
 * NOT carried, deliberately: `prestige.claimedAmbitions`. A Life Ambition's
 * payoff is cash + gems + prestige points, and the points live on the
 * snapshot's `prestige` object, so they are rewound. Carrying the claim without
 * them would forfeit the points (and the cash) for every future life, since that
 * set is all-lives - not a ledger fix but a trade, and the owner's call.
 * (`prestige.claimedPrestigeAchievements` needs nothing: it is only ever
 * written inside `executePrestige`, never mid-life, so no rewind straddles it.)
 */
/**
 * The ambition gems a rewind to `checkpointId` will take back (see
 * `ambitionGemsClaimedSince`), for the confirm dialog: the rewind costs this
 * on top of the gem price, and the dialog has to say so. 0 if unknown.
 */
export function rewindAmbitionGemTakeBack(state: GameState, checkpointId: string): number {
  try {
    const checkpoint = (state.checkpoints ?? []).find((c) => c.id === checkpointId);
    if (!checkpoint) return 0;
    const snapshot = (typeof checkpoint.snapshot === 'string'
      ? JSON.parse(checkpoint.snapshot)
      : checkpoint.snapshot) as Partial<GameState> | undefined;
    return ambitionGemsClaimedSince(state, { prestige: snapshot?.prestige } as GameState);
  } catch {
    return 0;
  }
}

/** Gems paid by Life Ambitions the live save claimed that `restored` has not. */
function ambitionGemsClaimedSince(live: GameState, restored: GameState): number {
  const before = new Set(restored.prestige?.claimedAmbitions ?? []);
  let total = 0;
  for (const id of live.prestige?.claimedAmbitions ?? []) {
    if (typeof id !== 'string' || before.has(id)) continue;
    const gems = LIFE_AMBITIONS.find((a) => a.id === id)?.payoff?.gems;
    if (typeof gems === 'number' && isFinite(gems) && gems > 0) total += gems;
  }
  return total;
}

function carryClaimLedgers(live: GameState, restored: GameState): void {
  // Daily login gems (home.tsx): calendar-day key, epoch mark, streak - verbatim.
  if (live.lastLoginRewardDate !== undefined) restored.lastLoginRewardDate = live.lastLoginRewardDate;
  if (live.lastLoginRewardAt !== undefined) restored.lastLoginRewardAt = live.lastLoginRewardAt;
  if (live.lastLoginDate !== undefined) restored.lastLoginDate = live.lastLoginDate;
  if (live.loginStreak !== undefined) restored.loginStreak = live.loginStreak;
  const loginWeek = clampedWeekMarker(live.lastLoginRewardWeek, restored.weeksLived);
  if (loginWeek !== undefined) restored.lastLoginRewardWeek = loginWeek;

  // DeepLife+ / free daily drop: its day key and epoch mark already carry via
  // `carryAccountLevelEntitlements`; its week markers are deliberately not on
  // that list (they must not cross a PRESTIGE), so they are clamped here.
  const settings = { ...(restored.settings ?? {}) } as GameState['settings'];
  const gemWeek = clampedWeekMarker(live.settings?.deepLifePlusLastGemClaimWeek, restored.weeksLived);
  if (gemWeek !== undefined) settings.deepLifePlusLastGemClaimWeek = gemWeek;
  const graceWeek = clampedWeekMarker(live.settings?.deepLifePlusLastMemberClaimWeek, restored.weeksLived);
  if (graceWeek !== undefined) settings.deepLifePlusLastMemberClaimWeek = graceWeek;
  restored.settings = settings;

  // Additive claim sets: the live set is a superset of the snapshot's.
  if (Array.isArray(live.claimedMilestoneRewards)) {
    restored.claimedMilestoneRewards = [...live.claimedMilestoneRewards];
  }
  // Legacy Pass is seasonal and account-level (prestige carries it whole too).
  if (live.legacyPass) {
    restored.legacyPass = {
      ...live.legacyPass,
      claimedFreeTiers: [...(live.legacyPass.claimedFreeTiers || [])],
      claimedPremiumTiers: [...(live.legacyPass.claimedPremiumTiers || [])],
      ownedCosmetics: [...(live.legacyPass.ownedCosmetics || [])],
    };
  }

  // ── Achievements ─────────────────────────────────────────────────────────
  // Two gates guard the claim (`claimProgressAchievement`): the per-life
  // `claimedProgressAchievements`, which hides the Claim button, and the
  // all-lives `prestige.claimedAchievementIds`, which refuses the gem mint.
  // Both carry, so a claimed achievement stays claimed and mints nothing on the
  // replay. The unlock record carries with them so every claimed id still has
  // the "Unlocked at age N" line the achievements screen renders beside it.
  const claimedAchievements = unionClaimIds(live.claimedProgressAchievements, restored.claimedProgressAchievements);
  if (claimedAchievements) restored.claimedProgressAchievements = claimedAchievements;
  if (restored.prestige && typeof restored.prestige === 'object') {
    const minted = unionClaimIds(live.prestige?.claimedAchievementIds, restored.prestige.claimedAchievementIds);
    if (minted) restored.prestige = { ...restored.prestige, claimedAchievementIds: minted };
  }
  if (live.achievementUnlocks && typeof live.achievementUnlocks === 'object') {
    restored.achievementUnlocks = { ...live.achievementUnlocks, ...(restored.achievementUnlocks ?? {}) };
  }

  // ── Life chapters ────────────────────────────────────────────────────────
  // The week tick completes a chapter and pays it in one step
  // (`applyChapterProgress`), so `completedChapters` IS the claim record. The
  // live set is the snapshot's plus the chapters finished since: completion is
  // strictly in catalogue order, so both are prefixes of `LIFE_CHAPTERS` and the
  // union is simply the longer prefix. Nothing that reads it goes
  // inconsistent: `getActiveChapter` skips completed chapters and
  // `getUpcomingChapter` names the next one with its real opening week, so a
  // rewind to before chapter 4 opens shows "Chapter 4 opens in N weeks" - the
  // same card a player who finished chapter 3 early already sees - and
  // `unlockTier` keeps the surfaces the player already uses. The cost, stated:
  // a chapter's CASH share was earned in the timeline the rewind discards, and
  // is discarded with it like every other dollar since the checkpoint; its gems
  // carry forward with the balance.
  const chapters = unionClaimIds(live.completedChapters, restored.completedChapters);
  if (chapters) restored.completedChapters = chapters;

  // ── Weekly challenge ─────────────────────────────────────────────────────
  // Only the SAME instance carries: same challenge, minted in the same week.
  // The tick freezes an instance once it is claimed (`completed` and
  // `rewardClaimed` both true stop re-evaluation), so the live object is
  // exactly the claimed shape; taking it whole keeps its progress rows in step
  // with the flag. A later instance must NOT come back - its `startedWeek`
  // would sit in the restored life's future and stall rotation - and an
  // unclaimed live instance carries nothing the snapshot does not already say.
  // Residual, known: if the instance that was live at the checkpoint was
  // claimed AND has since rotated away, no record of that claim survives in the
  // live state (the field holds one instance), so the replay can earn it again
  // inside what is left of its 4-week window. Closing that needs a claimed-
  // instance ledger, which is a new GameState field.
  const liveChallenge = live.weeklyChallenge;
  const restoredChallenge = restored.weeklyChallenge;
  if (
    liveChallenge?.rewardClaimed === true &&
    restoredChallenge &&
    restoredChallenge.challengeId === liveChallenge.challengeId &&
    restoredChallenge.startedWeek === liveChallenge.startedWeek
  ) {
    restored.weeklyChallenge = {
      ...liveChallenge,
      progress: Array.isArray(liveChallenge.progress) ? liveChallenge.progress.map((p) => ({ ...p })) : [],
    };
  }

  // Same life, same salt. A pre-v54 snapshot still holds 'initial-lineage' and
  // the migration above would mint it a lineage of its own, so a rewind would
  // silently move the life onto a different seeded stream.
  if (typeof live.lineageId === 'string' && live.lineageId.length > 0) {
    restored.lineageId = live.lineageId;
  }
}

/**
 * A Youth Pill taken AFTER the checkpoint stays taken (SAVE2-2).
 *
 * `youthPills` is account inventory and carries at its LIVE count
 * (`carryAccountLevelEntitlements`), so a pill spent since the checkpoint is
 * already gone from the restored life - but its effect, `ageOffsetWeeks` and
 * `date.age`, lived only in the snapshot and was rewound with it. The player
 * paid for a pill and the rewind handed them back the old body without the
 * pill: the paid-consumable loss `accountEntitlements.ts` exists to prevent.
 *
 * A pill sets the offset to the `weeksLived` it was taken at, which is at or
 * after the checkpoint, so it is clamped to the restored `weeksLived`: the
 * restored character is 18 and ages from there, exactly as if the pill had
 * been taken at the checkpoint. Nothing happens when no pill was taken since
 * (the live offset is not larger than the snapshot's). Mutates `restored`.
 */
function carryYouthPillUsedSince(live: GameState, restored: GameState): void {
  const liveOffset = live.ageOffsetWeeks;
  if (typeof liveOffset !== 'number' || !Number.isFinite(liveOffset) || liveOffset <= 0) return;
  const snapshotOffset =
    typeof restored.ageOffsetWeeks === 'number' && Number.isFinite(restored.ageOffsetWeeks)
      ? restored.ageOffsetWeeks
      : 0;
  if (liveOffset <= snapshotOffset) return;
  const restoredWeeks =
    typeof restored.weeksLived === 'number' && Number.isFinite(restored.weeksLived) && restored.weeksLived > 0
      ? restored.weeksLived
      : 0;
  const offset = Math.min(liveOffset, restoredWeeks);
  restored.ageOffsetWeeks = offset;
  restored.date = {
    ...restored.date,
    age: YOUTH_PILL_AGE + Math.max(0, restoredWeeks - offset) / WEEKS_PER_YEAR,
  };
}

/**
 * Whether a checkpoint is a valid rewind target for this state (SAV-2).
 *
 * For a living character every checkpoint is. For a dead one, a checkpoint
 * taken at or after the week of death is the dying state itself (the year
 * checkpoint used to be minted on the tick that killed you whenever that tick
 * crossed a year boundary), so it is not a "before" and is refused. The death
 * screen lists only the checkpoints this accepts.
 */
export function isRewindTargetBeforeDeath(
  state: Pick<GameState, 'showDeathPopup' | 'weeksLived'>,
  checkpoint: Pick<Checkpoint, 'weeksLived'> | null | undefined,
): boolean {
  if (!checkpoint) return false;
  if (!state.showDeathPopup) return true;
  const deathWeek = typeof state.weeksLived === 'number' ? state.weeksLived : Number.POSITIVE_INFINITY;
  const cpWeek = typeof checkpoint.weeksLived === 'number' ? checkpoint.weeksLived : Number.NEGATIVE_INFINITY;
  return cpWeek < deathWeek;
}

/**
 * The markets stay where they are on a rewind (ECO-1, swarm 3).
 *
 * Both markets are WORLD simulation, not the player's position: what the
 * player holds (`stocks.holdings`, `cryptos[].owned`) comes back from the
 * snapshot, the prices do not. Crypto already worked this way for its market
 * slice (`cryptoMarket` is stripped from snapshots and carried live), but two
 * price fields still came back from the snapshot:
 *
 *  - `stocks.savedMarketPrices`. The stock board is a module global
 *    (`lib/economy/stockMarket.ts`) that only the tick and `loadGame` re-point.
 *    The rewind restored the snapshot's prices into the save while the board
 *    kept the live ones, so one save had two price sets: trade on the board
 *    in-session, relaunch, and `loadGame` swapped in the other set. Buy on
 *    one, sell on the other. Keeping the live prices in the save makes the
 *    save and the board agree by construction, for every rewind caller, with
 *    no side effect in a state updater.
 *  - `cryptos[].price` (and its change fields). The chart kept the live
 *    history while the price went back, so the history ended at a price that
 *    was not the price.
 *
 * Holdings' cached `currentPrice` is refreshed to the live price so the
 * portfolio does not show last year's valuation until the next tick. A replay
 * after a rewind still walks a NEW tape (`marketSalt`), so nothing here gives
 * foresight.
 */
function carryLiveMarketPrices(currentState: GameState, restored: GameState): void {
  const liveStocks = currentState.stocks;
  if (restored.stocks) {
    const livePrices = liveStocks?.savedMarketPrices;
    const holdings = Array.isArray(restored.stocks.holdings)
      ? restored.stocks.holdings.map((h) => {
          const live = h && typeof h.symbol === 'string' ? livePrices?.[h.symbol.toUpperCase()] : undefined;
          return live && typeof live.price === 'number' && Number.isFinite(live.price) && live.price > 0
            ? { ...h, currentPrice: live.price }
            : h;
        })
      : restored.stocks.holdings;
    restored.stocks = {
      ...restored.stocks,
      holdings,
      savedMarketPrices: livePrices,
      lastWeekPrices: liveStocks?.lastWeekPrices,
    };
  }

  const liveCoins = Array.isArray(currentState.cryptos) ? currentState.cryptos : [];
  if (Array.isArray(restored.cryptos) && liveCoins.length > 0) {
    const byId = new Map(liveCoins.filter((c) => c && typeof c.id === 'string').map((c) => [c.id, c]));
    restored.cryptos = restored.cryptos.map((coin) => {
      const live = coin ? byId.get(coin.id) : undefined;
      if (!live || typeof live.price !== 'number' || !Number.isFinite(live.price)) return coin;
      return { ...coin, price: live.price, change: live.change, changePercent: live.changePercent };
    });
  }
}

/**
 * Rewind to a checkpoint. Returns the restored GameState or null if failed.
 * Preserves cross-life data (ribbons, secrets, checkpoints array).
 */
export function rewindToCheckpoint(
  currentState: GameState,
  checkpointId: string
): GameState | null {
  const checkpoints = currentState.checkpoints ?? [];
  const checkpoint = checkpoints.find((c) => c.id === checkpointId);
  if (!checkpoint) {
    logger.error(`[TIME_MACHINE] Checkpoint not found: ${checkpointId}`);
    return null;
  }

  // SAV-2 (swarm 3): a checkpoint minted in the week the character died is the
  // dying state under a year label, not a "before". Rewinding a dead life to it
  // is a cheap revive (or a body that dies again next tick), so it is never a
  // valid target - checked here, inside the updater that charges for it.
  if (!isRewindTargetBeforeDeath(currentState, checkpoint)) {
    logger.warn(`[TIME_MACHINE] Refused rewind to a checkpoint from the death week: ${checkpointId}`);
    return null;
  }

  const cost = getRewindCost(
    currentState.timeMachineUsesThisLife ?? 0,
    !!currentState.goldUpgrades?.time_machine,
    !!currentState.goldUpgrades?.chronomaster,
  );
  const gems = currentState.stats?.gems ?? 0;
  if (gems < cost) {
    logger.warn(`[TIME_MACHINE] Not enough gems: have ${gems}, need ${cost}`);
    return null;
  }

  try {
    // Backwards-compat: legacy saves stored snapshot as a JSON string;
    // new saves store it as an object (already deep-cloned at creation time).
    // Either way, we clone on rewind so the restored state is independent of
    // the checkpoint and safe for callers to mutate.
    // audit-allow-clone: the REWIND path - user-initiated and rare, not the
    // weekly tick. The restored state must be independent of the checkpoint.
    const rawSnapshot: any = typeof checkpoint.snapshot === 'string'
      ? JSON.parse(checkpoint.snapshot)
      : JSON.parse(JSON.stringify(checkpoint.snapshot));

    // R2-C: migrate the checkpoint snapshot through any state-version bumps that
    // have happened since it was captured. Previously, a checkpoint taken at
    // STATE_VERSION 14 (no banking.creditScore, no socialMedia.verifiedPro,
    // etc.) was restored verbatim into the v18 schema - every screen that
    // dereferenced the new fields then crashed and the player black-screened.
    // Run the same migration + repair pipeline used on load.
    let migrated: any = rawSnapshot;
    try {
      const migrationResult = runMigrations(migrated);
      migrated = migrationResult?.state ?? migrated;
      repairGameState(migrated);
    } catch (migrationError) {
      logger.warn('[TIME_MACHINE] Checkpoint migration failed; restoring raw snapshot', { error: migrationError });
    }
    const restored: GameState = migrated as GameState;

    // Preserve cross-life data from current state
    restored.ribbonCollection = currentState.ribbonCollection;
    restored.discoveredSecrets = currentState.discoveredSecrets;
    // The ribbon's once-per-life guard travels with the collection it guards
    // (LATE-13, v57): a snapshot from before the death has no marker, so
    // restoring it would let the same life's next death pay the capstone and
    // add a ribbon a second time.
    if (currentState.deathRibbonPaidForLife !== undefined) {
      restored.deathRibbonPaidForLife = currentState.deathRibbonPaidForLife;
    }
    // Keep the checkpoints up to the restored point - not the abandoned
    // timeline's later ones. Those are the "from the future" checkpoints the
    // sidecar load filter (`filterCheckpointsForState`) already drops on the
    // next reload; keeping them in-session made rewind a free fast-forward
    // into a timeline the player just left.
    const restoredWeeks = typeof restored.weeksLived === 'number' ? restored.weeksLived : checkpoint.weeksLived;
    const kept = checkpoints.filter(
      (c) => !(typeof c?.weeksLived === 'number' && c.weeksLived > restoredWeeks),
    );
    restored.checkpoints = kept.length === checkpoints.length ? currentState.checkpoints : kept;
    restored.timeMachineUsesThisLife = (currentState.timeMachineUsesThisLife ?? 0) + 1;

    // The crypto market STAYS where it is (it is stripped from snapshots for
    // exactly that reason - see above). But `repairGameState` has already run on
    // the snapshot and filled the absent slice with `initialGameState`'s, which
    // is not "where it is": it deleted open orders and DCA rules, wiped cost
    // basis and this year's realized gains, and reset every chart. Carry the
    // live slice instead.
    if (currentState.cryptoMarket) restored.cryptoMarket = currentState.cryptoMarket;
    carryLiveMarketPrices(currentState, restored);
    // v61: snapshots carry no `history` (stripped above), so the restored life
    // takes the live buffer cut back to the restored week. A legacy snapshot
    // that still carries one is replaced the same way.
    const restoredHistory = truncateHistory(currentState.history, restoredWeeks);
    if (restoredHistory) restored.history = restoredHistory;
    else delete restored.history;
    // Claim ledgers are one-way: a rewind must never re-open a Live Ops reward
    // (docs/LIVEOPS.md) or an already-fulfilled store transaction while the
    // gems they paid carry forward below.
    if (currentState.liveOps !== undefined) restored.liveOps = currentState.liveOps;
    if (currentState.processedIAPTransactions !== undefined) {
      restored.processedIAPTransactions = currentState.processedIAPTransactions;
    }

    // Carry account-level PURCHASES from the live state onto the restored
    // snapshot - the same whitelist prestige and heir-continuation use. A
    // checkpoint captured before a Remove Ads / Lifetime / banking purchase (or
    // one that lands in the window between opening the rewind dialog and
    // confirming it) would otherwise be silently reverted by the full-snapshot
    // restore, erasing a real-money entitlement with no retry. Gems already
    // carry as `currentState.gems - cost` below; this covers the boolean
    // unlocks, gold upgrades, perks and unspent youth pills.
    carryAccountLevelEntitlements(currentState, restored);
    carryClaimLedgers(currentState, restored);
    carryYouthPillUsedSince(currentState, restored);

    // Deduct gem cost from CURRENT state's gems, carry into restored state
    // This prevents negative gems when the checkpoint was saved with fewer gems than the cost.
    // Also take back the gems of any Life Ambition claimed since the checkpoint:
    // its claim, cash and points are rewound (see carryClaimLedgers), so the
    // replay can claim it again, and without this the carried balance paid its
    // gems a second time - repeatable for free with Chronomaster (exploit
    // sweep, 2026-10-19).
    if (restored.stats) {
      restored.stats = {
        ...restored.stats,
        gems: Math.max(0, gems - cost - ambitionGemsClaimedSince(currentState, restored)),
      };
    }

    // Clear any death/popup state
    restored.showDeathPopup = false;
    restored.deathReason = undefined;
    restored.showZeroStatPopup = false;

    // ── Hand mail-routed events back to the modal ────────────────────────
    // `mail` is stripped from snapshots (see CHECKPOINT_STRIPPED_TOP_LEVEL_KEYS)
    // but `pendingEvents` is NOT, so a letter-event restored here has a
    // decision and no inbox to render it in. Left alone it would be invisible
    // in BOTH surfaces until `applyMailLapse` handed it back at its deadline -
    // the exact silent failure `lib/events/routing.ts` exists to prevent.
    //
    // Clearing `channel` returns it to `WeeklyEventModal`, which is where it
    // would have appeared if mail did not exist. The deadline goes too: a
    // letter's expiry is meaningless once there is no letter, and leaving it
    // would let `expiredMailEvents` re-lapse an event the player can already
    // see.
    if (Array.isArray(restored.pendingEvents)) {
      restored.pendingEvents = restored.pendingEvents.map((e) =>
        e && e.channel === 'mail' ? { ...e, channel: 'modal' as const, expiresAtWeek: undefined } : e
      );
    }

    logger.info(`[TIME_MACHINE] Rewound to checkpoint "${checkpoint.label}" (cost: ${cost} gems)`);
    return restored;
  } catch (err) {
    logger.error('[TIME_MACHINE] Failed to parse checkpoint snapshot:', err);
    return null;
  }
}

/**
 * Should we create an auto-checkpoint this week?
 * Creates one every WEEKS_PER_YEAR weeks (roughly once per "year").
 */
export function shouldAutoCheckpoint(weeksLived: number): boolean {
  return weeksLived > 0 && weeksLived % WEEKS_PER_YEAR === 0;
}
