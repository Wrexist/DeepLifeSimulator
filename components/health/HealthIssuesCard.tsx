import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale, scale } from '@/utils/scaling';
import { uiPalette, accent, colors, withAlpha } from '@/lib/config/theme';
/**
 * Health issues - every active problem and how to fix it, in one card ON the
 * Health screen.
 *
 * This block used to live inside IdentityCard on Home ("how healthy am I?"
 * was answered on four surfaces - the audit's duplication finding). The HUD's
 * health ring and disease badge stay the at-a-glance answer; the full list
 * with treatment guidance belongs where the treatments are.
 *
 * Self-nulls when there is nothing wrong: on the Health screen an "all clear"
 * line would just push the activities down.
 */
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Lock } from 'lucide-react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { diseaseWeeksLine } from '@/lib/health/healthPresentation';

import { tier1Title, tier4, vitalState } from '@/lib/config/hierarchy';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { cheapestRoomLine, weeksToRecover } from '@/lib/goals/vitalAlerts';


interface HealthIssue {
  id: string;
  title: string;
  fix: string;
  level: 'critical' | 'warning' | 'info';
  /** "3 weeks left untreated" / "Clears in about 2 weeks". */
  weeks?: string | null;
}

/** The ONE treatment the lead card offers (S2 L1). The handler is the activity's own. */
export interface LeadTreatment {
  /** The activity's name ("Hospital Stay"). */
  name: string;
  /** "$2,000" / "Free". */
  priceLabel: string;
  onPress: () => void;
  /** Out of reach (money / energy): the button is disabled and the reason shown. */
  disabled?: boolean;
  lockReason?: string;
}

/**
 * `lead`: the card is the Health screen's dominant element (the player is
 * sick or critical). Stage 6 (S2 L1): it is then the screen's tier-1
 * `DepthCard e2 state="danger"` above everything, naming each illness with the
 * weeks left, and carrying the best treatment as the screen's one primary
 * Button (the activity's own handler, passed in by the screen). In its normal
 * place under the stage it stays tier 2.
 */
