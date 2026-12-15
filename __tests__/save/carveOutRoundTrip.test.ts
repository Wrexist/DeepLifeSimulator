/**
 * Every §7 carve-out field, written to a save and read back.
 *
 * CLAUDE.md §7 ends with an instruction: "After adding a field, load a save that
 * has it and assert it is still there." Until now no test did — a grep across
 * the save and integration suites found zero references to `lifeStartWeek`,
 * `tuitionWaiverUSD`, `grandchildren`, `rental`, `dynasty` or `mail`.
 * 2026-08-16 architecture audit M12.
 *
 * The instruction exists because a carve-out is EXACTLY the field a load can
 * erase. "No backfill needed" is a claim about the save FORMAT: the field's
 * stored default is `undefined`, so it is deliberately absent from
 * `initialGameState`. It says nothing about the round trip — and the load-time
 * merge for `stats`/`date`/`settings`/`userProfile` used to iterate
 * `initialGameState`'s keys, which is a whitelist that by construction excludes
 * every carve-out. The whole category was written to disk correctly and dropped
 * on the way back in, silently. It shipped twice: `userProfile.avatar` (v39)
 * showed the player a different face than the one they built, and
 * `settings.lastNoFillGrantWeek` (v28) reopened the restart-farm exploit it was
 * added to close.
 *
 * Two layers here, deliberately:
 *
 *  1. A table over ALL fourteen carve-outs through the composed load merge —
 *     the `{ ...initialGameState, ...parsed }` spread plus `mergeLoadedSlice`
 *     for the four key-by-key sub-objects, exactly as `loadGame` composes them
 *     (`GameActionsContext.tsx:4686-4696`). This is the stage that ate the two
 *     shipped bugs, and it is pure, so every field can be covered cheaply.
 *  2. A full serialize → v2 envelope → verify → parse → migrate → repair →
 *     merge round trip through the REAL storage layer for three representative
 *     shapes: one settings-scoped, one top-level, one nested inside an array
 *     element. Those exercise the stages the table skips — the envelope's
 *     checksum/HMAC, `runMigrations` (which must not touch a current-version
 *     save) and `repairGameState` (which deep-clones and writes back, and could
 *     drop an unknown key while doing so).
 *
 * `loadGame` itself is a `useCallback` inside `GameActionsContext` and reaches
 * for permanent perks, the IAP ledger and slot metadata, so it is not callable
 * from here. The composition it performs is reproduced instead, and
 * `__tests__/save/loadInvariants.test.ts` guards the surrounding stages.
 */
import { initialGameState, STATE_VERSION } from '@/contexts/game/initialState';
import { mergeLoadedSlice } from '@/utils/loadedStateMerge';
import { runMigrations } from '@/utils/saveMigrations';
import {
  repairGameState,
  doubleBufferSave,
  doubleBufferLoad,
  createSaveEnvelope,
  decodePersistedSaveEnvelope,
} from '@/utils/saveValidation';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { createDefaultCompanyOverlay } from '@/lib/business/hustleLogic';

process.env.EXPO_PUBLIC_SAVE_HMAC_KEY = 'test-key-for-carve-out-round-trip';

const store = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (store.has(k) ? store.get(k)! : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      store.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      store.delete(k);
    }),
    multiRemove: jest.fn(async (ks: string[]) => {
      ks.forEach((k) => store.delete(k));
    }),
    getAllKeys: jest.fn(async () => Array.from(store.keys())),
  },
}));

/** Read a value at a dotted path, tolerating a missing link (that IS the failure). */
const at = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    const idx = Number(key);
    if (Array.isArray(acc)) return Number.isInteger(idx) ? acc[idx] : undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);

/**
 * The merge `loadGame` performs on a parsed save, reproduced from
 * `GameActionsContext.tsx:4686-4696`. The four sub-objects go through
 * `mergeLoadedSlice`; everything else rides the spread.
 */
