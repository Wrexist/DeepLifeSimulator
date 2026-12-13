// components/TopStatsBar.tsx
import React, { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import AutoSaveIndicator from '@/components/AutoSaveIndicator';
import { View,
 Text,
 Pressable,
 Animated } from 'react-native';
import { scale } from '@/utils/scaling';
import { useGameActions } from '@/contexts/GameContext';
import { useGameSelector, useSetGameState, useGameStateGetter, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { useGemStore } from '@/contexts/GemStoreContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { maybeShowInterstitialForWeek } from '@/lib/ads/interstitial';
import { maybeOfferYearEndBreak } from '@/lib/ads/yearEndTrigger';
import { isPayingPlayer } from '@/lib/ads/yearEndBreak';
import { areAdsRemoved } from '@/lib/ads/rewardedAd';
import { modalEventCount } from '@/lib/events/routing';
import { applyMoneyDelta } from '@/lib/economy/moneyDelta';
import { isPlayerJailed } from '@/contexts/game/actions/_guards';
import { useError } from '@/contexts/UIUXContext';
import { logger } from '@/utils/logger';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { CRITICAL_VITAL, textCaps } from '@/lib/config/hierarchy';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { fitnessGainAfterSkills } from '@/lib/skillTrees/lifeSkillEffects';
import AnimatedMoney from '@/components/ui/AnimatedMoney';
import GoldStoreButton from '@/components/ui/GoldStoreButton';
import LiquidGlassDisc from '@/components/ui/LiquidGlassDisc';
import HudVitalRing from '@/components/hud/HudVitalRing';
import {
 styles,
 HUD_RING_SIZE,
 HUD_RING_STROKE,
 HUD_RING_GLYPH,
 GEM_PURCHASE_SLOP,
 NEXT_WEEK_SLOP,
} from '@/components/TopStatsBarStyles';
import {
 Gem,
 Plus,
 Settings,
 Coffee,
 Apple,
 Dumbbell,
 Crown,
 AlertTriangle,
} from 'lucide-react-native';
// SicknessModal is rendered once at the root in app/_layout.tsx - no second mount here.
import SeasonalIndicator from './SeasonalIndicator';
import usePressableScale from '@/hooks/usePressableScale';
import { showGlobalToast } from '@/utils/toastBridge';
import { signalRefusal } from '@/utils/refuse';
import { usePerformanceMonitor } from '@/utils/performanceOptimization';
import { getProgressAccessibilityProps, ACCESSIBILITY_HINTS } from '@/utils/accessibility';
import { formatHudMoney, formatMoney } from '@/utils/moneyFormatting';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import { accentSplit, actionColors, colors, duration, easing, nextWeek as nextWeekMotion, radius, withAlpha } from '@/lib/config/theme';
import NumberHero from '@/components/ui/NumberHero';
import { gemGainCounts, useLandingCount } from '@/hooks/useLandingCount';
import { flashRing, useRingFlash, useRingPreview, type PreviewVital } from '@/utils/ringPreview';
import { emitWeekPulse } from '@/utils/weekPulse';
import { weekReaction } from '@/lib/home/weekReaction';
import { cue } from '@/utils/cue';
import { PRESSED_OPACITY } from '@/lib/config/motion';
// Rarely-opened modals - lazy-loaded and only mounted when open, so they no
// longer sit permanently mounted with visible={false} (which kept their trees
// built on every TopStatsBar render).

/**
 * Places the long-press hint dot on the vital ring's lower-right edge (the
 * disease badge owns the upper-right). A dark rim keeps it readable over the
 * ring stroke. Local because TopStatsBarStyles holds the dot's base look.
 */
const glassBarRim = colors.dark.surfaceInset;
const VITAL_MORE_HINT_ON_RING = {
 position: 'absolute' as const,
 right: -scale(1),
 bottom: -scale(1),
 width: scale(7),
 height: scale(7),
 borderRadius: scale(3.5),
 borderWidth: 1,
 borderColor: glassBarRim,
};
// VIS-5: the gem '+' used to take a 44pt-wide LAYOUT box for a 16pt badge, and
// the wallet chip beside it paid for that width - cash clipped to "$4,7…" as
// soon as the gem count reached two digits. The box is drawn narrow (its width
// lives in `styles.gemPurchaseTarget`) and the missing width comes back as
// hitSlop (`GEM_PURCHASE_SLOP`), so the touch target is still 44pt while the
// cash gets the room.
/** Ring track: the identity hue is on the arc; the track is neutral. */
const RING_TRACK = withAlpha(colors.palette.light400, 0.18);

const SettingsModal = React.lazy(() => import('./SettingsModal'));
// GemShopModal is no longer mounted here - the app-level GemStoreProvider
// (contexts/AppProviders.tsx) owns the single mount. This bar deep-links into
// it via useGemStore().openStore(...) so there is no double-mount.
// HelpModal moved into SettingsModal (Help & FAQ row) - the HUD lost its
// dedicated help circle in the phase-2 de-clutter.
const PrestigeModal = React.lazy(() => import('./PrestigeModal'));
const EnergyBreakdownModal = React.lazy(() => import('./EnergyBreakdownModal'));
const HappinessBreakdownModal = React.lazy(() => import('./HappinessBreakdownModal'));
const HealthBreakdownModal = React.lazy(() => import('./HealthBreakdownModal'));
const MoneyBreakdownModal = React.lazy(() => import('./MoneyBreakdownModal'));

// Memoized TopStatsBar to prevent unnecessary re-renders
function TopStatsBarComponent() {
 // Sprint 2: select only the slices this bar reads - it no longer re-renders
 // on changes to unrelated state (loans, companies, social feeds, ...).
 const setGameState = useSetGameState();
 // saveGame only - this hook's other members are not read here, and the actions
 // context does not carry a state subscription.
 const { saveGame } = useGameActions();
 const stats = useGameSelector((s) => s?.stats, shallowEqual);
 const settings = useGameSelector((s) => s?.settings, shallowEqual);
 const generationNumber = useGameSelector((s) => s?.generationNumber);
 const prestige = useGameSelector((s) => s?.prestige);
 const prestigeLevel = prestige?.prestigeLevel ?? 0;
 const date = useGameSelector((s) => s?.date, shallowEqual);
 // Needed by the quick-action week gate below.
 const weeksLived = useGameSelector((s) => s?.weeksLived ?? 0);
 // Quick actions refuse in jail (HOME-14).
 const jailWeeks = useGameSelector((s) => s?.jailWeeks ?? 0);
 const userProfile = useGameSelector((s) => s?.userProfile);
 // Press-to-preview (S1 N5): while the player presses in on an event choice,
 // the rings that choice touches light up (`glow.active`, no loop).
 const previewVitals = useRingPreview();
 // The one-shot flash (IM1-02): a refusal for want of a vital, or a week that
 // left one newly critical, flashes that ring once.
 const ringFlash = useRingFlash();
 const diseases = useGameSelector((s) => s?.diseases) || [];
 const hasDiseases = diseases.length > 0;
 const hasCriticalDisease = diseases.some(d => d.severity === 'critical');
 const hasSeriousDisease = diseases.some(d => d.severity === 'serious');


 const { logRender } = usePerformanceMonitor();
 // App-level IAP store launcher (single mount lives in GemStoreProvider).
 const { openStore } = useGemStore();

 // Single modal state - only one modal open at a time, reduces re-renders
 type ModalName = 'settings'|'prestige'|'energyBreakdown'|'happinessBreakdown'|'healthBreakdown'|'moneyBreakdown'| null;
 const [openModal, setOpenModal] = useState<ModalName>(null);
 const [showQuickActions, setShowQuickActions] = useState<string | null>(null);
 const closeModal = useCallback(() => setOpenModal(null), []);

 // The low-vital glow loops that lived here are gone (PERF-2): nothing in the
 // bar read their values after the overlay they drove was removed, so every
 // vital change at >= 90 or <= 20 started three native loops for nobody, with
 // no Reduce Motion path.
 const reducedMotion = useReducedMotion();

 // Stat anims (JS driver) - must be initialized before early return (Rules of Hooks)
 const animatedStats = useRef({
 health: new Animated.Value(stats?.health ?? 0),
 happiness: new Animated.Value(stats?.happiness ?? 0),
 energy: new Animated.Value(stats?.energy ?? 0),
 }).current;

 // Read at tap time for the workout toast's Peak Performance scaling, without
 // subscribing the HUD to the life-skill tree.
 const readStateForQuickAction = useGameStateGetter();

 const handleQuickAction = useCallback((action: string) => {
 // Silent on press (routine taps are silent); the result answers below.
 setShowQuickActions(null);

 // The weekly gate, the jail refusal and the cost re-check all live in
 // `applyHudQuickAction` (below the component), which the updater calls
 // against `prev`. Its comments carry the history of each rule.
 // One refusal path, so the two callers below cannot drift in wording or
 // haptic. (Review of this change flagged the duplication.)
 // A refusal answers in the world (IM1-02): the `refuse` cue, and the ring of
 // the vital the action wanted flashes once. The toast is the reason.
 const refuse = (message: string, lacking: PreviewVital | null = null) => {
 signalRefusal({ lacking, message, key: `quick:${message}` });
 showGlobalToast(message, 'info');
 };
 const refuseWeeklyGate = () => refuse('Already done that this week - come back next week.');

 const apply = (
 deltas: HudQuickActionDeltas,
 msg: string,
 ) => {
 // Re-checked against `prev`, never the captured selector value, so two
 // taps in the same React batch cannot both pass (§4.4).
 setGameState(prev => applyHudQuickAction(prev, action, deltas));
 cue('success', { key: `quick:${action}` });
 showGlobalToast(msg, 'success');
 // Persist the grant AND the weekly marker. Without this the whole tick lives
 // only in memory until the 2-minute autosave, so a force-kill loses the
 // marker and re-arms the action for the same game week - the exact bypass
 // this gate exists to close. Inline: saveGame waits for the pending commit itself (waitForPendingCommit).
 void saveGame?.(false);
 };

 const s = stats ?? { money: 0, energy: 0 };
 // The gate the PLAYER is told about, checked against committed state.
 //
 // It used to also read a `refused` flag that the updater sets, which cannot
 // work: React is free to defer an updater past the point this callback
 // returns, so the flag was still `false` when it was read. Messaging is
 // driven from the committed snapshot instead, and the updater is purely
 // authoritative for state. The two can only disagree for two taps inside a
 // single React batch, where the worst case is an optimistic toast for a
 // second tap that correctly changed nothing - no grant, no exploit.
 // Jail first: the tabs hide while jailed but the HUD stays up, so these
 // were the one way to socialise or eat out from a cell (HOME-14).
 if (jailWeeks > 0) {
 refuse("Not while you're inside.");
 return;
 }
 if (quickActionUsedThisWeek(settings?.quickActionWeeks?.[action], weeksLived)) {
 refuseWeeklyGate();
 return;
 }
 // The toast states the gain the updater will actually apply: taper
 // included, and clamped at 100 - at 98 health "+7 health" applied +2.
 const room = (current: number | undefined, n: number) => Math.max(0, Math.min(n, 100 - (current ?? 0)));
 const joy = (n: number) => room(stats?.happiness, Math.round(scaledHappinessGain(stats?.happiness ?? 0, n)));
 switch (action) {
 case 'eat':
 if ((s.money ?? 0) < 12) { refuse('Need $12 to grab a healthy meal.'); return; }
 apply({ money: -12, health: 7, happiness: 4 }, `Healthy meal - +${room(stats?.health, 7)} health, +${joy(4)} happiness.`);
 break;
 case 'rest':
 // Resting at full energy used to spend the weekly slot and cost 5
 // happiness for a "+14 energy" toast that added nothing.
 if ((s.energy ?? 0) >= 100) { refuse('Already fully rested.'); return; }
 apply({ happiness: -5, energy: 14 }, `You rest up - +${Math.min(14, 100 - (s.energy ?? 0))} energy (−5 happiness).`);
 break;
 case 'social':
 if ((s.energy ?? 0) < 8) { refuse('Too tired to socialize right now.', 'energy'); return; }
 apply({ energy: -8, happiness: 10 }, `Good company - +${joy(10)} happiness.`);
 break;
 case 'exercise': {
 if ((s.energy ?? 0) < 12) { refuse('Too tired to work out right now.', 'energy'); return; }
 const workout = Math.round(fitnessGainAfterSkills(readStateForQuickAction(), 6));
 apply({ energy: -12, fitness: 6, health: 5 }, `Workout - +${room(stats?.fitness, workout)} fitness, +${room(stats?.health, 5)} health.`);
 break;
 }
 }
 }, [setGameState, stats, settings, weeksLived, jailWeeks, saveGame, readStateForQuickAction]);



 // Throttle logRender to prevent excessive logging
 const lastLogTime = useRef(0);
 useEffect(() => {
 if (!stats) return;

 // Only log render every 500ms to reduce console spam
 const now = Date.now();
 if (now - lastLogTime.current > 500) {
 logRender('TopStatsBar');
 lastLogTime.current = now;
 }

 const to = (v: number) => Math.max(0, Math.min(100, v ?? 0));

 // Vitals EASE from the value they show to the new one over `duration.reveal`
 // on `easing.emphasized` (SYSTEM 3.8 step 2, `nextWeek.vitals`), so a week
 // landing reads as a change rather than a jump cut (they used to snap in
 // 0 ms). Reduce Motion jumps to the final value. JS-driven on purpose: an SVG
 // stroke offset cannot use the native driver, and the HUD vitals are one of
 // the two JS-driven animations SYSTEM 5.4 allows.
 const statKeys = ['health', 'happiness', 'energy'] as const;
 const statAnimations = statKeys.map((key) => {
 const target = to(stats[key]);
 animatedStats[key].stopAnimation();
 if (reducedMotion) {
 animatedStats[key].setValue(target);
 return null;
 }
 return Animated.timing(animatedStats[key], {
 toValue: target,
 duration: duration.reveal,
 easing: easing[nextWeekMotion.vitals.easing],
 useNativeDriver: false,
 });
 }).filter((a): a is Animated.CompositeAnimation => a !== null);
 if (statAnimations.length) Animated.parallel(statAnimations).start();

 // Cleanup function
 return () => {
 animatedStats.health.stopAnimation();
 animatedStats.happiness.stopAnimation();
 animatedStats.energy.stopAnimation();
 };
 // P1-5: drop `stats` (object identity changes every save under the new
 // GameStateProvider behaviour) - primitive deps suffice. `animatedStats` is a
 // stable ref from useRef.
 }, [stats?.health, stats?.happiness, stats?.energy, reducedMotion]);

 // The per-stat delta arrows and their ~90-line prediction memo are gone
 // (phase 2): they were three more numbers on a bar that already showed 13,
 // they required this component to subscribe to careers/educations/dietPlans/
 // realEstate/rental, and the SAME projection lives one tap away in each
 // vital's breakdown modal - which is where a number that needs explaining
 // belongs.

 const progressStats = React.useMemo(
 () => {
 if (!stats) return [];
 return [
 {
 key: 'health' as const,
 icon: STAT_IDENTITY.health.Icon,
 value: stats.health,
 color: STAT_IDENTITY.health.color,
 max: 100,
 // Each ring offers only actions that RAISE its own stat. Health used
 // to offer Rest (energy only, −5 happiness), Happiness offered
 // Exercise (no happiness at all) and Energy offered Eat (no energy),
 // under a hint promising "Quick action to improve <stat>".
 quickActions: [
 { id: 'eat', icon: Apple, label: 'Eat Healthy', action: () => handleQuickAction('eat') },
 { id: 'exercise', icon: Dumbbell, label: 'Exercise', action: () => handleQuickAction('exercise') },
 ],
 },
 {
 key: 'happiness' as const,
 icon: STAT_IDENTITY.happiness.Icon,
 value: stats.happiness,
 color: STAT_IDENTITY.happiness.color,
 max: 100,
 quickActions: [
 { id: 'social', icon: Coffee, label: 'Socialize', action: () => handleQuickAction('social') },
 { id: 'eat', icon: Apple, label: 'Eat Healthy', action: () => handleQuickAction('eat') },
 ],
 },
 {
 key: 'energy' as const,
 icon: STAT_IDENTITY.energy.Icon,
 value: stats.energy,
 color: STAT_IDENTITY.energy.color,
 max: 100,
 quickActions: [
 { id: 'rest', icon: Coffee, label: 'Rest', action: () => handleQuickAction('rest') },
 ],
 },
 ];
 },
 // P2: depend on the primitive stat VALUES (and the already-memoized derived
 // objects) rather than the whole `stats` object, whose identity changes every
 // tick - this list rebuild only matters when a displayed value changes.
 [stats?.health, stats?.happiness, stats?.energy, handleQuickAction]
 );

 // Don't render if no game state or if we're in onboarding
 if (!stats ||!userProfile) return null;

 const { line: dateLine, spoken: dateSpoken } = describeHudDate(date);
 const age = Math.floor(date?.age || 0);
 // A first life does not need "Gen 1" (S1 U1): the lineage line appears only
 // once there is a lineage to show.
 const generation = generationNumber ?? 1;
 const showLineage = generation > 1 || prestigeLevel > 0;
 const lineageLabel = [
 generation > 1 ? `Gen ${generation}` : null,
 prestigeLevel > 0 ? `P${prestigeLevel}` : null,
 ].filter(Boolean).join(' · ');

 return (
 <View style={styles.container} testID="hud-bar">
 {/* ROW 1: cash, gems, the date line, Next week (the one fill). */}
 <View style={styles.row} testID="hud-row-1">
 {/* Cash: white, 20 pt tabular, never shrunk (Stage 0). */}
 <Pressable
 onPress={() => setOpenModal('moneyBreakdown')}
 accessibilityLabel={`Cash: ${formatMoney(stats?.money ?? 0)}`}
 accessibilityRole="button"
 accessibilityHint="Tap to see your cash, savings and investments"
 style={({ pressed }) => [styles.moneyChipTarget, pressed && { opacity: PRESSED_OPACITY }]}
 >
 <HudCash value={stats?.money ?? 0} weeksLived={weeksLived} reducedMotion={reducedMotion} />
 </Pressable>

 {/* Gems: one quiet outline holding the balance and the '+'. */}
 <View style={styles.gemChipGroup}>
 <View pointerEvents="none" style={styles.gemChipBackground} />
 <HudGems
 value={stats?.gems ?? 0}
 reducedMotion={reducedMotion}
 onPress={() => openStore('gems', { wallet: true })}
 />
 {/* Separate 44-point targets; both open the wallet without starting a purchase. */}
 <Pressable
 onPress={() => openStore('gems', { wallet: true })}
 accessibilityLabel="Buy gems"
 accessibilityRole="button"
 accessibilityHint="Opens the gem store"
 style={({ pressed }) => [styles.gemPurchaseTarget, pressed && { opacity: PRESSED_OPACITY }]}
 hitSlop={GEM_PURCHASE_SLOP}
 >
 <View style={styles.gemChipPlus}>
 <Plus size={scale(12)} color={colors.dark.textSecondary} />
 </View>
 </Pressable>
 </View>

 {/* The date as ONE line with the season glyph inline; tapping it opens
     the season sheet the old season disc opened. Age moved to row 2. */}
 <SeasonalIndicator
 variant="inline"
 size={scale(12)}
 label={dateLine}
 accessibilityPrefix={dateSpoken}
 labelStyle={styles.dateText}
 inlineStyle={styles.dateLine}
 />

 <NextWeekButton />
 </View>

 {/* ROW 2: vitals (number beside the ring), age / lineage, settings, store. */}
 <View style={styles.row} testID="hud-row-2">
 <View style={styles.vitalsRingRow}>
 {progressStats.map(({ key, icon: Icon, color: ringColor, max, quickActions, value }) => {
 const statLabel = key === 'health'?'Health': key === 'happiness'?'Happiness': 'Energy';
 const accessibilityProps = getProgressAccessibilityProps({
 label: `${statLabel} level`,
 value: Math.round(value),
 max: max,
 hint: ACCESSIBILITY_HINTS.GAME_ELEMENTS[key.toUpperCase() as 'HEALTH'|'HAPPINESS'|'ENERGY'] || `${statLabel} level`,
 });

 return (
 <View key={key} style={styles.vitalRingCell}>
 <Pressable
 style={({ pressed }) => [styles.vitalRingTouchable, pressed && { opacity: PRESSED_OPACITY }]}
 onLongPress={() => setShowQuickActions(showQuickActions === key ? null: key)}
 onPress={() => {
 if (key === 'energy') {
 setOpenModal('energyBreakdown');
 } else if (key === 'happiness') {
 setOpenModal('happinessBreakdown');
 } else if (key === 'health') {
 setOpenModal('healthBreakdown');
 }
 }}
 // The number is IN the label: an explicit label overrides the child
 // Text (a child of an accessible element is hidden on iOS), so
 // "Health level, button" never told a VoiceOver player their health.
 accessibilityLabel={`${statLabel} ${Math.round(value)} of ${max}${key === 'health' && hasDiseases ? `, ${diseases.length} active disease${diseases.length !== 1 ? 's' : ''}` : ''}`}
 accessibilityValue={accessibilityProps.accessibilityValue}
 accessibilityRole="button"
 // The disease badge is drawn inside this ring, so on iOS the ring
 // hides it from VoiceOver. Expose it as a custom action instead.
 accessibilityActions={key === 'health' && hasDiseases ? [{ name: 'diseases', label: 'View disease details' }] : undefined}
 onAccessibilityAction={(event) => {
 if (event.nativeEvent.actionName === 'diseases') {
 setGameState(prev => ({ ...prev, showSicknessModal: true }));
 }
 }}
 accessibilityHint={
 key ==='energy'?`${accessibilityProps.accessibilityHint}. Tap to see energy breakdown. Long press to see quick actions.`: key ==='happiness'?`${accessibilityProps.accessibilityHint}. Tap to see happiness breakdown. Long press to see quick actions.`: key ==='health'?`${accessibilityProps.accessibilityHint}. Tap to see health breakdown. Long press to see quick actions.`:`${accessibilityProps.accessibilityHint}. Long press to see quick actions.`}
 >
 <View style={styles.vitalRingWrap}>
 <HudVitalRing
 testID={`hud-ring-${key}`}
 progress={animatedStats[key]}
 size={HUD_RING_SIZE}
 strokeWidth={HUD_RING_STROKE}
 color={ringColor}
 trackColor={RING_TRACK}
 previewed={previewVitals.includes(key)}
 flashSeq={ringFlash?.vital === key ? ringFlash.seq : null}
 >
 <Icon size={HUD_RING_GLYPH} color={ringColor} />
 </HudVitalRing>
 {/* Disease badge - corner of the health ring */}
 {key ==='health'&& hasDiseases && (
 <Pressable
 style={({ pressed }) => [[
 styles.vitalRingDisease,
 hasCriticalDisease && styles.diseaseIndicatorCritical,
 hasSeriousDisease &&!hasCriticalDisease && styles.diseaseIndicatorSerious,
 ], pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => {
 // Manually trigger sickness modal by setting showSicknessModal to true
 setGameState(prev => ({
...prev,
 showSicknessModal: true,
 }));
 }}
 hitSlop={hitSlopToMinTarget(scale(14))}
 accessibilityLabel={`${diseases.length} active disease${diseases.length!== 1 ?'s': ''}`}
 accessibilityRole="button"accessibilityHint="Tap to view disease details"
 >
 <AlertTriangle size={scale(8)} color="#FFFFFF" />
 </Pressable>
 )}
 {/* Visible long-press affordance. The quick actions (Rest / Eat /
 Exercise / Socialize) are the fastest way to fix a low vital - the
 exact thing the contextual tips nag about - but the only place the
 gesture was ever announced was `accessibilityHint`, i.e. VoiceOver
 users were told and sighted users were not. This dot is the
 smallest honest hint that there is more here; it hides while the
 row is open so it never reads as a state indicator. It sits on the
 ring's lower-right edge, not after the number: inline it read as a
 decimal point ("100·", VIS2-31). */}
 {quickActions && showQuickActions !== key && (
 <View testID={`vital-more-hint-${key}`} style={[styles.vitalRingMoreDot, VITAL_MORE_HINT_ON_RING]} />
 )}
 </View>
 <View style={styles.vitalRingLabelRow}>
 <Text
 maxFontSizeMultiplier={textCaps.chrome}
 style={[styles.vitalRingValue, value <= CRITICAL_VITAL && styles.vitalRingValueCritical]}
 >
 {Math.round(value)}
 </Text>
 </View>
 </Pressable>

 {/* Quick actions: a popover on the opaque sheet glass with tonal
     (secondary) buttons - the HUD's one fill stays Next week. */}
 {showQuickActions === key && quickActions && (
 <View style={styles.quickActionsContainer}>
 {quickActions.map((action, index) => {
 // Shown as used BEFORE the tap: a spent action used to look
 // live and only refuse once pressed (TAB-13). Still pressable,
 // so the tap explains itself.
 const used = settings?.quickActionWeeks?.[action.id] === weeksLived;
 return (
 <Pressable
 key={index}
 style={({ pressed }) => [[styles.quickActionButton, used && { opacity: 0.45 }], pressed && { opacity: PRESSED_OPACITY }]}
 onPress={action.action}
 // Drawn 44 pt tall (QUICK_ACTION_HEIGHT), so no slop: the
 // stacked buttons sit one xs gap apart and a slop would
 // reach into the neighbour (A11Y-14).
 accessibilityLabel={used ? `${action.label}, used this week` : action.label}
 accessibilityRole="button"
 accessibilityHint={used ? 'Available again next week' : `Quick action to improve ${statLabel.toLowerCase()}`}
 >
 <View style={styles.quickActionContent}>
 <action.icon size={scale(14)} color={accentSplit.brandText}/>
 <Text maxFontSizeMultiplier={textCaps.chrome} style={styles.quickActionText}>{used ? `${action.label} · Used` : action.label}</Text>
 </View>
 </Pressable>
 );
 })}
 </View>
 )}
 </View>
 );
 })}
 </View>

 {/* The transient "Saved" chip. It lived inside IdentityCard, absolutely
     positioned over the net-worth figure, so every autosave briefly covered
     the number (Program 6 capture, week 8). It takes the free width here. */}
 <View style={styles.spacer}>
 <AutoSaveIndicator position="relative" />
 </View>

 <View
 style={styles.lifeMeta}
 accessible
 accessibilityLabel={showLineage ? `Age ${age}, ${lineageLabel.replace('Gen', 'generation').replace(/P(\d+)/, 'prestige $1')}` : `Age ${age}`}
 >
 <Text maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1} style={styles.lifeMetaText}>Age {age}</Text>
 {showLineage && (
 <View style={styles.lineageRow} testID="hud-lineage">
 {prestigeLevel > 0 && <Crown size={scale(10)} color={colors.dark.textMuted} />}
 <Text maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1} style={styles.lifeMetaText}>{lineageLabel}</Text>
 </View>
 )}
 </View>

 <View style={styles.discRow}>
 <Pressable
 onPress={() => setOpenModal('settings')}
 style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.85 }]}
 accessibilityLabel="Open Settings"
 accessibilityRole="button"
 accessibilityHint={ACCESSIBILITY_HINTS.BUTTONS.SETTINGS}
 >
 <LiquidGlassDisc>
 <Settings size={scale(18)} color={colors.dark.textSecondary} />
 </LiquidGlassDisc>
 </Pressable>
 {/* Gold (owner decision): the store keeps its finish; only its size
     follows the other disc. Same 44 pt target. */}
 <GoldStoreButton
 onPress={() => openStore('store')}
 buttonStyle={styles.iconButton}
 />
 </View>
 </View>

 {/* Modals - single openModal state controls visibility. Each is lazy and
     only mounted while open, then wrapped in Suspense so the chunk can load. */}
 {openModal && (
 <Suspense fallback={null}>
 {openModal === 'settings' && <SettingsModal visible onClose={closeModal} />}
 {openModal === 'energyBreakdown' && <EnergyBreakdownModal visible onClose={closeModal} />}
 {openModal === 'happinessBreakdown' && <HappinessBreakdownModal visible onClose={closeModal} />}
 {openModal === 'healthBreakdown' && <HealthBreakdownModal visible onClose={closeModal} />}
 {openModal === 'moneyBreakdown' && <MoneyBreakdownModal visible onClose={closeModal} />}
 {openModal === 'prestige' && <PrestigeModal visible onClose={closeModal} />}
 </Suspense>
 )}
 </View>
 );
}