export default function HealthIssuesCard({ lead = false, treatment }: { lead?: boolean; treatment?: LeadTreatment | null }) {
  const diseases = useGameSelector((s) => s.diseases);
  const stats = useGameSelector((s) => s.stats, shallowEqual);
  const restUsed = useGameSelector((s) => s.settings?.quickActionWeeks?.rest === s.weeksLived);
  const healthZeroWeeks = useGameSelector((s) => s.healthZeroWeeks);
  const happinessZeroWeeks = useGameSelector((s) => s.happinessZeroWeeks);
  const homeless = useGameSelector((s) => computeHousingWellbeing(s).homeless);

  const healthIssues = useMemo(() => {
    const issues: HealthIssue[] = [];

    (diseases || []).forEach((d, i) => {
      if (!d || !d.name) return;
      const hasDeathCountdown = 'weeksUntilDeath' in d && typeof (d as { weeksUntilDeath?: unknown }).weeksUntilDeath === 'number';
      const level: HealthIssue['level'] =
        hasDeathCountdown || d.severity === 'critical'
          ? 'critical'
          : d.severity === 'serious'
            ? 'warning'
            : 'info';
      const sevLabel = d.severity ? d.severity.charAt(0).toUpperCase() + d.severity.slice(1) : 'Mild';
      // The card sits on the Health screen now, so the fix points at the
      // activities below it rather than navigating the player here.
      const fix = !d.curable
        ? d.treatmentRequired
          ? 'A doctor or hospital can manage symptoms; this condition cannot be cured.'
          : 'This condition cannot be cured. Use recovery activities to support your vitals.'
        : d.severity === 'critical'
          ? 'Experimental Treatment is required to cure this condition.'
          : (d.treatmentRequired || hasDeathCountdown)
            ? 'A doctor may cure it; a hospital cures non-critical, curable illnesses.'
            : 'This can pass naturally, or you can seek treatment below.';
      issues.push({ id: `disease-${d.id}-${i}`, title: `${d.name} · ${sevLabel}`, fix, level, weeks: diseaseWeeksLine(d) });
    });

    // Bands from the one vital-state ladder (lib/config/hierarchy.ts). The
    // zero-week countdown is gameplay and stays exact - `weeksToRecover` is the
    // one copy of that arithmetic, shared with Home's lead tip (PLAY-1); 'low'
    // is the shared LOW_VITAL band, so this card, the HUD and the tips agree.
    const roomLine = (stat: 'health' | 'happiness') => (homeless ? ` ${cheapestRoomLine(stat)}` : '');
    const health = stats?.health ?? 100;
    if (health <= 0) {
      const weeksLeft = weeksToRecover(healthZeroWeeks);
      issues.push({
        id: 'health-zero',
        title: `Health critical - ${weeksLeft} week${weeksLeft !== 1 ? 's' : ''} to recover`,
        fix: `Use free Walk in Park or Meditation to raise health if you have energy. Rest restores energy, not health.${roomLine('health')}`,
        level: 'critical',
      });
    } else if (vitalState(health).level !== 'fair' && vitalState(health).level !== 'good') {
      issues.push({
        id: 'health-low',
        title: `${vitalState(health).word} health`,
        fix: 'Walk in Park and Meditation raise health for free; both need energy.',
        level: vitalState(health).level === 'critical' ? 'critical' : 'warning',
      });
    }

    const happiness = stats?.happiness ?? 100;
    if (happiness <= 0) {
      const weeksLeft = weeksToRecover(happinessZeroWeeks);
      issues.push({
        id: 'happiness-zero',
        title: `Happiness critical - ${weeksLeft} week${weeksLeft !== 1 ? 's' : ''} to recover`,
        fix: `Meditation and Walk in Park raise happiness for free; both need energy.${roomLine('happiness')}`,
        level: 'critical',
      });
    } else if (vitalState(happiness).level !== 'fair' && vitalState(happiness).level !== 'good') {
      issues.push({
        id: 'happiness-low',
        title: `${vitalState(happiness).word} happiness`,
        fix: 'Meditation and Walk in Park raise happiness for free; both need energy.',
        level: vitalState(happiness).level === 'critical' ? 'critical' : 'warning',
      });
    }

    const energy = stats?.energy ?? 100;
    if (vitalState(energy).level !== 'fair' && vitalState(energy).level !== 'good') {
      issues.push({
        id: 'energy-low',
        title: `${vitalState(energy).word} energy`,
        fix: restUsed
          ? 'Rest is used for this week. It becomes available after Next week; check food in Market for energy now.'
          : 'Hold the blue Energy ring above, then choose Rest: free, +14 energy and -5 happiness, once per week.',
        level: vitalState(energy).level === 'critical' ? 'critical' : 'warning',
      });
    }

    return issues;
  }, [diseases, healthZeroWeeks, happinessZeroWeeks, homeless, restUsed, stats?.health, stats?.happiness, stats?.energy]);

  if (healthIssues.length === 0) return null;

  const rows = healthIssues.map(issue => {
    // State colours only (danger / warning) - never a stat's identity hue,
    // which used to make a low-happiness row amber for two reasons at once.
    const color = issue.level === 'critical' ? accent.danger : accent.warning;
    return (
      <View key={issue.id} style={styles.row}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={styles.rowText}>
          <Text style={styles.issueTitle}>{issue.title}</Text>
          {issue.weeks ? (
            <Text style={styles.issueWeeks} testID={`health-issue-weeks-${issue.id}`}>{issue.weeks}</Text>
          ) : null}
          <Text style={styles.issueFix}>{issue.fix}</Text>
        </View>
      </View>
    );
  });

  if (lead) {
    return (
      <DepthCard level="e2" state="danger" testID="health-issues-lead" style={styles.leadCard}>
        <View style={styles.header}>
          <AlertTriangle size={scale(22)} color={accent.danger} />
          <Text style={[styles.title, styles.titleLead]} maxFontSizeMultiplier={1.3}>
            {`Treat this first (${healthIssues.length})`}
          </Text>
        </View>
        {rows}
        {treatment ? (
          <View style={styles.treatment}>
            <Button
              testID="health-issues-treatment"
              label={`${treatment.name} · ${treatment.priceLabel}`}
              onPress={treatment.onPress}
              disabled={treatment.disabled}
              fullWidth
              accessibilityLabel={`${treatment.name}, ${treatment.priceLabel}`}
            />
            {treatment.disabled && treatment.lockReason ? (
              <View style={styles.lockRow}>
                <Lock size={scale(12)} color={colors.dark.textSecondary} accessible={false} />
                <Text style={styles.lockText}>{treatment.lockReason}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </DepthCard>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AlertTriangle size={scale(18)} color={accent.danger} />
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {`Health Issues (${healthIssues.length})`}
        </Text>
      </View>
      {rows}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: layoutSpace.compact,
    borderRadius: layoutRadius.xl,
    padding: layoutSpace.compact,
    backgroundColor: uiPalette.surface,
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.danger, 0.35),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.sm,
    marginBottom: layoutSpace.sm,
  },
  title: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.paper,
    flex: 1,
  },
  titleLead: {
    ...tier1Title,
  },
  leadCard: {
    marginBottom: layoutSpace.compact,
  },
  treatment: {
    gap: layoutSpace.xs,
    marginTop: layoutSpace.xs,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
  },
  lockText: {
    ...tier4,
    color: colors.dark.textSecondary,
  },
  issueWeeks: {
    ...tier4,
    color: colors.dark.text,
    marginTop: layoutSpace.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: layoutSpace.sm,
  },
  dot: {
    width: scale(8),
    height: scale(8),
    borderRadius: layoutRadius.sm,
    marginTop: layoutSpace.xs,
    marginRight: layoutSpace.sm,
  },
  rowText: {
    flex: 1,
  },
  issueTitle: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.lightSurface,
  },
  issueFix: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
    marginTop: layoutSpace.xs,
  },
});
