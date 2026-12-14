/**
 * Presentation helpers for the weekly event and Life Moment sheets
 * (immersive Stage 5, tasks/immersive/audit/S1.md §4 N5 / N6).
 *
 * Pure: nothing here reads or writes game state beyond the values passed in,
 * and nothing changes event data. The sheets use these to pick the object on
 * their stage, the kicker colour, each choice's inline effect chips, and the
 * HUD rings a choice touches while it is pressed (utils/ringPreview.ts).
 *
 * Art keys name entries of `components/stage/studioNightArt.ts`. They are
 * spelled out here rather than imported because `lib/` may not import values
 * from `components/` (CLAUDE.md §5); the render test pins that every key
 * exists in the table.
 */
import type { GameState } from '@/contexts/game/types';
import type { EventChoice, EventSpecial, WeeklyEvent } from '@/lib/events/engine';
import type { LifeMoment, LifeMomentChoice } from '@/lib/lifeMoments/types';
import { resolveEventMoney } from '@/lib/events/moneyScaling';
import { previewEventStatDelta } from '@/lib/events/statEffects';
import { accent } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';

// ---------------------------------------------------------------------------
// Stage art
// ---------------------------------------------------------------------------

/**
 * The studio-night objects an event or moment can put on its stage. Every one
 * already ships in `studioNightArt`; Immersive 2 W1 widened the set from ten
 * category objects to the whole shipped object vocabulary, so a social event
 * shows a photo frame or a gift instead of a phone, and an inheritance shows
 * a gift box instead of a gem.
 */
export const EVENT_STAGE_ART_KEYS = [
  'coinStack', 'wallet', 'pillBottle', 'memorial', 'phone',
  'briefcase', 'gradCap', 'diploma', 'keys', 'gem',
  // Immersive 2 W1: objects that shipped for other screens.
  'giftBox', 'stroller', 'suitcase', 'kettlebell', 'headphones', 'dice',
  'hourglass', 'frame', 'rentSign', 'safe', 'stethoscope', 'idBadge',
  'crown', 'backpack', 'deliveryBag', 'ringLight', 'cashPhone', 'bookStack',
  'coin', 'workPetCare', 'keyTag', 'carSedan',
] as const;

export type EventStageArt = (typeof EVENT_STAGE_ART_KEYS)[number];

/** The object every unmatched event falls back to: news arriving. */
export const DEFAULT_EVENT_STAGE_ART: EventStageArt = 'phone';

/**
 * Id-token rules, first match wins. Ordered so the more specific subject wins
 * over the general one: a death before a bill, an illness before money, a
 * windfall word ("refund", "bonus") before a cost word ("tax", "job").
 *
 * A token with an underscore is a PHRASE and matches anywhere in the id
 * ("family_plan", "near_miss"); every other token must be a whole id word.
 */
