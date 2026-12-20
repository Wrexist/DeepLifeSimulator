import { familyPlanningBlock } from '@/lib/dating/familyPlanning';
import { isFeatureUnlocked, unlockRequirement } from '@/lib/progress/featureUnlocks';
import { colors, accent, typography, withAlpha } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * Family Tab - spouse / partner, children, pregnancy and the parenting loop.
 *
 * Opened as a `presentationStyle="fullScreen"` Modal from `app/(tabs)/life.tsx`,
 * which is the whole reason this file has to think about safe areas at all:
 *
 * PLAYER REPORT (2026-08-05, with screenshot): "it's too far up, can't press
 * close". A full-screen RN Modal is not inset by the tab navigator, so the old
 * `paddingTop: scale(16)` drew the header from y=0 - the title under the clock
 * and the close button under the battery indicator / Dynamic Island. The
 * control itself was already the right SIZE (the 2026-08-01 accessibility pass
 * gave it `minTouchTargetStyle` + `hitSlopToMinTarget`); it was in the wrong
 * place. A 44pt target behind the system status bar is still unhittable.
 *
 * Dark-first: light mode was removed from the game (`saveValidation` coerces
 * `settings.darkMode` back to `true`), so the old `darkMode && styles.xDark`
 * pairs were dead branches. Colours come from `lib/config/theme.ts`.
 */
import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
 Users,
 Heart,
 Baby,
 Gem as Ring,
 HeartCrack,
 Home,
 GraduationCap,
 DollarSign,
 Star,
 Crown,
 Sparkles,
 X,
 ChevronRight,
 Lock,
 Smile,
 TrendingUp,
 BookOpen,
 Stethoscope,
 Trees,
 Blocks,
 PencilRuler,
 Trophy,
 Music,
 HeartHandshake,
 Plane,
 MessageCircleHeart,
 Wallet,
 ShieldAlert,
 Car,
 Brain,
 Dumbbell,
 ShieldCheck,
 Activity,
 Search,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { householdPartnerIncome } from '@/contexts/game/actions/weekly/applyIncome';
import { scale, fontScale, getTabBarSafePadding } from '@/utils/scaling';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { childParentSources } from '@/lib/avatar/family';
import RingSelectionModal from '@/components/mobile/RingSelectionModal';
import WeddingPlanningModal from '@/components/mobile/WeddingPlanningModal';
import { proposeMarriage, cancelEngagement } from '@/contexts/game/actions/DatingActions';
import { updateMoney as rawUpdateMoney, applyMoneyDelta } from '@/contexts/game/actions/MoneyActions';
import { updateStats as rawUpdateStats } from '@/contexts/game/actions/StatsActions';

