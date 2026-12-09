/**
 * The compiled-in event catalogue - the floor the game always has.
 *
 * WHY A LOCAL CATALOGUE EXISTS AT ALL, GIVEN REMOTE CONTENT. Because the remote
 * layer must be allowed to fail. A player on a plane, behind a captive portal,
 * or on the day the content bucket is misconfigured still opens the app, and
 * "no events, ever, because the network was down" is a worse product than a
 * smaller set of events that always work (33, 47). Remote definitions OVERRIDE
 * these by id, so an operator can correct one of these without an app update,
 * and everything here keeps working when they cannot.
 *
 * WHAT MAKES THESE GOOD EVENTS (8, 51). Each one asks for a DECISION the player
 * would not otherwise make this week, not a button to tap. "Hold cash" fights
 * the instinct to spend; "reach happiness while working" fights the instinct to
 * grind; "own property AND be married" pulls two systems together. The reward
 * is a good week's worth of gems, never a windfall - an event that pays more
 * than the game does makes the game the wrong thing to play.
 *
 * DATES. Deliberately NOT a rolling schedule computed from `Date.now()`. A
 * fixed calendar is auditable: you can read this file and know exactly what a
 * player sees in March. The rotation and cooldown machinery
 * (`pool.ts`, `eligibility.ts`) is what keeps a repeating id from dominating,
 * and `remote.ts` is what extends the calendar without a release.
 *
 * Everything here is validated by the same `validateEventDefinition` the remote
 * payload goes through, asserted by this module's own test. A local catalogue
 * that skipped the caps would be a hole in the economy safety that no reviewer
 * would think to look for.
 */
import type { LiveEventDefinition } from './types';
import { LIVEOPS_SCHEMA_VERSION } from './types';

const V = LIVEOPS_SCHEMA_VERSION;

/**
 * The events this binary ships with.
 *
 * Ordered by start date for readability only; the hub sorts by state and
 * priority (`schedule.ts`), never by catalogue position.
 */
