// components/TopStatsBar.tsx
import React, { useState, useRef, useEffect, useMemo, useCallback, Suspense } from 'react';
import AutoSaveIndicator from '@/components/AutoSaveIndicator';
import { View,
 Text,
 TouchableOpacity,
 Animated,
 useWindowDimensions,
 Easing } from 'react-native';
import {
 responsivePadding,
 responsiveFontSize,
 responsiveSpacing,
 scale,
 isSmallDevice,
 isIPad,
 isAndroidXLarge,
} from '@/utils/scaling';
import { useGameActions } from '@/contexts/GameContext';
import { useGameSelector, useSetGameState, useGameStateGetter, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { useGemStore } from '@/contexts/GemStoreContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { maybeShowInterstitialForWeek } from '@/lib/ads/interstitial';
import { maybeOfferYearEndBreak } from '@/lib/ads/yearEndTrigger';
import { isPayingPlayer } from '@/lib/ads/yearEndBreak';
import { areAdsRemoved } from '@/lib/ads/rewardedAd';
import { modalEventCount } from '@/lib/events/routing';
import { useError } from '@/contexts/UIUXContext';
import { logger } from '@/utils/logger';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { fitnessGainAfterSkills } from '@/lib/skillTrees/lifeSkillEffects';
import AnimatedMoney from '@/components/ui/AnimatedMoney';
import GoldStoreButton from '@/components/ui/GoldStoreButton';
import LiquidGlassDisc from '@/components/ui/LiquidGlassDisc';
import ProgressRing from '@/components/ui/ProgressRing';
import { styles } from '@/components/TopStatsBarStyles';
import {
 Gem,
 Plus,
 Settings,
 ArrowRightCircle,
 Coffee,
 Apple,
 Dumbbell,
 Crown,
 AlertTriangle,
} from 'lucide-react-native';
// SicknessModal is rendered once at the root in app/_layout.tsx - no second mount here.
import SeasonalIndicator from './SeasonalIndicator';
import usePressableScale from '@/hooks/usePressableScale';
import { useFeedback } from '@/utils/feedbackSystem';
import { usePerformanceMonitor } from '@/utils/performanceOptimization';
import { getProgressAccessibilityProps, ACCESSIBILITY_HINTS } from '@/utils/accessibility';
import { formatHudMoney, formatMoney } from '@/utils/moneyFormatting';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import { actionColors, colors as themeColors } from '@/lib/config/theme';
// Rarely-opened modals - lazy-loaded and only mounted when open, so they no
// longer sit permanently mounted with visible={false} (which kept their trees
// built on every TopStatsBar render).
// HUD quick-action pills draw ~24pt tall (xs padding around a 16pt icon).
const QUICK_ACTION_SLOP = hitSlopToMinTarget(scale(24)).top;

/**
 * Places the long-press hint dot on the vital ring's lower-right edge (the
 * disease badge owns the upper-right). A dark rim keeps it readable over the
 * ring stroke. Local because TopStatsBarStyles holds the dot's base look.
 */
const VITAL_MORE_HINT_ON_RING = {
 position: 'absolute' as const,
 right: -scale(1),
 bottom: -scale(1),
 width: scale(7),
 height: scale(7),
 borderRadius: scale(3.5),
 borderWidth: 1,
 borderColor: themeColors.dark.surfaceInset,
};
// VIS-5: the gem '+' used to take a 44pt-wide LAYOUT box for a 16pt badge, and
// the wallet chip beside it paid for that width - cash clipped to "$4,7…" as
// soon as the gem count reached two digits. The box is now drawn narrow and the
// missing width comes back as hitSlop, so the touch target is still 44pt while
// the most-read number in the game gets the room.
const GEM_PLUS_WIDTH = scale(28);
const GEM_PLUS_SLOP = hitSlopToMinTarget(GEM_PLUS_WIDTH).left;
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
 const userProfile = useGameSelector((s) => s?.userProfile);
 const diseases = useGameSelector((s) => s?.diseases) || [];
 const hasDiseases = diseases.length > 0;
 const hasCriticalDisease = diseases.some(d => d.severity === 'critical');
 const hasSeriousDisease = diseases.some(d => d.severity === 'serious');


 const { success, info, buttonPress, haptic } = useFeedback();
 const { logRender } = usePerformanceMonitor();
 // App-level IAP store launcher (single mount lives in GemStoreProvider).
 const { openStore } = useGemStore();

 // Single modal state - only one modal open at a time, reduces re-renders
 type ModalName = 'settings'|'prestige'|'energyBreakdown'|'happinessBreakdown'|'healthBreakdown'|'moneyBreakdown'| null;
 const [openModal, setOpenModal] = useState<ModalName>(null);
 const [showQuickActions, setShowQuickActions] = useState<string | null>(null);
 const closeModal = useCallback(() => setOpenModal(null), []);

 // Glow anims (native driver) - drives a native opacity overlay; memoized so
 // the value identities stay stable across renders.
 const glowAnimations = useMemo(() => ({
 health: new Animated.Value(0),
 happiness: new Animated.Value(0),
 energy: new Animated.Value(0),
 }), []);
 // The low-vital glow is an ambient attention cue: it only starts while the
 // screen is visible, and an in-flight glow is parked at rest when the screen
 // blurs or the app backgrounds. Read through a ref so the stat effect below
 // keeps its deps (a refocus must not replay the cue).
 const ambient = useAmbientActive();
 const ambientRef = useRef(ambient);
 ambientRef.current = ambient;
 useEffect(() => {
 if (ambient) return;
 (Object.keys(glowAnimations) as (keyof typeof glowAnimations)[]).forEach((key) => {
 glowAnimations[key].stopAnimation();
 glowAnimations[key].setValue(0);
 });
 }, [ambient, glowAnimations]);

 // Stat anims (JS driver) - must be initialized before early return (Rules of Hooks)
 const animatedStats = useRef({
 health: new Animated.Value(stats?.health ?? 0),
 happiness: new Animated.Value(stats?.happiness ?? 0),
 energy: new Animated.Value(stats?.energy ?? 0),
 }).current;

 const { width } = useWindowDimensions();

 const shouldGlow = (value: number) => value >= 90 || value <= 20;

 // Read at tap time for the workout toast's Peak Performance scaling, without
 // subscribing the HUD to the life-skill tree.
 const readStateForQuickAction = useGameStateGetter();

 const handleQuickAction = useCallback((action: string) => {
 buttonPress();
 setShowQuickActions(null);

 const clamp = (v: number) => Math.max(0, Math.min(100, v));

 // ONE USE PER ACTION PER GAME WEEK.
 //
 // The comment that used to sit here claimed each action was "a self-limiting
 // trade (spends a resource) so none is a free, spammable win". That was false:
 // `rest` had no gate of any kind, so rest -> social netted +6 energy and
 // +5 happiness per cycle, repeatable forever from the always-visible HUD, and
 // `exercise` then turned the free energy into free fitness and health. Energy
 // is the currency that gates street jobs, crime, health activities and
 // hobbies, so this was a general-purpose bypass of the whole weekly budget.
 // 2026-07-30 audit UX-R1-02.
 // `Number.isFinite`, not `typeof === 'number'`, and both sides normalized.
 // `NaN === NaN` is false, so a save carrying a NaN `weeksLived` - or a NaN
 // mark - made this return false unconditionally and reopened the very bypass
 // the gate exists to close. A non-finite value means "unknown week", which
 // must fall back to the gate being CLOSED for a mark that exists at all.
 const usedThisWeek = (prev: GameState, id: string): boolean => {
 const mark = prev?.settings?.quickActionWeeks?.[id];
 if (typeof mark !== 'number') return false;
 const week = prev?.weeksLived;
 if (!Number.isFinite(mark) || !Number.isFinite(week)) return true;
 return mark === week;
 };

 /** Can `prev` pay this action's cost? Checked against `prev`, never a snapshot. */
 const canPay = (
 prev: GameState,
 deltas: { money?: number; energy?: number },
 ): boolean => {
 const st = prev.stats ?? ({} as GameState['stats']);
 if (deltas.money != null && deltas.money < 0 && (st.money ?? 0) < -deltas.money) return false;
 if (deltas.energy != null && deltas.energy < 0 && (st.energy ?? 0) < -deltas.energy) return false;
 return true;
 };

 // One refusal path, so the two callers below cannot drift in wording or
 // haptic. (Review of this change flagged the duplication.)
 const refuseWeeklyGate = () => {
 haptic('warning');
 info('Already done that this week - come back next week.');
 };

 const apply = (
 deltas: Partial<{ health: number; happiness: number; energy: number; fitness: number; money: number }>,
 msg: string,
 ) => {
 setGameState(prev => {
 // Re-check against `prev`, not the captured selector value, so two taps
 // in the same React batch cannot both pass - the weekly gate AND the
 // cost. The cost matters on its own: `social` (−8 energy) and `exercise`
 // (−12 energy) are different actions, so the weekly gate lets both
 // through in one batch, and both would read the same stale 15 energy
 // from the selector snapshot and pass. Charging against `prev` refuses
 // the second instead of clamping the balance at 0 and granting anyway.
 if (usedThisWeek(prev, action) || !canPay(prev, deltas)) return prev;
 const st = prev.stats;
 return {
 ...prev,
 settings: {
 ...prev.settings,
 quickActionWeeks: { ...(prev.settings?.quickActionWeeks ?? {}), [action]: prev.weeksLived ?? 0 },
 },
 stats: {
 ...st,
 health: deltas.health != null ? clamp((st.health ?? 0) + deltas.health) : st.health,
 // Through the happiness taper, like every other gain (CLAUDE.md
 // 4.3). A loss passes through unscaled.
 happiness: deltas.happiness != null
 ? clamp((st.happiness ?? 0) + scaledHappinessGain(st.happiness ?? 0, deltas.happiness))
 : st.happiness,
 energy: deltas.energy != null ? clamp((st.energy ?? 0) + deltas.energy) : st.energy,
 // Through Peak Performance, like the gym and the health activities.
 fitness: deltas.fitness != null ? clamp((st.fitness ?? 0) + fitnessGainAfterSkills(prev, deltas.fitness)) : st.fitness,
 money: deltas.money != null ? Math.max(0, (st.money ?? 0) + deltas.money) : st.money,
 },
 };
 });
 haptic('success');
 success(msg);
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
 if (usedThisWeek({ settings, weeksLived } as GameState, action)) {
 refuseWeeklyGate();
 return;
 }
 // The toast states the gain the updater will actually apply: taper
 // included, and clamped at 100 - at 98 health "+7 health" applied +2.
 const room = (current: number | undefined, n: number) => Math.max(0, Math.min(n, 100 - (current ?? 0)));
 const joy = (n: number) => room(stats?.happiness, Math.round(scaledHappinessGain(stats?.happiness ?? 0, n)));
 switch (action) {
 case 'eat':
 if ((s.money ?? 0) < 12) { haptic('warning'); info('Need $12 to grab a healthy meal.'); return; }
 apply({ money: -12, health: 7, happiness: 4 }, `Healthy meal - +${room(stats?.health, 7)} health, +${joy(4)} happiness.`);
 break;
 case 'rest':
 // Resting at full energy used to spend the weekly slot and cost 5
 // happiness for a "+14 energy" toast that added nothing.
 if ((s.energy ?? 0) >= 100) { haptic('warning'); info('Already fully rested.'); return; }
 apply({ happiness: -5, energy: 14 }, `You rest up - +${Math.min(14, 100 - (s.energy ?? 0))} energy (−5 happiness).`);
 break;
 case 'social':
 if ((s.energy ?? 0) < 8) { haptic('warning'); info('Too tired to socialize right now.'); return; }
 apply({ energy: -8, happiness: 10 }, `Good company - +${joy(10)} happiness.`);
 break;
 case 'exercise': {
 if ((s.energy ?? 0) < 12) { haptic('warning'); info('Too tired to work out right now.'); return; }
 const workout = Math.round(fitnessGainAfterSkills(readStateForQuickAction(), 6));
 apply({ energy: -12, fitness: 6, health: 5 }, `Great workout - +${room(stats?.fitness, workout)} fitness, +${room(stats?.health, 5)} health.`);
 break;
 }
 }
 }, [buttonPress, haptic, success, info, setGameState, stats, settings, weeksLived, saveGame, readStateForQuickAction]);



 // Optimized animation effect with better performance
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

 // Use requestAnimationFrame for smoother animations
 const animateStats = () => {
 // Stop any existing animations first to prevent conflicts
 animatedStats.health.stopAnimation();
 animatedStats.happiness.stopAnimation();
 animatedStats.energy.stopAnimation();

 // Use timing animations with native driver for better performance
 const healthAnimation = Animated.timing(animatedStats.health, {
 toValue: to(stats.health),
 duration: 0, // Instant snap - stat drain/gain shows the moment state changes
 useNativeDriver: false, // Keep false for width animations
 easing: Easing.out(Easing.quad), // Smoother easing
 });

 const happinessAnimation = Animated.timing(animatedStats.happiness, {
 toValue: to(stats.happiness),
 duration: 0,
 useNativeDriver: false,
 easing: Easing.out(Easing.quad),
 });

 const energyAnimation = Animated.timing(animatedStats.energy, {
 toValue: to(stats.energy),
 duration: 0,
 useNativeDriver: false,
 easing: Easing.out(Easing.quad),
 });

 // Start all animations simultaneously to prevent stuttering
 Animated.parallel([
 healthAnimation,
 happinessAnimation,
 energyAnimation,
 ]).start();
 };

 const runGlow = (key: 'health'|'happiness'|'energy', value: number) => {
 // R-perf: native driver. The glow value now drives ONLY a native-compatible
 // `opacity` overlay (see progressFill below), so this continuous loop runs on
 // the UI thread and no longer touches the JS thread every frame - it stopped
 // janking the already-busy post-tick window.
 if (shouldGlow(value) && ambientRef.current) {
 // NOISE: pulse a few cycles as an attention cue, then rest. The old
 // unbounded loop kept the HUD pulsing for as long as the stat stayed
 // low - which early-game is basically always.
 const glowLoop = Animated.loop(
 Animated.sequence([
 Animated.timing(glowAnimations[key], {
 toValue: 1,
 duration: 1200,
 useNativeDriver: true,
 easing: Easing.inOut(Easing.ease)
 }),
 Animated.timing(glowAnimations[key], {
 toValue: 0,
 duration: 1200,
 useNativeDriver: true,
 easing: Easing.inOut(Easing.ease)
 }),
 ]),
 { iterations: 3 }
 );
 glowLoop.start();
 return glowLoop;
 } else {
 const glowStop = Animated.timing(glowAnimations[key], {
 toValue: 0,
 duration: 300,
 useNativeDriver: true,
 easing: Easing.out(Easing.ease)
 });
 glowStop.start();
 return glowStop;
 }
 };

 // Use requestAnimationFrame for smoother updates
 const rafId = requestAnimationFrame(animateStats);

 const activeGlowAnimations = [
 runGlow('health', stats.health),
 runGlow('happiness', stats.happiness),
 runGlow('energy', stats.energy)
 ].filter(Boolean);

 // Cleanup function
 return () => {
 cancelAnimationFrame(rafId);
 animatedStats.health.stopAnimation();
 animatedStats.happiness.stopAnimation();
 animatedStats.energy.stopAnimation();
 activeGlowAnimations.forEach(anim => anim?.stop());
 };
 // P1-5: drop `stats` (object identity changes every save under the new
 // GameStateProvider behaviour) - primitive deps suffice. `animatedStats` and
 // `glowAnimations` are stable refs from useRef.
 }, [stats?.health, stats?.happiness, stats?.energy]);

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
 key:'health',
 icon: STAT_IDENTITY.health.Icon,
 value: stats.health,
 gradient: [STAT_IDENTITY.health.color, '#F87171'] as [string, string],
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
 key: 'happiness',
 icon: STAT_IDENTITY.happiness.Icon,
 value: stats.happiness,
 gradient: [STAT_IDENTITY.happiness.color, '#FBBF24'] as [string, string],
 max: 100,
 quickActions: [
 { id: 'social', icon: Coffee, label: 'Socialize', action: () => handleQuickAction('social') },
 { id: 'eat', icon: Apple, label: 'Eat Healthy', action: () => handleQuickAction('eat') },
 ],
 },
 {
 key: 'energy',
 icon: STAT_IDENTITY.energy.Icon,
 value: stats.energy,
 gradient: [STAT_IDENTITY.energy.color, '#60A5FA'] as [string, string],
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

 // Standardized breakpoint for small devices (covers iPhone SE and Android small devices)
 const SMALL_DEVICE_BREAKPOINT = 360;
 const isVerySmallDevice = isSmallDevice() && width < SMALL_DEVICE_BREAKPOINT;

 // Don't render if no game state or if we're in onboarding
 if (!stats ||!userProfile) return null;

 const darkMode =!!settings?.darkMode;
 // Dynamic container padding for small devices - more conservative
 const containerPadding = isVerySmallDevice
 ? responsivePadding.horizontal * 0.7 // Reduced from 0.8
: responsivePadding.horizontal * 1.2;
 const containerMinHeight = isIPad()
 ? scale(200)
: (isVerySmallDevice ? scale(140): scale(160));
 const containerStyle = [
 styles.container,
 darkMode && styles.containerDark,
 { paddingHorizontal: containerPadding, minHeight: containerMinHeight }
 ];
 const iconColor = darkMode ? '#E2E8F0': '#0F172A';

 const formatGems = (amount: number) => {
 const a = Math.floor(amount || 0);
 // Always remove decimals in TopStatsBar for better readability
 if (a >= 1_000_000_000_000_000) {
 return `${Math.floor(a / 1_000_000_000_000_000)}Q`;
 }
 if (a >= 1_000_000_000_000) {
 return `${Math.floor(a / 1_000_000_000_000)}T`;
 }
 if (a >= 1_000_000_000) {
 return `${Math.floor(a / 1_000_000_000)}B`;
 }
 if (a >= 1_000_000) {
 return `${Math.floor(a / 1_000_000)}M`;
 }
 if (a > 10_000) {
 // Thousands (K) - only for numbers above 10,000
 return `${Math.floor(a / 1_000)}K`;
 }
 // Regular numbers (0-10,000) - show full number
 return a.toLocaleString('en-US');
 };

 return (
 <View style={containerStyle}>
 {/* Left: generation badge + controls + stats */}
 <View style={[styles.leftSection, { minWidth: 0 }]}>
 <View style={styles.generationRow}>
 <Text maxFontSizeMultiplier={1.3} style={[styles.generationBadge, darkMode && styles.generationBadgeDark]}>
 Gen {generationNumber ?? 1}
 </Text>
 {/* The transient "Saved" chip. It lived inside IdentityCard, absolutely
 positioned top-right - which is exactly where the net-worth figure sits,
 so every autosave briefly covered the number (Program 6 capture, week 8).
 The generation row has free width beside the badge and nothing to cover. */}
 <AutoSaveIndicator position="relative" />
 {(prestigeLevel > 0) && (
 <View style={styles.prestigeBadgeContainer}>
 <View style={styles.prestigeBadge}>
 <Crown size={12} color="#FFFFFF"/>
 <Text maxFontSizeMultiplier={1.3} style={styles.prestigeBadgeText}>P{prestigeLevel}</Text>
 </View>
 </View>
 )}
 </View>
 <View style={styles.leftIconRow}>
 {/* Same quiet circular button as Help/Settings beside it (the old big blue
     "Shop" pill dominated the HUD - owner feedback); the blue storefront
     glyph keeps it findable without shouting. */}
 {/* Gold, with a slow shine. It keeps the EXACT footprint of the grey
     Help/Settings circles beside it - the owner rejected an earlier large
     blue "Shop" pill for dominating the HUD, and this changes the finish,
     not the size. Motion honours reduced-motion and carries no badge or
     counter; see GoldStoreButton for the reasoning. */}
 <GoldStoreButton
 onPress={() => { buttonPress(); openStore('store'); }}
 buttonStyle={[styles.iconButton, darkMode && styles.iconButtonDark] as never}
 />
 <TouchableOpacity
 onPress={() => { buttonPress(); setOpenModal('settings'); }}
 style={[styles.iconButton, darkMode && styles.iconButtonDark]}
 activeOpacity={0.85}
 accessibilityLabel="Open Settings"
 accessibilityRole="button"
 accessibilityHint={ACCESSIBILITY_HINTS.BUTTONS.SETTINGS}
 >
 <LiquidGlassDisc>
 <Settings size={22} color={iconColor} />
 </LiquidGlassDisc>
 </TouchableOpacity>
 <View style={[styles.iconButton, darkMode && styles.iconButtonDark]}>
 <SeasonalIndicator size={22} />
 </View>
 </View>

 <View style={styles.vitalsRingRow}>
 {progressStats.map(({ key, icon: Icon, gradient, max, quickActions, value }) => {
 const ringColor = gradient[0];
 const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;

 const statLabel = key === 'health'?'Health': key === 'happiness'?'Happiness': 'Energy';
 const accessibilityProps = getProgressAccessibilityProps({
 label: `${statLabel} level`,
 value: Math.round(value),
 max: max,
 hint: ACCESSIBILITY_HINTS.GAME_ELEMENTS[key.toUpperCase() as 'HEALTH'|'HAPPINESS'|'ENERGY'] || `${statLabel} level`,
 });

 return (
 <View key={key} style={styles.vitalRingCell}>
 <TouchableOpacity
 style={styles.vitalRingTouchable}
 onLongPress={() => setShowQuickActions(showQuickActions === key ? null: key)}
 onPress={() => {
 if (key === 'energy') {
 setOpenModal('energyBreakdown');
 } else if (key === 'happiness') {
 setOpenModal('happinessBreakdown');
 } else if (key === 'health') {
 setOpenModal('healthBreakdown');
 } else {
 buttonPress();
 }
 }}
 activeOpacity={0.7}
 // The number is IN the label: an explicit label overrides the child
 // Text and the ProgressRing's accessibilityValue (a child of an
 // accessible element is hidden on iOS), so "Health level, button"
 // never told a VoiceOver player their health.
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
 <ProgressRing
 value={pct}
 size={scale(40)}
 strokeWidth={scale(5)}
 ambient={false}
 showPill={false}
 accentColor={ringColor}
 trackColor="rgba(148,163,184,0.18)"
 label={`${statLabel} level`}
 >
 <Icon size={16} color={ringColor} />
 </ProgressRing>
 {/* Disease badge - corner of the health ring */}
 {key ==='health'&& hasDiseases && (
 <TouchableOpacity
 style={[
 styles.vitalRingDisease,
 hasCriticalDisease && styles.diseaseIndicatorCritical,
 hasSeriousDisease &&!hasCriticalDisease && styles.diseaseIndicatorSerious,
 ]}
 onPress={() => {
 buttonPress();
 // Manually trigger sickness modal by setting showSicknessModal to true
 setGameState(prev => ({
...prev,
 showSicknessModal: true,
 }));
 }}
 activeOpacity={0.7}
 hitSlop={hitSlopToMinTarget(scale(15))}
 accessibilityLabel={`${diseases.length} active disease${diseases.length!== 1 ?'s': ''}`}
 accessibilityRole="button"accessibilityHint="Tap to view disease details"
 >
 <AlertTriangle size={scale(9)} color="#FFFFFF" />
 </TouchableOpacity>
 )}
 {/* Visible long-press affordance. The quick actions (Rest / Eat /
 Exercise / Socialize) are the fastest way to fix a low vital - the
 exact thing the contextual tips nag about - but the only place the
 gesture was ever announced was `accessibilityHint`, i.e. VoiceOver
 users were told and sighted users were not. Tap opens the breakdown
 modal, so that is what everyone discovered instead. This dot is the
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
 maxFontSizeMultiplier={1.3}
 style={[styles.vitalRingValue, value <= CRITICAL_VITAL && styles.vitalRingValueCritical]}
 >
 {Math.round(value)}
 </Text>
 </View>
 </TouchableOpacity>

 {/* quick actions omitted for clarity; keep if you used them */}
 {showQuickActions === key && quickActions && (
 <View style={styles.quickActionsContainer}>
 {quickActions.map((action, index) => {
 // Shown as used BEFORE the tap: a spent action used to look
 // live and only refuse once pressed (TAB-13). Still pressable,
 // so the tap explains itself.
 const used = settings?.quickActionWeeks?.[action.id] === weeksLived;
 return (
 <TouchableOpacity
 key={index}
 style={[styles.quickActionButton, used && { opacity: 0.45 }]}
 onPress={action.action}
 activeOpacity={0.7}
 // ~24pt tall as drawn; vertical slop reaches 44pt (A11Y-14).
 hitSlop={{ top: QUICK_ACTION_SLOP, bottom: QUICK_ACTION_SLOP }}
 accessibilityLabel={used ? `${action.label}, used this week` : action.label}
 accessibilityRole="button"
 accessibilityHint={used ? 'Available again next week' : `Quick action to improve ${statLabel.toLowerCase()}`}
 >
 <View style={[styles.quickActionGradient, { backgroundColor: '#2563EB' }]}>
 <action.icon size={16} color="#FFFFFF"/>
 <Text maxFontSizeMultiplier={1.3} style={styles.quickActionText}>{used ? `${action.label} · Used` : action.label}</Text>
 </View>
 </TouchableOpacity>
 );
 })}
 </View>
 )}
 </View>
 );
 })}
 </View>

 {/* Money, Bank, Gems - NEW CHIP STYLES */}
 <View style={styles.moneyRow}>
 {/* Always allowed to wrap: the cash chip never shrinks (no ellipsis), so
     if the row ever runs out of room the gem chip moves down instead. */}
 <View style={styles.leftMoneySection}>
 <TouchableOpacity
 onPress={() => {
 buttonPress();
 setOpenModal('moneyBreakdown');
 }}
 activeOpacity={0.7}
 accessibilityLabel={`Cash: ${formatMoney(stats?.money ?? 0)}`}
 accessibilityRole="button"
 accessibilityHint="Tap to see your cash, savings and investments"
 style={styles.moneyChipTarget}
 >
 <View
 style={[
 styles.moneyChip,
 styles.moneyChipCash,
 isVerySmallDevice && {
 paddingHorizontal: scale(6),
 minWidth: scale(55)
 }
 ]}
 >
 {/* Stage 0 (S1 U1): no wallet glyph - the "$" already names the figure,
     and its 20pt went to the number, which read "$9...." on a 375pt phone. */}
 <View style={styles.chipTextContainer}>
 <AnimatedMoney
 value={stats?.money ?? 0}
 style={[styles.chipText, styles.cashText]}
 prefix=""
 formatValue={formatHudMoney}
 duration={300}
 />
 </View>
 </View>
 </TouchableOpacity>

 <View style={styles.gemChipGroup}>
 <View pointerEvents="none" style={[styles.gemChipBackground, styles.moneyChipQuiet]} />
 <TouchableOpacity
 onPress={() => {
 buttonPress();
 openStore('gems', { wallet: true });
 }}
 activeOpacity={0.7}
 accessibilityLabel={`Gems: ${formatGems(stats?.gems ?? 0)}`}
 accessibilityRole="button"
 accessibilityHint="Opens your gem wallet, top-ups and upgrades"
 style={styles.gemBalanceTarget}
 >
 <View
 style={[
 styles.gemBalanceContent,
 ]}
 >
 <Gem size={14} color="#A5B4FC" style={styles.chipIcon} />
 <View style={styles.gemNumberContainer}>
 <Text maxFontSizeMultiplier={1.3}
 style={[styles.chipText, styles.gemNumber]}
 numberOfLines={1}
 adjustsFontSizeToFit={true}
 minimumFontScale={0.7}
 >
 {formatGems(stats?.gems ?? 0)}
 </Text>
 </View>
 </View>
 </TouchableOpacity>
 {/* Separate 44-point targets; both open the wallet without starting a purchase. */}
 <TouchableOpacity
 onPress={() => {
 buttonPress();
 openStore('gems', { wallet: true });
 }}
 accessibilityLabel="Buy gems"
 accessibilityRole="button"
 accessibilityHint="Opens the gem store"
 style={[styles.gemPurchaseTarget, { width: GEM_PLUS_WIDTH }]}
 hitSlop={{ left: GEM_PLUS_SLOP, right: GEM_PLUS_SLOP, top: 0, bottom: 0 }}
 >
 <View style={styles.gemChipPlus}>
 <Plus size={12} color="#FFFFFF" />
 </View>
 </TouchableOpacity>
 </View>
 </View>
 </View>
 </View>

  {/* Right: date + next week */}
 <RightSide date={date} />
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

// Memoized RightSide component to prevent unnecessary re-renders
const RightSide = React.memo(function RightSide({ date }: { date?: { week?: number; year?: number; month?: string | number; age?: number } }) {
 // RightSide needs nextWeek action, so use both hooks
 // Hooks must be called unconditionally - if provider isn't ready, the error will be caught by ErrorBoundary
 const { nextWeek } = useGameActions();
 const { width } = useWindowDimensions();
 // Handle both iPhone Pro Max (428px+) and large Android devices (600px+)
 const isExtraLargeDevice = width > 428 || isAndroidXLarge(); // iPhone 15 Pro Max and large Android phones
 const { AnimatedView, animatedStyle, onPressIn, onPressOut } = usePressableScale();
 // Read committed state at the breakpoint, including events raised by this tick.
 const getGameState = useGameStateGetter();
 const { showError } = useError();
 const { buttonPress, haptic } = useFeedback();
 const reduced = useReducedMotion();

 // All hooks must be called before any early returns (Rules of Hooks)
 const [isAdvancingWeek, setIsAdvancingWeek] = useState(false);
 const spinValue = useRef(new Animated.Value(0)).current;
 const advancingRef = useRef(false);
 const frameRef = useRef<number | null>(null);
 const mountedRef = useRef(true);
 useEffect(() => {
 mountedRef.current = true;
 return () => {
 mountedRef.current = false;
 if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
 };
 }, []);

 const weekAnimations = useRef([
 new Animated.Value(1),
 new Animated.Value(1),
 new Animated.Value(1),
 new Animated.Value(1),
 ]).current;

 useEffect(() => {
 if (!date) return;
 // Reduced motion: skip the bounce entirely - the pip's color/state change is
 // the cue. This is the game's highest-frequency action, so the motion is kept
 // gentle (1→1.08→1) even when enabled.
 if (reduced) return;
 const idx = Math.min(3, Math.max(0, (date.week ?? 1) - 1));
 Animated.sequence([
 Animated.timing(weekAnimations[idx], { toValue: 1.08, duration: 140, useNativeDriver: true }),
 Animated.timing(weekAnimations[idx], { toValue: 1, duration: 140, useNativeDriver: true }),
 ]).start();
 // P1-5: drop `date` (object identity changes every save); `weekAnimations`
 // is a stable useRef.current array - only need `date?.week` for the effect.
 }, [date?.week, reduced]);

 // Spinner animation for loading state.
 // R2-I: capture the loop handle and stop it on cleanup. The previous version
 // created an anonymous `Animated.loop(...)` and never called `.stop()`, so
 // every `isAdvancingWeek` toggle stacked another native-driver loop.
 useEffect(() => {
 if (!isAdvancingWeek || reduced) {
 spinValue.setValue(0);
 return;
 }
 spinValue.setValue(0);
 // ambient-exempt: busy spinner while the week advances (load-bearing feedback).
 const spinLoop = Animated.loop(
 Animated.timing(spinValue, {
 toValue: 1,
 duration: 1000,
 useNativeDriver: true,
 })
 );
 spinLoop.start();
 return () => {
 spinLoop.stop();
 };
 }, [isAdvancingWeek, reduced, spinValue]);

 // Early return if date is not available (after all hooks)
 if (!date) {
 return <View style={styles.rightSection} />;
 }

 // Calculate responsive date box dimensions with better constraints
 // Use the same breakpoint as the main component
 const SMALL_DEVICE_BREAKPOINT = 360;
 const isVerySmallDevice = isSmallDevice() && width < SMALL_DEVICE_BREAKPOINT;

 const containerPadding = responsivePadding.horizontal * 1.2 * 2;
 // More conservative left section width to prevent overlap
 const leftSectionMinWidth = isVerySmallDevice
 ? width * 0.62 // Reduced from 0.65
: width * 0.56; // Reduced from 0.58 to give right section more room on large devices
 const availableRightWidth = Math.max(
 scale(80),
 width - containerPadding - leftSectionMinWidth
 );

 // Handle extra large devices (iPhone 15 Pro Max, large Android phones) - limit date box size
 const maxDateBoxWidth = isIPad()
 ? scale(170)
: isExtraLargeDevice
 ? scale(95) // Extra large phones (iPhone 17 Pro Max etc) - give date box enough room
: isVerySmallDevice
 ? scale(85) // Reduced from 90
: scale(105); // Reduced from 110 to 105 for better fit

 const dateBoxWidthRaw = isIPad()
 ? scale(170)
: isExtraLargeDevice
 ? Math.min(maxDateBoxWidth, Math.max(scale(75), availableRightWidth * 0.65)) // More conservative for large screens (reduced from 0.7)
: isVerySmallDevice
 ? Math.min(scale(85), Math.max(scale(65), availableRightWidth * 0.85)) // More conservative
: Math.min(maxDateBoxWidth, Math.max(scale(80), availableRightWidth * 0.8)); // Reduced from 0.85

 // Hard clamp to right column width to prevent overflow on wide/tall phones.
 const rightSectionMaxWidth = isVerySmallDevice
 ? width * 0.38 // Ensure it doesn't exceed available space
: width * 0.44; // Increased from 0.42 to prevent overlap on large devices
 const rightSectionWidth = Math.max(
 scale(85),
 Math.min(rightSectionMaxWidth, availableRightWidth)
 );

 const dateBoxWidth = Math.min(dateBoxWidthRaw, rightSectionWidth);
 const dateBoxMaxWidth = Math.min(maxDateBoxWidth, rightSectionWidth);
 // The column the date box and the Next week button share. The date box's
 // own width is capped conservatively (85-105pt) while the button has to
 // hold a scaled word plus an arrow, so the pair takes the room the right
 // column actually has, up to a cap - which also stops "January" from
 // needing to shrink. Both keep one width so the column stays one shape.
 const actionWidth = Math.max(dateBoxWidth, Math.min(rightSectionWidth, scale(124)));

 const dateBoxHeight = isIPad()
 ? scale(140)
: isExtraLargeDevice
 ? scale(95) // Slightly smaller height for large screens
: isVerySmallDevice
 ? scale(80) // Extra small height
: isSmallDevice()
 ? scale(90)
: scale(100);
 const dateBoxMinHeight = isIPad()
 ? scale(140)
: isExtraLargeDevice
 ? scale(90)
: (isVerySmallDevice ? scale(75): scale(85));

 const monthLabel = (() => {
 if (!date?.month) return 'Unknown';
 const monthNum = typeof date.month === 'number'? date.month: parseInt(String(date.month), 10);
 if (isNaN(monthNum)) return String(date.month).replace(/\s*Week\s*\d+/i,'').replace(/\d+/g, '').trim() || 'Unknown';
 // Convert month number to month name (1-12)
 const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
 return monthNames[Math.max(0, Math.min(11, monthNum - 1))] || 'Unknown';
 })();
 const currentWeekOfMonth = Math.min(4, Math.max(1, Math.floor(date?.week ?? 1)));

 // Calculate responsive margin for right section
 const rightSectionMargin = isVerySmallDevice
 ? responsiveSpacing.sm // Smaller margin on very small devices
: responsiveSpacing.md; // Medium margin otherwise

 return (
 <View style={[styles.rightSection, {
 marginLeft: rightSectionMargin,
 width: rightSectionWidth,
 maxWidth: rightSectionWidth
 }]}>
 <View
 style={[
 styles.dateOuter,
 styles.dateOuterNeutral,
 {
 width: actionWidth,
 maxWidth: Math.max(dateBoxMaxWidth, actionWidth),
 height: dateBoxHeight,
 minHeight: dateBoxMinHeight,
 }
 ] as any}
 // One announcement for the whole box: the week-of-month dots are the
 // only place the week is shown, and they have no text to read.
 accessible
 accessibilityLabel={`${monthLabel} ${Math.floor(date?.year || 2025)}, week ${currentWeekOfMonth} of 4, age ${Math.floor(date?.age || 0)}`}
 >
 <View style={styles.dateInner}>
 <View style={styles.dateHeader}>
 <Text maxFontSizeMultiplier={1.3}
 style={[
 styles.yearText,
 isExtraLargeDevice && {
 fontSize: responsiveFontSize.base,
 lineHeight: scale(18),
 }
 ]}
 numberOfLines={1}
 >{Math.floor(date?.year || 2025)}</Text>
 </View>
 <Text maxFontSizeMultiplier={1.3}
 style={[
 styles.monthText,
 isExtraLargeDevice && {
 fontSize: responsiveFontSize.sm,
 lineHeight: scale(15),
 }
 ]}
 numberOfLines={1}
 adjustsFontSizeToFit={true}
 minimumFontScale={0.7}
 >
 {monthLabel}
 </Text>
 <Text maxFontSizeMultiplier={1.3} style={[
 styles.ageText,
 isExtraLargeDevice && {
 fontSize: responsiveFontSize.xs,
 lineHeight: scale(13),
 }
 ]}>Age {Math.floor(date?.age || 0)}</Text>
 <View style={styles.weekDots}>
 {[1, 2, 3, 4].map((w, idx) => {
 const isCurrent = w === currentWeekOfMonth;
 const isPast = w < currentWeekOfMonth;
 return (
 <Animated.View
 key={w}
 style={[
 styles.weekDot,
 isPast && styles.weekDotPast,
 isCurrent && styles.weekDotCurrent,
 !isPast && !isCurrent && styles.weekDotFuture,
 isExtraLargeDevice && styles.weekDotXL,
 { transform: [{ scale: weekAnimations[idx] }] },
 ]}
 />
 );
 })}
 </View>
 </View>
 </View>

 <View style={styles.seasonalAndNextWeekContainer}>
 <View style={styles.nextWeekContainer}>
 <AnimatedView style={animatedStyle}>
 <TouchableOpacity
 onPress={() => {
 // Claim synchronously: two taps can arrive before React renders disabled.
 if (advancingRef.current) return;
 advancingRef.current = true;
 const weeksBefore = getGameState().weeksLived;
 buttonPress();
 haptic('medium');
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
 activeOpacity={0.7}
 disabled={isAdvancingWeek}
 // Drawn at scale(40) to match the date box; the slop brings the
 // primary action's target to 44pt without moving the layout.
 hitSlop={hitSlopToMinTarget(scale(40))}
 accessibilityLabel={isAdvancingWeek ? 'Advancing to next week' : 'Advance to next week'}
 accessibilityRole="button"accessibilityState={{ disabled: isAdvancingWeek, busy: isAdvancingWeek }}
 >
 {/* LABELED. This is the game's primary action and its highest-frequency
     tap, and it spent its whole life as an unlabeled 20px arrow in a
     circle - the audit's clearest "primary action buried" finding. A word
     plus the arrow, sized to the date box above it, at the same corner it
     has always lived in. Flat fill (the gradient said nothing). The fill is
     the brand primary, not success-green (VIS-6): it is the same colour as
     the first-session coach's CTA that points at it, and green stays
     reserved for "positive" outcomes. */}
 <View style={[styles.nextWeekButton, { width: actionWidth, backgroundColor: isAdvancingWeek ? '#64748B' : actionColors.primary }]}>
 {/* The arrow yields before the word does. The box is capped by the right
     column while the label scales with the device, so on a 360pt phone AND
     on a Pro Max the two do not fit together (and react-native-web ignores
     adjustsFontSizeToFit), which left the primary action reading
     "Next we...". Raw points on purpose: the threshold is about the box's
     real width, not its scaled design width. */}
 {actionWidth < 100 ? null : isAdvancingWeek ? (
 <Animated.View
 style={{
 transform: [
 {
 rotate: spinValue.interpolate({
 inputRange: [0, 1],
 outputRange: ['0deg', '360deg'],
 }),
 },
 ],
 }}
 >
 <ArrowRightCircle size={16} color="#FFFFFF"/>
 </Animated.View>
 ): (
 <ArrowRightCircle size={16} color="#FFFFFF" />
 )}
 {/* The label must never truncate - "Next w..." on a 390pt phone was the
     primary action reading as a fragment. Shrink the type before the
     text, and keep the box's padding tight enough for the word to fit. */}
 <Text
 maxFontSizeMultiplier={1.2}
 numberOfLines={1}
 adjustsFontSizeToFit
 minimumFontScale={0.8}
 style={styles.nextWeekLabel}
 >
 Next week
 </Text>
 </View>
 </TouchableOpacity>
 </AnimatedView>
 </View>
 </View>
 </View>
 );
}, (prevProps, nextProps) => {
 // Custom comparison function for memoization
 // Only re-render if date properties actually changed
 return (
 prevProps.date?.week === nextProps.date?.week &&
 prevProps.date?.year === nextProps.date?.year &&
 prevProps.date?.month === nextProps.date?.month &&
 prevProps.date?.age === nextProps.date?.age
 );
});


// Export memoized TopStatsBar - no props, so it will re-render on gameState changes
// but we've optimized it to only subscribe to specific gameState properties
export default React.memo(TopStatsBarComponent);
