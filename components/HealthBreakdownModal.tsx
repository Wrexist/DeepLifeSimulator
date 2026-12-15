import { uiPalette, accent } from '@/lib/config/theme';
import React, { useMemo } from 'react';
import { TrendingDown, Briefcase, GraduationCap, Utensils, AlertTriangle, Home } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';
import StatBreakdownModal from '@/components/ui/StatBreakdownModal';
import { formatVitalPoint, useHistorySeries } from '@/hooks/useHistorySeries';
import type { StatBreakdownSection } from '@/components/ui/StatBreakdownModal';
import { vitalBreakdownPicture } from '@/lib/economy/vitalWaterfall';

interface HealthBreakdownModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function HealthBreakdownModal({ visible, onClose }: HealthBreakdownModalProps) {
  // Juror P2-8: the recorded weekly health, under the waterfall.
  const healthHistory = useHistorySeries('health');
  const stats = useGameSelector((s) => s.stats, shallowEqual);
  const careers = useGameSelector((s) => s.careers);
  const currentJob = useGameSelector((s) => s.currentJob);
  const diseases = useGameSelector((s) => s.diseases);
  const realEstate = useGameSelector((s) => s.realEstate);
  const rental = useGameSelector((s) => s.rental, shallowEqual);
  // Natural decay and the job toll come from the ONE projection the tick's
  // formula is pinned to (`lib/economy/vitalDrift.ts`). This modal used to
  // restate the decay formula with no grace ramp, no prestige bonus and a
  // different net worth, and charged every career a flat -2 - so the number
  // here disagreed with the recap line and with what the tick applied.
  const drift = useGameSelector(
    (s) => {
      const d = projectWeeklyVitalDrift(s);
      const decay = d.causes.find((c) => c.id === 'decay');
      const job = d.causes.find((c) => c.id === 'job');
      const education = d.causes.find((c) => c.id === 'education');
      const diet = d.causes.find((c) => c.id === 'diet');
      return {
        decayHealth: decay?.health ?? 0,
        jobHealth: job?.health ?? 0,
        jobLabel: job?.label ?? '',
        educationHealth: education?.health ?? 0,
        educationLabel: education?.label ?? 'Studying',
        dietHealth: diet?.health ?? 0,
        dietLabel: diet?.label ?? 'Diet',
      };
    },
    shallowEqual,
  );

  const breakdown = useMemo(() => {
    // `id` is the row's place in the tick (VITAL_TICK_ORDER), for the waterfall.
    const drains: { id: string; label: string; value: number; icon: LucideIcon; color: string; description?: string }[] = [];
    const incomes: { id: string; label: string; value: number; icon: LucideIcon; color: string; description?: string }[] = [];

    if (drift.decayHealth < 0) {
      drains.push({
        id: 'decay',
        label: 'Natural Decay',
        value: drift.decayHealth,
        icon: TrendingDown,
        color: accent.danger,
        description: 'Health naturally decreases over time; wealth slows it, never speeds it',
      });
    }

    // The job's weekly toll, exactly as the tick charges it (some careers
    // lift health rather than drain it - a farmhand's +1).
    if (currentJob && drift.jobHealth !== 0) {
      const career = careers?.find(c => c.id === currentJob && c.accepted);
      if (career) {
        const label = `Career: ${career.levels?.[career.level]?.name || career.id}`;
        if (drift.jobHealth < 0) {
          drains.push({
            id: 'job',
            label,
            value: drift.jobHealth,
            icon: Briefcase,
            color: accent.danger,
            description: `Working costs ${Math.abs(drift.jobHealth)} health per week`,
          });
        } else {
          incomes.push({
            id: 'job',
            label,
            value: drift.jobHealth,
            icon: Briefcase,
            color: accent.success,
            description: `This work keeps you fit: +${drift.jobHealth} health per week`,
          });
        }
      }
    }

    // Studying, from the SAME capped formula the tick applies
    // (lib/education/educationStress via projectWeeklyVitalDrift). This used to
    // restate it without the caps and overstate 3+ courses (TAB-4).
    if (drift.educationHealth < 0) {
      drains.push({
        id: 'education',
        label: drift.educationLabel,
        value: drift.educationHealth,
        icon: GraduationCap,
        color: accent.warning,
        description: `Studying costs ${Math.abs(drift.educationHealth)} health per week`,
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
        description: 'Pending applications do not affect health until you start working',
      });
    }

    // Active diet plan, projected like the tick: a plan the player cannot
    // afford this week is skipped (no gain), so it is not listed (TAB-7).
    if (drift.dietHealth > 0) {
      incomes.push({
        id: 'diet',
        label: drift.dietLabel,
        value: drift.dietHealth,
        icon: Utensils,
        color: accent.success,
        description: `Active diet plan provides ${drift.dietHealth} health per week`,
      });
    }

    // Add disease effects to health drain
    if (diseases && diseases.length > 0) {
      const diseaseHealthEffects: Record<string, number> = {};

      diseases.forEach(disease => {
        if (disease.effects && typeof disease.effects.health === 'number') {
          const healthEffect = disease.effects.health;
          if (healthEffect < 0) {
            // Group diseases by name for display
            const diseaseName = disease.name || 'Unknown Disease';
            diseaseHealthEffects[diseaseName] = (diseaseHealthEffects[diseaseName] || 0) + healthEffect;
          }
        }
      });

      // Add each disease's health effect to drains
      Object.entries(diseaseHealthEffects).forEach(([diseaseName, healthEffect]) => {
        drains.push({
          id: `disease:${diseaseName}`,
          label: `Disease: ${diseaseName}`,
          value: healthEffect,
          icon: AlertTriangle,
          color: accent.danger,
          description: `Active disease reduces health by ${Math.abs(healthEffect)} per week`,
        });
      });
    }

    // Note: Real estate health boosts are applied once when moving in (not weekly)
    // Health traits from properties provide a one-time boost, unlike happiness/energy which are weekly

    // Housing, from the SAME function the weekly tick applies
    // (`computeHousingWellbeing`) - an owned home, a rental, or the penalty
    // for neither. The old owned-only `currentResidence` copy here is the
    // divergence __tests__/economy/rentalLadder.test.ts exists to prevent:
    // a modal that predicts a number the tick never delivers.
    const housing = computeHousingWellbeing({ realEstate, rental });
    if (housing.health > 0) {
      incomes.push({
        id: 'home',
        label: 'Your housing',
        value: housing.health,
        icon: Home,
        color: accent.success,
        description: `Your home adds ${housing.health} health per week`,
      });
    } else if (housing.health < 0) {
      drains.push({
        id: 'home',
        label: housing.homeless ? 'No place to live' : 'Your housing',
        value: housing.health,
        icon: Home,
        color: accent.danger,
        description: housing.homeless
          ? `Sleeping rough costs ${Math.abs(housing.health)} health per week - rent or buy a home`
          : `Your housing costs ${Math.abs(housing.health)} health per week`,
      });
    }

    // Calculate total drain and income
    const totalDrain = drains.reduce((sum, d) => sum + Math.abs(d.value), 0);
    const totalIncome = incomes.reduce((sum, i) => sum + i.value, 0);
    const netChange = totalIncome - totalDrain;

    // Calculate projected health after next week
    const currentHealth = stats?.health || 0;
    const projectedHealth = Math.max(0, Math.min(100, currentHealth + netChange));

    return {
      drains,
      incomes,
      totalDrain,
      totalIncome,
      netChange,
      currentHealth,
      projectedHealth,
    };
  }, [stats?.health, currentJob, careers, drift, realEstate, rental, diseases]);

