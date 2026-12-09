/**
 * Pure-function game state builder for onboarding.
 *
 * Extracted from Perks.tsx lines 302-470 — constructs the initial GameState
 * from onboarding selections (scenario, identity, perks, mindset).
 */

import { WEEKS_PER_YEAR, WEEKS_PER_MONTH, computeWeeksLived } from '@/lib/config/gameConstants';
import { mintId } from '@/utils/uniqueId';
import type { MindsetId } from '@/lib/mindset/config';
import { perks as perksCatalog } from './perksData';
import { NEWBORN_BOND } from '@/lib/parenting/parentingLogic';
import { scenarioStartEffects } from '@/lib/mindset/characterTraits';
import { applyAccountUnlocksToNewLife } from '@/lib/prestige/accountEntitlements';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScenarioStart {
  age: number;
  cash: number;
  education?: string | string[];
  items?: string[];
  traits?: string[];
  hasChild?: boolean;
  childAge?: number;
  noChildren?: boolean;
  /** Challenge override of the template's starting reputation (perks add on top). */
  reputation?: number;
  /** Challenge overrides of the template's starting vitals (perks add on top). */
  stats?: { health?: number; happiness?: number; energy?: number };
}

export interface OnboardingScenario {
  id: string;
  start: ScenarioStart;
  [key: string]: unknown;
}