export const LOCAL_EVENTS: readonly LiveEventDefinition[] = [
  // ── A returning-player event (15, 16) ──
  //
  // Evergreen, and the only member of the catalogue that is. Its real gate is
  // `minDaysAway`, not the window, so it is waiting whenever someone comes
  // back rather than only during a slot they had no way to plan around.
  //
  // It asks for nothing they have not already done - a week already lived in
  // this life and a stat they already hold. The point is not the objective; it
  // is that coming back is acknowledged and immediately worth something. No
  // guilt, no countdown, and a long grace so it survives the commute they close
  // the app on. The copy says exactly that: `weeks_this_life` counts weeks
  // already lived, so asking them to "play a week" would promise work the
  // objective never measures.
  {
    id: 'welcome_back_footing',
    schemaVersion: V,
    kind: 'returning',
    title: 'Finding Your Footing',
    summary: 'Pick up where you left off and get your bearings. Something to get you moving again.',
    brief:
      'You have been away. Nothing has gone wrong while you were gone - your life is where you left it. Keep your health up, pick up where you left off, and take this to get going again.',
    emoji: '\u{1F9ED}',
    startsAt: '2026-09-01T00:00:00Z',
    endsAt: '2027-08-01T00:00:00Z',
    claimGraceDays: 14,
    objectives: [
      { objectiveId: 'weeks_this_life', target: 1 },
      { objectiveId: 'health', target: 30 },
    ],
    rewards: [{ kind: 'gems', amount: 150 }],
    eligibility: { minDaysAway: 7 },
    priority: 100,
  },

  // ── September: the early-player on-ramp ──
  //
  // Targeted at `new` and `early` only, and asks for the three things a new
  // player is doing anyway. An event hub whose first entry is "own five
  // businesses" teaches a new player that the hub is not for them, and they
  // never open it again. Deliberately the longest scheduled window in the
  // calendar, because a new player is exactly who cannot plan around a
  // fortnight.
  {
    id: 'first_rungs',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'First Rungs',
    summary: 'Get a foothold: some savings, some standing, a few weeks lived.',
    brief:
      'Early on, everything competes for the same money. This one just asks you to make a start on three fronts at once and rewards you for the balance.',
    emoji: '\u{1FA9C}',
    startsAt: '2026-09-01T00:00:00Z',
    endsAt: '2026-10-26T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'cash_on_hand', target: 5_000 },
      { objectiveId: 'reputation', target: 25 },
      { objectiveId: 'weeks_this_life', target: 6 },
    ],
    rewards: [{ kind: 'gems', amount: 175 }],
    eligibility: { stages: ['new', 'early'] },
    priority: 20,
  },

  // ── Late October to February: the on-ramp continues ──
  //
  // `first_rungs` closes on 26 October, and with it the only compiled event a
  // `new` or `early` player can enter: from then the compiled calendar (the
  // offline fallback when liveops.json cannot be fetched) showed a new player
  // nothing, which `check:liveops` caught with nine days of runway left. Two
  // back-to-back windows of the same shape (a non-evergreen window is capped
  // at 60 days), each opening the day the previous one closes so a player
  // never holds two on-ramp events at once.
  {
    id: 'steady_ground',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'Steady Ground',
    summary: 'A few weeks lived, a little put by, and your health in hand.',
    brief:
      'The first months of a life are about not falling over. Live a few weeks, keep some money aside and keep your health up, and take this for getting your feet under you.',
    emoji: '\u{1F331}',
    startsAt: '2026-10-26T00:00:00Z',
    endsAt: '2026-12-21T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'weeks_this_life', target: 8 },
      { objectiveId: 'cash_on_hand', target: 3_000 },
      { objectiveId: 'health', target: 50 },
    ],
    rewards: [{ kind: 'gems', amount: 150 }],
    eligibility: { stages: ['new', 'early'] },
    priority: 20,
  },
  {
    id: 'new_year_footing',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'A Fresh Footing',
    summary: 'Start the year with some standing and something saved.',
    brief:
      'A new year is as good a reason as any. Get your name known a little, keep some money aside and keep this life going a few more weeks.',
    emoji: '\u{1F305}',
    startsAt: '2026-12-21T00:00:00Z',
    endsAt: '2027-02-15T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'weeks_this_life', target: 10 },
      { objectiveId: 'cash_on_hand', target: 4_000 },
      { objectiveId: 'reputation', target: 20 },
    ],
    rewards: [{ kind: 'gems', amount: 150 }],
    eligibility: { stages: ['new', 'early'] },
    priority: 20,
  },

  // ── September: the discipline event ──
  //
  // Holding cash is the only objective in the whole catalogue the player can go
  // BACKWARDS on, and that is the design. Every other system in the game
  // rewards spending immediately; for three weeks this one does not. That
  // tension is the decision, and it is why the objective is "hold" rather than
  // "earn".
  {
    id: 'autumn_reserve',
    schemaVersion: V,
    kind: 'challenge',
    title: 'The Reserve',
    summary: 'Build a cash reserve and still have it at the end.',
    brief:
      'Everything in this game rewards spending the moment you can afford it. For this one, do the opposite: get a reserve together and still be holding it when the window closes.',
    emoji: '\u{1F9CA}',
    startsAt: '2026-09-07T00:00:00Z',
    endsAt: '2026-09-28T00:00:00Z',
    claimGraceDays: 3,
    objectives: [
      { objectiveId: 'cash_on_hand', target: 25_000 },
      { objectiveId: 'weeks_this_life', target: 8 },
    ],
    rewards: [{ kind: 'gems', amount: 200 }],
    eligibility: { stages: ['early', 'mid', 'late', 'endgame'] },
    priority: 10,
  },

  // ── October: the cross-system event ──
  //
  // Property AND marriage AND happiness. None is hard alone; together they stop
  // the player optimising one axis, which is the failure mode of every
  // single-objective event ("tap the thing you were already tapping").
  {
    id: 'autumn_foundations',
    schemaVersion: V,
    kind: 'seasonal',
    title: 'Foundations',
    summary: 'A home, a partner, and the good sense to enjoy both.',
    brief:
      'It is easy to run a life on one axis. This asks for three at once: somewhere to live, someone to live with, and enough happiness left over to notice.',
    emoji: '\u{1F3E1}',
    startsAt: '2026-10-12T00:00:00Z',
    endsAt: '2026-11-09T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'properties_owned', target: 1 },
      { objectiveId: 'is_married', target: 1 },
      { objectiveId: 'happiness', target: 60 },
    ],
    rewards: [{ kind: 'gems', amount: 250 }],
    eligibility: { stages: ['mid', 'late', 'endgame'] },
    priority: 15,
  },

  // ── November: the mid-game wall event ──
  //
  // Aimed exactly where the progression funnel flattens (see the stage
  // telemetry in docs/ANALYTICS.md): a player who has money but has stopped
  // building. Businesses and education are the two systems most often left
  // untouched at that point.
  {
    id: 'second_act',
    schemaVersion: V,
    kind: 'challenge',
    title: 'Second Act',
    summary: 'Money is not a plan. Build something and learn something.',
    brief:
      'You are past the part where money is the problem. This is the part where what you do with it matters: start a business, finish an education, and get your name up.',
    emoji: '\u{1F393}',
    startsAt: '2026-11-09T00:00:00Z',
    endsAt: '2026-12-07T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'companies_owned', target: 1 },
      { objectiveId: 'educations_completed', target: 1 },
      { objectiveId: 'reputation', target: 50 },
    ],
    rewards: [{ kind: 'gems', amount: 275 }],
    eligibility: { stages: ['mid', 'late', 'endgame'] },
    priority: 15,
  },

  // ── December: the late-game event ──
  //
  // The only one that pays Legacy Points, and only two: they cross a life
  // boundary, so they are the one currency where over-paying compounds across
  // the whole dynasty rather than one save. Its window deliberately opens the
  // day after `second_act`'s grace closes - the two are the richest events in
  // the calendar and the rolling budget would refuse the second if a player
  // could hold both at once.
  {
    id: 'winter_ledger',
    schemaVersion: V,
    kind: 'seasonal',
    title: 'Closing the Ledger',
    summary: 'A year-end accounting of everything you built.',
    brief:
      'Year end. Not a sprint - a reckoning. Show what a life of accumulation actually adds up to, and take something that outlives it.',
    emoji: '\u{1F4D6}',
    startsAt: '2026-12-14T00:00:00Z',
    endsAt: '2027-01-04T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'net_worth', target: 1_000_000 },
      { objectiveId: 'properties_owned', target: 3 },
      { objectiveId: 'achievements_unlocked', target: 15 },
    ],
    rewards: [
      { kind: 'gems', amount: 300 },
      { kind: 'legacyPoints', amount: 2 },
    ],
    eligibility: { stages: ['late', 'endgame'] },
    priority: 25,
  },

  // ── December 2026 to June 2027: the runway (REL-1, 2026-12-09 audit) ──
  //
  // `second_act` closed on 7 December and left the compiled `mid` calendar
  // empty: an offline mid-stage player on the shipped binary saw no live
  // events at all, and `check:liveops` failed every preflight. These extend
  // every stage band to June 2027 so a binary cut now keeps a working offline
  // floor for months (the compiled runway threshold is 60 days, not 14 - this
  // calendar can only be fixed by a store release).
  //
  // Same shape as `steady_ground` -> `new_year_footing`: per stage band, each
  // window opens no earlier than the previous one's claim grace closes, so the
  // rich events in a band never stack on one player. The one deliberate quiet
  // week is `late`/`endgame` 4-11 January, while `winter_ledger`'s grace runs
  // out - opening the next one inside it would put both rich events on one
  // player at once. Holiday flavour (Lunar New Year, Valentine's, Easter) lives
  // in support-site/liveops.json, where a wrong date is a one-minute fix.
  // Every objective id below already exists; nothing new pays Legacy Points.
  {
    id: 'winter_second_wind',
    schemaVersion: V,
    kind: 'challenge',
    title: 'Second Wind',
    summary: 'Put the money to work: a business of your own and real earnings behind it.',
    brief:
      'The middle of a life is where money stops being the goal and starts being the tool. Own a business and show the earnings to prove it was worth the risk.',
    emoji: '\u{1F4BC}',
    startsAt: '2026-12-14T00:00:00Z',
    endsAt: '2027-01-11T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'companies_owned', target: 1 },
      { objectiveId: 'lifetime_earned', target: 150_000 },
    ],
    rewards: [{ kind: 'gems', amount: 225 }],
    eligibility: { stages: ['mid'] },
    priority: 15,
  },
  {
    id: 'new_year_portfolio',
    schemaVersion: V,
    kind: 'challenge',
    title: 'The Portfolio',
    summary: 'Start the year with more than one thing earning for you.',
    brief:
      'One business is a job you own. Two is a portfolio. Put a second one under your name, keep your reputation where it is, and give this life time to show for it.',
    emoji: '\u{1F4C8}',
    startsAt: '2027-01-11T00:00:00Z',
    endsAt: '2027-02-19T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'companies_owned', target: 2 },
      { objectiveId: 'reputation', target: 60 },
      // A freshly prestiged `endgame` player is not asked for late-life assets
      // in their first week.
      { objectiveId: 'weeks_this_life', target: 26 },
    ],
    // 200, not 250: `winter_ledger` (500) can be claimed up to 10 January and
    // the published `new_year_reset` (200) opens with this on 11 January, so
    // all three fit in one rolling budget week. 500 + 200 + 200 is exactly the
    // 900-gem weekly budget; 250 got the third claim refused for a week
    // (__tests__/liveops/claimBudgetRollingWeek.test.ts).
    rewards: [{ kind: 'gems', amount: 200 }],
    eligibility: { stages: ['late', 'endgame'] },
    priority: 20,
  },
  {
    id: 'winter_dividend',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'Winter Dividend',
    summary: 'Two roofs that are yours and the work history to pay for them.',
    brief:
      'Rent is money that leaves. Own two properties and keep working while you do, and the rest of the year starts paying you back.',
    emoji: '\u{1F3E0}',
    startsAt: '2027-01-16T00:00:00Z',
    endsAt: '2027-02-19T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'properties_owned', target: 2 },
      { objectiveId: 'weeks_worked', target: 80 },
    ],
    rewards: [{ kind: 'gems', amount: 200 }],
    eligibility: { stages: ['mid'] },
    priority: 15,
  },
  {
    id: 'spring_shoots',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'Spring Shoots',
    summary: 'Healthy, a little saved, and a few more weeks behind you.',
    brief:
      'Nothing dramatic. Keep your health up, keep a little money aside and keep this life going, and take this for building the habit.',
    emoji: '\u{1F33F}',
    startsAt: '2027-02-15T00:00:00Z',
    endsAt: '2027-04-12T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'weeks_this_life', target: 8 },
      { objectiveId: 'health', target: 60 },
      { objectiveId: 'cash_on_hand', target: 4_000 },
    ],
    rewards: [{ kind: 'gems', amount: 150 }],
    eligibility: { stages: ['new', 'early'] },
    priority: 20,
  },
  {
    id: 'spring_credentials',
    schemaVersion: V,
    kind: 'challenge',
    title: 'Credentials',
    summary: 'Finish an education and turn it into a better salary.',
    brief:
      'A degree you never use is a receipt. Finish one, then cash it in for a salary you could not have had without it.',
    emoji: '\u{1F4DC}',
    startsAt: '2027-02-24T00:00:00Z',
    endsAt: '2027-04-12T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'educations_completed', target: 1 },
      { objectiveId: 'highest_salary', target: 60_000 },
      { objectiveId: 'reputation', target: 45 },
    ],
    rewards: [{ kind: 'gems', amount: 200 }],
    eligibility: { stages: ['mid'] },
    priority: 15,
  },
  {
    id: 'spring_stocktake',
    schemaVersion: V,
    kind: 'challenge',
    title: 'Stocktake',
    summary: 'Count what this life has collected - and what it has earned.',
    brief:
      'A new season is a good time to count. Show the achievements, the property and the fortune this life has put together.',
    emoji: '\u{1F4CB}',
    startsAt: '2027-02-24T00:00:00Z',
    endsAt: '2027-04-19T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'achievements_unlocked', target: 20 },
      { objectiveId: 'properties_owned', target: 3 },
      { objectiveId: 'net_worth', target: 1_500_000 },
    ],
    rewards: [{ kind: 'gems', amount: 275 }],
    eligibility: { stages: ['late', 'endgame'] },
    priority: 20,
  },
  {
    id: 'first_paycheques',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'First Paycheques',
    summary: 'A few weeks on the job and a name people recognise.',
    brief:
      'Work a little, get known a little. The start of a career is mostly turning up - this pays you for turning up.',
    emoji: '\u{1F4B5}',
    startsAt: '2027-04-12T00:00:00Z',
    endsAt: '2027-06-07T00:00:00Z',
    claimGraceDays: 7,
    objectives: [
      { objectiveId: 'weeks_worked', target: 8 },
      { objectiveId: 'reputation', target: 15 },
      { objectiveId: 'weeks_this_life', target: 6 },
    ],
    rewards: [{ kind: 'gems', amount: 150 }],
    eligibility: { stages: ['new', 'early'] },
    priority: 20,
  },
  {
    id: 'nest_egg',
    schemaVersion: V,
    kind: 'opportunity',
    title: 'Nest Egg',
    summary: 'A net worth worth protecting, and someone to protect it for.',
    brief:
      'Wealth that nobody inherits is just a score. Build a net worth with some weight to it and a family to leave it to.',
    emoji: '\u{1FAB9}',
    startsAt: '2027-04-17T00:00:00Z',
    endsAt: '2027-06-07T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'net_worth', target: 250_000 },
      { objectiveId: 'children', target: 1 },
    ],
    rewards: [{ kind: 'gems', amount: 200 }],
    eligibility: { stages: ['mid'] },
    priority: 15,
  },
  {
    id: 'long_game',
    schemaVersion: V,
    kind: 'challenge',
    title: 'The Long Game',
    summary: 'Three businesses, a household and the luxuries to show for it.',
    brief:
      'Late in a life the question is not whether you made it but what it adds up to. Run three businesses, own something you did not need, and keep the household together.',
    emoji: '\u{265F}\u{FE0F}',
    startsAt: '2027-04-24T00:00:00Z',
    endsAt: '2027-06-14T00:00:00Z',
    claimGraceDays: 5,
    objectives: [
      { objectiveId: 'companies_owned', target: 3 },
      { objectiveId: 'luxury_items_owned', target: 1 },
      { objectiveId: 'is_married', target: 1 },
    ],
    rewards: [{ kind: 'gems', amount: 275 }],
    eligibility: { stages: ['late', 'endgame'] },
    priority: 20,
  },
];