import { getLifeStage, PREGNANCY_DURATION_WEEKS, WEDDING_REMAINDER_RATE, WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { familyLampOn, pickFamilyAction, type FamilyActionId } from '@/lib/family/familyPortrait';
import FamilyStage from '@/components/family/FamilyStage';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import NumberHero from '@/components/ui/NumberHero';
import { kicker, tier3 } from '@/lib/config/hierarchy';
import { formatMoney } from '@/utils/moneyFormatting';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import {
 getActionsForAge,
 getActionById,
 getNurtureStat,
 canPerformParentingAction,
 applyParentingAction,
 describeRejectReason,
 syncChildContactAfterParenting,
 MAX_PARENTING_ACTIONS_PER_WEEK,
 type ParentingAction,
 type NurtureStatKey,
} from '@/lib/parenting';
import type { ChildInfo, Relationship } from '@/contexts/game/types';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import FamilyStepMoment, { type FamilyStep } from '@/components/moments/FamilyStepMoment';
import { geneticTraitViews } from '@/lib/legacy/genetics';
import { childEducationLabel } from '@/lib/family/childEducation';
import { childBondScore } from '@/lib/social/childBond';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const c = colors.dark;

/**
 * Relationship gates, quoted from the action modules that enforce them so the
 * hint on a disabled button can never drift from what actually happens:
 * `DatingActions.proposeMarriage` (>= 60), `SocialActions.moveInTogether`
 * (>= 60) and `handleHaveChild` below (>= 70, adult, committed).
 */
const SCORE_TO_MOVE_IN = 60;
const SCORE_TO_PROPOSE = 60;
const SCORE_TO_TRY_FOR_BABY = 70;
const AGE_TO_TRY_FOR_BABY = 18;

// Maps a parenting action's icon hint to a concrete lucide component. Falls back
// to Sparkles so an unknown hint can never crash the modal.
const PARENTING_ICONS: Record<string, LucideIcon> = {
 BookOpen,
 Baby,
 Stethoscope,
 Trees,
 Blocks,
 PencilRuler,
 Trophy,
 Music,
 HeartHandshake,
 Plane,
 GraduationCap,
 MessageCircleHeart,
 Wallet,
 ShieldAlert,
 Car,
};

// Nurture stat readout config (label, icon, semantic color). `relationship`
// reuses the child's relationshipScore (bond with the parent).
const NURTURE_DISPLAY: { key: NurtureStatKey; label: string; icon: LucideIcon; color: string }[] = [
 { key: 'intelligence', label: 'Intellect', icon: Brain, color: accent.info },
 { key: 'health', label: 'Health', icon: Dumbbell, color: accent.success },
 { key: 'happiness', label: 'Happiness', icon: Smile, color: accent.warning },
 { key: 'discipline', label: 'Discipline', icon: ShieldCheck, color: '#8B5CF6' },
 { key: 'relationship', label: 'Bond', icon: Heart, color: accent.danger },
];

const NURTURE_LABEL_BY_KEY = NURTURE_DISPLAY.reduce(
 (acc, d) => { acc[d.key] = d.label; return acc; },
 {} as Record<NurtureStatKey, string>,
);

// "+2 Intellect, +1 Bond" - compact effect summary for an action button.
function formatParentingEffects(action: ParentingAction): string {
 return (Object.entries(action.effects) as [NurtureStatKey, number][])
 .filter(([, v]) => typeof v === 'number' && v !== 0)
 .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${NURTURE_LABEL_BY_KEY[k]}`)
 .join(' · ');
}

/** A family action as the lead card draws it; the gate is the existing one. */
interface FamilyActionView {
 id: FamilyActionId;
 label: string;
 hint: string;
 icon: LucideIcon;
 onPress: () => void;
 lockedReason: string | null;
}

interface FamilyTabProps {
 onClose?: () => void;
 /**
  * Rendered inline as the Life tab's third segment. The Life tab shell owns the
  * close affordance, the screen header and the top safe-area inset, so embedded
  * mode drops all three and keeps the same content.
  */
 embedded?: boolean;
}

/**
 * One always-visible secondary action row.
 *
 * The old card RENDERED NOTHING for an action the player had not unlocked yet
 * (`canMoveIn`, `canTryForBaby` were plain `&&` guards) and drew "Propose" at
 * half opacity with no explanation. Neither shape tells the player what to do
 * next. Every action is still drawn, and a locked one states its own
 * requirement (textSecondary + a lock, never red). The ONE available action
 * the family card leads with is a primary `Button`; these rows are the rest,
 * all plain (the full-width blue row is gone, Stage 6 L3).
 */
function ActionRow({
 icon: Icon,
 label,
 hint,
 onPress,
 lockedReason,
}: {
 icon: LucideIcon;
 label: string;
 hint?: string;
 onPress?: () => void;
 lockedReason?: string | null;
}) {
 const locked = Boolean(lockedReason);
 return (
 <Pressable
 style={({ pressed }) => [styles.actionRow, locked && styles.actionRowLocked, pressed && { opacity: 0.75 }]}
 onPress={onPress}
 disabled={locked || !onPress}

 accessibilityRole="button"
 accessibilityLabel={label}
 accessibilityHint={lockedReason || hint}
 accessibilityState={{ disabled: locked }}
 >
 <View style={styles.actionRowBody}>
 <View style={styles.actionRowIcon}>
 {locked ? <Lock size={scale(16)} color={c.textSecondary} /> : <Icon size={scale(18)} color={c.textSecondary} />}
 </View>
 <View style={styles.actionRowText}>
 <Text style={styles.actionRowLabel}>{label}</Text>
 {!!(lockedReason || hint) && (
 <Text style={styles.actionRowHint} numberOfLines={2}>
 {lockedReason || hint}
 </Text>
 )}
 </View>
 {!locked && <ChevronRight size={scale(18)} color={c.textMuted} />}
 </View>
 </Pressable>
 );
}

function FamilyTab({ onClose, embedded = false }: FamilyTabProps) {
 // A11Y-2: sheets fade instead of sliding under Reduce Motion.
 const reducedMotion = useReducedMotion();
 const {
 gameState,
 setGameState,
 saveGame,
 moveInTogether,
 haveChild,
 } = useGame();

 const insets = useSafeAreaInsets();
 const router = useRouter();
 const [selectedChild, setSelectedChild] = useState<string | null>(null);
 const [showChildModal, setShowChildModal] = useState(false);
 const [showRingModal, setShowRingModal] = useState(false);
 const [showWeddingModal, setShowWeddingModal] = useState(false);
 // Immersive 2 Stage C (IM3-03): the announcement after a family step that
 // succeeded is a moment, not an alert. Refusals and confirms stay alerts.
 const [familyStep, setFamilyStep] = useState<FamilyStep | null>(null);
 const clearFamilyStep = useCallback(() => setFamilyStep(null), []);

 const partner = gameState.relationships?.find(r => r.type === 'partner');
 const spouse = gameState.family?.spouse;
 // `family.spouse` is a SNAPSHOT taken on the wedding day and never refreshed
 // while the marriage lasts, so dates, gifts, neglect, jealousy and a lost job
 // never reached it. The live record in `relationships` is what the tick and
 // every action move, so the card, the household mood and the baby gate all
 // read it, falling back to the snapshot only if it is missing (SOC-3).
 const spouseRelationship = useMemo(() =>
 gameState.relationships?.find(r => r.id === spouse?.id && (r.type === 'spouse' || r.type === 'partner')),
 [gameState.relationships, spouse?.id]
 );
 const liveSpouse = spouse ? (spouseRelationship ?? spouse) : undefined;
 // Whose faces the children inherit. Memoized because it is passed to every
 // child avatar, and a fresh object each render would defeat their memoization.
 const parentSources = useMemo(
 () => childParentSources(gameState),
 [gameState]
 );
 // Memoized because the `|| []` fallback allocates a NEW empty array on every
 // render, which would make the householdMood memo below re-run every time.
 const children = useMemo(() => gameState.family?.children || [], [gameState.family?.children]);
 const age = Math.floor(gameState.date.age);
 /**
  * Derived from age, NOT read from `gameState.lifeStage`.
  *
  * That field is written exactly once - `initialState.ts` sets it to
  * `getLifeStage(18)` = 'teen' - and nothing ever updates it: no birthday
  * handler, no weekly subsystem, no scenario override. This header was its
  * only product consumer (the other reader is `src/debug/aiDebugSnapshot`),
  * which is why the screen said "Teen · Age 21" on a fresh Trust Fund Baby -
  * and would still have said Teen at 70.
  */
 const lifeStage = useMemo(() => getLifeStage(age), [age]);

 /**
  * Household mood, 0-100.
  *
  * This used to render as "+{n} Family Happiness", a small integer with a plus
  * sign - which reads as a weekly happiness bonus. There is no such bonus:
  * nothing in `contexts/game/actions/weekly/` reads it, and `familyHappiness`
  * on a child has no writer anywhere in the repo. It is a readout of how the
  * household is doing, so it is now labelled and scaled as one: the average of
  * the partner/spouse bond and each child's happiness.
  */
 const householdMood = useMemo(() => {
 const scores: number[] = [];
 if (liveSpouse) scores.push(liveSpouse.relationshipScore);
 else if (partner) scores.push(partner.relationshipScore);
 children.forEach(child => {
 scores.push(child.happiness ?? child.familyHappiness ?? 50);
 });
 if (scores.length === 0) return null;
 return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
 }, [liveSpouse, partner, children]);

 /**
  * What the household ACTUALLY contributes per week.
  *
  * Player report (1.4 bug-reports): a spouse rendered "$65000/week" on the card
  * directly below this headline, while the headline read "$455000" - because it
  * multiplied an already-weekly figure by 7. The player was receiving $16,250.
  *
  * Two separate errors, both closed by reading the tick's own function:
  *   - the x7 (`applyIncome` treats `rel.income` as weekly, and the spouse card
  *     one screen below labels it "/week"), and
  *   - the missing 25% household share, so even the un-multiplied figure was 4x
  *     what arrives.
  *
  * The invented "1% of each adult child's savings" term is dropped too - no
  * child contributes income anywhere in the weekly tick.
  */
 const familyIncome = useMemo(
 () => householdPartnerIncome(gameState.relationships),
 [gameState.relationships],
 );
 /**
  * The same contribution over a year: the tick pays `familyIncome` once a
  * week, so a year of it is that figure times the weeks in a year. Shown
  * ANNUAL only (Stage 6 L3): the screen used to say "$7/wk" in the headline
  * beside "$1,500/yr" on the card, two units for one household.
  */
 const familyIncomeAnnual = familyIncome * WEEKS_PER_YEAR;

 // The player as the stage draws them: the same source / seed / sex / age the
 // Home stage passes, so it is the same face.
 const stagePlayer = useMemo(() => {
 const profile = gameState.userProfile;
 const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || '';
 return { name, profile, sex: profile?.sex || profile?.gender, age: gameState.date?.age ?? 0 };
 }, [gameState.userProfile, gameState.date?.age]);

 // The lamp: lit when anybody in the life is close (Home's rule).
 const lampOn = useMemo(() => familyLampOn(gameState), [gameState]);

 const babyTarget = spouseRelationship ?? partner ?? null;
 const isPregnant = babyTarget?.isPregnant ?? false;
 const pregnancyWeeks = isPregnant && babyTarget?.pregnancyStartWeek != null
 ? (gameState.weeksLived || 0) - babyTarget.pregnancyStartWeek
 : 0;
 const pregnancyProgress = Math.min(100, Math.round((pregnancyWeeks / PREGNANCY_DURATION_WEEKS) * 100));

 // The Apps tab only exists in the bar once a device is owned (see
 // `app/(tabs)/_layout.tsx`), so the empty-state CTA has to check the same
 // thing before it offers to take the player there.
 const ownsDevice = useMemo(
 () => (gameState.items || []).some(item => (item.id === 'smartphone' || item.id === 'computer') && item.owned),
 [gameState.items],
 );

 // `?app=tinder` opens the dating app itself. Without it this lands on the
 // launcher grid - and on a computer-owning save the grid opens on "Desktop
 // Apps", where Dating is not even in the visible category.
 // The CTA follows the SAME unlock the launcher enforces. It used to send a
 // first-session player to a Spark that was still locked behind Chapter 2 -
 // the screen's main action dead-ended (VIS-4). While Spark is locked the
 // tier-1 door (Contacts > meet someone, CLAUDE.md 4.8) is offered instead
 // when it is open, and the requirement is stated either way.
 const datingUnlocked = isFeatureUnlocked(gameState, 'app:tinder');
 const datingLockReason = unlockRequirement(gameState, 'app:tinder');
 const contactsUnlocked = isFeatureUnlocked(gameState, 'app:contacts');
 const findPartnerApp = datingUnlocked ? 'tinder' : contactsUnlocked ? 'contacts' : null;
 const findPartnerLabel = datingUnlocked ? 'Open the dating app' : 'Meet someone in Contacts';

 const handleFindPartner = useCallback(() => {
 if (!findPartnerApp) return;
 onClose?.();
 router.push(`/(tabs)/apps?app=${findPartnerApp}`);
 }, [onClose, router, findPartnerApp]);

 const handlePropose = useCallback(() => {
 if (!partner) return;

 if (partner.relationshipScore < SCORE_TO_PROPOSE) {
 gameAlert(
 'Not Ready',
 `Your relationship with ${partner.name} needs to be stronger before proposing. Current: ${partner.relationshipScore}/100`,
 [{ text: 'OK' }]
 );
 return;
 }

 setShowRingModal(true);
 }, [partner]);

 const handleProposeWithRing = useCallback((ringId: string) => {
 if (!partner) return;
 setShowRingModal(false);

 const result = proposeMarriage(gameState, setGameState, partner.id, ringId, {
 updateMoney: rawUpdateMoney,
 updateStats: rawUpdateStats,
 });
 saveGame();
 if (result.accepted) {
 setFamilyStep({ kind: 'engaged', partnerId: partner.id, partnerName: partner.name });
 } else if (result.success) {
 gameAlert('Rejected', result.message);
 } else {
 gameAlert('Cannot Propose', result.message);
 }
 }, [partner, gameState, setGameState, saveGame]);

 /**
 * Call off an engagement - the other half of the propose → plan → wed flow.
 *
 * `DatingActions.cancelEngagement` shipped fully written and fully tested
 * (`__tests__/stress/marriageFlow.stress.test.ts`) with no caller anywhere in
 * `components/` or `app/`, so an engaged player's only way out was "Break up",
 * which ends the relationship entirely. This is the softer exit the action was
 * designed for: the ring comes off, the partner stays.
 *
 * Destructive, so it confirms first - the same Alert shape as Move In and Try
 * for Baby above, with `style: 'destructive'` on the action. The cost is stated
 * in the prompt rather than discovered afterwards: the action itself applies
 * -15 happiness and -20 bond.
 */
 const handleCancelEngagement = useCallback(() => {
 if (!partner) return;

 gameAlert(
 'Call Off the Engagement',
 `Call off your engagement to ${partner.name}?\n\nYou stay together - the wedding is off, not the relationship. It will cost you 15 happiness and 20 bond points. The ring and any wedding deposit are not refunded.`,
 [
 { text: 'Stay Engaged', style: 'cancel' },
 {
 text: 'Call It Off',
 style: 'destructive',
 onPress: () => {
 const result = cancelEngagement(gameState, setGameState, partner.id, {
 updateStats: rawUpdateStats,
 });
 if (result.success) {
 saveGame();
 gameAlert('Engagement Called Off', result.message);
 } else {
 gameAlert('Cannot Call It Off', result.message);
 }
 },
 },
 ]
 );
 }, [partner, gameState, setGameState, saveGame]);

 const handleMoveIn = useCallback(() => {
 if (!partner) return;

 if (partner.relationshipScore < SCORE_TO_MOVE_IN) {
 gameAlert(
 'Not Ready',
 `You should strengthen your relationship before moving in together. Current: ${partner.relationshipScore}/100`,
 [{ text: 'OK' }]
 );
 return;
 }

 gameAlert(
 'Move In Together',
 `Would you like to move in with ${partner.name}?`,
 [
 { text: 'Cancel', style: 'cancel' },
 {
 text: 'Move In',
 onPress: () => {
 const result = moveInTogether(partner.id);
 if (result?.success) {
 saveGame();
 setFamilyStep({ kind: 'movedIn', partnerId: partner.id, partnerName: partner.name });
 } else {
 gameAlert('Cannot Move In', result?.message || 'Something went wrong.');
 }
 },
 },
 ]
 );
 }, [partner, moveInTogether, saveGame]);

 const handleHaveChild = useCallback(() => {
 if (!babyTarget) {
 gameAlert('Partner Required', 'You need a partner or spouse before having children.');
 return;
 }

 if (gameState.date.age < AGE_TO_TRY_FOR_BABY) {
 gameAlert('Too Young', 'You must be at least 18 years old to have children.');
 return;
 }

 if (babyTarget.relationshipScore < SCORE_TO_TRY_FOR_BABY) {
 gameAlert(
 'Not Ready',
 `Your relationship with ${babyTarget.name} needs to be stronger before starting a family. Current: ${babyTarget.relationshipScore}/100`
 );
 return;
 }

 gameAlert(
 'Have a child?',
 `Start a family with ${babyTarget.name}? Keep at least ${formatMoney(5000)} in cash to begin. Nothing is charged today; ${formatMoney(5000)} is due at birth in about ${PREGNANCY_DURATION_WEEKS} weeks. Unpaid birth costs become debt.`,
 [
 { text: 'Cancel', style: 'cancel' },
 {
 text: 'Try for a baby',
 onPress: () => {
 // WLP-7: the outcome comes back from the action and is shown in the
 // game's own alert (AlertHost defers this handler until the confirm
 // has closed, so the second dialog presents cleanly).
 const result = haveChild(babyTarget.id);
 if (result.success) {
 saveGame();
 setFamilyStep({ kind: 'expecting', partnerId: babyTarget.id, partnerName: babyTarget.name });
 } else {
 gameAlert(result.title, result.message);
 }
 },
 },
 ]
 );
 }, [babyTarget, gameState.date.age, haveChild, saveGame]);

 // Why "Try for a baby" is unavailable, or null when it is available. Shared by
 // the spouse and partner cards so both quote the same rule.
 const babyLockReason = useCallback((target: Relationship, committed: boolean): string | null => {
 if (!committed) return 'Move in together or get engaged first';
 return familyPlanningBlock(gameState, target.id);
 }, [gameState]);

 const renderPregnancy = (target: Relationship) => (
 <View style={styles.pregnancySection}>
 <View style={styles.pregnancyHeader}>
 <Baby size={scale(16)} color={accent.brand} />
 <Text style={styles.pregnancyTitle}>
 Expecting a {target.pregnancyChildGender === 'male' ? 'boy' : 'girl'}
 </Text>
 </View>
 <Text style={styles.pregnancySubtext}>
 {target.pregnancyChildName} {'•'} Week {pregnancyWeeks} of {PREGNANCY_DURATION_WEEKS}
 </Text>
 <View style={styles.pregnancyBarContainer}>
 <View style={styles.pregnancyBarBg}>
 <View style={[styles.pregnancyBarFill, { width: `${pregnancyProgress}%` }]} />
 </View>
 <Text style={styles.pregnancyPercent}>{pregnancyProgress}%</Text>
 </View>
 </View>
 );

/**
  * The family actions, each with the lock reason its EXISTING gate produces
  * (the score constants above, mirrored from the action modules, and
  * `babyLockReason`). The tier-1 card leads with the first available one by
  * `FAMILY_ACTION_PRIORITY`; every other one stays reachable as a plain row
  * beneath it, so no handler lost its button.
  */
 const familyActions = useMemo((): FamilyActionView[] => {
 if (spouse) {
 const target = spouseRelationship ?? spouse;
 if (isPregnant) return [];
 return [{
 id: 'try_for_baby',
 label: 'Try for a baby',
 hint: 'Start or grow your family',
 icon: Baby,
 onPress: handleHaveChild,
 lockedReason: babyLockReason(target, true),
 }];
 }
 if (!partner) return [];
 const isEngaged = partner.engagementWeek != null;
 const hasWeddingPlan = Boolean(partner.weddingPlanned);
 const committed = Boolean(partner.livingTogether) || isEngaged;
 const score = partner.relationshipScore;
 const out: FamilyActionView[] = [];
 if (!partner.livingTogether) {
 out.push({
 id: 'move_in',
 label: 'Move in together',
 hint: 'Share a home - and the rent',
 icon: Home,
 onPress: handleMoveIn,
 lockedReason: score < SCORE_TO_MOVE_IN ? `Needs ${SCORE_TO_MOVE_IN}% bond - you're at ${score}%` : null,
 });
 }
 if (!isEngaged) {
 out.push({
 id: 'propose',
 label: 'Propose',
 hint: 'Pick a ring and pop the question',
 icon: Ring,
 onPress: handlePropose,
 lockedReason: score < SCORE_TO_PROPOSE ? `Needs ${SCORE_TO_PROPOSE}% bond - you're at ${score}%` : null,
 });
 }
 if (isEngaged && !hasWeddingPlan) {
 out.push({
 id: 'plan_wedding',
 label: 'Plan the wedding',
 hint: 'Pick a venue, a date and a budget',
 icon: Heart,
 onPress: () => setShowWeddingModal(true),
 lockedReason: null,
 });
 }
 if (!partner.isPregnant) {
 out.push({
 id: 'try_for_baby',
 label: 'Try for a baby',
 hint: 'Start your family',
 icon: Baby,
 onPress: handleHaveChild,
 lockedReason: babyLockReason(partner, committed),
 });
 }
 return out;
 }, [spouse, spouseRelationship, isPregnant, partner, handleHaveChild, handleMoveIn, handlePropose, babyLockReason]);

 const leadAction = useMemo(() => pickFamilyAction(familyActions), [familyActions]);

 /**
  * The ONE tier-1 card: the family action available now as the primary
  * button, with the states that belong to "now" (a pregnancy, a booked
  * wedding) and the remaining actions as plain rows.
  */
 const renderLeadCard = () => {
 const target = spouse ? (spouseRelationship ?? spouse) : partner;
 if (!target) return null;
 const isEngaged = !spouse && partner?.engagementWeek != null;
 const hasWeddingPlan = !spouse && Boolean(partner?.weddingPlanned);
 // The 75% the venue collects on the day - the same figure
 // `applyScheduledWedding` charges, read from the one constant so the promise
 // and the charge cannot drift.
 const weddingBalanceDue = Math.floor((partner?.weddingPlanned?.budget || 0) * WEDDING_REMAINDER_RATE);
 const lead = leadAction?.available
 ? familyActions.find(a => a.id === leadAction.option.id) ?? null
 : null;
 const rest = familyActions.filter(a => a !== lead);

 return (
 <DepthCard level="e2" padding="md" style={styles.leadCard} testID="family-lead-card">
 <Text style={styles.leadKicker}>{spouse ? 'Your marriage' : isEngaged ? 'Your engagement' : 'Your relationship'}</Text>
 <Text style={styles.leadTitle} numberOfLines={1}>{target.name}</Text>

 {target.isPregnant && renderPregnancy(target)}

 {isEngaged && hasWeddingPlan && (
 <View style={styles.scheduledBanner}>
 <Heart size={scale(16)} color={c.textSecondary} />
 {/* PLAYER REPORT (BBQ, 2026-08-31): "The wedding is planned but never
     occurs. Forever engaged." The balance is what decides that. Planning
     pays a 25% deposit; the venue takes the other 75% on the day, and if
     the cash is not there the tick slides the date four weeks (silently,
     until now - see applyScheduledWedding). This banner promised "it
     happens on its week" and never mentioned the bill, so a player short
     of it had no way to know what they were waiting on. */}
 <Text style={styles.scheduledBannerText}>
 {weddingBalanceDue > 0
 ? `Wedding scheduled - ${formatMoney(weddingBalanceDue)} due on the day${
 (gameState.stats?.money ?? 0) < weddingBalanceDue
 ? `. You have ${formatMoney(gameState.stats?.money ?? 0)} - short of it, the venue rebooks you 4 weeks later.`
 : ''
 }`
 : 'Wedding scheduled - it happens on its week'}
 </Text>
 </View>
 )}

 {lead && (
 <Button
 label={lead.label}
 onPress={lead.onPress}
 emphasis="primary"
 size="lg"
 fullWidth
 icon={<lead.icon size={scale(18)} color={c.text} />}
 accessibilityHint={lead.hint}
 style={styles.leadButton}
 testID="family-primary-action"
 />
 )}

 {(rest.length > 0 || isEngaged) && (
 <View style={styles.leadRest}>
 {rest.map(a => (
 <ActionRow
 key={a.id}
 icon={a.icon}
 label={a.label}
 hint={a.hint}
 onPress={a.onPress}
 lockedReason={a.lockedReason}
 />
 ))}
 {isEngaged && (
 <ActionRow
 icon={HeartCrack}
 label="Call off the engagement"
 hint="Stay together, but cancel the wedding"
 onPress={handleCancelEngagement}
 />
 )}
 </View>
 )}
 </DepthCard>
 );
 };

 /** The partner or spouse as one plain e1 row: name and one line. */
 const renderPartnerRow = () => {
 const person = spouse ? (spouseRelationship ?? spouse) : partner;
 if (!person) return null;
 const kind = spouse
 ? 'Spouse'
 : partner?.engagementWeek != null ? 'Fiancé(e)' : 'Partner';
 const line = [
 kind,
 person.personality,
 !spouse && partner?.livingTogether ? 'Living together' : null,
 `${Math.round(person.relationshipScore)}% bond`,
 ].filter(Boolean).join(' · ');
 return (
 <DepthCard level="e1" padding="compact" inList style={styles.personRow} testID="family-partner-row">
 <View style={styles.personRowBody}>
 <CharacterAvatar
 seed={person.id}
 sex={person.gender || 'female'}
 age={person.age || 25}
 size={scale(36)}
 />
 <View style={styles.personRowText}>
 <Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
 <Text style={styles.personLine} numberOfLines={1}>{line}</Text>
 </View>
 </View>
 </DepthCard>
 );
 };

 // Perform a parenting action on a child. Costs (money/energy) are charged
 // through the canonical mirror-safe paths and the child's nurture stats +
 // cooldown/weekly-cap bookkeeping are updated - all in ONE atomic setGameState
 // so rapid double-taps can neither double-charge nor double-apply.
 const handleParentingAction = useCallback((childId: string, actionId: string) => {
 const action = getActionById(actionId);
 if (!action) return;

 const snapChild = (gameState.family?.children || []).find(c => c.id === childId);
 if (!snapChild) return;
 const weeksLived = gameState.weeksLived || 0;
 const money = gameState.stats.money || 0;
 const energy = gameState.stats.energy || 0;

 // Pre-check against the current snapshot purely for user feedback.
 const pre = canPerformParentingAction(snapChild, action, weeksLived, money, energy);
 if (!pre.ok) {
 gameAlert(
 action.label,
 describeRejectReason(pre.reason, { cooldownUntilWeek: pre.cooldownUntilWeek, weeksLived }),
 [{ text: 'OK' }]
 );
 return;
 }

 setGameState(prev => {
 const w = prev.weeksLived || 0;
 const prevChildren = prev.family?.children || [];
 const child = prevChildren.find(ch => ch.id === childId);
 if (!child) return prev;

 const outcome = applyParentingAction(child, actionId, w, prev.stats.money || 0, prev.stats.energy || 0);
 if (!outcome.ok || !outcome.child) return prev;

 // Money via the canonical mirror-safe path (overdraft-reject + summary).
 let stats = prev.stats;
 let dailySummary = prev.dailySummary;
 if (outcome.moneyDelta && outcome.moneyDelta !== 0) {
 const spend = applyMoneyDelta(prev, outcome.moneyDelta, `Parenting: ${action.label}`);
 if (!spend) return prev; // unaffordable → reject atomically (no negative money)
 stats = spend.stats;
 dailySummary = spend.dailySummary;
 }

 // Energy via stats - never below 0 (eligibility already guaranteed enough).
 const energyDelta = outcome.energyDelta || 0;
 if (energyDelta !== 0) {
 stats = { ...stats, energy: Math.max(0, (stats.energy || 0) + energyDelta) };
 }

 return {
 ...prev,
 stats,
 dailySummary,
 family: {
 ...prev.family,
 children: prevChildren.map(ch => (ch.id === childId ? outcome.child! : ch)),
 },
 // SOC-2: parenting is contact - the child's Contacts record sees it too.
 relationships: syncChildContactAfterParenting(prev.relationships || [], outcome.child, w),
 };
 });
 saveGame();
 }, [gameState.family?.children, gameState.weeksLived, gameState.stats.money, gameState.stats.energy, setGameState, saveGame]);

 const openChild = useCallback((childId: string) => {
 setSelectedChild(childId);
 setShowChildModal(true);
 }, []);

 /** A child as one plain e1 row: name and one line. Opens the child sheet. */
 const renderChildCard = (child: ChildInfo) => {
 const childAge = Math.floor(child.age);
 const isAdult = childAge >= 18;
 const mood = child.happiness ?? child.familyHappiness ?? 50;
 // Mood + bond on the row itself: the two numbers that decide whether this
 // child needs attention this week, without opening the sheet.
 const line = [
 `Age ${childAge}`,
 isAdult ? 'Adult' : childAge >= 13 ? 'Teen' : 'Child',
 `mood ${Math.round(mood)}%`,
 `bond ${Math.round(childBondScore(gameState, child.id) ?? child.relationshipScore)}%`,
 ].join(' · ');

 return (
 <DepthCard
 key={child.id}
 level="e1"
 padding="compact"
 inList
 style={styles.personRow}
 onPress={() => openChild(child.id)}
 accessibilityLabel={`${child.name}, age ${childAge}`}
 testID={`family-child-row-${child.id}`}
 >
 <View style={styles.personRowBody}>
 <CharacterAvatar
 seed={child.id}
 sex={child.gender || 'male'}
 age={childAge}
 size={scale(36)}
 parents={parentSources}
 />
 <View style={styles.personRowText}>
 <View style={styles.nameRow}>
 <Text style={styles.personName} numberOfLines={1}>{child.name}</Text>
 {isAdult && <Star size={scale(12)} color={accent.gold} fill={accent.gold} />}
 </View>
 {/* Two lines: one cut the bond to "bond 8…" (acceptance §4). */}
 <Text style={styles.personLine} numberOfLines={2} testID={`family-child-line-${child.id}`}>{line}</Text>
 </View>
 <ChevronRight size={scale(18)} color={c.textMuted} />
 </View>
 </DepthCard>
 );
 };


 // Age-appropriate parenting actions + nurture readout. Renders only while the
 // child is a minor (getActionsForAge returns [] once grown).
 const renderParentingSection = (child: ChildInfo) => {
 const actions = getActionsForAge(child.age);
 if (actions.length === 0) return null;

 const weeksLived = gameState.weeksLived || 0;
 const money = gameState.stats.money || 0;
 const energy = gameState.stats.energy || 0;
 const usedThisWeek = child.parenting?.weekStamp === weeksLived ? (child.parenting?.actionsThisWeek || 0) : 0;
 const remaining = Math.max(0, MAX_PARENTING_ACTIONS_PER_WEEK - usedThisWeek);

 return (
 <View style={styles.parentingSection}>
 <View style={styles.parentingHeader}>
 <Text style={[styles.sectionTitle, styles.parentingHeaderTitle]}>Parenting</Text>
 <View style={styles.parentingQuotaBadge}>
 <Text style={styles.parentingQuotaText}>{remaining} left this week</Text>
 </View>
 </View>

 {/* Nurture stat readout - reflects the child's growing stats */}
 <View style={styles.nurtureRow}>
 {NURTURE_DISPLAY.map(({ key, label, icon: Icon, color }) => (
 <View key={key} style={styles.nurtureChip}>
 <Icon size={scale(14)} color={color} />
 <Text style={styles.nurtureValue}>{getNurtureStat(child, key)}</Text>
 <Text style={styles.nurtureLabel} numberOfLines={1}>{label}</Text>
 </View>
 ))}
 </View>

 {/* Age-appropriate actions */}
 {actions.map(action => {
 const elig = canPerformParentingAction(child, action, weeksLived, money, energy);
 const Icon = PARENTING_ICONS[action.icon] || Sparkles;
 const disabled = !elig.ok;
 const reasonText = disabled
 ? describeRejectReason(elig.reason, { cooldownUntilWeek: elig.cooldownUntilWeek, weeksLived })
 : '';
 return (
 <Pressable accessibilityRole="button"
 key={action.id}
 style={({ pressed }) => [styles.parentingAction, disabled && styles.parentingActionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
 onPress={() => handleParentingAction(child.id, action.id)}
 disabled={disabled}

 >
 <View style={styles.parentingActionIcon}>
 <Icon size={scale(20)} color={accent.info} />
 </View>
 <View style={styles.parentingActionBody}>
 <Text style={styles.parentingActionLabel}>{action.label}</Text>
 <Text style={styles.parentingActionDesc} numberOfLines={2}>{action.description}</Text>
 <View style={styles.parentingActionMetaRow}>
 {action.moneyCost > 0 && (
 <View style={styles.parentingCostChip}>
 <DollarSign size={scale(11)} color={accent.success} />
 <Text style={[styles.parentingCostText, { color: accent.success }]}>{action.moneyCost.toLocaleString('en-US')}</Text>
 </View>
 )}
 {action.energyCost > 0 && (
 <View style={styles.parentingCostChip}>
 <Activity size={scale(11)} color={accent.warning} />
 <Text style={[styles.parentingCostText, { color: accent.warning }]}>{action.energyCost}</Text>
 </View>
 )}
 <Text style={styles.parentingEffectText} numberOfLines={1}>
 {formatParentingEffects(action)}
 </Text>
 </View>
 {disabled && !!reasonText && (
 <Text style={styles.parentingReason}>{reasonText}</Text>
 )}
 </View>
 </Pressable>
 );
 })}
 </View>
 );
 };

 const renderChildModal = () => {
 const child = children.find(ch => ch.id === selectedChild);
 if (!child) return null;

 const childAge = Math.floor(child.age);

 return (
 <Modal
 visible={showChildModal}
 transparent
 animationType={reducedMotion ? 'fade' : 'slide'}
 onRequestClose={() => setShowChildModal(false)}
 >
 <View style={[styles.modalOverlay, { paddingTop: insets.top + scale(24), paddingBottom: insets.bottom + scale(24) }]}>
 <View style={styles.modalContent}>
 <View style={styles.modalHeader}>
 <Text style={styles.modalTitle} numberOfLines={1}>{child.name}</Text>
 <Pressable
 onPress={() => setShowChildModal(false)}
 style={({ pressed }) => [styles.closeButton, minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]}
 hitSlop={hitSlopToMinTarget(scale(24))}
 {...CLOSE_BUTTON_A11Y}
 >
 <X size={scale(20)} color={c.text} />
 </Pressable>
 </View>

 <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent}>
 <View style={styles.childProfileHeader}>
 <View style={styles.childProfileAvatar}>
 <CharacterAvatar
 seed={child.id}
 sex={child.gender || 'male'}
 age={childAge}
 size={scale(68)}
 parents={parentSources}
 />
 </View>
 <View style={styles.childProfileInfo}>
 <Text style={styles.childProfileName} numberOfLines={1}>{child.name}</Text>
 <Text style={styles.childProfileAge}>
 Age {childAge} · {child.gender === 'male' ? 'Son' : 'Daughter'}
 </Text>
 </View>
 </View>

 <View style={styles.childStatsGrid}>
 <View style={styles.childStatCard}>
 <Heart size={scale(18)} color={accent.danger} />
 <Text style={styles.childStatValue}>{child.happiness ?? child.familyHappiness ?? 50}%</Text>
 <Text style={styles.childStatLabel}>Happiness</Text>
 </View>
 <View style={styles.childStatCard}>
 <GraduationCap size={scale(18)} color={accent.info} />
 <Text style={styles.childStatValue}>{childEducationLabel(child)}</Text>
 <Text style={styles.childStatLabel}>Education</Text>
 </View>
 {childAge >= 18 && (
 <>
 <View style={styles.childStatCard}>
 <DollarSign size={scale(18)} color={accent.success} />
 <Text style={styles.childStatValue}>${(child.savings || 0).toLocaleString('en-US')}</Text>
 <Text style={styles.childStatLabel}>Savings</Text>
 </View>
 <View style={styles.childStatCard}>
 <TrendingUp size={scale(18)} color="#8B5CF6" />
 <Text style={styles.childStatValue}>{child.careerPath || 'Seeking'}</Text>
 <Text style={styles.childStatLabel}>Career</Text>
 </View>
 </>
 )}
 </View>

 {renderParentingSection(child)}

 {/* SOC-5: genes are stamped at birth (or on the first week after an old
 save loads). Every line is generated from the effects the game applies. */}
 {Array.isArray(child.geneticTraits) && (
 <View style={styles.parentingSection}>
 <Text style={styles.sectionTitle}>Genetic traits</Text>
 {geneticTraitViews(child.geneticTraits).length === 0 ? (
 <Text style={styles.parentingActionDesc}>No inherited traits.</Text>
 ) : (
 <>
 {geneticTraitViews(child.geneticTraits).map((trait) => (
 <View key={trait.id} style={styles.geneRow}>
 <Text style={styles.parentingActionLabel}>{trait.name}</Text>
 <Text style={styles.parentingActionDesc}>{trait.lines.join(' · ')}</Text>
 </View>
 ))}
 <Text style={styles.parentingActionDesc}>Applies if this child becomes your heir.</Text>
 </>
 )}
 </View>
 )}

 {child.isHeirEligible && (
 <View style={styles.heirBanner}>
 <View style={[styles.heirBannerGradient, { backgroundColor: accent.warning }]}>
 <Crown size={scale(22)} color={colors.dark.background} />
 <Text style={styles.heirBannerText}>Eligible heir</Text>
 </View>
 </View>
 )}
 </ScrollView>
 </View>
 </View>
   {/* iOS presents an RN Modal from the view controller nearest its mount
       point, so the ROOT AlertHost's dialog cannot present while this Modal
       covers the screen - the tap that raised it looks dead. This nested
       host registers on top of the gameAlert stack while this Modal is up.
       See __tests__/tooling/nestedAlertHosts.test.ts. */}
   <AlertHost />
 </Modal>
 );
 };

 const stagePartner = (spouse ? (spouseRelationship ?? spouse) : partner) ?? null;
 const bondScore = stagePartner ? Math.round(stagePartner.relationshipScore) : null;
 const steps = [
 { key: 'move', label: `Move in · ${SCORE_TO_MOVE_IN}% bond` },
 { key: 'propose', label: `Propose · ${SCORE_TO_PROPOSE}% + a ring` },
 { key: 'baby', label: `Baby · ${SCORE_TO_TRY_FOR_BABY}% + living together` },
 ];

 // The caption: ONE number (household mood) and one quiet row, above the
 // stage, never over the figures. Income is ANNUAL here, like every income
 // label in the game (Relationship.income is an annual salary, CLAUDE.md 4.8).
 const caption = (
 <View testID="family-caption">
 {householdMood != null ? (
 <NumberHero
 size="large"
 label="Household mood"
 value={householdMood}
 format={(n) => `${Math.round(n)}%`}
 testID="family-mood"
 />
 ) : (
 <Text style={styles.captionAlone}>Just you, for now</Text>
 )}
 <Text style={styles.captionRow} testID="family-caption-row">
 {bondScore != null && (
 <>
 <Text style={styles.captionNumber}>{bondScore}%</Text>
 {' bond · '}
 </>
 )}
 <Text style={styles.captionNumber}>{children.length}</Text>
 {children.length === 1 ? ' child' : ' children'}
 {/* What householdPartnerIncome IS: the partner's share paid into the
     week, not the household's income. "$364/yr household income" sat
     beside a spouse who "earns $1,500/yr" (acceptance §4). Hidden at zero:
     with no earning partner there is no contribution to name. */}
 {familyIncomeAnnual > 0 ? (
 <>
 {' · partner contributes '}
 <Text style={styles.captionNumber}>{formatMoney(familyIncomeAnnual)}</Text>
 /yr
 </>
 ) : null}
 </Text>
 </View>
 );

 return (
 <View style={[styles.container, embedded && styles.containerEmbedded]}>
 {/*
   * SAFE AREA - the fix for "it's too far up, can't press close".
   * Hosted in a full-screen Modal, this screen sits OUTSIDE the tab
   * navigator's safe-area padding, so the inset has to be applied here or the
   * header is drawn under the status bar / Dynamic Island. Embedded as the
   * Life tab's segment, the shell owns the header, the close and the inset.
   */}
 {!embedded && (
 <View style={[styles.header, { paddingTop: insets.top + scale(8) }]}>
 <View style={styles.headerIcon}>
 <Users size={scale(20)} color={accent.info} />
 </View>
 <View style={styles.headerTitleWrap}>
 <Text style={styles.headerTitle}>Family</Text>
 <Text style={styles.headerSubtitle}>
 {lifeStage.charAt(0).toUpperCase() + lifeStage.slice(1)} · Age {age}
 </Text>
 </View>
 {onClose && (
 <Pressable
 onPress={onClose}
 style={({ pressed }) => [styles.closeButton, minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]}
 hitSlop={hitSlopToMinTarget(scale(24))}
 {...CLOSE_BUTTON_A11Y}
 >
 <X size={scale(20)} color={c.text} />
 </Pressable>
 )}
 </View>
 )}

 <ScrollView
 style={styles.content}
 contentContainerStyle={[
 styles.contentInner,
 // Embedded under the floating tab bar: clear it like Health and Market do
 // (Stage 6 review S1), or the last row sits behind the bar.
 embedded ? { paddingBottom: getTabBarSafePadding(insets.bottom) } : { paddingBottom: insets.bottom + scale(32) },
 ]}
 showsVerticalScrollIndicator={false}
 >
 <FamilyStage
 player={stagePlayer}
 partner={stagePartner}
 kids={children}
 parentSources={parentSources}
 lampOn={lampOn}
 showSilhouette={!stagePartner}
 onPressChild={openChild}
 header={caption}
 />

 {stagePartner && renderLeadCard()}

 {/* The people: one plain row each. */}
 {(stagePartner || children.length > 0) && (
 <View style={styles.section}>
 {renderPartnerRow()}
 {children.map(renderChildCard)}
 {stagePartner && children.length === 0 && (
 <Text style={styles.emptyChildrenText}>
 No children yet. Any child you raise here can inherit everything when this
 life ends.
 </Text>
 )}
 </View>
 )}

 {/* No relationship: the player alone on the plinth beside a dashed
     silhouette (above), one action, and the path as a 3-step line. */}
 {!stagePartner && (
 <DepthCard level="e2" padding="md" style={styles.leadCard} testID="family-empty">
 <Text style={styles.leadKicker}>No partner yet</Text>
 <Text style={styles.emptyStateText}>
 {!ownsDevice
 ? 'Buy a smartphone from the Market to unlock the dating app - that is where every relationship starts.'
 : datingUnlocked
 ? 'Match on Spark, go on dates to build the bond, then move in, propose and start a family.'
 : `The dating app unlocks later (${datingLockReason || 'keep playing'}).${contactsUnlocked ? ' Until then, meet people through Contacts.' : ''}`}
 </Text>
 {ownsDevice && findPartnerApp && (
 <Button
 label={findPartnerLabel}
 onPress={handleFindPartner}
 emphasis="primary"
 size="lg"
 fullWidth
 icon={<Search size={scale(17)} color={c.text} />}
 style={styles.leadButton}
 testID="family-find-partner"
 />
 )}
 <View style={styles.pathLine} testID="family-path">
 {steps.map((step, i) => (
 <View key={step.key} style={styles.pathStep}>
 <View style={styles.pathStepHead}>
 <View style={styles.pathDot}>
 <Text style={styles.pathDotText}>{i + 1}</Text>
 </View>
 {i < steps.length - 1 && <View style={styles.pathConnector} />}
 </View>
 <Text style={styles.pathText}>{step.label}</Text>
 </View>
 ))}
 </View>
 </DepthCard>
 )}
 </ScrollView>

 {renderChildModal()}

 {partner && (
 <RingSelectionModal
 visible={showRingModal}
 onClose={() => setShowRingModal(false)}
 partnerName={partner.name}
 relationshipScore={partner.relationshipScore}
 datesCount={partner.datesCount || 0}
 livingTogether={partner.livingTogether || false}
 onPropose={handleProposeWithRing}
 />
 )}
 {partner && (
 <WeddingPlanningModal
 visible={showWeddingModal}
 onClose={() => setShowWeddingModal(false)}
 partnerId={partner.id}
 partnerName={partner.name}
 />
 )}
 <FamilyStepMoment
 step={familyStep}
 onDone={clearFamilyStep}
 relationships={gameState.relationships}
 userProfile={gameState.userProfile}
 playerAge={gameState.date?.age ?? 0}
 />
 </View>
 );
}

