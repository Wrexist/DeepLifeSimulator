import type { GameState, GameStats } from '@/contexts/game/types';
import { marketCrash, sideGig, earningsReport } from './economy';
import { getSeasonalEvents } from './seasonalEvents';
import { economyEventTemplates, shouldTriggerEconomicEvent, generateEconomicEvent, getCurrentEconomicState } from './economyEvents';
import { personalCrisisEventTemplates } from './personalCrises';
import { friendSupportEventTemplates } from './friendSupportEvents';
import { enhancedEventTemplates } from './enhancedEvents';
import { lifeMilestoneEventTemplates } from './lifeMilestoneEvents';
import { legalEventTemplates } from './legalEvents';
import { inboxEventTemplates } from './inboxEvents';
import { careerEventTemplates } from './careerEvents';
import { travelEventTemplates } from './travelEvents';
import { ancestorEventTemplates } from './ancestorEvents';
import { nearMissEventTemplates } from './nearMissEvents';
import { fameEventTemplates } from './fameEvents';
import { secretEventTemplates } from './secretEvents';
import { hobbyEventTemplates } from './hobbyEvents';
import { childhoodEventTemplates } from './childhoodEvents';
import { parentEventTemplates } from './parentEvents';
import { midlifeEventTemplates } from './midlifeEvents';
import { seniorEventTemplates } from './seniorEvents';
import { wealthEventTemplates } from './wealthEvents';
import { POLICIES } from '@/lib/politics/policies';
import { getEventFrequencyModifier } from '@/lib/prestige/applyQOLBonuses';
import {
  EVENT_MIN_GAP_EARLY,
  EVENT_MIN_GAP_MID,
  EVENT_MIN_GAP_LATE,
  EARLY_GAME_THRESHOLD_WEEKS,
  EARLY_GAME_PITY_THRESHOLD,
  EARLY_GAME_EVENT_CHANCE,
  POVERTY_MONEY_THRESHOLD,
} from '@/lib/config/gameConstants';
import { logger } from '@/utils/logger';
import { makeLifeRoll } from '@/utils/seededRoll';
import { payloadRoll, pickSeeded } from './seededPayload';
import { netWorth } from '@/lib/progress/achievements';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import { ADULTHOOD_AGE } from '@/lib/config/gameConstants';
import { initializeConsequenceState } from '@/lib/lifeMoments/consequenceTracker';
import { PITY_THRESHOLD_WEEKLY_EVENTS } from '@/lib/randomness/randomnessConstants';
import type { KarmaDimension } from '@/lib/karma/karmaSystem';
import { friendsOf, chosenCompanyOf } from './socialCircle';
import { livingPets } from '@/lib/pets/lifecycle';

export interface EventChoiceEffects {
  /** Flat amount. Also the FLOOR when `moneyPct` is set. Sign carries. */
  money?: number;
  /**
   * Fraction of net worth this choice is worth, e.g. `0.01` for 1%.
   *
   * Omit for a flat effect — every existing template does, so scaling is a
   * no-op until a template opts in. When set, the resolved amount is the larger
   * of `money` and `netWorth * moneyPct`, so an early-game player still sees
   * the hand-tuned figure and a wealthy one sees something they can feel.
   * Bounded by MAX_EVENT_NET_WORTH_FRACTION regardless of what is declared —
   * see lib/events/moneyScaling.ts.
   */
  moneyPct?: number;
  stats?: Partial<GameStats>;
  relationship?: number; // change to specific relation if relationId provided
  pet?: { hunger?: number; happiness?: number; health?: number };
  policy?: string; // Policy ID that gets enacted
  /**
   * `policy` passed over the player's No vote or abstention. The law still
   * enacts; the party gives them no standing for a bill they did not back.
   */
  policyPassedWithoutPlayer?: boolean;
  /**
   * Policy ID this choice repeals: removed from `policiesEnacted` and
   * `activePolicies`, and `activePolicyEffects` is re-aggregated without it -
   * the mirror of `policy` (LIFE-5). The `policy_backlash` "Repeal the policy"
   * choice used to pay its reputation and approval and leave the law in force.
   */
  repealPolicy?: string;
  approvalRating?: number; // Change to political approval rating
  policyInfluence?: number; // Change to policy influence
  /** Karma change applied when this choice is selected */
  karma?: { dimension: KarmaDimension; amount: number; reason: string };
  /**
   * Dirty dollars this choice adds to `politics.pac.lifetimeDirtyUSD`, the one
   * corruption currency `scandalProbability` reads (CLAUDE.md v47). Set on a
   * bribe so the money carries the same scandal heat as laundered PAC money
   * instead of arriving clean (EVT-15).
   */
  politicalDirtyUSD?: number;
  /**
   * Dollars credited to `politics.campaignFunds` - the campaign's pot, not
   * the player's wallet. A fundraiser raises money for the campaign; it used
   * to pay `money` straight into cash (2026-10-23 owner decision D4). Applied
   * by `creditCampaignFunds` (lib/politics/campaignFunds.ts); a no-op for a
   * player with no `politics` record.
   */
  campaignFunds?: number;
}

/**
 * The side effects a choice can request that are NOT expressible as
 * `EventChoiceEffects` — each one is executed by a named branch in
 * `contexts/game/GameActionsContext.tsx` (`applyEventChoice`, ~:3711-3800).
 *
 * A UNION, not `string` (2026-08-16 audit M18). As a free-form string the field
 * was a silent no-op contract: a template could ask for `'grant_scholarship'`,
 * compile, ship, and simply do nothing at run time, because the consumer only
 * matches four literals. The union makes the producer side fail the type check
 * instead. Every member here has a handler, and every handler has a member —
 * verified by grepping producers across `lib/events/` against the consumer's
 * comparisons; adding a member without wiring the handler re-opens the hole.
 */
export type EventSpecial =
  | 'grant_free_education'
  | 'add_disease'
  | 'fire_from_job'
  | 'add_career_warning'
  | 'lose_vehicle'
  | 'damage_vehicle'
  /** Partner capital put into `companyId`'s upgrades (EVT-1). */
  | 'invest_in_company'
  /** A legal team kills the newest survivable political scandal (EVT-15). */
  | 'clear_political_scandal';

export interface EventChoice {
  id: string;
  text: string;
  effects: EventChoiceEffects;
  special?: EventSpecial; // STABILITY FIX: Special effects (e.g., 'grant_free_education', 'add_disease')
  /**
   * Declarative sequel: picking this choice schedules the named event to
   * arrive `followUpDelayWeeks` (default 3) game-weeks later, through the
   * existing `pendingChainedEvents` pipeline. The id may name a
   * `FOLLOW_UP_EVENTS` entry or any registered pool template — sequel-only
   * templates register with `weight: 0` so they can never fire at random.
   *
   * HISTORY: this field shipped with the engine and had ZERO producers and
   * consumers until 2026-08-24 — authoring a sequel required hand-writing a
   * `stages[]` chain in this file, which is why only three chains existed
   * across ~400 templates. `resolveEvent` consumes it now
   * (`followUpFromChoice`, lib/events/lifeEvents.ts).
   */
  followUpEventId?: string;
  /** Weeks until the follow-up lands. Only read when `followUpEventId` is set. */
  followUpDelayWeeks?: number;
  // NOTE: an `EventChoice.chainId` field used to sit here — a per-choice chain
  // API that was never built (zero producers, zero consumers). Deleted
  // 2026-08-24 rather than left as a silent no-op contract; chains key off the
  // EVENT-level `chainId`/`chainStage` pair.
  diseaseId?: string; // Disease ID to add when special === 'add_disease'
  vehicleId?: string; // Vehicle removed ('lose_vehicle') or damaged ('damage_vehicle')
  /** Condition points taken off `vehicleId` when special === 'damage_vehicle'. */
  vehicleConditionLoss?: number;
  /** The company that receives the capital when special === 'invest_in_company'. */
  companyId?: string;
  /**
   * Partner capital, in dollars, when special === 'invest_in_company'. It goes
   * into the company, never the player's wallet: `investPartnerCapital` spends
   * it on that company's upgrades (a `Company` has no cash balance to hold it).
   */
  investmentUSD?: number;
  /**
   * The effects are a ROLLED outcome, decided when the event was generated.
   * The event screen previews every choice's effects, so a gamble showed its
   * answer before the player chose: `investment_tip` read "+$50,000" on one
   * branch and "-$50,000" on the other, which turned a fair double-or-nothing
   * into risk-free money every 26 weeks. Set on any choice whose effects come
   * from a roll; the screen then says "Outcome uncertain" instead.
   */
  outcomeHidden?: boolean;
  /**
   * Cash an `outcomeHidden` gamble puts at risk — the figure its own text
   * names ("Invest $2,000"). The rolled money cannot gate the choice without
   * revealing it, so affordability reads this instead
   * (`lib/events/choiceAffordability.ts`). A rolled loss must not exceed it.
   */
  stake?: number;
}

/**
 * Enhanced event choice with tradeoffs and hidden consequences
 * Extends the base EventChoice interface
 */
export interface EnhancedEventChoice extends EventChoice {
  // Visual tradeoff indicators (shown in UI)
  tradeoffs?: {
    gain: { stat: string; amount: number; label: string }[];
    lose: { stat: string; amount: number; label: string }[];
  };
  // Hidden consequences (long-term effects)
  hiddenConsequences?: Omit<import('@/lib/lifeMoments/types').HiddenConsequence, 'id' | 'eventId' | 'choiceId' | 'active' | 'weeksSinceCreated' | 'createdAt'>[];
  // Emotional weight indicator
  emotionalImpact?: 'low' | 'medium' | 'high';
  // Memory creation
  createsMemory?: boolean;
  memoryText?: string;
}

export interface WeeklyEvent {
  id: string;
  description: string;
  choices: EventChoice[];
  relationId?: string;
  chainId?: string; // ID of event chain this belongs to
  chainStage?: number; // Stage number in the chain (0-based)
  // NOTE: an event-level `followUpEventId` used to sit here — never produced,
  // never consumed. Deleted 2026-08-24; sequels are declared PER CHOICE
  // (EventChoice.followUpEventId), because which future arrives is exactly
  // what the choice decides.
  generatedAtWeeksLived?: number; // Absolute week generated; used for persistence hygiene
  /**
   * Which surface delivered this event. Absent means the blocking modal, which
   * is what every event did before mail existed — so an old save, or an event
   * from a template that knows nothing about routing, behaves exactly as it did.
   *
   * Set to `'mail'` at DELIVERY time (not on the template) by
   * `lib/events/routing.ts`, for the events whose own copy says they arrived as
   * a letter. Read it through that module's selectors rather than directly:
   * the event inbox and `WeeklyEventModal` must agree about which events they
   * own, and a second hand-rolled filter is how they would stop agreeing.
   */
  channel?: 'modal' | 'mail';
  /**
   * Absolute `weeksLived` after which an un-answered mail-routed event lapses
   * to its default choice. Only meaningful with `channel: 'mail'` — a modal
   * event cannot be deferred, so it cannot expire.
   */
  expiresAtWeek?: number;
  /**
   * DISPLAY-ONLY rarity, stamped from the template at pick time so the modal
   * can mark a genuinely uncommon find ("you found something rare" is the
   * discovery beat the event system never signalled — 2026-08-25 retention
   * audit). Deliberately NOT read by selection: weights and conditions decide
   * what fires; this only tells the player they hit one of the needles.
   * Appended optional data on a persisted object — no migration (the
   * `relationId` precedent).
   */
  rarity?: EventRarity;
}

/** See WeeklyEvent.rarity — labelling, never selection. */
export type EventRarity = 'rare' | 'legendary';

/**
 * Life-stage pack an event belongs to. Purely a SELECTION-WEIGHT tag: when a
 * tagged event is eligible (its `condition` — the strict age/status gate — has
 * already passed), the weekly picker boosts it so age-gated packs actually
 * surface out of the ~150-template generic pool instead of drowning in it.
 * NOT the player's stage (that's GameState.lifeStage) and NOT a gate itself.
 */
export type LifeStagePack = 'teen' | 'parent' | 'midlife' | 'senior';

export interface EventTemplate {
  id: string;
  category: 'economy' | 'health' | 'relationship' | 'general';
  weight: number | ((state: GameState) => number);
  condition?: (state: GameState) => boolean;
  generate: (state: GameState) => WeeklyEvent;
  /**
   * Age-gated life-stage pack tag (see LifeStagePack). Set on the childhood/teen,
   * parent, midlife and senior packs so the selector can lift their weight when
   * they match the player's current chapter.
   */
  lifeStageTag?: LifeStagePack;
  /**
   * A narrative one-shot: once this event appears in the life's `eventLog`, the
   * selector never picks it again in that life. For first-meeting / revelation
   * templates whose refiring breaks the fiction ("an old friend returns" — for
   * the first time, every time). Not for the transactional pool, where
   * repetition is fine and conditions already pace things.
   */
  oncePerLife?: boolean;
  /**
   * Display-only rarity label carried onto the generated WeeklyEvent at pick
   * time (see WeeklyEvent.rarity). Selection ignores it entirely.
   */
  rarity?: EventRarity;
  // v13+ Pulse: when present, the event should also surface inside the in-game
  // social platform (notification + trending hashtag injection). Decoupled
  // from `category` so non-economy fame events can still surface to Pulse.
  surface?: 'pulse_notification' | 'pulse_hashtag' | 'pulse_scandal';
  // v13+ Pulse: optional helper for surface='pulse_hashtag' so the surfacing
  // pipeline knows what tag to inject without parsing the description.
  pulseHashtag?: string;
}

/**
 * The payload-roll helpers now live in `./seededPayload`, a leaf module the
 * event PACKS can import too — `engine.ts` imports those packs, so a pack
 * importing a value back out of here would close a runtime cycle (H7b, second
 * pass). Re-exported under the same names so nothing else moved.
 */
export { payloadRoll, pickSeeded } from './seededPayload';

/** The car an event is about: the active vehicle, else the first one owned. */
function eventVehicle(state: GameState): { id: string; name: string } | undefined {
  const garage = Array.isArray(state.vehicles) ? state.vehicles : [];
  return garage.find(v => v?.id === state.activeVehicleId) ?? garage[0];
}

const jobBonus: EventTemplate = {
  id: 'job_bonus',
  category: 'economy',
  weight: 0.3,
  // "Your boss" - only somebody with a job has one (2026-10-21 audit).
  condition: state => !!state.currentJob,
  generate: () => ({
    id: 'job_bonus',
    description: 'Your boss offers a bonus for extra work hours.',
    choices: [
      {
        id: 'accept',
        text: 'Accept the extra work',
        effects: { money: 100, stats: { energy: -10, happiness: -5, reputation: 5 } },
      },
      {
        id: 'decline',
        text: 'Decline the offer',
        effects: { stats: { reputation: -2 } },
      },
    ],
  }),
};

const sickDay: EventTemplate = {
  id: 'sick_day',
  category: 'health',
  weight: 0.5,
  // Both choices are about a working day: the sick day costs the day's pay and
  // pushing through earns it. Without a job neither is true.
  condition: state => !!state.currentJob,
  generate: () => ({
    id: 'sick_day',
    description: 'You wake up feeling ill. What do you do?',
    choices: [
      { id: 'rest', text: 'Take a sick day', effects: { money: -50, stats: { health: 20, happiness: 5 } } },
      { id: 'work', text: 'Push through and work', effects: { money: 50, stats: { health: -15, happiness: -5 } } },
    ],
  }),
};

const unexpectedBill: EventTemplate = {
  id: 'unexpected_bill',
  category: 'economy',
  weight: 0.5,
  generate: () => ({
    id: 'unexpected_bill',
    description: 'An unexpected bill for $75 arrives.',
    choices: [
      { id: 'pay', text: 'Pay it immediately', effects: { money: -75 } },
      { id: 'delay', text: 'Delay payment', effects: { stats: { reputation: -5, happiness: -5 } } },
    ],
  }),
};

const lotteryWin: EventTemplate = {
  id: 'lottery_win',
  category: 'economy',
  weight: 0.2,
  // Lottery tickets are an adult purchase; 16-17 scenario starts exist.
  condition: state => (state.date?.age ?? ADULTHOOD_AGE) >= ADULTHOOD_AGE,
  generate: () => ({
    id: 'lottery_win',
    description: 'You win $200 in a local lottery!',
    choices: [
      { id: 'save', text: 'Save the money', effects: { money: 200 } },
      { id: 'spend', text: 'Throw a party', effects: { money: 100, stats: { happiness: 15 } }, followUpEventId: 'party_aftermath', followUpDelayWeeks: 3 },
    ],
  }),
};

const burglary: EventTemplate = {
  id: 'burglary',
  category: 'economy',
  weight: (state: GameState) => ((state.realEstate || []).some(r => r.owned) ? 0.1 : 0.4),
  generate: () => ({
    id: 'burglary',
    description: 'A burglary occurs at your place.',
    choices: [
      { id: 'police', text: 'Call the police', effects: { money: -20, stats: { reputation: 5 } } },
      { id: 'ignore', text: 'Do nothing', effects: { money: -100, stats: { happiness: -10 } } },
    ],
  }),
};

const policeRaid: EventTemplate = {
  id: 'police_raid',
  category: 'general',
  weight: 0.3,
  condition: state => state.wantedLevel > 0,
  generate: () => ({
    id: 'police_raid',
    description: 'Police raid your hideout.',
    choices: [
      { id: 'run', text: 'Attempt to run', effects: { stats: { energy: -10 } } },
      { id: 'surrender', text: 'Surrender', effects: { stats: { reputation: -5 } } },
    ],
  }),
};

const courtTrial: EventTemplate = {
  id: 'court_trial',
  category: 'general',
  weight: 0.2,
  // Somebody wanted and not already serving a sentence (2026-10-21 audit).
  condition: state => (state.wantedLevel ?? 0) > 0 && !((state.jailWeeks ?? 0) > 0),
  generate: () => ({
    id: 'court_trial',
    description: 'You are summoned for a court trial.',
    choices: [
      { id: 'plead', text: 'Plead guilty', effects: { money: -100 } },
      { id: 'fight', text: 'Fight the case', effects: { money: -200 } },
    ],
  }),
};

const friendNeedsHelp: EventTemplate = {
  id: 'friend_help',
  category: 'relationship',
  weight: 0.5,
  // Friends only - see lib/events/socialCircle.ts.
  condition: state => friendsOf(state).length > 0,
  generate: state => {
    const friends = friendsOf(state);
    if (!friends.length) return { id: 'friend_help', description: 'A friend reaches out.', choices: [{ id: 'skip', text: 'Continue', effects: {} }] };
    const roll = payloadRoll(state, 'friend_help');
    const friend = pickSeeded(friends, roll, 'friend');
    return {
      id: 'friend_help',
      description: `${friend.name} asks to borrow $50.`,
      relationId: friend.id,
      choices: [
        // Lending is a story with a second half - the loan comes back around
        // in ~6 weeks (friend_repays, a sequel-only template below). First
        // production use of the declarative `followUpEventId` API.
        { id: 'lend', text: 'Lend the money', effects: { money: -50, relationship: 10, stats: { happiness: 5 }, karma: { dimension: 'generosity', amount: 4, reason: 'Helped a friend in need' } }, followUpEventId: 'friend_repays', followUpDelayWeeks: 6 },
        { id: 'refuse', text: 'Refuse', effects: { relationship: -10, stats: { happiness: -5 }, karma: { dimension: 'generosity', amount: -3, reason: 'Refused to help a friend' } }, followUpEventId: 'friend_managed_alone', followUpDelayWeeks: 5 },
      ],
    };
  },
};

// Sequel to friend_help's "lend" (weight 0 = never fires at random; arrives
// only through the choice's `followUpEventId`). The outcome is a seeded roll -
// the sequel is guaranteed, the RESULT is not, which is where the story lives.
const friendRepays: EventTemplate = {
  id: 'friend_repays',
  category: 'relationship',
  weight: 0,
  generate: state => {
    const roll = payloadRoll(state, 'friend_repays');
    if (roll('repay-outcome') < 0.65) {
      return {
        id: 'friend_repays',
        description: 'The friend you lent $50 turns up with an envelope - $75, "for the wait", and dinner is on them.',
        choices: [
          { id: 'accept', text: 'Take it and catch up over dinner', effects: { money: 75, relationship: 8, stats: { happiness: 8 } } },
          { id: 'wave_off', text: 'Take back just the $50 - friends don\'t profit', effects: { money: 50, relationship: 12, stats: { happiness: 6 }, karma: { dimension: 'generosity', amount: 3, reason: 'Refused interest from a friend' } } },
        ],
      };
    }
    return {
      id: 'friend_repays',
      description: 'The friend you lent $50 has been avoiding your calls. When you finally meet, they can\'t pay it back - things have gotten worse for them.',
      choices: [
        { id: 'forgive', text: 'Tell them to forget the debt', effects: { relationship: 10, stats: { happiness: 3 }, karma: { dimension: 'generosity', amount: 5, reason: 'Forgave a friend\'s debt' } } },
        { id: 'insist', text: 'Insist on a repayment plan', effects: { money: 25, relationship: -12, stats: { happiness: -4 } } },
      ],
    };
  },
};

/** A partner with no engagement and no wedding booked. */
const isUncommittedPartner = (r: { type?: string; engagementWeek?: number; weddingPlanned?: unknown }) =>
  r.type === 'partner' && r.engagementWeek === undefined && !r.weddingPlanned;

const weddingEvent: EventTemplate = {
  id: 'wedding',
  category: 'relationship',
  weight: 0.2,
  // Only allow wedding consideration after week 36 and if a partner exists
  // TESTFLIGHT FIX: Use weeksLived for deterministic behavior (week 1-4 resets monthly)
  // Only for a couple with nothing already in motion. `resolveEvent` turns
  // "marry" into a real marriage (buildSpouseRecord), so firing this for a
  // player who is engaged or has a wedding booked through the Family tab
  // married them for $2,000 on the spot and discarded the planned wedding and
  // its paid deposit - and firing it for a married player would stage a
  // second wedding.
  condition: state =>
    weeksInThisLife(state) >= 36 &&
    !state.family?.spouse &&
    !!state.relationships?.some(isUncommittedPartner),
  generate: state => {
    const partner = state.relationships?.find(isUncommittedPartner);
    if (!partner) return { id: 'wedding', description: 'You think about the future.', choices: [{ id: 'wait', text: 'Continue', effects: {} }] };
    return {
      id: 'wedding',
      description: `You consider marrying ${partner.name}.`,
      relationId: partner.id,
      choices: [
        // Marrying earns its afterglow - a honeymoon callback two weeks on
        // (sequel-only template below, via the declarative followUpEventId API).
        { id: 'marry', text: 'Plan wedding ($2000)', effects: { money: -2000, relationship: 20, stats: { happiness: 15 } }, followUpEventId: 'honeymoon_glow', followUpDelayWeeks: 2 },
        { id: 'wait', text: 'Wait for now', effects: { relationship: -10, stats: { happiness: -5 } }, followUpEventId: 'partner_cools', followUpDelayWeeks: 4 },
      ],
    };
  },
};

// ── The sequel pack (2026-08-24) ────────────────────────────────────────────
// Nine follow-ups on high-frequency events, all through the declarative
// `followUpEventId` API and all weight 0 (sequel-only, never random). Mixed
// tones on purpose - a repaid favor, a bill coming due, a relationship
// cooling - because §15's point is anticipation, not reward drip. Seeded
// outcomes where uncertainty reads better than certainty.

// Sequel to gym_invite "join" (+4wk): one session becomes a habit - if you
// commit to it.
const trainingBuddy: EventTemplate = {
  id: 'training_buddy',
  category: 'health',
  weight: 0,
  generate: () => ({
    id: 'training_buddy',
    description: 'Your gym session stuck. Your friend wants to make it a weekly thing - same time, every week, no excuses.',
    choices: [
      { id: 'commit', text: 'Commit to weekly sessions', effects: { money: -40, stats: { fitness: 10, health: 5, energy: -8 }, relationship: 8 } },
      { id: 'sometimes', text: '"When I can make it"', effects: { stats: { fitness: 3 }, relationship: 2 } },
    ],
  }),
};

// Sequel to charity_event "donate" (+5wk): generosity gets noticed - the
// choice is whether you wanted it to be.
const charityRecognition: EventTemplate = {
  id: 'charity_recognition',
  category: 'general',
  weight: 0,
  generate: () => ({
    id: 'charity_recognition',
    description: 'The charity you gave to wants to feature you in their donor spotlight - photo, name, the works.',
    choices: [
      { id: 'spotlight', text: 'Accept the spotlight', effects: { stats: { reputation: 8, happiness: 4 } } },
      { id: 'anonymous', text: 'Ask to stay anonymous', effects: { stats: { happiness: 6 }, karma: { dimension: 'generosity', amount: 4, reason: 'Gave without wanting credit' } } },
    ],
  }),
};