export interface BuildGameStateParams {
  /** The base template game state (initialGameState). */
  initialGameState: any;
  /** Current STATE_VERSION for save compatibility. */
  stateVersion: number;
  /** Onboarding selections. */
  firstName: string;
  lastName: string;
  sex: 'male' | 'female' | 'random';
  sexuality: 'straight' | 'gay' | 'bi';
  avatarId?: string;
  /** Encoded AvatarConfig (lib/avatar/encode). */
  avatar?: string;
  scenario: OnboardingScenario;
  challengeScenarioId?: string;
  selectedPerks: string[];
  permanentPerks: string[];
  /**
   * Account-level banking unlocks bought as non-consumables in ANY slot
   * (IAPService.loadAccountUnlocks). Optional: omitted = none. MON-2 / D2.
   */
  accountUnlocks?: readonly string[];
  selectedMindset: MindsetId | null;
  /** Chosen Life Ambition id (lib/ambitions). Optional — undefined = freeform life. */
  ambitionId?: string;
  /**
   * Pace for this life. Optional, and an omitted value is written as an ABSENT
   * key rather than `'classic'` — see the note where it is applied.
   */
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Resolve "random" sex to a concrete value. */
export function resolveRandomSex(sex: 'male' | 'female' | 'random'): 'male' | 'female' {
  if (sex === 'random') return Math.random() < 0.5 ? 'male' : 'female';
  return sex;
}

/** Determine seeking gender based on resolved sex and sexuality. */
export function computeSeekingGender(
  resolvedSex: 'male' | 'female',
  sexuality: 'straight' | 'gay' | 'bi'
): 'male' | 'female' {
  if (sexuality === 'straight') return resolvedSex === 'male' ? 'female' : 'male';
  if (sexuality === 'gay') return resolvedSex;
  // bi — default to opposite
  return resolvedSex === 'male' ? 'female' : 'male';
}

/** Map scenario item IDs to actual game item IDs. */
const ITEM_ID_MAP: Record<string, string> = {
  smartphone: 'smartphone',
  computer: 'computer',
  business_suit: 'suit',
  suit: 'suit',
  gym_membership: 'gym_membership',
  bike: 'bike',
  basic_camera: 'camera',
  driver_license: 'driver_license',
};

/** Map scenario education names to game education IDs (keys are lower-cased so
 *  both life-path 'College' and challenge 'college' resolve the same). */
const EDUCATION_MAP: Record<string, string> = {
  college: 'business_degree',
};

/** Display names for seeded educations (mirrors the EducationApp catalog). */
const EDUCATION_NAME_MAP: Record<string, string> = {
  business_degree: 'Business Degree',
};

/** GPA recorded for degrees granted by a scenario ("solid" band). */
const SEEDED_EDUCATION_GPA = 3.0;

export function mapScenarioItemIds(scenarioItems: string[]): string[] {
  return scenarioItems.map((sid) => ITEM_ID_MAP[sid] || sid).filter(Boolean);
}

/**
 * Re-exported from `lib/config/gameConstants`, which is where it now lives so
 * the prestige heir path can share it — `lib/` cannot import from `src/`.
 * Kept exported here because callers and tests already import it from this
 * module, and two definitions of this number is exactly the divergence that
 * left heirs with `weeksLived: 0` at age 20.
 */
export { computeWeeksLived };

function clampBoundedStat(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/**
 * Create a random child for the single-parent scenario.
 *
 * `bondBonus` is the Caring scenario trait's head start on the child's bond
 * (`SCENARIO_TRAIT_EFFECTS`), added to `NEWBORN_BOND` and capped at 100.
 */
export function buildChildForSingleParent(childAge: number, bondBonus = 0): any {
  const childNames = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Avery', 'Quinn', 'Sage', 'River'];
  const childGenders: ('male' | 'female')[] = ['male', 'female'];
  const personalities = ['Playful', 'Curious', 'Energetic', 'Sweet', 'Adventurous'];

  return {
    id: `child_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    name: childNames[Math.floor(Math.random() * childNames.length)],
    type: 'child' as const,
    // R3-F5: headroom, so parenting actions are not clamped away on arrival.
    relationshipScore: Math.min(100, NEWBORN_BOND + Math.max(0, bondBonus)),
    personality: personalities[Math.floor(Math.random() * personalities.length)],
    gender: childGenders[Math.floor(Math.random() * childGenders.length)],
    age: childAge,
    datesCount: 0,
    educationLevel: 'none',
    careerPath: undefined,
    savings: 0,
  };
}

// ---------------------------------------------------------------------------
// Main builder
// ---------------------------------------------------------------------------

/**
 * Build a complete initial game state from onboarding selections.
 *
 * This is a pure function (aside from random child/sex generation).
 * All dependencies are injected via params.
 */
/**
 * The sex encoded in a LEGACY starter-face id (`m3`, `f11`).
 *
 * The character creator no longer writes `avatarId` - a new life carries a
 * concrete sex and an encoded avatar config instead. This survives only for
 * onboarding drafts persisted by an older build, which can still be sitting in
 * AsyncStorage when a player updates mid-flow. Inlined here rather than
 * imported, because `utils/facePool` and its portrait assets are gone.
 */
function sexFromLegacyAvatarId(avatarId: string | undefined | null): 'male' | 'female' | undefined {
  if (typeof avatarId !== 'string') return undefined;
  const match = /^([mf])\d+$/.exec(avatarId.trim().toLowerCase());
  if (!match) return undefined;
  return match[1] === 'f' ? 'female' : 'male';
}

/**
 * The Pulse identity a new life starts with, derived from the character's
 * name. `initialGameState.userProfile` carries the template `@player` /
 * `Player`, and nothing replaced it, so every life posted as "@player"
 * (PLAY-9). An empty name keeps the template values.
 */
export function deriveSocialIdentity(
  firstName: string | undefined,
  lastName: string | undefined,
): { handle: string; username: string; displayName: string } {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();
  const displayName = `${first} ${last}`.trim();
  const username = `${first}${last}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  if (!username) return { handle: '@player', username: 'player', displayName: displayName || 'Player' };
  return { handle: `@${username}`, username, displayName };
}

export function buildNewGameState(params: BuildGameStateParams): any {
  const {
    initialGameState,
    stateVersion,
    firstName,
    lastName,
    sex,
    sexuality,
    scenario,
    challengeScenarioId,
    selectedPerks,
    permanentPerks,
    accountUnlocks,
    selectedMindset,
    avatarId,
    avatar,
    ambitionId,
  } = params;

  // A picked avatar's sex wins over "random" so appearance and gameplay agree.
  const resolvedSex = sexFromLegacyAvatarId(avatarId) ?? resolveRandomSex(sex);
  const seekingGender = computeSeekingGender(resolvedSex, sexuality);
  const scenarioItems = scenario.start.items || [];
  const mappedItemIds = mapScenarioItemIds(scenarioItems);
  const weeksLived = computeWeeksLived(scenario.start.age);

  // Scenario traits (fit, smart, criminal_record, caring, ...) used to be
  // written to `activeTraits` and read by nothing, while the Home Traits panel
  // described bonuses for them. Their START effects are applied here, through
  // fields the game already reads (fitness, the criminal record, a crime skill,
  // the child's bond); their ongoing street-job effects are read from
  // `activeTraits` by getStreetJobTerms. One table: SCENARIO_TRAIT_EFFECTS.
  const traitStart = scenarioStartEffects(scenario.start.traits);

  // Build family + relationships (handles single-parent and noChildren scenarios)
  const { family, relationships } = buildFamilyAndRelationships(
    initialGameState,
    scenario.start,
    traitStart.childBond,
  );

  // Aggregate every selected perk's statBoosts from the catalog. Previously
  // only legacy_builder and astute_planner were applied via inline checks;
  // the other 18 perks were tracked as flags but never contributed their
  // advertised stat bonuses (iron_will, lucky_charm, trust_fund, etc.
  // were essentially cosmetic). Permanent perks earn the same boosts.
  const perkStatBoosts: Record<string, number> = {};
  // De-duplicated: a perk that is both permanent and in the draft's selection
  // (a stale draft, or one bought after it was picked) is ONE perk, and used
  // to pay its boosts twice - a Trust Fund started a life on $30,000.
  const allActivePerkIds = Array.from(new Set([...permanentPerks, ...selectedPerks]));
  for (const perkId of allActivePerkIds) {
    const perk = perksCatalog.find((p) => p.id === perkId);
    if (!perk?.effects?.statBoosts) continue;
    for (const [key, value] of Object.entries(perk.effects.statBoosts)) {
      perkStatBoosts[key] = (perkStatBoosts[key] || 0) + (value as number);
    }
  }

  // A challenge's starting reputation and vitals (Health Recovery starts at
  // 15 health, Redemption Arc at 0 reputation, ...) REPLACE the template's
  // value; perks then add on top. These used to be dropped on the way from
  // the challenge card to here, so every challenge started as an ordinary life.
  const templateStats = initialGameState.stats;
  const startOverride = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const baseStats = {
    ...templateStats,
    reputation: startOverride(scenario.start.reputation, templateStats.reputation),
    health: startOverride(scenario.start.stats?.health, templateStats.health),
    happiness: startOverride(scenario.start.stats?.happiness, templateStats.happiness),
    energy: startOverride(scenario.start.stats?.energy, templateStats.energy),
  };
  const newState: any = {
    ...initialGameState,
    stats: {
      ...templateStats,
      money: scenario.start.cash + (perkStatBoosts.money || 0),
      reputation: clampBoundedStat(baseStats.reputation + (perkStatBoosts.reputation || 0)),
      energy: clampBoundedStat(baseStats.energy + (perkStatBoosts.energy || 0)),
      health: clampBoundedStat(baseStats.health + (perkStatBoosts.health || 0)),
      happiness: clampBoundedStat(baseStats.happiness + (perkStatBoosts.happiness || 0)),
      fitness: clampBoundedStat(baseStats.fitness + (perkStatBoosts.fitness || 0) + traitStart.fitness),
    },
    // Criminal Record: the record system (hiring penalty, crime-job gates)
    // reads `criminalLevel`, so the record is a starting level, never lower
    // than the template's.
    ...(traitStart.criminalLevel !== null
      ? { criminalLevel: Math.max(initialGameState.criminalLevel ?? 1, traitStart.criminalLevel) }
      : {}),
    // Smart: a head start in a crime skill (its job odds and talent points).
    ...(Object.keys(traitStart.crimeSkillLevels).length > 0
      ? {
          crimeSkills: Object.fromEntries(
            Object.entries(initialGameState.crimeSkills ?? {}).map(([id, skill]: [string, any]) => {
              const level = (traitStart.crimeSkillLevels as Record<string, number | undefined>)[id];
              return [id, typeof level === 'number' ? { ...skill, level: Math.max(skill?.level ?? 1, level) } : skill];
            }),
          ),
        }
      : {}),
    weeksLived,
    // The baseline for "weeks into THIS life" (v43). Stamped here because this
    // is the one place that knows the life is starting; deriving it later is
    // impossible once `weeksLived` has moved.
    lifeStartWeek: weeksLived,
    // Event-spacing baseline, for the same reason (absent reads as 0, so an
    // age-25 start looked 364 weeks into a drought and got a forced event).
    lastEventWeeksLived: weeksLived,
    // A fresh lineage per new game. `initialGameState.lineageId` is the literal
    // 'initial-lineage' and nothing ever replaced it, so the per-life salt
    // (`lifeSalt`, utils/seededRoll.ts) that seeds diseases, events, the stock
    // tape and the pre-rolled tick draws was ONE constant for every life -
    // every Quick Start rolled the same illness on the same week. Program 8.
    lineageId: mintId('life'),
    week: (weeksLived % WEEKS_PER_MONTH) + 1,
    // Same 1-4 week-of-month cycle as the sibling `week` above. This used to
    // take the modulus by WEEKS_PER_YEAR, which only stayed inside the 1-4
    // range because computeWeeksLived returns a multiple of 52 for integer
    // starting ages - a fractional age would have written date.week up to 52.
    date: { ...initialGameState.date, age: scenario.start.age, week: (weeksLived % WEEKS_PER_MONTH) + 1 },
    educations: (() => {
      const existing: any[] = initialGameState.educations.map((e: any) => {
        const eduFromScenario = scenario.start.education;
        if (!eduFromScenario) return e;
        const wanted = Array.isArray(eduFromScenario) ? eduFromScenario : [eduFromScenario];
        const mappedWanted = wanted
          .map((w) => EDUCATION_MAP[w.toLowerCase()] || w)
          .filter((w) => w.toLowerCase() !== 'dropout');
        if (mappedWanted.length > 0 && mappedWanted.includes(e.id)) {
          return {
            ...e,
            completed: true,
            weeksRemaining: undefined,
            gpa: e.gpa ?? SEEDED_EDUCATION_GPA,
            name: e.name ?? EDUCATION_NAME_MAP[e.id] ?? e.id,
          };
        }
        return e;
      });
      // BUGFIX: initialGameState.educations is empty by design - the player
      // grows the list by enrolling in school during gameplay. Scenarios that
      // advertise "Start with X education" (corporate_intern → College, etc.)
      // were silently no-oping because the `.map` had nothing to mark complete.
      // Append any scenario-requested education that isn't already in the list.
      const eduFromScenario = scenario.start.education;
      if (eduFromScenario) {
        const wanted = Array.isArray(eduFromScenario) ? eduFromScenario : [eduFromScenario];
        const mappedWanted = wanted
          .map((w) => EDUCATION_MAP[w.toLowerCase()] || w)
          .filter((w) => w.toLowerCase() !== 'dropout');
        for (const eduId of mappedWanted) {
          if (!existing.find((e) => e.id === eduId)) {
            existing.push({
              id: eduId,
              name: EDUCATION_NAME_MAP[eduId] || eduId,
              description: '',
              cost: 0,
              duration: 0,
              completed: true,
              gpa: SEEDED_EDUCATION_GPA,
            });
          }
        }
      }
      return existing;
    })(),
    userProfile: {
      ...initialGameState.userProfile,
      ...deriveSocialIdentity(firstName, lastName),
      firstName,
      lastName,
      sex: resolvedSex,
      sexuality,
      avatarId,
      avatar,
      gender: resolvedSex,
      seekingGender,
    },
    perks: {
      ...permanentPerks.reduce((acc: any, id: string) => ({ ...acc, [id]: true }), {}),
      ...selectedPerks.reduce((acc: any, id: string) => ({ ...acc, [id]: true }), {}),
    },
    mindset: selectedMindset
      ? { activeTraitId: selectedMindset, traits: [selectedMindset] }
      : undefined,
    scenarioId: scenario.id,
    challengeScenarioId,
    // Life Ambition - the chosen lifelong goal (or undefined for a freeform life).
    // Milestone tracking + payoff flag start clean so progress accrues over the life.
    ambitionId: ambitionId || undefined,
    // Pace for this life. `'story'` is written; anything else is written as
    ambitionCompletedMilestones: [],
    ambitionRewardClaimed: false,
    activeTraits: scenario.start.traits || [],
    items: initialGameState.items.map((i: any) => {
      if (mappedItemIds.includes(i.id)) return { ...i, owned: true };
      return i;
    }),
    hasPhone: scenarioItems.includes('smartphone') || mappedItemIds.includes('smartphone'),
    // "Driver License" is not an inventory item - no catalogue entry exists,
    // so the ITEM_ID_MAP route was a no-op and the Real Estate Hustler
    // scenario's advertised license was never granted. The game's actual
    // license state is the `hasDriversLicense` flag (the same one the
    // starting-vehicle prestige bonus sets), so grant THAT.
    hasDriversLicense: scenarioItems.includes('driver_license'),
    family,
    relationships,
    version: stateVersion,
  };

  // Real-money banking unlocks are bought for the ACCOUNT, not the slot: a New
  // Game in another slot used to start without them (MON-2 / D2).
  applyAccountUnlocksToNewLife(newState, accountUnlocks ?? []);

  return newState;
}

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

function buildFamilyAndRelationships(
  initialGameState: any,
  scenarioStart: ScenarioStart,
  childBondBonus = 0,
): { family: any; relationships: any[] } {
  const baseFamily = { ...initialGameState.family };
  // SOC-12: the template parents (45 / 47) are authored for an 18-year-old.
  // Copied unchanged, a 30-year-old start had a mother who gave birth at 15.
  // They age with the starting age, so the gap between generations holds.
  const yearsPastEighteen = Math.max(0, Math.floor((scenarioStart.age || 18) - 18));
  const baseRelationships = (initialGameState.relationships || []).map((rel: any) =>
    rel?.type === 'parent' && typeof rel.age === 'number' && yearsPastEighteen > 0
      ? { ...rel, age: rel.age + yearsPastEighteen }
      : rel,
  );

  if (scenarioStart.noChildren) {
    return {
      family: { ...baseFamily, children: [] },
      relationships: baseRelationships.filter((rel: any) => rel.type !== 'child'),
    };
  }

  if (scenarioStart.hasChild) {
    const child = buildChildForSingleParent(scenarioStart.childAge || 3, childBondBonus);
    return {
      family: { ...baseFamily, children: [child] },
      relationships: [...baseRelationships, child],
    };
  }

  return { family: baseFamily, relationships: baseRelationships };
}