const styles = StyleSheet.create({
 container: {
 flex: 1,
 backgroundColor: c.background,
 },
 // Embedded in the Life tab: the shell paints the canvas.
 containerEmbedded: {
 backgroundColor: 'transparent',
 },
 // ── Header ────────────────────────────────────────────────────────────
 header: {
 flexDirection: 'row',
 alignItems: 'center',
 paddingHorizontal: scale(16),
 paddingBottom: scale(12),
 // Structural divider, not a decorative accent bar - allowed by Hard Rule #7.
 borderBottomWidth: StyleSheet.hairlineWidth,
 borderBottomColor: c.border,
 },
 headerIcon: {
 width: scale(36),
 height: scale(36),
 borderRadius: scale(12),
 backgroundColor: withAlpha(accent.info, 0.14),
 alignItems: 'center',
 justifyContent: 'center',
 },
 headerTitleWrap: {
 flex: 1,
 marginLeft: scale(12),
 },
 headerTitle: {
 fontSize: fontScale(22),
 fontWeight: typography.weight.bold,
 color: c.text,
 },
 headerSubtitle: {
 fontSize: fontScale(12),
 color: c.textMuted,
 marginTop: scale(1),
 },
 closeButton: {
 borderRadius: scale(22),
 backgroundColor: c.surfaceElevated,
 borderWidth: 1,
 borderColor: c.border,
 },
 // ── Layout ────────────────────────────────────────────────────────────
 content: {
 flex: 1,
 },
 contentInner: {
 paddingHorizontal: scale(16),
 paddingTop: scale(16),
 },
 section: {
 marginBottom: scale(20),
 },
 sectionTitle: {
 fontSize: fontScale(13),
 fontWeight: typography.weight.bold,
 color: c.textMuted,
 marginBottom: scale(10),
 },
 // ── Caption (above the stage) ─────────────────────────────────────────
 captionAlone: {
 ...tier3,
 color: c.textSecondary,
 },
 captionRow: {
 ...tier3,
 color: c.textSecondary,
 marginTop: scale(4),
 },
 captionNumber: {
 color: c.text,
 fontVariant: ['tabular-nums'],
 },
 // ── Tier-1 family card ────────────────────────────────────────────────
 leadCard: {
 marginTop: scale(12),
 marginBottom: scale(20),
 },
 leadKicker: {
 ...kicker,
 color: c.textMuted,
 },
 leadTitle: {
 fontSize: fontScale(18),
 fontWeight: '600',
 color: c.text,
 marginTop: scale(2),
 },
 leadButton: {
 marginTop: scale(14),
 },
 leadRest: {
 marginTop: scale(6),
 },
 // ── People rows (e1, one line each) ───────────────────────────────────
 personRow: {
 marginBottom: scale(8),
 },
 personRowBody: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(10),
 },
 personRowText: {
 flex: 1,
 },
 personName: {
 fontSize: fontScale(15),
 fontWeight: '600',
 color: c.text,
 flexShrink: 1,
 },
 personLine: {
 ...tier3,
 color: c.textSecondary,
 marginTop: scale(1),
 },
 nameRow: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(6),
 },
 // ── Action rows (the rest of the family actions; all plain) ───────────
 actionRow: {
 marginTop: scale(4),
 paddingVertical: scale(10),
 minHeight: scale(44),
 justifyContent: 'center',
 },
 actionRowLocked: {
 opacity: 0.85,
 },
 actionRowBody: {
 flexDirection: 'row',
 alignItems: 'center',
 },
 actionRowIcon: {
 width: scale(28),
 alignItems: 'center',
 marginRight: scale(10),
 },
 actionRowText: {
 flex: 1,
 },
 actionRowLabel: {
 fontSize: fontScale(14),
 fontWeight: '600',
 color: c.text,
 },
 actionRowHint: {
 fontSize: fontScale(12),
 color: c.textSecondary,
 marginTop: scale(2),
 },
 scheduledBanner: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(8),
 marginTop: scale(12),
 },
 scheduledBannerText: {
 flex: 1,
 fontSize: fontScale(13),
 color: c.textSecondary,
 },
 // ── Empty states ──────────────────────────────────────────────────────
 emptyStateText: {
 fontSize: fontScale(13),
 color: c.textSecondary,
 marginTop: scale(6),
 lineHeight: fontScale(19),
 },
 // The path to a family as ONE 3-step progress line (was a bullet list).
 pathLine: {
 flexDirection: 'row',
 marginTop: scale(16),
 },
 pathStep: {
 flex: 1,
 },
 pathStepHead: {
 flexDirection: 'row',
 alignItems: 'center',
 },
 pathDot: {
 width: scale(20),
 height: scale(20),
 borderRadius: scale(10),
 borderWidth: 1,
 borderColor: c.borderStrong,
 alignItems: 'center',
 justifyContent: 'center',
 },
 pathDotText: {
 fontSize: fontScale(11),
 fontWeight: '600',
 color: c.textSecondary,
 },
 // A structural connector between two step dots (a divider, not a stripe).
 pathConnector: {
 flex: 1,
 height: StyleSheet.hairlineWidth,
 backgroundColor: c.borderStrong,
 marginHorizontal: scale(4),
 },
 pathText: {
 fontSize: fontScale(11),
 color: c.textSecondary,
 marginTop: scale(6),
 paddingRight: scale(6),
 },
 emptyChildrenText: {
 ...tier3,
 color: c.textMuted,
 marginTop: scale(4),
 },

 // ── Child sheet ───────────────────────────────────────────────────────
 modalOverlay: {
 flex: 1,
 backgroundColor: c.overlay,
 justifyContent: 'center',
 alignItems: 'center',
 paddingHorizontal: scale(16),
 },
 modalContent: {
 width: '100%',
 maxWidth: scale(420),
 maxHeight: '100%',
 backgroundColor: c.surface,
 borderRadius: scale(20),
 borderWidth: 1,
 borderColor: c.border,
 overflow: 'hidden',
 ...getPlatformShadows(6, 0.25, 4, 14),
 },
 modalHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 justifyContent: 'space-between',
 paddingHorizontal: scale(16),
 paddingVertical: scale(12),
 borderBottomWidth: StyleSheet.hairlineWidth,
 borderBottomColor: c.border,
 },
 modalTitle: {
 flex: 1,
 fontSize: fontScale(18),
 fontWeight: typography.weight.bold,
 color: c.text,
 },
 modalScroll: {
 flexGrow: 0,
 // `flexShrink: 1` is the half that makes the sheet's `maxHeight` bite. RN
 // defaults flexShrink to 0, so without it this list keeps its full content
 // height and overflows the sheet - which is `overflow: 'hidden'`, so the
 // tail of a long child's parenting actions is clipped with nothing to
 // scroll. See __tests__/render/modalListsShrink.test.ts.
 flexShrink: 1,
 },
 modalScrollContent: {
 padding: scale(16),
 },
 childProfileHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 marginBottom: scale(18),
 },
 childProfileAvatar: {
 alignItems: 'center',
 justifyContent: 'center',
 overflow: 'hidden',
 width: scale(72),
 height: scale(72),
 borderRadius: scale(36),
 borderWidth: 2,
 borderColor: accent.info,
 },
 childProfileInfo: {
 flex: 1,
 marginLeft: scale(14),
 },
 childProfileName: {
 fontSize: fontScale(20),
 fontWeight: typography.weight.bold,
 color: c.text,
 },
 childProfileAge: {
 fontSize: fontScale(13),
 color: c.textMuted,
 marginTop: scale(3),
 },
 childStatsGrid: {
 flexDirection: 'row',
 flexWrap: 'wrap',
 gap: scale(8),
 },
 childStatCard: {
 flexGrow: 1,
 flexBasis: '46%',
 backgroundColor: c.surfaceElevated,
 borderRadius: scale(12),
 borderWidth: 1,
 borderColor: c.border,
 padding: scale(12),
 alignItems: 'center',
 },
 childStatValue: {
 fontSize: fontScale(15),
 fontWeight: typography.weight.bold,
 color: c.text,
 marginTop: scale(6),
 textAlign: 'center',
 },
 childStatLabel: {
 fontSize: fontScale(12),
 color: c.textMuted,
 marginTop: scale(2),
 textAlign: 'center',
 },
 heirBanner: {
 marginTop: scale(16),
 borderRadius: scale(12),
 overflow: 'hidden',
 },
 heirBannerGradient: {
 flexDirection: 'row',
 alignItems: 'center',
 justifyContent: 'center',
 gap: scale(8),
 paddingVertical: scale(14),
 },
 heirBannerText: {
 color: colors.dark.background,
 fontSize: fontScale(15),
 fontWeight: typography.weight.bold,
 },
 // ── Parenting section ─────────────────────────────────────────────────
 parentingSection: {
 marginTop: scale(16),
 padding: scale(12),
 backgroundColor: c.surfaceElevated,
 borderRadius: scale(12),
 borderWidth: 1,
 borderColor: c.border,
 },
 geneRow: {
 marginBottom: scale(8),
 },
 parentingHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 justifyContent: 'space-between',
 marginBottom: scale(10),
 },
 parentingHeaderTitle: {
 marginBottom: 0,
 },
 parentingQuotaBadge: {
 backgroundColor: withAlpha(accent.info, 0.16),
 borderRadius: scale(10),
 paddingHorizontal: scale(8),
 paddingVertical: scale(3),
 },
 parentingQuotaText: {
 fontSize: fontScale(11),
 fontWeight: typography.weight.bold,
 color: accent.brandText,
 },
 nurtureRow: {
 flexDirection: 'row',
 justifyContent: 'space-between',
 marginBottom: scale(12),
 },
 nurtureChip: {
 flex: 1,
 alignItems: 'center',
 paddingVertical: scale(4),
 },
 nurtureValue: {
 fontSize: fontScale(14),
 fontWeight: typography.weight.bold,
 color: c.text,
 marginTop: scale(2),
 },
 nurtureLabel: {
 fontSize: fontScale(9),
 color: c.textMuted,
 marginTop: scale(1),
 },
 parentingAction: {
 flexDirection: 'row',
 alignItems: 'flex-start',
 backgroundColor: c.surface,
 borderRadius: scale(12),
 padding: scale(10),
 marginBottom: scale(8),
 borderWidth: 1,
 borderColor: c.border,
 },
 parentingActionDisabled: {
 opacity: 0.5,
 },
 parentingActionIcon: {
 width: scale(38),
 height: scale(38),
 borderRadius: scale(10),
 backgroundColor: withAlpha(accent.info, 0.14),
 alignItems: 'center',
 justifyContent: 'center',
 marginRight: scale(10),
 },
 parentingActionBody: {
 flex: 1,
 },
 parentingActionLabel: {
 fontSize: fontScale(14),
 fontWeight: typography.weight.bold,
 color: c.text,
 },
 parentingActionDesc: {
 fontSize: fontScale(11),
 color: c.textMuted,
 marginTop: scale(1),
 },
 parentingActionMetaRow: {
 flexDirection: 'row',
 alignItems: 'center',
 flexWrap: 'wrap',
 marginTop: scale(6),
 gap: scale(8),
 },
 parentingCostChip: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(2),
 },
 parentingCostText: {
 fontSize: fontScale(11),
 fontWeight: '600',
 },
 parentingEffectText: {
 fontSize: fontScale(11),
 fontWeight: '600',
 color: '#93C5FD',
 flexShrink: 1,
 },
 parentingReason: {
 fontSize: fontScale(12),
 color: accent.dangerText,
 marginTop: scale(4),
 fontWeight: '500',
 },
 // ── Pregnancy ─────────────────────────────────────────────────────────
 pregnancySection: {
 marginTop: scale(4),
 marginBottom: scale(4),
 padding: scale(12),
 backgroundColor: accent.tint,
 borderRadius: scale(12),
 borderWidth: 1,
 borderColor: accent.tintBorder,
 },
 pregnancyHeader: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(8),
 marginBottom: scale(4),
 },
 pregnancyTitle: {
 fontSize: fontScale(14),
 fontWeight: typography.weight.bold,
 color: accent.brandText,
 },
 pregnancySubtext: {
 fontSize: fontScale(12),
 color: c.textSecondary,
 marginBottom: scale(8),
 },
 pregnancyBarContainer: {
 flexDirection: 'row',
 alignItems: 'center',
 gap: scale(8),
 },
 pregnancyBarBg: {
 flex: 1,
 height: scale(8),
 backgroundColor: accent.tint,
 borderRadius: scale(4),
 overflow: 'hidden',
 },
 pregnancyBarFill: {
 height: '100%',
 backgroundColor: accent.brand,
 borderRadius: scale(4),
 },
 pregnancyPercent: {
 fontSize: fontScale(12),
 fontWeight: typography.weight.bold,
 color: accent.brandText,
 minWidth: scale(32),
 textAlign: 'right',
 },
});

export default React.memo(FamilyTab);