const loadMerge = (parsed: Record<string, unknown>): GameState => {
  // `Partial<GameState>`, never a whole-state cast (Hard Rule #3): a parsed save is
  // genuinely partial, and the spread over `initialGameState` is what makes the
  // result complete — which is the property under test.
  const p: Partial<GameState> = parsed;
  const merged: GameState = {
    ...initialGameState,
    ...p,
    stats: p.stats ? mergeLoadedSlice(p.stats, initialGameState.stats) : initialGameState.stats,
    date: p.date ? mergeLoadedSlice(p.date, initialGameState.date) : initialGameState.date,
    settings: p.settings ? mergeLoadedSlice(p.settings, initialGameState.settings) : initialGameState.settings,
    userProfile: p.userProfile
      ? mergeLoadedSlice(p.userProfile, initialGameState.userProfile)
      : initialGameState.userProfile,
  };
  return merged;
};

/**
 * One carve-out: the version that introduced it, where it lives, a distinctive
 * value, and a state carrying that value.
 *
 * The values are deliberately odd (week 3_777, 'a1.5n804631300', $12,500) so a
 * passing assertion cannot be a coincidental default.
 */
interface CarveOut {
  version: number;
  /** Dotted path from the state root. */
  path: string;
  /** What the field should read after the round trip. */
  value: unknown;
  /** A state with the field set at `path`. */
  build: () => GameState;
}

const base = () => createTestGameState({ weeksLived: 3_000, version: STATE_VERSION });

