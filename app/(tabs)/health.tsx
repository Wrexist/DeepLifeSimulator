import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale, responsiveSpacing, responsiveBorderRadius, scale, getTabBarSafePadding } from '@/utils/scaling';
import SceneCard from '@/components/ui/SceneCard';
import { uiPalette, accent } from '@/lib/config/theme';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useNavigationReady } from '@/hooks/useNavigationReady';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useItemActions } from '@/contexts/game/ItemActionsContext';
import { HealthActivity } from '@/contexts/game/types';
import { Activity, Utensils } from 'lucide-react-native';
import { useTranslation } from '@/hooks/useTranslation';
import ErrorBoundary from '@/components/ErrorBoundary';
import EmptyState from '@/components/ui/EmptyState';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import HealthIssuesCard from '@/components/health/HealthIssuesCard';
import ProgressRing from '@/components/ui/ProgressRing';

import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { initialGameState } from '@/contexts/game/initialState';
import HealthCard, { HealthDelta } from '@/components/health/HealthCard';
import GymCard from '@/components/health/GymCard';
import { policyAdjustedActivityPrice } from '@/lib/politics/healthcarePerks';
import { getCommitmentModifiers } from '@/lib/commitments/commitmentSystem';
import { fitnessGainAfterSkills } from '@/lib/skillTrees/lifeSkillEffects';
import { useTimerManager } from '@/hooks/useTimerManager';
import { CRITICAL_VITAL, rhythm, vitalState } from '@/lib/config/hierarchy';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { formatMoney } from '@/utils/moneyFormatting';

/**
 * VIS2-33: one list showed "$2,000" beside "$12K" because formatMoney
 * abbreviates above $10K. Prices on this list read in whole dollars up to $1M
 * (where the abbreviation is the clearer form for every row alike).
 */