const ID_RULES: readonly { art: EventStageArt; tokens: readonly string[] }[] = [
  {
    art: 'memorial',
    tokens: ['death', 'died', 'dies', 'funeral', 'grave', 'graves', 'grief', 'memorial', 'mourning', 'widow', 'widowed', 'obituary', 'passing'],
  },
  // A brush with death: the time it nearly took.
  { art: 'hourglass', tokens: ['near_miss'] },
  {
    art: 'stroller',
    tokens: [
      'pregnancy', 'pregnant', 'baby', 'babies', 'birth', 'newborn', 'grandchild', 'grandchildren', 'grandkid', 'toddler',
      'family_plan', 'first_steps', 'first_words', 'tooth_fairy', 'nursery', 'adoption',
    ],
  },
  { art: 'stethoscope', tokens: ['doctor', 'checkup', 'checkin', 'hospital', 'clinic', 'dental', 'dentist', 'vet', 'diagnosis', 'physical', 'healthcare'] },
  {
    art: 'pillBottle',
    tokens: [
      'medical', 'health', 'disease', 'illness', 'ill', 'sick', 'flu', 'symptom', 'symptoms',
      'allergy', 'pharmacy', 'injury', 'injured', 'pain', 'insomnia', 'sleep', 'panic', 'burnout',
      'treatment', 'poisoning', 'recovery',
    ],
  },
  { art: 'diploma', tokens: ['graduation', 'scholarship', 'diploma', 'degree', 'exam'] },
  { art: 'backpack', tokens: ['school', 'homework', 'teacher', 'report_card', 'show_and_tell', 'playground', 'recess', 'bully', 'bullied'] },
  { art: 'gradCap', tokens: ['education', 'course', 'study', 'tuition', 'university', 'college'] },
  { art: 'bookStack', tokens: ['book', 'books', 'library', 'teach', 'lesson', 'breakthrough'] },
  { art: 'dice', tokens: ['lottery', 'scratch', 'jackpot', 'casino', 'gamble', 'gambling', 'bet', 'betting', 'poker', 'raffle', 'game_night', 'game_show'] },
  { art: 'gem', tokens: ['lucky', 'luck', 'secret', 'superstitious', 'rare', 'legendary', 'antique'] },
  // A pet event shows the pet's things, before the contest reads as a crown.
  { art: 'workPetCare', tokens: ['pet', 'pets', 'petsitter', 'dog', 'puppy', 'cat', 'kitten'] },
  // Trouble in public life is never a crown: a crown reads as a reward, and
  // a scandal, an investigation or a bribe is the opposite. These rules run
  // before the crown (and before the sport and festival objects) so a loss,
  // a crime or a scandal never stands on stage as something celebratory.
  // Money lost, demanded or offered dirty. An audit's scandal is the books.
  {
    art: 'wallet',
    tokens: [
      'bankrupt', 'bankruptcy', 'lobbyist', 'lobby', 'bribe', 'bribery', 'kidnap', 'ransomware', 'class_action', 'short_attack',
      'market_dip', 'audit_scandal',
    ],
  },
  // The story breaking: it reaches you as news.
  { art: 'phone', tokens: ['scandal', 'backlash', 'protest', 'hit_piece', 'birthday_forgotten'] },
  // Somebody looking into you: the badge of whoever is asking.
  { art: 'idBadge', tokens: ['investigation', 'probe', 'whistleblower', 'corruption', 'police', 'raid', 'detective'] },
  // A complaint about a local issue is the neighbourhood, as a neighbour's is.
  { art: 'keys', tokens: ['constituent_complaint'] },
  // Power and the spotlight: office, awards, a crowd that knows your name.
  {
    art: 'crown',
    tokens: [
      'election', 'elected', 'campaign', 'vote', 'voting', 'policy', 'coalition', 'constituent', 'political', 'politics',
      'party_meeting', 'party_split', 'emergency_session', 'senate', 'mayor', 'governor',
      'award', 'nomination', 'trophy', 'champion', 'championship', 'tournament', 'talent', 'spotlight', 'autograph',
      'fan', 'fans', 'exclusive_party', 'contest', 'town_hall', 'summit',
    ],
  },
  { art: 'ringLight', tokens: ['talk_show', 'local_show', 'influencer', 'stream', 'streaming', 'creator', 'vlog', 'endorsement', 'casting', 'brand_deal'] },
  { art: 'headphones', tokens: ['music', 'musician', 'concert', 'band', 'podcast', 'song', 'festival', 'karaoke', 'dj'] },
  // News arrives on the phone, even when the id also names a job word
  // ("media_interview").
  { art: 'phone', tokens: ['media', 'news', 'viral', 'paparazzi', 'tabloid', 'pulse', 'stalker', 'hate_comments', 'privacy', 'impostor', 'fake_news', 'detox', 'phone', 'loneliness', 'lonely', 'rumor', 'brand_crisis'] },
  { art: 'kettlebell', tokens: ['gym', 'fitness', 'marathon', 'sport', 'sports', 'workout', 'training', 'coach', 'park_run', 'yoga', 'hiking', 'exercise'] },
  { art: 'suitcase', tokens: ['travel', 'vacation', 'trip', 'abroad', 'getaway', 'honeymoon', 'flight', 'airport', 'cruise', 'holiday_trip'] },
  {
    art: 'giftBox',
    tokens: [
      'gift', 'inheritance', 'birthday', 'holiday', 'christmas', 'halloween', 'new_year', 'envelope', 'surprise_party',
      'charity', 'charitable', 'donation', 'volunteer', 'gala', 'party', 'thanksgiving', 'valentines', 'parcel', 'package', 'kindness',
    ],
  },
  { art: 'safe', tokens: ['burglary', 'savings', 'vault', 'robbery', 'heist', 'break_in', 'trust_fund'] },
  { art: 'rentSign', tokens: ['landlord', 'eviction', 'rent', 'rental', 'lease', 'tenant', 'deposit_dispute'] },
  // Time itself: getting older, looking back at a life.
  {
    art: 'hourglass',
    tokens: ['retirement', 'retire', 'retired', 'aging', 'senior', 'elder', 'wisdom', 'legacy', 'midlife', 'quarter_life', 'empty_nest', 'pension'],
  },
  {
    art: 'frame',
    tokens: [
      'family', 'reunion', 'ancestor', 'anniversary', 'memory', 'memories', 'wedding', 'in_laws', 'time_capsule',
      'gratitude', 'bonding', 'proud', 'grown_child_visit', 'family_visit', 'reflection', 'letter', 'photo', 'album', 'nostalgia',
    ],
  },
  { art: 'idBadge', tokens: ['interview', 'hired', 'hiring', 'new_job', 'first_day', 'recruiter', 'headhunter'] },
  { art: 'deliveryBag', tokens: ['gig', 'delivery', 'courier', 'tipper', 'meal', 'takeout'] },
  { art: 'cashPhone', tokens: ['banking', 'banking_app', 'payment', 'transfer'] },
  { art: 'coin', tokens: ['allowance', 'pocket_money', 'tip', 'tips'] },
  // The car itself, before the bill it brings reads as a wallet.
  { art: 'carSedan', tokens: ['car', 'vehicle', 'speeding', 'car_wash'] },
  {
    art: 'coinStack',
    tokens: ['windfall', 'refund', 'bonus', 'payout', 'prize', 'dividend', 'boom', 'cash', 'found', 'repays'],
  },
  {
    art: 'wallet',
    tokens: [
      'bill', 'bills', 'fine', 'ticket', 'fee', 'fees', 'expense', 'tax', 'fraud', 'theft', 'scam', 'debt', 'loan',
      'repair', 'breakdown', 'stolen', 'lost', 'crash', 'recession', 'inflation', 'lawsuit', 'legal', 'court', 'sue',
      'audit', 'budget', 'extortion', 'accident', 'friday', 'sale', 'asks_money',
    ],
  },
  { art: 'keyTag', tokens: ['curfew', 'car_keys', 'locked_out', 'rebellion'] },
  {
    art: 'keys',
    tokens: ['home', 'house', 'housing', 'mortgage', 'neighbor', 'neighbour', 'moving', 'move', 'maintenance', 'outage', 'diy', 'decor', 'property', 'disaster'],
  },
  {
    art: 'briefcase',
    tokens: [
      'job', 'career', 'work', 'workplace', 'boss', 'office', 'promotion', 'raise', 'overtime', 'coworker', 'layoffs', 'layoff',
      'termination', 'performance', 'freelance', 'project', 'business', 'biz', 'company',
      'partnership', 'mentor', 'mentors', 'networking', 'paycheck', 'warning', 'shift', 'salary', 'investor', 'startup',
    ],
  },
  { art: 'coinStack', tokens: ['investment', 'invest', 'stock', 'stocks', 'crypto', 'wealth', 'market', 'earnings', 'economic'] },
  // A friend or partner reaching out: the message on the phone.
  {
    art: 'phone',
    tokens: [
      'friend', 'friends', 'partner', 'relationship', 'date', 'dating', 'child', 'parent', 'crush',
      'social', 'call', 'message', 'couple', 'stranger', 'argument',
    ],
  },
];

