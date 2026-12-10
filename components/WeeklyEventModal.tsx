import { uiPalette } from '@/lib/config/theme';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView, Dimensions } from 'react-native';
import { AlertCircle, CheckCircle, Circle, XCircle, Leaf, Sun, Snowflake, X, TrendingUp, TrendingDown, DollarSign, ArrowUp, ArrowDown, Sparkles } from 'lucide-react-native';
import type { EnhancedEventChoice, EventSpecial } from '@/lib/events/engine';
import { useGameState, useGameActions } from '@/contexts/GameContext';
import { getCurrentSeason, SEASONAL_EVENT_IDS } from '@/lib/events/seasonalEvents';
import { modalEvents } from '@/lib/events/routing';
import { getCurrentEconomicState } from '@/lib/events/economyEvents';
import { resolveEventMoney } from '@/lib/events/moneyScaling';
import { previewEventStatDelta } from '@/lib/events/statEffects';
import { choiceAvailability } from '@/lib/events/choiceAffordability';
import { netWorth } from '@/lib/progress/achievements';
import type { GameState } from '@/contexts/game/types';
import { logger } from '@/utils/logger';
import { formatMoney } from '@/utils/moneyFormatting';

import BlurViewFallback from '@/components/fallbacks/BlurViewFallback';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';

/**
 * What each `special` effect actually does to the player, in one badge. These
 * were completely invisible in the preview - a choice that fires the player
 * from their job read as a bare stat change (2026-08-24 audit).
 */
const SPECIAL_EFFECT_LABELS: Record<EventSpecial | '', { text: string; positive: boolean } | undefined> = {
 '': undefined,
 grant_free_education: { text: 'Free education', positive: true },
 add_disease: { text: 'You fall ill', positive: false },
 fire_from_job: { text: 'You lose your job', positive: false },
 add_career_warning: { text: 'Formal warning at work', positive: false },
 lose_vehicle: { text: 'The vehicle is gone', positive: false },
 damage_vehicle: { text: 'The vehicle gets worse', positive: false },
 invest_in_company: { text: 'Capital invested in your company', positive: true },
 clear_political_scandal: { text: 'Scandal cleared', positive: true },
};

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
const { height: screenHeight } = Dimensions.get('window');
const log = logger.scope('WeeklyEventModal');