const CARVE_OUTS: CarveOut[] = [
  {
    version: 26,
    path: 'settings.quickActionWeeks',
    value: { hustle: 3_777 },
    build: () => createTestGameState({ settings: { quickActionWeeks: { hustle: 3_777 } }, version: STATE_VERSION }),
  },
  {
    version: 27,
    path: 'lastLoginRewardAt',
    value: 1_771_000_000_000,
    build: () => createTestGameState({ lastLoginRewardAt: 1_771_000_000_000, version: STATE_VERSION }),
  },
  {
    version: 28,
    path: 'settings.lastNoFillGrantWeek',
    value: 3_777,
    build: () => createTestGameState({ settings: { lastNoFillGrantWeek: 3_777 }, version: STATE_VERSION }),
  },
  {
    version: 31,
    path: 'lastLoginRewardWeek',
    value: 3_777,
    build: () => createTestGameState({ lastLoginRewardWeek: 3_777, version: STATE_VERSION }),
  },
  {
    version: 32,
    path: 'rental',
    value: { tierId: 'studio_apartment', startedWeek: 3_777 },
    build: () =>
      createTestGameState({
        rental: { tierId: 'studio_apartment', startedWeek: 3_777 },
        version: STATE_VERSION,
      }),
  },
  {
    version: 34,
    path: 'family.children.0.grandchildren',
    value: [{ id: 'gc-1', name: 'Nia', birthWeeksLived: 3_777 }],
    build: () => {
      const s = base();
      return {
        ...s,
        family: {
          ...s.family,
          children: [
            {
              id: 'child-1',
              name: 'Ada',
              type: 'child',
              relationshipScore: 70,
              personality: 'curious',
              gender: 'female',
              age: 8,
              grandchildren: [{ id: 'gc-1', name: 'Nia', birthWeeksLived: 3_777 }],
            },
          ],
        },
      };
    },
  },
  {
    version: 36,
    path: 'dynasty.vaultItemIds',
    value: ['heirloom-watch'],
    build: () => createTestGameState({ dynasty: { vaultItemIds: ['heirloom-watch'] }, version: STATE_VERSION }),
  },
  {
    version: 37,
    path: 'mail.lastGeneratedWeek',
    value: 3_777,
    build: () =>
      createTestGameState({
        mail: { messages: [], lastGeneratedWeek: 3_777 },
        version: STATE_VERSION,
      }),
  },
  {
    version: 39,
    path: 'userProfile.avatar',
    value: 'a1.5n804631300',
    build: () => {
      const s = base();
      return { ...s, userProfile: { ...s.userProfile, avatar: 'a1.5n804631300' } };
    },
  },
  {
    version: 40,
    path: 'settings.deepLifePlusLastGemClaimWeek',
    value: 3_777,
    build: () =>
      createTestGameState({ settings: { deepLifePlusLastGemClaimWeek: 3_777 }, version: STATE_VERSION }),
  },
  {
    version: 41,
    path: 'tuitionWaiverUSD',
    value: 12_500,
    build: () => createTestGameState({ tuitionWaiverUSD: 12_500, version: STATE_VERSION }),
  },
  {
    version: 42,
    path: 'lifetimeStatistics.careerHistory.0.title',
    value: 'President',
    build: () => {
      const s = base();
      return {
        ...s,
        lifetimeStatistics: {
          ...s.lifetimeStatistics!,
          careerHistory: [
            { job: 'political', weeks: 208, earnings: 1_000_000, startWeek: 3_000, title: 'President' },
          ],
        },
      };
    },
  },
  {
    version: 43,
    path: 'lifeStartWeek',
    value: 364,
    build: () => createTestGameState({ lifeStartWeek: 364, version: STATE_VERSION }),
  },
  {
    version: 44,
    path: 'settings.lastWelcomeBackWeek',
    value: 3_777,
    build: () => createTestGameState({ settings: { lastWelcomeBackWeek: 3_777 }, version: STATE_VERSION }),
  },
  {
    version: 45,
    path: 'sparkApp.matches.0.rapport',
    value: 73,
    build: () => sparkMatchState(),
  },
  {
    version: 45,
    path: 'sparkApp.matches.0.conversationCooldowns',
    value: { compliment: 3_777 },
    build: () => sparkMatchState(),
  },
  {
    version: 46,
    path: 'settings.deepLifePlusLastMemberClaimWeek',
    value: 3_777,
    build: () =>
      createTestGameState({
        settings: { deepLifePlusLastMemberClaimWeek: 3_777 },
        version: STATE_VERSION,
      }),
  },
  { version: 47, path: 'politics.partySupport', value: 72, build: () => politicsState() },
  { version: 47, path: 'politics.partySwitches', value: 2, build: () => politicsState() },
  {
    version: 47,
    path: 'politics.appointment',
    value: { id: 'ambassador', startedWeek: 3_700 },
    build: () => politicsState(),
  },
  {
    version: 47,
    path: 'politics.embezzlement',
    value: { totalUSD: 250_000, heat: 41, lastWeek: 3_770 },
    build: () => politicsState(),
  },
  {
    version: 47,
    path: 'politics.retirement',
    value: { retiredWeek: 3_760, officeLevel: 6, title: 'President', termsServed: 3, weeklyPension: 2_100 },
    build: () => politicsState(),
  },
  {
    // v48 — the food-satiety meal counter. A mid-week save that loses this on
    // load would re-arm full-strength meals, which is exactly the restart-farm
    // shape the v28 no-fill marker was added to close.
    version: 48,
    path: 'weeklyFoodPurchases',
    value: 4,
    build: () => ({ ...base(), weeklyFoodPurchases: 4 }),
  },
  {
    version: 49,
    path: 'liveOps.claimedInstanceIds',
    // The claim LEDGER is the field that must survive: erasing it on load would
    // make every live event claimable a second time, which is a live payout
    // exploit rather than a cosmetic loss. The rest of the object rides along.
    value: ['winter_ledger@2026-12-14T00:00:00Z'],
    build: () => ({
      ...base(),
      liveOps: {
        claimedInstanceIds: ['winter_ledger@2026-12-14T00:00:00Z'],
        seenInstanceIds: ['winter_ledger@2026-12-14T00:00:00Z'],
        lastSeenWeek: { winter_ledger: 3_777 },
        budget: [{ at: 1_771_000_000_000, value: 300 }],
      },
    }),
  },
  {
    version: 50,
    path: 'shownNotificationIds',
    // The record of which `showOnce` milestones the player has already been
    // shown. Erasing it on load is the exact bug v50 exists to fix: every
    // milestone's condition is derived from the save and stays true, so a save
    // that came back without this list would replay its whole backlog - which is
    // what the player reported, and what the old in-memory-only record did on
    // every relaunch.
    value: ['married', 'first_child'],
    build: () => createTestGameState({
      shownNotificationIds: ['married', 'first_child'],
      version: STATE_VERSION,
    }),
  },
  {
    version: 52,
    path: 'settings.adsRemovedHeldForPlus',
    // The marker that ad-free is only HELD for a lapsed subscriber. Erasing it
    // on load turns the hold back into the unmarked state that never ends.
    value: true,
    build: () => createTestGameState({ settings: { adsRemovedHeldForPlus: true }, version: STATE_VERSION }),
  },
  {
    version: 51,
    path: 'relationships.0.metAt',
    // Nested inside an ARRAY ELEMENT, like the v34 grandchildren and the v42
    // career title — the shape the key-by-key merge never sees but the spread
    // and `repairGameState`'s deep clone both do. Erasing it would not break a
    // number; it would make the game forget where the player met somebody,
    // which is the one thing `metAt` exists to hold.
    value: { venue: 'work', label: 'at work', week: 12 },
    build: () => {
      const b = base();
      return {
        ...b,
        relationships: [
          {
            id: 'met-w2',
            name: 'Mia Hale',
            type: 'friend' as const,
            relationshipScore: 40,
            personality: 'friendly',
            gender: 'female' as const,
            age: 27,
            job: 'Colleague',
            metAt: { venue: 'work', label: 'at work', week: 12 },
          },
          ...(b.relationships ?? []),
        ],
      };
    },
  },
  {
    version: 55,
    path: 'vehicles.0.reputationGranted',
    // What a car's purchase actually granted (clipped at the 100 ceiling).
    // Erasing it on load would not lose a number the player sees; it would
    // quietly put the car back on the take-back-the-whole-bonus rule, so the
    // next sale of a car bought near 100 costs the difference again.
    value: 4,
    build: () => {
      const b = base();
      return {
        ...b,
        vehicles: [
          {
            id: 'basic_sedan',
            name: 'Basic Sedan',
            type: 'car' as const,
            brand: 'Basic',
            model: 'Basic Sedan',
            year: 2025,
            price: 15_000,
            condition: 100,
            fuelLevel: 100,
            fuelCapacity: 50,
            fuelEfficiency: 30,
            mileage: 0,
            weeklyMaintenanceCost: 50,
            weeklyFuelCost: 40,
            maxSpeed: 120,
            owned: true,
            reputationBonus: 10,
            speedBonus: 0,
            reputationGranted: 4,
          },
        ],
      };
    },
  },
  {
    version: 56,
    path: 'companies.0.foundedWeek',
    // The week a company was founded. Erased on load, the company would read
    // as pre-v56 (old enough), and a freshly built one could float the week
    // it was founded again - the loop the field exists to close.
    value: 3_700,
    build: () => ({ ...base(), companies: [foundedFactory(3_700)] }),
  },
  {
    version: 56,
    path: 'ipoListedCompanyIds',
    // Company ids this life has floated. Erased on load, a sold-and-refounded
    // company could be floated a second time.
    value: ['factory'],
    build: () => ({ ...base(), ipoListedCompanyIds: ['factory'] }),
  },
  {
    version: 56,
    path: 'vehicles.0.insurance.conditionAtPurchase',
    // The car's condition when its policy started. Erased on load, the policy
    // would read as pre-v56 and cover the damage it was bought on top of.
    value: 40,
    build: () => {
      const b = base();
      return {
        ...b,
        vehicles: [
          {
            id: 'basic_sedan',
            name: 'Basic Sedan',
            type: 'car' as const,
            brand: 'Basic',
            model: 'Basic Sedan',
            year: 2025,
            price: 15_000,
            condition: 40,
            fuelLevel: 100,
            fuelCapacity: 50,
            fuelEfficiency: 30,
            mileage: 0,
            weeklyMaintenanceCost: 50,
            weeklyFuelCost: 40,
            maxSpeed: 120,
            owned: true,
            reputationBonus: 10,
            speedBonus: 0,
            insurance: {
              type: 'premium' as const,
              active: true,
              coveragePercent: 80,
              expiresWeek: 4_000,
              monthlyCost: 300,
              conditionAtPurchase: 40,
            },
          },
        ],
      };
    },
  },
  {
    version: 56,
    path: 'hustleApp.companies.factory.activeCampaigns.0.brandLiftGranted',
    // The brand a launch actually added. Erased on load, a cancel would read the
    // campaign as pre-v56 and keep its whole lift.
    value: 3,
    build: () => campaignState(),
  },
  {
    version: 57,
    path: 'ageOffsetWeeks',
    // The weeks a Youth Pill took off. Erased on load, the character would
    // jump straight back to their true age (CMP-11).
    value: 1_040,
    build: () => ({ ...base(), ageOffsetWeeks: 1_040 }),
  },
  {
    version: 57,
    path: 'settings.notificationPrefs',
    // The panel's category toggles. Erased on load, every category the
    // player switched off comes back on (CMP-4).
    value: { showTips: false, showMilestones: true, showWarnings: false, showSuggestions: true },
    build: () => {
      const b = base();
      return {
        ...b,
        settings: {
          ...b.settings,
          notificationPrefs: { showTips: false, showMilestones: true, showWarnings: false, showSuggestions: true },
        },
      };
    },
  },
  {
    version: 57,
    path: 'cryptoMarket.weekVolume',
    // This week's traded notional. Erased on load, a save-and-reload between
    // orders would reset the week's volume and split orders would skip
    // slippage again (ECO-2).
    value: { weeksLived: 3_700, bySymbol: { btc: 2_000_000 } },
    build: () => {
      const b = base();
      return {
        ...b,
        cryptoMarket: { ...(b.cryptoMarket as NonNullable<GameState['cryptoMarket']>), weekVolume: { weeksLived: 3_700, bySymbol: { btc: 2_000_000 } } },
      };
    },
  },
  {
    version: 57,
    path: 'stocks.weekVolume',
    // The stock twin of the row above (ECO-2).
    value: { weeksLived: 3_700, bySymbol: { AAPL: 5_000_000 } },
    build: () => {
      const b = base();
      return {
        ...b,
        stocks: { ...(b.stocks as NonNullable<GameState['stocks']>), weekVolume: { weeksLived: 3_700, bySymbol: { AAPL: 5_000_000 } } },
      };
    },
  },
  {
    version: 57,
    path: 'deathRibbonPaidForLife',
    // The life whose death ribbon was paid. Erased on load, a reload past the
    // death tick would pay the ribbon again (LATE-13).
    value: 'lineage-x:1',
    build: () => ({ ...base(), deathRibbonPaidForLife: 'lineage-x:1' }),
  },
  {
    version: 57,
    path: 'settings.lastAdVitalityGrantWeek',
    // The week the vitality orb was last taken. Erased on load, a relaunch
    // would re-arm the refill inside the same game week (MON-4) - the v28
    // restart-farm shape.
    value: 3_700,
    build: () => {
      const b = base();
      return { ...b, settings: { ...b.settings, lastAdVitalityGrantWeek: 3_700 } };
    },
  },
  {
    version: 58,
    path: 'metRelationshipIds',
    // Everybody this life has met through a door. Erased on load, the resolver
    // would reseed from the CURRENT relationships and a person removed before
    // the save could be met - and counted toward "Social Network" - again (S1).
    value: ['met-w1', 'spm-p7', 'met-w3'],
    build: () => ({ ...base(), metRelationshipIds: ['met-w1', 'spm-p7', 'met-w3'] }),
  },
  {
    version: 58,
    path: 'politics.peakOfficeLevel',
    // The highest office ever held. Erased on load, a former Governor sitting
    // on the Council would read as a Council Member to appointment
    // eligibility again (S2).
    value: 4,
    build: () => {
      const b = base();
      return { ...b, politics: { ...b.politics!, careerLevel: 1, peakOfficeLevel: 4 } };
    },
  },
  {
    version: 60,
    path: 'prestige.paidRewardIds',
    // The one-time gem rewards ledger. Erased on load, the resolver would read
    // only this life's chapters, and an earlier life's chapter gems (and the
    // first-prestige scenario gems after a Restart) would pay again (SOC-5).
    value: ['chapter:chapter_1', 'first-prestige'],
    build: () => {
      const b = base();
      return { ...b, prestige: { ...b.prestige!, paidRewardIds: ['chapter:chapter_1', 'first-prestige'] } };
    },
  },
  {
    version: 61,
    path: 'history',
    // The weekly chart buffers. Erased on load, every chart would restart from
    // nothing after each relaunch (IM4-04).
    value: { netWorth: [[3_000, 12_345], [3_001, 12_500]], stocks: { TSLA: [[3_001, 101.25]] } },
    build: () => ({
      ...base(),
      history: { netWorth: [[3_000, 12_345], [3_001, 12_500]], stocks: { TSLA: [[3_001, 101.25]] } },
    }),
  },
];

