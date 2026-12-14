import { uiPalette, typography, accent, withAlpha, colors } from '@/lib/config/theme';
/**
 * ElderCard - the late-game "Retirement / Elder" surface on the home feed.
 *
 * Appears once the player can retire (age ≥ 65, or age ≥ 45 with FIRE net worth),
 * is already elderly, or has retired. It hosts three things, all driven by the
 * pure lib/retirement module:
 *   • the Retire action (with a live pension projection) - before retiring,
 *   • the pension readout - after retiring,
 *   • age-gated elder activities (memoir, mentoring, grandchildren, bucket-list,
 *     volunteering, reconnecting) with cost/cooldown, and
 *   • a legacy-planning summary (net worth, estate to heirs, achievements, family)
 *     that previews the same numbers the death/legacy flow shows.
 *
 * Before any of that is available it shows a one-line "what is next and
 * when": the age retirement opens at, how far away it is, and the
 * financial-independence route. It used to render nothing until the player
 * could retire, so the whole late-game arc was invisible until the day it
 * opened (lessons.md 2026-10-11: a gate between two states must not render
 * as nothing).
 *
 * Reuse-not-rebuild: money moves only through the canonical helpers inside the
 * pure reducers; nothing here mints money or touches a mirrored bank account.
 * Safe on every save.
 */
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Armchair, Landmark, Trophy, Users, Clock, Sparkles } from 'lucide-react-native';
import { useGameSelector, useSetGameState, useGameStateGetter, deepEqual } from '@/contexts/game/useGameSelector';
import { Card } from '@/components/ui/Card';
import { RowGlyph, rowGlyph, ELDER_ACTIVITY_GLYPH, ROW_GLYPH_FALLBACK } from '@/components/ui/rowGlyphs';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { useToast } from '@/contexts/ToastContext';
import { formatMoney } from '@/utils/moneyFormatting';
import { fontScale, scale, responsiveBorderRadius } from '@/utils/scaling';
import type { GameState } from '@/contexts/game/types';
import {
  RETIREMENT_AGE,
  EARLY_RETIRE_MIN_AGE,
  getAge,
  isElder,
  isRetired as isRetiredFn,
  getRetirementEligibility,
  computePension,
  getRetirementIncomeWeekly,
  retirePlayer,
  getElderActivityStatuses,
  applyElderActivity,
  getElderLegacySummary,
  type ElderActivityRejectReason,
} from '@/lib/retirement';
import { cue } from '@/utils/cue';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';

/**
 * What the retirement moment shows (Immersive 2 Stage C, IM3-14), read from
 * the life's own records at the moment it retired: the pension `retirePlayer`
 * granted, the age, the years in paid work (career history weeks) and the
 * last title the tick stamped (v42 `title`). Pure.
 */
export function retirementMomentView(state: GameState, pensionWeekly: number) {
  const history = state.lifetimeStatistics?.careerHistory ?? [];
  const weeks = history.reduce((sum, h) => sum + (Number.isFinite(h?.weeks) ? Math.max(0, h.weeks) : 0), 0);
  const titled = [...history].reverse().find((h) => typeof h?.title === 'string' && h.title.trim().length > 0);
  return {
    pensionWeekly: Number.isFinite(pensionWeekly) ? Math.max(0, pensionWeekly) : 0,
    age: getAge(state),
    yearsWorked: Math.floor(weeks / WEEKS_PER_YEAR),
    lastTitle: titled?.title?.trim() ?? null,
  };
}

const rejectMessage = (reason: ElderActivityRejectReason | undefined, weeksLeft: number): string => {
  switch (reason) {
    case 'cooldown':
      return `Come back in ${Math.max(1, Math.ceil(weeksLeft))} week${weeksLeft > 1 ? 's' : ''}.`;
    case 'insufficient-money':
      return "You can't afford that right now.";
    case 'requires-children':
      return 'You need grandchildren for that.';
    case 'not-elder':
      return `Available from age ${RETIREMENT_AGE}.`;
    default:
      return 'Not available right now.';
  }
};

/** What the card shows for a retired / elder / retirable life, or null. */
function elderView(state: GameState | null | undefined) {
  if (!state) return null;
  const retired = isRetiredFn(state);
  const elder = isElder(state);
  const eligibility = getRetirementEligibility(state);
  const show = retired || elder || eligibility.canRetire;
  if (!show) return null;
  return {
    retired,
    elder,
    eligibility,
    age: getAge(state),
    projectedPension: computePension(state).weekly,
    pensionWeekly: getRetirementIncomeWeekly(state),
    retiredAtAge: state.retiredAtAge,
    // Show activities for anyone RETIRED (FIRE path retires at 45) or elder -
    // not just 65+, which used to leave early retirees with empty years.
    activities: retired || elder ? getElderActivityStatuses(state) : [],
    legacy: getElderLegacySummary(state),
  };
}