export default function WeeklyEventModal() {
 const { gameState, setGameState } = useGameState();
 const { resolveEvent, saveGame } = useGameActions();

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
 const pet = event ? gameState.pets?.find(p => p.id === event.relationId): undefined;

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
 // a template that fires again weeks later does not inherit an old tap.
 useEffect(() => {
 setAttemptedEventId(null);
 setStalledEventId(null);
 }, [eventId]);
 useEffect(() => {
 if (!eventId || attemptedEventId !== eventId) return undefined;
 // Cleared by the cleanup when the event leaves the queue (the normal case).
 const timer = setTimeout(() => setStalledEventId(eventId), EVENT_RESOLVE_STALL_MS);
 return () => clearTimeout(timer);
 }, [attemptedEventId, eventId]);
 const canEscape = !!eventId && stalledEventId === eventId;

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
 const seasonData = isSeasonalEvent ? getCurrentSeason(gameState.weeksLived || 0): null;

 // Determine event type for notification design
 // Green (good): seasonal events, economic boom, good events
 // Yellow (warning): personal crisis that aren't too bad, warnings
 // Red (bad): recession, market crash, medical emergency, etc.
 const getEventType = (): 'good' | 'warning' | 'bad' => {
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
 // same effects the "Choice Effects" preview shows, so header and preview
 // can never disagree. A rolled (`outcomeHidden`) choice is never "known
 // upside": reading its effects here would turn the header into the answer
 // the preview hides ("Good News" only when the gamble had already won).
 if (event.choices.length > 0 && event.choices.every((choice) => {
 if (choice.outcomeHidden) return false;
 const effects = choice.effects || {};
 const special = SPECIAL_EFFECT_LABELS[choice.special ?? ''];
 return resolveEventMoney(effects, safeNetWorth(gameState)) >= 0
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

 // Which choices the wallet can cover - the same helper `resolveEvent`
 // re-checks with, so a button is enabled exactly when the resolver would
 // accept it. At least one choice is always selectable (see the helper).
 const availabilityById = new Map(
 choiceAvailability(event.choices, gameState.stats?.money ?? 0, safeNetWorth(gameState)).map((row) => [row.id, row]),
 );

 const getSeasonalTheme = () => {
 if (!seasonData) return null;

 switch (seasonData.season) {
 case 'spring':
 return {
 icon: Leaf,
 gradient: ['#10B981', '#059669'],
 headerGradient: ['#10B981', '#059669'],
 };
 case 'summer':
 return {
 icon: Sun,
 gradient: ['#F59E0B', '#D97706'],
 headerGradient: ['#F59E0B', '#D97706'],
 };
 case 'fall':
 return {
 icon: Leaf, // Using Leaf for fall (LeafFall doesn't exist in lucide-react-native)
 gradient: ['#EF4444', '#DC2626'],
 headerGradient: ['#EF4444', '#DC2626'],
 };
 case 'winter':
 return {
 icon: Snowflake,
 gradient: ['#3B82F6', '#2563EB'],
 headerGradient: ['#3B82F6', '#2563EB'],
 };
 }
 };

 const seasonalTheme = getSeasonalTheme();
 const SeasonalIcon = seasonalTheme?.icon;

 // Liquid-glass palette per event type. The accent color carries the MEANING
 // (green=good, amber=heads-up, red=bad) and appears only on the border, icon
 // chip and a soft top glow - never as a side stripe (DEV.md Hard Rule 7). The
 // card body is the game's dark frosted glass so it reads as one family with
 // the rest of the UI.
 const getNotificationStyle = () => {
 switch (eventType) {
 case 'good':
 return {
 accent: '#34D399',
 accentDeep: '#059669',
 icon: isSeasonalEvent && SeasonalIcon ? SeasonalIcon : CheckCircle,
 title: isSeasonalEvent ? 'Seasonal Event': 'Good News',
 };
 case 'warning':
 return {
 accent: '#FBBF24',
 accentDeep: '#D97706',
 // Friendly rounded icon - these are gameplay life events, not errors,
 // so no alarming warning triangle.
 icon: AlertCircle,
 title: isPersonalCrisisEvent ? 'Personal Crisis': 'Heads Up',
 };
 case 'bad':
 return {
 accent: '#F87171',
 accentDeep: '#DC2626',
 icon: XCircle,
 // Parallels "Good News"; these are serious life events, not app errors.
 title: isEconomicEvent ? 'Economic Event': 'Bad News',
 };
 }
 };

 const notificationStyle = getNotificationStyle();
 const NotificationIcon = notificationStyle.icon;
 const accent = notificationStyle.accent;
 const accentDeep = notificationStyle.accentDeep;

 return (
 <Modal
 visible
 transparent
 animationType="fade"
 // Android back answers nothing - a choice is the way out (CMP-1). It
 // only dismisses once a resolve has visibly failed.
 onRequestClose={canEscape ? handleEmergencyDismiss : () => undefined}
 >
 <View style={styles.overlay}>
 <BlurViewFallback
 intensity={34}
 tint="dark"
 style={[styles.card, { borderColor: `${accent}66`, shadowColor: accent }]}
 >
 {/* Soft accent glow bleeding down from the top edge - the "light through
 glass" cue. Low alpha over the dark frosted body so it reads as a glow,
 not a band. */}
 <View style={[styles.accentGlow, { backgroundColor: `${accentDeep}1A` }]} pointerEvents="none" />
 {/* Thin glass highlight along the top edge (structural, not an accent stripe). */}
 <View style={styles.topHighlight} pointerEvents="none" />

 {/* Escape hatch - shown only when a choice was tapped and the event
 is still here (the resolve failed), so a broken event can never
 soft-lock the game while a valid one cannot be skipped for free. */}
 {canEscape && (
 <TouchableOpacity
 style={styles.closeButton}
 onPress={handleEmergencyDismiss}
 hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
 accessibilityRole="button"
 accessibilityLabel="Skip this event"
 >
 <X size={scale(18)} color="rgba(226, 232, 240, 0.75)" />
 </TouchableOpacity>
 )}

 <ScrollView
 style={styles.scrollView}
 contentContainerStyle={styles.scrollContent}
 showsVerticalScrollIndicator={false}
 bounces={true}
 >
 <View style={styles.header}>
 <View style={[styles.iconCircle, { borderColor: `${accent}55`, backgroundColor: `${accent}1F` }]}>
 <NotificationIcon size={scale(22)} color={accent} />
 </View>
 <Text style={styles.notificationTitle}>
 {notificationStyle.title}
 </Text>
 </View>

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
 <Sparkles size={scale(12)} color={event.rarity === 'legendary' ? '#FBBF24' : '#A78BFA'} />
 <Text
 style={[
 styles.rarityText,
 { color: event.rarity === 'legendary' ? '#FBBF24' : '#A78BFA' },
 ]}
 >
 {event.rarity === 'legendary' ? 'LEGENDARY EVENT' : 'RARE EVENT'}
 </Text>
 </View>
 )}

 <Text style={styles.notificationDescription}>
 {event.description || 'An event has occurred.'}
 </Text>

 {/* Show economic event effects */}
 {isEconomicEvent && (() => {
 const econState = getCurrentEconomicState(gameState);
 if (econState && event.id!== 'economic_event_end') {
 // Calculate percentage changes correctly (multiplier - 1, then * 100)
 const incomeChangePercent = ((econState.modifiers.incomeMultiplier - 1) * 100);
 const volatilityChangePercent = ((econState.modifiers.stockVolatility - 1) * 100);
 const jobChangePercent = ((econState.modifiers.jobAvailability - 1) * 100);

 // Format with proper sign and no decimal places
 const incomeChange = incomeChangePercent >= 0
 ? `+${incomeChangePercent.toFixed(0)}`
: incomeChangePercent.toFixed(0);
 const volatilityChange = volatilityChangePercent >= 0
 ? `+${volatilityChangePercent.toFixed(0)}`
: volatilityChangePercent.toFixed(0);
 const jobChange = jobChangePercent >= 0
 ? `+${jobChangePercent.toFixed(0)}`
: jobChangePercent.toFixed(0);

 // Calculate weeks remaining: duration - (current week - start week)
 // When event first appears, weeksLived equals stateStartWeek, so weeksRemaining = duration
 // Each subsequent week, weeksRemaining decreases by 1
 const weeksInState = gameState.weeksLived - econState.stateStartWeek;
 const weeksRemaining = Math.max(0, econState.stateDuration - weeksInState);

 return (
 <View style={styles.infoPanel}>
 <Text style={styles.infoPanelTitle}>
 Economic Effects (Active for {weeksRemaining} more week{weeksRemaining!== 1 ? 's': ''}):
 </Text>
 <View style={styles.economicStats}>
 <View style={styles.economicStat}>
 <DollarSign size={scale(15)} color={incomeChangePercent < 0 ? '#F87171': '#34D399'} />
 <Text style={styles.economicStatText}>
 Income: {incomeChange}%
 </Text>
 </View>
 <View style={styles.economicStat}>
 <TrendingUp size={scale(15)} color="#FBBF24" />
 <Text style={styles.economicStatText}>
 Stock Volatility: {volatilityChange}%
 </Text>
 </View>
 <View style={styles.economicStat}>
 <TrendingDown size={scale(15)} color={jobChangePercent < 0 ? '#F87171': '#34D399'} />
 <Text style={styles.economicStatText}>
 Job Availability: {jobChange}%
 </Text>
 </View>
 </View>
 </View>
 );
 }
 return null;
 })()}

 {pet && (
 <View style={styles.petInfo}>
 <Text style={styles.petText}>
 {pet.name} - Hunger {pet.hunger} • Happiness {pet.happiness}
 </Text>
 </View>
 )}

 {/* Show choice effects preview.
     HONESTY (2026-08-24 audit): this panel used to spoil every money and
     stat delta while HIDING the effects that actually carry weight -
     relationship swings, karma, and the four `special` effects (a choice
     that ends the player's career previewed as a bare stat change). The
     consequential effects now show; the money figure also runs through
     the same wealth-scaling resolver the charge does, so a `moneyPct`
     event previews what it will really move. */}
 <View style={styles.infoPanel}>
 <Text style={styles.choiceEffectsTitle}>
 Choice Effects
 </Text>
 {event.choices.map((choice) => {
 const effects = choice.effects || {};
 const moneyChange = resolveEventMoney(effects, safeNetWorth(gameState));
 const statChanges = effects.stats || {};
 const relationshipChange = effects.relationship || 0;
 const campaignFundsChange = effects.campaignFunds || 0;
 const specialLabel = SPECIAL_EFFECT_LABELS[choice.special ?? ''];
 const hasEffects =
 moneyChange!== 0 ||
 campaignFundsChange!== 0 ||
 Object.keys(statChanges).length > 0 ||
 relationshipChange!== 0 ||
 !!effects.karma ||
 !!specialLabel;

 // A rolled outcome must not be previewed - the badges would be the
 // answer (see `EventChoice.outcomeHidden`). Checked BEFORE the empty
 // test: a gamble that rolled "nothing happens" used to drop out of the
 // panel while its sibling read "Outcome uncertain", which is an answer.
 if (choice.outcomeHidden) {
 return (
 <View key={choice.id} style={styles.choiceEffect}>
 <Text style={styles.choiceEffectLabel}>
 {choice.text}
 </Text>
 <View style={styles.choiceEffectDetails}>
 <View style={[styles.effectBadge, styles.uncertainBadge]}>
 <Text style={styles.effectBadgeText}>Outcome uncertain</Text>
 </View>
 </View>
 </View>
 );
 }

 if (!hasEffects) return null;

 return (
 <View key={choice.id} style={styles.choiceEffect}>
 <Text style={styles.choiceEffectLabel}>
 {choice.text}
 </Text>
 <View style={styles.choiceEffectDetails}>
 {moneyChange!== 0 && (
 <View style={[styles.effectBadge, moneyChange > 0 ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {moneyChange > 0 ? '+': ''}{formatMoney(moneyChange)}
 </Text>
 </View>
 )}
 {Object.entries(statChanges).map(([stat, rawChange]) => {
 // What the resolver will actually add (happiness gains taper).
 const change = previewEventStatDelta(stat, gameState.stats?.[stat as keyof GameState['stats']] as number, rawChange as number);
 return (
 <View key={stat} style={[styles.effectBadge, (rawChange as number) > 0 ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {stat.charAt(0).toUpperCase() + stat.slice(1)} {(rawChange as number) > 0 ? '+': ''}{change}
 </Text>
 </View>
 );
 })}
 {relationshipChange!== 0 && (
 <View style={[styles.effectBadge, relationshipChange > 0 ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {`Relationship ${relationshipChange > 0 ? '+': ''}${relationshipChange}`}
 </Text>
 </View>
 )}
 {campaignFundsChange!== 0 && (
 <View style={[styles.effectBadge, campaignFundsChange > 0 ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {`Campaign funds ${campaignFundsChange > 0 ? '+': ''}${formatMoney(campaignFundsChange)}`}
 </Text>
 </View>
 )}
 {!!effects.karma && effects.karma.amount!== 0 && (
 <View style={[styles.effectBadge, effects.karma.amount > 0 ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {`Karma (${effects.karma.dimension}) ${effects.karma.amount > 0 ? '+': ''}${effects.karma.amount}`}
 </Text>
 </View>
 )}
 {!!specialLabel && (
 <View style={[styles.effectBadge, specialLabel.positive ? styles.positiveBadge: styles.negativeBadge]}>
 <Text style={styles.effectBadgeText}>
 {specialLabel.text}
 </Text>
 </View>
 )}
 </View>
 </View>
 );
 })}
 </View>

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

 return (
 <TouchableOpacity
 key={choice.id || `choice-${index}`}
 style={[styles.choiceButton, disabled && styles.choiceButtonDisabled]}
 onPress={() => handleResolveEvent(event.id, choice.id)}
 disabled={disabled}
 activeOpacity={0.85}
 accessibilityRole="button"
 accessibilityLabel={choiceAccessibilityLabel(choice, enhancedChoice, note)}
 accessibilityState={{ disabled }}
 >
 {/* Every choice gets the same treatment. The first one used to be a
 filled green button with a check mark, which read as "already
 selected" and nudged the player toward whichever choice the
 template happened to list first (VIS-29). */}
 <View style={[styles.choiceButtonContent, styles.secondaryChoiceContent]}>
 {renderChoiceInner(choice, enhancedChoice, note)}
 </View>
 </TouchableOpacity>
 );
 })}
 </View>
 </ScrollView>
 </BlurViewFallback>
 </View>
 </Modal>
 );
}

/**
 * What a screen reader hears for a choice. An explicit label replaces the
 * button's child text, so it must carry everything the button SHOWS - the
 * gain/loss tradeoffs and impact tag included - or a VoiceOver player picks
 * on the title alone while a sighted one sees the consequences.
 */
function choiceAccessibilityLabel(
 choice: { text?: string },
 enhancedChoice: EnhancedEventChoice,
 note?: string,
): string {
 const parts = [choice.text || 'Continue'];
 if (note) parts.push(note);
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
 * Choice button inner content - icon + label, plus the optional tradeoff and
 * emotional-impact readouts.
 */
function renderChoiceInner(
 choice: { text?: string },
 enhancedChoice: EnhancedEventChoice,
 note?: string,
) {
 return (
 <>
 <View style={styles.choiceContent}>
 {/* A hollow circle, not an X: every choice is a real option, and a
 crossed circle read as "Cancel" (tester pass, 2026-10-10). */}
 <Circle size={scale(19)} color="rgba(148, 163, 184, 0.9)" />
 <Text style={[styles.choiceText, styles.secondaryChoiceText]}>
 {choice.text || 'Continue'}
 </Text>
 </View>
 {note ? (
 <Text style={[styles.choiceNote, styles.secondaryChoiceText]}>
 {note}
 </Text>
 ): null}

 {/* Tradeoff Display - shows gains and losses */}
 {enhancedChoice.tradeoffs && (
 <View style={styles.tradeoffContainer}>
 {enhancedChoice.tradeoffs.gain.length > 0 && (
 <View style={styles.gainContainer}>
 <Text style={styles.tradeoffLabel}>You gain:</Text>
 {enhancedChoice.tradeoffs.gain.map((gain, i) => (
 <View key={i} style={styles.tradeoffItem}>
 <ArrowUp size={scale(13)} color="#34D399" />
 <Text style={styles.gainText}>{gain.label}</Text>
 </View>
 ))}
 </View>
 )}

 {enhancedChoice.tradeoffs.lose.length > 0 && (
 <View style={styles.loseContainer}>
 <Text style={styles.tradeoffLabel}>You lose:</Text>
 {enhancedChoice.tradeoffs.lose.map((loss, i) => (
 <View key={i} style={styles.tradeoffItem}>
 <ArrowDown size={scale(13)} color="#F87171" />
 <Text style={styles.loseText}>{loss.label}</Text>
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
 {enhancedChoice.emotionalImpact === 'high' ? 'High Impact':
 enhancedChoice.emotionalImpact === 'medium' ? 'Medium Impact':
 'Low Impact'}
 </Text>
 </View>
 )}
 </>
 );
}

const styles = StyleSheet.create({
 overlay: {
 flex: 1,
 backgroundColor: 'rgba(2, 6, 23, 0.7)',
 justifyContent: 'center',
 alignItems: 'center',
 padding: responsiveSpacing.md,
 },
 card: {
 width: '100%',
 maxWidth: scale(400),
 maxHeight: screenHeight * 0.82,
 borderRadius: responsiveBorderRadius['2xl'],
 borderWidth: 1,
 overflow: 'hidden',
 // Opaque dark body. Real backdrop blur is disabled app-wide for
 // TurboModule crash-safety, so there is nothing to blur: a translucent
 // body (it was 0.94) just let the HUD and the Home cards ghost through the
 // description and choices (VIS-9). The dimming lives on the overlay only.
 backgroundColor: '#111827',
 // Soft drop shadow via the glassmorphism design-system helper (accent
 // shadowColor is applied inline on the card so the glow matches the event).
...getPlatformShadows(16, 0.35, 12, 28),
 elevation: 16,
 },
 accentGlow: {
 position: 'absolute',
 top: 0,
 left: 0,
 right: 0,
 height: verticalScale(96),
 },
 topHighlight: {
 position: 'absolute',
 top: 0,
 left: scale(20),
 right: scale(20),
 height: StyleSheet.hairlineWidth,
 backgroundColor: 'rgba(255, 255, 255, 0.25)',
 },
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
 backgroundColor: 'rgba(148, 163, 184, 0.14)',
 borderWidth: StyleSheet.hairlineWidth,
 borderColor: 'rgba(255, 255, 255, 0.12)',
 },
 scrollView: {
 width: '100%',
 flexGrow: 0,
 flexShrink: 1,
 },
 scrollContent: {
 padding: responsiveSpacing.lg,
 paddingTop: verticalScale(20),
 },
 header: {
 flexDirection: 'row',
 alignItems: 'center',
 marginBottom: verticalScale(14),
 gap: scale(12),
 paddingRight: scale(28),
 },
 iconCircle: {
 width: scale(44),
 height: scale(44),
 borderRadius: scale(22),
 borderWidth: 1,
 alignItems: 'center',
 justifyContent: 'center',
 },
 notificationTitle: {
 fontSize: fontScale(20),
 fontWeight: '800',
 color: uiPalette.paper,
 flex: 1,
 letterSpacing: -0.3,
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
 backgroundColor: 'rgba(167, 139, 250, 0.12)',
 borderColor: 'rgba(167, 139, 250, 0.4)',
 },
 rarityLegendary: {
 backgroundColor: 'rgba(251, 191, 36, 0.12)',
 borderColor: 'rgba(251, 191, 36, 0.4)',
 },
 rarityText: {
 fontSize: fontScale(10),
 fontWeight: '800',
 letterSpacing: 0.6,
 },
 notificationDescription: {
 fontSize: fontScale(15),
 color: 'rgba(226, 232, 240, 0.92)',
 textAlign: 'left',
 lineHeight: fontScale(22),
 marginBottom: verticalScale(18),
 },
 // Shared frosted sub-panel (economic effects + choice-effects preview).
 infoPanel: {
 backgroundColor: 'rgba(15, 23, 42, 0.55)',
 borderRadius: responsiveBorderRadius.lg,
 padding: responsiveSpacing.md,
 marginBottom: verticalScale(16),
 borderWidth: StyleSheet.hairlineWidth,
 borderColor: 'rgba(148, 163, 184, 0.22)',
 },
 infoPanelTitle: {
 fontSize: fontScale(14),
 fontWeight: '700',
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
 color: 'rgba(226, 232, 240, 0.85)',
 },
 petInfo: {
 backgroundColor: 'rgba(15, 23, 42, 0.55)',
 borderRadius: responsiveBorderRadius.lg,
 padding: responsiveSpacing.md,
 marginBottom: verticalScale(16),
 borderWidth: StyleSheet.hairlineWidth,
 borderColor: 'rgba(148, 163, 184, 0.22)',
 },
 petText: {
 textAlign: 'center',
 color: 'rgba(226, 232, 240, 0.9)',
 fontSize: fontScale(14),
 },
 choiceEffectsTitle: {
 fontSize: fontScale(13),
 fontWeight: '700',
 color: 'rgba(226, 232, 240, 0.75)',
 marginBottom: verticalScale(12),
 letterSpacing: 0.6,
 textTransform: 'uppercase',
 },
 choiceEffect: {
 marginBottom: verticalScale(12),
 },
 choiceEffectLabel: {
 fontSize: fontScale(13),
 fontWeight: '600',
 color: 'rgba(226, 232, 240, 0.9)',
 marginBottom: verticalScale(8),
 },
 choiceEffectDetails: {
 flexDirection: 'row',
 flexWrap: 'wrap',
 gap: scale(8),
 },
 effectBadge: {
 paddingHorizontal: scale(12),
 paddingVertical: verticalScale(6),
 borderRadius: responsiveBorderRadius.md,
 minWidth: scale(58),
 alignItems: 'center',
 justifyContent: 'center',
 borderWidth: 1,
 },
 positiveBadge: {
 backgroundColor: 'rgba(16, 185, 129, 0.18)',
 borderColor: 'rgba(52, 211, 153, 0.55)',
 },
 negativeBadge: {
 backgroundColor: 'rgba(239, 68, 68, 0.18)',
 borderColor: 'rgba(248, 113, 113, 0.55)',
 },
 uncertainBadge: {
 backgroundColor: 'rgba(245, 158, 11, 0.16)',
 borderColor: 'rgba(251, 191, 36, 0.55)',
 },
 effectBadgeText: {
 fontSize: fontScale(14),
 fontWeight: '700',
 color: uiPalette.white,
 },
 choicesContainer: {
 gap: verticalScale(12),
 },
 choiceButton: {
 borderRadius: responsiveBorderRadius.lg,
 overflow: 'hidden',
...getPlatformShadows(6, 0.2, 3, 8),
 elevation: 3,
 },
 choiceButtonDisabled: {
 opacity: 0.5,
 },
 choiceNote: {
 fontSize: fontScale(12),
 fontWeight: '600',
 textAlign: 'left',
 // Indented under the label, past the radio (19px glyph + 8px gap).
 marginLeft: scale(19) + scale(8),
 },
 choiceButtonContent: {
 paddingVertical: verticalScale(15),
 paddingHorizontal: responsiveSpacing.md,
 gap: verticalScale(8),
 },
 secondaryChoiceContent: {
 backgroundColor: 'rgba(148, 163, 184, 0.12)',
 borderWidth: StyleSheet.hairlineWidth,
 borderColor: 'rgba(148, 163, 184, 0.25)',
 borderRadius: responsiveBorderRadius.lg,
 },
 // Radio and label read as one left-aligned row. A centred label beside a
 // left radio drifted away from it whenever the label wrapped (VIS2-30).
 choiceContent: {
 flexDirection: 'row',
 alignItems: 'center',
 justifyContent: 'flex-start',
 gap: scale(8),
 },
 choiceText: {
 fontSize: fontScale(16),
 fontWeight: '700',
 textAlign: 'left',
 flex: 1,
 minWidth: 0,
 },
 secondaryChoiceText: {
 color: 'rgba(226, 232, 240, 0.92)',
 },
 tradeoffContainer: {
 marginTop: verticalScale(8),
 paddingTop: verticalScale(10),
 borderTopWidth: StyleSheet.hairlineWidth,
 borderTopColor: 'rgba(255, 255, 255, 0.14)',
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
 color: 'rgba(226, 232, 240, 0.85)',
 marginBottom: verticalScale(4),
 },
 tradeoffItem: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(6),
 marginLeft: scale(4),
 },
 gainText: {
 fontSize: fontScale(12),
 color: '#34D399',
 fontWeight: '600',
 },
 loseText: {
 fontSize: fontScale(12),
 color: '#F87171',
 fontWeight: '600',
 },
 emotionalIndicator: {
 marginTop: verticalScale(8),
 paddingTop: verticalScale(8),
 borderTopWidth: StyleSheet.hairlineWidth,
 borderTopColor: 'rgba(255, 255, 255, 0.14)',
 },
 emotionalText: {
 fontSize: fontScale(11),
 color: 'rgba(148, 163, 184, 0.9)',
 textAlign: 'center',
 fontStyle: 'italic',
 },
});
