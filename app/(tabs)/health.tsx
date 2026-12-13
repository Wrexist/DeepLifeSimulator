import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale, responsiveSpacing, scale, getTabBarSafePadding } from '@/utils/scaling';
import { uiPalette, accent, colors, withAlpha, typography } from '@/lib/config/theme';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useNavigationReady } from '@/hooks/useNavigationReady';
import { useGameSelector, useSetGameState, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { useItemActions } from '@/contexts/game/ItemActionsContext';
import { HealthActivity } from '@/contexts/game/types';
import { Activity, Utensils } from 'lucide-react-native';
import { useTranslation } from '@/hooks/useTranslation';
import ErrorBoundary from '@/components/ErrorBoundary';
import EmptyState from '@/components/ui/EmptyState';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import DepthCard from '@/components/ui/DepthCard';
import Sheet from '@/components/ui/Sheet';
import HealthIssuesCard from '@/components/health/HealthIssuesCard';
import HealthActivityRow, { EffectLine } from '@/components/health/HealthActivityRow';
import ClinicStage from '@/components/health/ClinicStage';
import { initialGameState } from '@/contexts/game/initialState';
import HealthCard, { HealthDelta } from '@/components/health/HealthCard';
import GymCard from '@/components/health/GymCard';
import { policyAdjustedActivityPrice } from '@/lib/politics/healthcarePerks';
import { getCommitmentModifiers } from '@/lib/commitments/commitmentSystem';
import { fitnessGainAfterSkills } from '@/lib/skillTrees/lifeSkillEffects';
import { useTimerManager } from '@/hooks/useTimerManager';
import { CRITICAL_VITAL, kicker, rhythm, tier3 } from '@/lib/config/hierarchy';
import { formatMoney } from '@/utils/moneyFormatting';
import { cue } from '@/utils/cue';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';
import {
  ACTIVITY_GROUP_LABEL,
  bestTreatmentId,
  groupActivities,
  isConfirmWorthy,
} from '@/lib/health/healthPresentation';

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
  // PERF-1 (swarm 3): only the slices this screen and its helpers read
  // (policyAdjustedActivityPrice -> politics, getCommitmentModifiers ->
  // activityCommitments, fitnessGainAfterSkills -> unlockedLifeSkills), so
  // the focused tab no longer re-renders on unrelated commits. Add a field
  // here if a helper starts reading one.
  const gameState = useGameSelector(
    (s) => ({
      settings: s.settings,
      stats: s.stats,
      healthActivities: s.healthActivities,
      jailWeeks: s.jailWeeks,
      politics: s.politics,
      activityCommitments: s.activityCommitments,
      unlockedLifeSkills: s.unlockedLifeSkills,
      dietPlans: s.dietPlans,
      diseases: s.diseases,
      vaccinations: s.vaccinations,
      diseaseImmunities: s.diseaseImmunities,
    }),
    shallowEqual,
  ) as unknown as GameState;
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

  // TREATMENT LEADS WHEN THE PLAYER IS SICK. With a disease active, or health
  // in the critical band, the issues card is the screen's tier-1 card above
  // everything (Stage 6, S2 L1: DepthCard e2 danger) and carries the ONE best
  // treatment as its primary button. That treatment leaves the list below so
  // nothing renders twice. A healthy player sees the stage and the list.
  const CURE_IDS = new Set(['doctor', 'hospital', 'experimental']);
  const hasActiveDisease = (gameState.diseases ?? []).some(d => !!d?.name);
  const treatmentLeads = hasActiveDisease || (gameState.stats?.health ?? 100) <= CRITICAL_VITAL;
  // Recovery must remain reachable when treatment is out of budget: with
  // health critical, the free activities that raise health are the treatment.
  const freeRecoveryIds = treatmentLeads && (gameState.stats?.health ?? 100) <= CRITICAL_VITAL
    ? mergedHealthActivities.filter(a => priceOf(a) === 0 && (a.healthGain ?? 0) > 0).map(a => a.id)
    : [];
  const activityById = (id: string) => mergedHealthActivities.find(a => a.id === id);
  const leadTreatmentId = treatmentLeads
    ? bestTreatmentId(
        gameState.diseases,
        (id) => { const a = activityById(id); return !!a && canPerformActivity(a); },
        freeRecoveryIds,
      )
    : null;
  const leadActivity = leadTreatmentId ? activityById(leadTreatmentId) : undefined;
  // When the lead treatment cannot be done (out of budget or energy), the free
  // activities that raise health are what the player CAN do: they stay up in
  // the tier-1 block, never only behind the remembered-collapsed list (Stage 6
  // review S4; the old screen always surfaced them at the top).
  const leadBlocked = treatmentLeads && (!leadActivity || !canPerformActivity(leadActivity));
  const freeFallback = leadBlocked
    ? mergedHealthActivities.filter(a => a.id !== leadActivity?.id && priceOf(a) === 0 && (a.healthGain ?? 0) > 0)
    : [];
  const freeFallbackIds = new Set(freeFallback.map(a => a.id));
  const listedActivities = mergedHealthActivities.filter(
    a => a.id !== 'vacation' && a.id !== leadActivity?.id && !freeFallbackIds.has(a.id)
  );
  const visibleActivityCount = listedActivities.length;
  const activityGroups = groupActivities(listedActivities, priceOf);
  const cash = gameState.stats?.money ?? 0;

  const lockReasonOf = (activity: HealthActivity): string | undefined => {
    const activityPrice = priceOf(activity);
    const activityEnergy = energyCostOf(activity);
    if (!canAfford(activityPrice)) return `Needs ${healthListPrice(activityPrice)}`;
    if (activityEnergy > 0 && (gameState.stats?.energy ?? 0) < activityEnergy) return `Needs ${activityEnergy} energy`;
    return undefined;
  };

  const descriptionOf = (activity: HealthActivity): string => (
    CURE_IDS.has(activity.id)
      ? activity.id === 'doctor'
        ? '50% chance each week to cure each curable, non-critical illness (repeat visits in the same week get the same result). Also manages chronic conditions.'
        : activity.id === 'hospital'
          ? 'Cures curable, non-critical illnesses. Also manages chronic conditions; critical illnesses need experimental treatment.'
          : 'Cures curable critical illnesses. Does not cure chronic conditions.'
      : activity.description
  );

  /**
   * Doing an activity: the same handler as always, plus the `confirm` cue
   * (SYSTEM 3.7). `viaPrimary` is the lead card's primary Button, which
   * already fires `confirm` itself - the cue is not fired twice.
   */
  const doActivity = (activity: HealthActivity, viaPrimary = false) => {
    if (!viaPrimary && canPerformActivity(activity)) cue('confirm', { key: `health:${activity.id}` });
    handleHealthActivityPress(activity);
  };

  // The description sheet (long-press or the info icon on a row).
  const [infoId, setInfoId] = useState<string | null>(null);
  const infoActivity = infoId ? activityById(infoId) : undefined;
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

  const renderRow = (activity: HealthActivity) => {
    const activityPrice = priceOf(activity);
    const lockReason = lockReasonOf(activity);
    const locked = !canPerformActivity(activity);
    return (
      <HealthActivityRow
        key={activity.id}
        testID={`health-row-${activity.id}`}
        name={activity.name}
        deltas={buildActivityDeltas(activity)}
        priceLabel={activityPrice > 0 ? healthListPrice(activityPrice) : 'Free'}
        locked={locked}
        lockReason={lockReason}
        onDo={() => doActivity(activity)}
        onInfo={() => setInfoId(activity.id)}
        confirm={isConfirmWorthy(activityPrice, cash)}
        feedback={healthFeedback[activity.id]}
      />
    );
  };

  const leadPrice = leadActivity ? priceOf(leadActivity) : 0;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Tier 1 when sick: the danger card above everything, with the one
            best treatment as the screen's primary button (same handler). */}
        {treatmentLeads && (
          <View style={styles.leadBlock}>
            <HealthIssuesCard
              lead
              treatment={leadActivity ? {
                name: leadActivity.name,
                priceLabel: leadPrice > 0 ? healthListPrice(leadPrice) : 'Free',
                onPress: () => doActivity(leadActivity, true),
                disabled: !canPerformActivity(leadActivity),
                lockReason: lockReasonOf(leadActivity),
              } : null}
            />
            {leadActivity && healthFeedback[leadActivity.id] ? (
              <Text style={styles.leadFeedback}>{healthFeedback[leadActivity.id]}</Text>
            ) : null}
            {freeFallback.length > 0 ? (
              <View testID="health-free-recovery">
                <Text style={sectionDescStyle}>Free now</Text>
                {freeFallback.map(renderRow)}
              </View>
            ) : null}
          </View>
        )}

        {/* The place: the clinic, its heart monitor lit by health, the
            vitals open in the caption above it (S2 L1). */}
        <ClinicStage />

        {/* Every active health problem and how to fix it. Self-nulls when clear. */}
        {!treatmentLeads && <HealthIssuesCard />}

        {/* Activities: 64 pt rows grouped Free · Paid · Medical. */}
        <View style={styles.section}>
          <CollapsibleSection
            id="health.activities"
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

          {activityGroups.map(({ group, items }) => (
            <View key={group} style={styles.group} testID={`health-group-${group}`}>
              <Text style={styles.groupLabel}>{ACTIVITY_GROUP_LABEL[group]}</Text>
              <DepthCard padding="compact" style={styles.groupCard}>
                {items.map((a, i) => (
                  <View key={a.id} style={i > 0 ? styles.rowDivider : null}>
                    {renderRow(a)}
                  </View>
                ))}
              </DepthCard>
            </View>
          ))}
          </CollapsibleSection>
        </View>

        {/* Gym - a workout is an activity like the ones above, not shopping.
            The membership ITEM is still bought in the Market's Items section.
            The clinic stage above is this segment's one picture. */}
        <View style={styles.section}>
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

      {/* The description, moved off the row (S2 L1): long-press or the info icon. */}
      <Sheet
        visible={!!infoActivity}
        onClose={() => setInfoId(null)}
        title={infoActivity?.name}
        surface="dark"
        testID="health-activity-info"
      >
        {infoActivity ? (
          <View style={styles.infoBody}>
            <Text style={styles.infoText}>{descriptionOf(infoActivity)}</Text>
            <EffectLine deltas={buildActivityDeltas(infoActivity)} />
            <Text style={styles.infoPrice}>
              {priceOf(infoActivity) > 0 ? healthListPrice(priceOf(infoActivity)) : 'Free'}
            </Text>
            {lockReasonOf(infoActivity) ? (
              <Text style={styles.infoLock}>{lockReasonOf(infoActivity)}</Text>
            ) : null}
          </View>
        ) : null}
      </Sheet>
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
  contentInner: {
    padding: responsiveSpacing.md,
    paddingTop: layoutSpace.sm,
    paddingBottom: layoutSpace['2xl'],
    gap: layoutSpace.sm,
  },
  section: {
    gap: layoutSpace.sm,
  },
  group: {
    gap: layoutSpace.xs,
    marginBottom: layoutSpace.sm,
  },
  groupLabel: {
    ...kicker,
    color: colors.dark.textSecondary,
  },
  groupCard: {
    paddingVertical: 0,
  },
  // A row divider: structural, not a side stripe (Hard Rule #7 exception).
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
  },
  leadFeedback: {
    ...tier3,
    color: colors.dark.textSecondary,
  },
  infoBody: {
    gap: layoutSpace.sm,
  },
  infoText: {
    ...tier3,
    color: colors.dark.text,
  },
  infoPrice: {
    ...tier3,
    color: colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  infoLock: {
    ...tier3,
    color: colors.dark.textSecondary,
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
    fontWeight: typography.weight.bold,
    color: '#22C55E',
  },
  protectionBody: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: withAlpha(colors.palette.light400, 0.95),
  },
  sectionDescription: {
    fontSize: fontScale(12),
    color: withAlpha(colors.palette.light200, 0.6),
    lineHeight: fontScale(17),
    marginBottom: layoutSpace.xs,
  },
  sectionDescriptionDark: {
    color: withAlpha(colors.palette.light200, 0.6),
  },
  activeDietFooter: {
    fontSize: fontScale(11),
    color: withAlpha(colors.palette.successLight, 0.75),
    fontWeight: '600',
    marginTop: layoutSpace.xs,
    fontVariant: ['tabular-nums'],
  },});

export default React.memo(HealthScreen);
