/**
 * The life ribbon on the Profile tab (IM4-08).
 *
 * The milestones of this life, newest first, each from a field the save
 * already stamps: jobs started and left (`careerHistory`), people met
 * (`Relationship.metAt`, v51), marriages, children's births, homes bought
 * (`RealEstate.purchasedWeek`), the earliest kept trip to each place
 * (`travel.travelHistory`, called the first only while the capped history
 * provably still reaches it), and the big moments `buildLifeTimeline` already
 * picks out of the event log (notable events, the peak fortune).
 *
 * Read-only and nothing invented: a record without a week gets no place on
 * the dated ribbon. Degrees are the one case worth naming, because the save
 * records THAT a programme was completed and not WHEN, so they come back as
 * `undated` and the screen lists them apart instead of guessing a week.
 *
 * Every source is guarded on its own: one malformed record loses its row,
 * never the ribbon (the same contract as `lib/progress/lifeTimeline.ts`).
 */
import type { GameState } from '@/contexts/game/types';
import { buildLifeTimeline } from '@/lib/progress/lifeTimeline';
import { DESTINATIONS } from '@/lib/travel/destinations';
import { travelHistoryIsComplete } from '@/lib/travel/historyCap';
import { ageFromWeeksLived } from '@/utils/weekCounters';

/** What the milestone was; the screen picks its object from this. */
export type RibbonKind =
  | 'job'
  | 'jobEnd'
  | 'met'
  | 'marriage'
  | 'birth'
  | 'home'
  | 'trip'
  | 'event'
  | 'wealth'
  | 'degree';

export interface RibbonItem {
  id: string;
  kind: RibbonKind;
  /** Absolute `weeksLived`. */
  week: number;
  age: number;
  title: string;
  detail?: string;
}

export interface LifeRibbon {
  /** Dated milestones, newest first. */
  items: RibbonItem[];
  /** Things the save records without a week (completed degrees). */
  undated: { id: string; kind: RibbonKind; title: string }[];
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const item = (id: string, kind: RibbonKind, week: number, title: string, detail?: string): RibbonItem => ({
  id,
  kind,
  week,
  age: ageFromWeeksLived(week),
  title,
  ...(detail ? { detail } : {}),
});

/** Careers, births, marriages, events and wealth, from the existing timeline. */
function fromTimeline(state: GameState): RibbonItem[] {
  const out: RibbonItem[] = [];
  for (const e of buildLifeTimeline(state)) {
    if (e.kind === 'journal') continue; // nudges, not milestones
    const kind: RibbonKind =
      e.kind === 'career'
        ? e.id.startsWith('career-end:')
          ? 'jobEnd'
          : 'job'
        : e.kind === 'family'
          ? e.id.startsWith('marriage:')
            ? 'marriage'
            : 'birth'
          : e.kind === 'wealth'
            ? 'wealth'
            : 'event';
    out.push({ ...item(`tl:${e.id}`, kind, e.week, e.title, e.detail), age: e.age });
  }
  return out;
}

function people(state: GameState): RibbonItem[] {
  const start = finite(state.lifeStartWeek) ? state.lifeStartWeek : 0;
  const out: RibbonItem[] = [];
  for (const rel of state.relationships ?? []) {
    const at = rel?.metAt;
    if (!rel || !at || !finite(at.week) || !rel.name) continue;
    // `metAt.week` is the week of THIS life (weeksInThisLife), so it is
    // put back on the absolute counter the other sources use.
    out.push(item(`met:${rel.id}`, 'met', start + at.week, `Met ${rel.name}`, at.label || undefined));
  }
  return out;
}

function homes(state: GameState): RibbonItem[] {
  const out: RibbonItem[] = [];
  for (const home of state.realEstate ?? []) {
    if (!home?.owned || !finite(home.purchasedWeek) || !home.name) continue;
    out.push(item(`home:${home.id}`, 'home', home.purchasedWeek, `Bought ${home.name}`));
  }
  return out;
}

function trips(state: GameState): RibbonItem[] {
  const history = Array.isArray(state.travel?.travelHistory) ? state.travel!.travelHistory : [];
  const first = new Map<string, number>();
  for (const h of history) {
    if (!h || typeof h.destinationId !== 'string' || !finite(h.week)) continue;
    const prev = first.get(h.destinationId);
    if (prev === undefined || h.week < prev) first.set(h.destinationId, h.week);
  }
  // The history keeps the most recent trips only (lib/travel/historyCap.ts).
  // Once it may have been cut, the earliest kept trip to a place is not
  // provably the first, so it is just a trip.
  const complete = travelHistoryIsComplete(history.length);
  const out: RibbonItem[] = [];
  for (const [id, week] of first) {
    const dest = DESTINATIONS.find((d) => d.id === id);
    if (!dest) continue;
    const title = complete ? `First trip to ${dest.name}` : `Trip to ${dest.name}`;
    out.push(item(`trip:${id}`, 'trip', week, title, dest.country !== 'Local' ? dest.country : undefined));
  }
  return out;
}

/** The ribbon for this life. Deterministic: week desc, then id. */
export function buildLifeRibbon(state: GameState | null | undefined): LifeRibbon {
  if (!state) return { items: [], undated: [] };
  let items: RibbonItem[] = [];
  for (const collect of [fromTimeline, people, homes, trips]) {
    try {
      items = items.concat(collect(state));
    } catch {
      // one bad source loses its rows, never the ribbon
    }
  }
  items.sort((a, b) => b.week - a.week || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const undated: LifeRibbon['undated'] = [];
  try {
    for (const edu of state.educations ?? []) {
      if (edu?.completed && edu.name) undated.push({ id: `degree:${edu.id}`, kind: 'degree', title: edu.name });
    }
  } catch {
    // a malformed education list loses the degrees, never the ribbon
  }
  return { items, undated };
}