/** What a `special` effect says about the subject, when the id said nothing. */
const SPECIAL_ART: Partial<Record<EventSpecial, EventStageArt>> = {
  add_disease: 'pillBottle',
  grant_free_education: 'gradCap',
  fire_from_job: 'briefcase',
  add_career_warning: 'briefcase',
  invest_in_company: 'briefcase',
  lose_vehicle: 'wallet',
  damage_vehicle: 'wallet',
};

function idTokens(id: string): Set<string> {
  return new Set(id.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
}

/** Does a rule token match this id? Phrases (with `_`) match anywhere. */
function tokenMatches(token: string, words: Set<string>, normalizedId: string): boolean {
  if (token.includes('_')) {
    return `_${normalizedId}_`.includes(`_${token}_`);
  }
  return words.has(token);
}

/** How `eventStageArt` decided, for the coverage tests. */
export type EventStageArtSource = 'id' | 'special' | 'money' | 'health' | 'rarity' | 'default';

/**
 * The object for a weekly event and how it was chosen: read from its id
 * (templates are named for their subject), then its `special` effects, then
 * the sign of its money, then its rarity; news arriving on a phone when
 * nothing says more.
 */
export function eventStageArtMatch(
  event: Pick<WeeklyEvent, 'id' | 'choices'> & { rarity?: string } | null | undefined,
): { art: EventStageArt; source: EventStageArtSource } {
  if (!event) return { art: DEFAULT_EVENT_STAGE_ART, source: 'default' };
  const id = typeof event.id === 'string' ? event.id : '';
  const words = idTokens(id);
  const normalizedId = Array.from(id.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)).join('_');
  for (const rule of ID_RULES) {
    if (rule.tokens.some((t) => tokenMatches(t, words, normalizedId))) return { art: rule.art, source: 'id' };
  }
  const choices = Array.isArray(event.choices) ? event.choices : [];
  for (const choice of choices) {
    const art = choice?.special ? SPECIAL_ART[choice.special] : undefined;
    if (art) return { art, source: 'special' };
  }
  const known = choices.filter((c) => c && !c.outcomeHidden);
  const money = known.map((c) => (typeof c.effects?.money === 'number' ? c.effects.money : 0));
  if (money.length > 0 && money.some((m) => m > 0) && money.every((m) => m >= 0)) return { art: 'coinStack', source: 'money' };
  if (money.length > 0 && money.some((m) => m < 0) && money.every((m) => m <= 0)) return { art: 'wallet', source: 'money' };
  const healthHits = known.filter((c) => (c.effects?.stats?.health ?? 0) < 0).length;
  if (known.length > 0 && healthHits === known.length) return { art: 'pillBottle', source: 'health' };
  if (event.rarity === 'rare' || event.rarity === 'legendary') return { art: 'gem', source: 'rarity' };
  return { art: DEFAULT_EVENT_STAGE_ART, source: 'default' };
}