/**
 * The HUD gem count. Full digits up to 99,999 (five digits fit the chip at
 * 375 pt), then one decimal, ROUNDED DOWN so the chip never shows a balance the
 * player does not have. It used to floor to whole thousands from 10,001, so
 * 14,999 read "14K" - one gem short of the 15,000 Skill Mastery and showing the
 * same as 14,001 (HOME-15). Exported for tests.
 */
export function formatGems(amount: number): string {
 const a = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
 if (a < 100_000) return a.toLocaleString('en-US');
 const units: [number, string][] = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
 for (const [size, suffix] of units) {
 if (a >= size) {
 const whole = a / size;
 // String(14) is "14", String(14.9) is "14.9": no trailing ".0".
 return whole >= 100 ? `${Math.floor(whole)}${suffix}` : `${Math.floor(whole * 10) / 10}${suffix}`;
 }
 }
 return a.toLocaleString('en-US');
}

/** The deltas a HUD quick action applies. */
export type HudQuickActionDeltas = Partial<{ health: number; happiness: number; energy: number; fitness: number; money: number }>;

/**
 * ONE USE PER ACTION PER GAME WEEK.
 *
 * A comment that used to sit in the handler claimed each action was "a
 * self-limiting trade (spends a resource) so none is a free, spammable win".
 * That was false: `rest` had no gate of any kind, so rest -> social netted +6
 * energy and +5 happiness per cycle, repeatable forever from the always-visible
 * HUD (2026-07-30 audit UX-R1-02).
 *
 * `Number.isFinite`, not `typeof === 'number'`, and both sides normalized.
 * `NaN === NaN` is false, so a save carrying a NaN `weeksLived` - or a NaN
 * mark - would reopen the bypass. A non-finite value means "unknown week",
 * which falls back to the gate being CLOSED for a mark that exists at all.
 * Exported for tests.
 */