/** A factory founded at `week` - the v56 rows' company. */
function campaignState(): GameState {
  const b = base();
  return {
    ...b,
    hustleApp: {
      companies: {
        factory: {
          ...createDefaultCompanyOverlay('factory', 3_700),
          activeCampaigns: [
            { id: 'camp-1', kind: 'guerrilla', spendPerWeek: 100, startedWeek: 3_700, durationWeeks: 52, projectedROI: 0, active: true, brandLiftGranted: 3 },
          ],
        },
      },
      lifetimeStats: {
        totalCompaniesFounded: 1, totalCompaniesSold: 0, totalIPOsLaunched: 0, totalAcquisitionsCompleted: 0,
        totalScandalsSurvived: 0, totalCampaignsRun: 1, totalNamedHires: 0, totalFires: 0,
        peakBrandScore: 53, peakMarketShare: 5, peakSharePrice: 0,
      },
    },
  } as GameState;
}

function foundedFactory(week: number): GameState['companies'][number] {
  return {
    id: 'factory',
    name: 'My Factory',
    type: 'factory',
    weeklyIncome: 2_000,
    baseWeeklyIncome: 2_000,
    upgrades: [],
    employees: 0,
    workerSalary: 500,
    workerMultiplier: 1.1,
    marketingLevel: 1,
    miners: {},
    warehouseLevel: 0,
    foundedWeek: week,
  };
}