/** The object on a weekly event's stage. See `eventStageArtMatch`. */
export function eventStageArt(event: Pick<WeeklyEvent, 'id' | 'choices'> & { rarity?: string } | null | undefined): EventStageArt {
  return eventStageArtMatch(event).art;
}

// ---------------------------------------------------------------------------
// Tone: the kicker and the stage pool
// ---------------------------------------------------------------------------

export type EventTone = 'good' | 'warning' | 'bad';

/**
 * The type's semantic colour. `kicker` is TEXT on the dark sheet, so the bad
 * tone uses `accent.dangerText` (danger #EF4444 is 4.3:1 there); `hue` lights
 * the stage pool.
 */
export const EVENT_TONE_COLOR: Record<EventTone, { kicker: string; hue: string }> = {
  good: { kicker: accent.success, hue: accent.success },
  warning: { kicker: accent.warning, hue: accent.warning },
  bad: { kicker: accent.dangerText, hue: accent.danger },
};

// ---------------------------------------------------------------------------
// Effect chips
// ---------------------------------------------------------------------------

/**
 * What each `special` effect actually does to the player, in one chip. These
 * were completely invisible in the preview - a choice that fires the player
 * from their job read as a bare stat change (2026-08-24 audit).
 */
export const SPECIAL_EFFECT_LABELS: Record<EventSpecial | '', { text: string; positive: boolean } | undefined> = {
  '': undefined,
  grant_free_education: { text: 'Free education', positive: true },
  add_disease: { text: 'You fall ill', positive: false },
  fire_from_job: { text: 'You lose your job', positive: false },
  add_career_warning: { text: 'Formal warning at work', positive: false },
  lose_vehicle: { text: 'The vehicle is gone', positive: false },
  damage_vehicle: { text: 'The vehicle gets worse', positive: false },
  invest_in_company: { text: 'Capital invested in your company', positive: true },
  clear_political_scandal: { text: 'Scandal cleared', positive: true },
};