export function quickActionUsedThisWeek(mark: unknown, weeksLived: unknown): boolean {
 if (typeof mark !== 'number') return false;
 if (!Number.isFinite(mark) || !Number.isFinite(weeksLived)) return true;
 return mark === weeksLived;
}

/**
 * The quick-action updater, pure so it can be tested: returns `prev` unchanged
 * to refuse. Every check runs against `prev`, never a snapshot, so two taps in
 * one React batch cannot both pass - the weekly gate AND the cost (`social`
 * and `exercise` are different actions, so the gate lets both through in one
 * batch, and both would read the same stale energy). Refuses in jail
 * (HOME-14), and charges cash through `applyMoneyDelta` (§4.4), so the meal
 * lands in the daily summary and the ceiling clamp like every other charge.
 * Exported for tests.
 */
export function applyHudQuickAction(prev: GameState, action: string, deltas: HudQuickActionDeltas): GameState {
 if (!prev?.stats) return prev;
 if (isPlayerJailed(prev)) return prev;
 if (quickActionUsedThisWeek(prev.settings?.quickActionWeeks?.[action], prev.weeksLived)) return prev;
 const st = prev.stats;
 if (deltas.energy != null && deltas.energy < 0 && (st.energy ?? 0) < -deltas.energy) return prev;
 let base: GameState = prev;
 if (deltas.money != null && deltas.money !== 0) {
 const spend = applyMoneyDelta(prev, deltas.money, `Quick action: ${action}`);
 if (!spend) return prev;
 base = { ...prev, ...spend };
 }
 const clamp = (v: number) => Math.max(0, Math.min(100, v));
 const bs = base.stats;
 return {
 ...base,
 settings: {
 ...prev.settings,
 quickActionWeeks: { ...(prev.settings?.quickActionWeeks ?? {}), [action]: prev.weeksLived ?? 0 },
 },
 stats: {
 ...bs,
 health: deltas.health != null ? clamp((bs.health ?? 0) + deltas.health) : bs.health,
 // Through the happiness taper, like every other gain (CLAUDE.md 4.3). A
 // loss passes through unscaled.
 happiness: deltas.happiness != null
 ? clamp((bs.happiness ?? 0) + scaledHappinessGain(bs.happiness ?? 0, deltas.happiness))
 : bs.happiness,
 energy: deltas.energy != null ? clamp((bs.energy ?? 0) + deltas.energy) : bs.energy,
 // Through Peak Performance, like the gym and the health activities.
 fitness: deltas.fitness != null ? clamp((bs.fitness ?? 0) + fitnessGainAfterSkills(prev, deltas.fitness)) : bs.fitness,
 },
 };
}

