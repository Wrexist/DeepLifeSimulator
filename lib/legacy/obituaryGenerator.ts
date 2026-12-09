/**
 * Obituary Generator
 *
 * Creates a narrative obituary text from game state at death.
 * Used for social sharing — generates shareable text with #DeepLifeSim.
 */
import type { GameState } from '@/contexts/game/types';
import { formatMoney } from '@/utils/moneyFormatting';
import { ADULTHOOD_AGE } from '@/lib/config/gameConstants';
import { shareUrlFor } from '@/lib/config/appConfig';
import { characterName } from '@/utils/characterName';
import { inheritedFamilyBusinessIds } from '@/lib/prestige/prestigeNetWorth';

/**
 * The same facts as `shareText`, split into fields so the share-image card
 * (components/ObituaryShareCard.tsx) can lay them out. Derived here, beside
 * the text, so the picture and the message can never disagree.
 */
export interface ObituaryCard {
  name: string;
  age: number;
  /** e.g. "Millionaire" - the wealth descriptor, capitalised. */
  verdict: string;
  /** At most three life facts, most notable first. */
  facts: string[];
  netWorth: string;
  cause: string;
  /** 1 for a first life; higher for an heir. */
  generation: number;
}

export interface Obituary {
  headline: string;
  body: string;
  shareText: string;
  card: ObituaryCard;
}

export function generateObituary(state: GameState): Obituary {
  // `userProfile.name` is the HANDLE ('Player'); the card and the share text
  // printed "RIP Player" (VIS-2). One resolver, shared with DeathPopup.
  const name = characterName(state) || 'Unknown';
  const age = Math.floor(state.date?.age ?? ADULTHOOD_AGE);
  const deathReasonMap: Record<string, string> = {
    health: 'health complications',
    happiness: 'a broken spirit',
  };
  const deathReason = deathReasonMap[state.deathReason ?? ''] || 'natural causes';

  // Gather life facts
  const facts: string[] = [];

  // Career
  const careerTitle = lastJobTitle(state);
  if (careerTitle) facts.push(careerTitle);

  // Education
  const educations = state.educations || [];
  const completed = educations.filter((e: any) => e?.completed);
  if (completed.length > 0) {
    const highest = completed[completed.length - 1];
    if (highest?.name) facts.push(highest.name + ' graduate');
  }

  // Family
  const spouse = state.family?.spouse;
  const children = state.family?.children || [];
  if (spouse) {
    facts.push(`married to ${spouse.name || 'their partner'}`);
  }
  if (children.length > 0) {
    facts.push(
      `${children.length} ${children.length === 1 ? 'child' : 'children'}`
    );
  }

  // Wealth
  const cash = state.stats?.money ?? 0;
  const bank = state.bankSavings ?? 0;
  const holdings = Array.isArray(state.stocks) ? state.stocks : (state.stocks?.holdings ?? []);
  const stocks = Array.isArray(holdings)
    ? holdings.reduce(
        (sum: number, s: any) => sum + (s.shares ?? 0) * (s.currentPrice ?? 0),
        0
      )
    : 0;
  // Mirror the canonical net-worth reader (lib/progress/achievements.ts):
  // skip entries the player no longer owns (`owned === false`) and value each
  // at its live currentValue, falling back to price. The old `r.value` field
  // does not exist on RealEstate, so it silently read 0 and dropped every
  // property from the obituary net worth and its wealth descriptor.
  const realEstate = Array.isArray(state.realEstate)
    ? state.realEstate.reduce(
        (sum: number, r) =>
          r?.owned === false ? sum : sum + (r?.currentValue ?? r?.price ?? 0),
        0
      )
    : 0;
  const netWorth = cash + bank + stocks + realEstate;

  // Achievements
  // `achievements[].completed` is the DEPRECATED store - 52 entries that ship
  // `false` and are never set in normal play (`evaluateAchievements` is a
  // documented no-op). The live store is `claimedProgressAchievements`. Reading
  // the dead flag made this silently empty for every player. 2026-07-30 audit
  // GP-3; same fix as lib/careers/advancedCareers.ts.
  const achievements = [...(state.claimedProgressAchievements || [])];

  // Build descriptor
  let descriptor = '';
  if (netWorth >= 10_000_000) descriptor = 'mega-wealthy';
  else if (netWorth >= 1_000_000) descriptor = 'millionaire';
  else if (netWorth >= 100_000) descriptor = 'well-off';
  else if (netWorth >= 10_000) descriptor = 'modest';
  else if (netWorth >= 0) descriptor = 'humble';
  else descriptor = 'debt-ridden';

  // Properties - count only currently-owned entries. The array retains
  // `owned === false` records (sold homes), so an unfiltered length overcounts.
  const propertyCount = (state.realEstate || []).filter(
    (r) => r?.owned !== false
  ).length;
  if (propertyCount >= 3) facts.push(`owned ${propertyCount} properties`);

  // Companies FOUNDED in this life (2026-12-09 swarm LATE-11). A family
  // business the heir was born holding is not theirs to claim: it is left out
  // of the held count. The founding counter (LATE-7) also keeps a company that
  // was founded and later sold.
  const inherited = new Set(inheritedFamilyBusinessIds(state));
  const foundedHeld = (state.companies || []).filter((c) => !!c && !inherited.has(c.id)).length;
  const foundedCounter = state.lifetimeStatistics?.totalCompaniesOwned;
  const companyCount = Math.max(
    foundedHeld,
    typeof foundedCounter === 'number' && Number.isFinite(foundedCounter) ? foundedCounter : 0,
  );
  if (companyCount > 0) facts.push(`founded ${companyCount} ${companyCount === 1 ? 'company' : 'companies'}`);

  // Prestige. The count belongs to the dynasty, not to this character, so an
  // heir is credited with the family's prestiges, not their own (LATE-11).
  const prestigeLevel = state.prestige?.prestigeLevel ?? 0;
  if (prestigeLevel > 0) {
    const times = prestigeLevel === 1 ? 'once' : `${prestigeLevel} times`;
    facts.push(
      (state.generationNumber ?? 1) > 1
        ? `heir to a family that prestiged ${times}`
        : `${prestigeLevel}x prestige`,
    );
  }

  // Build headline
  const headline = `${name}, Age ${age}`;

  // Build body
  const factsStr =
    facts.length > 0
      ? facts.join(', ')
      : 'lived a quiet life';

  const body = [
    `${name} passed away at the age of ${age}.`,
    `${descriptor.charAt(0).toUpperCase() + descriptor.slice(1)} ${factsStr}.`,
    `Net worth at death: ${formatMoney(netWorth)}.`,
    achievements.length > 0
      ? `Achievements unlocked: ${achievements.length}.`
      : '',
    `Cause of death: ${deathReason}.`,
  ]
    .filter(Boolean)
    .join(' ');

  // Build share text (compact for social media).
  //
  // THE LINK IS NOT DECORATION. This text used to end at `#DeepLifeSim`, which
  // made every shared death a dead end: a reader who wanted the game had to go
  // search a store for a hashtag, and nothing about the install was
  // attributable. A share is the cheapest acquisition channel the game has and
  // it was terminating one tap short of working. Keep the URL last - messaging
  // apps and social clients build their preview from the final link. It is the
  // cross-platform share link, not a store URL: the reader's phone decides the
  // store, not the sharer's (see SHARE_LANDING_URL).
  const shareText = [
    `RIP ${name} (Age ${age})`,
    `${descriptor.charAt(0).toUpperCase() + descriptor.slice(1)} ${factsStr}.`,
    `Net worth: ${formatMoney(netWorth)}`,
    `Cause of death: ${deathReason}`,
    '',
    'Live your own life in Deep Life Simulator:',
    shareUrlFor('obituary'),
    '',
    '#DeepLifeSim',
  ].join('\n');

  const card: ObituaryCard = {
    name,
    age,
    verdict: descriptor.charAt(0).toUpperCase() + descriptor.slice(1),
    facts: facts.slice(0, 3),
    netWorth: formatMoney(netWorth),
    cause: deathReason,
    generation: Math.max(1, Math.floor(state.generationNumber ?? 1)),
  };

  return { headline, body, shareText, card };
}

