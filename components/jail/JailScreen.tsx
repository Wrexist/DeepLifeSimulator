import { actionColors, uiPalette } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';
import { countOf } from '@/utils/grammar';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Gradient from '@/components/ui/Gradient';
import { useGame } from '@/contexts/GameContext';
import { initialGameState } from '@/contexts/game/initialState';
import type { GameState, JailActivity } from '@/contexts/game/types';
import { prisonFoodBase, resolvePrisonFoodPurchase } from '@/lib/economy/foodPurchase';
import { satietyHint, scaledFoodRestore } from '@/lib/economy/foodSatiety';
import { computeBailCost } from '@/lib/config/gameConstants';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { 
  Zap, 
  DollarSign, 
  Heart, 
  TrendingUp, 
  Shield, 
  BookOpen, 
  Wrench, 
  Lock, 
  Gavel, 
  Clock,
  Calendar,
  BarChart3,
  X,
  Utensils,
  Brain,
  Dumbbell,
  Flower2,
  Smile
} from 'lucide-react-native';
import { gameAlert } from '@/utils/gameAlert';
import { logger } from '@/utils/logger';
import { useError } from '@/contexts/UIUXContext';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';
const LinearGradient = Gradient;

interface JailScreenProps {
  onClose?: () => void;
}

/**
 * The risk line for a jail activity, read from the CODE catalogue by id
 * (jury D10-L4, 2026-12-09). `jailActivities` is stored by value in every save,
 * so the corrected copy (LIFE-4 escape, LIFE-6 contraband and gang) only
 * reached new lives; an older save kept warning that a failed escape "increases
 * wanted level". Reading the catalogue at display time needs no migration and
 * no STATE_VERSION bump. The stored string is the fallback for an id the code
 * no longer knows.
 */
export function jailActivityRisk(activity: Pick<JailActivity, 'id' | 'risk'>): string | undefined {
  const fromCode = initialGameState.jailActivities.find((a) => a.id === activity.id)?.risk;
  return fromCode ?? activity.risk;
}

/**
 * EDGE-4: while jailed, a terminal illness's death countdown is paused
 * (`applyDiseases`, `inJail`) and its cure is on the Health tab, which jail
 * hides. One plain line says so when the player has such an illness.
 */
export function jailIllnessNote(state: Pick<GameState, 'diseases'>): string | null {
  const diseases = Array.isArray(state.diseases) ? state.diseases : [];
  const terminal = diseases.some((d) => !!d && typeof d.weeksUntilDeath === 'number');
  return terminal
    ? 'The prison infirmary is keeping your illness stable. Treatment is available after release.'
    : null;
}