/**
 * True when a cash change is big enough to COUNT (SYSTEM 3.8 step 3): at least
 * `nextWeek.cash.countUpShare` (1%) of the cash it moved from. From zero or
 * below, any whole-dollar move counts. Exported for tests.
 */
export function cashChangeCounts(from: number, to: number): boolean {
 const change = Math.abs(to - from);
 if (!Number.isFinite(change) || change < 1) return false;
 if (!(from > 0)) return true;
 return change / from >= nextWeekMotion.cash.countUpShare;
}

/**
 * HUD cash. Routine changes keep `AnimatedMoney`'s instant value + pop: money
 * reads true the moment an action applies it. A WEEK landing that moved cash
 * by 1% or more counts from the old figure to the new one over
 * `duration.celebrate` with `NumberHero` (the sanctioned JS-driven text count,
 * SYSTEM 5.4), laid over the real figure, which stays mounted underneath to
 * hold the width and the chip's layout. Reduce Motion: no count, the value
 * jumps. Only a week counts: a purchase or a sale must never show a wrong
 * number for 700 ms (the reason `AnimatedMoney` stopped counting).
 */
function HudCash({ value, weeksLived, reducedMotion }: { value: number; weeksLived: number; reducedMotion: boolean }) {
 const [track, setTrack] = useState({ value, week: weeksLived, from: value, seq: 0, counting: false });
 // Derived during render (the "previous prop" pattern) so the big change never
 // reaches `AnimatedMoney` with its pop still armed.
 if (track.value !== value || track.week !== weeksLived) {
 const counts = !reducedMotion && track.value !== value && weeksLived === track.week + 1 && cashChangeCounts(track.value, value);
 setTrack({
 value,
 week: weeksLived,
 from: track.value,
 seq: counts ? track.seq + 1 : track.seq,
 counting: counts,
 });
 }
 const counting = track.counting && !reducedMotion;
 useEffect(() => {
 if (!counting) return undefined;
 const done = setTimeout(() => setTrack((t) => (t.seq === track.seq ? { ...t, counting: false } : t)), nextWeekMotion.cash.duration);
 return () => clearTimeout(done);
 }, [counting, track.seq]);

 return (
 <View style={styles.chipTextContainer}>
 <View style={counting ? HUD_CASH_HIDDEN : null}>
 <AnimatedMoney
 value={value}
 style={styles.cashText}
 prefix=""
 formatValue={formatHudMoney}
 emphasizeChange={!counting}
 />
 </View>
 {counting && (
 <View testID="hud-cash-count" pointerEvents="none" style={HUD_CASH_COUNT} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
 <NumberHero
 key={track.seq}
 value={value}
 from={track.from}
 countUp
 countDuration={nextWeekMotion.cash.duration}
 size="medium"
 format={formatHudMoney}
 />
 </View>
 )}
 </View>
 );
}