/**
 * A save carrying all five v47 political carve-outs. One shape shared by the
 * five rows above, for the same reason `sparkMatchState` is shared: five
 * independently-built states that happen to agree prove less than one.
 */
function politicsState(): GameState {
  const s = base();
  if (!s.politics) {
    throw new Error('politicsState: base() returned a state without politics');
  }
  return {
    ...s,
    politics: {
      ...s.politics,
      partySupport: 72,
      partySwitches: 2,
      appointment: { id: 'ambassador', startedWeek: 3_700 },
      embezzlement: { totalUSD: 250_000, heat: 41, lastWeek: 3_770 },
      retirement: {
        retiredWeek: 3_760,
        officeLevel: 6,
        title: 'President',
        termsServed: 3,
        weeklyPension: 2_100,
      },
    },
  };
}

/**
 * A save with one Spark match carrying both v45 carve-outs. Shared by the two
 * rows above so they describe the same on-disk shape rather than two shapes
 * that happen to agree.
 */
function sparkMatchState(): GameState {
  const s = base();
  if (!s.sparkApp) {
    throw new Error('sparkMatchState: base() returned a state without sparkApp');
  }
  return {
    ...s,
    sparkApp: {
      ...s.sparkApp,
      matches: [
        {
          id: 'spm-1',
          profileId: '1',
          matchedWeek: 3_000,
          superLiked: false,
          promoted: false,
          rapport: 73,
          conversationCooldowns: { compliment: 3_777 },
        },
      ],
    },
  };
}