export type EffectChipTone = 'positive' | 'negative' | 'uncertain';

export interface EffectChip {
  key: string;
  text: string;
  tone: EffectChipTone;
}

/** The chip a rolled (`outcomeHidden`) choice shows instead of its effects. */
export const OUTCOME_UNCERTAIN = 'Outcome uncertain';

/** Vitals the stat clamp caps at 100; their gain chips show the real headroom. */
const CAPPED_VITALS: ReadonlySet<string> = new Set(['health', 'happiness', 'energy']);

/**
 * A weekly-event choice's effects as chips, in the order the old "Choice
 * effects" block listed them. HONESTY (2026-08-24 audit): relationship, karma,
 * campaign funds and the `special` effects all show; money runs through the
 * same wealth-scaling resolver the charge does, and a stat through what the
 * resolver will actually add (happiness gains taper). A rolled outcome is
 * never previewed: it shows one "Outcome uncertain" chip, because the chips
 * would be the answer.
 */
export function eventChoiceChips(
  choice: EventChoice,
  ctx: { netWorth: number; stats?: Partial<GameState['stats']> },
): EffectChip[] {
  if (choice.outcomeHidden) return [{ key: 'uncertain', text: OUTCOME_UNCERTAIN, tone: 'uncertain' }];
  const effects = choice.effects || {};
  const chips: EffectChip[] = [];
  const sign = (n: number) => (n > 0 ? '+' : '');
  const tone = (positive: boolean): EffectChipTone => (positive ? 'positive' : 'negative');

  const money = resolveEventMoney(effects, ctx.netWorth);
  if (money !== 0) chips.push({ key: 'money', text: `${sign(money)}${formatMoney(money)}`, tone: tone(money > 0) });

  for (const [stat, raw] of Object.entries(effects.stats || {})) {
    const rawChange = raw as number;
    const current = ctx.stats?.[stat as keyof GameState['stats']] as number;
    let change = previewEventStatDelta(stat, current, rawChange);
    // HOME-13 (swarm 3 U1-1): a vital is clamped at 100 when the choice lands
    // (`applyEventStatDeltas`), so a gain bigger than the headroom is not what
    // the player gets. Show the headroom, and say so when there is none. Kept
    // here and not in `previewEventStatDelta`, which reports the resolver's
    // un-clamped delta.
    let atMax = false;
    if (
      change > 0 &&
      CAPPED_VITALS.has(stat) &&
      typeof current === 'number' &&
      Number.isFinite(current)
    ) {
      const headroom = Math.max(0, Math.floor(100 - current));
      if (change > headroom) {
        change = headroom;
        atMax = headroom === 0;
      }
    }
    chips.push({
      key: `stat-${stat}`,
      text: `${stat.charAt(0).toUpperCase() + stat.slice(1)} ${sign(rawChange)}${change}${atMax ? ' (at max)' : ''}`,
      tone: tone(rawChange > 0),
    });
  }

  const relationship = effects.relationship || 0;
  if (relationship !== 0) {
    chips.push({ key: 'relationship', text: `Relationship ${sign(relationship)}${relationship}`, tone: tone(relationship > 0) });
  }
  const campaign = effects.campaignFunds || 0;
  if (campaign !== 0) {
    chips.push({ key: 'campaign', text: `Campaign funds ${sign(campaign)}${formatMoney(campaign)}`, tone: tone(campaign > 0) });
  }
  if (effects.karma && effects.karma.amount !== 0) {
    chips.push({
      key: 'karma',
      text: `Karma (${effects.karma.dimension}) ${sign(effects.karma.amount)}${effects.karma.amount}`,
      tone: tone(effects.karma.amount > 0),
    });
  }
  const special = SPECIAL_EFFECT_LABELS[choice.special ?? ''];
  if (special) chips.push({ key: 'special', text: special.text, tone: tone(special.positive) });
  return chips;
}