/**
 * The job title to put in an obituary, or '' if they never worked.
 *
 * ── Two bugs, one line ────────────────────────────────────────────────────
 *
 * This used to read `career.name || career.title` through `as any`, and
 * `Career` has NEITHER - the title lives in `levels[level].name`. So it
 * evaluated to `undefined || undefined` and fell through to the literal
 * 'employed' on every obituary ever shown. The cast is what hid it; without it
 * the expression would not have compiled.
 *
 * Fixing that exposed the second one. The filter was `accepted`, and `accepted`
 * means "employed RIGHT NOW", not "was ever employed" - both `quitJob` and the
 * firing path set it false. So a character who retired, quit, or was fired
 * before dying still got no career named, which is most of the people whose
 * working life is worth a sentence. Caught in review of #130.
 *
 * So: the job held at death if there is one, else the last job ever held,
 * recovered from `lifetimeStatistics.careerHistory` - which already records
 * every job with a `startWeek` and a closing `endWeek`.
 *
 * The LEVEL is read from `state.careers`, which is safe because neither the
 * quit path nor the firing path resets it: they clear `accepted`, `applied`,
 * `progress`, `performance` and `warningsReceived`, and leave the ladder
 * position alone. Deliberately NOT "the highest level ever reached" - no such
 * record exists, and inventing one from the ladder length would eulogise a
 * promotion the character never got.
 */
function lastJobTitle(state: GameState): string {
  const careers = Array.isArray(state.careers) ? state.careers : [];

  const titleOf = (careerId: string | undefined): string => {
    if (!careerId) return '';
    const career = careers.find((c) => c?.id === careerId);
    const levels = Array.isArray(career?.levels) ? career.levels : [];
    if (levels.length === 0) return '';
    const safeLevel = Math.max(0, Math.min(career?.level ?? 0, levels.length - 1));
    return levels[safeLevel]?.name ?? '';
  };

  // 1. The job they held when they died. `currentJob` is the canonical answer -
  //    the same one `getCareerName` uses - and only falls back to scanning for
  //    an accepted flag if it is unset. Scanning is a LAST match, not a first:
  //    a save should only ever have one accepted career, but if it somehow has
  //    two, the later one is the one they moved to.
  const held =
    careers.find((c) => c?.id === state.currentJob && c?.accepted)
    ?? [...careers].reverse().find((c) => c?.accepted);
  if (held) return titleOf(held.id) || 'employed';

  // 2. Otherwise the last one they ever held.
  const history = state.lifetimeStatistics?.careerHistory;
  if (Array.isArray(history) && history.length > 0) {
    const last = history[history.length - 1];
    // The RECORDED title first. The political exit resets
    // `careers.political.level` to 0 on purpose, so deriving from the live
    // career would eulogise a president as whatever level 0 is called; the
    // stamped title is immune to anything an exit path does afterwards.
    if (last?.title) return last.title;
    const title = titleOf(last?.job);
    if (title) return title;
    // A history entry naming a career the catalogue no longer has still tells
    // us they worked, which is more than nothing to say about a life.
    if (last?.job) return 'employed';
  }

  return '';
}