/**
 * HUD gems (IM3-07). A GAIN of `GEM_COUNT_MIN` (5) or more - a claim, an
 * achievement mint, a top-up - counts from the old balance over
 * `duration.celebrate` with `NumberHero` in the chip's own type; a spend or a
 * small change snaps (a balance still counting down after a purchase would
 * show gems the player no longer has). The real figure stays mounted under
 * the count to hold the chip's width. A tap while counting lands the count
 * and still opens the wallet: a count never blocks input. Reduce Motion: no
 * count. Exported for tests.
 */
export function HudGems({ value, reducedMotion, onPress }: { value: number; reducedMotion: boolean; onPress: () => void }) {
 const count = useLandingCount({
 value,
 step: 0,
 counts: gemGainCounts,
 reducedMotion,
 durationMs: duration.celebrate,
 });
 return (
 <Pressable
 testID="hud-gems"
 onPress={() => {
 count.skip();
 onPress();
 }}
 accessibilityLabel={`Gems: ${formatGems(value)}`}
 accessibilityRole="button"
 accessibilityHint="Opens your gem wallet, top-ups and upgrades"
 style={({ pressed }) => [styles.gemBalanceTarget, pressed && { opacity: PRESSED_OPACITY }]}
 >
 <View style={styles.gemBalanceContent}>
 <Gem size={scale(12)} color={STAT_IDENTITY.gems.color} style={styles.chipIcon} />
 <View style={styles.gemNumberContainer}>
 <Text maxFontSizeMultiplier={textCaps.chrome}
 style={[styles.chipText, styles.gemNumber, count.counting ? HUD_CASH_HIDDEN : null]}
 numberOfLines={1}
 >
 {formatGems(value)}
 </Text>
 {count.counting && (
 <View testID="hud-gems-count" pointerEvents="none" style={HUD_CASH_COUNT} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
 <NumberHero
 key={count.seq}
 value={value}
 from={count.from}
 countUp
 countDuration={duration.celebrate}
 size="medium"
 format={formatGems}
 numberStyle={[styles.chipText, styles.gemNumber]}
 />
 </View>
 )}
 </View>
 </View>
 </Pressable>
 );
}