export default function JailScreen({ onClose }: JailScreenProps) {
  const { gameState, performJailActivity, payBail, setGameState, nextWeek } = useGame();
  const { showError } = useError();
  const { jailActivities, jailWeeks, stats, foods, economy } = gameState;
  const illnessNote = jailIllnessNote(gameState);
  const insets = useSafeAreaInsets();
  const [_selectedActivity, _setSelectedActivity] = useState<string | null>(null);
  const [activityCooldowns, setActivityCooldowns] = useState<Record<string, number>>({});
  const [currentTime, setCurrentTime] = useState(Date.now());

  // Tick the cooldown countdown - but ONLY while a cooldown is actually active,
  // and stop as soon as none remain. The old version ran a 1s setState forever,
  // re-rendering the whole jail screen every second even when idle.
  const hasActiveCooldown = Object.values(activityCooldowns).some(
    (t) => Date.now() - t < 2000
  );
  useEffect(() => {
    if (!hasActiveCooldown) return;
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
      const stillActive = Object.values(activityCooldowns).some(
        (t) => Date.now() - t < 2000
      );
      if (!stillActive) clearInterval(interval);
    }, 250);
    return () => clearInterval(interval);
  }, [hasActiveCooldown, activityCooldowns]);

  // Wealth-scaled bail (shared helper) so display here always matches the charge
  // in JobActionsContext.payBail. Memoized - calculateNetWorth walks every asset
  // collection and this screen re-renders on a 250ms cooldown interval.
  const bailCost = useMemo(
    () => computeBailCost(jailWeeks, calculateNetWorth(gameState)),
    [jailWeeks, gameState]
  );

  const handlePayBail = () => {
    if (stats.money >= bailCost) {
      payBail();
      gameAlert('Bail Posted', 'You have been released from jail!');
      if (onClose) onClose();
    } else {
      gameAlert('Not enough money', `You need ${formatMoney(bailCost)} to post bail - you have ${formatMoney(stats.money)}.`);
    }
  };

  // GUARANTEED escape valve. Bail needs money and activities need energy + the
  // weekly cooldown - so a player who is broke, out of energy, and has used
  // their activities could previously get stuck on this screen (the whole Work
  // tab is replaced by it) until they happened to advance the week from the top
  // bar. "Serve a Week" always works: it advances the week, which decrements the
  // sentence, with no cost. This is the fix for the "freezes after working 2
  // jobs" report (2 crime jobs → caught → jail with no obvious way out).
  const servingRef = useRef(false);
  const handleServeTime = () => {
    gameAlert(
      'Serve Your Time',
      `Advance one week to serve part of your sentence (${jailWeeks} week${jailWeeks !== 1 ? 's' : ''} remaining). You'll be released once it reaches zero.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Serve a Week',
          onPress: () => {
            // nextWeek is ASYNC: a sync try/catch never saw its rejection, so a
            // failed tick here was an unhandled rejection with no feedback
            // (TAB-17). Same handling as the HUD's Next Week button, and one
            // tick at a time.
            if (servingRef.current) return;
            servingRef.current = true;
            void Promise.resolve()
              .then(() => nextWeek())
              .catch((error: unknown) => {
                logger.error('Serve-a-week tick failed:', error);
                showError('weekly-interaction', 'Could not finish the weekly transition. Please try again.');
              })
              .finally(() => {
                servingRef.current = false;
              });
          },
        },
      ]
    );
  };

  const handleActivity = (activityId: string) => {
    const activity = jailActivities.find(a => a.id === activityId);
    if (!activity) return;
    
    // Check if already done this week
    const weeklyActivities = gameState.weeklyJailActivities || {};
    const currentWeek = gameState.weeksLived;
    const lastDoneWeek = weeklyActivities[activityId];
    if (lastDoneWeek === currentWeek) {
      gameAlert(
        'Activity Already Done',
        `You've already completed "${activity.name}" this week. Advance to next week to do more activities.`,
        [{ text: 'OK' }]
      );
      return;
    }
    
    // Check energy
    if (stats.energy < activity.energyCost) {
      gameAlert(
        'Not Enough Energy',
        `You need ${activity.energyCost} energy to perform this activity. You currently have ${stats.energy} energy.`
      );
      return;
    }
    
    // Check cost
    if (activity.cost && stats.money < activity.cost) {
      gameAlert(
        'Not enough money',
        `This activity costs ${formatMoney(activity.cost)} - you have ${formatMoney(stats.money)}.`
      );
      return;
    }
    
    // Check if requires minimum weeks remaining
    if (activity.requiresWeeks && jailWeeks < activity.requiresWeeks) {
      gameAlert(
        'Requirement Not Met',
        `This activity requires at least ${countOf(activity.requiresWeeks, 'week')} remaining in jail. You have ${countOf(jailWeeks, 'week')} remaining.`
      );
      return;
    }
    
    // Check cooldown
    const cooldownTime = 2000;
    const lastUsed = activityCooldowns[activityId] || 0;
    if (currentTime - lastUsed < cooldownTime) {
      const remainingTime = Math.ceil((cooldownTime - (currentTime - lastUsed)) / 1000);
      gameAlert('Cooldown', `Please wait ${countOf(remainingTime, 'second')} before trying again.`);
      return;
    }

    // Check if this activity will complete the sentence
    if (activity.sentenceReduction && jailWeeks <= activity.sentenceReduction) {
      // Be honest about chance-based activities: an escape attempt is NOT a
      // guaranteed release, so don't promise one. Surface the odds + the risk.
      const isChanceBased = typeof activity.successRate === 'number' && activity.successRate < 1;
      const riskLine = jailActivityRisk(activity);
      const confirmTitle = isChanceBased ? 'Risky Move' : 'Final Activity';
      const confirmBody = isChanceBased
        ? `${activity.name} has a ${Math.round((activity.successRate ?? 0) * 100)}% chance to get you released.${riskLine ? `\n\n${riskLine}` : ''}`
        : 'This activity will complete your sentence and release you from jail!';
      gameAlert(
        confirmTitle,
        confirmBody,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: isChanceBased ? 'Take the risk' : 'Continue',
            onPress: () => {
              setActivityCooldowns(prev => ({
                ...prev,
                [activityId]: currentTime
              }));
              const result = performJailActivity(activityId);
              if (result) {
                const title = result.success ? ' Activity Completed' : ' Activity Failed';
                gameAlert(title, result.message);
              }
            }
          }
        ]
      );
      return;
    }

    // Set cooldown
    setActivityCooldowns(prev => ({
      ...prev,
      [activityId]: currentTime
    }));

    const result = performJailActivity(activityId);
    if (result) {
      const title = result.success ? ' Activity Completed' : ' Activity Failed';
      gameAlert(title, result.message);
    }
  };

  const getActivityIcon = (activityId: string) => {
    switch (activityId) {
      case 'prison_job': return DollarSign;
      case 'library_study': return BookOpen;
      case 'prison_workshop': return Wrench;
      case 'legal_appeal': return Gavel;
      case 'good_behavior': return Shield;
      case 'prison_meditation': return Brain;
      case 'prison_exercise': return Dumbbell;
      case 'prison_yoga': return Flower2;
      default: return Zap;
    }
  };

  const getActivityColor = (activityId: string) => {
    switch (activityId) {
      case 'prison_job': return ['#10B981', '#34D399'];
      case 'library_study': return ['#8B5CF6', '#A78BFA'];
      case 'prison_workshop': return ['#F59E0B', '#FBBF24'];
      case 'legal_appeal': return [uiPalette.surface, uiPalette.lightMuted];
      case 'good_behavior': return ['#059669', '#34D399'];
      case 'prison_meditation': return ['#6366F1', '#818CF8'];
      case 'prison_exercise': return ['#EF4444', '#F87171'];
      case 'prison_yoga': return ['#EC4899', '#F472B6'];
      default: return [uiPalette.lightMuted, uiPalette.muted];
    }
  };

  const canPerformActivity = (activity: any) => {
    if (stats.energy < activity.energyCost) return false;
    if (activity.cost && stats.money < activity.cost) return false;
    if (activity.requiresEducation) {
      const hasEducation = (gameState.educations ?? []).find(e => e.id === activity.requiresEducation)?.completed;
      if (!hasEducation) return false;
    }
    // Check if requires minimum weeks remaining in jail
    if (activity.requiresWeeks && jailWeeks < activity.requiresWeeks) return false;
    
    // Check if already done this week
    const weeklyActivities = gameState.weeklyJailActivities || {};
    const currentWeek = gameState.weeksLived;
    const lastDoneWeek = weeklyActivities[activity.id];
    if (lastDoneWeek === currentWeek) return false;
    
    // Check cooldown
    const cooldownTime = 2000; // 2 seconds cooldown
    const lastUsed = activityCooldowns[activity.id] || 0;
    if (currentTime - lastUsed < cooldownTime) return false;
    
    return true;
  };

  const isActivityOnCooldown = (activityId: string) => {
    const cooldownTime = 2000;
    const lastUsed = activityCooldowns[activityId] || 0;
    return currentTime - lastUsed < cooldownTime;
  };

  const getCooldownRemaining = (activityId: string) => {
    const cooldownTime = 2000;
    const lastUsed = activityCooldowns[activityId] || 0;
    const remaining = cooldownTime - (currentTime - lastUsed);
    return Math.ceil(remaining / 1000);
  };

  const isActivityDoneThisWeek = (activityId: string) => {
    const weeklyActivities = gameState.weeklyJailActivities || {};
    const currentWeek = gameState.weeksLived;
    const lastDoneWeek = weeklyActivities[activityId];
    return lastDoneWeek === currentWeek;
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[uiPalette.surface, uiPalette.navy]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.background}
      >
        {/* Header - when shown full-screen (onClose present) clear the notch;
            inside the Work tab it sits just under the stats bar, so no big gap. */}
        <View style={[styles.header, { paddingTop: onClose ? insets.top + 12 : 14 }]}>
          <View style={styles.headerLeft}>
            <Lock size={24} color="#EF4444" />
            <Text style={styles.headerTitle}>PRISON</Text>
          </View>
          {onClose && (
            <TouchableOpacity onPress={onClose} style={styles.closeButton} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Close">
              <X size={20} color={uiPalette.white} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Prison Status */}
          <View style={styles.statusCard}>
            <LinearGradient
              colors={['#DC2626', '#EF4444']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.statusGradient}
            >
              <View style={styles.statusHeader}>
                <Calendar size={20} color={uiPalette.white} />
                <Text style={styles.statusTitle}>Sentence Status</Text>
              </View>
              <View style={styles.statusInfo}>
                <View style={styles.statusItem}>
                  <Clock size={16} color={uiPalette.white} />
                  <Text style={styles.statusText}>{countOf(jailWeeks, 'week')} remaining</Text>
                </View>
                <View style={styles.statusItem}>
                  <DollarSign size={16} color={uiPalette.white} />
                  <Text style={styles.statusText}>Bail: {formatMoney(bailCost)}</Text>
                </View>
              </View>
              {/* EDGE-4: a terminal illness's countdown is paused while jailed
                  (applyDiseases, `inJail`), and its cure lives on the Health tab
                  jail hides. Say so, or the player reads the illness as fatal. */}
              {illnessNote && <Text style={styles.statusText}>{illnessNote}</Text>}
            </LinearGradient>
          </View>

          {/* Bail Section */}
          <View style={styles.bailCard}>
            <Text style={styles.sectionTitle}>Post Bail</Text>
            <Text style={styles.sectionDescription}>
              Pay {formatMoney(bailCost)} to be released immediately
            </Text>
            <TouchableOpacity
              onPress={handlePayBail}
              disabled={stats.money < bailCost}
              style={styles.bailButton}
              accessibilityRole="button"
              accessibilityState={{ disabled: stats.money < bailCost }}
            >
              <LinearGradient
                // White label: ['#10B981', '#34D399'] measured under 3:1 end to end.
                colors={stats.money < bailCost ? [uiPalette.lightMuted, uiPalette.lightSecondary] : ['#059669', actionColors.success]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.bailButtonGradient}
              >
                <Text style={styles.bailButtonText}>
                  {stats.money < bailCost ? 'Not enough money' : `Pay bail ${formatMoney(bailCost)}`}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Always-available escape so the player can never get stuck here. */}
            <Text style={[styles.sectionDescription, styles.serveTimeHint]}>
              Can't pay bail or do activities? Just serve your time.
            </Text>
            <TouchableOpacity accessibilityRole="button" onPress={handleServeTime} style={styles.bailButton}>
              <LinearGradient
                colors={['#3B82F6', '#2563EB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.bailButtonGradient}
              >
                <View style={styles.serveTimeRow}>
                  <Clock size={16} color={uiPalette.white} />
                  <Text style={styles.bailButtonText}>Serve a Week</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Prison Food Section */}
          <View style={styles.foodSection}>
            <View style={styles.foodSectionHeader}>
              <Utensils size={20} color="#F59E0B" />
              <Text style={styles.sectionTitle}>Prison Canteen</Text>
            </View>
            <Text style={styles.sectionDescription}>
              Buy food to restore health and happiness. Prices are 2x inflated in prison, and benefits are reduced.
            </Text>
            
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              style={styles.foodScrollView}
              contentContainerStyle={styles.foodScrollContent}
            >
              {foods.slice(0, 6).map(food => {
                // Prison price/restores (2x price, reduced benefits) and the
                // weekly satiety curve - the same helpers the purchase uses,
                // so the card shows exactly what a tap applies.
                const base = prisonFoodBase(food, economy?.priceIndex || 1);
                const price = base.price;
                const canAfford = stats.money >= price;
                const eaten = gameState.weeklyFoodPurchases;
                const healthRestore = scaledFoodRestore(base.health, eaten);
                const happinessRestore = scaledFoodRestore(base.happiness, eaten);
                const energyRestore = scaledFoodRestore(base.energy, eaten);
                
                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={food.id}
                    onPress={() => {
                      if (!canAfford) {
                        gameAlert('Not enough money', `You need ${formatMoney(price)} to buy ${food.name} - you have ${formatMoney(stats.money)}.`);
                        return;
                      }
                      // One pure resolution, run on the snapshot for the toast
                      // and inside the updater for the commit (the market's
                      // C-9 shape): it re-checks affordability against prev,
                      // so a same-batch double tap cannot buy a free meal, and
                      // it applies the satiety and happiness curves (CMP-12).
                      const preview = resolvePrisonFoodPurchase(gameState, food.id);
                      if (!preview.ok) return;
                      setGameState(prev => resolvePrisonFoodPurchase(prev, food.id).next);
                      const hint = satietyHint(preview.purchasesAfter);
                      gameAlert(
                        'Food Purchased',
                        `You ate ${food.name}!\n+${preview.applied.health} Health\n+${preview.applied.happiness} Happiness\n+${preview.applied.energy} Energy${hint ? `\n\n${hint}` : ''}`
                      );
                    }}
                    disabled={!canAfford}
                    style={styles.foodCard}
                  >
                    <LinearGradient
                      colors={canAfford ? [uiPalette.surface, uiPalette.slate] : [uiPalette.navy, uiPalette.surface]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.foodCardGradient}
                    >
                      <View style={styles.foodCardHeader}>
                        <Utensils size={16} color={canAfford ? '#F59E0B' : uiPalette.lightMuted} />
                        <Text style={[styles.foodPrice, !canAfford && styles.disabledText]}>
                          {formatMoney(price)}
                        </Text>
                      </View>
                      
                      <Text style={[styles.foodName, !canAfford && styles.disabledText]}>
                        {food.name}
                      </Text>
                      
                      <View style={styles.foodBenefits}>
                        <View style={styles.foodBenefitItem}>
                          <Heart size={12} color="#EF4444" />
                          <Text style={styles.foodBenefitText}>+{healthRestore}</Text>
                        </View>
                        <View style={styles.foodBenefitItem}>
                          <TrendingUp size={12} color="#10B981" />
                          <Text style={styles.foodBenefitText}>+{happinessRestore}</Text>
                        </View>
                        <View style={styles.foodBenefitItem}>
                          <Zap size={12} color="#FCD34D" />
                          <Text style={styles.foodBenefitText}>+{energyRestore}</Text>
                        </View>
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Prison Activities */}
          <View style={styles.activitiesSection}>
            <Text style={styles.sectionTitle}>Prison Activities</Text>
            <Text style={styles.sectionDescription}>
              Each activity can be done once per week. Advance to next week to do more activities.
            </Text>

            <View style={styles.activitiesGrid}>
              {jailActivities.map(activity => {
                const Icon = getActivityIcon(activity.id);
                const colors = getActivityColor(activity.id);
                const canPerform = canPerformActivity(activity);
                const onCooldown = isActivityOnCooldown(activity.id);
                const doneThisWeek = isActivityDoneThisWeek(activity.id);

                return (
                  <TouchableOpacity accessibilityRole="button"
                    key={activity.id}
                    onPress={() => handleActivity(activity.id)}
                    style={styles.activityCard}
                  >
                    <LinearGradient
                      colors={canPerform && !onCooldown && !doneThisWeek ? (colors as [string, string]) : [uiPalette.slate, uiPalette.surface] as [string, string]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.activityGradient}
                    >
                      <View style={styles.activityHeader}>
                        <Icon size={20} color={canPerform && !onCooldown && !doneThisWeek ? uiPalette.white : uiPalette.lightMuted} />
                        <View style={styles.energyCost}>
                          <Zap size={12} color={canPerform && !onCooldown && !doneThisWeek ? uiPalette.white : uiPalette.lightMuted} />
                          <Text style={[styles.energyText, (!canPerform || onCooldown || doneThisWeek) && styles.disabledText]}>
                            {activity.energyCost}
                          </Text>
                        </View>
                      </View>
                      
                      <Text style={[styles.activityName, (!canPerform || onCooldown || doneThisWeek) && styles.disabledText]}>
                        {activity.name}
                      </Text>
                      
                      <Text style={[styles.activityDescription, (!canPerform || onCooldown || doneThisWeek) && styles.disabledText]}>
                        {activity.description}
                      </Text>

                      {/* Cooldown indicator */}
                      {onCooldown && (
                        <View style={styles.cooldownIndicator}>
                          <Clock size={12} color="#FCD34D" />
                          <Text style={styles.cooldownText}>
                            {getCooldownRemaining(activity.id)}s
                          </Text>
                        </View>
                      )}

                      {/* Done this week indicator */}
                      {doneThisWeek && (
                        <View style={styles.doneThisWeekIndicator}>
                          <Calendar size={12} color="#10B981" />
                          <Text style={styles.doneThisWeekText}>
                            Done this week
                          </Text>
                        </View>
                      )}

                      <View style={styles.activityRewards}>
                        {activity.payment ? (
                          <View style={styles.rewardItem}>
                            <DollarSign size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>+{formatMoney(activity.payment)}</Text>
                          </View>
                        ) : null}
                        {activity.sentenceReduction && (
                          <View style={styles.rewardItem}>
                            <Shield size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>
                              {/* A "release" activity (e.g. escape/parole) uses a
                                  huge reduction as a sentinel - show "Release",
                                  not a nonsensical "-99w". */}
                              {activity.sentenceReduction >= jailWeeks
                                ? 'Release'
                                : `-${activity.sentenceReduction}w`}
                            </Text>
                          </View>
                        )}
                        {activity.fitnessGain && (
                          <View style={styles.rewardItem}>
                            <TrendingUp size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>+{activity.fitnessGain} Fitness</Text>
                          </View>
                        )}
                        {activity.healthGain && (
                          <View style={styles.rewardItem}>
                            <Heart size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>+{activity.healthGain} Health</Text>
                          </View>
                        )}
                        {activity.happinessGain && (
                          <View style={styles.rewardItem}>
                            <Smile size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>+{activity.happinessGain} Happiness</Text>
                          </View>
                        )}
                        {activity.reputationGain && (
                          <View style={styles.rewardItem}>
                            <Shield size={12} color={uiPalette.white} />
                            <Text style={styles.rewardText}>+{activity.reputationGain} Rep</Text>
                          </View>
                        )}
                      </View>

                      {activity.cost ? (
                        <View style={styles.costIndicator}>
                          <Text style={styles.costText}>Cost: {formatMoney(activity.cost)}</Text>
                        </View>
                      ) : null}
                    </LinearGradient>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Prison Stats */}
          <View style={styles.statsCard}>
            <Text style={styles.sectionTitle}>Prison Stats</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <BarChart3 size={16} color="#10B981" />
                <Text style={styles.statLabel}>Energy</Text>
                <Text style={styles.statValue}>{Math.round(stats.energy)}/100</Text>
              </View>
              <View style={styles.statItem}>
                <Heart size={16} color="#EF4444" />
                <Text style={styles.statLabel}>Health</Text>
                <Text style={styles.statValue}>{Math.round(stats.health)}/100</Text>
              </View>
              <View style={styles.statItem}>
                <TrendingUp size={16} color="#3B82F6" />
                <Text style={styles.statLabel}>Fitness</Text>
                <Text style={styles.statValue}>{Math.round(stats.fitness ?? 0)}/100</Text>
              </View>
              <View style={styles.statItem}>
                <DollarSign size={16} color="#F59E0B" />
                <Text style={styles.statLabel}>Money</Text>
                <Text style={styles.statValue}>{formatMoney(stats.money)}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  background: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    // paddingTop is set dynamically (safe-area aware) on the element.
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.slate,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    ...tier1Title,
    color: uiPalette.white,
    marginLeft: 10,
  },
  closeButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  statusCard: {
    marginTop: 20,
    borderRadius: 12,
    overflow: 'hidden',
  },
  statusGradient: {
    padding: 20,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  statusTitle: {
    ...tier2,
    color: uiPalette.white,
    marginLeft: 10,
  },
  statusInfo: {
    gap: 10,
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: fontScale(16),
    color: uiPalette.white,
    marginLeft: 8,
  },
  bailCard: {
    backgroundColor: uiPalette.surface,
    borderRadius: 12,
    padding: 20,
    marginTop: 20,
    borderWidth: 1,
    borderColor: uiPalette.slate,
  },
  sectionTitle: {
    ...tier2,
    color: uiPalette.white,
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: fontScale(14),
    color: uiPalette.muted,
    marginBottom: 15,
    lineHeight: fontScale(20),
  },
  bailButton: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  bailButtonGradient: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  bailButtonText: {
    fontSize: fontScale(16),
    fontWeight: 'bold',
    color: uiPalette.white,
  },
  serveTimeHint: {
    marginTop: 14,
    marginBottom: 10,
  },
  serveTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activitiesSection: {
    marginTop: 20,
  },
  activitiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 15,
  },
  activityCard: {
    width: '48%',
    marginBottom: 15,
    borderRadius: 12,
    overflow: 'hidden',
  },
  activityGradient: {
    padding: 15,
    minHeight: 140,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  energyCost: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  energyText: {
    fontSize: fontScale(12),
    color: uiPalette.white,
    marginLeft: 4,
  },
  activityName: {
    fontSize: fontScale(14),
    fontWeight: 'bold',
    color: uiPalette.white,
    marginBottom: 6,
  },
  activityDescription: {
    fontSize: fontScale(11),
    color: uiPalette.line,
    marginBottom: 10,
    lineHeight: fontScale(14),
  },
  activityRewards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  rewardText: {
    fontSize: fontScale(10),
    color: uiPalette.white,
    marginLeft: 2,
  },
  costIndicator: {
    position: 'absolute',
    bottom: 8,
    right: 8,
  },
  costText: {
    fontSize: fontScale(10),
    color: '#FCD34D',
    fontWeight: 'bold',
  },
  disabledText: {
    color: uiPalette.lightMuted,
  },
  cooldownIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cooldownText: {
    fontSize: fontScale(10),
    color: '#FCD34D',
    marginLeft: 4,
  },
  doneThisWeekIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  doneThisWeekText: {
    fontSize: fontScale(10),
    color: '#10B981',
    marginLeft: 4,
    fontWeight: 'bold',
  },
  statsCard: {
    backgroundColor: uiPalette.surface,
    borderRadius: 12,
    padding: 20,
    marginTop: 20,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: uiPalette.slate,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 15,
  },
  statItem: {
    width: '48%',
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: uiPalette.slate,
    borderRadius: 8,
    marginBottom: 10,
  },
  statLabel: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
    marginTop: 4,
  },
  statValue: {
    fontSize: fontScale(14),
    fontWeight: 'bold',
    color: uiPalette.white,
    marginTop: 2,
  },
  foodSection: {
    marginTop: 20,
  },
  foodSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  foodScrollView: {
    marginTop: 15,
  },
  foodScrollContent: {
    paddingRight: 20,
  },
  foodCard: {
    width: 140,
    marginRight: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  foodCardGradient: {
    padding: 12,
    minHeight: 120,
  },
  foodCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  foodPrice: {
    fontSize: fontScale(14),
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  foodName: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.white,
    marginBottom: 10,
  },
  foodBenefits: {
    gap: 6,
  },
  foodBenefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  foodBenefitText: {
    fontSize: fontScale(11),
    color: uiPalette.white,
    marginLeft: 4,
    fontWeight: '500',
  },
});