  const sections: StatBreakdownSection[] = [];
  if (breakdown.incomes.length > 0) {
    sections.push({
      title: 'Health Income (Next Week)',
      kind: 'income',
      entries: breakdown.incomes.map((income) => ({
        label: income.label,
        valueText: `+${income.value}`,
        positive: true,
        icon: income.icon,
        color: income.color,
        description: income.description,
      })),
    });
  }
  if (breakdown.drains.length > 0) {
    sections.push({
      title: 'Health Drain (Next Week)',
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

  const shownChange = Math.round(breakdown.projectedHealth) - Math.round(breakdown.currentHealth);
  const uncappedNext = breakdown.currentHealth + breakdown.netChange;
  const capNote = uncappedNext > 100 ? ' (at max)' : uncappedNext < 0 ? ' (at 0)' : '';
  // Green/'+' for a rise or a hold; a loss the floor swallowed stays red.
  const changeUp = shownChange > 0 || (shownChange === 0 && breakdown.netChange >= 0);
  // Help text names only what is on screen (VIS-11): the career sentence
  // points at a Career line, and the formula needs both sections.
  const hasCareerLine = [...breakdown.incomes, ...breakdown.drains].some((e) => e.label.startsWith('Career:'));
  const showsFormula = breakdown.incomes.length > 0 && breakdown.drains.length > 0;
  // IM4-01: the same rows and the same projection, as a picture and a sentence.
  const picture = vitalBreakdownPicture(
    [...breakdown.incomes, ...breakdown.drains],
    breakdown.currentHealth,
    breakdown.projectedHealth,
  );

  return (
    <StatBreakdownModal
      visible={visible}
      onClose={onClose}
      title="Health Breakdown"
      hero={{
        label: 'Current Health',
        valueText: `${Math.round(breakdown.currentHealth)} / 100`,
        subLines: [{ text: `Projected Next Week: ${Math.round(breakdown.projectedHealth)} / 100` }],
        // The hero's change is what the two numbers beside it differ by, as a
        // whole number like every row (VIS-10). It printed the UNCAPPED sum -
        // "+35.0" under "Projected Next Week: 100 / 100".
        netChange: {
          text: `${changeUp ? '+' : ''}${shownChange} Health${capNote}`,
          positive: changeUp,
        },
      }}
      reason={picture.reason}
      waterfall={{ title: 'Next week, step by step', model: picture.model }}
      history={{
        title: 'Past weeks',
        points: healthHistory.points,
        label: 'Health',
        lifeStartWeek: healthHistory.lifeStartWeek,
        format: formatVitalPoint,
      }}
      sections={sections}
      summaryId="breakdown-how-health"
      summary={{
        title: 'How health works',
        text: (
          <>
            {'\u2022'} Health naturally decreases over time; wealth slows it down{'\n'}
            {hasCareerLine ? '\u2022 Each job has its own weekly toll - see the Career line above\n' : ''}
            {'\u2022'} Studying multiple educations simultaneously increases health drain{'\n'}
            {'\u2022'} Paused educations don't affect health{'\n'}
            {'\u2022'} Use health activities, food, and medical services to restore health
            {showsFormula ? '\n\nNet Change = Income - Drain' : ''}
          </>
        ),
      }}
    />
  );
}