// ---------------------------------------------------------------------------
// Press-to-preview
// ---------------------------------------------------------------------------

export type PreviewedVital = 'health' | 'happiness' | 'energy';
const VITALS: readonly PreviewedVital[] = ['health', 'happiness', 'energy'];

/**
 * Which HUD vitals a choice changes, non-zero only, in HUD order. Works for a
 * weekly-event choice (`effects.stats`) and a Life Moment choice
 * (`quickEffect`). A rolled (`outcomeHidden`) choice touches nothing: lighting
 * its rings would answer the gamble the chips refuse to preview.
 */
export function vitalsTouched(choice: EventChoice | LifeMomentChoice | null | undefined): PreviewedVital[] {
  if (!choice) return [];
  const touched = new Set<PreviewedVital>();
  if ('quickEffect' in choice && Array.isArray(choice.quickEffect)) {
    for (const effect of choice.quickEffect) {
      if (!effect || typeof effect.amount !== 'number' || effect.amount === 0) continue;
      if ((VITALS as readonly string[]).includes(effect.stat)) touched.add(effect.stat as PreviewedVital);
    }
  } else if ('effects' in choice) {
    if (choice.outcomeHidden) return [];
    const stats = choice.effects?.stats || {};
    for (const vital of VITALS) {
      const delta = stats[vital];
      if (typeof delta === 'number' && Number.isFinite(delta) && delta !== 0) touched.add(vital);
    }
  }
  return VITALS.filter((v) => touched.has(v));
}

// ---------------------------------------------------------------------------
// Life Moment stage
// ---------------------------------------------------------------------------

/** Who a moment is about, when it names somebody the life already holds. */
export type MomentPersonRole = 'partner' | 'child';

interface MomentHeadline {
  /** Prefix of the template's `situation` (its identity; see lifeMomentTemplateKey). */
  match: string;
  /** The moment's own noun. `{name}` variant used when `person` resolves. */
  title: string;
  personTitle?: string;
  art?: EventStageArt;
  person?: MomentPersonRole;
}

/**
 * A headline per authored moment. Templates carry no title, so the sheet used
 * to call every one "Life Moment". Keyed on the situation copy, the same
 * identity the generator hashes; a template with no row here falls back to
 * "Life Moment" (and `__tests__/events/eventStage.test.ts` fails, so a new
 * template gets its noun when it is written).
 */
