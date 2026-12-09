import { accent, uiPalette } from '@/lib/config/theme';
/**
 * Contextual tips - a small inline banner on Home that fires when the player is
 * genuinely stuck (a vital critically low, broke, or a promotion waiting).
 *
 * Extracted from the retired FirstWeekGuide. The 'no_job' tip that used to live
 * here is gone: FirstSessionCoach already owns the "get a job" teaching moment
 * with live game-state gating, and this banner was the third surface repeating
 * it (the coach, the find-a-job CTA, and this) on one screen.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertTriangle, DollarSign, Heart, Home, Sparkles, Trophy, X, Zap } from 'lucide-react-native';
import { fontScale, responsiveSpacing } from '@/utils/scaling';
import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { safeAsyncStorage } from '@/utils/storageWrapper';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { currentPromotionReady } from '@/lib/careers/promotionState';
import {
    CHEAPEST_ROOM,
    cheapestRoomLine,
    housingWarning,
    lethalVitalHeadline,
    mostUrgentVital,
    type HousingOutlook,
    type LethalVitalStat,
} from '@/lib/goals/vitalAlerts';

export type ContextualTipType =
    | 'zero_health'
    | 'zero_happiness'
    | 'low_health'
    | 'low_happiness'
    | 'no_home'
    | 'low_energy'
    | 'low_money'
    | 'promotion_ready';

/**
 * A vital at 0 is a countdown to the end of the life (PLAY-1). Its tip cannot
 * be dismissed: closing it used to silence the only warning on Home for the
 * 12-week cooldown, three times longer than the character had left.
 */
export const LETHAL_TIPS: ReadonlySet<ContextualTipType> = new Set<ContextualTipType>(['zero_health', 'zero_happiness']);

/** The numbers a tip's copy needs beyond its type. */
export interface ContextualTipDetail {
    /** zero_*: weeks left before the zero-stat death. */
    weeksLeft?: number;
    /** no_home: weeks until the named stat reaches 0 at the current drift. */
    weeksToZero?: number;
    /** no_home: which stat the warning is about. */
    stat?: LethalVitalStat;
    /** zero_*: the character has nowhere to live, so the room is part of the fix. */
    homeless?: boolean;
}

