import { accent, uiPalette, withAlpha } from '@/lib/config/theme';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { X, TrendingUp, TrendingDown, DollarSign, ArrowUp, ArrowDown, Sparkles } from 'lucide-react-native';
import type { EnhancedEventChoice, EventChoice } from '@/lib/events/engine';
import { useGameState, useGameActions } from '@/contexts/GameContext';
import { SEASONAL_EVENT_IDS } from '@/lib/events/seasonalEvents';
import { modalEvents } from '@/lib/events/routing';
import { getCurrentEconomicState } from '@/lib/events/economyEvents';
import { resolveEventMoney } from '@/lib/events/moneyScaling';
import { choiceAvailability } from '@/lib/events/choiceAffordability';
import {
  EVENT_TONE_COLOR,
  SPECIAL_EFFECT_LABELS,
  eventChoiceChips,
  eventStageArt,
  vitalsTouched,
  type EffectChip,
  type EventTone,
} from '@/lib/events/eventStage';
import { netWorth } from '@/lib/progress/achievements';
import { kicker } from '@/lib/config/hierarchy';
import { DIRECTION_COLOR } from '@/lib/config/statIdentity';
import type { GameState } from '@/contexts/game/types';
import { logger } from '@/utils/logger';
import { formatMoney } from '@/utils/moneyFormatting';
import { setRingPreview } from '@/utils/ringPreview';
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';
import { useChoiceOutcomeCue } from '@/hooks/useChoiceOutcomeCue';

import Sheet from '@/components/ui/Sheet';
import MotionPressable from '@/components/ui/MotionPressable';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/** Net worth for the money-preview scaling; a throw must not blank the modal. */
function safeNetWorth(state: GameState): number {
  try {
    return netWorth(state);
  } catch {
    return 0;
  }
}

/**
 * How long a choice tap may leave its event still pending before the modal
 * offers the "skip this event" escape. `resolveEvent` removes the event in the
 * same updater that applies the choice, so a healthy resolve clears it on the
 * next render; still being here after this long means the resolve threw (its
 * updater returns `prev` on error) and the event can never be answered.
 */
export const EVENT_RESOLVE_STALL_MS = 1500;
const log = logger.scope('WeeklyEventModal');

/** Effect chip colours: the shared direction pair, and amber for a gamble. */
const CHIP_COLOR: Record<EffectChip['tone'], string> = {
  positive: DIRECTION_COLOR.positive,
  negative: DIRECTION_COLOR.negative,
  uncertain: accent.warning,
};

/**
 * The weekly event sheet (immersive Stage 5, S1 N5). A bottom Sheet with the
 * event's category object on a card-size stage, the type as a kicker in its
 * semantic colour, the prose, and one full-width row per choice carrying its
 * OWN effect chips - the separate "Choice effects" block that made the player
 * read every option twice is gone. Pressing in on a choice lights the HUD
 * rings it touches (`utils/ringPreview.ts`).
 */