export const LIFE_MOMENT_HEADLINES: readonly MomentHeadline[] = [
  { match: 'A coworker invites you for a coffee break', title: 'A coffee break', art: 'briefcase' },
  { match: 'A street musician is playing', title: 'A street musician', art: 'headphones' },
  { match: 'You see someone struggling with heavy groceries', title: "A stranger's groceries", art: 'deliveryBag' },
  { match: 'Your phone battery is at 5%', title: 'Five percent battery', art: 'phone' },
  { match: 'An old investment quietly matured', title: 'A $5,000 windfall', art: 'coinStack' },
  { match: 'Your partner asks you to back up a small white lie', title: 'A favour for your partner', personTitle: '{name} asks a favour', person: 'partner' },
  { match: 'Your manager "suggests" you round up the numbers', title: 'The quarterly report', art: 'briefcase' },
  { match: 'A charity gala is raising money', title: 'The charity gala', art: 'giftBox' },
  { match: 'Your kid is nervous about a school recital', title: 'The school recital', art: 'backpack', personTitle: "{name}'s recital", person: 'child' },
  { match: 'Someone you helped long ago tracks you down', title: 'A debt repaid', art: 'coinStack' },
  { match: 'A promising deal suddenly goes cold', title: 'A deal goes cold', art: 'briefcase' },
  { match: 'You wake up aching and exhausted', title: "Your body's warning", art: 'pillBottle' },
  { match: 'A stranger does a double-take', title: 'Recognised in town', art: 'crown' },
  { match: 'You spot a $20 bill on the pavement', title: 'A $20 bill', art: 'wallet' },
  { match: 'Your boss offers double pay', title: 'A weekend shift', art: 'briefcase' },
  { match: 'An old friend messages out of the blue', title: 'An old friend writes', art: 'phone' },
  { match: 'A slick acquaintance swears he has a "guaranteed" stock tip', title: 'A "guaranteed" tip', art: 'dice' },
  { match: "Your neighbor's music is rattling your windows", title: "The neighbor's music", art: 'headphones' },
  { match: 'A limited-edition something', title: 'Today only', art: 'wallet' },
  { match: 'A nervous newcomer asks you for advice', title: "A newcomer's question", art: 'bookStack' },
];

/** The old generic title, kept for a moment with no headline. */
export const LIFE_MOMENT_FALLBACK_TITLE = 'Life Moment';

const CATEGORY_ART: Record<LifeMoment['category'], EventStageArt> = {
  social: 'frame',
  work: 'briefcase',
  health: 'pillBottle',
  money: 'coinStack',
  random: 'phone',
};

export interface MomentPerson {
  id: string;
  name: string;
  gender?: string;
  age?: number;
  role: MomentPersonRole;
}

export interface LifeMomentStage {
  /** The moment's own noun, or the fallback. */
  title: string;
  /** True when `title` came from the moment, false for the fallback. */
  titled: boolean;
  art: EventStageArt;
  /** Somebody the life holds that the moment is about; their face goes on the plinth. */
  person: MomentPerson | null;
}

type PersonSource = {
  relationships?: GameState['relationships'];
  family?: GameState['family'];
};

function findPerson(role: MomentPersonRole, state: PersonSource): MomentPerson | null {
  const relationships = Array.isArray(state.relationships) ? state.relationships : [];
  if (role === 'partner') {
    const r = relationships.find((x) => x?.type === 'spouse') ?? relationships.find((x) => x?.type === 'partner');
    return r && r.id && r.name ? { id: r.id, name: r.name, gender: r.gender, age: r.age, role } : null;
  }
  const familyChildren = state.family?.children;
  const children = [
    ...(Array.isArray(familyChildren) ? familyChildren : []),
    ...relationships.filter((x) => x?.type === 'child'),
  ].filter((c) => c && c.id && c.name);
  // A school recital: the first school-age child, else the first child.
  const pick = children.find((c) => typeof c.age === 'number' && c.age >= 4 && c.age <= 18) ?? children[0];
  return pick ? { id: pick.id, name: pick.name, gender: pick.gender, age: pick.age, role } : null;
}

/** Title, object and person for a Life Moment's stage. */
export function lifeMomentStage(
  moment: Pick<LifeMoment, 'situation' | 'category'> | null | undefined,
  state: PersonSource = {},
): LifeMomentStage {
  const situation = typeof moment?.situation === 'string' ? moment.situation : '';
  const headline = LIFE_MOMENT_HEADLINES.find((h) => situation.startsWith(h.match));
  const categoryArt = (moment?.category && CATEGORY_ART[moment.category]) || DEFAULT_EVENT_STAGE_ART;
  if (!headline) {
    return { title: LIFE_MOMENT_FALLBACK_TITLE, titled: false, art: categoryArt, person: null };
  }
  const person = headline.person ? findPerson(headline.person, state) : null;
  const title = person && headline.personTitle ? headline.personTitle.replace('{name}', person.name) : headline.title;
  return { title, titled: true, art: headline.art ?? categoryArt, person };
}