interface ContextualTipProps {
    type: ContextualTipType;
    detail?: ContextualTipDetail;
    onDismiss?: () => void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function ContextualTip({ type, detail, onDismiss }: ContextualTipProps) {
    const weeksLeft = detail?.weeksLeft ?? 1;
    const weeksToZero = detail?.weeksToZero ?? 1;
    const warnStat: LethalVitalStat = detail?.stat ?? 'happiness';
    const homeless = !!detail?.homeless;
    const tipContent = useMemo(() => {
        switch (type) {
            case 'zero_health':
                return {
                    icon: AlertTriangle,
                    color: accent.danger,
                    message: `${lethalVitalHeadline('health', weeksLeft)} A walk in Life → Health is free; food in the Market helps too.${homeless ? ` ${cheapestRoomLine('health')}` : ''}`,
                    route: '/(tabs)/life?segment=health',
                };
            case 'zero_happiness':
                return {
                    icon: AlertTriangle,
                    color: accent.danger,
                    message: `${lethalVitalHeadline('happiness', weeksLeft)} Meditation and a walk in Life → Health are free.${homeless ? ` ${cheapestRoomLine('happiness')}` : ''}`,
                    route: '/(tabs)/life?segment=health',
                };
            case 'no_home':
                // The early warning the default Quick Play life never got: it
                // died of zero happiness in week ~15 with a job, and the $45
                // room was first mentioned in the obituary (VIS playtest).
                return {
                    icon: Home,
                    color: '#F59E0B',
                    message: `Nowhere to live: at this rate ${warnStat} hits 0 in about ${plural(weeksToZero, 'week')}. A ${CHEAPEST_ROOM.name} is $${CHEAPEST_ROOM.weeklyRent}/wk under Housing in Life → Market.`,
                    route: '/(tabs)/life?segment=shop',
                };
            case 'low_health':
                return {
                    icon: Heart,
                    color: '#EF4444',
                    message: 'Health is low. A walk in Life → Health is free; food in the Market helps too.',
                    route: '/(tabs)/life?segment=health',
                };
            case 'low_happiness':
                return {
                    icon: Sparkles,
                    color: '#F59E0B',
                    // Was "Feeling down? Do activities you enjoy or socialize!" -
                    // no route, and the one free fix went unnamed while the
                    // character slid toward zero (Program 6 walkthrough).
                    message: 'Happiness is low. Meditation and a walk in Life → Health are free.',
                    route: '/(tabs)/life?segment=health',
                };
            case 'low_energy':
                return {
                    icon: Zap,
                    color: '#3B82F6',
                    message: 'Low energy. Each week restores some; food in Life → Market restores it now.',
                    route: '/(tabs)/life?segment=shop',
                };
            case 'low_money':
                return {
                    icon: DollarSign,
                    color: STAT_IDENTITY.money.color,
                    message: 'Running low on cash? Street jobs in the Work tab pay today.',
                    route: '/(tabs)/work',
                };
            case 'promotion_ready':
                return {
                    icon: Trophy,
                    color: '#F59E0B',
                    message: 'Promotion ready. Collect it in the Work tab.',
                    route: '/(tabs)/work',
                };
            default:
                return null;
        }
    }, [type, weeksLeft, weeksToZero, warnStat, homeless]);

    const router = useRouter();

    if (!tipContent) return null;

    const Icon = tipContent.icon;
    const route = tipContent.route;
    const lethal = LETHAL_TIPS.has(type);

    // The tip is the lead of the Home feed when it fires (the ContextualTip
    // ladder outranks the goals), so it must DO something: tapping the text
    // opens the screen the copy names. The X stays a separate target.
    return (
        <View style={[styles.tipContainer, lethal && styles.tipContainerLethal]}>
            <TouchableOpacity
                style={styles.tipBody}
                onPress={() => router.push(`${route}${route.includes('?') ? '&' : '?'}ts=${Date.now()}` as never)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={tipContent.message}
                accessibilityHint="Opens the screen this tip names"
            >
                <View style={[styles.tipIcon, { backgroundColor: tipContent.color + '20' }]}>
                    <Icon size={14} color={tipContent.color} />
                </View>
                <Text style={[styles.tipText, lethal && styles.tipTextLethal]}>{tipContent.message}</Text>
            </TouchableOpacity>
            {!lethal && (
                <TouchableOpacity
                    onPress={onDismiss}
                    style={styles.dismissButton}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss tip"
                >
                    <X size={14} color={uiPalette.lightMuted} />
                </TouchableOpacity>
            )}
        </View>
    );
}

/**
 * How long a dismissed tip stays dismissed, in game weeks.
 *
 * Dismissal used to be wiped on every week change, so a player sitting under $50
 * dismissed "Running low on cash?" and it returned on the very next Next Week -
 * forever. Tapping the X accomplished nothing, which is worse than having no X:
 * it teaches the player that the app ignores them. A tip whose condition is
 * still true is still worth re-raising eventually, so this is a cooldown rather
 * than a permanent mute.
 */
const TIP_REDISPLAY_WEEKS = 12;

/**
 * Dismissals outlive the component. They used to live in `useState`, so the
 * 12-week cooldown reset whenever Home remounted or the app relaunched and the
 * tip the player had just closed came straight back (ONB-16). Keyed by the
 * life (`lineageId:generation`), because the stamp is an absolute `weeksLived`
 * and a new life's counter restarts from its own starting age. A per-device
 * convenience, so plain storage rather than the save; losing it only means a
 * tip can be shown once more.
 */
type DismissalMap = Record<string, Record<string, number>>;
const TIP_DISMISSALS_KEY = 'contextual_tip_dismissals_v1';
let dismissalCache: DismissalMap | null = null;
let dismissalLoad: Promise<DismissalMap> | null = null;

function loadDismissals(): Promise<DismissalMap> {
    if (dismissalCache) return Promise.resolve(dismissalCache);
    if (!dismissalLoad) {
        dismissalLoad = safeAsyncStorage
            .getItem(TIP_DISMISSALS_KEY, null)
            .then((raw: unknown) => {
                let parsed: unknown = null;
                try {
                    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                } catch {
                    parsed = null;
                }
                const loaded = parsed && typeof parsed === 'object' ? (parsed as DismissalMap) : {};
                // Merge: a dismissal made while the read was in flight wins.
                dismissalCache = { ...loaded, ...(dismissalCache ?? {}) };
                return dismissalCache;
            })
            .catch(() => {
                dismissalCache = dismissalCache ?? {};
                return dismissalCache;
            });
    }
    return dismissalLoad;
}

function lifeKeyFor(gameState: any): string {
    const lineage = typeof gameState?.lineageId === 'string' ? gameState.lineageId : 'life';
    const generation = typeof gameState?.generationNumber === 'number' ? gameState.generationNumber : 0;
    return `${lineage}:${generation}`;
}

/** Test seam: forget the module cache so a fresh "launch" re-reads storage. */
export function __resetTipDismissalCacheForTests(): void {
    dismissalCache = null;
    dismissalLoad = null;
}

/** Pure cooldown rule, exported for tests. A stamp from the future (another life's counter) never suppresses. */
export function isTipSuppressed(dismissedAt: number | undefined, weeksLived: number): boolean {
    if (dismissedAt === undefined) return false;
    const delta = weeksLived - dismissedAt;
    return delta >= 0 && delta < TIP_REDISPLAY_WEEKS;
}

/** Everything the tip ladder reads, as plain values. */
export interface ContextualTipInput {
    health: number;
    happiness: number;
    energy: number;
    money: number;
    healthZeroWeeks?: number;
    happinessZeroWeeks?: number;
    homeless: boolean;
    promotionReady: boolean;
    /** Projected weekly drift; without it the early housing warning cannot fire. */
    outlook?: HousingOutlook | null;
}

export interface ContextualTipPick {
    type: ContextualTipType;
    detail?: ContextualTipDetail;
}

/**
 * The tip ladder, pure (PLAY-1). In order:
 *
 *  1. a vital at 0 - the zero-week countdown, never suppressed;
 *  2. a vital in the CRITICAL band (the shared line where the HUD turns red),
 *     the LOWER one first - it used to be health first regardless;
 *  3. no home while a vital is projected to reach 0 within a few weeks - the
 *     early warning that names the room;
 *  4. energy, cash, a promotion the Work tab will actually grant.
 */
export function pickContextualTip(
    input: ContextualTipInput,
    suppressed: (id: ContextualTipType) => boolean = () => false,
): ContextualTipPick | null {
    const readings = {
        health: input.health,
        happiness: input.happiness,
        healthZeroWeeks: input.healthZeroWeeks,
        happinessZeroWeeks: input.happinessZeroWeeks,
    };

    const urgent = mostUrgentVital(readings, 0);
    if (urgent?.lethal) {
        return {
            type: urgent.stat === 'health' ? 'zero_health' : 'zero_happiness',
            detail: { weeksLeft: urgent.weeksLeft, homeless: input.homeless },
        };
    }

    // Critical vitals, lower first; a dismissed one yields to the other.
    const critical = (['health', 'happiness'] as const)
        .map((stat) => ({ stat, value: stat === 'health' ? input.health : input.happiness }))
        .filter((v) => v.value <= CRITICAL_VITAL)
        .sort((a, b) => a.value - b.value || (a.stat === 'health' ? -1 : 1));
    for (const v of critical) {
        const id: ContextualTipType = v.stat === 'health' ? 'low_health' : 'low_happiness';
        if (!suppressed(id)) return { type: id };
    }

    const housing = input.homeless ? housingWarning(readings, input.outlook) : null;
    if (housing && !suppressed('no_home')) {
        return { type: 'no_home', detail: { stat: housing.stat, weeksToZero: housing.weeksToZero } };
    }

    if (input.energy <= CRITICAL_VITAL && !suppressed('low_energy')) return { type: 'low_energy' };
    if (input.money < 50 && !suppressed('low_money')) return { type: 'low_money' };
    if (input.promotionReady && !suppressed('promotion_ready')) return { type: 'promotion_ready' };
    return null;
}

function tipInputFor(gameState: any, outlook?: HousingOutlook | null): ContextualTipInput {
    return {
        health: gameState?.stats?.health ?? 100,
        happiness: gameState?.stats?.happiness ?? 100,
        energy: gameState?.stats?.energy ?? 100,
        money: gameState?.stats?.money ?? 0,
        healthZeroWeeks: gameState?.healthZeroWeeks ?? 0,
        happinessZeroWeeks: gameState?.happinessZeroWeeks ?? 0,
        homeless: outlook ? outlook.homeless : computeHousingWellbeing(gameState).homeless,
        // R10-perf: one boolean derived from careers, so the memo below does not
        // depend on the `careers` array identity. PLAY-2: the Work hero's own
        // predicate, so the top rung never reads "Promotion ready".
        promotionReady: currentPromotionReady(gameState),
        outlook,
    };
}

/** Which vital a tip is about, if any. */
export function tipVital(type: ContextualTipType | null | undefined): 'health' | 'happiness' | 'energy' | null {
    switch (type) {
        case 'zero_health':
        case 'low_health':
            return 'health';
        case 'zero_happiness':
        case 'low_happiness':
            return 'happiness';
        case 'low_energy':
            return 'energy';
        default:
            return null;
    }
}

/**
 * Is Home's tip currently warning about this vital? Read synchronously from the
 * same ladder and the same per-life dismissal record the hook uses, so the
 * weekly smart-notification toast can stand down instead of repeating the
 * warning in different words beside it (VIS-25).
 */
export function isVitalTipShowing(stat: 'health' | 'happiness' | 'energy', gameState: any): boolean {
    if (!gameState?.stats) return false;
    const dismissed = dismissalCache?.[lifeKeyFor(gameState)] ?? {};
    const weeksLived = gameState?.weeksLived || 0;
    const pick = pickContextualTip(tipInputFor(gameState), (id) => isTipSuppressed(dismissed[id], weeksLived));
    return tipVital(pick?.type) === stat;
}

export function useContextualTip(gameState: any, outlook?: HousingOutlook | null) {
    const lifeKey = lifeKeyFor(gameState);
    // tip id -> the absolute week it was dismissed on, for THIS life.
    const [dismissedTips, setDismissedTips] = useState<Record<string, number>>(
        () => dismissalCache?.[lifeKey] ?? {}
    );
    useEffect(() => {
        let cancelled = false;
        setDismissedTips(dismissalCache?.[lifeKey] ?? {});
        void loadDismissals().then((all) => {
            if (!cancelled) setDismissedTips(all[lifeKey] ?? {});
        });
        return () => {
            cancelled = true;
        };
    }, [lifeKey]);

    // Extract specific values to avoid re-evaluating on every gameState object change
    const input = tipInputFor(gameState, outlook);
    const { health, happiness, energy, money, healthZeroWeeks, happinessZeroWeeks, homeless, promotionReady } = input;
    const healthDrift = outlook?.healthDrift ?? 0;
    const happinessDrift = outlook?.happinessDrift ?? 0;
    const hasOutlook = !!outlook;
    // The dismissal cooldown deliberately uses the ABSOLUTE counter: it is a
    // timestamp delta, not progress. CLAUDE.md §4.2.
    const weeksLived = gameState?.weeksLived || 0;
    const hasStats = !!gameState?.stats;

    const pick = useMemo(() => {
        if (!hasStats) return null;
        // A tip is suppressed while it is inside its dismissal cooldown.
        const suppressed = (id: string) => isTipSuppressed(dismissedTips[id], weeksLived);
        return pickContextualTip(
            {
                health, happiness, energy, money, healthZeroWeeks, happinessZeroWeeks, homeless, promotionReady,
                outlook: hasOutlook ? { homeless, healthDrift, happinessDrift } : null,
            },
            suppressed,
        );
    }, [hasStats, health, happiness, energy, money, healthZeroWeeks, happinessZeroWeeks, homeless,
        promotionReady, hasOutlook, healthDrift, happinessDrift, weeksLived, dismissedTips]);

    const dismissTip = (tipType: string) => {
        // A countdown to death cannot be closed (PLAY-1).
        if (LETHAL_TIPS.has(tipType as ContextualTipType)) return;
        const next = { ...(dismissalCache?.[lifeKey] ?? dismissedTips), [tipType]: weeksLived };
        dismissalCache = { ...(dismissalCache ?? {}), [lifeKey]: next };
        setDismissedTips(next);
        void safeAsyncStorage.setItem(TIP_DISMISSALS_KEY, dismissalCache);
    };

    return { activeTip: pick?.type ?? null, tipDetail: pick?.detail, dismissTip };
}

const styles = StyleSheet.create({
    // 44pt target (ONB-17). The bare 14pt icon plus a 10pt hitSlop was 34pt,
    // so a miss landed on the tip body and navigated away instead.
    dismissButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tipContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: uiPalette.surface,
        borderRadius: 12,
        padding: responsiveSpacing.sm,
        marginBottom: responsiveSpacing.sm,
    },
    // Full rim, all four sides (Hard Rule #7): the one tip that is a countdown.
    tipContainerLethal: {
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.6)',
    },
    tipTextLethal: {
        color: uiPalette.paper,
        fontWeight: '600',
    },
    tipBody: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 44,
    },
    tipIcon: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    tipText: {
        flex: 1,
        fontSize: fontScale(12),
        color: uiPalette.secondary,
        lineHeight: fontScale(16),
    },
});
