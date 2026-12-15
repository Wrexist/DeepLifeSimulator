import { uiPalette, accent } from '@/lib/config/theme';
import React, { useMemo } from 'react';
import { TrendingDown, Briefcase, GraduationCap, Utensils, Home, Users } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { closeCircle, closeCircleHappiness, CLOSE_BOND_HAPPINESS_CAP } from '@/lib/social/closeness';
import { projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';
import { projectWeeklyHappiness } from '@/lib/economy/happinessProjection';
import { HAPPINESS_FULL_VALUE_BELOW } from '@/lib/economy/happinessGain';
import StatBreakdownModal from '@/components/ui/StatBreakdownModal';
import { formatVitalPoint, useHistorySeries } from '@/hooks/useHistorySeries';
import type { StatBreakdownSection } from '@/components/ui/StatBreakdownModal';
import { signedCount } from '@/utils/signedAmount';
import { vitalBreakdownPicture } from '@/lib/economy/vitalWaterfall';

interface HappinessBreakdownModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function HappinessBreakdownModal({ visible, onClose }: HappinessBreakdownModalProps) {
  // Juror P2-8: the recorded weekly happiness, under the waterfall.
  const happinessHistory = useHistorySeries('happiness');
  const { gameState } = useGame();
  const { stats, careers, currentJob } = gameState;

  const breakdown = useMemo(() => {
    // `id` is the row's place in the tick (VITAL_TICK_ORDER), for the waterfall.
    const drains: { id: string; label: string; value: number; icon: LucideIcon; color: string; description?: string }[] = [];
    const incomes: { id: string; label: string; value: number; icon: LucideIcon; color: string; description?: string }[] = [];

    // Natural decay and the job toll come from the ONE projection the tick's
    // formula is pinned to (`lib/economy/vitalDrift.ts`). This modal used to
    // restate the decay formula with no grace ramp, no prestige bonus and a
    // different net worth, and charged every career a flat -3 - so the number
    // here disagreed with the recap line and with what the tick applied.
    const drift = projectWeeklyVitalDrift(gameState);
    const decayCause = drift.causes.find((c) => c.id === 'decay');
    const jobCause = drift.causes.find((c) => c.id === 'job');
    const educationCause = drift.causes.find((c) => c.id === 'education');
    const dietCause = drift.causes.find((c) => c.id === 'diet');

    if (decayCause && decayCause.happiness < 0) {
      drains.push({
        id: 'decay',
        label: 'Natural Decay',
        value: decayCause.happiness,
        icon: TrendingDown,
        color: accent.danger,
        description: 'Happiness naturally decreases over time; wealth slows it, never speeds it',
      });
    }

    // The job's weekly toll, exactly as the tick charges it (a busker's week
    // is +4 - the one entry job whose work is itself a lift).
    if (currentJob && jobCause && jobCause.happiness !== 0) {
      const career = careers?.find(c => c.id === currentJob && c.accepted);
      if (career) {
        const label = `Career: ${career.levels?.[career.level]?.name || career.id}`;
        if (jobCause.happiness < 0) {
          drains.push({
            id: 'job',
            label,
            value: jobCause.happiness,
            icon: Briefcase,
            color: accent.danger,
            description: `Working costs ${Math.abs(jobCause.happiness)} happiness per week`,
          });
        } else {
          incomes.push({
            id: 'job',
            label,
            value: jobCause.happiness,
            icon: Briefcase,
            color: accent.success,
            description: `You enjoy the work: +${jobCause.happiness} happiness per week`,
          });
        }
      }
    }

    // Studying, from the SAME capped formula the tick applies
    // (lib/education/educationStress via projectWeeklyVitalDrift). This used to
    // restate it without the caps and overstate 3+ courses (TAB-4).
    if ((educationCause?.happiness ?? 0) < 0) {
      drains.push({
        id: 'education',
        label: educationCause?.label ?? 'Studying',
        value: (educationCause?.happiness ?? 0),
        icon: GraduationCap,
        color: accent.warning,
        description: `Studying costs ${Math.abs((educationCause?.happiness ?? 0))} happiness per week`,
      });
    }

    // Show pending applications
    const pendingApplication = careers?.find(c => c && c.applied && !c.accepted);
    if (pendingApplication && !currentJob) {
      drains.push({
        id: 'pending',
        label: `Pending Application: ${pendingApplication.levels?.[0]?.name || pendingApplication.id}`,
        value: 0,
        icon: Briefcase,
        color: uiPalette.muted,
        description: 'Pending applications do not affect happiness until you start working',
      });
    }

    // Active diet plan, projected like the tick: a plan the player cannot
    // afford this week is skipped (no gain), so it is not listed (TAB-7).
    if ((dietCause?.happiness ?? 0) > 0) {
      incomes.push({
        id: 'diet',
        label: dietCause?.label ?? 'Diet',
        value: (dietCause?.happiness ?? 0),
        icon: Utensils,
        color: accent.success,
        description: `Active diet plan provides ${(dietCause?.happiness ?? 0)} happiness per week`,
      });
    }

    // Housing, from the SAME function the weekly tick applies
    // (`computeHousingWellbeing`) - an owned home, a rental, or the penalty
    // for neither. The old owned-only `currentResidence` copy here is the
    // divergence __tests__/economy/rentalLadder.test.ts exists to prevent:
    // a modal that predicts a number the tick never delivers.
    const housing = computeHousingWellbeing({ realEstate: gameState.realEstate, rental: gameState.rental });
    if (housing.happiness > 0) {
      incomes.push({
        id: 'home',
        label: 'Your housing',
        value: housing.happiness,
        icon: Home,
        color: accent.success,
        description: `Your home adds ${housing.happiness} happiness per week`,
      });
    } else if (housing.happiness < 0) {
      drains.push({
        id: 'home',
        label: housing.homeless ? 'No place to live' : 'Your housing',
        value: housing.happiness,
        icon: Home,
        color: accent.danger,
        description: housing.homeless
          ? `Sleeping rough costs ${Math.abs(housing.happiness)} happiness per week - rent or buy a home`
          : `Your housing costs ${Math.abs(housing.happiness)} happiness per week`,
      });
    }

    /**
     * The people you are close to.
     *
     * Read from `closeCircleHappiness` - the SAME function the tick applies
     * (`applyRelationshipHealth` -> the relationships pass) - because the rule
     * this modal already follows for decay and the job toll is that the number
     * on screen is produced by the code that charges it, never restated
     * (CLAUDE.md 4.3).
     *
     * Shown at ZERO too, unlike the other lines, and that is deliberate: a
     * player with three acquaintances at bond 50 needs to be told what the
     * missing line is worth and what it would take, or "friendship does
     * nothing" stays true in their head after it stopped being true in the
     * code.
     */
    const circle = closeCircle(gameState);
    const circleHappiness = closeCircleHappiness(gameState);
    if (circleHappiness > 0) {
      incomes.push({
        id: 'bonds',
        label: circle.length === 1 ? `${circle[0].name}` : `${circle.length} close relationships`,
        value: circleHappiness,
        icon: Users,
        color: accent.success,
        description:
          circle.length >= CLOSE_BOND_HAPPINESS_CAP
            ? `The people you are closest to add ${circleHappiness} happiness per week - the most a circle can give`
            : `Adds ${circleHappiness} per week, up to ${CLOSE_BOND_HAPPINESS_CAP} with ${CLOSE_BOND_HAPPINESS_CAP} close relationships`,
      });
    } else {
      incomes.push({
        id: 'bonds',
        label: 'Nobody close yet',
        value: 0,
        icon: Users,
        color: uiPalette.muted,
        description: `A relationship at 60+ adds 1 happiness per week, up to ${CLOSE_BOND_HAPPINESS_CAP} - and is who turns up when things go wrong`,
      });
    }

    // Calculate total drain and income
    const totalDrain = drains.reduce((sum, d) => sum + Math.abs(d.value), 0);
    const totalIncome = incomes.reduce((sum, i) => sum + i.value, 0);
    const netChange = totalIncome - totalDrain;

    // Projected the way the tick applies it (HOME-3): decay first at full
    // strength, then every other row as one net move that the happiness taper
    // shrinks when it is a gain. Adding the raw rows promised more than the
    // tick delivers above 55.
    const currentHappiness = stats?.happiness || 0;
    const decayValue = decayCause && decayCause.happiness < 0 ? decayCause.happiness : 0;
    const projectedHappiness = projectWeeklyHappiness(currentHappiness, decayValue, netChange - decayValue);
    const gainsTapered = netChange - decayValue > 0 && currentHappiness + decayValue > HAPPINESS_FULL_VALUE_BELOW;

    return {
      drains,
      incomes,
      totalDrain,
      totalIncome,
      netChange,
      currentHappiness,
      projectedHappiness,
      gainsTapered,
    };
    // `realEstate`/`rental` are listed because the housing line above reads
    // them (via computeHousingWellbeing). Without them this memo kept the
    // pre-tenancy numbers after the player rented - a modal advertising a
    // weekly effect different from the one the tick applies, which is the
    // exact class of divergence the shared helper was adopted to close.
  }, [stats?.happiness, currentJob, careers, gameState]);

  const sections: StatBreakdownSection[] = [];
  if (breakdown.incomes.length > 0) {
    sections.push({
      title: 'Happiness Income (Next Week)',
      kind: 'income',
      entries: breakdown.incomes.map((income) => {
        // VIS2-26: "Nobody close yet" is a 0 row; it printed a green "+0".
        // Zero has no direction: bare "0" in the neutral colour.
        const signed = signedCount(income.value, 'in');
        return {
          label: income.label,
          valueText: signed.text,
          positive: signed.isZero ? undefined : true,
          icon: income.icon,
          color: income.color,
          description: income.description,
        };
      }),
    });
  }
  if (breakdown.drains.length > 0) {
    sections.push({
      title: 'Happiness Drain (Next Week)',
      kind: 'drain',
      entries: breakdown.drains.map((drain) => ({
        label: drain.label,
        valueText: `${drain.value}`,
        positive: false,
        icon: drain.icon,
        color: drain.color,
        description: drain.description,
      })),
    });
  }

  const shownChange = Math.round(breakdown.projectedHappiness) - Math.round(breakdown.currentHappiness);
  const capNote = breakdown.projectedHappiness >= 100 && breakdown.netChange > 0
    ? ' (at max)'
    : breakdown.projectedHappiness <= 0 && breakdown.netChange < 0 ? ' (at 0)' : '';
  // Green/'+' for a rise or a hold; a loss the floor swallowed stays red.
  const changeUp = shownChange > 0 || (shownChange === 0 && breakdown.netChange >= 0);
  // Help text names only what is on screen (VIS-11): the career sentence
  // points at a Career line, and the formula needs both sections.
  const hasCareerLine = [...breakdown.incomes, ...breakdown.drains].some((e) => e.label.startsWith('Career:'));
  const showsFormula = breakdown.incomes.length > 0 && breakdown.drains.length > 0;
  // IM4-01: the same rows and the same projection (decay first, the taper on
  // the net gain), as a picture and a sentence. The taper is its own step.
  const picture = vitalBreakdownPicture(
    [...breakdown.incomes, ...breakdown.drains],
    breakdown.currentHappiness,
    breakdown.projectedHappiness,
    'Gains count for less when happy',
  );

  return (
    <StatBreakdownModal
      visible={visible}
      onClose={onClose}
      title="Happiness Breakdown"
      hero={{
        label: 'Current Happiness',
        valueText: `${Math.round(breakdown.currentHappiness)} / 100`,
        subLines: [
          { text: `Projected Next Week: ${Math.round(breakdown.projectedHappiness)} / 100` },
          // The rows are face value; say why the projection is lower.
          ...(breakdown.gainsTapered ? [{ text: 'Gains count for less the happier you are' }] : []),
        ],
        // The hero's change is what the two numbers beside it differ by, as a
        // whole number like every row (VIS-10). It printed the UNCAPPED sum -
        // "+35.0" under "Projected Next Week: 100 / 100".
        netChange: {
          text: `${changeUp ? '+' : ''}${shownChange} Happiness${capNote}`,
          positive: changeUp,
        },
      }}
      reason={picture.reason}
      waterfall={{ title: 'Next week, step by step', model: picture.model }}
      history={{
        title: 'Past weeks',
        points: happinessHistory.points,
        label: 'Happiness',
        lifeStartWeek: happinessHistory.lifeStartWeek,
        format: formatVitalPoint,
      }}
      sections={sections}
      summaryId="breakdown-how-happiness"
      summary={{
        title: 'How happiness works',
        text: (
          <>
            {'\u2022'} Happiness naturally decreases over time; wealth slows it down{'\n'}
            {hasCareerLine ? '\u2022 Each job has its own weekly toll - see the Career line above\n' : ''}
            {'\u2022'} Studying multiple educations simultaneously increases happiness drain{'\n'}
            {'\u2022'} Paused educations don't affect happiness{'\n'}
            {'\u2022'} Use health activities and hobbies to restore happiness
            {'\n\u2022'} Gains count for less the happier you are; losses count in full
            {showsFormula ? '\n\nNet Change = Income - Drain, before that taper' : ''}
          </>
        ),
      }}
    />
  );
}
