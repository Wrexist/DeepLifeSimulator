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

/** The studio-night category objects an event or moment can put on its stage. */
export type EventStageArt =
  | 'coinStack'
  | 'wallet'
  | 'pillBottle'
  | 'memorial'
  | 'phone'
  | 'briefcase'
  | 'gradCap'
  | 'diploma'
  | 'keys'
  | 'gem';

export const EVENT_STAGE_ART_KEYS: readonly EventStageArt[] = [
  'coinStack', 'wallet', 'pillBottle', 'memorial', 'phone',
  'briefcase', 'gradCap', 'diploma', 'keys', 'gem',
];

/** The object every unmatched event falls back to: news arriving. */
export const DEFAULT_EVENT_STAGE_ART: EventStageArt = 'phone';

/**
 * Id-token rules, first match wins. Ordered so the more specific subject wins
 * over the general one: a death before a bill, an illness before money, a
 * windfall word ("refund", "bonus") before a cost word ("tax", "job").
 */
const ID_RULES: readonly { art: EventStageArt; tokens: readonly string[] }[] = [
  {
    art: 'memorial',
    tokens: ['death', 'died', 'dies', 'funeral', 'grave', 'graves', 'grief', 'memorial', 'mourning', 'widow', 'widowed', 'obituary', 'passing'],
  },
  {
    art: 'pillBottle',
    tokens: [
      'medical', 'health', 'disease', 'illness', 'ill', 'sick', 'flu', 'doctor', 'hospital', 'symptom', 'symptoms',
      'allergy', 'pharmacy', 'injury', 'injured', 'pain', 'dental', 'insomnia', 'sleep', 'panic', 'burnout',
      'pregnancy', 'treatment', 'vet', 'poisoning', 'diagnosis', 'checkup', 'recovery',
    ],
  },
  { art: 'diploma', tokens: ['graduation', 'scholarship', 'diploma', 'degree', 'exam'] },
  { art: 'gradCap', tokens: ['school', 'education', 'course', 'study', 'tuition', 'university', 'college', 'homework', 'teacher'] },
  { art: 'gem', tokens: ['lottery', 'lucky', 'luck', 'scratch', 'secret', 'superstitious', 'jackpot', 'rare', 'legendary'] },
  // News and fame arrive on the phone, even when the id also names a job
  // word ("media_interview").
  { art: 'phone', tokens: ['media', 'news', 'fame', 'viral', 'podcast', 'paparazzi', 'tabloid', 'pulse'] },
  {
    art: 'coinStack',
    tokens: ['windfall', 'inheritance', 'gift', 'refund', 'bonus', 'payout', 'prize', 'dividend', 'boom', 'cash', 'found', 'repays'],
  },
  {
    art: 'wallet',
    tokens: [
      'bill', 'bills', 'fine', 'ticket', 'fee', 'fees', 'expense', 'tax', 'fraud', 'theft', 'scam', 'debt', 'loan',
      'repair', 'breakdown', 'stolen', 'lost', 'crash', 'recession', 'inflation', 'lawsuit', 'legal', 'court', 'sue',
      'audit', 'budget', 'extortion', 'accident', 'friday', 'sale',
    ],
  },
  {
    art: 'keys',
    tokens: ['home', 'house', 'housing', 'rent', 'mortgage', 'neighbor', 'neighbour', 'burglary', 'moving', 'move', 'maintenance', 'outage', 'diy', 'decor', 'landlord', 'eviction', 'property', 'disaster'],
  },
  {
    art: 'briefcase',
    tokens: [
      'job', 'career', 'work', 'boss', 'office', 'promotion', 'raise', 'overtime', 'coworker', 'layoffs', 'layoff',
      'termination', 'interview', 'performance', 'freelance', 'gig', 'project', 'business', 'biz', 'company',
      'partnership', 'mentor', 'networking', 'paycheck', 'warning', 'shift', 'salary', 'investor', 'startup', 'retirement',
    ],
  },
  { art: 'coinStack', tokens: ['investment', 'invest', 'stock', 'stocks', 'crypto', 'wealth', 'market', 'earnings'] },
  {
    art: 'phone',
    tokens: [
      'friend', 'friends', 'partner', 'relationship', 'date', 'dating', 'wedding', 'family', 'child', 'parent', 'party',
      'social', 'call', 'message', 'reunion', 'anniversary', 'valentines', 'couple',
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

/**
 * The category object for a weekly event: read from its id (templates are
 * named for their subject), then its `special` effects, then the sign of its
 * money, then its rarity; news arriving on a phone when nothing says more.
 */
export function eventStageArt(event: Pick<WeeklyEvent, 'id' | 'choices'> & { rarity?: string } | null | undefined): EventStageArt {
  if (!event) return DEFAULT_EVENT_STAGE_ART;
  const tokens = idTokens(typeof event.id === 'string' ? event.id : '');
  for (const rule of ID_RULES) {
    if (rule.tokens.some((t) => tokens.has(t))) return rule.art;
  }
  const choices = Array.isArray(event.choices) ? event.choices : [];
  for (const choice of choices) {
    const art = choice?.special ? SPECIAL_ART[choice.special] : undefined;
    if (art) return art;
  }
  const known = choices.filter((c) => c && !c.outcomeHidden);
  const money = known.map((c) => (typeof c.effects?.money === 'number' ? c.effects.money : 0));
  if (money.length > 0 && money.some((m) => m > 0) && money.every((m) => m >= 0)) return 'coinStack';
  if (money.length > 0 && money.some((m) => m < 0) && money.every((m) => m <= 0)) return 'wallet';
  const healthHits = known.filter((c) => (c.effects?.stats?.health ?? 0) < 0).length;
  if (known.length > 0 && healthHits === known.length) return 'pillBottle';
  if (event.rarity === 'rare' || event.rarity === 'legendary') return 'gem';
  return DEFAULT_EVENT_STAGE_ART;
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
  { match: 'A street musician is playing', title: 'A street musician', art: 'wallet' },
  { match: 'You see someone struggling with heavy groceries', title: "A stranger's groceries" },
  { match: 'Your phone battery is at 5%', title: 'Five percent battery', art: 'phone' },
  { match: 'An old investment quietly matured', title: 'A $5,000 windfall', art: 'coinStack' },
  { match: 'Your partner asks you to back up a small white lie', title: 'A favour for your partner', personTitle: '{name} asks a favour', person: 'partner' },
  { match: 'Your manager "suggests" you round up the numbers', title: 'The quarterly report', art: 'briefcase' },
  { match: 'A charity gala is raising money', title: 'The charity gala', art: 'wallet' },
  { match: 'Your kid is nervous about a school recital', title: 'The school recital', personTitle: "{name}'s recital", person: 'child' },
  { match: 'Someone you helped long ago tracks you down', title: 'A debt repaid', art: 'coinStack' },
  { match: 'A promising deal suddenly goes cold', title: 'A deal goes cold', art: 'briefcase' },
  { match: 'You wake up aching and exhausted', title: "Your body's warning", art: 'pillBottle' },
  { match: 'A stranger does a double-take', title: 'Recognised in town', art: 'gem' },
  { match: 'You spot a $20 bill on the pavement', title: 'A $20 bill', art: 'wallet' },
  { match: 'Your boss offers double pay', title: 'A weekend shift', art: 'briefcase' },
  { match: 'An old friend messages out of the blue', title: 'An old friend writes', art: 'phone' },
  { match: 'A slick acquaintance swears he has a "guaranteed" stock tip', title: 'A "guaranteed" tip', art: 'wallet' },
  { match: "Your neighbor's music is rattling your windows", title: "The neighbor's music", art: 'keys' },
  { match: 'A limited-edition something', title: 'Today only', art: 'wallet' },
  { match: 'A nervous newcomer asks you for advice', title: "A newcomer's question", art: 'phone' },
];

/** The old generic title, kept for a moment with no headline. */
export const LIFE_MOMENT_FALLBACK_TITLE = 'Life Moment';

const CATEGORY_ART: Record<LifeMoment['category'], EventStageArt> = {
  social: 'phone',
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
