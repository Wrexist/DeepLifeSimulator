import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale } from '@/utils/scaling';
import { uiPalette, colors as themeColors, withAlpha, duration, typography, elevationStyle } from '@/lib/config/theme';
/**
 * StatChangeIndicator Component
 * 
 * Shows floating "+5 Health" style animations when stats change.
 * Provides visual feedback to players about stat changes.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Platform, AccessibilityInfo, Animated, Text, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Z_INDEX } from '@/utils/zIndexConstants';

export interface StatChange {
    id: string;
    stat: 'health' | 'happiness' | 'energy' | 'money' | 'gems' | 'fitness';
    amount: number;
    timestamp: number;
}

interface StatChangeIndicatorProps {
    changes: StatChange[];
    onAnimationComplete?: (id: string) => void;
}

const STAT_COLORS: Record<string, { positive: string; negative: string }> = {
    health: { positive: themeColors.palette.success, negative: themeColors.palette.danger },
    happiness: { positive: themeColors.palette.warning, negative: themeColors.palette.danger },
    energy: { positive: themeColors.palette.info, negative: themeColors.palette.danger },
    money: { positive: themeColors.palette.success, negative: themeColors.palette.danger },
    gems: { positive: '#8B5CF6', negative: themeColors.palette.danger },
    fitness: { positive: '#06B6D4', negative: themeColors.palette.danger },
};

const STAT_LABELS: Record<string, string> = {
    health: 'Health',
    happiness: 'Happiness',
    energy: 'Energy',
    money: '$',
    gems: 'Gems',
    fitness: 'Fitness',
};

interface FloatingTextProps {
    change: StatChange;
    index: number;
    onComplete: (id: string) => void;
}

function FloatingText({ change, index, onComplete }: FloatingTextProps) {
    const reduced = useReducedMotion();
    const opacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.9)).current;

    useEffect(() => {
        // Stagger animations based on index
        const delay = index * 150;

        Animated.sequence([
            Animated.delay(delay),
            Animated.parallel([
                // Fade in
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: duration.fast,
                    useNativeDriver: true,
                }),
                // Pop in effect
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    friction: 7,
                    tension: 100,
                    useNativeDriver: true,
                }),
            ]),
            // Hold for a moment
            Animated.delay(800),
            // Fade out - and, unless reduced motion is on, float up as it goes.
            // Reduced motion keeps the fade but drops the upward drift.
            Animated.parallel([
                Animated.timing(opacity, {
                    toValue: 0,
                    duration: duration.reveal,
                    useNativeDriver: true,
                }),
                ...(reduced
                    ? []
                    : [
                          Animated.timing(translateY, {
                              toValue: -30,
                              duration: duration.reveal,
                              useNativeDriver: true,
                          }),
                      ]),
            ]),
        ]).start(() => {
            onComplete(change.id);
        });
    }, [change.id, index, onComplete, opacity, scaleAnim, translateY, reduced]);

    const isPositive = change.amount > 0;
    const colors = STAT_COLORS[change.stat] || STAT_COLORS.health;
    const color = isPositive ? colors.positive : colors.negative;
    const prefix = isPositive ? '+' : '';
    const label = change.stat === 'money' ? '$' : ` ${STAT_LABELS[change.stat]}`;

    const displayText = change.stat === 'money'
        ? `${prefix}${label}${Math.abs(change.amount)}`
        : `${prefix}${change.amount}${label}`;

    // The pills are the game's primary "something happened" channel and render
    // pointerEvents="none", so VoiceOver/TalkBack never reach them - announce
    // each one so screen-reader players get the same confirmation.
    useEffect(() => {
        const spoken = change.stat === 'money'
            ? `${isPositive ? 'Gained' : 'Lost'} $${Math.abs(change.amount)}`
            : `${isPositive ? 'Gained' : 'Lost'} ${Math.abs(change.amount)} ${STAT_LABELS[change.stat]}`;
        try {
            AccessibilityInfo.announceForAccessibility?.(spoken);
        } catch {
            // announcement is best-effort
        }
        // Deliberately keyed on the pill's identity only: the provider REWRITES
        // a pill's amount when a second change to the same stat lands within
        // 500ms, and re-announcing the combined total right after the first
        // announcement reads as two separate gains to a screen-reader player.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [change.id]);

    return (
        <Animated.View
            style={[
                styles.floatingContainer,
                {
                    opacity,
                    transform: [
                        { translateY },
                        { scale: scaleAnim },
                    ],
                    top: index * 28,
                },
            ]}
        >
            <View style={[styles.pill, { backgroundColor: color }]}>
                <Text style={styles.floatingText}>{displayText}</Text>
            </View>
        </Animated.View>
    );
}

export function StatChangeIndicator({ changes, onAnimationComplete }: StatChangeIndicatorProps) {
    const [visibleChanges, setVisibleChanges] = useState<StatChange[]>([]);

    useEffect(() => {
        // Add new changes to visible list
        const newChanges = changes.filter(
            c => !visibleChanges.find(v => v.id === c.id)
        );

        if (newChanges.length > 0) {
            setVisibleChanges(prev => [...prev, ...newChanges].slice(-5)); // Keep max 5
        }
    }, [changes, visibleChanges]);

    const handleComplete = (id: string) => {
        setVisibleChanges(prev => prev.filter(c => c.id !== id));
        onAnimationComplete?.(id);
    };

    if (visibleChanges.length === 0) return null;

    return (
        <View style={styles.container} pointerEvents="none">
            {visibleChanges.map((change, index) => (
                <FloatingText
                    key={change.id}
                    change={change}
                    index={index}
                    onComplete={handleComplete}
                />
            ))}
        </View>
    );
}

// NOTE: a second `useStatChangeTracker` used to live here - a dead duplicate
// with the same name as the real one in `@/contexts/StatChangeContext` but
// different semantics (threshold 1, cap 10, manual invocation). It had zero
// callers and existed only to send a future reader to the wrong hook. Deleted.

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: Z_INDEX.TOAST,
        pointerEvents: 'none',
    },
    floatingContainer: {
        position: 'absolute',
        alignSelf: 'center',
    },
    pill: {
        paddingHorizontal: layoutSpace.compact,
        paddingVertical: layoutSpace.xs,
        borderRadius: layoutRadius.lg,
        ...elevationStyle('e2'),
    },
    floatingText: {
        color: uiPalette.white,
        fontSize: fontScale(14),
        fontWeight: typography.weight.bold,
        textAlign: 'center',
        ...Platform.select({
          web: { textShadow: '0px 1px 2px rgba(0,0,0,0.3)' } as any,
          default: {
            textShadowColor: withAlpha(themeColors.palette.black, 0.3),
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 2,
          },
        }),
    },
});

export default StatChangeIndicator;