/** Not yet retirable: what opens, and when. */
function upcomingView(state: GameState | null | undefined) {
  if (!state) return null;
  const eligibility = getRetirementEligibility(state);
  if (eligibility.reason === 'already-retired') return null;
  const age = Math.floor(getAge(state));
  return {
    age,
    yearsToRetirement: Math.max(1, RETIREMENT_AGE - age),
    fireNumber: eligibility.fireNumber,
    netWorth: eligibility.netWorth,
  };
}

function ElderCard() {
  // Retirement predicates read many state fields, so the view is derived from
  // the whole snapshot INSIDE the selector and compared by value (swarm 3
  // PERF-1): the card re-renders when what it shows changes, not on every
  // commit. Handlers read the live state through the getter.
  const getState = useGameStateGetter();
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const { showSuccess, showWarning } = useToast();
  // IM3-14: retiring is a moment, not a toast. Kept after Done so the sheet
  // paints it through its exit.
  const [retiredMoment, setRetiredMoment] = React.useState<ReturnType<typeof retirementMomentView> | null>(null);
  const [retiredOpen, setRetiredOpen] = React.useState(false);

  const { view, upcoming } = useGameSelector((state) => {
    const shown = elderView(state);
    return { view: shown, upcoming: shown ? null : upcomingView(state) };
  }, deepEqual);

  if (!view) {
    if (!upcoming) return null;
    const fireLine = upcoming.fireNumber > 0
      ? upcoming.age < EARLY_RETIRE_MIN_AGE
        ? `Or from ${EARLY_RETIRE_MIN_AGE}, once your net worth reaches ${formatMoney(upcoming.fireNumber)}.`
        : `Or now, once your net worth reaches ${formatMoney(upcoming.fireNumber)} - you are at ${formatMoney(upcoming.netWorth)}.`
      : `Or from ${EARLY_RETIRE_MIN_AGE}, once you are financially independent.`;
    return (
      <Card>
        <View style={styles.header}>
          <View style={styles.iconBubble}>
            <Armchair size={scale(18)} color="#FACC15" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Clock size={scale(12)} color="#FACC15" />
              <Text style={styles.kicker}>Elder chapter</Text>
            </View>
            <Text style={styles.title}>Retirement</Text>
            <Text style={styles.sub}>
              {`Opens at ${RETIREMENT_AGE} - in ${upcoming.yearsToRetirement} year${upcoming.yearsToRetirement === 1 ? '' : 's'}.`}
            </Text>
            <Text style={styles.sub}>{fireLine}</Text>
          </View>
        </View>
      </Card>
    );
  }

  const doRetire = () => {
    // Decide success from the render snapshot (pure retirePlayer) rather than a
    // flag mutated inside the async state updater - React does not guarantee the
    // updater runs synchronously, so the flag could stay false on a successful
    // retire and skip the toast + immediate save.
    const preview = retirePlayer(getState());
    setGameState((prev) => {
      const res = retirePlayer(prev);
      return res.ok ? res.state : prev;
    });
    if (preview.ok) {
      // The sheet's `levelUp` cue at its land replaces the old `success` cue
      // and toast: one event, one cue.
      setRetiredMoment(retirementMomentView(preview.state, preview.pensionWeekly));
      setRetiredOpen(true);
      void saveGame?.(false);
    }
  };

  const retirementSheet = retiredMoment ? (
    <MilestoneSheet
      id="retired"
      visible={retiredOpen}
      interrupt={false}
      onClose={() => setRetiredOpen(false)}
      tone="celebrate"
      cue="levelUp"
      asset={studioNightArt.hourglass.base}
      kicker="Retired"
      number={{ value: retiredMoment.pensionWeekly, from: 0, format: (n) => `${formatMoney(n)}/wk`, label: 'Pension' }}
      title="Time for the chapter you earned"
      accentLine={retiredMoment.lastTitle ? `Last role: ${retiredMoment.lastTitle}.` : undefined}
      stats={[
        { label: 'Retired at', value: String(retiredMoment.age) },
        { label: 'Years worked', value: String(retiredMoment.yearsWorked) },
      ]}
      testID="retired-moment"
    />
  ) : null;

  const doActivity = (id: string) => {
    const status = view.activities.find((s) => s.activity.id === id);
    if (status && !status.available) {
      showWarning(rejectMessage(status.reason, status.cooldownWeeksLeft));
      return;
    }
    cue('tick');
    // Decide success + toast from the render snapshot (pure applyElderActivity),
    // not a flag mutated inside the async state updater (which React may defer,
    // leaving `ok` false on a successful activity - a false "Not available" warning
    // on an action that already charged + applied). Mirrors AmbitionCard.
    const preview = applyElderActivity(getState(), id);
    setGameState((prev) => {
      const res = applyElderActivity(prev, id);
      return res.ok ? res.state : prev;
    });
    if (preview.ok) {
      showSuccess((preview.activity && preview.activity.toast) || 'Done.');
      void saveGame?.(false);
    } else {
      showWarning('Not available right now.');
    }
  };

  const { legacy } = view;

  return (
    <>
    <Card>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.iconBubble}>
          <Armchair size={scale(18)} color="#FACC15" />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Sparkles size={scale(12)} color="#FACC15" />
            <Text style={styles.kicker}>Elder chapter</Text>
          </View>
          <Text style={styles.title}>Retirement</Text>
          <Text style={styles.sub}>
            {view.retired
              ? `Retired at ${view.retiredAtAge ?? view.age} · now ${view.age}`
              : `Age ${view.age} · ${view.eligibility.viaFinancialIndependence ? 'Financially independent' : 'Eligible to retire'}`}
          </Text>
        </View>
      </View>

      {/* Retire CTA (before retirement) */}
      {!view.retired && view.eligibility.canRetire ? (
        <>
          <View style={styles.pensionRow}>
            <Landmark size={scale(14)} color={uiPalette.muted} />
            <Text style={styles.pensionText}>
              Projected pension <Text style={styles.pensionAmount}>{formatMoney(view.projectedPension)}/wk</Text>
            </Text>
          </View>
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.retireBtn, pressed && { opacity: 0.85 }]} onPress={doRetire}>
            <Armchair size={scale(15)} color={uiPalette.navy} />
            <Text style={styles.retireText}>Retire now</Text>
          </Pressable>
        </>
      ) : null}

      {/* Pension readout (after retirement) */}
      {view.retired ? (
        <View style={styles.pensionCard}>
          <Landmark size={scale(16)} color="#34D399" />
          <View style={{ flex: 1 }}>
            <Text style={styles.pensionCardLabel}>Weekly pension</Text>
            <Text style={styles.pensionCardValue}>{formatMoney(view.pensionWeekly)}/wk</Text>
          </View>
          <Text style={styles.pensionCardNote}>paid automatically</Text>
        </View>
      ) : null}

      {/* Elder activities (retired at any age, or 65+) */}
      {(view.retired || view.elder) && view.activities.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ways to spend your years</Text>
          <View style={styles.activityList}>
            {view.activities.map((s) => {
              const a = s.activity;
              const disabled = !s.available;
              return (
                <Pressable accessibilityRole="button"
                  key={a.id}
                  style={({ pressed }) => [styles.activityRow, disabled && styles.activityRowDisabled, pressed && { opacity: 0.85 }]}
                  onPress={() => doActivity(a.id)}

                >
                  <View style={styles.activityGlyphBubble}>
                    <RowGlyph
                      icon={rowGlyph(ELDER_ACTIVITY_GLYPH, a.id, ROW_GLYPH_FALLBACK.elderActivity)}
                      color={uiPalette.muted}
                      size={17}
                      testID={`elder-activity-glyph-${a.id}`}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.activityLabel} numberOfLines={1}>
                      {a.label}
                    </Text>
                    <Text style={styles.activityDesc} numberOfLines={1}>
                      {s.onCooldown
                        ? `Ready in ${Math.max(1, Math.ceil(s.cooldownWeeksLeft))}w`
                        : a.description}
                    </Text>
                  </View>
                  <View style={styles.activityMeta}>
                    {a.moneyCost > 0 ? (
                      <Text style={[styles.costChip, !s.affordable && styles.costChipBad]}>
                        {formatMoney(a.moneyCost)}
                      </Text>
                    ) : (
                      <Text style={styles.freeChip}>Free</Text>
                    )}
                    {s.onCooldown ? <Clock size={scale(12)} color={uiPalette.muted} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Legacy planning summary */}
      <View style={styles.section}>
        <View style={styles.legacyHead}>
          <Trophy size={scale(13)} color="#FACC15" />
          <Text style={styles.sectionTitle}>Your legacy so far</Text>
        </View>
        <View style={styles.legacyGrid}>
          <View style={styles.legacyStat}>
            <Text style={styles.legacyStatValue}>{formatMoney(legacy.netWorth)}</Text>
            <Text style={styles.legacyStatLabel}>Net worth</Text>
          </View>
          <View style={styles.legacyStat}>
            <Text style={styles.legacyStatValue}>{formatMoney(legacy.estateToHeirs)}</Text>
            <Text style={styles.legacyStatLabel}>Estate to heirs</Text>
          </View>
          <View style={styles.legacyStat}>
            <Text style={styles.legacyStatValue}>{legacy.achievementsCount}</Text>
            <Text style={styles.legacyStatLabel}>Achievements</Text>
          </View>
        </View>
        <View style={styles.legacyFamilyRow}>
          <Users size={scale(12)} color={uiPalette.muted} />
          <Text style={styles.legacyFamilyText} numberOfLines={1}>
            {legacy.spouseName ? `Married to ${legacy.spouseName}` : 'Single'}
            {' · '}
            {legacy.childrenCount} {legacy.childrenCount === 1 ? 'child' : 'children'}
            {legacy.primaryHeir ? ` · Heir: ${legacy.primaryHeir.name}` : ''}
          </Text>
        </View>
      </View>
    </Card>
    {retirementSheet}
    </>
  );
}

const styles = StyleSheet.create({
  // Container comes from components/ui/Card (one card, one border).
  header: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  iconBubble: {
    width: scale(38),
    height: scale(38),
    borderRadius: scale(19),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(accent.gold, 0.15),
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  kicker: { fontSize: fontScale(12), fontWeight: typography.weight.bold, color: accent.gold },
  title: { fontSize: fontScale(16), fontWeight: typography.weight.bold, color: uiPalette.paper, marginTop: scale(1) },
  sub: { fontSize: fontScale(12), color: uiPalette.muted, marginTop: scale(2) },

  pensionRow: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },
  pensionText: { fontSize: fontScale(13), color: uiPalette.line, fontWeight: '600' },
  pensionAmount: { color: accent.gold, fontWeight: typography.weight.bold },
  retireBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(8),
    paddingVertical: scale(11),
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: colors.palette.warningLight,
  },
  retireText: { fontSize: fontScale(14), fontWeight: typography.weight.bold, color: uiPalette.navy },

  pensionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    padding: scale(11),
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: withAlpha(accent.success, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.successLight, 0.35),
  },
  pensionCardLabel: { fontSize: fontScale(11), color: uiPalette.muted, fontWeight: '600' },
  pensionCardValue: { fontSize: fontScale(15), color: colors.palette.successLight, fontWeight: typography.weight.bold, marginTop: scale(1) },
  pensionCardNote: { fontSize: fontScale(12), color: uiPalette.muted, fontStyle: 'italic' },

  section: { gap: scale(8) },
  sectionTitle: { fontSize: fontScale(12), fontWeight: typography.weight.bold, color: uiPalette.secondary },
  legacyHead: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },

  activityList: { gap: scale(8) },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  activityRowDisabled: { opacity: 0.5 },
  activityGlyphBubble: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(10),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
  },
  activityLabel: { fontSize: fontScale(13), fontWeight: typography.weight.bold, color: uiPalette.line },
  activityDesc: { fontSize: fontScale(11), color: uiPalette.muted, marginTop: scale(1) },
  activityMeta: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },
  costChip: { fontSize: fontScale(11), fontWeight: typography.weight.bold, color: accent.gold },
  costChipBad: { color: colors.palette.dangerLight },
  freeChip: { fontSize: fontScale(11), fontWeight: typography.weight.bold, color: colors.palette.successLight },

  legacyGrid: { flexDirection: 'row', gap: scale(8) },
  legacyStat: {
    flex: 1,
    paddingVertical: scale(8),
    paddingHorizontal: scale(6),
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: withAlpha(uiPalette.white, 0.05),
    borderWidth: 1,
    borderColor: withAlpha(uiPalette.white, 0.08),
    alignItems: 'center',
  },
  legacyStatValue: { fontSize: fontScale(13), fontWeight: typography.weight.bold, color: uiPalette.paper },
  legacyStatLabel: { fontSize: fontScale(12), color: uiPalette.muted, marginTop: scale(2), textAlign: 'center' },
  legacyFamilyRow: { flexDirection: 'row', alignItems: 'center', gap: scale(6) },
  legacyFamilyText: { flex: 1, fontSize: fontScale(11), color: uiPalette.secondary, fontWeight: '600' },
});

export default React.memo(ElderCard);
