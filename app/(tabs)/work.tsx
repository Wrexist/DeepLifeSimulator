import { advancedRequirementLabels } from '@/src/features/work/requirementLabels';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius ,
    scale,
    fontScale,
    getTabBarSafePadding,
} from '@/utils/scaling';
import { uiPalette, colors as themeColors, accent, colors, withAlpha, radius, duration, typography } from '@/lib/config/theme';
import React, { useState, useEffect, useMemo } from 'react';
import { checkCareerRequirements } from '@/lib/careers/careerRequirements';
import { applicationBlockReason } from '@/lib/careers/applicationOdds';
import { raisePremiumPct } from '@/lib/careers/raisePremium';
import { paidCareerCeiling, paidWeeklyCareerSalary, paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { nextStepCareers, type CareerStep } from '@/lib/work/nextStep';
import { splitOddJobs } from '@/lib/work/streetBoard';
import { workArtwork, workArtworkTiered, ladderShare, DEFAULT_CAREER_ART } from '@/lib/config/workArtwork';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { formatMoney } from '@/utils/moneyFormatting';
import { summarizeCriminalRecord, criminalProgress } from '@/lib/crime/criminalRecord';
import { activeLegacyBuffs } from '@/lib/legacy/activeBuffs';
import {
  View,
  Text,
  ScrollView,
  Modal,
  StyleSheet,
  Animated,
  Pressable,
} from 'react-native';
import ConfirmDialog from '@/components/ConfirmDialog';
import JobCard, { JobCardMetadata } from '@/components/work/JobCard';
import PromotionCelebrationModal from '@/components/work/PromotionCelebrationModal';
import TransportCard from '@/components/work/TransportCard';
import CareerLadderStrip from '@/components/work/CareerLadderStrip';
import CareerHistoryRibbon from '@/components/work/CareerHistoryRibbon';
import { careerLadder, careerRibbon } from '@/lib/work/careerLadder';
import WorkStage from '@/components/work/WorkStage';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { startScooterRental, endScooterRental } from '@/contexts/game/actions/VehicleActions';
import CrimeSkillCard from '@/components/work/CrimeSkillCard';
import ProgressRing from '@/components/ui/ProgressRing';
import SegmentedControl from '@/components/ui/SegmentedControl';
import EmptyState from '@/components/ui/EmptyState';
import ScreenHeader from '@/components/ui/ScreenHeader';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import type { CrimeSkillId, StreetJob, Career } from '@/contexts/GameContext';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import type { PromotionDetails } from '@/contexts/game/types';
import {
    getEntryJobProfile,
    isEntryTierCareer,
    evaluateHiring,
    weeksUntilBoardRefresh,
    growthLabel,
} from '@/lib/careers/jobMarket';
import { useJobActions } from '@/contexts/game/JobActionsContext';
import { getStreetJobEnergyCost, getStreetJobTerms, MAX_STREET_JOB_RUNS_PER_WEEK, MAX_TOTAL_STREET_JOBS_PER_WEEK, streetJobDisplayName, streetJobMissingItemIds, STREET_RANK_PAY_MAX_RANK, availableCrimeTalentPoints, spentCrimeTalentPoints } from '@/contexts/game/actions/JobActions';
import { useToast } from '@/contexts/ToastContext';
import SystemInterconnectionIndicator from '@/components/depth/SystemInterconnectionIndicator';
import {
    Briefcase,
    Zap,
    TrendingUp,
    Star,
    Trophy,
    X,
    Lock,
    AlertTriangle,
    Heart,
    Smile,
    Eye,
    Brain,
    Target,
    Sparkles,
    Crown,
} from 'lucide-react-native';
import JailScreen from '@/components/jail/JailScreen';
import { useArrestSheetOpen } from '@/components/jail/JailMoments';
import { jailLifeKey, noteArrestCause } from '@/lib/moments/jailMoments';
import SkillTalentTree from '@/components/SkillTalentTree';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/hooks/useTranslation';
import ErrorBoundary from '@/components/ErrorBoundary';
import { logger } from '@/utils/logger';

import { styles } from '@/components/work/workScreenStyles';
// Static, not the lazy `require` this screen used inside the render callback:
// `advancedCareers.ts` is pure data with no top-level side effects and imports
// nothing but types, so there is no cycle to break and nothing to defer - and
// the catalog is now needed at module scope to derive `advancedIds`.
import {
  ADVANCED_CAREERS,
  getUnlockedAdvancedCareers,
  isCareerUnlocked,
  type AdvancedCareer,
} from '@/lib/careers/advancedCareers';
import { getPromotionEligibility } from '@/lib/careers/promotionGating';
import { kicker, tier1Title, tier2, tier4, textCaps } from '@/lib/config/hierarchy';
import { cue } from '@/utils/cue';


// Creative/hobby ids that can leak into streetJobs but must not render as street
// work. Hoisted to module scope (and thus a stable identity) - it was a fresh
// array literal every render, which defeated the streetJobs filter memo below.
const CREATIVE_HOBBY_JOB_IDS = ['guitar', 'music', 'art', 'football', 'basketball', 'tennis'];


/** Chip icon colours: one neutral, a met requirement, an unmet one, a risk. */
const ICON = {
    neutral: colors.dark.textMuted,
    met: accent.success,
    unmet: colors.dark.textSecondary,
    warn: accent.warning,
} as const;

/** The crime skills' identity hues: on their icons only (S2 W4). */
const SKILL_HUE: Record<CrimeSkillId, string> = {
    stealth: accent.premiumText,
    hacking: accent.brandText,
    lockpicking: accent.amber,
};

// The sub-tabs are the ScrollView's second child (see the render).
const WORK_STICKY_INDICES = [1];

function WorkScreen() {
    return (
        <ErrorBoundary>
            <WorkScreenContent />
        </ErrorBoundary>
    );
}

function WorkScreenContent() {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    // Career is the landing tab. Work opened on Street Hustle - the $20-a-tap
    // filler - so the first thing the screen offered was the least valuable
    // thing on it, and the career ladder (the actual progression system) was one
    // tap behind a segment most players never pressed.
    const [activeTab, setActiveTab] = useState<'street' | 'career' | 'skills'>('career');
    const [workFeedback, setWorkFeedback] = useState<{ [key: string]: string }>({});
    const [selectedSkillTree, setSelectedSkillTree] = useState<CrimeSkillId | null>(null);
    const [feedbackOpacity] = useState(new Animated.Value(0));
    // P3-2: dead state - `_showJailReleaseMessage` and `_previousJailWeeks`
    // were never referenced after being renamed by an unused-var lint sweep.
    const [showQuitJobConfirm, setShowQuitJobConfirm] = useState(false);
    // Career id whose in-app "Manage Job" action sheet is open (null = closed).
    const [manageJobId, setManageJobId] = useState<string | null>(null);
    // Promotion payoff. Held in local state (not GameState) because it is a
    // one-shot presentation concern - nothing about it needs to survive a save.
    const [promotionCelebration, setPromotionCelebration] = useState<PromotionDetails | null>(null);
    const { showSuccess, showError, showWarning, showInfo } = useToast();


    // PERF-3: the selector store, not `useGame()`. `useGame()` also folds in
    // the loading UI (`isLoading`, `loadingProgress`, `isAdvancingWeek`), so
    // every Next Week tap re-rendered this whole tree once more for the UI
    // flags alone. `s => s` keeps every read below identical (same object the
    // context carried) while dropping the UI-flag re-renders; the actions come
    // from their own contexts, whose values do not track state.
    // whole-state: the career board, street jobs and the plan read net worth,
    // hiring, requirements, interconnections and pay through ~15 helpers that
    // each walk the save, and nearly every commit moves `stats`, which the
    // screen genuinely shows. A narrow selector needs those helpers' field
    // lists first (swarm 3 PERF-1 follow-up, see the C1 report).
    const gameState = useGameSelector((s) => s);
    const setGameState = useSetGameState();
    const { saveGame } = useGameActions();

    const { promoteCareer, requestRaise, performStreetJob, applyForJob, quitJob } = useJobActions();

    // IM3-06: arrest and release are announced by the app-level JailWatcher
    // (components/jail/JailWatcher.tsx), so an arrest from anywhere gets the
    // same solemn moment. The jail view waits behind the arrest sheet.
    const arrestSheetOpen = useArrestSheetOpen();

    // Employed-job actions: raise negotiation or quitting. A raise adds a
    // permanent salary premium, gated on performance + an 8-week cooldown;
    // a denial can cost happiness / draw a warning. Opens an in-app action
    // sheet (below) instead of a native Alert, to stay on-brand.
    const handleAskForRaise = React.useCallback((careerId: string) => {
        const r = requestRaise(careerId);
        if (r.approved) showSuccess(r.message);
        else if (r.success) showWarning(r.message);
        else showInfo(r.message);
        // Defer past the commit + parent ref-sync so the raise result is what
        // persists (a synchronous saveGame reads the stale pre-action ref).
        setTimeout(() => { void saveGame(); }, 0);
        setManageJobId(null);
    }, [requestRaise, showSuccess, showWarning, showInfo, saveGame]);

    const { settings } = gameState;
    // Filter out any creative/hobby jobs that might exist in streetJobs.
    // R-perf: memoized so these two scans don't re-run on every render of the
    // work tab (which currently re-renders on every tick); streetJobs rarely changes.
    const { legalStreetJobs, criminalStreetJobs } = React.useMemo(() => {
        const jobs = gameState.streetJobs || [];
        return {
            legalStreetJobs: jobs.filter(job => !job.illegal && !CREATIVE_HOBBY_JOB_IDS.includes(job.id)),
            criminalStreetJobs: jobs.filter(job => job.illegal === true && !CREATIVE_HOBBY_JOB_IDS.includes(job.id)),
        };
    }, [gameState.streetJobs]);

    // Derived from the SAME helper JobActions uses, so the numbers shown here
    // cannot drift from the numbers applied.
    const record = useMemo(
        () => summarizeCriminalRecord(gameState.wantedLevel, gameState.criminalLevel),
        [gameState.wantedLevel, gameState.criminalLevel],
    );

    // Criminal progression. The level GATES street jobs (`criminalLevelReq`),
    // two ambitions and a life ribbon - but nothing displayed it, so hitting a
    // requirement read as an arbitrary refusal.
    const crimeProgress = useMemo(
        () => criminalProgress(gameState.criminalLevel, gameState.criminalXp),
        [gameState.criminalLevel, gameState.criminalXp],
    );

    // Timed legacy buffs. `mentor` is +50% CAREER PROGRESS, which is exactly
    // what this screen is about - and it was invisible, so a player could not
    // tell it was running or when it lapsed.
    const buffs = useMemo(
        () => activeLegacyBuffs(gameState),
        [gameState.legacyBuffs, gameState.weeksLived],
    );

    // State for negative stats popup

    // The one-shot "auto-switch to the career tab" effect that used to live here
    // is gone with the default above. It fired once per life, for a jobless
    // player under $1,000, and burned its `hasSeenJobTutorial` flag doing it -
    // so now that Career IS the landing tab, its first (and only) firing would
    // land on the tab already shown and consume the flag for nothing. What
    // remained was a `setGameState` on every Work open for a broke player: a
    // save-dirtying write and a re-render with no visible effect.

    useEffect(() => {
        let animationRef: Animated.CompositeAnimation | null = null;
        let isMounted = true;

        if (Object.keys(workFeedback).length > 0 && isMounted) {
            feedbackOpacity.setValue(0);
            // motion-exempt: opacity fade only, no movement
            animationRef = Animated.timing(feedbackOpacity, {
                toValue: 1,
                duration: duration.fast,
                useNativeDriver: true,
            });

            animationRef.start(() => {
                if (isMounted) {
                    animationRef = Animated.timing(feedbackOpacity, {
                        toValue: 0,
                        duration: duration.fast,
                        delay: 2500,
                        useNativeDriver: true,
                    });
                    animationRef?.start();
                }
            });
        }

        return () => {
            isMounted = false;
            if (animationRef) {
                animationRef.stop();
                animationRef = null;
            }
        };
    }, [workFeedback, feedbackOpacity]);

    const handleStreetJob = (jobId: string) => {
      // Hard guard: a throw anywhere in this handler used to leave the work
      // screen wedged (stuck toast, no response). Now any unexpected error
      // surfaces a reportable error toast and the game keeps running.
      try {
        const result = performStreetJob(jobId);
        if (result) {
            // Track street-job usage for the discovery system only. The blue
            // depth "System Effects" feedback modal that used to auto-pop here
            // (500ms after the action) was removed - it interrupted the action
            // and made the result feel laggy instead of instant.
            try {
                const { updateSystemUsage } = require('@/lib/depth/discoverySystem');
                // CR: apply the returned state - updateSystemUsage is pure, so discarding it dropped
                // the discovery timesUsed / masteryLevel increments.
                setGameState(prev => updateSystemUsage('streetJobs', prev));
                // Persist AFTER the commit, not in this tick. performStreetJob +
                // updateSystemUsage above go through setGameState, but saveGame
                // reads gameStateRef.current, which is synced to state in a
                // POST-COMMIT effect (in the parent GameActionsProvider). A
                // synchronous saveGame() here persisted the PRE-action state, so
                // a force-kill within ~2 min dropped the job's money / energy /
                // weekly-progress on relaunch. Deferring to a macrotask lets the
                // commit AND that parent ref-sync effect run first (React fires
                // passive effects child-before-parent), so the committed
                // post-action state is what gets saved. The mutated slice spans
                // many fields (stats, weeklyStreetJobs, crimeSkills, discovery),
                // so a setTimeout(0) deferral is used rather than a per-slice effect.
                setTimeout(() => { void saveGame(); }, 0);
            } catch (error) {
                logger.warn('Failed to update system usage:', error as any);
            }

            // Show toast notification.
            //
            // The arrest is checked FIRST. A pity-forced success can also be
            // caught, and that attempt reports `success: true` with `inJail:
            // true`; performStreetJob pays it nothing (the take is seized), so
            // it must not show as a green success toast.
            //
            // The Mindset is no longer applied here. This handler used to run
            // a SECOND updater after the action returned, crediting a Mindset
            // adjustment computed from `job.basePayment` - so a tap the action's
            // own updater refused (energy, weekly cap) still collected the
            // bonus, and Gambler's swing was an unseeded roll. Every Mindset
            // effect is now inside performStreetJob's single updater (via
            // getStreetJobTerms), and the result message already names it.
            if ('inJail' in result && result.inJail) {
                // The arrest moment replaces the red toast (IM3-06). The
                // app-level watcher shows it when the commit lands; this note
                // names the job so its workplace stands on the stage.
                const job = (gameState.streetJobs || []).find(j => j.id === jobId);
                noteArrestCause(jailLifeKey(gameState), gameState.weeksLived ?? 0, { jobId, jobName: job ? streetJobDisplayName(job) : undefined });
            } else if (result.success) {
                showSuccess(result.message ?? '');
            } else {
                showWarning(result.message ?? '');
            }

            setWorkFeedback({ [jobId]: result.message ?? '' });
            const timeoutId = setTimeout(() => {
                setWorkFeedback(prev => {
                    const newFeedback = { ...prev };
                    delete newFeedback[jobId];
                    return newFeedback;
                });
            }, 3000);
            return () => clearTimeout(timeoutId);
        }
        return undefined;
      } catch (error) {
        logger.error('handleStreetJob crashed:', error as any);
        // showError toasts carry a one-tap "Report" that emails us the details.
        showError('Something went wrong working that job. Tap Report to send us the details.');
        return undefined;
      }
    };

    const getCareerPenalties = (careerId: string) => {
        // The same numbers the tick charges at entry level
        // (applyCareerSalaryAndPenalty): the career's authored profile where
        // one exists, the uniform -3 happiness / -2 health where none does.
        // This was a hardcoded -3/-2 for every career, which became a lie the
        // moment the profiles went live (2026-08-24).
        const profile = getEntryJobProfile(careerId);
        return {
            happinessPenalty: profile ? (profile.weeklyToll.happiness ?? -3) : -3,
            healthPenalty: profile ? (profile.weeklyToll.health ?? -2) : -2,
        };
    };


    const getMissingRequirements = (job: StreetJob) => {
        const missing: string[] = [];
        // The reducer's own predicate (WLP-1): a delivery gig's `bike` is met by
        // any transport tier, so a scooter renter is not shown "Need Bike".
        streetJobMissingItemIds(gameState, job).forEach((req: string) => {
            const item = (gameState.items || []).find(i => i.id === req);
            missing.push(item?.name || req);
        });
        job.darkWebRequirements?.forEach((req: string) => {
            const item = (gameState.darkWebItems || []).find(i => i.id === req);
            if (!item?.owned) missing.push(item?.name || req);
        });
        if (job.criminalLevelReq && gameState.criminalLevel < job.criminalLevelReq) {
            missing.push(`Criminal Level ${job.criminalLevelReq}`);
        }
        return missing;
    };

    // P2-14: compute street-job interconnections ONCE per render (memoized on
    // gameState) instead of re-walking the whole interconnection graph + filtering
    // inside renderJobCard for every legal street job on every render.
    const streetJobInterconnections = React.useMemo(() => {
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { getSystemInterconnections } = require('@/lib/depth/systemInterconnections');
            return getSystemInterconnections(gameState).filter(
                (ic: any) => ic.sourceSystem === 'streetJobs' || ic.targetSystem === 'streetJobs'
            );
        } catch {
            return [];
        }
        // R10-perf: depend on the primitives that gate `getActiveSystems` (which
        // systems are unlocked), NOT the whole `gameState` object - that changes
        // identity every decay tick, re-walking the entire interconnection graph
        // each tick while the Work tab is open. The body still reads gameState via
        // closure; only the dep list is narrowed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        gameState.currentJob,
        gameState.careers?.length,
        gameState.relationships?.length,
        gameState.healthActivities?.length,
        gameState.hobbies?.length,
        gameState.educations?.length,
        gameState.travel,
        gameState.criminalLevel,
    ]);

    // The one gate both card branches read for `locked`, so the board can
    // also ask "which is the first job the player can take" and give THAT
    // card the one saturated button; every other card is tonal.
    const streetJobLocked = (job: StreetJob): boolean => {
        const lacksEnergy = (gameState?.stats?.energy ?? 0) < getStreetJobEnergyCost(gameState, job);
        const inJail = gameState.jailWeeks > 0;
        const doneThisWeek = (gameState.weeklyStreetJobs || {})[job.id] || 0;
        if (lacksEnergy || inJail || doneThisWeek >= MAX_STREET_JOB_RUNS_PER_WEEK || streetJobsThisWeek >= MAX_TOTAL_STREET_JOBS_PER_WEEK) return true;
        if (job.illegal) {
            const meetsCriminalLevel = !job.criminalLevelReq || gameState.criminalLevel >= job.criminalLevelReq;
            const missingItems = streetJobMissingItemIds(gameState, job);
            const missingDark = (job.darkWebRequirements || []).filter((id: string) => !(gameState.darkWebItems || []).find(i => i.id === id)?.owned);
            return !meetsCriminalLevel || missingItems.length > 0 || missingDark.length > 0;
        }
        return getMissingRequirements(job).length > 0;
    };

    const renderJobCard = (job: StreetJob, isLead = false) => {
        // Pay, odds and costs from the SAME helper performStreetJob pays and
        // charges from. This used to print `0.7x–1.3x × (1 + 0.3 × (rank − 1))`
        // of the base - a range the payout never had (it has no variance) and a
        // rank term it never read - so a rank-5 card promised up to $214 on a
        // job that paid $94.
        const terms = getStreetJobTerms(gameState, job);
        // The payout is the row's number (white, right); the odds are its line.
        const reward = formatMoney(terms.pay);
        const rankBonusPct = Math.round((terms.rankMultiplier - 1) * 100);
        const rankLabel = rankBonusPct > 0
            ? `Rank ${job.rank} · +${rankBonusPct}% pay${job.rank >= STREET_RANK_PAY_MAX_RANK ? ' (max)' : ''}`
            : `Rank ${job.rank}`;
        // Same helper the reducer charges with, so the gate, the label and the
        // charge cannot disagree about a transport-discounted delivery run.
        const jobEnergyCost = getStreetJobEnergyCost(gameState, job);
        const lacksEnergy = (gameState?.stats?.energy ?? 0) < jobEnergyCost;
        const inJail = gameState.jailWeeks > 0;
        const happinessPenalty = terms.happinessCost;
        const healthPenalty = terms.healthCost;

        const metadata: JobCardMetadata[] = [
            { icon: <Zap size={scale(13)} color={ICON.neutral} />, value: `${jobEnergyCost} energy` },
            { icon: <Star size={scale(13)} color={ICON.neutral} />, value: rankLabel },
        ];
        if (job.skill) {
            metadata.push({
                icon: <Sparkles size={scale(13)} color={ICON.neutral} />,
                value: job.skill.charAt(0).toUpperCase() + job.skill.slice(1),
            });
        }
        if (happinessPenalty < 0) {
            metadata.push({
                icon: <Smile size={scale(13)} color={ICON.unmet} />,
                value: `${happinessPenalty}`,
                tone: 'bad',
            });
        }
        if (healthPenalty < 0) {
            metadata.push({
                icon: <Heart size={scale(13)} color={ICON.unmet} />,
                value: `${healthPenalty}`,
                tone: 'bad',
            });
        }

        const interconnectionFooter = streetJobInterconnections.length > 0 ? (
            <SystemInterconnectionIndicator
                interconnections={streetJobInterconnections}
                compact={true}
                darkMode={settings.darkMode}
            />
        ) : null;

        if (job.illegal) {
            const meetsCriminalLevel = !job.criminalLevelReq || gameState.criminalLevel >= job.criminalLevelReq;
            const missingItems = streetJobMissingItemIds(gameState, job);
            const missingDark = (job.darkWebRequirements || []).filter((id: string) => !(gameState.darkWebItems || []).find(i => i.id === id)?.owned);
            const weeklyJobs = gameState.weeklyStreetJobs || {};
            const timesDoneThisWeek = weeklyJobs[job.id] || 0;
            const maxPerWeek = MAX_STREET_JOB_RUNS_PER_WEEK;
            const atLimit = timesDoneThisWeek >= maxPerWeek;
            // The GLOBAL weekly cap the reducer enforces. It used to be invisible
            // here, so at 8/8 every card stayed enabled and every tap bounced off
            // a rejection message. UX-4.
            const atGlobalLimit = streetJobsThisWeek >= MAX_TOTAL_STREET_JOBS_PER_WEEK;
            const locked = streetJobLocked(job);

            let lockReason: string | undefined;
            if (atLimit) {
                lockReason = `Used ${timesDoneThisWeek}/${maxPerWeek} this week - wait for next week.`;
            } else if (atGlobalLimit) {
                lockReason = `Street-job limit reached (${streetJobsThisWeek}/${MAX_TOTAL_STREET_JOBS_PER_WEEK} this week).`;
            } else if (!meetsCriminalLevel) {
                lockReason = `Requires Criminal Lv ${job.criminalLevelReq}`;
            } else if (missingItems.length > 0) {
                const names = missingItems.map((id: string) => (gameState.items || []).find(i => i.id === id)?.name || id);
                lockReason = `Need ${names.join(', ')}`;
            } else if (missingDark.length > 0) {
                const names = missingDark.map((id: string) => (gameState.darkWebItems || []).find(i => i.id === id)?.name || id);
                lockReason = `Need ${names.join(', ')}`;
            } else if (inJail) {
                lockReason = 'Unavailable while in jail.';
            } else if (lacksEnergy) {
                lockReason = `Needs ${getStreetJobEnergyCost(gameState, job)} energy.`;
            }

            // Risk first, then the weekly usage (the two decision gates), then
            // the descriptive chips - JobCard shows the first 3 and folds the
            // rest behind "+N more".
            const crimeMetadata: JobCardMetadata[] = [
                metadata[0], // energy
                { icon: <AlertTriangle size={scale(13)} color={ICON.warn} />, value: `${Math.round(terms.caughtChance)}% risk`, tone: 'warn' },
                ...(timesDoneThisWeek > 0
                    ? [{ icon: <Star size={scale(13)} color={ICON.neutral} />, value: `${timesDoneThisWeek}/${maxPerWeek} this wk` }]
                    : []),
                metadata[1], // rank
                ...(job.skill ? [metadata.find(m => m.value.toLowerCase().includes((job.skill || '').toLowerCase()))!].filter(Boolean) : []),
                ...metadata.filter(m => m.tone === 'bad'),
            ];

            return (
                <JobCard
                    jobId={job.id}
                    key={job.id}
                    accent="crime"
                    title={streetJobDisplayName(job)}
                    description={job.description}
                    reward={reward}
                    metadata={crimeMetadata}
                    buttonText="Execute"
                    onPress={() => handleStreetJob(job.id)}
                    emphasis={isLead && !locked ? 'primary' : 'secondary'}
                    locked={locked}
                    lockReason={lockReason}
                    // Risk is the crime row's line, amber (never red money).
                    line={locked && lockReason ? lockReason : `${Math.round(terms.caughtChance)}% risk`}
                    lineTone={locked && lockReason ? 'gate' : 'warn'}
                    testID={`crime-job-${job.id}`}
                    feedback={workFeedback[job.id]}
                    feedbackOpacity={feedbackOpacity}
                />
            );
        }

        const missing = getMissingRequirements(job);
        const streetWeekly = gameState.weeklyStreetJobs || {};
        const streetDoneThisWeek = streetWeekly[job.id] || 0;
        const streetMaxPerWeek = MAX_STREET_JOB_RUNS_PER_WEEK;
        const streetAtLimit = streetDoneThisWeek >= streetMaxPerWeek;
        const atGlobalLimit = streetJobsThisWeek >= MAX_TOTAL_STREET_JOBS_PER_WEEK;
        const locked = streetJobLocked(job);
        const lockReason = streetAtLimit
            ? `Used ${streetDoneThisWeek}/${streetMaxPerWeek} this week - wait for next week.`
            : atGlobalLimit
            ? `Street-job limit reached (${streetJobsThisWeek}/${MAX_TOTAL_STREET_JOBS_PER_WEEK} this week).`
            : missing.length > 0
                ? `Need ${missing.join(', ')}`
                : inJail
                    ? 'Unavailable while in jail.'
                    : lacksEnergy
                        ? `Needs ${getStreetJobEnergyCost(gameState, job)} energy.`
                        : undefined;

        // Decision-relevant chips lead (energy, weekly usage, risk); the rest
        // fold behind JobCard's "+N more" toggle.
        const streetMetadata: JobCardMetadata[] = [
            metadata[0],
            { icon: <Target size={scale(13)} color={ICON.neutral} />, value: `${Math.round(terms.successChance)}% success` },
        ];
        if (streetDoneThisWeek > 0) {
            streetMetadata.push({
                icon: <Star size={scale(13)} color={ICON.neutral} />,
                value: `${streetDoneThisWeek}/${streetMaxPerWeek} this wk`,
            });
        }
        if (job.risks && job.risks.length > 0) {
            streetMetadata.push({
                icon: <AlertTriangle size={scale(13)} color={ICON.warn} />,
                value: `${job.risks.length} risk${job.risks.length > 1 ? 's' : ''}`,
                tone: 'warn',
            });
        }
        streetMetadata.push(...metadata.slice(1));

        return (
            <JobCard
                jobId={job.id}
                key={job.id}
                accent="street"
                title={streetJobDisplayName(job)}
                description={job.description}
                reward={reward}
                metadata={streetMetadata}
                buttonText="Work"
                onPress={() => handleStreetJob(job.id)}
                emphasis={isLead && !locked ? 'primary' : 'secondary'}
                locked={locked}
                lockReason={lockReason}
                line={locked && lockReason ? lockReason : `${Math.round(terms.successChance)}% success`}
                lineTone={locked && lockReason ? 'gate' : 'default'}
                testID={`street-job-${job.id}`}
                feedback={workFeedback[job.id]}
                feedbackOpacity={feedbackOpacity}
                footer={interconnectionFooter}
            />
        );
    };


    const canApplyForCareer = (career: Career) => {
        // Education + fitness + items, evaluated by the SAME helper
        // `applyForJob` uses, so the button and the action can no longer
        // disagree. The `early_career_access` prestige bonus waives the whole
        // block there - it used to waive education only, which is why a player
        // who bought "Unlock all careers from start" still could not apply to
        // the 8 education-gated careers that also want a suit, a computer or a
        // fitness score.
        const requirementCheck = checkCareerRequirements(career.requirements, gameState);
        const pendingApplication = gameState.careers.some(
            (c: Career) => c.applied && !c.accepted
        );
        // Entry-tier jobs carry a hiring bar on top of the career's own
        // `requirements` (which are empty for all eight of them). Enforced here,
        // not just in the card, so the bar is a real gate rather than a label.
        const meetsHiringBar = evaluateHiring(getEntryJobProfile(career.id), gameState).eligible;
        return (
            requirementCheck.met &&
            meetsHiringBar &&
            !career.applied &&
            !gameState.currentJob &&
            !pendingApplication &&
            // Retirement is a one-way latch in applyForJob - without this the
            // button stayed enabled and every tap was silently rejected.
            // 2026-07-28 audit UX-2.
            !gameState.isRetired
        );
    };

    // The promotion is the hero's action now (see the Current Job card), so
    // the handler lives at screen level rather than inside a list card.
    const handlePromote = (careerId: string) => {
        const result = promoteCareer(careerId);
        if (!result) return;
        if (!result.success) {
            showWarning(result.message);
            return;
        }
        // A promotion is the payoff of dozens of weeks of progress, so it gets
        // the full celebration rather than a toast that scrolls away.
        // `promotion` is absent only on legacy/edge paths - fall back to the
        // message so the player is never left with no feedback.
        if (result.promotion) setPromotionCelebration(result.promotion);
        else showSuccess(result.message);
        // Persist the promotion the celebration just announced. Called inline:
        // saveGame waits for the pending commit (CLAUDE.md 4.1). Without it a
        // force-quit inside the autosave window undid a celebrated promotion.
        void saveGame();
    };

    const renderCareerCard = (career: Career): React.ReactElement => {
        // CareerRequirements types `fitness`/`items` directly, so no `as any`
        // needed (was a rule-2 violation that bypassed the narrowed type).
        // Chip TONES come from the same shared check the Apply button and
        // applyForJob use, so a requirement the prestige bonus waives shows
        // met on the card instead of red next to an enabled button.
        const cardReqCheck = checkCareerRequirements(career.requirements, gameState);
        const requiresFitness = !!career.requirements.fitness;
        const meetsFitness = !cardReqCheck.fitnessShortfall;
        const requiresEdu = !!('education' in career.requirements && career.requirements.education && career.requirements.education.length > 0);
        const hasEdu = cardReqCheck.missingEducation.length === 0;
        const requiresReputation = !!career.requirements.reputation;
        const meetsReputation = !cardReqCheck.reputationShortfall;
        const requiresItems = !!('items' in career.requirements && career.requirements.items && career.requirements.items.length > 0);
        const missingItemNames: string[] = requiresItems
            ? (career.requirements.items ?? [])
                .filter((id) => !(gameState.items || []).find(i => i.id === id)?.owned)
                .map((id) => (gameState.items || []).find(i => i.id === id)?.name || id)
            : [];

        // Guard the level index - a stale/migrated save can carry `level` out of
        // bounds for `levels`, making this undefined and crashing the card.
        const level = career.levels?.[career.level] ?? career.levels?.[0];
        // The career the player holds is the hero above the tabs, never a
        // list card, so this is only ever true for a stale `accepted` flag.
        const isEmployedHere = gameState.currentJob === career.id;
        const { happinessPenalty, healthPenalty } = getCareerPenalties(career.id);

        // What payroll will ACTUALLY pay for this rung, not the listed base.
        // This card showed `levels[level].salary` raw while the promotion modal
        // showed the same rung with the raise premium applied and the Cash Flow
        // panel showed a third figure - one Surgical Director reading $26K,
        // $13000 and $13K across three screens. `paidWeeklySalaryForLevel` is
        // the function the week loop itself pays from.
        const paidWeekly = paidWeeklySalaryForLevel(gameState, career, career.level);
        // The reward slot keeps the number: the lock icon beside it and the
        // reason line under it already say locked, and '- Locked' made it three.
        const reward = `${formatMoney(paidWeekly)}/wk`;
        // Only entry-tier jobs have a hiring bar; everything else is governed by
        // the career's own `requirements`.
        const entryHiring = isEntryTierCareer(career.id) && !isEmployedHere && !career.accepted
            ? evaluateHiring(getEntryJobProfile(career.id), gameState)
            : null;

        // Chip order = decision relevance (JobCard shows the first 3, rest
        // behind "+N more"): requirements the player FAILS lead, then salary
        // ceiling / level, then met requirements and the weekly toll.
        const failingReqChips: JobCardMetadata[] = [];
        const metReqChips: JobCardMetadata[] = [];
        if (requiresFitness) {
            (meetsFitness ? metReqChips : failingReqChips).push({
                icon: <Trophy size={scale(13)} color={meetsFitness ? ICON.met : ICON.unmet} />,
                value: `Fitness ${career.requirements.fitness}+`,
                tone: meetsFitness ? 'default' : 'bad',
            });
        }
        if (requiresEdu) {
            (hasEdu ? metReqChips : failingReqChips).push({
                icon: <Briefcase size={scale(13)} color={hasEdu ? ICON.met : ICON.unmet} />,
                value: hasEdu ? 'Education met' : 'Education needed',
                tone: hasEdu ? 'default' : 'bad',
            });
        }
        // Reputation gate (Politician 20+, Celebrity 30+) - enforced as of
        // 2026-08-23, so the card must say so rather than leaving a disabled
        // Apply button unexplained.
        if (requiresReputation) {
            (meetsReputation ? metReqChips : failingReqChips).push({
                icon: <Star size={scale(13)} color={meetsReputation ? ICON.met : ICON.unmet} />,
                value: `Reputation ${career.requirements.reputation}+`,
                tone: meetsReputation ? 'default' : 'bad',
            });
        }
        const metadata: JobCardMetadata[] = [...failingReqChips];
        metadata.push({
            icon: <Star size={scale(13)} color={ICON.neutral} />,
            value: `Lv ${career.level + 1}/${career.levels.length}`,
        });
        // Entry-tier jobs look identical when all you show is a wage, so surface
        // what actually separates them: where the ladder tops out, how fast it
        // climbs, and what a week of it costs you.
        const entryProfile = getEntryJobProfile(career.id);
        if (entryProfile && !isEmployedHere) {
            // Same money as the wage above it - a ceiling in base pay next to a
            // boosted starting wage reads as a career that gets WORSE.
            const ceiling = paidCareerCeiling(gameState, career);
            if (ceiling > paidWeekly) {
                metadata.push({
                    icon: <TrendingUp size={scale(13)} color={ICON.neutral} />,
                    value: `Tops out ${formatMoney(ceiling)}/wk`,
                });
            }
            metadata.push({
                icon: <Sparkles size={scale(13)} color={ICON.neutral} />,
                value: growthLabel(entryProfile.growth),
            });
            metadata.push({
                icon: <Zap size={scale(13)} color={ICON.neutral} />,
                value: `${entryProfile.weeklyToll.energy} energy/wk`,
            });
        }
        metadata.push(...metReqChips);
        // PLAYER REPORT (2026-08-31): the weekly toll was a bare "-3" / "-2"
        // beside a small icon, so the only thing telling happiness from health
        // was a 13px glyph. Name the stat, exactly like the Fitness/Reputation
        // chips above. The sign is carried in the number for both branches.
        if (happinessPenalty < 0) {
            metadata.push({
                icon: <Smile size={scale(13)} color={ICON.unmet} />,
                value: `Happiness ${happinessPenalty}`,
                tone: 'bad',
            });
        } else if (happinessPenalty > 0) {
            // A happiness-POSITIVE trade (the musician's +4) is exactly the
            // tradeoff worth advertising against a higher wage elsewhere.
            metadata.push({
                icon: <Smile size={scale(13)} color={ICON.met} />,
                value: `Happiness +${happinessPenalty}`,
            });
        }
        if (healthPenalty < 0) {
            metadata.push({
                icon: <Heart size={scale(13)} color={ICON.unmet} />,
                value: `Health ${healthPenalty}`,
                tone: 'bad',
            });
        } else if (healthPenalty > 0) {
            metadata.push({
                icon: <Heart size={scale(13)} color={ICON.met} />,
                value: `Health +${healthPenalty}`,
            });
        }

        // Button + lock state. Two button strings for the board ("Apply" /
        // "Work") - every non-actionable state is a DISABLED button whose
        // reason renders as the card's lock-reason line, never a unique label.
        // Promote / Manage moved to the Current Job hero, the one place the
        // held job is shown.
        let buttonText: string;
        let onPress: (() => void) | undefined;
        let locked = false;
        let lockReason: string | undefined;

        if (career.accepted) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = 'You already work here.';
        } else if (career.applied) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = 'Application pending - wait for their answer.';
        } else if (requiresEdu && !hasEdu) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = 'Complete the required education to apply.';
        } else if (requiresFitness && !meetsFitness) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = `Reach Fitness ${career.requirements.fitness} to apply.`;
        } else if (requiresReputation && cardReqCheck.reputationShortfall) {
            // PLAY-3: the reputation gate had no branch here, so a
            // reputation-gated card fell through to the generic fallback and
            // told a player with nothing pending to wait for an application.
            buttonText = t('work.apply');
            locked = true;
            const { required, actual } = cardReqCheck.reputationShortfall;
            lockReason = `Reach Reputation ${required} (you have ${Math.floor(actual)}).`;
        } else if (missingItemNames.length > 0) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = `Need ${missingItemNames.join(', ')}.`;
        } else if (entryHiring && !entryHiring.eligible) {
            // Say exactly what is short, so the job reads as a goal rather than
            // an arbitrary "no".
            buttonText = t('work.apply');
            locked = true;
            lockReason = `They want - ${entryHiring.missing.join(' · ')}`;
        } else if (!canApplyForCareer(career)) {
            buttonText = t('work.apply');
            locked = true;
            // The state gates come from the same helper `applyForJob` and the
            // advanced board use. A requirement gate with no branch above must
            // not borrow one of THEIR reasons (PLAY-3) - say it generically.
            lockReason = applicationBlockReason(gameState)
                ?? 'Locked until you meet its requirements.';
        } else {
            buttonText = t('work.apply');
            onPress = () => {
                const r = applyForJob(career.id);
                // A rejection used to be silent - the reducer's message was
                // discarded and the tap just buzzed. UX-2.
                if (r && !r.success) showWarning(r.message);
                else if (r?.success) void saveGame();
            };
        }

        // The row's ONE line: the requirement that gates it (lock, muted), else
        // where the ladder tops out - the number that actually separates jobs
        // that all start at $110. A state gate every row shares ("Quit your
        // current job to apply") is said ONCE above the list, not per row; the
        // button stays disabled exactly as before.
        const sharedGate = !!lockReason && lockReason === applicationBlockReason(gameState);
        const ceilingPay = paidCareerCeiling(gameState, career);
        const line = locked && lockReason && !sharedGate
            ? lockReason
            : ceilingPay > paidWeekly ? `Tops out ${formatMoney(ceilingPay)}/wk` : 'Top of its ladder';

        return (
            <JobCard
                key={career.id}
                jobId={career.id}
                accent="career"
                emphasis={career.id === leadBoardId ? 'primary' : 'secondary'}
                title={level?.name ?? 'Unemployed'}
                description={entryProfile && !isEmployedHere ? entryProfile.vibe : career.description}
                reward={reward}
                metadata={metadata}
                buttonText={buttonText}
                onPress={onPress}
                locked={locked}
                lockReason={lockReason}
                line={line}
                lineTone={locked && lockReason && !sharedGate ? 'gate' : 'default'}
                testID={`career-row-${career.id}`}
            />
        );
    };

    // Advanced careers now share the JobCard language instead of a bespoke card.
    const renderAdvancedCareerCard = (
        career: AdvancedCareer,
        state: { isLocked: boolean; isApplied: boolean; isAccepted: boolean; lockReqs: string[] },
        /** The requirements still unmet (nextStepCareers): the row's line names only those. */
        unmetGates?: string[],
    ): React.ReactElement => {
        const displayName = career.levels?.[0]?.name ?? career.id;
        // Rung 0 is the right rung for a career the player does not hold, but it
        // has to be quoted in the same money as every other card on the screen -
        // `formatMoney` of what payroll would pay, not a raw `toLocaleString` of
        // the listed base.
        const salary = paidWeeklySalaryForLevel(gameState, career, 0);
        const { isLocked, isApplied, isAccepted, lockReqs } = state;

        const metadata: JobCardMetadata[] = [
            { icon: <Crown size={scale(13)} color={ICON.neutral} />, value: 'Elite career' },
        ];

        let buttonText: string;
        let onPress: (() => void) | undefined;
        let locked = false;
        let lockReason: string | undefined;

        if (isAccepted) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = 'You already work here.';
        } else if (isApplied) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = 'Application pending - wait for their answer.';
        } else if (isLocked) {
            buttonText = t('work.apply');
            locked = true;
            lockReason = lockReqs.length > 0
                ? `Requires - ${lockReqs.join(' · ')}`
                : 'Locked until you meet its requirements.';
        } else if (applicationBlockReason(gameState)) {
            // The same employed / retired / already-pending gates the basic
            // board enforces. Without them the application was accepted here
            // and then never reviewed, so it read "pending" forever (TAB-1).
            buttonText = t('work.apply');
            locked = true;
            lockReason = applicationBlockReason(gameState) ?? undefined;
        } else {
            buttonText = t('work.apply');
            onPress = () => {
                // Atomic gate: re-check against prev so a same-batch double-tap can't
                // push the same career twice (duplicate rows corrupt downstream finds),
                // and so a job / retirement / pending application that landed in
                // the same batch still refuses it.
                setGameState(prev => {
                    const careers = prev.careers || [];
                    if (careers.some(c => c.id === career.id)) return prev;
                    if (applicationBlockReason(prev)) return prev;
                    return { ...prev, careers: [...careers, { ...career, applied: true }] };
                });
                // Defer past the commit + parent ref-sync so the new application
                // is what persists (a synchronous saveGame reads the stale ref).
                setTimeout(() => { void saveGame(); }, 0);
                showSuccess(`Applied for ${displayName} - your application is under review.`);
            };
        }

        const sharedGate = !!lockReason && lockReason === applicationBlockReason(gameState);
        const ceilingPay = paidCareerCeiling(gameState, career);
        return (
            <JobCard
                key={career.id}
                jobId={career.id}
                accent="career"
                emphasis="secondary"
                title={displayName}
                description={career.description}
                reward={`${formatMoney(salary)}/wk`}
                metadata={metadata}
                buttonText={buttonText}
                onPress={onPress}
                locked={locked}
                lockReason={lockReason}
                line={locked && lockReason && !sharedGate
                    // The lock glyph already says "requires": the row line is the
                    // requirements themselves, so they fit (acceptance §4).
                    ? (isLocked && unmetGates && unmetGates.length > 0 ? unmetGates.join(' · ') : lockReason)
                    : `Tops out ${formatMoney(ceilingPay)}/wk`}
                lineTone={locked && lockReason && !sharedGate ? 'gate' : 'default'}
                testID={`career-row-${career.id}`}
            />
        );
    };

    // THE CAREER LIST shrinks with the life (S2 §1 "Work target"). Which rows
    // lead is `nextStepCareers` - a presentation filter over the SAME gates the
    // Apply buttons read (requirements, the entry hiring bar, the advanced
    // unlocks, the shared state gate) and the payroll numbers. It also keeps
    // the board's rules: the held job is the stage, not a row; entry-tier jobs
    // show while on the rotating board (or applied / accepted).
    //
    // The "Advanced Careers" fold is gone into the same list. The held/applied
    // advanced career still renders from the player's own record (the catalog
    // stub can only describe rung 0) - see `renderAdvancedEntry`.
    // PERF-3: the board hashes every entry profile; memoized on the state so a
    // local re-render (tab switch, feedback toast) does not redo it.
    // ONE net-worth pass per state (Stage 6 review S5): it walks every asset,
    // and the plan, the advanced gates and the odd-jobs fold all need it.
    const lifeNetWorth = useMemo(() => canonicalNetWorth(gameState), [gameState]);
    const careerPlan = useMemo(() => nextStepCareers(gameState, lifeNetWorth), [gameState, lifeNetWorth]);
    const boardRefreshWeeks = weeksUntilBoardRefresh(gameState);

    // Shared gate input for the advanced catalogue: live claimed-achievement
    // store + consolidated net worth (the same input `nextStepCareers` builds).
    const advCareerGate = {
        education: gameState.educations || [],
        claimedAchievements: gameState.claimedProgressAchievements || [],
        stats: gameState.stats,
        vehicles: gameState.vehicles,
        // Experience is weeks played in THIS life. The raw counter is seeded
        // from the starting age, so an age-25 start already had 364 weeks of
        // "experience" on week 1 (CLAUDE.md §4.2).
        weeksLived: weeksSinceLifeStart(gameState.weeksLived, gameState.lifeStartWeek),
        netWorth: lifeNetWorth,
    };
    // Every advanced career renders, locked ones included: a locked goal you
    // can see is a goal; one you cannot is nothing (2026-07-30 audit GP-10).
    void getUnlockedAdvancedCareers; // still exported for other callers
    const renderAdvancedEntry = (career: AdvancedCareer, unmetGates?: string[]): React.ReactElement => {
        // A career the player has already applied to or holds lives in
        // `gameState.careers` with their real level, progress and raise
        // premium - so render THAT, through the same row every other career
        // uses. Rendering the catalog stub too put "Surgical Director $26K/wk"
        // and "Resident $1,150/wk" on one screen for the same job.
        const held = gameState.careers.find(c => c.id === career.id);
        if (held) return renderCareerCard(held);

        const isLocked = !isCareerUnlocked(career, advCareerGate);
        const lockReqs = isLocked
            ? advancedRequirementLabels(career.unlockRequirements)
            : [];
        return renderAdvancedCareerCard(career, { isLocked, isApplied: false, isAccepted: false, lockReqs }, unmetGates);
    };
    const renderStep = (step: CareerStep): React.ReactElement | null => {
        if (step.kind === 'advanced') {
            const career = (ADVANCED_CAREERS as AdvancedCareer[]).find(c => c.id === step.id);
            return career ? renderAdvancedEntry(career, step.gates) : null;
        }
        const career = (gameState.careers || []).find(c => c.id === step.id);
        return career ? renderCareerCard(career) : null;
    };

    const crimeSkillSummary = Object.entries(gameState.crimeSkills || {})
        .map(([id, skill]) => `${id.charAt(0).toUpperCase()}${skill.level}`)
        .join(' · ');

    // Applicable jobs lead. A stable check per career, the same predicates the
    // button reads: the first one the player can take today gets the ONE
    // saturated button on the list.
    const isApplicableNow = (c: Career) => {
        if (c.accepted || c.applied) return false;
        if (!checkCareerRequirements(c.requirements, gameState).met) return false;
        if (isEntryTierCareer(c.id) && !evaluateHiring(getEntryJobProfile(c.id), gameState).eligible) return false;
        return canApplyForCareer(c);
    };
    const standardStepCareers = (steps: CareerStep[]) => steps
        .filter((st) => st.kind === 'standard')
        .map((st) => (gameState.careers || []).find((c) => c.id === st.id))
        .filter((c): c is Career => !!c);
    // Street jobs done across ALL job types this week. The reducer caps this
    // globally; the screen needs the same number so the cards can lock (and say
    // so) instead of bouncing the player off a rejection. UX-4.
    const streetJobsThisWeek = Object.values(gameState?.weeklyStreetJobs || {}).reduce(
        (sum: number, n) => sum + (typeof n === 'number' ? n : 0),
        0,
    );
    // Subsistence jobs fold away once the life is past them (presentation).
    const legalBoard = splitOddJobs(legalStreetJobs, lifeNetWorth);
    // The card to highlight in each street list: the first one the player can
    // take right now. Found ONCE per render - it was re-found inside `.map`,
    // once per card (PERF-10). After `streetJobsThisWeek`, which the lock reads.
    const firstOpenLegalJobId = legalBoard.main.find((j) => !streetJobLocked(j))?.id;
    const firstOpenCrimeJobId = criminalStreetJobs.find((j) => !streetJobLocked(j))?.id;

    // Persistent "Current Job" summary so employment state is always visible,
    // not buried inside the Career tab.
    const currentJob = gameState.currentJob
        ? (gameState.careers || []).find(c => c.id === gameState.currentJob)
        : undefined;
    const currentJobLevel = currentJob ? (currentJob.levels?.[currentJob.level] ?? currentJob.levels?.[0]) : undefined;
    // The paid figure, not the ladder's listed base. The stage prints the
    // salary and the negotiated premium together - "$13,000 /week · Lv 5/8 ·
    // +100%" - so showing the base here would state the premium and withhold
    // it in one breath. It is the most prominent number on the screen, the one
    // a player checks their paycheck against.
    const currentJobSalary = paidWeeklyCareerSalary(gameState).total;
    const currentJobRaisePct = currentJob ? raisePremiumPct(currentJob.raiseMultiplier) : 0;
    const currentJobAtMax = currentJob ? currentJob.level >= (currentJob.levels.length - 1) : false;
    // The tier-1 card's ONE action, from the same predicates the list used to
    // apply per card: full progress + a higher rung = promotion ready; the
    // review / tenure gate can still hold it, in which case the reason is the
    // line.
    const currentJobPromotionReady = !!currentJob && currentJob.progress >= 100 && !currentJobAtMax;
    const currentJobEligibility = currentJob && currentJobPromotionReady
        ? getPromotionEligibility(currentJob, gameState.weeksLived)
        : null;
    const currentJobCanPromote = currentJobPromotionReady && !!currentJobEligibility?.eligible;
    const currentJobGateReason = currentJobPromotionReady && !currentJobEligibility?.eligible
        ? currentJobEligibility?.reason
        : undefined;
    const nextLevelName = currentJob?.levels?.[currentJob.level + 1]?.name;
    // ONE saturated button per screen. When the tier-1 card holds the
    // Promote / Manage button nothing on the list competes with it; otherwise
    // the first job the player can actually take is the list's primary and
    // the rest are secondary.
    const leadBoardId = currentJob || currentJobCanPromote
        ? undefined
        : (standardStepCareers(careerPlan.next).find(isApplicableNow)
            ?? standardStepCareers(careerPlan.rest).find(isApplicableNow))?.id;

    // The stage: the held job's workplace, lit; or, without one, the
    // recommended first job's, dark.
    const recommendedCareer = leadBoardId
        ? (gameState.careers || []).find((c) => c.id === leadBoardId)
        : standardStepCareers(careerPlan.next)[0];
    const recommendedTitle = recommendedCareer?.levels?.[recommendedCareer.level]?.name;
    // IM2 W7: the place and its lights follow the ladder (corner office and
    // the window light near the top), so the stage answers "how far up am I".
    const currentJobShare = currentJob ? ladderShare(currentJob.level, currentJob.levels?.length) : 0;
    const stageArt = currentJob && currentJobLevel
        ? workArtworkTiered(currentJob.id, currentJobLevel.name, currentJobShare)
        : recommendedCareer && recommendedTitle
            ? workArtwork(recommendedCareer.id, recommendedTitle, true) ?? DEFAULT_CAREER_ART
            : DEFAULT_CAREER_ART;
    const currentJobProgressPct = currentJob ? Math.max(0, Math.min(100, Math.round(currentJob.progress))) : 0;
    // IM4-06: the ladder being climbed and the jobs held so far, read-only
    // views over `careers[].levels` and `lifetimeStatistics.careerHistory`.
    const ladderView = currentJob && currentJob.accepted ? careerLadder(gameState, currentJob) : null;
    const ribbonSegments = careerRibbon(gameState.lifetimeStatistics?.careerHistory, gameState.careers);

    // Plain background - the "gradient" this screen shipped with blended
    // #020617 into #020617 (two identical colors), pure decoration cost.
    const workScreenBackground = settings.darkMode
        ? uiPalette.navy
        : themeColors.palette.light50;

    return (
        <View style={[styles.background, { backgroundColor: workScreenBackground }]}>
            {gameState.jailWeeks > 0 && !arrestSheetOpen ? (
                <JailScreen />
            ) : (
                <>
                    <ScreenHeader
                        title="Work"
                        // VIS-8: muted, like Life - the header icon is
                        // decoration, not a signal, so no per-tab colour.
                        icon={<Briefcase size={scale(18)} color={accent.muted} />}
                    />
                    {/* One page-level scroll: the Current Job card and the
                        Street/Career/Crime sub-tabs scroll away with the list
                        instead of pinning a cramped inner scroll region. */}
                    {/* Child 0 is everything above the sub-tabs, child 1 the
                        sub-tabs, pinned under the header on an opaque band
                        (art reset phase 4). Picking Crime used to leave the page
                        scrolled with only the bottom edge of the segmented
                        control showing under "Work", which read as a card cut
                        off by the header. Keep this wrapper: a conditional
                        child before the control would shift the sticky index. */}
                    <ScrollView
                        style={styles.container}
                        contentContainerStyle={{ paddingBottom: getTabBarSafePadding(insets.bottom) }}
                        showsVerticalScrollIndicator={true}
                        stickyHeaderIndices={WORK_STICKY_INDICES}
                    >
                        <View>
                        {/* THE PLACE (S2 §1 "Work target"): the workplace the
                            held job is drawn in, its working lights ON while
                            employed. Without a job, the recommended first job's
                            workplace, dark. The caption sits above the art. */}
                        {currentJob && currentJobLevel ? (
                            <WorkStage
                                artKey={stageArt}
                                lit
                                share={currentJobShare}
                                kicker="Current Job"
                                title={currentJobLevel.name}
                                line={`Lv ${currentJob.level + 1}/${currentJob.levels.length}${currentJobRaisePct > 0 ? ` · +${currentJobRaisePct}%` : ''}${currentJobAtMax ? ' · Top of the ladder' : ''}`}
                                weeklyPay={currentJobSalary}
                            />
                        ) : (
                            <WorkStage
                                artKey={stageArt}
                                lit={false}
                                title="No job yet"
                                line={recommendedTitle ? `${recommendedTitle} is hiring` : undefined}
                                weeklyPay={0}
                            />
                        )}
                        {currentJob && currentJobLevel && (
                            /* The tier-1 card: promotion progress and the job's ONE
                               action. A promotion the player can take right now is
                               the most consequential thing on the screen; otherwise
                               Manage (raise and quit live in its sheet). The held
                               career is never a list row below. */
                            <DepthCard level="e2" style={local.leadCard} testID="work-lead-card">
                                <View style={local.leadRow}>
                                    <ProgressRing
                                        value={currentJobAtMax ? 100 : currentJob.progress}
                                        size={64}
                                        strokeWidth={5}
                                        // No orbiting sweep: at 0% it lit ~12% of the arc and
                                        // read as progress not yet made (VIS-11), as on the HUD.
                                        ambient={false}
                                        state={currentJobAtMax ? 'done' : 'active'}
                                        accentColor={accent.brand}
                                        label={currentJobAtMax ? 'Fully promoted' : `Promotion progress ${currentJob.progress}%`}
                                        // The line beside the ring already says "NN% toward ..."
                                        // (or why it is gated); the pill printed it twice (VIS-24).
                                        showPill={false}
                                    >
                                        <Briefcase size={scale(20)} color={colors.dark.textSecondary} />
                                    </ProgressRing>
                                    <View style={local.leadText}>
                                        {currentJobGateReason ? (
                                            <View style={local.leadGateRow}>
                                                <Lock size={scale(13)} color={colors.dark.textSecondary} />
                                                <Text style={local.leadGate} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
                                                    {currentJobGateReason}
                                                </Text>
                                            </View>
                                        ) : (
                                            <Text style={local.leadTitle} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
                                                {currentJobAtMax
                                                    ? 'Top of the ladder'
                                                    : currentJobCanPromote
                                                        ? 'Promotion ready'
                                                        // Progress MADE, not remaining: "100% to next level"
                                                        // at 0% read as a promotion that was due (VIS-11).
                                                        : `${currentJobProgressPct}% toward ${nextLevelName ?? `Lv ${currentJob.level + 2}`}`}
                                            </Text>
                                        )}
                                    </View>
                                </View>
                                {currentJobCanPromote ? (
                                    <Button
                                        label={nextLevelName ? `Promote to ${nextLevelName}` : 'Promote'}
                                        onPress={() => handlePromote(currentJob.id)}
                                        emphasis="primary"
                                        fullWidth
                                        accessibilityLabel={nextLevelName ? `Promote to ${nextLevelName}` : 'Take the promotion'}
                                        testID="work-promote"
                                    />
                                ) : (
                                    <Button
                                        label="Manage"
                                        onPress={() => setManageJobId(currentJob.id)}
                                        // Secondary on purpose (Stage 6 review S3): Manage holds
                                        // Quit, and the lead job row below is the one primary.
                                        emphasis="secondary"
                                        fullWidth
                                        accessibilityLabel="Manage your job: ask for a raise or quit"
                                        testID="work-manage"
                                    />
                                )}
                            </DepthCard>
                        )}
                        {(ladderView || ribbonSegments.length > 0) && (
                            <DepthCard level="e1" style={local.ladderCard} testID="work-career-progress">
                                {ladderView ? <CareerLadderStrip ladder={ladderView} testID="work-ladder" /> : null}
                                {ribbonSegments.length > 0 ? (
                                    <CareerHistoryRibbon segments={ribbonSegments} testID="work-career-ribbon" />
                                ) : null}
                            </DepthCard>
                        )}
                        </View>
                        <View style={[local.workTabsBand, { backgroundColor: workScreenBackground }]} testID="work-tabs-band">
                        <SegmentedControl
                            style={local.workTabs}
                            segments={[
                                { key: 'career', label: t('work.career') },
                                { key: 'street', label: t('work.street') },
                                { key: 'skills', label: t('work.crimeJobs') },
                            ]}
                            value={activeTab}
                            onChange={setActiveTab}
                        />
                        </View>

                        <View style={local.tabContent}>
                            {buffs.length > 0 && (
                                <View style={local.buffRow}>
                                    {buffs.map((b) => (
                                        <View key={b.id} style={local.buffChip}>
                                            <Text style={local.buffChipText}>
                                                {b.label} · {b.effect} · {b.weeksLeft}w left
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            )}
                            {activeTab === 'street' && (
                                <View>
                                    {/* Transport gates delivery work, so it belongs
                                        above the gig list rather than buried in a
                                        vehicles screen the player has no money for. */}
                                    {/* The weekly cap the reducer enforces rides the transport
                                        header as pips, so the player never discovers the limit
                                        by being refused (UX-4); the per-job cap (3) is each
                                        row's lock line and detail once it starts. */}
                                    <TransportCard
                                        gameState={gameState}
                                        weekCount={streetJobsThisWeek}
                                        weekCap={MAX_TOTAL_STREET_JOBS_PER_WEEK}
                                        onRent={(planId) => {
                                            const result = startScooterRental(gameState, setGameState, planId);
                                            if (result.success) {
                                                cue('success');
                                                showSuccess(result.message);
                                                setTimeout(() => { void saveGame(); }, 0);
                                            } else {
                                                showWarning(result.message);
                                            }
                                        }}
                                        onEndRental={() => {
                                            const result = endScooterRental(gameState, setGameState);
                                            if (result.success) {
                                                cue('commit');
                                                showSuccess(result.message);
                                                setTimeout(() => { void saveGame(); }, 0);
                                            } else {
                                                showWarning(result.message);
                                            }
                                        }}
                                    />
                                    {legalStreetJobs.length > 0 ? (
                                        <>
                                            {legalBoard.main.map((job) => renderJobCard(job, job.id === firstOpenLegalJobId))}
                                            {legalBoard.odd.length > 0 ? (
                                                <CollapsibleSection
                                                    id="work.oddJobs"
                                                    title="Odd jobs"
                                                    compact
                                                    defaultCollapsed
                                                    summary={`${legalBoard.odd.length}`}
                                                >
                                                    {legalBoard.odd.map((job) => renderJobCard(job, false))}
                                                </CollapsibleSection>
                                            ) : null}
                                        </>
                                    ) : (
                                        <EmptyState
                                            compact
                                            icon={<Zap size={22} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />}
                                            observation="No gigs on the board this week"
                                            nudge="Quick jobs rotate as the weeks pass - advance the week and check back."
                                        />
                                    )}
                                </View>
                            )}

                            {activeTab === 'career' && (
                                <View>
                                    {/* The state gate every row shares, said ONCE: an
                                        employed player used to scroll three screens of
                                        "Quit your current job to apply". Each row's Apply
                                        stays gated exactly as before. */}
                                    {careerPlan.blockNote ? (
                                        <View style={local.listNote} testID="work-block-note">
                                            <Lock size={scale(13)} color={colors.dark.textSecondary} />
                                            <Text style={local.listNoteText} maxFontSizeMultiplier={textCaps.body}>
                                                {careerPlan.blockNote}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {careerPlan.next.length > 0 ? (
                                        <>
                                            <Text style={local.listTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.body}>
                                                Your next step
                                            </Text>
                                            {careerPlan.next.map(renderStep)}
                                        </>
                                    ) : null}
                                    {careerPlan.rest.length > 0 ? (
                                        <CollapsibleSection
                                            id="work.switchCareers"
                                            title={`Switch careers (${careerPlan.rest.length})`}
                                            compact
                                            defaultCollapsed
                                            summary={`New openings in ${boardRefreshWeeks} wk${boardRefreshWeeks === 1 ? '' : 's'}`}
                                        >
                                            {careerPlan.rest.map(renderStep)}
                                        </CollapsibleSection>
                                    ) : null}
                                    {careerPlan.next.length === 0 && careerPlan.rest.length === 0 ? (
                                        <EmptyState
                                            compact
                                            icon={<Briefcase size={22} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />}
                                            observation="No open positions right now"
                                            nudge={`The job board rotates - new listings in ${boardRefreshWeeks} ${boardRefreshWeeks === 1 ? 'week' : 'weeks'}.`}
                                        />
                                    ) : null}
                                </View>
                            )}

                            {activeTab === 'skills' && (
                                <View>
                                    {/* The Underworld: crime reads as a PLACE (a back alley
                                        at night, one lit window over a half-open shutter),
                                        not as red text, and no longer as Home's own street. */}
                                    <HeroStage
                                        testID="work-underworld"
                                        source={studioNightArt.workUnderworld.base}
                                        masks={[{ part: 'window', source: studioNightArt.workUnderworld.masks.window, active: false }]}
                                        hue={accent.warning}
                                        size="card"
                                        glow="quiet"
                                        header={
                                            <View>
                                                <Text style={local.stageKicker} maxFontSizeMultiplier={textCaps.kicker}>Underworld</Text>
                                                <Text style={local.stageTitle} maxFontSizeMultiplier={textCaps.body}>
                                                    Criminal level {gameState.criminalLevel}
                                                </Text>
                                                <Text style={local.stageLine} maxFontSizeMultiplier={textCaps.body}>
                                                    {criminalStreetJobs.length} jobs · {streetJobsThisWeek}/{MAX_TOTAL_STREET_JOBS_PER_WEEK} street jobs this week
                                                </Text>
                                            </View>
                                        }
                                        accessibilityLabel="A back alley at night"
                                    />
                                    {/* ONE crime-standing card: criminal level + progress
                                        and the record's real costs together. It was two
                                        stacked cards saying halves of the same thing.

                                        `wantedLevel` was read in three places in
                                        JobActions and displayed in NONE - its worst
                                        effect is a background check that quietly costs up
                                        to 30% on LEGITIMATE career applications. Shown
                                        whenever the player has done any illegal work,
                                        which is exactly when the gates start mattering;
                                        clean players see nothing. It lives on the Crime
                                        segment, beside the work that moves it (WLP-3); it
                                        was left on the legal Street Hustle tab when crime
                                        jobs moved out. */}
                                    {(gameState.criminalXp ?? 0) > 0 || record.criminalLevel > 1 || record.wantedLevel > 0 ? (
                                        <View style={local.progressCard}>
                                            {/* The stage header above already names the
                                                level; this card is the climb to the next one
                                                (art reset phase 4: "Criminal level 1" twice). */}
                                            <Text style={local.progressTitle}>
                                                Progress to level {crimeProgress.level + 1}
                                                {record.band !== 'clean' ? ` · ${record.bandLabel}` : ''}
                                                {record.wantedLevel > 0 ? ` · wanted ${record.wantedLevel}` : ''}
                                            </Text>
                                            <View style={local.progressTrack}>
                                                <View style={[local.progressFill, { width: `${Math.round(crimeProgress.fraction * 100)}%` }]} />
                                            </View>
                                            <Text style={local.recordLine}>
                                                {crimeProgress.xp}/{crimeProgress.xpForNext} XP · {crimeProgress.jobsToNextLevel} more illegal job{crimeProgress.jobsToNextLevel === 1 ? '' : 's'}
                                            </Text>
                                            {record.wantedLevel > 0 || record.criminalLevel > 0 ? (
                                                <>
                                                    {record.arrestBonusPct > 0 && (
                                                        <Text style={local.recordLine}>+{record.arrestBonusPct}% chance of being caught on illegal work</Text>
                                                    )}
                                                    {record.hiringPenaltyPct > 0 && (
                                                        <Text style={local.recordLine}>−{record.hiringPenaltyPct}% on legitimate job applications (background check)</Text>
                                                    )}
                                                    {record.raisesCrisisRate && (
                                                        <Text style={local.recordLine}>Bad luck events are far more likely while you are wanted</Text>
                                                    )}
                                                </>
                                            ) : null}
                                        </View>
                                    ) : null}
                                    {/* Three skills as three compact rings in ONE row; the
                                        identity hue is on each icon only. */}
                                    <View style={local.skillRow} accessibilityLabel={`Your skills: ${crimeSkillSummary}`}>
                                        {Object.entries(gameState.crimeSkills || {}).map(([id, skill]) => {
                                            const skillId = id as CrimeSkillId;
                                            const threshold = skill.level * 100;
                                            const label = id.charAt(0).toUpperCase() + id.slice(1);
                                            // Same point math as SkillTalentTree and the unlock gate: talents cost their pointsCost, not 1 each (UX-2).
                                            const availablePoints = availableCrimeTalentPoints(skill.level);
                                            const spentPoints = spentCrimeTalentPoints(skill.upgrades);
                                            const remainingPoints = Math.max(0, availablePoints - spentPoints);

                                            const skillMeta: Record<CrimeSkillId, { icon: typeof Eye; treeName: string; totalNodes: number }> = {
                                                stealth: { icon: Eye, treeName: 'Shadow Arts', totalNodes: 5 },
                                                hacking: { icon: Brain, treeName: 'Digital Dominion', totalNodes: 5 },
                                                lockpicking: { icon: Target, treeName: 'Lock Mastery', totalNodes: 5 },
                                            };
                                            const meta = skillMeta[skillId];
                                            if (!meta) return null;

                                            return (
                                                <CrimeSkillCard
                                                    key={id}
                                                    testID={`crime-skill-${id}`}
                                                    icon={meta.icon}
                                                    name={label}
                                                    treeName={meta.treeName}
                                                    level={skill.level}
                                                    xp={skill.xp}
                                                    xpThreshold={threshold}
                                                    pointsAvailable={remainingPoints}
                                                    unlockedCount={new Set(skill.upgrades || []).size}
                                                    totalCount={meta.totalNodes}
                                                    hue={SKILL_HUE[skillId]}
                                                    onPress={() => setSelectedSkillTree(skillId)}
                                                />
                                            );
                                        })}
                                    </View>

                                    <CollapsibleSection
                                        id="work.crimeJobs"
                                        title={`Crime jobs, level ${gameState.criminalLevel}`}
                                        compact
                                        // Crime jobs share the street-work weekly cap; the stage
                                        // states it, and the fold's summary keeps it when closed.
                                        summary={`${criminalStreetJobs.filter((j) => !streetJobLocked(j)).length} available · ${streetJobsThisWeek}/${MAX_TOTAL_STREET_JOBS_PER_WEEK} this week`}
                                    >
                                    {criminalStreetJobs.length > 0 ? (
                                        criminalStreetJobs.map((job) => renderJobCard(job, job.id === firstOpenCrimeJobId))
                                    ) : (
                                        <EmptyState
                                            compact
                                            icon={<Lock size={22} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />}
                                            observation="No underground jobs available right now"
                                            nudge="Raise your criminal level to unlock more work, or check back later."
                                        />
                                    )}
                                    </CollapsibleSection>
                                </View>
                            )}

                        </View>
                    </ScrollView>

                    {selectedSkillTree && (
                        <SkillTalentTree
                            skillId={selectedSkillTree}
                            visible={!!selectedSkillTree}
                            onClose={() => setSelectedSkillTree(null)}
                        />
                    )}
                </>
            )}

            {/* Quit Job Confirmation Dialog */}
            <ConfirmDialog
                visible={showQuitJobConfirm}
                title="Quit job?"
                message="Are you sure you want to quit your current job? You&apos;ll lose your salary and will need to reapply if you want to work here again."
                confirmText="Quit job"
                cancelText="Cancel"
                onConfirm={() => {
                    quitJob();
                    void saveGame();
                    setShowQuitJobConfirm(false);
                }}
                onCancel={() => setShowQuitJobConfirm(false)}
                type="warning"
            />

            {/* Manage Job - in-app action sheet (replaces the native Alert). */}
            <Modal
                visible={manageJobId !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setManageJobId(null)}
            >
                <Pressable /* press-exempt: backdrop dismiss */
                    style={local.sheetOverlay}
                    accessible={false}
                    importantForAccessibility="no"
                    onPress={() => setManageJobId(null)}
                >
                    {/* Claims the touch so a tap on the title or the gaps between
                        buttons does not bubble to the backdrop and close the
                        sheet; bottom padding clears the home indicator (TAB-11). */}
                    <View
                        style={[local.sheet, { paddingBottom: layoutSpace.xl + insets.bottom }]}
                        accessibilityViewIsModal
                        onStartShouldSetResponder={() => true}
                    >
                        <View style={local.sheetHandle} />
                        <Text style={local.sheetTitle}>Your job</Text>
                        <Text style={local.sheetSubtitle}>What would you like to do?</Text>

                        <Pressable
                            style={({ pressed }) => [local.sheetAction, pressed && { opacity: 0.85 }]}
                            onPress={() => { if (manageJobId) handleAskForRaise(manageJobId); }}
                            accessibilityRole="button"
                            accessibilityLabel="Ask for a raise"
                        >
                            <TrendingUp size={scale(17)} color="#34D399" />
                            <Text style={local.sheetActionText}>Ask for a raise</Text>
                        </Pressable>

                        <Pressable
                            style={({ pressed }) => [local.sheetAction, pressed && { opacity: 0.85 }]}
                            onPress={() => { setManageJobId(null); setShowQuitJobConfirm(true); }}
                            accessibilityRole="button"
                            accessibilityLabel="Quit job"
                        >
                            <X size={scale(17)} color="#F87171" />
                            <Text style={[local.sheetActionText, { color: colors.palette.dangerLight }]}>Quit job</Text>
                        </Pressable>

                        <Pressable
                            style={({ pressed }) => [local.sheetCancel, pressed && { opacity: 0.85 }]}
                            onPress={() => setManageJobId(null)}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel"
                        >
                            <Text style={local.sheetCancelText}>Cancel</Text>
                        </Pressable>
                    </View>
                </Pressable>
            </Modal>

            <PromotionCelebrationModal
                visible={promotionCelebration !== null}
                promotion={promotionCelebration}
                onClose={() => setPromotionCelebration(null)}
            />

        </View>
    );
}

const local = StyleSheet.create({
    buffRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: layoutSpace.xs,
        marginBottom: layoutSpace.sm,
    },
    buffChip: {
        borderWidth: 1,
        borderColor: withAlpha(accent.purple, 0.4),
        backgroundColor: withAlpha(accent.purple, 0.12),
        borderRadius: radius.pill,
        paddingHorizontal: layoutSpace.sm,
        paddingVertical: layoutSpace.xs,
    },
    buffChipText: {
        fontSize: fontScale(11),
        fontWeight: typography.weight.bold,
        color: accent.premiumText,
    },
    progressCard: {
        borderWidth: 1,
        borderColor: withAlpha(colors.palette.light400, 0.35),
        backgroundColor: withAlpha(colors.palette.light400, 0.1),
        borderRadius: layoutRadius.md,
        padding: layoutSpace.sm,
        marginBottom: layoutSpace.sm,
        gap: layoutSpace.xs,
    },
    progressTitle: {
        fontSize: fontScale(12),
        fontWeight: typography.weight.bold,
        color: withAlpha(colors.palette.light300, 0.95),
    },
    progressTrack: {
        height: scale(5),
        borderRadius: radius.pill,
        backgroundColor: withAlpha(uiPalette.ink, 0.5),
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: radius.pill,
        backgroundColor: uiPalette.muted,
    },
    recordLine: {
        fontSize: fontScale(11),
        fontWeight: '600',
        color: withAlpha(colors.palette.light400, 0.95),
    },
    // One-line section subtitles - replaced the three InfoButton "?" modals.
    // The pinned sub-tab band: opaque (the screen colour, set inline) so the
    // list scrolls UNDER it rather than showing through.
    workTabsBand: {
        paddingTop: layoutSpace.xs,
        paddingBottom: layoutSpace.xs,
    },
    workTabs: {
        marginHorizontal: layoutSpace.md,
    },
    // Align the board with its tabs and current-job card; the wider content
    // area keeps salaries and requirements readable on compact phones.
    tabContent: {
        paddingHorizontal: layoutSpace.md,
        paddingTop: layoutSpace.sm,
    },
    // The tier-1 card under the stage: ring + the ONE action.
    leadCard: {
        gap: layoutSpace.compact,
        marginHorizontal: layoutSpace.md,
        marginBottom: layoutSpace.sm,
    },
    // IM4-06: the ladder strip and the career ribbon, under the lead card.
    ladderCard: {
        marginHorizontal: layoutSpace.md,
        marginBottom: layoutSpace.md,
        gap: layoutSpace.md,
    },
    leadRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: layoutSpace.md,
    },
    leadText: {
        flex: 1,
        gap: layoutSpace.xs,
    },
    leadTitle: {
        ...tier2,
        color: colors.dark.text,
    },
    /** Full progress but held by a review / tenure gate: the reason is the line. */
    leadGateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: layoutSpace.xs,
    },
    leadGate: {
        ...tier4,
        flexShrink: 1,
        color: colors.dark.textSecondary,
    },
    listTitle: {
        ...kicker,
        color: colors.dark.textSecondary,
        marginTop: layoutSpace.xs,
        marginBottom: layoutSpace.sm,
    },
    listNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: layoutSpace.xs,
        marginBottom: layoutSpace.sm,
    },
    listNoteText: {
        ...tier4,
        flexShrink: 1,
        color: colors.dark.textSecondary,
    },
    stageKicker: {
        ...kicker,
        color: colors.dark.textSecondary,
    },
    stageTitle: {
        ...tier1Title,
        color: colors.dark.text,
    },
    stageLine: {
        fontSize: fontScale(12),
        lineHeight: fontScale(16),
        fontWeight: '500',
        color: colors.dark.textSecondary,
        fontVariant: ['tabular-nums'],
    },
    skillRow: {
        flexDirection: 'row',
        gap: layoutSpace.sm,
        marginBottom: layoutSpace.sm,
    },
    // Action sheet
    sheetOverlay: {
        flex: 1,
        backgroundColor: withAlpha(colors.palette.black, 0.55),
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: uiPalette.navy,
        borderTopLeftRadius: layoutRadius['2xl'],
        borderTopRightRadius: layoutRadius['2xl'],
        borderTopWidth: StyleSheet.hairlineWidth,
        borderColor: withAlpha(colors.palette.white, 0.1),
        paddingHorizontal: layoutSpace.md,
        paddingTop: layoutSpace.sm,
        paddingBottom: layoutSpace.xl,
        gap: layoutSpace.sm,
    },
    sheetHandle: {
        alignSelf: 'center',
        width: scale(38),
        height: scale(4),
        borderRadius: layoutRadius.sm,
        backgroundColor: withAlpha(colors.palette.light400, 0.4),
        marginBottom: layoutSpace.sm,
    },
    sheetTitle: {
        fontSize: fontScale(18),
        fontWeight: typography.weight.bold,
        color: uiPalette.paper,
        letterSpacing: -0.3,
    },
    sheetSubtitle: {
        fontSize: fontScale(13),
        color: withAlpha(colors.palette.light200, 0.6),
        marginBottom: layoutSpace.xs,
    },
    sheetAction: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: layoutSpace.compact,
        paddingVertical: layoutSpace.compact,
        paddingHorizontal: layoutSpace.compact,
        borderRadius: layoutRadius.lg,
        backgroundColor: withAlpha(uiPalette.ink, 0.6),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: withAlpha(colors.palette.white, 0.08),
    },
    sheetActionText: {
        fontSize: fontScale(15),
        fontWeight: typography.weight.bold,
        color: uiPalette.paper,
    },
    sheetCancel: {
        alignItems: 'center',
        paddingVertical: layoutSpace.compact,
        marginTop: layoutSpace.xs,
    },
    sheetCancelText: {
        fontSize: fontScale(14),
        fontWeight: typography.weight.bold,
        color: withAlpha(colors.palette.light200, 0.55),
    },});


export default React.memo(WorkScreen);