export default function WeeklyEventModal() {
  const { gameState, setGameState } = useGameState();
  const { resolveEvent, saveGame } = useGameActions();
  // The choice's second beat (IM1-08): the committed result picks the cue.
  const armOutcome = useChoiceOutcomeCue(gameState, safeNetWorth);

  // CRASH FIX: Safe array access - prevent crash if pendingEvents is empty/undefined.
  //
  // `modalEvents` rather than `pendingEvents[0]`: letter-shaped events are routed
  // to the mail app and must not also appear here. Reading the raw array would
  // show a jury summons in a blocking modal AND in the inbox, and the dismiss
  // below would then remove whichever event happened to be first.
  const modalQueue = modalEvents(gameState);
  const event = modalQueue.length > 0 ? modalQueue[0] : null;

  // Optional-chain `pets`: a save predating the field leaves it undefined, and
  // this modal mounts outside the home ErrorBoundary on any weekly event.
  const pet = event ? gameState.pets?.find(p => p.id === event.relationId) : undefined;

  // Emergency dismiss - clears the current event WITHOUT applying a choice.
  //
  // It is reachable ONLY for an event that cannot be answered: a malformed one
  // (no choices; auto-dismissed in the effect below) or one whose resolve
  // failed (see `stalledEventId`). It used to sit behind an always-visible
  // corner X and the Android back gesture, which made every event - lawsuits,
  // fines, bills, the steps of a multi-week arc - skippable for free (CMP-1).
  // The design intent elsewhere is that the choices ARE the way out: the Life
  // Moment card has no X or backdrop tap for the same reason, and
  // `choiceAvailability` guarantees at least one choice is always selectable,
  // so a valid event can never trap the player.
  const handleEmergencyDismiss = useCallback(() => {
    log.warn('Emergency dismiss triggered for event:', { eventId: event?.id });
    // Remove BY ID, not by index. `slice(1)` assumed the visible event was
    // always `pendingEvents[0]`, which stopped being true the moment some events
    // were routed elsewhere - it would have dismissed a mail letter instead.
    setGameState(prev => ({
      ...prev,
      pendingEvents: (prev.pendingEvents ?? []).filter(e => e?.id !== event?.id),
    }));
    saveGame();
  }, [setGameState, saveGame, event?.id]);

  // The event id a choice was tapped on, and the event id whose resolve has
  // been pending for longer than EVENT_RESOLVE_STALL_MS. Only the second one
  // reveals the escape hatch.
  const [attemptedEventId, setAttemptedEventId] = useState<string | null>(null);
  const [stalledEventId, setStalledEventId] = useState<string | null>(null);
  const eventId = event?.id;
  // A new event at the head of the queue starts with no attempt on record, so
  // a template that fires again weeks later does not inherit an old tap. Any
  // ring preview from the previous event's press goes with it.
  useEffect(() => {
    setAttemptedEventId(null);
    setStalledEventId(null);
    setRingPreview(null);
  }, [eventId]);
  useEffect(() => {
    if (!eventId || attemptedEventId !== eventId) return undefined;
    // Cleared by the cleanup when the event leaves the queue (the normal case).
    const timer = setTimeout(() => setStalledEventId(eventId), EVENT_RESOLVE_STALL_MS);
    return () => clearTimeout(timer);
  }, [attemptedEventId, eventId]);
  const canEscape = !!eventId && stalledEventId === eventId;

  // The HUD preview never outlives the sheet, whichever way it leaves.
  useEffect(() => () => setRingPreview(null), []);

  // A malformed event (no choices) cannot be answered, so it is cleared - in
  // an effect, not during render: dismissing calls setGameState + saveGame,
  // and a provider update from inside render is a React error that StrictMode
  // or a discarded concurrent render can double-fire (CMP-3).
  const isMalformed = !!event && (!Array.isArray(event.choices) || event.choices.length === 0);
  useEffect(() => {
    if (!isMalformed) return;
    log.error('Event has no valid choices, auto-dismissing:', eventId);
    handleEmergencyDismiss();
  }, [isMalformed, eventId, handleEmergencyDismiss]);

  // Safe resolve handler with error catching
  const resolvingRef = useRef<Set<string>>(new Set());
  const handleResolveEvent = useCallback((eventId: string, choiceId: string) => {
    const resolutionKey = `${eventId}_${choiceId}`;
    setRingPreview(null);

    // Prevent duplicate calls
    if (resolvingRef.current.has(resolutionKey)) {
      log.warn('Event resolution already in progress, skipping duplicate call', { eventId, choiceId });
      return;
    }

    resolvingRef.current.add(resolutionKey);

    setAttemptedEventId(eventId);
    try {
      log.info('Resolving event', { eventId, choiceId });
      resolveEvent(eventId, choiceId);

      // Remove from pending after a short delay to allow state update
      setTimeout(() => {
        resolvingRef.current.delete(resolutionKey);
      }, 100);
    } catch (error) {
      log.error('Error resolving event:', error);
      resolvingRef.current.delete(resolutionKey);
      // If resolve fails, dismiss the event to prevent being stuck
      handleEmergencyDismiss();
    }
  }, [resolveEvent, handleEmergencyDismiss]);

  if (!event) return null;

  // Malformed events are cleared by the effect above; render nothing meanwhile.
  if (isMalformed) return null;

  // Check if this is an economic event
  const economicEventIds = [
    'economic_recession', 'economic_boom', 'market_crash', 'inflation_spike', 'job_market_shift'
  ];
  const isEconomicEvent = economicEventIds.includes(event.id);

  // Check if this is a personal crisis event
  // Note: investment_opportunity / job_offer are classified 'good' in
  // getEventType() below, so they don't belong here (avoids dead overlap).
  const personalCrisisEventIds = [
    'medical_emergency', 'identity_theft', 'card_fraud',
    'relationship_crisis', 'legal_issue'
  ];
  const isPersonalCrisisEvent = personalCrisisEventIds.includes(event.id);

  const isSeasonalEvent = SEASONAL_EVENT_IDS.has(event.id);
  const worth = safeNetWorth(gameState);

  // Determine event type for the kicker and the stage pool.
  // Green (good): seasonal events, economic boom, good events
  // Yellow (warning): personal crisis that aren't too bad, warnings
  // Red (bad): recession, market crash, medical emergency, etc.
  const getEventType = (): EventTone => {
    // Good events (green)
    if (isSeasonalEvent) return 'good';
    if (event.id === 'economic_boom') return 'good';
    if (event.id === 'lottery_win' || event.id === 'found_wallet' || event.id === 'charity_event' ||
      event.id === 'job_bonus' || event.id === 'investment_opportunity' || event.id === 'job_offer') {
      return 'good';
    }

    // Bad events (red)
    if (event.id === 'economic_recession' || event.id === 'market_crash' || event.id === 'inflation_spike') {
      return 'bad';
    }
    if (event.id === 'medical_emergency' || event.id === 'identity_theft' || event.id === 'card_fraud' || event.id === 'legal_issue' ||
      event.id === 'burglary' || event.id === 'police_raid' || event.id === 'court_trial') {
      return 'bad';
    }

    // Every choice is pure upside (a winning scratch ticket, a lucky feeling):
    // that is good news whatever its id. The id lists above cover a handful of
    // templates out of hundreds, so before this a windfall fell through to the
    // amber "Heads Up" warning header (tester pass, 2026-10-10). Read from the
    // same effects the choice chips show, so kicker and chips can never
    // disagree. A rolled (`outcomeHidden`) choice is never "known upside":
    // reading its effects here would turn the kicker into the answer the chips
    // hide ("Good News" only when the gamble had already won).
    if (event.choices.length > 0 && event.choices.every((choice) => {
      if (choice.outcomeHidden) return false;
      const effects = choice.effects || {};
      const special = SPECIAL_EFFECT_LABELS[choice.special ?? ''];
      return resolveEventMoney(effects, worth) >= 0
        && Object.values(effects.stats || {}).every((v) => (v as number) >= 0)
        && (effects.relationship || 0) >= 0
        && (effects.campaignFunds || 0) >= 0
        && (!effects.karma || effects.karma.amount >= 0)
        && (!special || special.positive);
    })) {
      return 'good';
    }

    // Warning events (yellow) - everything else
    return 'warning';
  };

  const eventType = getEventType();
  const tone = EVENT_TONE_COLOR[eventType];
  const kickerText = eventType === 'good'
    ? (isSeasonalEvent ? 'Seasonal Event' : 'Good News')
    : eventType === 'bad'
      ? (isEconomicEvent ? 'Economic Event' : 'Bad News')
      : (isPersonalCrisisEvent ? 'Personal Crisis' : 'Heads Up');
  const stageArt = studioNightArt[eventStageArt(event)];

  // Which choices the wallet can cover - the same helper `resolveEvent`
  // re-checks with, so a button is enabled exactly when the resolver would
  // accept it. At least one choice is always selectable (see the helper).
  const availabilityById = new Map(
    choiceAvailability(event.choices, gameState.stats?.money ?? 0, worth).map((row) => [row.id, row]),
  );

  return (
    // Sheet owns scrim, surface, top highlight and motion (Stage 2 S2D).
    // Android back answers nothing - a choice is the way out (CMP-1). It
    // only dismisses once a resolve has visibly failed (`dismissible` is
    // `canEscape`); a tap outside never dismisses, and the swipe is off
    // with it.
    <Sheet
      visible
      onClose={handleEmergencyDismiss}
      variant="bottom"
      dismissible={canEscape}
      dismissOnScrim={false}
      hideCloseButton
      scrollable={false}
      flush
      maxHeightFraction={0.86}
      // Dark in both themes: the content is light-on-dark and the stage is
      // dark-designed.
      surface="dark"
      testID="weekly-event-sheet"
    >
      {/* Escape hatch - shown only when a choice was tapped and the event
          is still here (the resolve failed), so a broken event can never
          soft-lock the game while a valid one cannot be skipped for free. */}
      {canEscape && (
        <Pressable
          style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]}
          onPress={handleEmergencyDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Skip this event"
        >
          <X size={scale(18)} color={uiPalette.secondary} />
        </Pressable>
      )}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        <HeroStage
          source={stageArt.base}
          size="card"
          hue={tone.hue}
          testID="weekly-event-stage"
        />

        <Text style={[styles.kicker, { color: tone.kicker }]} testID="weekly-event-kicker">
          {kickerText}
        </Text>

        {/* Rarity find - display-only, stamped from the template at pick time.
            The discovery beat: a secret or a narrative one-shot should FEEL
            like a needle found, not read identically to a parking ticket. */}
        {event.rarity && (
          <View
            style={[
              styles.rarityChip,
              event.rarity === 'legendary' ? styles.rarityLegendary : styles.rarityRare,
            ]}
          >
            <Sparkles size={scale(12)} color={event.rarity === 'legendary' ? accent.gold : accent.premiumText} />
            <Text
              style={[
                styles.rarityText,
                { color: event.rarity === 'legendary' ? accent.gold : accent.premiumText },
              ]}
            >
              {event.rarity === 'legendary' ? 'Legendary event' : 'Rare event'}
            </Text>
          </View>
        )}

        <Text style={styles.notificationDescription}>
          {event.description || 'An event has occurred.'}
        </Text>

        {/* Show economic event effects */}
        {isEconomicEvent && (() => {
          const econState = getCurrentEconomicState(gameState);
          if (econState && event.id !== 'economic_event_end') {
            // Calculate percentage changes correctly (multiplier - 1, then * 100)
            const incomeChangePercent = ((econState.modifiers.incomeMultiplier - 1) * 100);
            const volatilityChangePercent = ((econState.modifiers.stockVolatility - 1) * 100);
            const jobChangePercent = ((econState.modifiers.jobAvailability - 1) * 100);

            // Format with proper sign and no decimal places
            const signed = (n: number) => (n >= 0 ? `+${n.toFixed(0)}` : n.toFixed(0));

            // Calculate weeks remaining: duration - (current week - start week)
            const weeksInState = gameState.weeksLived - econState.stateStartWeek;
            const weeksRemaining = Math.max(0, econState.stateDuration - weeksInState);

            return (
              <View style={styles.infoPanel}>
                <Text style={styles.infoPanelTitle}>
                  Economic Effects (Active for {weeksRemaining} more week{weeksRemaining !== 1 ? 's' : ''}):
                </Text>
                <View style={styles.economicStats}>
                  <View style={styles.economicStat}>
                    <DollarSign size={scale(15)} color={incomeChangePercent < 0 ? accent.dangerText : accent.success} />
                    <Text style={styles.economicStatText}>
                      Income: {signed(incomeChangePercent)}%
                    </Text>
                  </View>
                  <View style={styles.economicStat}>
                    <TrendingUp size={scale(15)} color={accent.warning} />
                    <Text style={styles.economicStatText}>
                      Stock Volatility: {signed(volatilityChangePercent)}%
                    </Text>
                  </View>
                  <View style={styles.economicStat}>
                    <TrendingDown size={scale(15)} color={jobChangePercent < 0 ? accent.dangerText : accent.success} />
                    <Text style={styles.economicStatText}>
                      Job Availability: {signed(jobChangePercent)}%
                    </Text>
                  </View>
                </View>
              </View>
            );
          }
          return null;
        })()}

        {pet && (
          <View style={styles.infoPanel}>
            <Text style={styles.petText}>
              {pet.name} - Hunger {pet.hunger} • Happiness {pet.happiness}
            </Text>
          </View>
        )}

        <View style={styles.choicesContainer}>
          {event.choices.map((choice, index) => {
            const enhancedChoice = choice as EnhancedEventChoice;
            const availability = availabilityById.get(choice.id);
            const disabled = availability ? !availability.selectable : false;
            // Disabled: what it would take. Selectable but not affordable: the
            // nothing-else-is-affordable fallback, which takes what you have.
            const note = availability && !availability.affordable
              ? (disabled ? `Need ${formatMoney(availability.cost)}` : 'Takes what you have')
              : undefined;
            // The SAME chips the old preview block listed, now on the row
            // they describe, so nothing is read twice.
            const chips = eventChoiceChips(choice, { netWorth: worth, stats: gameState.stats });

            return (
              <MotionPressable
                key={choice.id || `choice-${index}`}
                style={styles.choiceRow}
                onPress={() => {
                  armOutcome(`${event.id}:${choice.id}`, (s) => !(s.pendingEvents ?? []).some((e) => e?.id === event.id));
                  handleResolveEvent(event.id, choice.id);
                }}
                // Reigns-style preview: the HUD rings this choice touches
                // light while it is held, and go dark on release. The press
                // itself ticks (`select`); the outcome cues on resolve.
                onPressIn={() => {
                  cue('select');
                  setRingPreview(vitalsTouched(choice));
                }}
                onPressOut={() => setRingPreview(null)}
                disabled={disabled}
                // A choice you cannot afford says no in its body (IM1-02).
                onDisabledPress={() => signalRefusal({ key: `event-choice:${choice.id}` })}
                accessibilityRole="button"
                accessibilityLabel={choiceAccessibilityLabel(choice, enhancedChoice, chips, note)}
                accessibilityState={{ disabled }}
                testID={`weekly-event-choice-${choice.id}`}
              >
                {renderChoiceInner(choice, enhancedChoice, chips, note)}
              </MotionPressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/**
 * What a screen reader hears for a choice. An explicit label replaces the
 * row's child text, so it must carry everything the row SHOWS - the effect
 * chips, the gain/loss tradeoffs and the impact tag included - or a VoiceOver
 * player picks on the title alone while a sighted one sees the consequences.
 */
function choiceAccessibilityLabel(
  choice: Pick<EventChoice, 'text'>,
  enhancedChoice: EnhancedEventChoice,
  chips: readonly EffectChip[],
  note?: string,
): string {
  const parts = [choice.text || 'Continue'];
  if (note) parts.push(note);
  if (chips.length > 0) parts.push(chips.map((c) => c.text).join(', '));
  const gains = enhancedChoice.tradeoffs?.gain ?? [];
  const losses = enhancedChoice.tradeoffs?.lose ?? [];
  if (gains.length > 0) parts.push(`You gain ${gains.map((g) => g.label).join(', ')}`);
  if (losses.length > 0) parts.push(`You lose ${losses.map((l) => l.label).join(', ')}`);
  if (enhancedChoice.emotionalImpact) {
    const impact = enhancedChoice.emotionalImpact === 'high' ? 'High' : enhancedChoice.emotionalImpact === 'medium' ? 'Medium' : 'Low';
    parts.push(`${impact} impact`);
  }
  return parts.join('. ');
}

/**
 * A choice row: the label, left-aligned and filling the row, then its own
 * effect chips, then the optional tradeoff and emotional-impact readouts.
 */
function renderChoiceInner(
  choice: Pick<EventChoice, 'text'>,
  enhancedChoice: EnhancedEventChoice,
  chips: readonly EffectChip[],
  note?: string,
) {
  return (
    <>
      <View style={styles.choiceContent}>
        <Text style={[styles.choiceText, styles.secondaryChoiceText]}>
          {choice.text || 'Continue'}
        </Text>
      </View>
      {note ? (
        <Text style={[styles.choiceNote, styles.secondaryChoiceText]}>
          {note}
        </Text>
      ) : null}

      {chips.length > 0 ? (
        <View style={styles.chipRow} testID="weekly-event-choice-chips">
          {chips.map((chip) => (
            <View
              key={chip.key}
              style={[
                styles.effectBadge,
                {
                  backgroundColor: withAlpha(CHIP_COLOR[chip.tone], 0.18),
                  borderColor: withAlpha(CHIP_COLOR[chip.tone], 0.55),
                },
              ]}
            >
              <Text style={styles.effectBadgeText}>{chip.text}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Tradeoff Display - shows gains and losses */}
      {enhancedChoice.tradeoffs && (
        <View style={styles.tradeoffContainer}>
          {enhancedChoice.tradeoffs.gain.length > 0 && (
            <View style={styles.gainContainer}>
              <Text style={styles.tradeoffLabel}>You gain:</Text>
              {enhancedChoice.tradeoffs.gain.map((gain, i) => (
                <View key={i} style={styles.tradeoffItem}>
                  <ArrowUp size={scale(13)} color={accent.success} />
                  <Text style={[styles.tradeoffText, { color: accent.success }]}>{gain.label}</Text>
                </View>
              ))}
            </View>
          )}

          {enhancedChoice.tradeoffs.lose.length > 0 && (
            <View style={styles.loseContainer}>
              <Text style={styles.tradeoffLabel}>You lose:</Text>
              {enhancedChoice.tradeoffs.lose.map((loss, i) => (
                <View key={i} style={styles.tradeoffItem}>
                  <ArrowDown size={scale(13)} color={accent.dangerText} />
                  <Text style={[styles.tradeoffText, { color: accent.dangerText }]}>{loss.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Emotional Impact Indicator */}
      {enhancedChoice.emotionalImpact && (
        <View style={styles.emotionalIndicator}>
          <Text style={styles.emotionalText}>
            {enhancedChoice.emotionalImpact === 'high' ? 'High Impact' :
              enhancedChoice.emotionalImpact === 'medium' ? 'Medium Impact' :
                'Low Impact'}
          </Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  closeButton: {
    position: 'absolute',
    top: scale(12),
    right: scale(12),
    zIndex: 10,
    width: scale(30),
    height: scale(30),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: scale(15),
    backgroundColor: withAlpha(uiPalette.muted, 0.14),
  },
  scrollView: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: responsiveSpacing.lg,
    paddingTop: verticalScale(8),
    paddingBottom: responsiveSpacing.lg,
  },
  kicker: {
    ...kicker,
    marginTop: verticalScale(4),
    marginBottom: verticalScale(8),
  },
  rarityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: scale(5),
    paddingHorizontal: scale(9),
    paddingVertical: scale(4),
    borderRadius: scale(8),
    borderWidth: 1,
    marginBottom: scale(10),
  },
  rarityRare: {
    backgroundColor: withAlpha(accent.premiumText, 0.12),
    borderColor: withAlpha(accent.premiumText, 0.4),
  },
  rarityLegendary: {
    backgroundColor: withAlpha(accent.gold, 0.12),
    borderColor: withAlpha(accent.gold, 0.4),
  },
  rarityText: {
    fontSize: fontScale(12),
    fontWeight: '600',
  },
  notificationDescription: {
    fontSize: fontScale(16),
    color: uiPalette.lightSurface,
    textAlign: 'left',
    lineHeight: fontScale(23),
    marginBottom: verticalScale(18),
  },
  // Shared sub-panel (economic effects, pet status).
  infoPanel: {
    backgroundColor: withAlpha(uiPalette.navy, 0.55),
    borderRadius: responsiveBorderRadius.lg,
    padding: responsiveSpacing.md,
    marginBottom: verticalScale(16),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(uiPalette.muted, 0.22),
  },
  infoPanelTitle: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.paper,
    marginBottom: verticalScale(8),
  },
  economicStats: {
    gap: verticalScale(6),
  },
  economicStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
  },
  economicStatText: {
    fontSize: fontScale(13),
    color: uiPalette.secondary,
  },
  petText: {
    textAlign: 'left',
    color: uiPalette.lightSurface,
    fontSize: fontScale(14),
  },
  choicesContainer: {
    gap: verticalScale(10),
  },
  // A full-width, left-aligned row. Full hairline border on all four sides
  // (Hard Rule #7); no shadow inside the sheet (SYSTEM §5.1 nesting rule).
  choiceRow: {
    paddingVertical: verticalScale(14),
    paddingHorizontal: responsiveSpacing.md,
    gap: verticalScale(8),
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(uiPalette.muted, 0.25),
    borderRadius: responsiveBorderRadius.lg,
  },
  choiceNote: {
    fontSize: fontScale(12),
    fontWeight: '600',
    textAlign: 'left',
  },
  // The label reads as one left-aligned row. A centred label drifted away
  // from its row start whenever it wrapped (VIS2-30).
  choiceContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: scale(8),
  },
  choiceText: {
    fontSize: fontScale(16),
    fontWeight: '600',
    textAlign: 'left',
    flex: 1,
    minWidth: 0,
  },
  secondaryChoiceText: {
    color: uiPalette.lightSurface,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(6),
  },
  effectBadge: {
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(4),
    borderRadius: responsiveBorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  effectBadgeText: {
    fontSize: fontScale(13),
    fontWeight: '600',
    color: uiPalette.white,
  },
  tradeoffContainer: {
    marginTop: verticalScale(4),
    paddingTop: verticalScale(10),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(uiPalette.white, 0.14),
    gap: verticalScale(8),
  },
  gainContainer: {
    gap: verticalScale(4),
    marginBottom: verticalScale(4),
  },
  loseContainer: {
    gap: verticalScale(4),
  },
  tradeoffLabel: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.secondary,
    marginBottom: verticalScale(4),
  },
  tradeoffItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    marginLeft: scale(4),
  },
  tradeoffText: {
    fontSize: fontScale(12),
    fontWeight: '600',
  },
  emotionalIndicator: {
    marginTop: verticalScale(4),
    paddingTop: verticalScale(8),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(uiPalette.white, 0.14),
  },
  emotionalText: {
    fontSize: fontScale(11),
    color: uiPalette.muted,
    textAlign: 'left',
    fontStyle: 'italic',
  },
});
