/**
 * LifeMilestones - the tick's biggest wins as moments (Immersive 2 Stage C,
 * IM3-01): graduation, hired, the first $1M, the life ambition, a chapter.
 *
 * The tick still posts its banners; that is unchanged. This watches committed
 * state from the UI (`hooks/useLifeMilestones`, `lib/moments/lifeMilestones`),
 * and for a milestone that landed while this session was watching shows the
 * shared `MilestoneSheet` in the celebrate tone. At most one per game week,
 * ranked (see the lib's header); the others keep their banner. Nothing on
 * load, rewind, prestige or a new life.
 *
 * It claims `LIFE_MILESTONE` (85) with `LIFE_MILESTONE_SLOT`, like the birth
 * sheet: it never covers death, a wedding or an event, it counts toward the
 * weekly interruption budget, and over budget it waits (its `visible` comes
 * from the session record, not a one-shot flag), so a deferred moment shows
 * on a later week.
 *
 * Each sheet: one lit studio-night object already shipped (diploma, briefcase,
 * safe, crown, book stack), one number as the hero, one primary button, the
 * `levelUp` cue at the land (MomentSheet owns the cue and the Reduce Motion
 * path). Motes only for once-a-life firsts: the first $1M and the first
 * degree. Reads state; writes nothing to game state.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';
import type { GameState } from '@/contexts/game/types';
import { useGameStateGetter } from '@/contexts/game/useGameSelector';
import { useLifeMilestones } from '@/hooks/useLifeMilestones';
import { recordLifeMilestonePresented, type LifeMilestoneCandidate } from '@/lib/moments/lifeMilestones';
import { useInterruptionState } from '@/contexts/InterruptionContext';
import { paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { getAmbitionById } from '@/lib/ambitions/progress';
import { LIFE_CHAPTERS, earnedEducationCount, getAge, weeksInThisLife } from '@/lib/progress/lifeChapters';
import { chapterRewardFor } from '@/lib/progress/paidRewards';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';
import { countOf } from '@/utils/grammar';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentNumber, MomentStat } from '@/components/stage/MomentSheet';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';

/** Queue id prefix; one claim per moment. */
export const LIFE_MILESTONE_ID = 'milestone:life';

/** Which shipped object stands on the stage. */
export type LifeMilestoneArt = 'diploma' | 'briefcase' | 'safe' | 'crown' | 'bookStack';

export interface LifeMilestoneMoment {
  id: string;
  art: LifeMilestoneArt;
  kicker: string;
  title: string;
  accentLine?: string;
  number?: MomentNumber;
  stats: MomentStat[];
  motes: boolean;
}

const ART: Record<LifeMilestoneArt, { asset: ImageSourcePropType; masks?: readonly GlowMaskPart[]; label: string }> = {
  diploma: {
    asset: studioNightArt.diploma.base,
    masks: [{ part: 'seal', source: studioNightArt.diploma.masks.seal, active: true }],
    label: 'A diploma',
  },
  briefcase: {
    asset: studioNightArt.briefcase.base,
    masks: [{ part: 'clasp', source: studioNightArt.briefcase.masks.clasp, active: true }],
    label: 'A briefcase',
  },
  safe: {
    asset: studioNightArt.safe.base,
    masks: [{ part: 'vault', source: studioNightArt.safe.masks.vault, active: true }],
    label: 'A safe',
  },
  crown: {
    asset: studioNightArt.crown.base,
    masks: [{ part: 'gem', source: studioNightArt.crown.masks.gem, active: true }],
    label: 'A crown',
  },
  bookStack: { asset: studioNightArt.bookStack.base, label: 'A stack of books' },
};

function finite(n: unknown, fallback = 0): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function ageStat(state: GameState): MomentStat {
  return { label: 'Your age', value: String(Math.floor(finite(getAge(state)))) };
}

/**
 * Everything one sheet says, from the save as it stands now. Null when the
 * thing the milestone names is gone (a job already left, an unknown id), so a
 * stale moment shows nothing rather than an invented line.
 */