const HUD_CASH_HIDDEN = { opacity: 0 };
const HUD_CASH_COUNT = { position: 'absolute' as const, top: 0, left: 0 };

/** The months as the game stores them (`date.month`, e.g. 'February'). */
export const HUD_MONTHS_LONG = [
 'January', 'February', 'March', 'April', 'May', 'June',
 'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/**
 * The HUD date as one short line ("Feb · wk 4") plus the full spoken form
 * ("February 2025, week 4, age 20"). Exported for tests.
 *
 * The line ALWAYS uses a 3-letter month. `date.month` is stored as the full
 * name, and "February · wk 4" needs ~103 pt where row 1 leaves ~78 at 375 pt,
 * so a late life read "February ..." with the week cut off (stage-2 shots).
 * VoiceOver keeps the full month and the year. The year and the age are not
 * on the line; the age is on row 2, the year in the spoken form and the
 * season sheet. A missing month drops out of the line rather than printing
 * "Unknown", which would not fit either.
 */
export function describeHudDate(date?: { week?: number; year?: number; month?: string | number; age?: number }): { line: string; spoken: string } {
 const longMonth = ((): string => {
 const raw = date?.month;
 if (raw === undefined || raw === null || raw === '') return '';
 const asNumber = typeof raw === 'number' ? raw : Number(String(raw).trim());
 if (Number.isFinite(asNumber) && String(raw).trim() !== '') {
 return HUD_MONTHS_LONG[Math.max(0, Math.min(11, Math.floor(asNumber) - 1))];
 }
 // Tolerate legacy shapes such as "March Week 2".
 const cleaned = String(raw).replace(/\s*Week\s*\d+/i, '').replace(/\d+/g, '').trim();
 if (!cleaned) return '';
 const known = HUD_MONTHS_LONG.find((m) => m.toLowerCase().startsWith(cleaned.slice(0, 3).toLowerCase()));
 return known ?? cleaned;
 })();
 const shortMonth = longMonth.slice(0, 3);
 // A month is 52/12 = 4.33 weeks, so `resolveCalendar` gives four months a
 // year a fifth week. Clamping to 4 froze the line on "wk 4" for two presses
 // and VoiceOver said "week 4 of 4" twice (HOME-1). No "of N" either: the
 // month's length is not fixed.
 const week = Math.min(5, Math.max(1, Math.floor(date?.week ?? 1)));
 const year = Math.floor(date?.year || 2025);
 const age = Math.floor(date?.age || 0);
 return {
 line: shortMonth ? `${shortMonth} · wk ${week}` : `wk ${week}`,
 spoken: `${longMonth ? `${longMonth} ` : ''}${year}, week ${week}, age ${age}`,
 };
}

/**
 * Next week - the HUD's one filled control. Owns its own busy state so a tick
 * re-renders only this button. The tap handler is unchanged from the old
 * right column (claim before paint, release on completion, ads only after a
 * committed week and never over a decision).
 *
 * The reaction (SYSTEM 3.8, S1 "Next Week target"): while the tick runs, a
 * 2 pt progress sweep traces the button's own border (it replaced a looping
 * spinner: one native-driven pass, no loop). After a COMMITTED week the button
 * picks the ONE thing the world reacts to (`weekReaction`, committed state
 * only) and emits it as a week pulse for the Home stage, then fires
 * `cue('weekAdvance')` once when the numbers land (`duration.reveal` after the
 * commit). Nothing here blocks input: the land is a timer, and a new tap
 * cancels a land still pending and simply starts the next week.
 */
const NextWeekButton = React.memo(function NextWeekButton() {
 // Hooks must be called unconditionally - if provider isn't ready, the error will be caught by ErrorBoundary
 const { nextWeek } = useGameActions();
 const { AnimatedView, animatedStyle, onPressIn, onPressOut } = usePressableScale();
 // Read committed state at the breakpoint, including events raised by this tick.
 const getGameState = useGameStateGetter();
 const { showError } = useError();
 const reduced = useReducedMotion();
 const reducedRef = useRef(reduced);
 reducedRef.current = reduced;

 const [isAdvancingWeek, setIsAdvancingWeek] = useState(false);
 const sweep = useRef(new Animated.Value(0)).current;
 const advancingRef = useRef(false);
 const frameRef = useRef<number | null>(null);
 const landRef = useRef<ReturnType<typeof setTimeout> | null>(null);
 // The committed state when the last week landed: the week's reaction compares
 // pay and housing against it, so a raise or a move made between weeks lights
 // the week that follows (IM3-02).
 const lastLandedRef = useRef<GameState | null>(null);
 const mountedRef = useRef(true);
 useEffect(() => {
 mountedRef.current = true;
 return () => {
 mountedRef.current = false;
 if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
 if (landRef.current !== null) clearTimeout(landRef.current);
 };
 }, []);

 // The progress sweep: ONE pass around the border over `duration.celebrate`
 // while the tick runs, then it holds (a full outline reads "still working"
 // on a slow tick). No loop, so nothing here needs an ambient gate. Reduce
 // Motion: the outline appears whole at once (the end state).
 useEffect(() => {
 sweep.stopAnimation();
 if (!isAdvancingWeek) {
 sweep.setValue(0);
 return undefined;
 }
 if (reduced) {
 sweep.setValue(1);
 return undefined;
 }
 sweep.setValue(0);
 const pass = Animated.timing(sweep, {
 toValue: 1,
 duration: duration.celebrate,
 easing: easing.standard,
 useNativeDriver: true,
 });
 pass.start();
 return () => {
 pass.stop();
 };
 }, [isAdvancingWeek, reduced, sweep]);

 return (
 <View style={styles.nextWeekContainer}>
 <AnimatedView style={animatedStyle}>
 <Pressable style={({ pressed }) => [pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => {
 // Claim synchronously: two taps can arrive before React renders disabled.
 if (advancingRef.current) return;
 advancingRef.current = true;
 // A land still pending from the last week is cancelled: the player has
 // moved on, and the new week brings its own (HIG "let people cancel").
 if (landRef.current !== null) {
 clearTimeout(landRef.current);
 landRef.current = null;
 }
 // The committed state before the tick, for the week's reaction.
 const before = getGameState();
 const weeksBefore = before.weeksLived;
 // Silent on press (owner decision, IM1-04): the week is ONE beat, felt
 // and heard when the numbers land (`announceWeekLanded`), never on the
 // tap. The press answers with the scale and the border sweep only.
 setIsAdvancingWeek(true);
 // Paint immediate feedback before the canonical simulation runs. Completion,
 // never a timeout, releases the control while a slow tick is still in flight.
 frameRef.current = requestAnimationFrame(() => {
 frameRef.current = null;
 void (async () => {
 try {
 await nextWeek();
 if (!mountedRef.current) return;
 const committed = getGameState();
 // Canonical nextWeek also resolves on a rejected/no-op tick. Only a real
 // committed week may open an annual ad, and never over a pending decision.
 if (committed.weeksLived === weeksBefore + 1) {
 const last = lastLandedRef.current;
 const since = last && last.lineageId === before.lineageId && last.weeksLived === weeksBefore ? last : null;
 lastLandedRef.current = committed;
 announceWeekLanded(before, committed, reducedRef.current, landRef, since);
 const blocked = committed.showDeathPopup === true || committed.showWeddingPopup === true ||
   (committed.jailWeeks ?? 0) > 0 || !!committed.lifeMoments?.pendingMoment ||
   modalEventCount(committed) > 0;
 const weeksThisLife = weeksSinceLifeStart(committed.weeksLived, committed.lifeStartWeek);
 // The year-end rewarded break first (lib/ads/yearEndBreak.ts); the plain
 // interstitial only when no break was offered for this boundary.
 const offeredBreak = await maybeOfferYearEndBreak(committed, { blocked, weeksThisLife });
 if (!offeredBreak && mountedRef.current) {
 await maybeShowInterstitialForWeek(committed.weeksLived, {
 adsRemoved: areAdsRemoved(committed),
 blocked,
 weeksThisLife,
 isPayer: isPayingPlayer(committed.settings),
 });
 }
 }
 } catch (error) {
 logger.error('Weekly interaction failed:', error);
 if (mountedRef.current) showError('weekly-interaction', 'Could not finish the weekly transition. Please try again.');
 } finally {
 advancingRef.current = false;
 if (mountedRef.current) setIsAdvancingWeek(false);
 }
 })();
 });
 }}
 onPressIn={onPressIn}
 onPressOut={onPressOut}
 disabled={isAdvancingWeek}
 // Drawn 36 pt tall; the slop brings the primary action to 44 pt.
 hitSlop={NEXT_WEEK_SLOP}
 accessibilityLabel={isAdvancingWeek ? 'Advancing to next week' : 'Advance to next week'}
 accessibilityRole="button"accessibilityState={{ disabled: isAdvancingWeek, busy: isAdvancingWeek }}
 >
 {/* LABELED: the game's primary action and highest-frequency tap. The
     fill is the brand primary (VIS-6), the one fill on the bar. While a
     tick runs the fill steps back and the sweep traces the border; the
     label stays, so the button keeps its width and row 1 does not shift. */}
 <View style={[styles.nextWeekButton, { backgroundColor: isAdvancingWeek ? colors.dark.surfaceInteractive : actionColors.primary }]}>
 <Text
 maxFontSizeMultiplier={textCaps.chrome}
 numberOfLines={1}
 adjustsFontSizeToFit
 minimumFontScale={0.8}
 style={styles.nextWeekLabel}
 >
 Next week
 </Text>
 {isAdvancingWeek && <NextWeekSweep progress={sweep} />}
 </View>
 </Pressable>
 </AnimatedView>
 </View>
 );
});

/**
 * After a committed week: emit the ONE reaction for the Home stage now, and
 * fire the land cue (`light` haptic) once the numbers have landed. If a vital
 * crossed into critical this week, the land fires `warning` instead and that
 * ring flashes once (IM1-02). The `week`
 * SOUND is not played here: `GameAudioBridge` already plays it for every
 * committed week, so the cue is asked for its haptic only (`soundEnabled:
 * false`) rather than playing the sound twice. Keyed on the week, so the cue's
 * de-dupe can never fire it twice for one week. Reduce Motion: the numbers
 * jump, so the land is immediate (haptic unchanged). Exported for tests.
 */
export function announceWeekLanded(
 before: GameState,
 committed: GameState,
 reducedMotion: boolean,
 landRef: { current: ReturnType<typeof setTimeout> | null },
 since: GameState | null = null,
): void {
 try {
 emitWeekPulse(weekReaction(before, committed, since));
 } catch (error) {
 // Decoration: a reaction must never break the week flow.
 logger.debug('week reaction unavailable', { error });
 }
 const crossed = criticalCrossing(before, committed);
 const land = () => {
 landRef.current = null;
 const key = `week:${committed.lineageId}:${committed.weeksLived}`;
 if (crossed) {
 // A vital crossed into critical this week (IM1-02 `warning`): the land's
 // one haptic is the warning instead of the light tap, and that ring
 // flashes once. Still one beat: the `week` sound is GameAudioBridge's,
 // so this cue's own sound stays off. Keyed on the week and the vital,
 // so it fires once per crossing and never repeats while it stays low.
 cue('warning', { soundEnabled: false, key: `${key}:${crossed}` });
 flashRing(crossed);
 return;
 }
 // Sound off here on purpose: GameAudioBridge plays `week` at this same
 // land moment and is its one player (no double play).
 cue('weekAdvance', { soundEnabled: false, key });
 };
 if (reducedMotion) {
 land();
 return;
 }
 landRef.current = setTimeout(land, duration.reveal);
}

/**
 * The vital this week pushed INTO the critical band (above `CRITICAL_VITAL`
 * before, at or under it after), or null. Several at once: the lowest. A vital
 * that was already critical is not a crossing, so a low week does not warn
 * again. Committed state only. Exported for tests.
 */
export function criticalCrossing(before: GameState, committed: GameState): PreviewVital | null {
 const vitals: PreviewVital[] = ['health', 'energy', 'happiness'];
 let worst: { vital: PreviewVital; value: number } | null = null;
 for (const vital of vitals) {
 const was = before.stats?.[vital];
 const now = committed.stats?.[vital];
 if (typeof was !== 'number' || typeof now !== 'number') continue;
 if (was > CRITICAL_VITAL && now <= CRITICAL_VITAL && (!worst || now < worst.value)) {
 worst = { vital, value: now };
 }
 }
 return worst ? worst.vital : null;
}

/**
 * The 2 pt progress sweep along the Next week button's own border (SYSTEM 3.8
 * step 1). Four edge segments driven by ONE native value: top (0-25%), right,
 * bottom, left, each growing from the corner where the last one ended, so the
 * outline is traced clockwise and ends as a full four-sided ring (a progress
 * outline, never a one-sided stripe; Hard Rule #7). The rounded container
 * clips the segment ends to the button's corner radius.
 */
function NextWeekSweep({ progress }: { progress: Animated.Value }) {
 const segment = (from: number, to: number) =>
 progress.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' });
 const w = nextWeekMotion.press.sweepWidth;
 return (
 <View testID="next-week-sweep" pointerEvents="none" style={SWEEP_STYLES.frame}>
 <Animated.View style={[SWEEP_STYLES.edge, { top: 0, left: 0, right: 0, height: w, transformOrigin: 'left', transform: [{ scaleX: segment(0, 0.25) }] }]} />
 <Animated.View style={[SWEEP_STYLES.edge, { top: 0, right: 0, bottom: 0, width: w, transformOrigin: 'top', transform: [{ scaleY: segment(0.25, 0.5) }] }]} />
 <Animated.View style={[SWEEP_STYLES.edge, { bottom: 0, left: 0, right: 0, height: w, transformOrigin: 'right', transform: [{ scaleX: segment(0.5, 0.75) }] }]} />
 <Animated.View style={[SWEEP_STYLES.edge, { top: 0, left: 0, bottom: 0, width: w, transformOrigin: 'bottom', transform: [{ scaleY: segment(0.75, 1) }] }]} />
 </View>
 );
}

const SWEEP_STYLES = {
 frame: {
 position: 'absolute' as const,
 top: 0,
 left: 0,
 right: 0,
 bottom: 0,
 borderRadius: radius.control,
 overflow: 'hidden' as const,
 },
 edge: {
 position: 'absolute' as const,
 backgroundColor: accentSplit.brand,
 },
};


// Export memoized TopStatsBar - no props, so it will re-render on gameState changes
// but we've optimized it to only subscribe to specific gameState properties
export default React.memo(TopStatsBarComponent);