// Sequel to mentor_offer "accept" (+4wk): a mentor is not a cheerleader.
const mentorsTest: EventTemplate = {
  id: 'mentors_test',
  category: 'general',
  weight: 0,
  generate: () => ({
    id: 'mentors_test',
    description: 'Your mentor hands you a project nobody else wants: "Show me what you do with the boring, hard thing."',
    choices: [
      { id: 'grind', text: 'Do it properly, however long it takes', effects: { stats: { energy: -15, reputation: 10, happiness: 3 } } },
      { id: 'shortcut', text: 'Do the visible half and polish it', effects: { stats: { energy: -5, reputation: 3 }, karma: { dimension: 'honesty', amount: -2, reason: 'Polished over the hard half' } } },
    ],
  }),
};

// Sequel to school_fees "pay" (+6wk): the fees bought something.
const reportCard: EventTemplate = {
  id: 'report_card',
  category: 'relationship',
  weight: 0,
  generate: state => {
    const roll = payloadRoll(state, 'report_card');
    const thriving = roll('grade') < 0.7;
    return {
      id: 'report_card',
      description: thriving
        ? 'A report card lands on the table, pushed proudly across it. The term you paid for went well - very well.'
        : 'A report card arrives, and the term was rough. The teacher\'s note asks for a meeting.',
      choices: thriving
        ? [
            { id: 'celebrate', text: 'Celebrate with a treat', effects: { money: -30, relationship: 8, stats: { happiness: 8 } } },
            { id: 'praise', text: 'Frame the praise, skip the sugar', effects: { relationship: 6, stats: { happiness: 5 } } },
          ]
        : [
            { id: 'meeting', text: 'Take the meeting, make a plan', effects: { stats: { energy: -8, happiness: -2 }, relationship: 8 } },
            { id: 'later', text: '"We\'ll sort it next term"', effects: { relationship: -6, stats: { happiness: -3 } } },
          ],
    };
  },
};

// Sequel to car_breakdown "fix" (+3wk): the $20 patch was a loan, not a repair.
const diyFixFails: EventTemplate = {
  id: 'diy_fix_fails',
  category: 'economy',
  weight: 0,
  generate: () => ({
    id: 'diy_fix_fails',
    description: 'The rattle is back, and it brought friends. Your roadside fix is coming apart at the worst possible spot.',
    choices: [
      { id: 'garage', text: 'Pay a garage to do it right ($150)', effects: { money: -150, stats: { happiness: 3 } } },
      { id: 'limp_on', text: 'Keep nursing it along', effects: { stats: { happiness: -6, energy: -5 } } },
    ],
  }),
};

// Sequel to lottery_win "spend" (+3wk): the party had an afterlife.
const partyAftermath: EventTemplate = {
  id: 'party_aftermath',
  category: 'relationship',
  weight: 0,
  generate: () => ({
    id: 'party_aftermath',
    description: 'Someone from your lottery party posts the photos. Half the neighborhood now thinks you throw the best nights in town.',
    choices: [
      { id: 'lean_in', text: 'Lean into the reputation', effects: { stats: { reputation: 6, happiness: 6 } } },
      { id: 'shrug', text: '"It was one party"', effects: { stats: { happiness: 3 } } },
    ],
  }),
};

// Sequel to wedding "wait" (+4wk): "not yet" is an answer, and they heard it.
const partnerCools: EventTemplate = {
  id: 'partner_cools',
  category: 'relationship',
  weight: 0,
  generate: state => {
    const partner = state.relationships?.find(r => r.type === 'partner' || r.type === 'spouse');
    const name = partner?.name ?? 'Your partner';
    return {
      id: 'partner_cools',
      relationId: partner?.id,
      description: `${name} has been quieter since the wedding talk stalled. Not angry - just further away.`,
      choices: [
        { id: 'date_night', text: 'Plan a proper night out ($200)', effects: { money: -200, relationship: 10, stats: { happiness: 6 } } },
        { id: 'talk', text: 'Talk honestly about the timing', effects: { relationship: 5, stats: { happiness: 2 } } },
        { id: 'let_drift', text: 'Give it space', effects: { relationship: -8, stats: { happiness: -4 } } },
      ],
    };
  },
};

// Sequel to friend_help "refuse" (+5wk): they managed without you, and both of
// you know it.
const friendManagedAlone: EventTemplate = {
  id: 'friend_managed_alone',
  category: 'relationship',
  weight: 0,
  generate: () => ({
    id: 'friend_managed_alone',
    description: 'The friend you turned down found the money elsewhere. They\'re fine now - and a shade cooler with you than before.',
    choices: [
      { id: 'apologize', text: 'Own it and apologize', effects: { relationship: 8, stats: { happiness: -2 }, karma: { dimension: 'loyalty', amount: 3, reason: 'Owned a refusal' } } },
      { id: 'move_on', text: 'Let it stay unspoken', effects: { relationship: -4 } },
    ],
  }),
};

// Sequel to street_festival "attend" (+2wk): a good day resurfaces.
const festivalPhoto: EventTemplate = {
  id: 'festival_photo',
  category: 'general',
  weight: 0,
  generate: () => ({
    id: 'festival_photo',
    description: 'A photographer\'s shot from the street festival is making the rounds - and you\'re right in the middle of it, mid-laugh.',
    choices: [
      { id: 'print', text: 'Order a print for the wall ($20)', effects: { money: -20, stats: { happiness: 9 } } },
      { id: 'save', text: 'Save it to your phone', effects: { stats: { happiness: 6 } } },
    ],
  }),
};

// Sequel to wedding's "marry" (weight 0 - arrives only as a follow-up). The
// warm-callback half of the pattern: not every sequel is a bill.
const honeymoonGlow: EventTemplate = {
  id: 'honeymoon_glow',
  category: 'relationship',
  weight: 0,
  generate: state => {
    const spouse = state.family?.spouse
      ?? state.relationships?.find(r => r.type === 'spouse' || r.type === 'partner');
    const name = spouse?.name ?? 'your partner';
    return {
      id: 'honeymoon_glow',
      relationId: spouse?.id,
      description: `The wedding photos arrive, and ${name} keeps catching your eye across the room. The two of you have been floating for weeks.`,
      choices: [
        { id: 'getaway', text: 'Book a weekend getaway ($400)', effects: { money: -400, relationship: 12, stats: { happiness: 14, energy: 5 } } },
        { id: 'frame', text: 'Frame the best photo for the wall', effects: { money: -40, relationship: 6, stats: { happiness: 8 } } },
        { id: 'savor', text: 'Just savor it', effects: { relationship: 4, stats: { happiness: 6 } } },
      ],
    };
  },
};

const schoolFees: EventTemplate = {
  id: 'school_fees',
  category: 'economy',
  weight: 0.3,
  condition: state => state.family?.children?.length > 0,
  generate: state => {
    const children = state.family?.children;
    if (!children?.length) return { id: 'school_fees', description: 'School fees are due.', choices: [{ id: 'skip', text: 'Continue', effects: {} }] };
    const child = pickSeeded(children, payloadRoll(state, 'school_fees'), 'child');
    return {
      id: 'school_fees',
      description: `${child.name}'s school fees of $100 are due.`,
      relationId: child.id,
      choices: [
        { id: 'pay', text: 'Pay fees', effects: { money: -100, relationship: 5, stats: { happiness: 5 } }, followUpEventId: 'report_card', followUpDelayWeeks: 6 },
        { id: 'skip', text: 'Skip payment', effects: { relationship: -15, stats: { happiness: -5 } } },
      ],
    };
  },
};

const carBreakdown: EventTemplate = {
  id: 'car_breakdown',
  category: 'economy',
  weight: 0.2,
  // A car the player owns (2026-10-21 audit: carless lives paid to repair one).
  condition: state => eventVehicle(state) !== undefined,
  generate: state => ({
    id: 'car_breakdown',
    description: `Your ${eventVehicle(state)?.name ?? 'car'} breaks down on the way ${state.currentJob ? 'to work' : 'into town'}.`,
    choices: [
      { id: 'repair', text: 'Pay $100 for repairs', effects: { money: -100, stats: { happiness: -5 } } },
      { id: 'fix', text: 'Try to fix it yourself', effects: { money: -20, stats: { health: -5, happiness: 5 } }, followUpEventId: 'diy_fix_fails', followUpDelayWeeks: 3 },
    ],
  }),
};

const foundWallet: EventTemplate = {
  id: 'found_wallet',
  category: 'general',
  weight: 0.2,
  generate: () => ({
    id: 'found_wallet',
    description: 'You find a wallet on the street.',
    choices: [
      { id: 'keep', text: 'Keep the cash', effects: { money: 40, stats: { reputation: -10 }, karma: { dimension: 'honesty', amount: -5, reason: 'Kept a found wallet' } } },
      { id: 'return', text: 'Return it to the owner', effects: { stats: { reputation: 10, happiness: 5 }, karma: { dimension: 'honesty', amount: 5, reason: 'Returned a found wallet' } } },
    ],
  }),
};

const charityEvent: EventTemplate = {
  id: 'charity_event',
  category: 'relationship',
  weight: 0.3,
  generate: () => ({
    id: 'charity_event',
    description: 'A charity asks for a $30 donation.',
    choices: [
      { id: 'donate', text: 'Donate', effects: { money: -30, stats: { reputation: 10, happiness: 5 }, karma: { dimension: 'generosity', amount: 5, reason: 'Donated to charity' } }, followUpEventId: 'charity_recognition', followUpDelayWeeks: 5 },
      { id: 'decline', text: 'Decline', effects: { stats: { reputation: -5 }, karma: { dimension: 'generosity', amount: -2, reason: 'Declined a charity appeal' } } },
    ],
  }),
};

const gymInvitation: EventTemplate = {
  id: 'gym_invite',
  category: 'health',
  weight: 0.3,
  // A friend or partner - not a parent, and never a child.
  condition: state => chosenCompanyOf(state).length > 0,
  generate: state => {
    const company = chosenCompanyOf(state);
    if (!company.length) return { id: 'gym_invite', description: 'A friend invites you to the gym.', choices: [{ id: 'skip', text: 'Continue', effects: {} }] };
    const friend = pickSeeded(company, payloadRoll(state, 'gym_invite'), 'friend');
    return {
      id: 'gym_invite',
      description: `${friend.name} invites you to join a gym session for $20.`,
      relationId: friend.id,
      choices: [
        { id: 'join', text: 'Join the session', effects: { money: -20, stats: { health: 10, happiness: 5 }, relationship: 5 }, followUpEventId: 'training_buddy', followUpDelayWeeks: 4 },
        { id: 'skip', text: 'Skip it', effects: { relationship: -5 } },
      ],
    };
  },
};