describe('the §7 carve-out fields survive the load merge', () => {
  it('covers every carve-out CLAUDE.md §7 lists (v26 through the current version)', () => {
    // A new carve-out that lands without a row here should fail the count, not
    // pass silently — the whole point of the audit finding.
    //
    // 26 as of the v50/v51 merge: `shownNotificationIds` and `metAt` were both
    // authored as v50 on separate branches, so the merged history carries two
    // carve-outs where each branch had one. 27 with v52 `adsRemovedHeldForPlus`,
    // 28 with v55 `Vehicle.reputationGranted`, 32 with v56 `Company.foundedWeek`,
    // `ipoListedCompanyIds`, `VehicleInsurance.conditionAtPurchase` and
    // `HustleCampaign.brandLiftGranted`. 38 with v57's six: `ageOffsetWeeks`,
    // `settings.notificationPrefs`, `cryptoMarket.weekVolume`,
    // `stocks.weekVolume`, `deathRibbonPaidForLife` and
    // `settings.lastAdVitalityGrantWeek`. (v57 ALSO reprices the stored career
    // ladders, the v54 shape, but it is not a NON_FIELD bump: it adds fields.)
    // 40 with v58's `metRelationshipIds` and `politics.peakOfficeLevel`.
    // 41 with v60's `prestige.paidRewardIds`. 42 with v61's `history`.
    expect(CARVE_OUTS).toHaveLength(42);
    // Bumps that add NO field, so they have no row here: v53 reprices the
    // stored diet catalogue; v54 reprices careers/street jobs/items and mints
    // `lineageId`; v59 reprices the stored musician ladder (BAL-5). Declared,
    // so an undeclared new field still fails.
    const NON_FIELD_BUMPS = [53, 54, 59];
    const latestCarveOut = Math.max(...CARVE_OUTS.map((c) => c.version));
    for (let v = latestCarveOut + 1; v <= STATE_VERSION; v++) {
      expect(NON_FIELD_BUMPS).toContain(v);
    }
    expect(new Set(CARVE_OUTS.map((c) => c.path)).size).toBe(CARVE_OUTS.length);
  });

  it.each(CARVE_OUTS)('v$version keeps $path', ({ path, value, build }) => {
    const saved = build();
    // The field really is set going in — otherwise the assertion below could
    // pass against a state that never carried it.
    expect(at(saved, path)).toEqual(value);

    // Serialize/parse first: this is what actually reaches disk, and a field
    // holding `undefined` would vanish here rather than at the merge.
    const parsed = JSON.parse(JSON.stringify(saved)) as Record<string, unknown>;
    expect(at(loadMerge(parsed), path)).toEqual(value);
  });

  it.each(CARVE_OUTS)('v$version is absent from initialGameState, as a carve-out must be', ({ path }) => {
    // The defining property: stored default `undefined`, so no backfill and no
    // `repairGameState` mirror. It is also WHY the merge could erase it — the
    // old whitelist loop iterated exactly these defaults.
    //
    // Checked at the OWNING object rather than the leaf, because a leaf inside
    // an array element (grandchildren, careerHistory.title) has no default
    // object to look at when the array is empty.
    const leaf = path.split('.').pop()!;
    const owner = path.split('.').slice(0, -1);
    if (owner.some((seg) => Number.isInteger(Number(seg)))) return; // array-element field
    const defaults = owner.reduce<unknown>(
      (acc, key) => (acc as Record<string, unknown> | undefined)?.[key],
      initialGameState as unknown,
    );
    if (defaults === undefined) return; // whole sub-object is itself the carve-out
    expect(leaf in (defaults as Record<string, unknown>)).toBe(false);
  });
});