export function buildLifeMilestoneMoment(c: LifeMilestoneCandidate, state: GameState): LifeMilestoneMoment | null {
  switch (c.kind) {
    case 'graduation': {
      const edu = (state.educations ?? []).find((e) => !!e && e.id === c.refId);
      if (!edu) return null;
      const gpa = finite(edu.gpa, NaN);
      const degrees = earnedEducationCount(state);
      const stats: MomentStat[] = [];
      if (finite(edu.duration) > 0) stats.push({ label: 'Studied', value: countOf(edu.duration, 'week') });
      stats.push({ label: 'Degrees', value: String(degrees) });
      stats.push(ageStat(state));
      return {
        id: c.id,
        art: 'diploma',
        kicker: 'Graduated',
        title: edu.name || 'Your degree',
        accentLine: 'See the jobs it opens in Work.',
        number: Number.isFinite(gpa)
          ? { value: gpa, from: 0, format: (n: number) => n.toFixed(2), label: 'Final GPA' }
          : undefined,
        stats,
        motes: degrees === 1,
      };
    }
    case 'hired': {
      const career = (state.careers ?? []).find((k) => !!k && k.id === c.refId);
      if (!career || state.currentJob !== career.id) return null;
      const levels = Array.isArray(career.levels) ? career.levels : [];
      const level = Math.max(0, Math.min(finite(career.level), Math.max(0, levels.length - 1)));
      const pay = finite(paidWeeklySalaryForLevel(state, career, level));
      const stats: MomentStat[] = [];
      if (pay > 0) stats.push({ label: 'Per year', value: `${formatMoney(pay * WEEKS_PER_YEAR)}/yr` });
      if (levels.length > 0) stats.push({ label: 'Rank', value: `${level + 1} of ${levels.length}` });
      stats.push(ageStat(state));
      return {
        id: c.id,
        art: 'briefcase',
        kicker: 'Hired',
        title: levels[level]?.name || 'A new job',
        number: pay > 0 ? { value: pay, from: 0, format: formatMoney, label: 'Weekly pay', ticks: true } : undefined,
        stats,
        motes: false,
      };
    }
    case 'first-million': {
      const peak = Math.max(1_000_000, finite(state.lifetimeStatistics?.peakNetWorth));
      return {
        id: c.id,
        art: 'safe',
        kicker: 'First million',
        title: 'Your net worth passed $1M',
        number: { value: peak, from: 0, format: formatMoney, label: 'Net worth' },
        stats: [ageStat(state), { label: 'Weeks this life', value: String(Math.max(0, Math.floor(weeksInThisLife(state)))) }],
        motes: true,
      };
    }
    case 'ambition': {
      const ambition = getAmbitionById(c.refId);
      if (!ambition) return null;
      const money = finite(ambition.payoff?.money);
      const stats: MomentStat[] = [
        { label: 'Milestones', value: `${ambition.milestones.length} of ${ambition.milestones.length}` },
      ];
      if (finite(ambition.payoff?.gems) > 0) stats.push({ label: 'Gems', value: `+${ambition.payoff.gems}` });
      stats.push(ageStat(state));
      return {
        id: c.id,
        art: 'crown',
        kicker: 'Ambition fulfilled',
        title: ambition.name,
        accentLine: ambition.payoff?.badge,
        number: money > 0 ? { value: money, from: 0, format: formatMoney, label: 'Reward', ticks: true } : undefined,
        stats,
        motes: false,
      };
    }
    case 'chapter': {
      const index = LIFE_CHAPTERS.findIndex((ch) => ch.id === c.refId);
      const chapter = index >= 0 ? LIFE_CHAPTERS[index] : undefined;
      if (!chapter) return null;
      const money = chapterRewardFor(null, chapter).money;
      const next = LIFE_CHAPTERS[index + 1];
      const stats: MomentStat[] = [];
      if (next) stats.push({ label: 'Next', value: next.subtitle });
      stats.push(ageStat(state));
      return {
        id: c.id,
        art: 'bookStack',
        kicker: `${chapter.title} complete`,
        title: chapter.subtitle,
        number: money > 0 ? { value: money, from: 0, format: formatMoney, label: 'Reward', ticks: true } : undefined,
        stats,
        motes: false,
      };
    }
    default:
      return null;
  }
}

export interface LifeMilestonesProps {
  /** Another Modal is up or still dismissing (the wedding). Wait it out. */
  held?: boolean;
}

export default function LifeMilestones({ held = false }: LifeMilestonesProps = {}) {
  const { lifeKey, pending, dismiss } = useLifeMilestones();
  const getState = useGameStateGetter();
  // After a dismissal the Modal is still animating out: the next moment waits
  // `MODAL_HANDOFF_MS` before it presents (the BirthMilestone rule).
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return undefined;
    const t = setTimeout(() => setSettling(false), MODAL_HANDOFF_MS);
    return () => clearTimeout(t);
  }, [settling]);

  const pendingId = pending?.id ?? null;
  const built = useMemo(
    () => (pending ? buildLifeMilestoneMoment(pending, getState()) : null),
    // The moment is built once per pending id, from the state it landed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingId],
  );

  // A pending moment whose subject is gone cannot be shown: drop it.
  useEffect(() => {
    if (pending && !built) dismiss(pending.id);
  }, [pending, built, dismiss]);

  const waiting = held || settling;
  const wants = !!built && !waiting;
  // Keep the last sheet drawn while its Modal animates out.
  const last = useRef<LifeMilestoneMoment | null>(null);
  if (built) last.current = built;
  const moment = built ?? last.current;

  // The banner fold follows the GRANT, not the pending record: only once the
  // sheet holds the slot does it stand in for the week's banner. A sheet
  // deferred by the budget, held behind a wedding, or dropped before it ever
  // showed leaves the banner in place (P2-1).
  const { activeId } = useInterruptionState();
  const sheetId = built ? `${LIFE_MILESTONE_ID}:${built.id}` : null;
  const granted = wants && sheetId !== null && activeId === sheetId;
  const grantedMomentId = granted && built ? built.id : null;
  useEffect(() => {
    if (grantedMomentId) recordLifeMilestonePresented(lifeKey, grantedMomentId);
  }, [lifeKey, grantedMomentId]);

  const onClose = useCallback(() => {
    if (!moment) return;
    dismiss(moment.id);
    setSettling(true);
  }, [moment, dismiss]);

  if (!moment) return null;
  const art = ART[moment.art];

  return (
    <MilestoneSheet
      key={moment.id}
      id={`${LIFE_MILESTONE_ID}:${moment.id}`}
      visible={wants}
      onClose={onClose}
      tone="celebrate"
      asset={art.asset}
      masks={art.masks}
      assetLabel={art.label}
      kicker={moment.kicker}
      number={moment.number}
      title={moment.title}
      accentLine={moment.accentLine}
      stats={moment.stats.slice(0, 3)}
      cue="levelUp"
      motes={moment.motes}
      testID="life-milestone"
    />
  );
}