const streetFestival: EventTemplate = {
  id: 'street_festival',
  category: 'general',
  weight: 0.4,
  generate: () => ({
    id: 'street_festival',
    description: 'A street festival is happening this weekend.',
    choices: [
      { id: 'attend', text: 'Attend the festival', effects: { money: -20, stats: { happiness: 10 } }, followUpEventId: 'festival_photo', followUpDelayWeeks: 2 },
      { id: 'skip', text: 'Skip it', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const fluShot: EventTemplate = {
  id: 'flu_shot',
  category: 'health',
  weight: 0.3,
  generate: () => ({
    id: 'flu_shot',
    description: 'A local clinic offers flu shots for $25.',
    choices: [
      { id: 'take', text: 'Get the shot', effects: { money: -25, stats: { health: 15 } } },
      { id: 'decline', text: 'Skip it', effects: { stats: { health: -10 } } },
    ],
  }),
};
const homeMaintenance: EventTemplate = {
  id: 'home_maintenance',
  category: 'economy',
  weight: 0.4,
  condition: state => state.realEstate.some(r => r.owned),
  generate: () => ({
    id: 'home_maintenance',
    description: 'A leaky pipe requires a $75 repair.',
    choices: [
      { id: 'fix', text: 'Pay for repairs', effects: { money: -75, stats: { happiness: 5 } } },
      { id: 'ignore', text: 'Ignore it', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const decorContest: EventTemplate = {
  id: 'decor_contest',
  category: 'general',
  weight: 0.3,
  condition: state => state.realEstate.some(r => r.owned),
  generate: () => ({
    id: 'decor_contest',
    description: 'Your neighborhood hosts a decoration contest.',
    choices: [
      { id: 'enter', text: 'Buy decorations for $50', effects: { money: -50, stats: { reputation: 10, happiness: 5 } } },
      { id: 'skip', text: 'Skip the contest', effects: {} },
    ],
  }),
};

const petIllness: EventTemplate = {
  id: 'pet_illness',
  category: 'general',
  weight: 0.3,
  // Living pets only: a dead pet stays in the roster for the memorial.
  condition: state => livingPets(state.pets).length > 0,
  generate: state => {
    const alive = livingPets(state.pets);
    if (!alive.length) return { id: 'pet_illness', description: 'You hear about a sick animal.', choices: [{ id: 'skip', text: 'Continue', effects: {} }] };
    const pet = pickSeeded(alive, payloadRoll(state, 'pet_illness'), 'pet');
    return {
      id: 'pet_illness',
      description: `${pet.name} seems ill. What do you do?`,
      relationId: pet.id,
      choices: [
        {
          id: 'vet',
          text: 'Visit the vet ($50)',
          effects: { money: -50, pet: { health: 20, happiness: 5 } },
        },
        {
          id: 'wait',
          text: 'Wait and see',
          effects: { pet: { health: -20, happiness: -10 } },
        },
      ],
    };
  },
};

const petContest: EventTemplate = {
  id: 'pet_contest',
  category: 'general',
  weight: 0.2,
  condition: state => livingPets(state.pets).some(p => p.happiness > 60),
  generate: state => {
    const candidates = livingPets(state.pets).filter(p => p.happiness > 60);
    if (!candidates.length) return { id: 'pet_contest', description: 'A local contest is happening.', choices: [{ id: 'skip', text: 'Continue', effects: {} }] };
    const pet = pickSeeded(candidates, payloadRoll(state, 'pet_contest'), 'pet');
    return {
      id: 'pet_contest',
      description: `A local contest invites ${pet.name}.`,
      relationId: pet.id,
      choices: [
        { id: 'enter', text: 'Enter contest', effects: { money: 100, pet: { happiness: 15 } } },
        { id: 'skip', text: 'Skip', effects: {} },
      ],
    };
  },
};

const careerSpotlight: EventTemplate = {
  id: 'career_spotlight',
  category: 'economy',
  weight: 0.3,
  condition: state => ['politician', 'celebrity', 'athlete'].includes(state.currentJob || ''),
  generate: () => ({
    id: 'career_spotlight',
    description: 'A special opportunity arises in your career.',
    choices: [
      { id: 'embrace', text: 'Embrace it', effects: { stats: { reputation: 10, happiness: 5 } } },
      { id: 'avoid', text: 'Avoid attention', effects: { stats: { reputation: -5 } } },
    ],
  }),
};

// ── Early Game "Welcome" Events ────────────────────────────────────────────
// These fire only in the first 12 weeks OF THIS LIFE (weeksInThisLife, not the
// age-seeded absolute counter) to hook new players with narrative from day one.
// High weight ensures they compete well in the template pool during early game.

const findCash: EventTemplate = {
  id: 'find_cash',
  category: 'economy',
  weight: 0.8,
  condition: state => weeksInThisLife(state) < 12,
  generate: () => ({
    id: 'find_cash',
    description: 'You spot a crumpled bill on the sidewalk. Looks like $50!',
    choices: [
      { id: 'keep', text: 'Pocket it', effects: { money: 50, stats: { happiness: 5 } } },
      { id: 'donate', text: 'Give it to a street musician nearby', effects: { stats: { happiness: 10, reputation: 5 }, karma: { dimension: 'generosity', amount: 3, reason: 'Gave found money to a street musician' } } },
    ],
  }),
};

const neighborJobTip: EventTemplate = {
  id: 'neighbor_job_tip',
  category: 'economy',
  weight: 0.8,
  condition: state => weeksInThisLife(state) < 12,
  generate: () => ({
    id: 'neighbor_job_tip',
    description: 'Your neighbor mentions a delivery gig that pays really well. "Street jobs are where the real money is early on," they say.',
    choices: [
      { id: 'check', text: 'Check it out', effects: { money: 75, stats: { happiness: 5, energy: -5 } } },
      { id: 'ignore', text: 'Maybe later', effects: {} },
    ],
  }),
};

const freeMeal: EventTemplate = {
  id: 'free_meal',
  category: 'health',
  weight: 0.8,
  condition: state => weeksInThisLife(state) < 12,
  generate: () => ({
    id: 'free_meal',
    description: 'A food truck is giving away free samples to celebrate their grand opening!',
    choices: [
      { id: 'grab', text: 'Grab some food', effects: { stats: { health: 10, happiness: 5, energy: 5 } } },
      { id: 'pass', text: 'Pass on it', effects: {} },
    ],
  }),
};

const bankingAppTip: EventTemplate = {
  id: 'banking_app_tip',
  category: 'general',
  weight: 0.7,
  condition: state => weeksInThisLife(state) < 12 && !state.items?.some((i: any) => i.owned && i.id?.includes('phone')),
  generate: () => ({
    id: 'banking_app_tip',
    description: 'You overhear someone at a café bragging about banking apps on their phone. "I earn interest just by having the app open," they say.',
    choices: [
      { id: 'ask', text: 'Ask them about it', effects: { stats: { happiness: 5 } } },
      { id: 'ignore', text: 'Mind your own business', effects: {} },
    ],
  }),
};

const friendlyStranger: EventTemplate = {
  id: 'friendly_stranger',
  category: 'relationship',
  weight: 0.8,
  // Counted in chosen company: the seeded parents used to make this
  // unreachable in every first life.
  condition: state => weeksInThisLife(state) < 12 && chosenCompanyOf(state).length < 2,
  generate: () => ({
    id: 'friendly_stranger',
    description: 'A friendly stranger at the park strikes up a conversation. They seem genuinely interested in getting to know you.',
    choices: [
      { id: 'chat', text: 'Chat with them', effects: { stats: { happiness: 10, energy: -3 }, karma: { dimension: 'loyalty', amount: 2, reason: 'Made a new connection' } } },
      { id: 'walk', text: 'Politely walk away', effects: { stats: { energy: 3 } } },
    ],
  }),
};

const luckyCoin: EventTemplate = {
  id: 'lucky_coin',
  category: 'economy',
  weight: 0.7,
  condition: state => weeksInThisLife(state) < 12,
  generate: state => {
    // Variable reward: $20-$100 based on seeded random for anti-exploit consistency
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 777 + 42)` paid
    // the same "variable" amount to every life on the same week.
    const roll = payloadRoll(state, 'inline-777-42')('amount');
    const reward = Math.floor(20 + roll * 80); // $20-$100
    return {
      id: 'lucky_coin',
      description: 'You find a shiny coin on the ground. It feels lucky!',
      choices: [
        { id: 'keep', text: 'Keep it for luck', effects: { money: reward, stats: { happiness: 8 } } },
        { id: 'flip', text: 'Flip it and make a wish', effects: { money: Math.floor(reward * 0.5), stats: { happiness: 15 } } },
      ],
    };
  },
};

// ── Variable Reward Events (all game stages) ──────────────────────────────
// These exploit variable-ratio reinforcement: outcomes vary per instance,
// keeping players engaged through anticipation of "what might I get?"

const mysteryPackage: EventTemplate = {
  id: 'mystery_package',
  category: 'economy',
  weight: 0.25,
  generate: state => {
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 333 + 7)` paid
    // the same "variable" amount to every life on the same week.
    const roll = payloadRoll(state, 'inline-333-7')('amount');
    const reward = Math.floor(50 + roll * 450); // $50-$500
    const statBoost = Math.floor(3 + roll * 7); // 3-10
    return {
      id: 'mystery_package',
      description: 'A package arrives at your door with no return address.',
      choices: [
        { id: 'open', text: 'Open it', effects: { money: reward, stats: { happiness: statBoost } } },
        { id: 'leave', text: 'Leave it outside', effects: { stats: { reputation: 5 } } },
      ],
    };
  },
};

const scratchTicket: EventTemplate = {
  id: 'scratch_ticket',
  category: 'economy',
  weight: 0.2,
  generate: state => {
    // Weighted random from SCRATCH_TICKET_REWARDS distribution
    const rewards = [10, 25, 50, 100, 250, 500, 1000];
    const weights = [30, 25, 20, 12, 8, 4, 1];
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 555 + 13)` dealt
    // the same tier to every life on the same week.
    const roll = payloadRoll(state, 'inline-555-13')('tier') * totalWeight;
    let cumulative = 0;
    let reward = rewards[0];
    for (let i = 0; i < weights.length; i++) {
      cumulative += weights[i];
      if (roll < cumulative) { reward = rewards[i]; break; }
    }
    return {
      id: 'scratch_ticket',
      description: 'You find a scratch-off lottery ticket on the ground.',
      choices: [
        { id: 'scratch', text: 'Scratch it!', effects: { money: reward, stats: { happiness: reward > 100 ? 15 : 5 } } },
        { id: 'toss', text: 'Toss it', effects: {} },
      ],
    };
  },
};

const talentScout: EventTemplate = {
  id: 'talent_scout',
  category: 'economy',
  weight: 0.2,
  condition: state => weeksInThisLife(state) > 4,
  generate: state => {
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 888 + 21)` paid
    // the same "variable" amount to every life on the same week.
    const roll = payloadRoll(state, 'inline-888-21')('amount');
    const cashBonus = Math.floor(50 + roll * 200); // $50-$250
    return {
      id: 'talent_scout',
      description: 'Someone noticed your hustle and offers you a freelance opportunity.',
      choices: [
        { id: 'accept', text: 'Hear them out', effects: { money: cashBonus, stats: { reputation: 5, energy: -10 } } },
        { id: 'decline', text: 'Decline politely', effects: { stats: { happiness: 3 } } },
      ],
    };
  },
};

const generousTipper: EventTemplate = {
  id: 'generous_tipper',
  category: 'economy',
  weight: 0.25,
  condition: state => Boolean(state.careers?.some((c: any) => c.accepted)),
  generate: state => {
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 444 + 99)` paid
    // the same "variable" amount to every life on the same week.
    const roll = payloadRoll(state, 'inline-444-99')('amount');
    const tip = Math.floor(25 + roll * 225); // $25-$250
    return {
      id: 'generous_tipper',
      description: `A customer at your job leaves an enormous tip - $${tip}!`,
      choices: [
        { id: 'keep', text: 'Keep it all', effects: { money: tip, stats: { happiness: 8 } } },
        { id: 'share', text: 'Split it with coworkers', effects: { money: Math.floor(tip * 0.5), stats: { happiness: 5, reputation: 8 }, karma: { dimension: 'generosity', amount: 3, reason: 'Shared a generous tip with coworkers' } } },
      ],
    };
  },
};

const viralMomentRandom: EventTemplate = {
  id: 'viral_moment_random',
  category: 'general',
  weight: 0.15,
  condition: state => weeksInThisLife(state) > 10,
  generate: state => {
    // Life-keyed (Program 8): the old `Math.sin(weeksLived * 666 + 17)` paid
    // the same "variable" amount to every life on the same week.
    const roll = payloadRoll(state, 'inline-666-17')('amount');
    const cashReward = Math.floor(roll * 200); // $0-$200
    return {
      id: 'viral_moment_random',
      description: 'Something funny happens to you in public and someone films it. The video is blowing up online!',
      choices: [
        { id: 'embrace', text: 'Embrace the fame', effects: { money: cashReward, stats: { happiness: 10, reputation: 8 } } },
        { id: 'delete', text: 'Ask them to take it down', effects: { stats: { happiness: -5, reputation: 3 } } },
      ],
    };
  },
};

// Political Events
const politicalScandal: EventTemplate = {
  id: 'political_scandal',
  category: 'general',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel > 0),
  generate: state => {
    // EVT-15: the legal team cost twice what addressing it publicly did and
    // returned less reputation (0 vs +5), so it was never the right answer. It
    // is a gamble now: a seeded, life-salted roll decides whether the lawyers
    // make it go away - and a win also kills the newest active scandal the
    // politics tick is draining approval with (`clear_political_scandal`).
    const lawyersWin = payloadRoll(state, 'political_scandal')('legal-team') < LEGAL_TEAM_WIN_CHANCE;
    return {
      id: 'political_scandal',
      description: 'A political scandal threatens your reputation. How do you respond?',
      choices: [
        { id: 'deny', text: 'Deny allegations', effects: { stats: { reputation: -15 } } },
        { id: 'address', text: 'Address it publicly', effects: { money: -5000, stats: { reputation: 5 } } },
        lawyersWin
          ? { id: 'hire_lawyer', text: 'Hire a legal team ($10,000) to make it go away', outcomeHidden: true, stake: 10000, special: 'clear_political_scandal', effects: { money: -10000, stats: { reputation: 10 } } }
          : { id: 'hire_lawyer', text: 'Hire a legal team ($10,000) to make it go away', outcomeHidden: true, stake: 10000, effects: { money: -10000, stats: { reputation: -10 } } },
      ],
    };
  },
};

/** Chance the legal team in `political_scandal` makes the story disappear. */
export const LEGAL_TEAM_WIN_CHANCE = 0.5;

/** What `lobbyist_offer` puts in the player's pocket - and on the dirty-money ledger. */
export const LOBBYIST_BRIBE_USD = 20000;

const electionCampaign: EventTemplate = {
  id: 'election_campaign',
  category: 'economy',
  weight: 0.4,
  // TESTFLIGHT FIX: Use weeksLived for deterministic behavior (nextElectionWeek is continuous, not 1-4)
  condition: state => Boolean(state.politics && state.politics.careerLevel > 0 && state.politics.nextElectionWeek && (state.weeksLived || 0) >= state.politics.nextElectionWeek - 4),
  generate: () => ({
    id: 'election_campaign',
    description: 'Election season is approaching! Time to ramp up your campaign efforts.',
    choices: [
      { id: 'big_rally', text: 'Hold a big rally', effects: { money: -15000, stats: { reputation: 8 } } },
      { id: 'tv_ads', text: 'Run TV advertisements', effects: { money: -10000, stats: { reputation: 5 } } },
      { id: 'door_knocking', text: 'Go door-to-door', effects: { stats: { reputation: 3, energy: -20 } } },
      { id: 'skip', text: 'Skip this week', effects: {} },
    ],
  }),
};

const policyProposal: EventTemplate = {
  id: 'policy_proposal',
  category: 'economy',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'policy_proposal',
    description: 'A new policy proposal comes across your desk. Support it?',
    choices: [
      { id: 'support', text: 'Support the policy', effects: { stats: { reputation: 5 } } },
      { id: 'oppose', text: 'Oppose the policy', effects: { stats: { reputation: -3 } } },
      { id: 'abstain', text: 'Abstain from voting', effects: {} },
    ],
  }),
};

const partyMeeting: EventTemplate = {
  id: 'party_meeting',
  category: 'general',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.party),
  generate: state => ({
    id: 'party_meeting',
    description: `Your ${state.politics?.party === 'democratic' ? 'Democratic' : state.politics?.party === 'republican' ? 'Republican' : 'Independent'} party holds a meeting.`,
    choices: [
      { id: 'attend', text: 'Attend the meeting', effects: { stats: { reputation: 5 } } },
      { id: 'skip', text: 'Skip the meeting', effects: { stats: { reputation: -2 } } },
    ],
  }),
};

const mediaInterview: EventTemplate = {
  id: 'media_interview',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'media_interview',
    description: 'A major news outlet wants to interview you about your political views.',
    choices: [
      { id: 'accept', text: 'Accept the interview', effects: { stats: { reputation: 13 } } },
      { id: 'decline', text: 'Decline politely', effects: { stats: { reputation: -2 } } },
    ],
  }),
};

const constituentComplaint: EventTemplate = {
  id: 'constituent_complaint',
  category: 'general',
  weight: 0.35,
  condition: state => Boolean(state.politics && state.politics.careerLevel > 0),
  generate: () => ({
    id: 'constituent_complaint',
    description: 'A group of constituents files a complaint about a local issue.',
    choices: [
      { id: 'address', text: 'Address their concerns', effects: { money: -2000, stats: { reputation: 12 } } },
      { id: 'ignore', text: 'Ignore the complaint', effects: { stats: { reputation: -8 } } },
      { id: 'delegate', text: 'Delegate to staff', effects: { money: -500, stats: { reputation: 2 } } },
    ],
  }),
};

const lobbyistOffer: EventTemplate = {
  id: 'lobbyist_offer',
  category: 'economy',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'lobbyist_offer',
    description: `A powerful lobbyist offers you $${LOBBYIST_BRIBE_USD.toLocaleString('en-US')} in exchange for policy favors. Dirty money like this tends to surface later.`,
    choices: [
      // EVT-15: the cash used to arrive clean. It now lands on the same
      // dirty-money ledger as laundered PAC money, so it raises the weekly
      // scandal odds for the rest of the life (`scandalProbability`).
      { id: 'accept', text: 'Take the money', effects: { money: LOBBYIST_BRIBE_USD, stats: { reputation: -15 }, politicalDirtyUSD: LOBBYIST_BRIBE_USD } },
      { id: 'decline', text: 'Decline the offer', effects: { stats: { reputation: 13 } } },
    ],
  }),
};

const politicalDebate: EventTemplate = {
  id: 'political_debate',
  category: 'general',
  weight: 0.15,
  // TESTFLIGHT FIX: Use weeksLived for deterministic behavior (nextElectionWeek is continuous, not 1-4)
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.nextElectionWeek && (state.weeksLived || 0) >= state.politics.nextElectionWeek - 2),
  generate: () => ({
    id: 'political_debate',
    description: 'A televised political debate is scheduled. Your opponent is well-prepared.',
    choices: [
      { id: 'prepare', text: 'Prepare extensively', effects: { money: -5000, stats: { reputation: 18 } } },
      { id: 'wing_it', text: 'Wing it', effects: { stats: { reputation: -13 } } },
      { id: 'skip', text: 'Skip the debate', effects: { stats: { reputation: -25 } } },
    ],
  }),
};

const coalitionFormation: EventTemplate = {
  id: 'coalition_formation',
  category: 'general',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 3 && state.politics.alliances && state.politics.alliances.length > 0),
  generate: () => ({
    id: 'coalition_formation',
    description: 'Your political allies propose forming a coalition to push through major legislation.',
    choices: [
      { id: 'join', text: 'Join the coalition', effects: { stats: { reputation: 18 } } },
      { id: 'decline', text: 'Decline to join', effects: { stats: { reputation: -3 } } },
    ],
  }),
};

const publicProtest: EventTemplate = {
  id: 'public_protest',
  category: 'general',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.careerLevel > 0 && state.politics.approvalRating && state.politics.approvalRating < 40 && state.stats.reputation < 50),
  generate: () => ({
    id: 'public_protest',
    description: 'A public protest forms outside your office demanding policy changes.',
    choices: [
      { id: 'meet', text: 'Meet with protesters', effects: { stats: { reputation: 13 } } },
      { id: 'ignore', text: 'Ignore the protest', effects: { stats: { reputation: -18 } } },
      { id: 'police', text: 'Call security', effects: { money: -1000, stats: { reputation: -15 } } },
    ],
  }),
};

// Policy Voting Events - Random policies come up for party voting
const policyVotingEvent: EventTemplate = {
  id: 'policy_voting',
  category: 'general',
  weight: 0.4,
  condition: state => {
    if (!state.politics || state.politics.careerLevel < 1) return false;
    const careerLevel = state.politics.careerLevel;
    const availablePolicies = POLICIES.filter(p => p.requiredLevel <= careerLevel);
    return availablePolicies.length > 0;
  },
  generate: (state) => {
    const politics = state.politics!;
    const careerLevel = politics.careerLevel;

    // Get available policies for voting
    const availablePolicies = POLICIES.filter(p => p.requiredLevel <= careerLevel);
    if (availablePolicies.length === 0) {
      // Fallback event if somehow no policies available
      return {
        id: 'policy_voting',
        description: 'No policies are currently available for voting.',
        choices: [
          { id: 'ok', text: 'OK', effects: {} },
        ],
      };
    }

    // Pick a policy - seeded, so the same week always votes on the same bill.
    const roll = payloadRoll(state, 'policy_voting');
    const policy = pickSeeded(availablePolicies, roll, 'policy');

    // Determine party preferences based on policy type
    const playerParty = politics.party || 'independent';
    let democraticSupport = 50;
    let republicanSupport = 50;

    // Party preferences by policy type
    if (policy.type === 'economic') {
      if (policy.approvalImpact > 0) {
        democraticSupport = 60;
        republicanSupport = 40;
      } else {
        democraticSupport = 40;
        republicanSupport = 60;
      }
    } else if (policy.type === 'social') {
      democraticSupport = 70;
      republicanSupport = 30;
    } else if (policy.type === 'environmental') {
      democraticSupport = 75;
      republicanSupport = 25;
    } else if (policy.type === 'criminal') {
      democraticSupport = 45;
      republicanSupport = 55;
    }

    // Add randomness (distinct salts: the two chambers move independently)
    democraticSupport += (roll('democratic-support') - 0.5) * 20;
    republicanSupport += (roll('republican-support') - 0.5) * 20;
    democraticSupport = Math.max(0, Math.min(100, democraticSupport));
    republicanSupport = Math.max(0, Math.min(100, republicanSupport));

    // Calculate if policy passes (needs >50% support from majority party)
    const majoritySupport = playerParty === 'democratic' ? democraticSupport :
      playerParty === 'republican' ? republicanSupport :
        (democraticSupport + republicanSupport) / 2;
    const willPass = majoritySupport > 50;

    const policyEffects = policy.effects;
    const approvalChange = policy.approvalImpact;
    // The vote's OUTCOME is decided by `willPass`, not by the player's button.
    // `policy` used to ride on Vote Yes unconditionally, so "Vote Yes (Will
    // Fail)" enacted the bill anyway, and "Vote No (Will Pass Anyway)" left a
    // bill the copy said passed off the books. The law follows the result;
    // the player's vote only decides their own standing.
    const passedOverPlayer = willPass ? { policy: policy.id, policyPassedWithoutPlayer: true } : {};

    return {
      id: 'policy_voting',
      description: `A vote on "${policy.name}" is scheduled. ${policy.description} The ${playerParty === 'democratic' ? 'Democratic' : playerParty === 'republican' ? 'Republican' : 'Independent'} party ${willPass ? 'supports' : 'opposes'} this policy (${Math.round(majoritySupport)}% support).`,
      choices: [
        {
          id: 'vote_yes',
          text: `Vote Yes ${willPass ? '(Will Pass)' : '(Will Fail)'}`,
          effects: {
            ...(willPass ? { policy: policy.id } : {}),
            approvalRating: willPass ? approvalChange : approvalChange - 10,
            // The policy's money effect is a CURRENCY and must ride the money
            // path. It used to sit inside `stats`, where the 0-100 stat clamp
            // turned "add the policy's money" into "overwrite cash with at
            // most $100" - voting yes on any passing bill destroyed the
            // player's balance (even `money: 0` did, since
            // clamp(0,100,cash+0) is 100 for anyone holding more). See
            // lib/events/statEffects.ts.
            ...(willPass && policyEffects.money ? { money: policyEffects.money } : {}),
            stats: willPass ? {
              happiness: policyEffects.happiness || 0,
              health: policyEffects.health || 0,
              reputation: (policyEffects.reputation || 0) + (willPass ? 5 : -5),
            } : { reputation: -5 },
          }
        },
        {
          id: 'vote_no',
          text: `Vote No ${willPass ? '(Will Pass Anyway)' : '(Will Fail)'}`,
          effects: {
            ...passedOverPlayer,
            approvalRating: willPass ? -approvalChange : -approvalChange + 10,
            stats: {
              reputation: willPass ? -10 : 5,
            },
          }
        },
        {
          id: 'abstain',
          text: `Abstain from Voting ${willPass ? '(Will Pass Anyway)' : '(Will Fail)'}`,
          effects: {
            ...passedOverPlayer,
            approvalRating: -5,
            stats: { reputation: -2 },
          }
        },
      ],
    };
  },
};

// More Political Events
const budgetCrisis: EventTemplate = {
  id: 'budget_crisis',
  category: 'economy',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'budget_crisis',
    description: 'A budget crisis threatens to shut down government services. How do you respond?',
    // Reputation only (2026-10-23 owner decision D4). Every choice used to pay
    // $50k-$100k of GOVERNMENT money into the player's wallet. With the cash
    // gone, the old reputation figures left "Borrow" strictly best (-5 vs -15
    // and -20, and no happiness cost), so the three are re-cut as a trade:
    // the visible cut costs the least standing but weighs on you, the tax
    // rise costs the most standing, and borrowing is cheap now and stressful.
    choices: [
      { id: 'cut_spending', text: 'Cut spending (services suffer)', effects: { stats: { reputation: -10, happiness: -5 } } },
      { id: 'raise_taxes', text: 'Raise taxes (voters remember)', effects: { stats: { reputation: -15 } } },
      { id: 'borrow', text: 'Borrow to cover it (kick the can)', effects: { stats: { reputation: -5, happiness: -10 } } },
    ],
  }),
};

const corruptionInvestigation: EventTemplate = {
  id: 'corruption_investigation',
  category: 'general',
  weight: 0.15,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'corruption_investigation',
    description: 'An investigation into political corruption begins. You may be implicated.',
    choices: [
      { id: 'cooperate', text: 'Fully cooperate', effects: { money: -10000, stats: { reputation: 10 } } },
      { id: 'lawyer', text: 'Hire expensive lawyer', effects: { money: -50000, stats: { reputation: 0 } } },
      { id: 'deny', text: 'Deny everything', effects: { stats: { reputation: -25 } } },
    ],
  }),
};

const internationalSummit: EventTemplate = {
  id: 'international_summit',
  category: 'general',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 4),
  generate: () => ({
    id: 'international_summit',
    description: 'You are invited to an international political summit.',
    choices: [
      { id: 'attend', text: 'Attend the summit', effects: { money: -20000, stats: { reputation: 25 } } },
      { id: 'decline', text: 'Decline invitation', effects: { stats: { reputation: -10 } } },
    ],
  }),
};

const whistleblower: EventTemplate = {
  id: 'whistleblower',
  category: 'general',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'whistleblower',
    description: 'A whistleblower approaches you with evidence of wrongdoing in your party.',
    choices: [
      { id: 'expose', text: 'Expose the wrongdoing', effects: { stats: { reputation: 20 } } },
      { id: 'cover', text: 'Cover it up', effects: { money: -15000, stats: { reputation: -30 } } },
      { id: 'ignore', text: 'Ignore it', effects: { stats: { reputation: -10 } } },
    ],
  }),
};

const townHall: EventTemplate = {
  id: 'town_hall',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'town_hall',
    description: 'A town hall meeting is scheduled. Constituents want to voice their concerns.',
    choices: [
      { id: 'attend', text: 'Attend and listen', effects: { stats: { reputation: 15, energy: -15 } } },
      { id: 'send_rep', text: 'Send a representative', effects: { money: -2000, stats: { reputation: 5 } } },
      { id: 'cancel', text: 'Cancel the meeting', effects: { stats: { reputation: -15 } } },
    ],
  }),
};

const partySplit: EventTemplate = {
  id: 'party_split',
  category: 'general',
  weight: 0.15,
  condition: state => Boolean(state.politics && state.politics.party && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'party_split',
    description: 'Your party is divided on a major issue. Factions are forming.',
    choices: [
      { id: 'side_majority', text: 'Side with majority', effects: { stats: { reputation: 8 } } },
      { id: 'side_minority', text: 'Side with minority', effects: { stats: { reputation: -5, approvalRating: 10 } } },
      { id: 'neutral', text: 'Stay neutral', effects: { stats: { reputation: -2 } } },
    ],
  }),
};

const mediaLeak: EventTemplate = {
  id: 'media_leak',
  category: 'general',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'media_leak',
    description: 'Confidential information about your office is leaked to the media.',
    choices: [
      { id: 'address', text: 'Address it immediately', effects: { money: -5000, stats: { reputation: 5 } } },
      { id: 'deny', text: 'Deny the leak', effects: { stats: { reputation: -15 } } },
      { id: 'investigate', text: 'Investigate the source', effects: { money: -10000, stats: { reputation: 10 } } },
    ],
  }),
};

const emergencySession: EventTemplate = {
  id: 'emergency_session',
  category: 'general',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2),
  generate: () => ({
    id: 'emergency_session',
    description: 'An emergency legislative session is called to address a crisis.',
    choices: [
      { id: 'attend', text: 'Attend the session', effects: { stats: { reputation: 12, energy: -20 } } },
      { id: 'skip', text: 'Skip the session', effects: { stats: { reputation: -20 } } },
    ],
  }),
};

const endorsement: EventTemplate = {
  id: 'endorsement',
  category: 'general',
  weight: 0.2,
  // TESTFLIGHT FIX: Use weeksLived for deterministic behavior (nextElectionWeek is continuous, not 1-4)
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.nextElectionWeek && (state.weeksLived || 0) >= state.politics.nextElectionWeek - 8),
  generate: () => ({
    id: 'endorsement',
    description: 'A major political figure offers to endorse your campaign.',
    choices: [
      { id: 'accept', text: 'Accept the endorsement', effects: { money: -10000, stats: { reputation: 20 } } },
      { id: 'decline', text: 'Decline politely', effects: { stats: { reputation: -5 } } },
    ],
  }),
};

const constituentPetition: EventTemplate = {
  id: 'constituent_petition',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'constituent_petition',
    description: 'A group of constituents presents a petition with thousands of signatures.',
    choices: [
      { id: 'support', text: 'Support their cause', effects: { stats: { reputation: 18 } } },
      { id: 'review', text: 'Review the petition', effects: { stats: { reputation: 5 } } },
      { id: 'dismiss', text: 'Dismiss the petition', effects: { stats: { reputation: -20 } } },
    ],
  }),
};

const politicalFundraiser: EventTemplate = {
  id: 'political_fundraiser',
  category: 'economy',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 1),
  generate: () => ({
    id: 'political_fundraiser',
    description: 'A political fundraiser is organized to support your campaign.',
    // The money is raised FOR THE CAMPAIGN: it lands in `campaignFunds`, not
    // the wallet (2026-10-23 owner decision D4 - it used to pay $25,000 cash).
    choices: [
      { id: 'attend', text: 'Attend the fundraiser (+$25,000 campaign funds)', effects: { campaignFunds: 25000, stats: { reputation: 8 } } },
      { id: 'skip', text: 'Skip the event', effects: { stats: { reputation: -5 } } },
    ],
  }),
};

const policyBacklash: EventTemplate = {
  id: 'policy_backlash',
  category: 'general',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.policiesEnacted && state.politics.policiesEnacted.length > 0),
  generate: state => {
    const enactedPolicies = state.politics!.policiesEnacted || [];
    const randomPolicyId = enactedPolicies.length > 0
      ? pickSeeded(enactedPolicies, payloadRoll(state, 'policy_backlash'), 'policy')
      : undefined;
    const policy = POLICIES.find(p => p.id === randomPolicyId);

    return {
      id: 'policy_backlash',
      description: `Your "${policy?.name || 'recent policy'}" faces strong public backlash.`,
      choices: [
        { id: 'defend', text: 'Defend the policy', effects: { stats: { reputation: -10, approvalRating: -5 } } },
        { id: 'revise', text: 'Revise the policy', effects: { money: -10000, stats: { reputation: 5 } } },
        {
          id: 'repeal',
          text: 'Repeal the policy',
          effects: { stats: { reputation: 10, approvalRating: 5 }, ...(policy ? { repealPolicy: policy.id } : {}) },
        },
      ],
    };
  },
};

// Stock Market Policy Events
const stockMarketRegulation: EventTemplate = {
  id: 'stock_market_regulation',
  category: 'economy',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'stock')),
  generate: state => {
    const stockPolicies = (state.politics!.policiesEnacted || []).filter(p => POLICIES.find(pol => pol.id === p)?.type === 'stock');
    const policy = stockPolicies.length > 0
      ? POLICIES.find(p => p.id === pickSeeded(stockPolicies, payloadRoll(state, 'stock_market_regulation'), 'policy')) ?? null
      : null;

    return {
      id: 'stock_market_regulation',
      description: `Your "${policy?.name || 'stock market policy'}" is affecting market volatility. Investors are ${policy?.effects.stocks?.volatilityModifier && policy.effects.stocks.volatilityModifier < 1 ? 'grateful for the stability' : 'concerned about the changes'}.`,
      choices: [
        { id: 'maintain', text: 'Maintain current regulations', effects: { stats: { reputation: 5 } } },
        { id: 'adjust', text: 'Adjust regulations', effects: { money: -5000, stats: { reputation: 8 } } },
      ],
    };
  },
};

const companyTaxIncentive: EventTemplate = {
  id: 'company_tax_incentive',
  category: 'economy',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'stock')),
  generate: () => ({
    id: 'company_tax_incentive',
    description: 'Tech companies are responding positively to your tax incentives. Stock prices are rising.',
    choices: [
      { id: 'continue', text: 'Continue the program', effects: { money: 100, stats: { reputation: 5 } } },
      { id: 'expand', text: 'Expand to more companies', effects: { money: -20000, stats: { reputation: 10 } } },
    ],
  }),
};

// Real Estate Policy Events
const housingMarketStimulus: EventTemplate = {
  id: 'housing_market_stimulus',
  category: 'economy',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'realestate')),
  generate: () => ({
    id: 'housing_market_stimulus',
    description: 'Your housing market policies are showing results. Property values are changing, and citizens are reacting.',
    choices: [
      { id: 'monitor', text: 'Monitor the situation', effects: { stats: { reputation: 3 } } },
      { id: 'adjust', text: 'Adjust policy parameters', effects: { money: -15000, stats: { reputation: 6 } } },
    ],
  }),
};

// Education Policy Events
const educationReformImpact: EventTemplate = {
  id: 'education_reform_impact',
  category: 'general',
  weight: 0.35,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'education')),
  generate: () => ({
    id: 'education_reform_impact',
    description: 'Students and educators are responding to your education reforms. Graduation rates are improving.',
    choices: [
      { id: 'celebrate', text: 'Celebrate the success', effects: { stats: { reputation: 10, happiness: 5 } } },
      { id: 'expand', text: 'Expand the reforms', effects: { money: -50000, stats: { reputation: 15 } } },
    ],
  }),
};

// Crypto Policy Events
const cryptoRegulationChange: EventTemplate = {
  id: 'crypto_regulation_change',
  category: 'economy',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 3 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'crypto')),
  generate: () => ({
    id: 'crypto_regulation_change',
    description: 'The cryptocurrency market is responding to your regulatory framework. Miners and investors have mixed reactions.',
    choices: [
      { id: 'maintain', text: 'Maintain current regulations', effects: { stats: { reputation: 5 } } },
      { id: 'loosen', text: 'Loosen regulations', effects: { money: 50, stats: { reputation: -3 } } },
    ],
  }),
};

// Technology Policy Events
const rdInnovationBoost: EventTemplate = {
  id: 'rd_innovation_boost',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'technology')),
  generate: () => ({
    id: 'rd_innovation_boost',
    description: 'Your technology policies are boosting innovation. R&D labs are reporting increased efficiency and breakthrough discoveries.',
    choices: [
      { id: 'fund', text: 'Increase funding', effects: { money: -30000, stats: { reputation: 12 } } },
      { id: 'celebrate', text: 'Celebrate the achievements', effects: { stats: { reputation: 8 } } },
    ],
  }),
};

// Healthcare Policy Events
const healthcareInitiative: EventTemplate = {
  id: 'healthcare_initiative',
  category: 'health',
  weight: 0.35,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'healthcare')),
  generate: () => ({
    id: 'healthcare_initiative',
    description: 'Your healthcare policies are improving public health. Citizens are reporting better access to medical services.',
    choices: [
      { id: 'expand', text: 'Expand healthcare access', effects: { money: -40000, stats: { health: 5, reputation: 15 } } },
      { id: 'maintain', text: 'Maintain current programs', effects: { stats: { reputation: 8 } } },
    ],
  }),
};

// Transportation Policy Events
const transportationSubsidy: EventTemplate = {
  id: 'transportation_subsidy',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'transportation')),
  generate: () => ({
    id: 'transportation_subsidy',
    description: 'Your transportation policies are reducing travel costs. Commuters are expressing gratitude for the savings.',
    choices: [
      { id: 'expand', text: 'Expand the subsidy program', effects: { money: -25000, stats: { happiness: 8, reputation: 12 } } },
      { id: 'maintain', text: 'Keep current subsidies', effects: { stats: { reputation: 6 } } },
    ],
  }),
};

// Additional Policy Events
const marketCrashPrevention: EventTemplate = {
  id: 'market_crash_prevention',
  category: 'economy',
  weight: 0.2,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 3 && state.politics.policiesEnacted?.includes('market_crash_prevention_fund')),
  generate: () => ({
    id: 'market_crash_prevention',
    description: 'Your Market Crash Prevention Fund successfully stabilized the markets during a downturn. Investors are grateful.',
    choices: [
      { id: 'replenish', text: 'Replenish the fund', effects: { money: -100000, stats: { reputation: 20 } } },
      { id: 'celebrate', text: 'Celebrate the success', effects: { stats: { reputation: 15 } } },
    ],
  }),
};

const educationScholarshipSuccess: EventTemplate = {
  id: 'education_scholarship_success',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 3 && state.politics.policiesEnacted?.includes('universal_scholarship_program')),
  generate: () => ({
    id: 'education_scholarship_success',
    description: 'Your scholarship program is helping thousands of students. Graduation rates are at an all-time high.',
    choices: [
      { id: 'expand', text: 'Expand scholarship funding', effects: { money: -80000, stats: { reputation: 18, happiness: 10 } } },
      { id: 'maintain', text: 'Maintain current funding', effects: { stats: { reputation: 12 } } },
    ],
  }),
};

const cryptoMiningBoom: EventTemplate = {
  id: 'crypto_mining_boom',
  category: 'economy',
  weight: 0.25,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 3 && state.politics.policiesEnacted?.some(p => {
    const policy = POLICIES.find(pol => pol.id === p);
    return policy?.type === 'crypto' && policy.effects.crypto?.miningBonus;
  })),
  generate: () => ({
    id: 'crypto_mining_boom',
    description: 'Your crypto mining incentives are attracting miners to the region. The local economy is benefiting.',
    choices: [
      { id: 'support', text: 'Support the mining industry', effects: { money: 80, stats: { reputation: 10 } } },
      { id: 'regulate', text: 'Add environmental regulations', effects: { money: -20000, stats: { reputation: 15, health: 3 } } },
    ],
  }),
};

const techStartupSuccess: EventTemplate = {
  id: 'tech_startup_success',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'technology')),
  generate: () => ({
    id: 'tech_startup_success',
    description: 'Tech startups are flourishing thanks to your support policies. Several companies are going public.',
    choices: [
      // The +200 used to sit inside `stats`, where the 0-100 clamp overwrote
      // the player's whole balance with $100 - see lib/events/statEffects.ts.
      // Folded into the flat charge instead.
      { id: 'invest', text: 'Invest in the ecosystem', effects: { money: -49800, stats: { reputation: 15 } } },
      { id: 'celebrate', text: 'Celebrate the success', effects: { stats: { reputation: 10 } } },
    ],
  }),
};

const affordableHousingSuccess: EventTemplate = {
  id: 'affordable_housing_success',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.includes('affordable_housing_initiative')),
  generate: () => ({
    id: 'affordable_housing_success',
    description: 'Your affordable housing initiative is providing homes for hundreds of families. The community is thriving.',
    choices: [
      { id: 'expand', text: 'Build more housing', effects: { money: -150000, stats: { reputation: 20, happiness: 12 } } },
      { id: 'maintain', text: 'Maintain current program', effects: { stats: { reputation: 12 } } },
    ],
  }),
};

const publicHealthImprovement: EventTemplate = {
  id: 'public_health_improvement',
  category: 'health',
  weight: 0.35,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'healthcare')),
  generate: () => ({
    id: 'public_health_improvement',
    description: 'Public health metrics are improving across the board. Life expectancy is rising, and medical costs are decreasing.',
    choices: [
      { id: 'expand', text: 'Expand health programs', effects: { money: -60000, stats: { health: 8, reputation: 18 } } },
      { id: 'maintain', text: 'Maintain current programs', effects: { stats: { reputation: 10 } } },
    ],
  }),
};

const transitExpansionSuccess: EventTemplate = {
  id: 'transit_expansion_success',
  category: 'general',
  weight: 0.3,
  condition: state => Boolean(state.politics && state.politics.careerLevel >= 2 && state.politics.policiesEnacted?.some(p => POLICIES.find(pol => pol.id === p)?.type === 'transportation')),
  generate: () => ({
    id: 'transit_expansion_success',
    description: 'Your public transit expansion is reducing traffic congestion and improving air quality. Commuters are happy.',
    choices: [
      { id: 'expand', text: 'Expand transit network', effects: { money: -100000, stats: { happiness: 10, health: 5, reputation: 15 } } },
      { id: 'maintain', text: 'Maintain current network', effects: { stats: { reputation: 10 } } },
    ],
  }),
};

// ============================================
// NEW LIFE MILESTONE EVENTS
// ============================================

const milestoneBirthday30: EventTemplate = {
  id: 'milestone_birthday_30',
  category: 'general',
  weight: 0.9,
  // `age === 30` stays true for 52 straight weeks - without oncePerLife the
  // player could "turn 30" several times in one year (2026-08-24).
  oncePerLife: true,
  rarity: 'rare',
  condition: state => state.date?.age === 30,
  generate: () => ({
    id: 'milestone_birthday_30',
    description: "You're turning 30! This is a major milestone. How do you want to celebrate?",
    choices: [
      { id: 'party', text: 'Throw a big party', effects: { money: -500, stats: { happiness: 20, reputation: 10 } } },
      { id: 'reflect', text: 'Reflect on your achievements', effects: { stats: { happiness: 10 } } },
      { id: 'invest', text: 'Invest in your future', effects: { money: -1000, stats: { reputation: 5 } } },
    ],
  }),
};

const milestoneBirthday50: EventTemplate = {
  id: 'milestone_birthday_50',
  category: 'general',
  weight: 0.9,
  oncePerLife: true,
  rarity: 'rare', // same 52-week window as the 30th birthday above
  condition: state => state.date?.age === 50,
  generate: () => ({
    id: 'milestone_birthday_50',
    description: "Half a century! You're turning 50. Time to evaluate your life journey.",
    choices: [
      { id: 'celebrate', text: 'Celebrate with family', effects: { money: -1000, stats: { happiness: 25 } } },
      { id: 'charity', text: 'Donate to charity', effects: { money: -2000, stats: { happiness: 15, reputation: 20 } } },
      { id: 'quiet', text: 'Have a quiet day', effects: { stats: { happiness: 5, health: 5 } } },
    ],
  }),
};

const lifeInsuranceOffer: EventTemplate = {
  id: 'life_insurance_offer',
  category: 'economy',
  weight: 0.35,
  condition: state => (state.date?.age || 18) >= 25 && (state.date?.age || 18) <= 50,
  generate: () => ({
    id: 'life_insurance_offer',
    description: 'An insurance agent approaches you with a life insurance offer. The premiums are reasonable.',
    choices: [
      // One payment, so the copy says one payment: it read "($200/month)" over a
      // single -$200 with no recurring premium behind it.
      { id: 'accept', text: 'Buy the insurance ($200 one-off premium)', effects: { money: -200, stats: { happiness: 5 } } },
      { id: 'decline', text: 'Decline politely', effects: {} },
    ],
  }),
};

// ============================================
// SOCIAL CONNECTION EVENTS
// ============================================

const oldFriendReturns: EventTemplate = {
  id: 'old_friend_returns',
  category: 'relationship',
  weight: 0.4,
  // A first reunion can only happen once - the same friend "just moved back"
  // arbitrarily many times was the audit's example of fiction-breaking repeats.
  oncePerLife: true,
  rarity: 'rare',
  generate: state => {
    const names = ['Alex', 'Jamie', 'Morgan', 'Taylor', 'Jordan', 'Casey', 'Riley', 'Quinn'];
    const name = pickSeeded(names, payloadRoll(state, 'old_friend_returns'), 'name');
    return {
      id: 'old_friend_returns',
      description: `Your old friend ${name} from school just moved back to town and wants to reconnect!`,
      choices: [
        { id: 'reconnect', text: 'Catch up over coffee', effects: { money: -30, stats: { happiness: 15 } } },
        { id: 'dinner', text: 'Have dinner together', effects: { money: -100, stats: { happiness: 20 } } },
        { id: 'busy', text: "Say you're too busy", effects: { stats: { happiness: -5 } } },
      ],
    };
  },
};

const familyReunion: EventTemplate = {
  id: 'family_reunion',
  category: 'relationship',
  weight: 0.3,
  generate: () => ({
    id: 'family_reunion',
    description: "Your extended family is organizing a reunion. It's been years since everyone was together.",
    choices: [
      { id: 'attend', text: 'Attend the reunion', effects: { money: -200, stats: { happiness: 20, reputation: 5 } } },
      { id: 'host', text: 'Offer to host it', effects: { money: -800, stats: { happiness: 25, reputation: 15 } } },
      { id: 'skip', text: 'Make an excuse', effects: { stats: { happiness: -10, reputation: -5 } } },
    ],
  }),
};

const networkingEvent: EventTemplate = {
  id: 'networking_event',
  category: 'general',
  weight: 0.4,
  condition: state => !!state.currentJob || (state.companies && state.companies.length > 0),
  generate: () => ({
    id: 'networking_event',
    description: "There's a professional networking event in town. Good opportunity to make connections.",
    choices: [
      { id: 'attend', text: 'Attend and network', effects: { money: -50, stats: { reputation: 15, energy: -10 } } },
      { id: 'skip', text: 'Skip it', effects: {} },
    ],
  }),
};

// ============================================
// OPPORTUNITY EVENTS
// ============================================

const investmentTip: EventTemplate = {
  id: 'investment_tip',
  category: 'economy',
  weight: 0.35,
  condition: state => state.stats.money >= 5000,
  generate: (state) => {
    // ECONOMY FIX: Scale investment amounts with net worth
    // At low net worth: Use fixed amounts ($1K/$5K)
    // At high net worth: Scale to 0.1-0.5% of net worth
    // Cap at $25K/$50K to prevent excessive risk/reward
    const currentNetWorth = netWorth(state);
    const roll = payloadRoll(state, 'investment_tip');

    // Small investment: 0.1-0.2% of net worth, floor $1K, cap $25K
    const smallPercentage = 0.001 + (roll('small-pct') * 0.001); // 0.1-0.2%
    const baseSmall = Math.floor(currentNetWorth * smallPercentage);
    const smallAmount = Math.max(1000, Math.min(25000, baseSmall));

    // Big investment: 0.3-0.5% of net worth, floor $5K, cap $50K
    const bigPercentage = 0.003 + (roll('big-pct') * 0.002); // 0.3-0.5%
    const baseBig = Math.floor(currentNetWorth * bigPercentage);
    const bigAmount = Math.max(5000, Math.min(50000, baseBig));

    return {
      id: 'investment_tip',
      // BALANCE: was +25% EV (win +amount / lose only half) - a repeatable money
      // printer. Now a fair double-or-nothing: win doubles the stake, loss forfeits
      // it (50/50, EV ≈ 0). Description updated to match the real stakes.
      description: 'A successful investor shares a tip about an undervalued stock. You could double your money - or lose your whole stake.',
      choices: [
        // `stake`: the hidden roll cannot gate affordability, so the named
        // stake does - otherwise a player whose wealth sits in property could
        // "invest" $50,000 of cash they do not have and keep the win.
        { id: 'invest_big', text: `Invest $${bigAmount.toLocaleString('en-US')}`, outcomeHidden: true, stake: bigAmount, effects: { money: roll('big-outcome') > 0.5 ? bigAmount : -bigAmount } },
        { id: 'invest_small', text: `Invest $${smallAmount.toLocaleString('en-US')}`, outcomeHidden: true, stake: smallAmount, effects: { money: roll('small-outcome') > 0.5 ? smallAmount : -smallAmount } },
        { id: 'pass', text: 'Pass on the opportunity', effects: {} },
      ],
    };
  },
};

const businessPartnership: EventTemplate = {
  id: 'business_partnership',
  category: 'economy',
  weight: 0.25,
  // EVT-1: this paid $10k-$150k of "capital for equity" into the player's
  // WALLET, took nothing, and came back every 26 weeks. The capital now goes
  // into one of the player's companies (spent on its upgrades: a `Company` has
  // no cash balance of its own), once per life, and the event needs a company.
  oncePerLife: true,
  condition: state => Array.isArray(state.companies) && state.companies.length > 0,
  generate: (state) => {
    // Scaled with net worth: 2-5% of it, floor $10K, cap $100K.
    const roll = payloadRoll(state, 'business_partnership');
    const currentNetWorth = netWorth(state);
    const percentage = 0.02 + (roll('pct') * 0.03);
    const baseOffer = Math.floor(currentNetWorth * percentage);
    const scaledOffer = Math.max(10000, Math.min(100000, baseOffer));
    const negotiateOffer = Math.floor(scaledOffer * 1.5);
    const companies = Array.isArray(state.companies) ? state.companies : [];
    const company = pickSeeded(companies, roll, 'company');
    const companyName = company?.name ?? 'your business';
    // Hidden: a hard bargain lands the bigger cheque or ends the conversation.
    const partnerAgrees = roll('negotiate') < PARTNER_NEGOTIATION_SUCCESS_CHANCE;
    // The expansion sequel only follows a deal that actually happened.
    const sequel = { followUpEventId: 'partnership_expansion', followUpDelayWeeks: 8 };

    return {
      id: 'business_partnership',
      description: `A successful entrepreneur believes in ${companyName} and offers to put $${scaledOffer.toLocaleString('en-US')} into it. The money goes into the company's upgrades, not your pocket.`,
      choices: [
        {
          id: 'accept',
          text: `Take the $${scaledOffer.toLocaleString('en-US')} for ${companyName}`,
          special: 'invest_in_company',
          companyId: company?.id,
          investmentUSD: scaledOffer,
          ...sequel,
          effects: { stats: { reputation: 10 } },
        },
        partnerAgrees
          ? {
              id: 'negotiate',
              text: 'Push for a bigger investment',
              outcomeHidden: true,
              special: 'invest_in_company',
              companyId: company?.id,
              investmentUSD: negotiateOffer,
              ...sequel,
              effects: { stats: { reputation: 5 } },
            }
          : {
              // The partner walks away: no capital, and word gets around.
              id: 'negotiate',
              text: 'Push for a bigger investment',
              outcomeHidden: true,
              effects: { stats: { reputation: -5 } },
            },
        { id: 'decline', text: 'Keep full control', effects: { stats: { happiness: 3 } } },
      ],
    };
  },
};

/** Chance the partner in `business_partnership` accepts a counter-offer. */
export const PARTNER_NEGOTIATION_SUCCESS_CHANCE = 0.5;

const distantRelativeInheritance: EventTemplate = {
  id: 'distant_relative_inheritance',
  category: 'economy',
  weight: 0.15,
  oncePerLife: true,
  rarity: 'rare', // one surprise inheritance per life - also caps the faucet
  generate: (state) => {
    // ECONOMY FIX: Scale inheritance with net worth to prevent exploit
    // At low net worth: Floor ensures minimum $5K (same as before)
    // At high net worth: Cap ensures maximum $50K (prevents excessive rewards)
    // Scales proportionally: 0.1-0.3% of net worth (maintains usefulness at all levels)
    const currentNetWorth = netWorth(state);
    const percentage = 0.001 + (payloadRoll(state, 'distant_relative_inheritance')('pct') * 0.002); // 0.1-0.3% of net worth
    const baseInheritance = Math.floor(currentNetWorth * percentage);
    const inheritance = Math.max(5000, Math.min(50000, baseInheritance)); // Floor $5K, cap $50K

    return {
      id: 'distant_relative_inheritance',
      description: `You receive news that a distant relative passed away and left you $${inheritance.toLocaleString('en-US')} in their will.`,
      choices: [
        { id: 'accept', text: 'Accept the inheritance', effects: { money: inheritance, stats: { happiness: -5 } } },
        { id: 'donate', text: 'Donate to charity in their name', effects: { stats: { happiness: 10, reputation: 15 } } },
      ],
    };
  },
};

const freelanceOpportunity: EventTemplate = {
  id: 'freelance_opportunity',
  category: 'economy',
  weight: 0.4,
  generate: () => ({
    id: 'freelance_opportunity',
    description: 'Someone offers you a freelance project that would pay well but take up your free time.',
    choices: [
      { id: 'accept', text: 'Take the project', effects: { money: 800, stats: { energy: -20, happiness: -10 } } },
      { id: 'decline', text: 'Focus on life balance', effects: { stats: { happiness: 5 } } },
    ],
  }),
};

// ============================================
// CHALLENGE EVENTS
// ============================================

/** The investigator's fee in `card_fraud`, paid win or lose. */
export const CARD_FRAUD_INVESTIGATOR_FEE_USD = 200;
/** Chance the investigator recovers the whole stolen sum in `card_fraud`. */
export const CARD_FRAUD_INVESTIGATOR_SUCCESS_CHANCE = 0.5;

// `card_fraud`, not `identity_theft`: `personalCrises.ts` registers its own
// `identity_theft` in the same pool, and two templates under one id share a
// cooldown, an event-log identity and a category - whichever was picked, the
// other was what the log and the resolver's category lists believed it was.
const identityTheft: EventTemplate = {
  id: 'card_fraud',
  category: 'economy',
  weight: 0.2,
  condition: state => state.stats.money >= 1000,
  generate: (state) => {
    const stolenAmount = Math.min(Math.floor(state.stats.money * 0.1), 500);
    // The investigator is a gamble: the fee buys a CHANCE at the whole sum.
    // It used to be a flat -$200 that silently recovered everything, so once
    // the theft passed $400 it beat reporting on money AND happiness - the
    // bank route was strictly dominated (2026-10-23 audit, EVT2).
    const recovered = payloadRoll(state, 'card_fraud')('investigator') < CARD_FRAUD_INVESTIGATOR_SUCCESS_CHANCE;
    return {
      id: 'card_fraud',
      description: `Your identity was stolen! Someone made unauthorized purchases of $${stolenAmount}.`,
      choices: [
        { id: 'report', text: 'Report to bank (recover 50%)', effects: { money: Math.floor(-stolenAmount * 0.5), stats: { happiness: -10 } } },
        {
          id: 'pursue',
          text: `Hire an investigator ($${CARD_FRAUD_INVESTIGATOR_FEE_USD} - recover all of it, or none)`,
          outcomeHidden: true,
          stake: CARD_FRAUD_INVESTIGATOR_FEE_USD + stolenAmount,
          effects: recovered
            ? { money: -CARD_FRAUD_INVESTIGATOR_FEE_USD, stats: { happiness: -2 } }
            : { money: -(CARD_FRAUD_INVESTIGATOR_FEE_USD + stolenAmount), stats: { happiness: -12 } },
        },
      ],
    };
  },
};

const naturalDisaster: EventTemplate = {
  id: 'natural_disaster',
  category: 'general',
  weight: 0.15,
  generate: () => ({
    id: 'natural_disaster',
    description: 'A severe storm has damaged your neighborhood. Some repairs are needed.',
    choices: [
      { id: 'repair', text: 'Repair immediately', effects: { money: -1500, stats: { happiness: -5 } } },
      // There is no home insurance in the game, so nothing pays out later.
      { id: 'wait', text: 'Patch it up cheaply for now', effects: { money: -500, stats: { happiness: -15, health: -5 } } },
      { id: 'help', text: 'Help neighbors first', effects: { money: -2000, stats: { reputation: 20 } } },
    ],
  }),
};

const healthScare: EventTemplate = {
  id: 'health_scare',
  category: 'health',
  weight: 0.3,
  condition: state => state.stats.health < 70,
  generate: () => ({
    id: 'health_scare',
    description: 'You experience unusual symptoms and the doctor recommends tests.',
    choices: [
      { id: 'tests', text: 'Get all tests done', effects: { money: -500, stats: { health: 20, happiness: -10 } } },
      { id: 'basic', text: 'Just basic checkup', effects: { money: -100, stats: { health: 5, happiness: -5 } } },
      { id: 'ignore', text: 'Ignore for now', effects: { stats: { health: -10 } } },
    ],
  }),
};

const carAccident: EventTemplate = {
  id: 'car_accident',
  category: 'general',
  weight: 0.2,
  condition: state => eventVehicle(state) !== undefined,
  generate: state => {
    // EVT-18: "Report to police" (-$100, +5 rep) beat both other choices on
    // every axis, and "File insurance claim" ignored the car's real policy.
    // The police route is now a seeded gamble on the driver being found, and
    // the claim is only offered when the car is insured, at what the policy
    // leaves the player to pay.
    const roll = payloadRoll(state, 'car_accident');
    const car = (Array.isArray(state.vehicles) ? state.vehicles : []).find(v => v?.id === eventVehicle(state)?.id);
    const repair = CAR_ACCIDENT_REPAIR_USD;
    const driverFound = roll('driver-found') < CAR_ACCIDENT_DRIVER_FOUND_CHANCE;
    const policy = car?.insurance;
    const coverage = policy?.active && typeof policy.coveragePercent === 'number' && Number.isFinite(policy.coveragePercent)
      ? Math.max(0, Math.min(100, policy.coveragePercent)) / 100
      : 0;
    const insuredShare = Math.round(repair * (1 - coverage));
    const choices: EventChoice[] = [
      {
        id: 'police',
        text: 'Report it and wait for the police',
        outcomeHidden: true,
        stake: repair + CAR_ACCIDENT_POLICE_FEE_USD,
        effects: driverFound
          ? { money: -CAR_ACCIDENT_POLICE_FEE_USD, stats: { reputation: 3 } }
          : { money: -(repair + CAR_ACCIDENT_POLICE_FEE_USD), stats: { happiness: -10 } },
      },
    ];
    // An insured car claims INSTEAD of paying in full: offering both would put
    // a strictly worse choice next to the claim.
    if (coverage > 0) {
      choices.push({ id: 'insurance', text: `File an insurance claim (you pay $${insuredShare.toLocaleString('en-US')})`, effects: { money: -insuredShare, stats: { happiness: -3 } } });
    } else {
      choices.push({ id: 'pay', text: `Pay for repairs yourself ($${repair.toLocaleString('en-US')})`, effects: { money: -repair, stats: { happiness: -5 } } });
    }
    return {
      id: 'car_accident',
      description: `Someone hit your parked ${eventVehicle(state)?.name ?? 'car'} and drove off. You have the license plate number.`,
      choices,
    };
  },
};

/** What the hit-and-run repair costs before anyone else pays for it. */
export const CAR_ACCIDENT_REPAIR_USD = 800;
/** Report fee for the police route. */
export const CAR_ACCIDENT_POLICE_FEE_USD = 100;
/** Chance the police find the driver, whose insurer then pays the repair. */
export const CAR_ACCIDENT_DRIVER_FOUND_CHANCE = 0.5;

// ============================================
// FAME EVENTS (when followers > 10k)
// ============================================

const interviewRequest: EventTemplate = {
  id: 'interview_request',
  category: 'general',
  weight: 0.5,
  condition: state => (state.socialMedia?.followers || 0) >= 10000,
  generate: () => ({
    id: 'interview_request',
    description: 'A local news outlet wants to interview you about your growing influence!',
    choices: [
      { id: 'accept', text: 'Accept the interview', effects: { stats: { reputation: 25, happiness: 10 } } },
      { id: 'decline', text: 'Stay out of spotlight', effects: { stats: { happiness: 5 } } },
    ],
  }),
};

const scandalRumor: EventTemplate = {
  id: 'scandal_rumor',
  category: 'general',
  weight: 0.35,
  condition: state => (state.socialMedia?.followers || 0) >= 10000,
  generate: () => ({
    id: 'scandal_rumor',
    description: 'A tabloid is spreading false rumors about you. This could damage your reputation.',
    choices: [
      { id: 'sue', text: 'Sue for defamation', effects: { money: -5000, stats: { reputation: 15, happiness: -10 } } },
      { id: 'ignore', text: 'Ignore and move on', effects: { stats: { reputation: -10, happiness: -5 } } },
      { id: 'statement', text: 'Release public statement', effects: { money: -500, stats: { reputation: 5, happiness: -5 } } },
    ],
  }),
};

const fanEncounter: EventTemplate = {
  id: 'fan_encounter',
  category: 'general',
  weight: 0.45,
  condition: state => (state.socialMedia?.followers || 0) >= 5000,
  generate: () => ({
    id: 'fan_encounter',
    description: "Someone recognizes you from social media and asks for a photo!",
    choices: [
      { id: 'photo', text: 'Take a photo with them', effects: { stats: { happiness: 10, reputation: 5 } } },
      { id: 'chat', text: 'Have a nice chat', effects: { stats: { happiness: 15 } } },
      { id: 'decline', text: 'Politely decline', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const brandDealOffer: EventTemplate = {
  id: 'brand_deal_offer',
  category: 'economy',
  weight: 0.4,
  condition: state => (state.socialMedia?.followers || 0) >= 10000,
  generate: (state) => {
    const payment = Math.floor((state.socialMedia?.followers || 10000) * 0.05);
    return {
      id: 'brand_deal_offer',
      description: `A company wants you to promote their product. They're offering $${payment.toLocaleString('en-US')}.`,
      choices: [
        { id: 'accept', text: 'Accept the deal', effects: { money: payment, stats: { reputation: -5 } } },
        { id: 'negotiate', text: 'Negotiate higher pay', effects: { money: Math.floor(payment * 1.5), stats: { reputation: -10 } } },
        { id: 'decline', text: 'Keep your integrity', effects: { stats: { reputation: 10 } } },
      ],
    };
  },
};

const viralMoment: EventTemplate = {
  id: 'viral_moment',
  category: 'general',
  weight: 0.25,
  condition: state => (state.socialMedia?.followers || 0) >= 1000,
  generate: () => ({
    id: 'viral_moment',
    description: "One of your posts is going viral! How do you want to capitalize on this?",
    choices: [
      { id: 'engage', text: 'Engage with comments', effects: { stats: { happiness: 15, reputation: 10, energy: -15 } } },
      { id: 'post_more', text: 'Post follow-up content', effects: { stats: { reputation: 15, energy: -20 } } },
      { id: 'enjoy', text: 'Just enjoy the moment', effects: { stats: { happiness: 20 } } },
    ],
  }),
};

// ============================================
// MISC LIFE EVENTS
// ============================================

const petsitterNeeded: EventTemplate = {
  id: 'petsitter_needed',
  category: 'general',
  weight: 0.35,
  condition: state => livingPets(state.pets).length > 0,
  generate: () => ({
    id: 'petsitter_needed',
    description: "A neighbor needs someone to pet-sit for the weekend. They'll pay!",
    choices: [
      { id: 'accept', text: 'Pet-sit for them', effects: { money: 150, stats: { happiness: 10, energy: -10 } } },
      { id: 'decline', text: 'Too busy', effects: {} },
    ],
  }),
};

const communityService: EventTemplate = {
  id: 'community_service',
  category: 'general',
  weight: 0.35,
  generate: () => ({
    id: 'community_service',
    description: 'The local community center is looking for volunteers this weekend.',
    choices: [
      { id: 'volunteer', text: 'Volunteer your time', effects: { stats: { happiness: 15, reputation: 10, energy: -15 } } },
      { id: 'donate', text: 'Donate money instead', effects: { money: -200, stats: { reputation: 8 } } },
      { id: 'skip', text: "You're too busy", effects: {} },
    ],
  }),
};

// STABILITY FIX: Scholarship event for poverty recovery path
// Triggers when player has <$500 for 20+ weeks and no education
const scholarshipOpportunity: EventTemplate = {
  id: 'scholarship_opportunity',
  category: 'economy',
  weight: 0.15,
  condition: state => {
    // Only trigger if player has been in poverty (low money) for extended period
    // STABILITY FIX: Reduced from 20 weeks to 12 weeks for faster recovery
    // `weeksInPoverty` is written by `applyPovertyTracking` in the week tick.
    // It had NO writer anywhere until 2026-08-14, so this condition was never
    // satisfiable and the whole recovery path was dead — see that module.
    const weeksInPoverty = 'weeksInPoverty' in state && typeof state.weeksInPoverty === 'number' ? state.weeksInPoverty : 0;
    const hasLowMoney = state.stats.money < POVERTY_MONEY_THRESHOLD;
    const hasNoEducation = !state.educations?.some(e => e.completed);
    return weeksInPoverty >= 12 && hasLowMoney && hasNoEducation; // Reduced from 20 to 12 weeks
  },
  generate: () => ({
    id: 'scholarship_opportunity',
    description: "A scholarship opportunity has come your way! A local organization noticed your financial struggles and is offering to cover your education costs.",
    choices: [
      { id: 'accept', text: 'Accept the scholarship (Free education!)', effects: { stats: { happiness: 20, reputation: 10 } }, special: 'grant_free_education' },
      { id: 'decline', text: 'Decline (you want to earn it yourself)', effects: { stats: { reputation: 5 } } },
    ],
  }),
};

const onlineCourse: EventTemplate = {
  id: 'online_course',
  category: 'general',
  weight: 0.4,
  generate: () => ({
    id: 'online_course',
    description: "There's a highly rated online course that could boost your skills.",
    choices: [
      { id: 'enroll', text: 'Enroll in the course', effects: { money: -300, stats: { happiness: 5 } } },
      { id: 'free', text: 'Find free alternatives', effects: { stats: { happiness: 3, energy: -10 } } },
      { id: 'skip', text: 'Maybe later', effects: {} },
    ],
  }),
};

const neighborConflict: EventTemplate = {
  id: 'neighbor_conflict',
  category: 'relationship',
  weight: 0.3,
  generate: () => ({
    id: 'neighbor_conflict',
    description: "Your neighbor complains about noise from your place. They seem upset.",
    choices: [
      { id: 'apologize', text: 'Apologize and be quieter', effects: { stats: { happiness: -5, reputation: 5 } } },
      { id: 'gift', text: 'Bring them a gift', effects: { money: -50, stats: { reputation: 10 } } },
      { id: 'ignore', text: 'Ignore their complaints', effects: { stats: { reputation: -10 } } },
    ],
  }),
};

const randomActKindness: EventTemplate = {
  id: 'random_act_kindness',
  category: 'general',
  weight: 0.4,
  generate: () => ({
    id: 'random_act_kindness',
    description: 'A stranger drops their wallet. You pick it up and find $200 inside.',
    choices: [
      { id: 'return', text: 'Return it to them', effects: { stats: { happiness: 15, reputation: 10 } } },
      { id: 'return_reward', text: 'Return it (they offer reward)', effects: { money: 40, stats: { happiness: 10, reputation: 8 } } },
      { id: 'keep', text: 'Keep the money', effects: { money: 200, stats: { happiness: -10, reputation: -15 } } },
    ],
  }),
};

const unexpectedGift: EventTemplate = {
  id: 'unexpected_gift',
  category: 'general',
  weight: 0.35,
  generate: () => ({
    id: 'unexpected_gift',
    description: 'A friend surprises you with a thoughtful gift for no particular reason.',
    choices: [
      { id: 'accept', text: 'Accept graciously', effects: { stats: { happiness: 15 } } },
      { id: 'return', text: 'Get them something too', effects: { money: -100, stats: { happiness: 20 } } },
    ],
  }),
};

const bookClubInvite: EventTemplate = {
  id: 'book_club_invite',
  category: 'relationship',
  weight: 0.35,
  generate: () => ({
    id: 'book_club_invite',
    description: "You're invited to join a local book club. Great way to meet people!",
    choices: [
      { id: 'join', text: 'Join the club', effects: { money: -30, stats: { happiness: 10 } } },
      { id: 'decline', text: "Not a reader", effects: {} },
    ],
  }),
};

const fitnessChallenge: EventTemplate = {
  id: 'fitness_challenge',
  category: 'health',
  weight: 0.4,
  generate: () => ({
    id: 'fitness_challenge',
    description: 'A friend challenges you to a 30-day fitness challenge.',
    choices: [
      { id: 'accept', text: 'Accept the challenge', effects: { stats: { fitness: 10, health: 10, happiness: 5, energy: -10 } } },
      { id: 'decline', text: "I'll pass", effects: {} },
    ],
  }),
};

// ============================================
// ADDITIONAL NEW EVENTS (25+ more)
// ============================================

const unexpectedPromotion: EventTemplate = {
  id: 'unexpected_promotion',
  category: 'economy',
  weight: 0.2,
  condition: state => Boolean(state.currentJob),
  generate: () => ({
    id: 'unexpected_promotion',
    // A one-off bonus, not a promotion: nothing here moves the career level or
    // the salary, so the copy must not promise either (2026-10-21 audit).
    description: 'Your boss calls you in unexpectedly - your work this quarter has earned you a one-off bonus!',
    choices: [
      { id: 'accept', text: 'Accept the $500 bonus', effects: { money: 500, stats: { happiness: 20, reputation: 10 } } },
      { id: 'negotiate', text: 'Negotiate for more', effects: { money: 800, stats: { happiness: 15, reputation: 5 } } },
    ],
  }),
};

const workplaceConflict: EventTemplate = {
  id: 'workplace_conflict',
  category: 'relationship',
  weight: 0.35,
  condition: state => Boolean(state.currentJob),
  generate: () => ({
    id: 'workplace_conflict',
    description: 'A coworker is spreading rumors about you at work.',
    choices: [
      { id: 'confront', text: 'Confront them directly', effects: { stats: { reputation: 5, happiness: -5 } } },
      { id: 'hr', text: 'Report to HR', effects: { stats: { reputation: 10, happiness: -10 } } },
      { id: 'ignore', text: 'Ignore it', effects: { stats: { happiness: -15 } } },
    ],
  }),
};

const surpriseParty: EventTemplate = {
  id: 'surprise_party',
  category: 'relationship',
  weight: 0.25,
  condition: state => friendsOf(state).length >= 2,
  generate: state => {
    // EVT-18: "Get emotional" (+30) beat "Enjoy the party" (+25, -10 energy)
    // outright. Partying all night now costs energy and buys the host's bond;
    // the quiet thank-you is cheaper on both.
    const host = pickSeeded(friendsOf(state), payloadRoll(state, 'surprise_party'), 'host');
    return {
      id: 'surprise_party',
      description: `${host?.name ?? 'Your friends'} and the rest of your friends throw a surprise party for you!`,
      relationId: host?.id,
      choices: [
        { id: 'enjoy', text: 'Party until sunrise', effects: { stats: { happiness: 25, energy: -15 }, relationship: 6 } },
        { id: 'emotional', text: 'Get emotional and thank everyone', effects: { stats: { happiness: 15 } } },
      ],
    };
  },
};

const phoneLost: EventTemplate = {
  id: 'phone_lost',
  category: 'economy',
  weight: 0.3,
  generate: () => ({
    id: 'phone_lost',
    description: 'You lost your phone! This is going to be an expensive replacement.',
    choices: [
      { id: 'new_phone', text: 'Buy a new phone', effects: { money: -800, stats: { happiness: -10 } } },
      { id: 'cheap_phone', text: 'Get a cheap replacement', effects: { money: -200, stats: { happiness: -15 } } },
      { id: 'search', text: 'Search everywhere first', effects: { money: 0, stats: { happiness: -5, energy: -15 } } },
    ],
  }),
};

const sleepIssues: EventTemplate = {
  id: 'sleep_issues',
  category: 'health',
  weight: 0.35,
  condition: state => state.stats.energy < 50,
  generate: () => ({
    id: 'sleep_issues',
    description: "You've been having trouble sleeping lately. It's affecting your energy.",
    choices: [
      { id: 'doctor', text: 'See a sleep specialist', effects: { money: -300, stats: { health: 10, energy: 15 } } },
      { id: 'melatonin', text: 'Try natural remedies', effects: { money: -50, stats: { energy: 5 } } },
      { id: 'ignore', text: 'Push through it', effects: { stats: { health: -10, energy: -10 } } },
    ],
  }),
};

const mentorOffer: EventTemplate = {
  id: 'mentor_offer',
  category: 'general',
  weight: 0.25,
  condition: state => Boolean(state.currentJob),
  generate: () => ({
    id: 'mentor_offer',
    description: 'A successful professional offers to mentor you in your career.',
    choices: [
      { id: 'accept', text: 'Accept gratefully', effects: { stats: { reputation: 15, happiness: 10 } }, followUpEventId: 'mentors_test', followUpDelayWeeks: 4 },
      { id: 'decline', text: 'Politely decline', effects: {} },
    ],
  }),
};

const neighborMovingAway: EventTemplate = {
  id: 'neighbor_moving',
  category: 'relationship',
  weight: 0.3,
  generate: () => ({
    id: 'neighbor_moving',
    description: 'Your friendly neighbor is moving away. They ask if you want any furniture.',
    choices: [
      { id: 'take', text: 'Accept the furniture', effects: { stats: { happiness: 10 } } },
      { id: 'help', text: 'Help them move', effects: { stats: { happiness: 15, energy: -15, reputation: 5 } } },
      { id: 'goodbye', text: 'Just say goodbye', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const hobbyDiscover: EventTemplate = {
  id: 'hobby_discover',
  category: 'general',
  weight: 0.35,
  generate: () => ({
    id: 'hobby_discover',
    description: 'You stumble upon a new hobby that looks interesting - woodworking!',
    choices: [
      { id: 'try', text: 'Give it a try', effects: { money: -200, stats: { happiness: 15 } } },
      { id: 'skip', text: 'Not for me', effects: {} },
    ],
  }),
};

const backPain: EventTemplate = {
  id: 'back_pain',
  category: 'health',
  weight: 0.35,
  generate: () => ({
    id: 'back_pain',
    description: 'You wake up with terrible back pain. It might need attention.',
    choices: [
      { id: 'chiropractor', text: 'See a chiropractor', effects: { money: -150, stats: { health: 15, happiness: 5 } } },
      { id: 'rest', text: 'Rest and stretch', effects: { stats: { health: 5, energy: -10 } } },
      { id: 'ignore', text: 'Power through', effects: { stats: { health: -10, happiness: -10 } } },
    ],
  }),
};

const roadTrip: EventTemplate = {
  id: 'road_trip',
  category: 'general',
  weight: 0.3,
  generate: () => ({
    id: 'road_trip',
    description: 'Friends invite you on a spontaneous weekend road trip!',
    choices: [
      { id: 'go', text: 'Road trip!', effects: { money: -300, stats: { happiness: 25, energy: -15 } } },
      { id: 'cant', text: 'Too busy this time', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const lostPet: EventTemplate = {
  id: 'lost_pet',
  category: 'general',
  weight: 0.25,
  condition: state => livingPets(state.pets).length > 0,
  generate: () => ({
    id: 'lost_pet',
    description: 'Your pet got out! You need to find them quickly!',
    choices: [
      { id: 'search', text: 'Search the neighborhood', effects: { stats: { happiness: -10, energy: -20 } } },
      { id: 'flyers', text: 'Put up lost pet flyers', effects: { money: -50, stats: { happiness: -15 } } },
      { id: 'reward', text: 'Offer a reward', effects: { money: -200, stats: { happiness: -5 } } },
    ],
  }),
};

const talentShow: EventTemplate = {
  id: 'talent_show',
  category: 'general',
  weight: 0.25,
  generate: () => ({
    id: 'talent_show',
    description: 'The local community center is hosting a talent show. Want to participate?',
    choices: [
      { id: 'perform', text: 'Show off your skills', effects: { stats: { happiness: 15, reputation: 10, energy: -15 } } },
      { id: 'watch', text: 'Just watch', effects: { stats: { happiness: 5 } } },
      { id: 'skip', text: 'Skip it', effects: {} },
    ],
  }),
};

const cookingDisaster: EventTemplate = {
  id: 'cooking_disaster',
  category: 'general',
  weight: 0.35,
  generate: () => ({
    id: 'cooking_disaster',
    description: 'You tried a new recipe and it went horribly wrong. Smoke alarm is going off!',
    choices: [
      { id: 'order', text: 'Order takeout instead', effects: { money: -40, stats: { happiness: 5 } } },
      { id: 'retry', text: 'Try again', effects: { money: -30, stats: { happiness: -5, energy: -10 } } },
      { id: 'laugh', text: 'Laugh it off', effects: { stats: { happiness: 10 } } },
    ],
  }),
};

const dentalCheckup: EventTemplate = {
  id: 'dental_checkup',
  category: 'health',
  weight: 0.3,
  generate: () => ({
    id: 'dental_checkup',
    description: "It's been a while since your last dental checkup. Time for a visit?",
    choices: [
      { id: 'go', text: 'Schedule appointment', effects: { money: -200, stats: { health: 10 } } },
      { id: 'delay', text: 'Put it off', effects: { stats: { health: -5 } } },
    ],
  }),
};

const parkRun: EventTemplate = {
  id: 'park_run',
  category: 'health',
  weight: 0.35,
  generate: () => ({
    id: 'park_run',
    description: 'There is a free community 5k run this weekend in the park.',
    choices: [
      { id: 'run', text: 'Sign up and run', effects: { stats: { fitness: 8, health: 5, happiness: 10, energy: -15 } } },
      { id: 'volunteer', text: 'Volunteer instead', effects: { stats: { reputation: 5, happiness: 5 } } },
      { id: 'skip', text: 'Skip it', effects: {} },
    ],
  }),
};

const carWash: EventTemplate = {
  id: 'car_wash',
  category: 'general',
  weight: 0.4,
  condition: state => eventVehicle(state) !== undefined,
  generate: state => ({
    id: 'car_wash',
    description: `Your ${eventVehicle(state)?.name ?? 'car'} is filthy. Time for a wash?`,
    choices: [
      { id: 'professional', text: 'Professional detailing', effects: { money: -100, stats: { happiness: 10 } } },
      { id: 'self', text: 'Wash it yourself', effects: { stats: { happiness: 5, energy: -10 } } },
      { id: 'ignore', text: "It's fine", effects: { stats: { happiness: -3 } } },
    ],
  }),
};

const musicFestival: EventTemplate = {
  id: 'music_festival',
  category: 'general',
  weight: 0.25,
  generate: () => ({
    id: 'music_festival',
    description: 'A popular music festival is coming to town this weekend!',
    choices: [
      { id: 'vip', text: 'Get VIP tickets', effects: { money: -500, stats: { happiness: 30, energy: -20 } } },
      { id: 'general', text: 'Get general admission', effects: { money: -150, stats: { happiness: 20, energy: -15 } } },
      { id: 'skip', text: 'Not my scene', effects: {} },
    ],
  }),
};

const gameNight: EventTemplate = {
  id: 'game_night',
  category: 'relationship',
  weight: 0.4,
  generate: () => ({
    id: 'game_night',
    description: 'Friends are organizing a board game night. Join them?',
    choices: [
      { id: 'host', text: 'Offer to host', effects: { money: -50, stats: { happiness: 20 } } },
      { id: 'attend', text: 'Just attend', effects: { stats: { happiness: 15 } } },
      { id: 'busy', text: 'Too busy', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const jobInterview: EventTemplate = {
  id: 'random_job_interview',
  category: 'economy',
  weight: 0.2,
  // "Happy where I am" needs somewhere to be. The call creates no job, so the
  // copy offers a conversation, not an interview that goes nowhere.
  condition: state => !!state.currentJob,
  generate: () => ({
    id: 'random_job_interview',
    description: 'A recruiter reaches out - they found your profile and want to tell you about a role.',
    choices: [
      { id: 'interview', text: 'Take the call - nice to be wanted', effects: { stats: { reputation: 10, happiness: 5 } } },
      { id: 'decline', text: 'Happy where I am', effects: {} },
    ],
  }),
};

const birthdayForgotten: EventTemplate = {
  id: 'birthday_forgotten',
  category: 'relationship',
  weight: 0.2,
  condition: state => friendsOf(state).length >= 1,
  generate: state => {
    // EVT-18: dinner (-$150, +5) beat the gift (-$200, -5) on both axes and no
    // choice touched the friend. Each one moves that friend's bond now: the
    // gift repairs the most, dinner is cheaper and nicer for you.
    const friend = pickSeeded(friendsOf(state), payloadRoll(state, 'birthday_forgotten'), 'friend');
    return {
      id: 'birthday_forgotten',
      description: `Oh no! You forgot ${friend?.name ? `${friend.name}'s` : "a friend's"} birthday. It was yesterday!`,
      relationId: friend?.id,
      choices: [
        { id: 'apologize', text: 'Apologize profusely', effects: { stats: { happiness: -3 }, relationship: -8 } },
        { id: 'gift', text: 'Buy an expensive gift', effects: { money: -200, stats: { happiness: -2 }, relationship: 6 } },
        { id: 'dinner', text: 'Take them to dinner', effects: { money: -150, stats: { happiness: 5 }, relationship: 2 } },
      ],
    };
  },
};

const taxRefund: EventTemplate = {
  id: 'tax_refund',
  category: 'economy',
  weight: 0.2,
  generate: state => {
    const refund = Math.floor(payloadRoll(state, 'tax_refund')('amount') * 1500) + 500;
    return {
      id: 'tax_refund',
      description: `Good news! You're getting a tax refund of $${refund}!`,
      choices: [
        { id: 'save', text: 'Save it', effects: { money: refund, stats: { happiness: 10 } } },
        { id: 'splurge', text: 'Treat yourself', effects: { money: Math.floor(refund * 0.5), stats: { happiness: 20 } } },
      ],
    };
  },
};

const powerOutage: EventTemplate = {
  id: 'power_outage',
  category: 'general',
  weight: 0.3,
  generate: () => ({
    id: 'power_outage',
    description: 'A massive power outage hits your area. Could last hours!',
    choices: [
      { id: 'wait', text: 'Wait it out at home', effects: { stats: { happiness: -10 } } },
      { id: 'cafe', text: 'Go to a cafe', effects: { money: -30, stats: { happiness: 5 } } },
      { id: 'friend', text: "Go to a friend's house", effects: { stats: { happiness: 10 } } },
    ],
  }),
};

const charitableRequest: EventTemplate = {
  id: 'charitable_request',
  category: 'general',
  weight: 0.35,
  generate: () => ({
    id: 'charitable_request',
    description: 'A charity calls asking for a donation to help homeless families.',
    choices: [
      { id: 'generous', text: 'Donate generously', effects: { money: -200, stats: { happiness: 15, reputation: 10 } } },
      { id: 'small', text: 'Give a small amount', effects: { money: -50, stats: { happiness: 5, reputation: 3 } } },
      { id: 'decline', text: 'Not right now', effects: {} },
    ],
  }),
};

const allergySeason: EventTemplate = {
  id: 'allergy_season',
  category: 'health',
  weight: 0.35,
  generate: () => ({
    id: 'allergy_season',
    description: 'Allergy season hits hard. Your eyes are watering and you can not stop sneezing!',
    choices: [
      { id: 'medicine', text: 'Buy allergy medicine', effects: { money: -40, stats: { health: 10 } } },
      { id: 'natural', text: 'Try natural remedies', effects: { money: -20, stats: { health: 5 } } },
      { id: 'suffer', text: 'Just deal with it', effects: { stats: { health: -5, happiness: -10 } } },
    ],
  }),
};

const socialMediaDetox: EventTemplate = {
  id: 'social_media_detox',
  category: 'health',
  weight: 0.3,
  generate: () => ({
    id: 'social_media_detox',
    description: 'You realize you have been spending too much time on social media. Time for a break?',
    choices: [
      { id: 'detox', text: 'Take a week off', effects: { stats: { happiness: 15, energy: 10 } } },
      { id: 'limit', text: 'Set time limits', effects: { stats: { happiness: 5 } } },
      { id: 'continue', text: 'It is fine', effects: { stats: { happiness: -5 } } },
    ],
  }),
};

const antiqueFinding: EventTemplate = {
  id: 'antique_finding',
  category: 'economy',
  weight: 0.15,
  generate: state => ({
    id: 'antique_finding',
    description: 'You find an old item at a garage sale that might be valuable!',
    choices: [
      // Net outcome against the $50 the copy names: a find sells for $450
      // (+$400), junk loses the $50 - it used to lose $100 for a $50 purchase.
      // Rolled, so hidden; gated on the $50 it puts at risk.
      { id: 'buy_appraise', text: 'Buy it ($50) and get it appraised', outcomeHidden: true, stake: 50, effects: { money: payloadRoll(state, 'antique_finding')('appraisal') > 0.5 ? 400 : -50, stats: { happiness: 10 } } },
      { id: 'skip', text: 'Probably junk', effects: {} },
    ],
  }),
};

const volunteerCoach: EventTemplate = {
  id: 'volunteer_coach',
  category: 'general',
  weight: 0.25,
  generate: () => ({
    id: 'volunteer_coach',
    description: 'The local youth sports team needs a volunteer coach. Interested?',
    choices: [
      { id: 'coach', text: 'Volunteer to coach', effects: { stats: { reputation: 15, happiness: 10, energy: -15 } } },
      { id: 'assist', text: 'Help out occasionally', effects: { stats: { reputation: 5, happiness: 5 } } },
      { id: 'decline', text: 'Not enough time', effects: {} },
    ],
  }),
};

const wineSurvey: EventTemplate = {
  id: 'wine_survey',
  category: 'general',
  weight: 0.3,
  condition: state => (state.date?.age || 18) >= 21,
  generate: () => ({
    id: 'wine_survey',
    description: 'A winery is offering free wine tasting in exchange for feedback.',
    choices: [
      { id: 'attend', text: 'Attend the tasting', effects: { stats: { happiness: 15, energy: -5 } } },
      { id: 'skip', text: 'Not interested', effects: {} },
    ],
  }),
};

// Vehicle Events
const speedingTicket: EventTemplate = {
  id: 'speeding_ticket',
  category: 'economy',
  weight: 0.15,
  condition: state => !!(state.vehicles || []).length && !!state.activeVehicleId,
  generate: state => {
    const vehicle = (state.vehicles || []).find(v => v.id === state.activeVehicleId);
    const roll = payloadRoll(state, 'speeding_ticket');
    const fine = 150 + Math.floor(roll('fine') * 100);
    return {
      id: 'speeding_ticket',
      description: `You got pulled over for speeding in your ${vehicle?.name || 'vehicle'}. The officer issues a ticket.`,
      choices: [
        { id: 'pay', text: `Pay the $${fine} fine`, effects: { money: -fine, stats: { reputation: -2 } } },
        { id: 'contest', text: 'Contest the ticket ($50 court fee)', outcomeHidden: true, effects: { money: roll('contest-outcome') > 0.3 ? -50 : -fine, stats: { reputation: -1 } } },
      ],
    };
  },
};

const vehicleTheft: EventTemplate = {
  id: 'vehicle_theft',
  category: 'economy',
  weight: 0.05,
  condition: state => (state.vehicles || []).length > 0,
  generate: state => {
    const vehicles = state.vehicles || [];
    const roll = payloadRoll(state, 'vehicle_theft');
    const vehicle = pickSeeded(vehicles, roll, 'vehicle');
    const hasInsurance = vehicle.insurance?.active;
    const recoveryChance = roll('recovery');

    return {
      id: 'vehicle_theft',
      description: `Your ${vehicle.name} was stolen! ${recoveryChance > 0.3 ? 'Police found it, but it needs repairs.' : 'It\'s gone for good.'}`,
      choices: recoveryChance > 0.3
        ? [
          {
            id: 'repair',
            text: hasInsurance ? 'File insurance claim (covers most costs)' : `Pay $${Math.floor(vehicle.price * 0.3)} for repairs`,
            effects: { money: hasInsurance ? -Math.floor(vehicle.price * 0.05) : -Math.floor(vehicle.price * 0.3), stats: { happiness: -10 } }
          },
        ]
        : [
          {
            id: 'accept',
            text: hasInsurance ? 'File insurance claim (get partial reimbursement)' : 'Accept the loss',
            effects: { money: hasInsurance ? Math.floor(vehicle.price * 0.5) : 0, stats: { happiness: -20, reputation: -5 } },
            // "Gone for good" has to mean it: the car used to stay in the garage
            // while insurance paid out half its price on top.
            special: 'lose_vehicle',
            vehicleId: vehicle.id,
          },
        ],
    };
  },
};

/** Condition points a car loses when its breakdown is left unrepaired. */
export const VEHICLE_BREAKDOWN_DELAY_DAMAGE = 15;

const vehicleBreakdown: EventTemplate = {
  id: 'vehicle_breakdown',
  category: 'economy',
  weight: 0.2,
  condition: state => !!(state.vehicles || []).length && !!state.activeVehicleId,
  generate: state => {
    const vehicle = (state.vehicles || []).find(v => v.id === state.activeVehicleId);
    if (!vehicle) return { id: 'vehicle_breakdown', description: '', choices: [] };

    const repairCost = vehicle.condition < 30 ? 500 : vehicle.condition < 60 ? 300 : 150;
    const hasInsurance = vehicle.insurance?.active;
    const coveredCost = hasInsurance ? Math.floor(repairCost * (1 - (vehicle.insurance?.coveragePercent || 0) / 100)) : repairCost;

    return {
      id: 'vehicle_breakdown',
      description: `Your ${vehicle.name} broke down on the highway! ${vehicle.condition < 30 ? 'The engine needs major repairs.' : 'It needs immediate attention.'}`,
      choices: [
        {
          id: 'repair',
          // Fixes THIS breakdown and gets the car moving; it is not the
          // garage's full service, which is what restores condition.
          text: hasInsurance ? `Get it running again (insurance covers ${vehicle.insurance?.coveragePercent || 0}%, pay $${coveredCost})` : `Pay $${repairCost} to get it running again`,
          effects: { money: -coveredCost, stats: { happiness: -5 } }
        },
        {
          id: 'delay',
          text: `Wait and see (condition -${VEHICLE_BREAKDOWN_DELAY_DAMAGE})`,
          effects: { stats: { happiness: -10, energy: -5 } },
          // The copy promised the car gets worse; this is what makes it true.
          special: 'damage_vehicle',
          vehicleId: vehicle.id,
          vehicleConditionLoss: VEHICLE_BREAKDOWN_DELAY_DAMAGE,
        },
      ],
    };
  },
};

const parkingTicket: EventTemplate = {
  id: 'parking_ticket',
  category: 'economy',
  weight: 0.25,
  condition: state => !!(state.vehicles || []).length && !!state.activeVehicleId,
  generate: state => {
    const roll = payloadRoll(state, 'parking_ticket');
    const fine = 50 + Math.floor(roll('fine') * 50);
    return {
      id: 'parking_ticket',
      description: 'You find a parking ticket on your windshield. Expired meter!',
      choices: [
        { id: 'pay', text: `Pay the $${fine} fine`, effects: { money: -fine } },
        { id: 'ignore', text: 'Ignore it (risk higher fine)', outcomeHidden: true, effects: { money: roll('ignore-outcome') > 0.5 ? -fine * 2 : -fine, stats: { reputation: -2 } } },
      ],
    };
  },
};

// ── Life-Moment Payoff Events ──────────────────────────────────────────────
// Resolutions to setup choices made in the Life Moments system
// (lib/lifeMoments/lifeMomentGenerator.ts). Picking a "risky" or "kind" branch
// there attaches a HiddenConsequence that, after a delay, unlocks the matching
// payoff id below - via consequenceState.unlockedEvents (for `unlock_event`) or
// consequenceState.eventWeightModifiers (for `modify_weight`). Each self-gates
// on choiceHistory so it fires EXACTLY ONCE: resolving it records the choice,
// which flips the condition false. Without these templates the unlock flags
// were set but never consumed (the promised payoff never arrived).

/** True when a life-moment `unlock_event` fired for `id` and it's unresolved. */
const payoffReady = (state: GameState, id: string): boolean => {
  const cs = state.consequenceState;
  if (!cs) return false;
  const unlocked = (cs.unlockedEvents ?? []).includes(id);
  const resolved = (cs.choiceHistory ?? []).some(c => c.eventId === id);
  return unlocked && !resolved;
};

/** True when a `modify_weight` life-moment fired for `id` and it's unresolved. */
const weightPayoffReady = (state: GameState, id: string): boolean => {
  const cs = state.consequenceState;
  if (!cs) return false;
  const triggered = (cs.eventWeightModifiers?.[id] ?? 0) > 0;
  const resolved = (cs.choiceHistory ?? []).some(c => c.eventId === id);
  return triggered && !resolved;
};

/**
 * Deterministic 0..1 roll seeded on the absolute week + a per-event salt.
 *
 * DETERMINISM FIX: this was `Math.sin(seed) * 10000` fractional parts - the exact
 * construction the weekly selection roll below abandoned, and for the same reason:
 * ECMAScript does not require bit-exact `Math.sin`, so a device on Hermes and CI on
 * V8 could disagree on which payoff branch a given week produces. Routed through
 * the same audited, integer-only seeded RNG (`makeWeeklyRoll` → mulberry32
 * finalizer); the numeric salt becomes a distinct key, which the helper keys on
 * collision-free. 2026-08-16 audit H7a.
 *
 * AND ON THE LIFE (Program 13): `salt` distinguishes one payoff template from
 * another, and the life salt distinguishes one player's outcome from another's.
 * Keyed on the week alone, every life that reached a given payoff in a given
 * week got the same branch of it.
 */
const payoffRoll = (state: GameState, salt: number): number =>
  makeLifeRoll(state, state.weeksLived || 0)(`payoff-${salt}`);

// Payoff to: tipping a street musician $5 (unlock_event, +5 weeks). A warm,
// low-stakes callback that rewards a small act of kindness.
const streetMusicianFriend: EventTemplate = {
  id: 'street_musician_friend',
  category: 'general',
  weight: 1.2, // gated by condition; high so the unlocked payoff surfaces promptly
  condition: state => payoffReady(state, 'street_musician_friend'),
  generate: () => ({
    id: 'street_musician_friend',
    description: 'You round a corner and there they are - the street musician you tipped weeks ago. Their face lights up in recognition. "You! This one\'s for you," they say, and start playing your favorite song right there on the sidewalk.',
    choices: [
      { id: 'listen', text: 'Stop and take it all in', effects: { stats: { happiness: 12, energy: 3 } } },
      { id: 'tip_again', text: 'Drop another $10 in the case', effects: { money: -10, stats: { happiness: 15, reputation: 3 }, karma: { dimension: 'generosity', amount: 3, reason: 'Tipped the street musician again' } } },
    ],
  }),
};

// Payoff to: going all-in on a friend's startup with a $5,000 windfall
// (unlock_event, +8 weeks). Seeded three-way outcome: big win / modest / bust.
const startupPayout: EventTemplate = {
  id: 'startup_payout',
  category: 'economy',
  weight: 1.2,
  condition: state => payoffReady(state, 'startup_payout'),
  generate: (state) => {
    const roll = payoffRoll(state, 271);
    if (roll < 0.4) {
      return {
        id: 'startup_payout',
        description: 'Your phone buzzes: the startup you bet $5,000 on just got acquired. Your stake is worth $25,000. The founder is texting you champagne emojis.',
        choices: [
          { id: 'cash_out', text: 'Cash out - take the $25,000', effects: { money: 25000, stats: { happiness: 20 } } },
          { id: 'reinvest', text: 'Roll it into their next round', effects: { money: 5000, stats: { happiness: 10, reputation: 6 } } },
        ],
      };
    }
    if (roll < 0.65) {
      return {
        id: 'startup_payout',
        description: 'The startup didn\'t moon, but it didn\'t die either. They buy out early backers at a small premium - you get $7,000 back on your $5,000.',
        choices: [
          { id: 'take', text: 'Take the $7,000 and move on', effects: { money: 7000, stats: { happiness: 6 } } },
          { id: 'gripe', text: 'Grumble it wasn\'t the moonshot promised', effects: { money: 7000, stats: { happiness: -2 } } },
        ],
      };
    }
    return {
      id: 'startup_payout',
      description: 'The email is short: "We\'ve made the difficult decision to wind down." Your $5,000 is gone. The founder is already "moving on to the next thing."',
      choices: [
        { id: 'shrug', text: 'Chalk it up to experience', effects: { stats: { happiness: -8, reputation: 2 } } },
        { id: 'bitter', text: 'Vow never to gamble on a pitch again', effects: { stats: { happiness: -4 }, karma: { dimension: 'honesty', amount: 1, reason: 'Took a loss with grace' } } },
      ],
    };
  },
};

// Payoff to: handing $1,000 to an acquaintance's "guaranteed" stock tip
// (unlock_event, +4 weeks). Mostly a scam - thematically, guaranteed rarely is.
const hotTipOutcome: EventTemplate = {
  id: 'hot_tip_outcome',
  category: 'economy',
  weight: 1.2,
  condition: state => payoffReady(state, 'hot_tip_outcome'),
  generate: (state) => {
    const roll = payoffRoll(state, 613);
    if (roll < 0.25) {
      return {
        id: 'hot_tip_outcome',
        description: 'Against all odds, the "guaranteed" tip actually hit. Your acquaintance wires you $2,400 on your $1,000 in. "Told you," he says.',
        choices: [
          { id: 'take', text: 'Take the winnings and thank your luck', effects: { money: 2400, stats: { happiness: 12 } } },
          { id: 'double', text: 'Ask to ride his next "sure thing"', effects: { money: 2400, stats: { happiness: 4, reputation: -2 } } },
        ],
      };
    }
    return {
      id: 'hot_tip_outcome',
      description: 'Your calls go to voicemail. The "guaranteed" stock cratered - or never existed. Your $1,000 is gone, and so is your slick acquaintance.',
      choices: [
        { id: 'learn', text: 'Take the lesson: guaranteed returns never are', effects: { stats: { happiness: -6, reputation: 3 } } },
        { id: 'chase', text: 'Waste an afternoon trying to track him down', effects: { stats: { happiness: -10, energy: -8 } } },
      ],
    };
  },
};

// Payoff to: "rounding up" the numbers when a manager pressured you
// (modify_weight, +0.15). Gated by the weight flag; the fudge comes back around.
const auditScandal: EventTemplate = {
  id: 'audit_scandal',
  category: 'general',
  weight: 1.2, // condition is the real gate (only fires once the fudge is flagged)
  condition: state => weightPayoffReady(state, 'audit_scandal'),
  generate: () => ({
    id: 'audit_scandal',
    description: 'An internal auditor flags the quarter you "rounded up." The numbers don\'t reconcile, and your name is on the report. She wants an explanation by Friday.',
    choices: [
      { id: 'come_clean', text: 'Come clean and take responsibility', effects: { stats: { reputation: -8, happiness: -5 }, karma: { dimension: 'honesty', amount: 5, reason: 'Owned up to falsified numbers' } } },
      { id: 'blame', text: 'Blame a "spreadsheet error" and hope it sticks', effects: { stats: { reputation: -3, happiness: -3 }, karma: { dimension: 'honesty', amount: -4, reason: 'Covered up falsified numbers' } } },
      { id: 'lawyer', text: 'Quietly lawyer up ($2,000)', effects: { money: -2000, stats: { reputation: 2 } } },
    ],
  }),
};

/**
 * R4-X6 - payoffs for `friend_invitation_exam` (lib/events/enhancedEvents.ts).
 *
 * That event is registered in this pool and fires. Each of its three choices
 * attaches hidden consequences naming a follow-up event, and NONE of those
 * follow-ups existed: `friend_helps_study`, `exam_success`,
 * `friend_respects_balance` and `friend_distant` had zero definitions anywhere.
 * The unlock flags were written into `consequenceState.unlockedEvents` and
 * never consumed - the same bug the four templates above were written to fix
 * for `lifeMomentGenerator.ts`. That pass simply did not reach this file.
 *
 * The fifth reference, `exam_results`, is handled at its own site rather than
 * here: it is a NEGATIVE weight modifier (-0.3), and `weightPayoffReady`
 * requires a positive one, so it could never have fired as a payoff even if a
 * template existed. See the note in `enhancedEvents.ts`.
 *
 * 2026-08-01 audit round 4.
 */

// Payoff to: going out the night before the exam (unlock_event, +2 weeks).
// The friend noticed the sacrifice and returns it.
const friendHelpsStudy: EventTemplate = {
  id: 'friend_helps_study',
  category: 'relationship',
  weight: 1.2, // gated by condition; high so the unlocked payoff surfaces promptly
  condition: state => payoffReady(state, 'friend_helps_study'),
  generate: () => ({
    id: 'friend_helps_study',
    description: 'Your friend turns up at your door with two coffees and a stack of practice papers. "You gave up a night for me," they say. "Let me give you one back."',
    choices: [
      { id: 'accept', text: 'Study together all evening', effects: { stats: { happiness: 8, energy: -10 }, relationship: 8 } },
      { id: 'coffee_only', text: 'Take the coffee, study alone', effects: { stats: { happiness: 4, energy: -5 }, relationship: 2 } },
    ],
  }),
};

// Payoff to: staying home to study (unlock_event, +1 week). The dedication
// lands - this is the branch the player gave up a night out for.
const examSuccess: EventTemplate = {
  id: 'exam_success',
  category: 'general',
  weight: 1.2,
  condition: state => payoffReady(state, 'exam_success'),
  generate: () => ({
    id: 'exam_success',
    description: 'The results are posted. You are near the top of the list - the night you stayed in is sitting right there in the number.',
    choices: [
      { id: 'celebrate', text: 'Let yourself enjoy it', effects: { stats: { happiness: 14, reputation: 3 } } },
      // Reputation, not `intelligence`: there is no such stat, so the +2 was
      // previewed as "Intelligence +2" and then silently dropped.
      { id: 'push_on', text: 'Bank the confidence and keep going', effects: { stats: { happiness: 6, energy: -4, reputation: 4 } } },
    ],
  }),
};

// Payoff to: taking the coffee break with a coworker (unlock_event, +3 weeks,
// lib/lifeMoments/lifeMomentGenerator.ts). The hidden effect promised "future
// networking opportunities may arise" and the consequence description promised
// an introduction - but the unlock flag named an id that existed ONLY as a
// FOLLOW_UP_EVENTS entry (reachable solely through the networking_event chain),
// so the flag was written and never consumed and the promised introduction
// never arrived. Same orphaned-unlock class as the R4-X6 fixes below; the
// choiceHistory self-gate also retires the flag for a save where the chain
// path already delivered an event under this id.
const networkingIntroduction: EventTemplate = {
  id: 'networking_opportunity',
  category: 'relationship',
  weight: 1.2, // gated by condition; high so the unlocked payoff surfaces promptly
  condition: state => payoffReady(state, 'networking_opportunity'),
  generate: () => ({
    id: 'networking_opportunity',
    description:
      'Your coworker from that coffee break waves you over. "There\'s someone you should meet," they say - a well-connected manager who has heard good things about you already.',
    choices: [
      { id: 'meet', text: 'Take the introduction', effects: { stats: { reputation: 10, happiness: 6, energy: -4 } } },
      { id: 'card_only', text: 'Swap contacts and keep it brief', effects: { stats: { reputation: 4, happiness: 2 } } },
    ],
  }),
};

// Payoff to: telling your friend honestly that you needed to study
// (unlock_event, +3 weeks). The mature branch - respected rather than resented.
const friendRespectsBalance: EventTemplate = {
  id: 'friend_respects_balance',
  category: 'relationship',
  weight: 1.2,
  condition: state => payoffReady(state, 'friend_respects_balance'),
  generate: () => ({
    id: 'friend_respects_balance',
    description: '"I was annoyed at the time," your friend admits, "but you were right to say no. I have started doing the same." They mean it.',
    choices: [
      { id: 'thank', text: 'Tell them it meant a lot to hear that', effects: { stats: { happiness: 10 }, relationship: 10 } },
      { id: 'plan', text: 'Make a plan for a night out you can both afford', effects: { stats: { happiness: 8, energy: -3 }, relationship: 6 } },
    ],
  }),
};

// Payoff to: choosing the exam over the friend (modify_weight, +0.2). The
// consequence the player was warned about, arriving.
const friendDistant: EventTemplate = {
  id: 'friend_distant',
  category: 'relationship',
  weight: 1.2, // condition is the real gate (only fires once the choice is flagged)
  condition: state => weightPayoffReady(state, 'friend_distant'),
  generate: () => ({
    id: 'friend_distant',
    description: 'Your friend has stopped inviting you to things. Not coldly - they just assume the answer is no now, and they have stopped asking.',
    choices: [
      { id: 'reach_out', text: 'Reach out first and make the effort', effects: { stats: { happiness: 5, energy: -6 }, relationship: 8 } },
      { id: 'let_it_go', text: 'Let the friendship cool', effects: { stats: { happiness: -8 }, relationship: -6 } },
    ],
  }),
};

// ── MP11: three connected story arcs (2026-09-19) ───────────────────────────
// Each arc is ONE setup with two viable responses, a delayed consequence per
// response, and an aftermath the sequel narrates. Authored entirely through the
// declarative `followUpEventId` API, so every one is life-salted and
// replay-stable by construction (the selector seeds on life + week). Sequels
// are weight 0 (they can never fire at random), the setups are `oncePerLife`
// (an arc is a story the life lived, not a loop), and outcomes use the seeded
// `payloadRoll` rather than Math.random.

// Arc 1 - work pressure. The manager offers a stretch project.
const workStretchProject: EventTemplate = {
  id: 'work_stretch_project',
  category: 'general',
  weight: 0.35,
  oncePerLife: true,
  condition: (state) => !!state.currentJob && weeksInThisLife(state) >= 12,
  generate: () => ({
    id: 'work_stretch_project',
    description:
      'Your manager pulls you aside: there is a stretch project, the kind that eats evenings for a month, and everyone knows who leads it gets noticed.',
    choices: [
      {
        id: 'take',
        text: 'Take it on',
        effects: { stats: { energy: -8, happiness: -4 } },
        followUpEventId: 'stretch_project_result',
        followUpDelayWeeks: 4,
      },
      {
        id: 'decline',
        text: 'Protect your evenings',
        effects: { stats: { happiness: 4 } },
        followUpEventId: 'stretch_project_passed',
        followUpDelayWeeks: 4,
      },
    ],
  }),
};

const stretchProjectResult: EventTemplate = {
  id: 'stretch_project_result',
  category: 'general',
  weight: 0,
  generate: (state) => {
    const roll = payloadRoll(state, 'stretch_project_result');
    if (roll('outcome') < 0.7) {
      return {
        id: 'stretch_project_result',
        description:
          'The stretch project landed. Your name was in the room when it was praised, and the long evenings look like an investment after all.',
        choices: [
          { id: 'press', text: 'Ask for more responsibility', effects: { stats: { reputation: 8, happiness: 6 } } },
          { id: 'recover', text: 'Bank the win and recover', effects: { stats: { happiness: 8, energy: 6 } } },
        ],
      };
    }
    return {
      id: 'stretch_project_result',
      description:
        'The stretch project slipped past its date. Nobody blames you outright, but the evenings were spent and the shine has worn off.',
      choices: [
        { id: 'own_it', text: 'Own the miss and reset', effects: { stats: { reputation: 3, happiness: -4 } } },
        { id: 'deflect', text: 'Point at the timeline', effects: { stats: { reputation: -5, happiness: -3 } } },
      ],
    };
  },
};

const stretchProjectPassed: EventTemplate = {
  id: 'stretch_project_passed',
  category: 'general',
  weight: 0,
  generate: (state) => {
    const roll = payloadRoll(state, 'stretch_project_passed');
    if (roll('outcome') < 0.6) {
      return {
        id: 'stretch_project_passed',
        description:
          'A colleague led the stretch project and got the recognition. You kept your evenings; they kept the credit.',
        choices: [
          { id: 'refocus', text: 'Pick a project you actually want', effects: { stats: { happiness: 6 } } },
          { id: 'sour', text: 'Let it rankle', effects: { stats: { happiness: -5, reputation: -2 } } },
        ],
      };
    }
    return {
      id: 'stretch_project_passed',
      description:
        'The colleague who took the project burned out by the end of it. Your evenings look like the better trade.',
      choices: [
        { id: 'reconnect', text: 'Check in on them', effects: { stats: { happiness: 5, reputation: 3 } } },
        { id: 'quiet', text: 'Stay out of it', effects: { stats: { happiness: 2 } } },
      ],
    };
  },
};

// Arc 2 - partner and family plans.
const familyPlanTalk: EventTemplate = {
  id: 'family_plan_talk',
  category: 'relationship',
  weight: 0.3,
  oncePerLife: true,
  condition: (state) =>
    weeksInThisLife(state) >= 20 && (state.relationships ?? []).some((r) => r.type === 'partner'),
  generate: (state) => {
    const partner = (state.relationships ?? []).find((r) => r.type === 'partner');
    if (!partner) {
      return {
        id: 'family_plan_talk',
        description: 'You think about what the next few years should hold.',
        choices: [{ id: 'wait', text: 'Continue', effects: {} }],
      };
    }
    return {
      id: 'family_plan_talk',
      description: `${partner.name} brings up the future - a place of your own, maybe a family - and asks where you actually see this going.`,
      relationId: partner.id,
      choices: [
        {
          id: 'plan',
          text: 'Plan it together',
          effects: { relationship: 10, stats: { happiness: 7 } },
          followUpEventId: 'family_plan_followthrough',
          followUpDelayWeeks: 6,
        },
        {
          id: 'not_yet',
          text: 'Not yet - keep it open',
          effects: { relationship: -8, stats: { happiness: -3 } },
          followUpEventId: 'family_plan_wait',
          followUpDelayWeeks: 6,
        },
      ],
    };
  },
};

const familyPlanFollowthrough: EventTemplate = {
  id: 'family_plan_followthrough',
  category: 'relationship',
  weight: 0,
  generate: (state) => {
    const roll = payloadRoll(state, 'family_plan_followthrough');
    if (roll('outcome') < 0.6) {
      return {
        id: 'family_plan_followthrough',
        description:
          'You and your partner start looking at places together. It is a lot of money, and the first time the plan feels real.',
        choices: [
          { id: 'commit', text: 'Commit to the plan', effects: { relationship: 8, stats: { happiness: 6 } } },
          { id: 'slow', text: 'One step at a time', effects: { relationship: 3, stats: { happiness: 3 } } },
        ],
      };
    }
    return {
      id: 'family_plan_followthrough',
      description:
        'The plan hits its first real cost sooner than either of you expected, and the conversation gets sharp.',
      choices: [
        { id: 'honest', text: 'Be honest about the numbers', effects: { relationship: 6, stats: { happiness: -2 } } },
        { id: 'avoid', text: 'Change the subject', effects: { relationship: -5, stats: { happiness: -3 } } },
      ],
    };
  },
};

const familyPlanWait: EventTemplate = {
  id: 'family_plan_wait',
  category: 'relationship',
  weight: 0,
  generate: (state) => {
    const roll = payloadRoll(state, 'family_plan_wait');
    if (roll('outcome') < 0.5) {
      return {
        id: 'family_plan_wait',
        description:
          'Your partner gave you the time you asked for. They bring it up again, gently, because it has not gone away.',
        choices: [
          { id: 'revisit', text: 'Revisit it properly', effects: { relationship: 6, stats: { happiness: 4 } } },
          { id: 'stall', text: 'Stall again', effects: { relationship: -6, stats: { happiness: -4 } } },
        ],
      };
    }
    return {
      id: 'family_plan_wait',
      description:
        'Your partner stops bringing it up. The quiet is not agreement, and you both know it.',
      choices: [
        { id: 'repair', text: 'Start the conversation yourself', effects: { relationship: 7, stats: { happiness: 3 } } },
        { id: 'drift', text: 'Let it drift', effects: { relationship: -8, stats: { happiness: -5 } } },
      ],
    };
  },
};

// Arc 3 - a business / creator opportunity.
const sideProjectOffer: EventTemplate = {
  id: 'side_project_offer',
  category: 'economy',
  weight: 0.3,
  oncePerLife: true,
  condition: (state) => (state.stats?.money ?? 0) >= 500 && weeksInThisLife(state) >= 16,
  generate: () => ({
    id: 'side_project_offer',
    description:
      'A friend who runs a small studio asks if you want in on a side project - a few hundred to start, and a share if it works.',
    choices: [
      {
        id: 'invest',
        text: 'Put in $500',
        effects: { money: -500, stats: { happiness: 3 } },
        followUpEventId: 'side_project_result',
        followUpDelayWeeks: 5,
      },
      {
        id: 'pass',
        text: 'Pass - not your money to risk',
        effects: { stats: { happiness: 1 } },
        followUpEventId: 'side_project_elsewhere',
        followUpDelayWeeks: 5,
      },
    ],
  }),
};

const sideProjectResult: EventTemplate = {
  id: 'side_project_result',
  category: 'economy',
  weight: 0,
  generate: (state) => {
    const roll = payloadRoll(state, 'side_project_result');
    if (roll('outcome') < 0.45) {
      return {
        id: 'side_project_result',
        description:
          'The side project found its audience. Your share lands, and the studio wants to talk about the next one.',
        choices: [
          { id: 'reinvest', text: 'Reinvest for a bigger share', effects: { money: -300, stats: { reputation: 5 } } },
          { id: 'take', text: 'Take the payout and the lesson', effects: { money: 1400, stats: { happiness: 6 } } },
        ],
      };
    }
    return {
      id: 'side_project_result',
      description:
        'The side project went quiet. The studio returns half your stake and a lesson about who does the work.',
      choices: [
        { id: 'learn', text: 'Take it as tuition', effects: { money: 250, stats: { reputation: 3 } } },
        { id: 'push', text: 'Push them to finish it', effects: { money: 100, relationship: -5, stats: { happiness: -4 } } },
      ],
    };
  },
};

const sideProjectElsewhere: EventTemplate = {
  id: 'side_project_elsewhere',
  category: 'economy',
  weight: 0,
  generate: () => ({
    id: 'side_project_elsewhere',
    description:
      'The studio went with someone else. Months later you see their work in a feed everyone you know is watching.',
    choices: [
      { id: 'start', text: 'Start your own version', effects: { money: -200, stats: { happiness: 5, energy: -5 } } },
      { id: 'shrug', text: 'Shrug and move on', effects: { stats: { happiness: 1 } } },
    ],
  }),
};

export const eventTemplates: EventTemplate[] = [
  // Life-Moment Payoff Events (self-gated; fire once when their setup unlocks them)
  streetMusicianFriend,
  startupPayout,
  hotTipOutcome,
  auditScandal,
  networkingIntroduction,
  // R4-X6 payoffs for the enhanced friend/exam event
  friendHelpsStudy,
  examSuccess,
  friendRespectsBalance,
  friendDistant,
  // Personal Crisis Events (added first for priority)
  ...personalCrisisEventTemplates,
  // Somebody shows up (Program 12). Every one is weight 0 unless the player is
  // genuinely in trouble AND has a bond at `BOND.close`, so a loner never sees
  // them and they cost that life nothing.
  ...friendSupportEventTemplates,
  // Economic Event Templates (for individual economic events, not global state)
  ...economyEventTemplates,
  // Regular Events
  jobBonus,
  sickDay,
  unexpectedBill,
  lotteryWin,
  partyAftermath, // weight 0 - sequel-only (lottery_win "spend")
  burglary,
  policeRaid,
  courtTrial,
  friendNeedsHelp,
  friendRepays, // weight 0 - sequel-only (friend_help "lend")
  friendManagedAlone, // weight 0 - sequel-only (friend_help "refuse")
  weddingEvent,
  honeymoonGlow, // weight 0 - sequel-only (wedding "marry")
  partnerCools, // weight 0 - sequel-only (wedding "wait")
  // MP11 arcs (2026-09-19): setup (weighted, oncePerLife) + two weight-0
  // sequels each. See the arc block above for the design.
  workStretchProject,
  stretchProjectResult, // weight 0 - sequel-only (work_stretch_project "take")
  stretchProjectPassed, // weight 0 - sequel-only (work_stretch_project "decline")
  familyPlanTalk,
  familyPlanFollowthrough, // weight 0 - sequel-only (family_plan_talk "plan")
  familyPlanWait, // weight 0 - sequel-only (family_plan_talk "not_yet")
  sideProjectOffer,
  sideProjectResult, // weight 0 - sequel-only (side_project_offer "invest")
  sideProjectElsewhere, // weight 0 - sequel-only (side_project_offer "pass")
  schoolFees,
  reportCard, // weight 0 - sequel-only (school_fees "pay")
  carBreakdown,
  diyFixFails, // weight 0 - sequel-only (car_breakdown "fix")
  foundWallet,
  charityEvent,
  charityRecognition, // weight 0 - sequel-only (charity_event "donate")
  gymInvitation,
  trainingBuddy, // weight 0 - sequel-only (gym_invite "join")
  streetFestival,
  festivalPhoto, // weight 0 - sequel-only (street_festival "attend")
  fluShot,
  homeMaintenance,
  decorContest,
  petIllness,
  petContest,
  marketCrash,
  sideGig,
  earningsReport,
  careerSpotlight,
  // Early Game Welcome Events (high weight, weeks 0-12 only)
  findCash,
  neighborJobTip,
  freeMeal,
  bankingAppTip,
  friendlyStranger,
  luckyCoin,
  // Variable Reward Events (all game stages)
  mysteryPackage,
  scratchTicket,
  talentScout,
  generousTipper,
  viralMomentRandom,
  // Political Events
  politicalScandal,
  electionCampaign,
  policyProposal,
  partyMeeting,
  mediaInterview,
  constituentComplaint,
  lobbyistOffer,
  politicalDebate,
  coalitionFormation,
  publicProtest,
  // Policy Voting Events
  policyVotingEvent,
  // More Political Events
  budgetCrisis,
  corruptionInvestigation,
  internationalSummit,
  whistleblower,
  townHall,
  partySplit,
  mediaLeak,
  emergencySession,
  endorsement,
  constituentPetition,
  politicalFundraiser,
  policyBacklash,
  // Stock Market Policy Events
  stockMarketRegulation,
  companyTaxIncentive,
  marketCrashPrevention,
  // Real Estate Policy Events
  housingMarketStimulus,
  affordableHousingSuccess,
  // Education Policy Events
  educationReformImpact,
  educationScholarshipSuccess,
  // Crypto Policy Events
  cryptoRegulationChange,
  cryptoMiningBoom,
  // Technology Policy Events
  rdInnovationBoost,
  techStartupSuccess,
  // Healthcare Policy Events
  healthcareInitiative,
  publicHealthImprovement,
  // Transportation Policy Events
  transportationSubsidy,
  transitExpansionSuccess,
  // NEW Life Milestone Events
  milestoneBirthday30,
  milestoneBirthday50,
  lifeInsuranceOffer,
  // NEW Social Connection Events
  oldFriendReturns,
  familyReunion,
  networkingEvent,
  // NEW Opportunity Events
  investmentTip,
  businessPartnership,
  distantRelativeInheritance,
  freelanceOpportunity,
  // NEW Challenge Events
  identityTheft,
  naturalDisaster,
  healthScare,
  carAccident,
  // Vehicle Events
  speedingTicket,
  vehicleTheft,
  vehicleBreakdown,
  parkingTicket,
  // NEW Fame Events
  interviewRequest,
  scandalRumor,
  fanEncounter,
  brandDealOffer,
  viralMoment,
  // NEW Misc Life Events
  petsitterNeeded,
  communityService,
  onlineCourse,
  neighborConflict,
  scholarshipOpportunity, // STABILITY FIX: Poverty recovery path
  randomActKindness,
  unexpectedGift,
  bookClubInvite,
  fitnessChallenge,
  // ADDITIONAL NEW EVENTS (25+ more)
  unexpectedPromotion,
  workplaceConflict,
  surpriseParty,
  phoneLost,
  sleepIssues,
  mentorOffer,
  mentorsTest, // weight 0 - sequel-only (mentor_offer "accept")
  neighborMovingAway,
  hobbyDiscover,
  backPain,
  roadTrip,
  lostPet,
  talentShow,
  cookingDisaster,
  dentalCheckup,
  parkRun,
  carWash,
  musicFestival,
  gameNight,
  jobInterview,
  birthdayForgotten,
  taxRefund,
  powerOutage,
  charitableRequest,
  allergySeason,
  socialMediaDetox,
  antiqueFinding,
  volunteerCoach,
  wineSurvey,
  // Enhanced events with tradeoffs and hidden consequences
  ...enhancedEventTemplates,
  // Life milestone events (relationships, family, age, wellness)
  ...lifeMilestoneEventTemplates,
  ...legalEventTemplates,
  // Inbox events - the non-adversarial half of the mail app (see inboxEvents.ts)
  ...inboxEventTemplates,
  // Career events (performance, workplace, firing)
  ...careerEventTemplates,
  // Travel events (experiences while on trips)
  ...travelEventTemplates,
  // Beats that name the player's OWN finished lives. Gated on `previousLives`,
  // so a first life never sees them and a deep dynasty meets a world that
  // remembers it (2026-08-25 endgame round).
  ...ancestorEventTemplates,
  // Near-miss events (tension builders - "you almost died!")
  ...nearMissEventTemplates,
  // Fame tier events (paparazzi, talk shows, stalkers - fame = double-edged sword)
  ...fameEventTemplates,
  // Secret/Easter egg events (hidden triggers, community discovery)
  // Legendary by construction: razor-thin conditions authored as community
  // discovery bait (money === 777777 and kin). Tagged at registration so a new
  // secret cannot ship unlabelled.
  ...secretEventTemplates.map((t) => ({ ...t, rarity: 'legendary' as const })),
  // Hobby-mastery events (fire for the hobbies you actively practice)
  ...hobbyEventTemplates,
  // Life-stage event packs (each strictly gated so it only fires in its own
  // chapter - see the pack files for the exact age/status conditions):
  //   childhood/teen (age 5-17), parent (has a child in-band),
  //   midlife (age 50-64), senior/retirement (age 65+ and/or retired).
  ...childhoodEventTemplates,
  ...parentEventTemplates,
  ...midlifeEventTemplates,
  ...seniorEventTemplates,
  // Late-game / wealth-tier pack - the ONLY templates that declare `moneyPct`,
  // so a choice is worth a fraction of net worth instead of a flat figure that
  // has become noise. Gated on the canonical netWorth() at four tiers ($1M /
  // $10M / $50M / $250M) plus 26 weeks INTO THIS LIFE, so an early-game player never
  // sees one. See lib/events/wealthEvents.ts for the calibration.
  ...wealthEventTemplates,
];

/**
 * Generate a registered pool template by id, for sequel delivery.
 *
 * The `pendingChainedEvents` consumer in the week loop used to resolve a due
 * follow-up ONLY against the 8-entry `FOLLOW_UP_EVENTS` registry, which is
 * what made `EventChoice.followUpEventId` unusable for the other ~390
 * templates. This is the lookup that opens the whole pool to it. Returns null
 * (never throws) for an unknown id or a generator that dies - the caller
 * dequeues in both cases, exactly as it always did for unknown follow-ups.
 *
 * The template's `condition` is deliberately NOT consulted: a sequel was
 * scheduled by a choice the player already made, and the generator itself is
 * responsible for degrading gracefully if the world has moved on (every
 * generator already must, because conditions are not re-checked between
 * generation and display).
 */
/**
 * Has a `oncePerLife` template already been lived this life?
 *
 * `eventLog` is per-life (a fresh life starts it empty; prestige does not
 * carry it), so "once per life" is exactly a membership check. The log is
 * capped at 500 - a template that scrolls off a very long life could in
 * principle refire, which is an accepted degradation, not a reason to grow
 * new state. (2026-08-24: the same "old friend" was returning for the first
 * time arbitrarily many times, and a birthday could fire repeatedly across
 * its 52-week age window.)
 */
export function oncePerLifeSpent(
  template: Pick<EventTemplate, 'id' | 'oncePerLife'>,
  eventLog: GameState['eventLog'] | undefined | null
): boolean {
  if (!template.oncePerLife) return false;
  if (!Array.isArray(eventLog)) return false;
  return eventLog.some(e => e && e.id === template.id);
}

/**
 * How long the SAME template is kept out of the weighted pool after firing.
 *
 * Until this existed, only the 16 `oncePerLife` templates had ANY repeat
 * guard — every other template could be picked again the very next eligible
 * week, and "the exact same thing happened twice in a month" is the single
 * cheapest way for ~340 authored events to read as 40 (2026-08-25 retention
 * audit). Half a game-year: at the late-game cadence (~1 event / 15 weeks)
 * this suppresses roughly the last two events lived, which is enough to stop
 * verbatim repeats without meaningfully shrinking a ~300-template pool.
 */
export const EVENT_REPEAT_COOLDOWN_WEEKS = 26;

/**
 * Template ids lived within the cooldown window, derived from `eventLog` —
 * the memory the game already writes — so this needs no new state, no
 * migration, and cannot drift from what actually happened (the same
 * derive-don't-store reasoning as the seasonal repeat fix, which replaced a
 * stored guard nobody wrote). Entries without a `weeksLived` stamp are
 * ignored rather than guessed at; a rewound-looking stamp (negative delta)
 * never suppresses.
 */
export function recentlyLivedEventIds(
  eventLog: GameState['eventLog'] | undefined | null,
  currentWeeksLived: number,
  cooldownWeeks: number = EVENT_REPEAT_COOLDOWN_WEEKS,
): Set<string> {
  const out = new Set<string>();
  if (!Array.isArray(eventLog)) return out;
  for (const e of eventLog) {
    if (!e || typeof e.id !== 'string') continue;
    const at = (e as { weeksLived?: unknown }).weeksLived;
    if (typeof at !== 'number' || !Number.isFinite(at)) continue;
    const delta = currentWeeksLived - at;
    if (delta >= 0 && delta < cooldownWeeks) out.add(e.id);
  }
  return out;
}

export function generateEventById(id: string, state: GameState): WeeklyEvent | null {
  const template = eventTemplates.find((t) => t.id === id);
  if (!template) return null;
  try {
    return template.generate(state);
  } catch (err) {
    logger.warn(`[events] sequel template '${id}' failed to generate`, { error: err });
    return null;
  }
}

// ── ENGAGEMENT: Multi-week event chain definitions ──
// Each chain is a sequence of events that create "one more turn" cliffhangers.
// Chains use the existing activeEventChain / eventChains fields on GameState.

interface EventChainDefinition {
  chainId: string;
  /**
   * Minimum weeks INTO THIS LIFE before this chain can trigger (compared
   * against `weeksInThisLife`, not the absolute `weeksLived` - see §4.2).
   */
  minWeeksLived: number;
  /** Upper bound, same life-relative basis. */
  maxWeeksLived?: number;
  /** Base probability per eligible week (before pity) */
  triggerChance: number;
  /** Additional condition */
  condition?: (state: GameState) => boolean;
  /** Ordered stages - each generates a WeeklyEvent */
  stages: ((state: GameState, stageIndex: number) => WeeklyEvent)[];
}

const eventChainDefinitions: EventChainDefinition[] = [
  // ── Health Scare: 3-stage chain ──
  {
    chainId: 'health_scare',
    minWeeksLived: 15,
    triggerChance: 0.03,
    condition: (s) => (s.stats?.health ?? 50) < 70,
    stages: [
      (_s, _i) => ({
        id: 'health_scare_symptoms',
        description:
          'You wake up with persistent chest pain and shortness of breath. Something feels wrong.',
        chainId: 'health_scare',
        chainStage: 0,
        choices: [
          {
            id: 'see_doctor',
            text: 'See a doctor immediately (-$200)',
            effects: { money: -200, stats: { energy: -10 } },
          },
          {
            id: 'ignore',
            text: 'Push through it',
            effects: { stats: { health: -8, energy: -5 } },
          },
        ],
      }),
      (s, _i) => {
        const sawDoctor = (s.eventLog || []).some(
          (e: any) => e.id === 'health_scare_symptoms' && e.choiceId === 'see_doctor',
        );
        return {
          id: 'health_scare_diagnosis',
          description: sawDoctor
            ? 'The doctor found the issue early. "Good thing you came in - we caught it before it got serious."'
            : 'The pain got worse. A trip to the ER reveals a condition that could have been caught earlier.',
          chainId: 'health_scare',
          chainStage: 1,
          choices: [
            {
              id: 'treatment',
              text: sawDoctor ? 'Start treatment (-$500)' : 'Emergency treatment (-$1,500)',
              effects: {
                money: sawDoctor ? -500 : -1500,
                stats: { health: sawDoctor ? 5 : -5, happiness: -10 },
              },
            },
            {
              id: 'alternative',
              text: 'Try lifestyle changes instead',
              effects: { stats: { happiness: -5, fitness: 5 } },
            },
          ],
        };
      },
      (s, _i) => {
        const gotTreatment = (s.eventLog || []).some(
          (e: any) => e.id === 'health_scare_diagnosis' && e.choiceId === 'treatment',
        );
        return {
          id: 'health_scare_recovery',
          description: gotTreatment
            ? 'After weeks of treatment, you feel better than ever. The experience changed your perspective on life.'
            : 'You managed to improve through sheer willpower, but the doctor warns it could return.',
          chainId: 'health_scare',
          chainStage: 2,
          choices: [
            {
              id: 'grateful',
              text: gotTreatment ? 'Embrace the new chapter' : 'Commit to healthier living',
              effects: {
                stats: {
                  health: gotTreatment ? 20 : 10,
                  happiness: 15,
                  fitness: gotTreatment ? 10 : 15,
                },
              },
            },
          ],
        };
      },
    ],
  },

  // ── Business Opportunity: 4-stage chain ──
  {
    chainId: 'business_opportunity',
    minWeeksLived: 20,
    triggerChance: 0.025,
    condition: (s) => (s.stats?.money ?? 0) >= 2000 && !!s.currentJob,
    stages: [
      (_s, _i) => ({
        id: 'biz_meet_investor',
        description:
          'At a networking event, a well-dressed stranger says: "I\'ve been watching your career. I have a proposition."',
        chainId: 'business_opportunity',
        chainStage: 0,
        choices: [
          { id: 'listen', text: 'Hear them out', effects: { stats: { happiness: 5 } } },
          { id: 'decline', text: 'Politely decline', effects: { stats: { happiness: -3 } } },
        ],
      }),
      (s, _i) => {
        const listened = (s.eventLog || []).some(
          (e: any) => e.id === 'biz_meet_investor' && e.choiceId === 'listen',
        );
        if (!listened) {
          return {
            id: 'biz_pitch',
            description:
              'You run into the investor again. "Last chance - this deal closes Friday."',
            chainId: 'business_opportunity',
            chainStage: 1,
            choices: [
              { id: 'invest_small', text: 'Invest a small amount (-$1,000)', effects: { money: -1000 } },
              { id: 'pass', text: 'Pass again', effects: {} },
            ],
          };
        }
        return {
          id: 'biz_pitch',
          description:
            'The investor presents the deal: a new venture in your field. "I need $2,000 to get started. You\'d own 20%."',
          chainId: 'business_opportunity',
          chainStage: 1,
          choices: [
            { id: 'invest_big', text: 'Go all in (-$2,000)', effects: { money: -2000, stats: { happiness: 10 } } },
            { id: 'invest_small', text: 'Invest half (-$1,000)', effects: { money: -1000 } },
            { id: 'pass', text: 'Too risky, pass', effects: {} },
          ],
        };
      },
      (_s, _i) => ({
        id: 'biz_waiting',
        description:
          'Weeks pass. The investment is showing early signs of activity. You receive a brief update: "Things are moving."',
        chainId: 'business_opportunity',
        chainStage: 2,
        choices: [
          { id: 'patient', text: 'Stay patient', effects: { stats: { happiness: -5 } } },
          { id: 'check_in', text: 'Check in on progress', effects: { stats: { energy: -5 } } },
        ],
      }),
      (s, _i) => {
        const investedBig = (s.eventLog || []).some(
          (e: any) => e.id === 'biz_pitch' && e.choiceId === 'invest_big',
        );
        const investedSmall = (s.eventLog || []).some(
          (e: any) => e.id === 'biz_pitch' && e.choiceId === 'invest_small',
        );
        const passed = !investedBig && !investedSmall;
        if (passed) {
          return {
            id: 'biz_results',
            description:
              'You hear the venture succeeded massively. The investors tripled their money. You feel a pang of regret.',
            chainId: 'business_opportunity',
            chainStage: 3,
            choices: [{ id: 'accept', text: 'Accept the lesson learned', effects: { stats: { happiness: -10 } } }],
          };
        }
        const payout = investedBig ? 6000 : 3000;
        return {
          id: 'biz_results',
          description: `The venture paid off! Your ${investedBig ? '$2,000' : '$1,000'} investment returned $${payout.toLocaleString('en-US')}.`,
          chainId: 'business_opportunity',
          chainStage: 3,
          choices: [
            {
              id: 'celebrate',
              text: `Collect your triple return (+$${payout.toLocaleString('en-US')})`,
              effects: { money: payout, stats: { happiness: 20 } },
            },
          ],
        };
      },
    ],
  },

  // ── Family Crisis: 3-stage chain ──
  {
    chainId: 'family_crisis',
    minWeeksLived: 25,
    triggerChance: 0.02,
    condition: (s) => (s.relationships || []).length > 0,
    stages: [
      (s, _i) => {
        const relationName = (s.relationships || [])[0]?.name || 'A close friend';
        return {
          id: 'family_crisis_call',
          description: `${relationName} calls you in tears: "I'm in serious trouble and I don't know who else to ask."`,
          chainId: 'family_crisis',
          chainStage: 0,
          choices: [
            { id: 'help_money', text: 'Send them money (-$500)', effects: { money: -500, stats: { happiness: -5 } } },
            { id: 'help_time', text: 'Drop everything and go help', effects: { stats: { energy: -25, happiness: -5 } } },
            { id: 'cant_help', text: '"I\'m sorry, I can\'t right now"', effects: { stats: { happiness: -15 } } },
          ],
        };
      },
      (s, _i) => {
        const helped =
          (s.eventLog || []).some(
            (e: any) =>
              e.id === 'family_crisis_call' && (e.choiceId === 'help_money' || e.choiceId === 'help_time'),
          );
        return {
          id: 'family_crisis_deepen',
          description: helped
            ? 'Your help made a real difference, but the situation is more complicated than expected. They need one more favor.'
            : "Things got worse. You hear through others that they're struggling badly. Guilt weighs on you.",
          chainId: 'family_crisis',
          chainStage: 1,
          choices: helped
            ? [
                { id: 'continue_help', text: 'See it through (-$300)', effects: { money: -300, stats: { energy: -10 } } },
                { id: 'set_boundary', text: '"I\'ve done what I can"', effects: { stats: { happiness: -10 } } },
              ]
            : [
                { id: 'reach_out', text: 'Reach out and apologize', effects: { stats: { happiness: 5, energy: -10 } } },
                { id: 'stay_away', text: 'Stay out of it', effects: { stats: { happiness: -15 } } },
              ],
        };
      },
      (s, _i) => {
        const helpedAtAll = (s.eventLog || []).some(
          (e: any) =>
            (e.id === 'family_crisis_call' && (e.choiceId === 'help_money' || e.choiceId === 'help_time')) ||
            (e.id === 'family_crisis_deepen' && (e.choiceId === 'continue_help' || e.choiceId === 'reach_out')),
        );
        return {
          id: 'family_crisis_resolution',
          description: helpedAtAll
            ? 'The crisis passed. They call you with tears of gratitude: "I will never forget what you did for me."'
            : 'The crisis eventually resolved, but the relationship may never be the same.',
          chainId: 'family_crisis',
          chainStage: 2,
          choices: [
            {
              id: 'reflect',
              text: helpedAtAll ? 'Feel proud of being there' : 'Reflect on what happened',
              effects: { stats: { happiness: helpedAtAll ? 25 : -5 }, money: helpedAtAll ? 200 : 0 },
            },
          ],
        };
      },
    ],
  },
];

/**
 * Check if any chain should start this week (used by rollWeeklyEvents).
 */
export function rollEventChain(state: GameState): WeeklyEvent | null {
  if (state.activeEventChain) return null;

  // Chain windows are "how far into THIS life" (15/20/25 weeks in), so they read
  // the life-relative counter. The SEED below deliberately stays on the absolute
  // `weeksLived` - it identifies the week, it does not gate on it.
  const wl = weeksInThisLife(state);
  const absoluteWeek = state.weeksLived || 0;
  const completedChainIds = (state.eventChains || [])
    .filter((c: any) => c.completed)
    .map((c: any) => c.chainId);

  for (const chain of eventChainDefinitions) {
    if (wl < chain.minWeeksLived) continue;
    if (chain.maxWeeksLived && wl > chain.maxWeeksLived) continue;
    if (completedChainIds.includes(chain.chainId)) continue;
    if (chain.condition && !chain.condition(state)) continue;

    // DETERMINISM: this was the last event roll on the `Math.sin(seed)`
    // construction - ECMAScript does not require bit-exact Math.sin, so
    // Hermes and V8 could disagree on which week a chain starts (the same
    // hole H7a closed for the payoff rolls). Routed through the audited
    // integer-only seeded RNG, salted by chainId so chains roll independently -
    // and by the LIFE (Program 13), or every life starts the same chain on the
    // same week, which is the same defect as the weekly pick above.
    const roll = makeLifeRoll(state, absoluteWeek)(`chain-start:${chain.chainId}`);
    if (roll < chain.triggerChance) {
      return chain.stages[0](state, 0);
    }
  }
  return null;
}

/**
 * Get the next event in an active chain.
 */
export function getNextChainEvent(state: GameState): WeeklyEvent | null {
  const active = state.activeEventChain;
  if (!active) return null;

  const chain = eventChainDefinitions.find((c) => c.chainId === active.chainId);
  if (!chain) return null;

  const nextStage = active.currentStage + 1;
  if (nextStage >= chain.stages.length) return null;

  return chain.stages[nextStage](state, nextStage);
}

/**
 * Authoritative stage count for an event chain. The week loop must use this
 * when starting a chain instead of a hardcoded default - a wrong total
 * force-completes the chain early and silently drops its final payout stage
 * (the `business_opportunity` chain, 4 stages, lost its results stage to a
 * hardcoded `3`). Returns `undefined` for unknown chains so callers can fall
 * back deliberately.
 */
export function getEventChainStageCount(chainId: string): number | undefined {
  return eventChainDefinitions.find((c) => c.chainId === chainId)?.stages.length;
}

/**
 * Chain bookkeeping for a resolved event: advance the active chain, complete it,
 * or start a new one.
 *
 * Pure and exported ON PURPOSE. This decision used to live inline inside
 * `resolveEvent` in the React context, where no test could reach it - which is
 * exactly why an off-by-one survived there: `eventChains.test.ts` only ever
 * exercised `getNextChainEvent`, hand-building an `activeEventChain` rather than
 * producing one. The bug was that the branch compared the STORED stage index
 * (the last stage resolved) against the end of the chain, so resolving the final
 * stage advanced instead of completing, and the chain latched forever
 * (2026-07-28 audit GL-1).
 *
 * `currentStage` is the index of the last RESOLVED stage - `getNextChainEvent`
 * reads it as `currentStage + 1`, so the two must agree on that meaning.
 *
 * Returns the fields the caller should write; `eventChains` is returned
 * unchanged (same reference) unless a chain completed.
 */
export function advanceEventChain(
  prev: {
    activeEventChain: GameState['activeEventChain'];
    eventChains: GameState['eventChains'];
  },
  event: { chainId?: string; chainStage?: number },
  eventId: string,
): {
  activeEventChain: GameState['activeEventChain'];
  eventChains: NonNullable<GameState['eventChains']>;
} {
  const eventChains = prev.eventChains || [];
  if (!event.chainId) {
    return { activeEventChain: prev.activeEventChain, eventChains };
  }

  const currentChain = prev.activeEventChain;

  if (currentChain && currentChain.chainId === event.chainId) {
    // Decide about the stage being resolved RIGHT NOW, not the stored one.
    const resolvedStage = typeof event.chainStage === 'number'
      ? event.chainStage
      : currentChain.currentStage + 1;

    if (resolvedStage < currentChain.totalStages - 1) {
      return {
        activeEventChain: { ...currentChain, eventId, currentStage: resolvedStage },
        eventChains,
      };
    }

    // Final stage resolved - the chain is done and must be recorded so
    // rollEventChain's completed-chain filter can see it.
    return {
      activeEventChain: undefined,
      eventChains: [
        ...eventChains,
        {
          chainId: event.chainId,
          currentStage: currentChain.totalStages - 1,
          stages: [],
          completed: true,
        },
        // R2-B: cap to 50 - was unbounded.
      ].slice(-50) as NonNullable<GameState['eventChains']>,
    };
  }

  if (!currentChain && event.chainStage === 0) {
    return {
      activeEventChain: {
        chainId: event.chainId,
        eventId,
        currentStage: 0,
        // The chain's real stage count, so the final payout stage isn't dropped
        // (a hardcoded 3 force-completed the 4-stage business_opportunity chain).
        totalStages: getEventChainStageCount(event.chainId) ?? 3,
      },
      eventChains,
    };
  }

  return { activeEventChain: currentChain, eventChains };
}

/**
 * Heal a LATCHED `activeEventChain` - one the engine can never advance again.
 *
 * An off-by-one in the resolve path (fixed 2026-07-28, audit GL-1) left saves
 * pointing at a stage past the end of their chain. `getNextChainEvent` refuses
 * to generate anything for such a state, and `rollEventChain` only fires when
 * `activeEventChain` is absent - so the field pinned itself and every future
 * chain was locked out for the rest of that life. Fixing the resolve path does
 * nothing for the saves already in that state, and there is no version bump to
 * hang a migration on, so the terminal condition is detected and cleared on the
 * weekly tick instead: an active chain whose next stage cannot be produced is,
 * by definition, over.
 *
 * Also covers a chain whose definition was removed from the catalog - same
 * dead-end, same resolution.
 *
 * Returns `null` when there is nothing to heal, so the caller can leave state
 * untouched (and byte-identical) on every ordinary tick.
 */
export function healLatchedEventChain(state: GameState): {
  activeEventChain: undefined;
  eventChains: NonNullable<GameState['eventChains']>;
} | null {
  const active = state.activeEventChain;
  if (!active) return null;
  if (getNextChainEvent(state)) return null; // still has a stage to play

  const existing = Array.isArray(state.eventChains) ? state.eventChains : [];
  const alreadyRecorded = existing.some(
    (c: any) => c?.chainId === active.chainId && c?.completed,
  );
  const stageCount = getEventChainStageCount(active.chainId);

  return {
    activeEventChain: undefined,
    eventChains: alreadyRecorded
      ? existing
      : ([
          ...existing,
          {
            chainId: active.chainId,
            currentStage: Math.max(0, (stageCount ?? active.totalStages ?? 1) - 1),
            stages: [],
            completed: true,
          },
        ].slice(-50) as NonNullable<GameState['eventChains']>),
  };
}

// ── ENGAGEMENT: Guaranteed starter events for new players ──
// These fire once at specific weeks OF THIS LIFE to create positive first
// impressions. Measured with `weeksInThisLife`: the absolute `weeksLived` is
// seeded from the starting age, so `=== 0` was only ever true for an age-18
// start and every other scenario silently lost its starter grant.
export const starterEventTemplates: EventTemplate[] = [
  {
    id: 'starter_luck',
    category: 'economy',
    weight: 100,
    // `=== 1`, not `=== 0`: the roll runs on the state AFTER the week advances
    // (`applyWeeklyEvents` builds it with `weeksLived: nextWeeksLived`), so the
    // first tick of a life evaluates at week 1 and week 0 is never rolled at
    // all. With `=== 0` this template - the first decision a new player was
    // meant to face - could not fire for any scenario. Program 6.
    condition: (state) => weeksInThisLife(state) === 1,
    generate: () => ({
      id: 'starter_luck',
      description: 'A relative left you a small envelope with a note: "Use this wisely - the world is yours."',
      choices: [
        {
          id: 'save',
          text: 'Save it wisely (+$300)',
          effects: { money: 300, stats: { happiness: 10 } },
        },
        {
          id: 'invest',
          text: 'Invest in yourself (+$150, +Energy)',
          effects: { money: 150, stats: { happiness: 15, energy: 20 } },
        },
      ],
    }),
  },
  {
    id: 'first_paycheck_bonus',
    category: 'economy',
    weight: 100,
    condition: (state) => {
      const wl = weeksInThisLife(state);
      // Guard: validate eventLog entries have .id before comparison (prevents corrupt log bypass)
      const alreadyFired = (state.eventLog || []).some(e =>
        e && typeof e === 'object' && e.id === 'first_paycheck_bonus'
      );
      return wl >= 2 && wl <= 5 && !!state.currentJob && !alreadyFired;
    },
    generate: () => ({
      id: 'first_paycheck_bonus',
      description: 'Your boss pulls you aside: "Great start - here\'s a little extra for your hard work."',
      choices: [
        {
          id: 'accept',
          text: 'Accept gratefully (+$150)',
          effects: { money: 150, stats: { happiness: 10, reputation: 5 } },
        },
      ],
    }),
  },
  {
    id: 'surprise_windfall',
    category: 'economy',
    weight: 100,
    condition: (state) => {
      const wl = weeksInThisLife(state);
      return wl >= 5 && wl <= 8 &&
        !(state.eventLog || []).some(e => e.id === 'surprise_windfall');
    },
    generate: (state) => {
      const baseAmount = 200 + Math.floor(((state.weeksLived || 0) * 37) % 300);
      return {
        id: 'surprise_windfall',
        description: `You found a scratch-off ticket in your jacket pocket - and it\'s a winner!`,
        choices: [
          {
            id: 'cash_it',
            text: `Cash it in (+$${baseAmount})`,
            effects: { money: baseAmount, stats: { happiness: 15 } },
          },
          {
            id: 'share_it',
            text: `Share the winnings (+$${Math.floor(baseAmount / 2)}, +Reputation)`,
            effects: { money: Math.floor(baseAmount / 2), stats: { happiness: 10, reputation: 10 } },
          },
        ],
      };
    },
  },
];

const MAX_EVENTS_PER_WEEK = 1; // Only one event per week maximum

/**
 * Selection-weight multiplier applied to an age-gated life-stage pack event when
 * it is eligible (its gate matches the player's current chapter). 3.5× lands in
 * the requested 3-4× band: enough to pull teen/parent/midlife/senior beats out of
 * the ~150-template generic pool without letting them monopolize the week.
 */
const LIFE_STAGE_WEIGHT_BOOST = 3.5;

/**
 * Weighted-random pick from (template, weight) pairs using a deterministic
 * roll in [0, 1). Returns null when every weight is zero.
 *
 * Both the routine roll and the pity system select through this so the pool's
 * variety actually surfaces - the old flow multiplied each template's chance
 * by a global 6% modifier AFTER the frequency gate had already passed, so most
 * "event weeks" produced nothing, and pity always forced the single
 * highest-weight template (players saw the same 1-2 events forever).
 */
function pickWeighted<T>(entries: { item: T; weight: number }[], roll: number): T | null {
  const total = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0);
  if (total <= 0) return null;
  let cursor = roll * total;
  for (const entry of entries) {
    cursor -= Math.max(0, entry.weight);
    if (cursor < 0) return entry.item;
  }
  return entries[entries.length - 1]?.item ?? null;
}

/**
 * The only pool templates that may reach a player who is serving a sentence.
 *
 * Nothing used to check: a jailed player went to music festivals, washed a car,
 * took paid overtime (the job record survives the sentence, only the salary is
 * withheld) and was invited on road trips (2026-10-21 audit). The pool is an
 * ALLOWLIST rather than a blocklist on purpose - a new template is outside
 * prison walls unless somebody decides otherwise. `legal_issue` is the one
 * authored beat about the case itself.
 */
export const JAIL_SAFE_EVENT_IDS: ReadonlySet<string> = new Set(['legal_issue']);

/** Serving a sentence this week. */
export function isServingSentence(state: Pick<GameState, 'jailWeeks'>): boolean {
  return (state.jailWeeks ?? 0) > 0;
}

/**
 * Roll weekly events with reduced frequency
 * 
 * KEY CHANGES (UX improvement):
 * - Events now occur randomly with approximately 1 in 25-35 weeks frequency (3-5% chance)
 * - Pity system extended to 10 weeks to reduce guaranteed events
 * - This makes events feel more special and less annoying
 * - Players will experience longer periods of calm gameplay
 */

export function rollWeeklyEvents(state: GameState): WeeklyEvent[] {
  const events: WeeklyEvent[] = [];

  // Check for economic events first (they affect all players globally)
  // Economic events are checked and updated before other events
  const currentState = getCurrentEconomicState(state);
  const weeksLived = state.weeksLived || 0;

  // SMOOTHNESS: shared cooldown across the discretionary event sources below
  // (seasonal, chain starts, random). Each source rolls independently every
  // tick; without a floor they stack and a "Heads Up" popup appears almost
  // every "Next Week". This enforces a minimum number of quiet weeks between
  // popups. The pity system further down can still force an event after a long
  // drought, and economic events / active chain continuations bypass this.
  const lastEventWeeksLivedForGap = state.lastEventWeeksLived !== undefined
    ? state.lastEventWeeksLived
    : (state.lastEventWeek !== undefined ? state.lastEventWeek : 0);
  // The GAP is a delta between two absolute stamps - absolute on both sides.
  const weeksSinceLastEventForGap = weeksLived - lastEventWeeksLivedForGap;
  // The PHASE ("is this player early / mid / late game") is life-relative: an
  // age-25 start begins at weeksLived 364 and would otherwise be classified
  // late-game on its very first tick.
  const weeksThisLife = weeksInThisLife(state);
  const minEventGap = weeksThisLife < EARLY_GAME_THRESHOLD_WEEKS
    ? EVENT_MIN_GAP_EARLY
    : (weeksThisLife < 50 ? EVENT_MIN_GAP_MID : EVENT_MIN_GAP_LATE);
  const inEventCooldown = weeksSinceLastEventForGap < minEventGap;
  // In jail, the discretionary sources (seasonal, chain starts, the pool) are
  // closed apart from JAIL_SAFE_EVENT_IDS. Economic notices and an already
  // running chain's next step still arrive.
  const jailed = isServingSentence(state);

  if (shouldTriggerEconomicEvent(state)) {
    const newEconomicState = generateEconomicEvent(state);
    // Note: The actual state update should be handled in the week progression
    // Here we just generate the event notification

    // Check if this is a transition event (start or end)
    if (currentState && currentState.currentState !== 'normal') {
      const weeksInState = weeksLived - currentState.stateStartWeek;
      if (weeksInState >= currentState.stateDuration) {
        // Event ending - check for end notification event
        for (const template of economyEventTemplates) {
          if (template.id === 'economic_event_end' && template.condition && template.condition(state)) {
            const event = template.generate(state);
            if (event) {
              events.push(event);
              break;
            }
          }
        }
      }
    } else {
      // New economic event starting (currentState is null or normal)
      // Check if the new state is different from current (i.e., starting a new event)
      if (newEconomicState.currentState !== 'normal') {
        // Generate start notification event
        // Create a temporary state with the new economic state to check conditions
        const tempState = {
          ...state,
          economy: {
            ...state.economy,
            economyEvents: newEconomicState,
          },
          weeksLived: weeksLived,
        };

        for (const template of economyEventTemplates) {
          if (template.id !== 'economic_event_end' && template.condition && template.condition(tempState)) {
            const event = template.generate(tempState);
            if (event) {
              events.push(event);
              break;
            }
          }
        }
      }
    }
  }

  // Check for seasonal events (they have priority after economic events).
  // Suppressed during the smoothness cooldown so seasonal flavor doesn't fire
  // back-to-back with other popups.
  const seasonalEvents = inEventCooldown || jailed ? [] : getSeasonalEvents(state);
  if (seasonalEvents.length > 0 && events.length < MAX_EVENTS_PER_WEEK) {
    const remainingSlots = MAX_EVENTS_PER_WEEK - events.length;
    events.push(...seasonalEvents.slice(0, remainingSlots));
  }

  // If we already have max events, return early
  if (events.length >= MAX_EVENTS_PER_WEEK) {
    return events;
  }

  // ENGAGEMENT: Check for guaranteed starter events (new player onboarding)
  // These fire with 100% probability when conditions are met, before random events
  for (const starter of starterEventTemplates) {
    if (events.length >= MAX_EVENTS_PER_WEEK) break;
    if (starter.condition && starter.condition(state)) {
      try {
        const event = starter.generate(state);
        if (event) {
          events.push(event);
        }
      } catch (e) {
        // Starter event generation failed - continue without it
      }
    }
  }
  if (events.length >= MAX_EVENTS_PER_WEEK) {
    return events;
  }

  // ENGAGEMENT: Check for active event chain continuation
  // Chain events take priority over random events to maintain narrative flow
  if (state.activeEventChain && events.length < MAX_EVENTS_PER_WEEK) {
    const chainEvent = getNextChainEvent(state);
    if (chainEvent) {
      events.push(chainEvent);
      return events; // Chain events are exclusive - no random events this week
    }
  }

  // ENGAGEMENT: Roll for starting a new event chain (if none active).
  // Gated by the smoothness cooldown - a brand-new multi-week chain shouldn't
  // kick off the same week another popup just fired.
  if (!state.activeEventChain && !inEventCooldown && !jailed && events.length < MAX_EVENTS_PER_WEEK) {
    const chainStarter = rollEventChain(state);
    if (chainStarter) {
      events.push(chainStarter);
      return events;
    }
  }

  // Get consequence state (NEW - integrates with existing system)
  const consequenceState = initializeConsequenceState(state);

  // Filter event templates based on consequences (NEW)
  // This happens after economic/seasonal events but before main selection
  const baseEventTemplates = eventTemplates.filter(template => {
    // Skip locked events
    if (consequenceState.lockedEvents.includes(template.id)) {
      return false;
    }

    // Behind bars, only the allowlisted beats can happen.
    if (jailed && !JAIL_SAFE_EVENT_IDS.has(template.id)) {
      return false;
    }

    // A narrative one-shot the player has already lived cannot repeat.
    if (oncePerLifeSpent(template, state.eventLog)) {
      return false;
    }

    // Check existing conditions (preserve existing logic)
    if (template.condition && !template.condition(state)) {
      return false;
    }

    return true;
  });

  // RANDOMNESS FIX: Pity system for weekly events - guaranteed event after the pity threshold (EARLY_GAME_PITY_THRESHOLD / PITY_THRESHOLD_WEEKLY_EVENTS) without
  // MIGRATION NOTE: For old saves without lastEventWeek, default to 0 (treats as "just had event")
  // This prevents immediate guaranteed event on first load of old saves
  // PRIORITY 2 FIX: Use constant from randomnessConstants
  // TIME PROGRESSION FIX: Use weeksLived for pity calculation to handle year boundaries correctly
  const currentWeeksLived = state.weeksLived || 0;
  const lastEventWeeksLived = state.lastEventWeeksLived !== undefined
    ? state.lastEventWeeksLived
    : (state.lastEventWeek !== undefined ? state.lastEventWeek : 0); // Fallback for old saves
  const weeksSinceLastEvent = currentWeeksLived - lastEventWeeksLived;
  // ENGAGEMENT: Shorter pity timer during early/mid-game to prevent long event droughts.
  // The drought LENGTH above is a delta between absolute stamps; the PHASE it is
  // compared against is life-relative (see the min-gap block above).
  const weeksThisLifeForPacing = weeksInThisLife(state);
  const pityThreshold = weeksThisLifeForPacing < EARLY_GAME_THRESHOLD_WEEKS
    ? EARLY_GAME_PITY_THRESHOLD
    : (weeksThisLifeForPacing < 50 ? 12 : PITY_THRESHOLD_WEEKLY_EVENTS);
  // Seasonal events count as events, so they reset the pity counter (guaranteedEvent only triggers if NO events)
  const guaranteedEvent = weeksSinceLastEvent >= pityThreshold && seasonalEvents.length === 0;

  // DETERMINISM FIX: the weekly event roll previously used `Math.sin(seed)*10000`
  // fractional parts. ECMAScript does NOT require bit-exact Math.sin, so a device
  // running Hermes and CI running V8 could diverge on WHICH event fired for a given
  // week - a save-integrity / reproducibility hole. Route through the audited,
  // integer-only seeded RNG (makeWeeklyRoll → mulberry32 finalizer) instead: same
  // week + same key always yields the same, engine-independent roll. Distinct keys
  // stand in for the old numeric seed offsets (+0 jitter, +1 fire gate, +2 pick).
  //
  // ── AND ON THE LIFE. `makeLifeRoll`, not `makeWeeklyRoll` (Program 13) ────
  //
  // These three keys - the jitter, the fire gate and the PICK - were seeded on
  // the WEEK ALONE, which made the answer to "does an event fire this week, and
  // which one" a property of the calendar rather than of the life. CLAUDE.md
  // §4.3 has said not to do this since Program 8 ("never key a life-affecting
  // roll on the week alone"); the salt was applied per call site by hand back
  // then, and the biggest call site in the game was missed.
  //
  // What it cost, measured over twelve lives of 150 weeks before the change:
  // 365 authored pool templates, 118 ever eligible, 107 carrying weight - and
  // **33 ever delivered**. Ninety-three templates competed for up to 805
  // life-weeks each and were never once selected, among them nearly the whole
  // transactional core of the game: `job_offer`, `investment_opportunity`,
  // `unexpected_bill`, `car_breakdown`, `burglary`, `legal_issue`, `sick_day`,
  // `lottery_win`, `distant_relative_inheritance`, `car_accident`.
  //
  // The mechanism is worth stating exactly, because "the weights are broken" is
  // the wrong diagnosis and was the one Program 12 reached. `pickWeighted` is a
  // correct cumulative-weight pick. The defect is that there was only ever ONE
  // sample of the distribution per week, and it was the SAME sample in every
  // life, so the pool was never explored - fifty lives drew one number per
  // week, not fifty. That is also why doubling a weight changed nothing there:
  // moving one span only changes the answer if it happens to straddle that one
  // fixed point.
  //
  // Same life + same week still gives the same roll, because `lineageId` and
  // `generationNumber` are persisted state - so replay is preserved and only
  // the cross-life collision is removed.
  const weeklyEventRoll = makeLifeRoll(state, state.weeksLived || 0);

  // ENGAGEMENT: Phase-based event frequency scaling
  // Early game: high (hook the player with narrative). Mid-game: frequent (content variety). Late game: moderate.
  let baseEventChance: number;
  if (weeksThisLifeForPacing < EARLY_GAME_THRESHOLD_WEEKS) {
    baseEventChance = EARLY_GAME_EVENT_CHANCE; // ~8% - occasional surprise, not a constant interruption
  } else if (weeksThisLifeForPacing < 50) {
    baseEventChance = 0.10 + Math.min(0.03, weeksThisLifeForPacing * 0.001); // 10-13% rolls in weeks 8-11 after the min-gap; pity guarantees at 12 -> ~1 event/10-12 weeks
  } else {
    baseEventChance = 0.12; // 12% - with the 8-week min-gap cooldown this lands ~1 event/15 weeks late game
  }
  baseEventChance += weeklyEventRoll('event-jitter') * 0.01; // Small deterministic jitter

  // Apply prestige event frequency reduction (QoL bonus)
  const unlockedBonuses = state.prestige?.unlockedBonuses || [];
  const eventFrequencyModifier = getEventFrequencyModifier(unlockedBonuses);
  baseEventChance = baseEventChance * eventFrequencyModifier;

  // Force event if pity threshold reached
  // TESTFLIGHT FIX: Use deterministic random for consistency
  // SMOOTHNESS: during the cooldown window only a pity-guaranteed event may
  // fire - routine random rolls are suppressed so popups don't appear every week.
  if (guaranteedEvent || (!inEventCooldown && weeklyEventRoll('event-fire') < baseEventChance)) {
    // Event will occur - continue to event selection
  } else {
    return events; // Return seasonal events if any, otherwise empty
  }

  const economyRisk = state.stats.money < 200 ? 0.4 : 0.15;
  const healthRisk = state.stats.health < 60 ? 0.4 : 0.15;
  const relations = state.relationships ?? [];
  const avgRelation =
    relations.length > 0
      ? relations.reduce((sum, r) => sum + (r.relationshipScore ?? 50), 0) / relations.length
      : 50;
  const relationRisk = avgRelation < 50 ? 0.35 : 0.15;

  const riskByCategory = {
    economy: economyRisk,
    health: healthRisk,
    relationship: relationRisk,
    general: 0.2,
  } as const;

  // RANDOMNESS FIX: If guaranteed event (pity system), force at least one event
  // EDGE CASE: If no eligible events (all have unmet conditions), fallback to general event
  // The frequency gate above already decided that an event happens this week
  // (routine roll or pity). Select exactly ONE event, weighted by template
  // weight (+ consequence modifiers) and the player's per-category risk, via a
  // deterministic weighted-random pick so the whole pool gets airtime instead
  // of the same highest-weight template every time.
  if (events.length < MAX_EVENTS_PER_WEEK) {
    // REPETITION GUARD: drop templates lived within the cooldown window
    // (derived from eventLog — see recentlyLivedEventIds). Falls back to the
    // unfiltered pool if the filter would empty it, so the pity guarantee can
    // never starve on a life that has somehow lived everything recently.
    const recentIds = recentlyLivedEventIds(state.eventLog, currentWeeksLived);
    const freshTemplates = baseEventTemplates.filter(t => !recentIds.has(t.id));
    const pickPool = freshTemplates.length > 0 ? freshTemplates : baseEventTemplates;

    const eligible = pickPool
      .filter(t => !t.condition || t.condition(state))
      .map(template => {
        const weight = typeof template.weight === 'function' ? template.weight(state) : template.weight;
        const weightModifier = consequenceState.eventWeightModifiers[template.id] || 0;
        let adjustedWeight = Math.max(0, weight + weightModifier);
        // LIFE-STAGE BOOST: an age-gated pack event only reaches this map once its
        // strict `condition` (age band / child status / retirement) has passed -
        // i.e. its gate already matches the player's current chapter. On its own
        // its ~0.2 weight is buried under the ~150-template generic pool and almost
        // never fires. Multiply it so a matching chapter's beats actually surface.
        // Deterministic: this only rescales weights fed to the SAME seeded pick.
        if (template.lifeStageTag) {
          adjustedWeight *= LIFE_STAGE_WEIGHT_BOOST;
        }
        return { item: template, weight: adjustedWeight * riskByCategory[template.category] };
      });

    const chosen = pickWeighted(eligible, weeklyEventRoll('event-pick'));
    if (chosen) {
      // Carry the template's display-only rarity onto the generated event so
      // the modal can mark the find. Stamped here rather than in each
      // generator so no template author has to remember it.
      const generated = chosen.generate(state);
      events.push(chosen.rarity ? { ...generated, rarity: chosen.rarity } : generated);
    } else if (guaranteedEvent && !jailed) {
      // Defensive: pity must not starve - fall back to any general event.
      // Not in jail: the fallback would bypass the allowlist above.
      const generalEvent = baseEventTemplates.find(t => t.category === 'general');
      if (generalEvent) {
        events.push(generalEvent.generate(state));
      } else {
        logger.warn('Event pity system: No eligible events found, including general events');
      }
    }
  }

  return events;
}