/**
 * The stages the table skips. One field per shape, because these run the real
 * storage layer and are correspondingly slower:
 *
 *   settings-scoped  → `settings.lastNoFillGrantWeek`, the v28 marker whose
 *                      erasure reopened a live exploit.
 *   top-level        → `lifeStartWeek`, the v43 baseline three bugs came from.
 *   nested in array  → `family.children[0].grandchildren`, the v34 field a
 *                      deep-clone in `repairGameState` could plausibly drop.
 */
describe('a full save → envelope → load → migrate → repair round trip', () => {
  const SLOT_KEY = 'save_slot_7';

  beforeEach(() => {
    store.clear();
  });

  const roundTrip = async (state: GameState): Promise<GameState> => {
    const written = await doubleBufferSave(SLOT_KEY, createSaveEnvelope(JSON.stringify(state)));
    expect(written.success).toBe(true);

    const read = await doubleBufferLoad(SLOT_KEY);
    expect(read.data).toBeTruthy();

    // `doubleBufferLoad` hands back the persisted ENVELOPE; unwrapping it is
    // what verifies the CRC32 + HMAC, so a field that survived the write but
    // corrupted the payload would fail here rather than at the assertion.
    const envelope = decodePersistedSaveEnvelope(read.data!);
    expect(envelope.valid).toBe(true);
    expect(envelope.format).toBe('v2');

    const parsed = JSON.parse(envelope.data!) as Record<string, unknown>;

    const migrated = runMigrations(parsed);
    expect(migrated.errors).toEqual([]);
    expect(migrated.versionFromFuture).toBeFalsy();

    // Mutates in place and only writes its clone back when it actually repaired
    // something; either way the carve-out must still be on the object after.
    repairGameState(migrated.state);

    return loadMerge(migrated.state as Record<string, unknown>);
  };

  it('keeps settings.lastNoFillGrantWeek (v28) - the marker that closes the restart farm', async () => {
    const out = await roundTrip(
      createTestGameState({ settings: { lastNoFillGrantWeek: 3_777 }, version: STATE_VERSION }),
    );
    expect(out.settings.lastNoFillGrantWeek).toBe(3_777);
  });

  it('keeps the v57 carve-outs through the real storage layer (age offset, prefs, orb, ribbon)', async () => {
    const s = createTestGameState({ version: STATE_VERSION });
    const out = await roundTrip({
      ...s,
      ageOffsetWeeks: 520,
      deathRibbonPaidForLife: 'lineage-y:2',
      settings: {
        ...s.settings,
        lastAdVitalityGrantWeek: 3_701,
        notificationPrefs: { showWarnings: false },
      },
    });
    expect(out.ageOffsetWeeks).toBe(520);
    expect(out.deathRibbonPaidForLife).toBe('lineage-y:2');
    expect(out.settings.lastAdVitalityGrantWeek).toBe(3_701);
    expect(out.settings.notificationPrefs).toEqual({ showWarnings: false });
  });

  it('keeps prestige.paidRewardIds (v60) - the ledger that makes chapter gems pay once', async () => {
    const s = createTestGameState({ version: STATE_VERSION });
    const out = await roundTrip({
      ...s,
      prestige: { ...s.prestige!, paidRewardIds: ['chapter:chapter_1', 'first-prestige'] },
    });
    expect(out.prestige?.paidRewardIds).toEqual(['chapter:chapter_1', 'first-prestige']);
  });

  it('a v59 save migrates to v60 without the ledger being invented', async () => {
    const s = createTestGameState({ version: 59 });
    const out = await roundTrip(s);
    expect(out.version).toBe(STATE_VERSION);
    expect(out.prestige?.paidRewardIds).toBeUndefined();
  });

  it('keeps history (v61) through the real storage layer', async () => {
    const s = createTestGameState({ version: STATE_VERSION });
    const history = { netWorth: [[3_000, 12_345], [3_001, 12_500]] as [number, number][], health: [[3_001, 77]] as [number, number][] };
    const out = await roundTrip({ ...s, history });
    expect(out.history).toEqual(history);
  });

  it('a v60 save migrates to v61 without a history being invented', async () => {
    const s = createTestGameState({ version: 60 });
    const out = await roundTrip(s);
    expect(out.version).toBe(STATE_VERSION);
    expect(out.history).toBeUndefined();
  });

  it('keeps lifeStartWeek (v43) - the baseline `weeksInThisLife` reads', async () => {
    const out = await roundTrip(
      createTestGameState({ lifeStartWeek: 364, weeksLived: 3_000, version: STATE_VERSION }),
    );
    expect(out.lifeStartWeek).toBe(364);
  });

  it('keeps grandchildren (v34) - a carve-out nested inside an array element', async () => {
    const s = createTestGameState({ version: STATE_VERSION });
    const withHeir: GameState = {
      ...s,
      family: {
        ...s.family,
        children: [
          {
            id: 'child-1',
            name: 'Ada',
            type: 'child',
            relationshipScore: 70,
            personality: 'curious',
            gender: 'female',
            age: 8,
            grandchildren: [{ id: 'gc-1', name: 'Nia', birthWeeksLived: 3_777 }],
          },
        ],
      },
    };

    const out = await roundTrip(withHeir);
    expect(out.family.children[0]?.grandchildren).toEqual([
      { id: 'gc-1', name: 'Nia', birthWeeksLived: 3_777 },
    ]);
  });

  it('v44 → v45 migration keeps rapport and conversationCooldowns absent (carve-outs)', async () => {
    // A v44 save with a Spark match but without the v45 fields, passed through
    // the migration and load path to assert both fields remain absent.
    const v44state = createTestGameState({ version: 44 });
    if (!v44state.sparkApp) {
      throw new Error('v44 → v45 test: base state has no sparkApp');
    }
    const withMatch: GameState = {
      ...v44state,
      sparkApp: {
        ...v44state.sparkApp,
        matches: [
          {
            id: 'spm-v44',
            profileId: '2',
            matchedWeek: 3_000,
            superLiked: false,
            promoted: false,
            // Deliberately NO rapport or conversationCooldowns — that is the test.
          },
        ],
      },
      version: 44,
    };

    const out = await roundTrip(withMatch);
    expect(out.version).toBe(STATE_VERSION);
    expect(out.sparkApp?.matches[0]?.rapport).toBeUndefined();
    expect(out.sparkApp?.matches[0]?.conversationCooldowns).toBeUndefined();
  });
});