export function healthListPrice(amount: number): string {
  if (!Number.isFinite(amount) || Math.abs(amount) >= 1_000_000) return formatMoney(amount);
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(amount)).toLocaleString('en-US')}`;
}
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';

type Vital = { key: HealthDelta['stat']; label: string; value: number; color: string };

/**
 * Compact vitals retain the HUD's stat icons and the current values. Expanded
 * rings remain available, and the player's disclosure preference is preserved.
 */
function VitalsSummary({ vitals }: { vitals: Vital[] }) {
  return (
    <View style={styles.vitalsSummary}>
      {vitals.map((v) => {
        const Icon = STAT_IDENTITY[v.key].Icon;
        return (
          <View key={v.key} style={styles.vitalsSummaryCell}>
            <Icon size={scale(12)} color={v.color} accessible={false} />
            <Text
              style={[styles.vitalsSummaryValue, { color: vitalState(v.value).color ?? uiPalette.line }]}
              accessibilityLabel={`${v.label} ${Math.round(v.value)}, ${vitalState(v.value).word}`}
            >
              {Math.round(v.value)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function HealthScreen() {
  return (
    <ErrorBoundary>
      <HealthScreenContent />
    </ErrorBoundary>
  );
}

export function HealthScreenContent({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Redirects that run on this screen's first commit throw "Attempted to
  // navigate before mounting the Root Layout component" when this screen IS
  // the entry route (restored URL / deep link), which surfaces as the crash
  // screen. See hooks/useNavigationReady.ts.
  const navReady = useNavigationReady();
  // PERF-3: the selector store, not `useGame()` - that also subscribed this
  // screen to the loading UI flags, an extra full re-render per week tick.
  const gameState = useGameSelector((s) => s);
  const setGameState = useSetGameState();
  const { performHealthActivity, toggleDietPlan } = useItemActions();
  const { settings } = gameState;
  const [healthFeedback, setHealthFeedback] = useState<{ [key: string]: string }>({});
  // Auto-cleaned timers so the feedback-clear timeout can't setState after unmount.
  const timers = useTimerManager();

  // Merge health activities with initialState so saved games pick up the latest values.
  const { mergedHealthActivities, needsStateSync } = useMemo(() => {
    const initialStateActivities = initialGameState.healthActivities || [];
    const savedActivities = gameState.healthActivities || [];

    const latestValues = new Map<string, HealthActivity>();
    initialStateActivities.forEach(activity => {
      latestValues.set(activity.id, activity);
    });

    const merged = savedActivities.map(savedActivity => {
      const latestActivity = latestValues.get(savedActivity.id);
      if (latestActivity) {
        return {
          ...savedActivity,
          happinessGain: latestActivity.happinessGain,
          healthGain: latestActivity.healthGain,
          fitnessGain: latestActivity.fitnessGain,
          energyCost: latestActivity.energyCost,
          price: latestActivity.price,
        };
      }
      return savedActivity;
    });

    const needsUpdate = merged.some((activity, index) => {
      const saved = savedActivities[index];
      return !saved ||
        saved.happinessGain !== activity.happinessGain ||
        saved.healthGain !== activity.healthGain ||
        saved.fitnessGain !== activity.fitnessGain ||
        saved.energyCost !== activity.energyCost ||
        saved.price !== activity.price;
    });

    return { mergedHealthActivities: merged, needsStateSync: needsUpdate };
  }, [gameState.healthActivities]);

  useEffect(() => {
    if (needsStateSync && mergedHealthActivities.length > 0) {
      setGameState(prevState => ({
        ...prevState,
        healthActivities: mergedHealthActivities,
      }));
    }
  }, [needsStateSync, mergedHealthActivities, setGameState]);

  // Block staying on the health tab while in prison. Embedded (inside the Life
  // tab) the layout owns the jail redirect, so skip it here.
  useEffect(() => {
    if (embedded || !navReady) return;
    if (gameState.jailWeeks > 0) {
      router.replace('/(tabs)/work');
    }
  }, [embedded, navReady, gameState.jailWeeks, router]);

  // P1-6: every other tab guards stats with optional chaining; health was the
  // outlier and would throw if `stats` is briefly undefined on degraded state.
  const canAfford = (price: number) => (gameState.stats?.money ?? 0) >= price;

  /**
   * GL-3: what this activity actually costs, after enacted healthcare policy.
   *
   * The same function `performHealthActivity` charges with. Quoting the list
   * price here while the action debits the discounted one would show a locked
   * "Need $2,000" on a hospital stay the player can afford.
   */
  const priceOf = (activity: HealthActivity) =>
    policyAdjustedActivityPrice(gameState, activity.id, activity.price);

  /**
   * The energy side of the same rule, and for the same reason.
   *
   * `performHealthActivity` charges `getCommitmentModifiers(state, 'health')
   * .energyCost(...)`, so an Activity Commitment moves what a walk actually
   * costs. This screen quoted the RAW figure, which made the discount
   * invisible and, worse, disagreed with the charge in both directions: a
   * player with 4 energy and health as their primary focus was shown
   * "Need 5 energy" and locked out of an action that would have cost them 4,
   * while a player who had deprioritised health was quoted 5 and debited 6.
   * Reported as "there is no -20% energy consumption. It still base of 20
   * energy" (2026-08-31). Same shape as `priceOf` above.
   */
  const healthCommitment = getCommitmentModifiers(gameState, 'health');
  const energyCostOf = (activity: HealthActivity) => {
    const base = activity.energyCost || 0;
    // A restore (negative cost) is not a charge; leave it alone.
    return base > 0 ? healthCommitment.energyCost(base) : base;
  };

  const canPerformActivity = (activity: HealthActivity) => {
    const energyCost = energyCostOf(activity);
    const hasEnoughEnergy = energyCost <= 0 || (gameState.stats?.energy ?? 0) >= energyCost;
    const hasEnoughMoney = (gameState.stats?.money ?? 0) >= priceOf(activity);
    return hasEnoughMoney && hasEnoughEnergy;
  };

  const buildActivityDeltas = (activity: HealthActivity): HealthDelta[] => {
    const out: HealthDelta[] = [];
    // Gains carry the commitment's progress side, which is what the action
    // applies - see the C-1 note in ItemActionsContext. `happinessGain` goes
    // through the happiness taper there, so the card shows the tapered value.
    if (activity.healthGain) out.push({ stat: 'health', delta: healthCommitment.progress(activity.healthGain) });
    if (activity.happinessGain) {
      out.push({
        stat: 'happiness',
        delta: Math.round(scaledHappinessGain(gameState.stats?.happiness ?? 0, activity.happinessGain)),
      });
    }
    if (activity.fitnessGain) {
      // Peak Performance scales it too, the same way the action does.
      out.push({ stat: 'fitness', delta: Math.round(fitnessGainAfterSkills(gameState, healthCommitment.progress(activity.fitnessGain))) });
    }
    if (typeof activity.energyCost === 'number' && activity.energyCost !== 0) {
      // energyCost positive means it costs energy; negative means it restores energy.
      out.push({ stat: 'energy', delta: -energyCostOf(activity) });
    }
    return out;
  };

  const handleHealthActivityPress = (activity: HealthActivity) => {
    const result = performHealthActivity(activity.id);
    if (result) {
      setHealthFeedback({ [activity.id]: result.message });
      timers.setTimeout(() => {
        setHealthFeedback(prev => {
          const next = { ...prev };
          delete next[activity.id];
          return next;
        });
      }, 2800);
    }
  };

  const activeDietPlan = (gameState.dietPlans ?? []).find(plan => plan.active);

  // At-a-glance vitals - the health screen never showed the player's own stats.
  const stats = gameState.stats ?? { health: 0, energy: 0, happiness: 0, fitness: 0 };
  // Identity from the one source the HUD teaches (red heart, blue bolt,
  // amber face, purple dumbbell). These were four local literals that
  // painted health GREEN on the screen that treats it - the contradiction
  // Program 4 logged and Program 5 closes.
  const vitals: (Vital & { Icon: typeof STAT_IDENTITY.health.Icon })[] = [
    { key: 'health', label: t('game.health'), value: stats.health ?? 0, color: STAT_IDENTITY.health.color, Icon: STAT_IDENTITY.health.Icon },
    // Same order as the HUD rings (health, happiness, energy) so a number is
    // read in the same place on both surfaces (VIS-20).
    { key: 'happiness', label: t('game.happiness'), value: stats.happiness ?? 0, color: STAT_IDENTITY.happiness.color, Icon: STAT_IDENTITY.happiness.Icon },
    { key: 'energy', label: t('game.energy'), value: stats.energy ?? 0, color: STAT_IDENTITY.energy.color, Icon: STAT_IDENTITY.energy.Icon },
    { key: 'fitness', label: t('game.fitness'), value: stats.fitness ?? 0, color: STAT_IDENTITY.fitness.color, Icon: STAT_IDENTITY.fitness.Icon },
  ];

  // TREATMENT LEADS WHEN THE PLAYER IS SICK. With a disease active, or health
  // in the critical band, the three cures used to sit 5th, 7th and 8th in a
  // list of fourteen identical cards - below "Walk in Park" - and the issues
  // card carried the lightest heading on the screen. The situation picks the
  // dominant element: the issues card and the cures come first, above the
  // vitals, and leave the activities list so nothing renders twice. A healthy
  // player sees the list exactly as before.
  const CURE_IDS = new Set(['doctor', 'hospital', 'experimental']);
  const hasActiveDisease = (gameState.diseases ?? []).some(d => !!d?.name);
  const treatmentLeads = hasActiveDisease || (gameState.stats?.health ?? 100) <= CRITICAL_VITAL;
  // Recovery must remain reachable when treatment is out of budget. Promote
  // existing free activities, using the same policy/energy gates as their cards.
  const freeRecovery = treatmentLeads && (gameState.stats?.health ?? 100) <= CRITICAL_VITAL
    ? mergedHealthActivities.filter(a => priceOf(a) === 0 && (a.healthGain ?? 0) > 0 && canPerformActivity(a))
    : [];
  const recoveryIds = new Set(freeRecovery.map(a => a.id));
  const listedActivities = mergedHealthActivities.filter(
    a => a.id !== 'vacation' && !recoveryIds.has(a.id) && !(treatmentLeads && CURE_IDS.has(a.id))
  );
  const visibleActivityCount = listedActivities.length;

  const renderActivityCard = (activity: HealthActivity, emphasis: 'primary' | 'secondary' = 'secondary') => {
    const deltas = buildActivityDeltas(activity);
    const activityPrice = priceOf(activity);
    const locked = !canPerformActivity(activity);
    const activityEnergy = energyCostOf(activity);
    const lockReason = !canAfford(activityPrice)
      ? `Need ${healthListPrice(activityPrice)}`
      : activityEnergy > 0 && (gameState.stats?.energy ?? 0) < activityEnergy
        ? `Need ${activityEnergy} energy`
        : undefined;
    const isCureActivity = CURE_IDS.has(activity.id);
    const description = isCureActivity
      ? activity.id === 'doctor'
        ? '50% chance each week to cure each curable, non-critical illness (repeat visits in the same week get the same result). Also manages chronic conditions.'
        : activity.id === 'hospital'
          ? 'Cures curable, non-critical illnesses. Also manages chronic conditions; critical illnesses need experimental treatment.'
          : 'Cures curable critical illnesses. Does not cure chronic conditions.'
      : activity.description;

    return (
      <HealthCard
        compact
        key={activity.id}
        accent="vitality"
        title={activity.name}
        description={description}
        priceLabel={activityPrice > 0 ? healthListPrice(activityPrice) : 'Free'}
        deltas={deltas}
        buttonText={locked ? 'Locked' : t('health.do')}
        onPress={() => handleHealthActivityPress(activity)}
        locked={locked}
        lockReason={lockReason}
        feedback={healthFeedback[activity.id]}
        emphasis={emphasis}
      />
    );
  };

  // Vaccinations the player bought + immunities they earned by recovering.
  // Named from the same catalogues the prevention logic keys off, so a rename
  // shows up as a missing label rather than a silently wrong claim.
  const protection = useMemo(() => {
    const vaccineNames = (gameState.vaccinations ?? []).map((id) => {
      const activity = (gameState.healthActivities ?? []).find((a) => a.id === id);
      return activity?.name ?? id;
    });
    // Display names from the disease catalogue: the raw ids ('common_cold')
    // used to be shown next to properly named vaccines (TAB-10).
    const immunityNames = (gameState.diseaseImmunities ?? []).map((id) => {
      const name = getDiseaseTemplate(id)?.name
        ?? id.split('_').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      return `${name} (immune)`;
    });
    return [...vaccineNames, ...immunityNames];
  }, [gameState.vaccinations, gameState.diseaseImmunities, gameState.healthActivities]);
  const sectionDescStyle = [styles.sectionDescription, settings.darkMode && styles.sectionDescriptionDark];

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
        showsVerticalScrollIndicator={false}
      >
        {treatmentLeads && (
          <View style={styles.leadBlock}>
            {freeRecovery.length > 0 && (
              <View>
                <Text style={styles.protectionTitle}>Free recovery</Text>
                <Text style={sectionDescStyle}>Improve your vitals now. These activities do not replace disease treatment.</Text>
                {freeRecovery.map((a, i) => renderActivityCard(a, i === 0 ? 'primary' : 'secondary'))}
              </View>
            )}
            <HealthIssuesCard lead />
            {/* Treatments remain available alongside free stat recovery. */}
            {mergedHealthActivities.filter(a => CURE_IDS.has(a.id)).map((a, i) => renderActivityCard(a, i === 0 && freeRecovery.length === 0 ? 'primary' : 'secondary'))}
          </View>
        )}

        {/* Vitals overview - current health/energy/happiness/fitness at a glance.
            Collapsible, and the numbers ride along in the header when it is
            closed, so folding it away never costs the player the reading. */}
        <View style={styles.vitalsCard}>
          <CollapsibleSection
            id="health.vitals"
            title="Your Vitals"
            defaultCollapsed
            style={styles.vitalsSection}
            summary={<VitalsSummary vitals={vitals} />}
          >
          {/* Rings, not bars - the same language the HUD uses for the same
              three stats, so a player reads one vocabulary in both places
              instead of learning a second one on this screen. Fitness is the
              fourth ring here because this is the screen that changes it. */}
          <View style={styles.vitalsRingRow}>
            {vitals.map(v => {
              const pct = Math.max(0, Math.min(100, v.value));
              return (
                <View key={v.key} style={styles.vitalRingCell}>
                  <ProgressRing
                    value={pct}
                    size={scale(46)}
                    strokeWidth={scale(4)}
                    ambient={false}
                    showPill={false}
                    accentColor={v.color}
                    trackColor="rgba(148, 163, 184, 0.18)"
                    label={`${v.label} level`}
                  >
                    <v.Icon size={scale(16)} color={v.color} />
                  </ProgressRing>
                  {/* The number carries the STATE (red when critical, amber when
                      low); the ring keeps the stat's identity - the HUD's rule. */}
                  <Text
                    style={[styles.vitalRingValue, vitalState(v.value).color ? { color: vitalState(v.value).color } : null]}
                    numberOfLines={1}
                  >
                    {Math.round(v.value)}
                  </Text>
                  <Text style={styles.vitalRingLabel} numberOfLines={1}>
                    {v.label}
                  </Text>
                </View>
              );
            })}
          </View>
          </CollapsibleSection>
        </View>

        {/* Every active health problem and how to fix it - moved here from the
            Home identity card (the audit found health answered on four
            surfaces). Supersedes the old diseases-only card: it lists diseases
            AND critical/low vitals, each with its fix. Self-nulls when clear. */}
        {!treatmentLeads && <HealthIssuesCard />}

        {/* Activities */}
        <View style={styles.section}>
          <CollapsibleSection
            id="health.activities"
            // VIS-13: the same full-size header and neutral tint as every
            // other Life section (and Market beside it) - the compact
            // uppercase red variant made the two segments read as two apps.
            title={t('health.healthActivities')}
            icon={<Activity size={scale(15)} color={accent.muted} />}
            tint={accent.muted}
            summary={`${visibleActivityCount} available`}
          >

          {/* Protection you have already bought or earned.
              `vaccinations` and `diseaseImmunities` both prevent real illnesses
              (`lib/diseases/diseaseGenerator.ts:184-197`) and neither appeared in
              ANY component. A player pays $150 for a pneumonia vaccine and has no
              way to confirm they have it, that it persisted, or that it is doing
              anything - which is indistinguishable from the purchase not working.
              Immunities come free from recovering, and were equally invisible. */}
          {protection.length > 0 && (
            <View style={styles.protectionCard}>
              <Text style={styles.protectionTitle}>Protected against</Text>
              <Text style={styles.protectionBody}>{protection.join(' · ')}</Text>
            </View>
          )}

          {listedActivities.map((a) => renderActivityCard(a))}
          </CollapsibleSection>
        </View>

        {/* Gym - moved here from the Market (UI overhaul, Phase 5): a workout
            is an activity like the ones above, not shopping. The membership
            ITEM is still bought in the Market's Items section. */}
        <View style={styles.section}>
          <SceneCard scene="health-modern" title="At the gym" subtitle="Build fitness with a membership and a workout." />
          <GymCard />
        </View>

        {/* Diet plans */}
        <View style={styles.section}>
          <CollapsibleSection
            id="health.diet"
            title={t('health.dietPlans')}
            icon={<Utensils size={scale(15)} color={accent.muted} />}
            tint={accent.muted}
            summary={activeDietPlan ? activeDietPlan.name : 'None active'}
          >
          <Text style={sectionDescStyle}>{t('health.chooseAutomaticDaily')}</Text>

          {(gameState.dietPlans ?? []).length === 0 && (
            <EmptyState
              compact
              icon={<Utensils size={22} color="#34D399" />}
              observation="No diet plans available yet"
              nudge="Plans appear here as your life progresses - check back after a few weeks."
            />
          )}
          {(gameState.dietPlans ?? []).map(plan => {
            const weeklyCost = plan.dailyCost * 7;
            const deltas: HealthDelta[] = [
              { stat: 'health', delta: plan.healthGain },
              { stat: 'energy', delta: plan.energyGain },
              ...(plan.happinessGain ? [{ stat: 'happiness' as const, delta: plan.happinessGain }] : []),
            ];
            const locked = !plan.active && !canAfford(weeklyCost);
            const lockReason = locked ? `Need ${healthListPrice(weeklyCost)}/wk` : undefined;
            return (
              <HealthCard
                key={plan.id}
                accent="diet"
                title={plan.name}
                description={plan.active && !canAfford(weeklyCost)
                  ? `Not enough cash for the next ${healthListPrice(weeklyCost)} payment. If still unaffordable when processed, this week's benefits and charge are skipped. The plan stays active.`
                  : `${plan.description}. Charged each week; benefits apply only when the payment can be covered.`}
                priceLabel={`${healthListPrice(weeklyCost)}/wk`}
                deltas={deltas}
                buttonText={plan.active ? 'Stop plan' : t('health.select')}
                onPress={() => toggleDietPlan(plan.id)}
                active={plan.active}
                locked={locked}
                lockReason={lockReason}
              />
            );
          })}

          {activeDietPlan ? (
            <Text style={styles.activeDietFooter}>
              {t('health.activePlan')} {activeDietPlan.name} · {t('health.weeklyCost')} {healthListPrice(activeDietPlan.dailyCost * 7)}/wk
            </Text>
          ) : null}
          </CollapsibleSection>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: uiPalette.navy,
  },
  content: {
    flex: 1,
  },
  /** The dominant element (treatment, when sick) and the feed's one wide gap under it. */
  leadBlock: {
    marginBottom: rhythm.major,
  },
  // Vitals overview
  vitalsSection: {
    marginBottom: 0,
  },
  vitalsCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: layoutSpace.sm,
    gap: layoutSpace.xs,
    ...getPlatformShadows(6, 0.25, 4, 14),
  },
  vitalsRingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: responsiveSpacing.xs,
    paddingBottom: layoutSpace.xs,
  },
  vitalRingCell: {
    flex: 1,
    alignItems: 'center',
    gap: layoutSpace.xs,
  },
  vitalRingValue: {
    fontSize: fontScale(14),
    fontWeight: '800',
    color: uiPalette.paper,
    marginTop: layoutSpace.xs,
  },
  vitalRingLabel: {
    fontSize: fontScale(10.5),
    fontWeight: '600',
    color: uiPalette.muted,
    letterSpacing: 0.3,
  },
  // Each value gets a fixed-width column with a real gap: sharing the width
  // with `flex: 1` ran the numbers together ('97 100 100 9', VIS-20).
  vitalsSummary: {
    flexDirection: 'row',
    gap: layoutSpace.md,
  },
  vitalsSummaryCell: {
    alignItems: 'center',
    gap: layoutSpace.xs,
    minWidth: scale(28),
  },
  vitalsSummaryValue: {
    fontSize: fontScale(13),
    fontWeight: '800',
  },
  contentInner: {
    padding: responsiveSpacing.md,
    paddingTop: layoutSpace.sm,
    paddingBottom: layoutSpace['2xl'],
    gap: layoutSpace.sm,
  },
  section: {
    gap: layoutSpace.sm,
  },
  protectionCard: {
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    backgroundColor: 'rgba(34, 197, 94, 0.10)',
    borderRadius: layoutRadius.md,
    padding: layoutSpace.sm,
    marginBottom: layoutSpace.sm,
    gap: layoutSpace.xs,
  },
  protectionTitle: {
    fontSize: fontScale(12),
    fontWeight: '800',
    color: '#22C55E',
  },
  protectionBody: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: 'rgba(148, 163, 184, 0.95)',
  },
  sectionDescription: {
    fontSize: fontScale(12),
    color: 'rgba(226, 232, 240, 0.6)',
    lineHeight: fontScale(17),
    marginBottom: layoutSpace.xs,
  },
  sectionDescriptionDark: {
    color: 'rgba(226, 232, 240, 0.6)',
  },
  activeDietFooter: {
    fontSize: fontScale(11),
    color: 'rgba(52, 211, 153, 0.75)',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: layoutSpace.xs,
    fontVariant: ['tabular-nums'],
  },});

export default React.memo(HealthScreen);
