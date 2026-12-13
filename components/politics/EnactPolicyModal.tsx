/**
 * EnactPolicyModal - pick + enact a policy from the available catalog.
 *
 * R7 Phase 3-C: replaces the "use the legacy career flow" stub note in the
 * PoliticalApp Policies tab. Now there's an in-app surface to enact policies
 * directly. The `enactPolicy` action in PoliticalActions already exists -
 * this modal just adds the UI that drives it.
 *
 * Filters:
 *   - `getAvailablePolicies(careerLevel)` for level gating.
 *   - Excludes already-enacted policies.
 *   - Disables the Enact button when the player can't afford the
 *     implementation cost (kept visible so the player knows what to save for).
 *
 * Each row shows: name, type tag, approval-impact arrow, cost, short
 * description. Tapping expands the row to show the full description + the
 * Enact button.
 */
import React, { useMemo, useState } from 'react';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, TrendingUp, TrendingDown, Minus } from 'lucide-react-native';
import {
  responsiveFontSize,
  responsiveSpacing,
  responsiveBorderRadius,
  scale,
} from '@/utils/scaling';
import { getThemeColors, accent, radius, typography } from '@/lib/config/theme';
import { getAvailablePolicies } from '@/lib/politics/policies';
import type { Policy } from '@/lib/politics/policies';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  darkMode: boolean;
  careerLevel: number;
  enactedIds: string[];
  cash: number;
  onClose: () => void;
  onEnact: (policyId: string) => void;
}

export default function EnactPolicyModal({
  visible,
  darkMode,
  careerLevel,
  enactedIds,
  cash,
  onClose,
  onEnact,
}: Props) {
  const theme = getThemeColors(darkMode);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const available = useMemo<Policy[]>(() => {
    const enactedSet = new Set(enactedIds);
    return getAvailablePolicies(careerLevel).filter((p) => !enactedSet.has(p.id));
  }, [careerLevel, enactedIds]);

  return (
    // A Sheet (Stage 2 S2D) owns scrim, surface, keyboard avoidance and
    // motion. Back, the X and a tap outside close, as before.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="center"
      hideCloseButton
      scrollable={false}
      flush
      containerStyle={styles.sheetFrame}
      testID="enact-policy-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>Enact a policy</Text>
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              Office level: {careerLevel} · Cash: {formatMoney(cash)}
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        {available.length === 0 ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>
            {careerLevel === 0
              ? 'You need to run for office before you can enact policies.'
              : 'No new policies available at your current office level.'}
          </Text>
        ) : (
          <ScrollView
            style={styles.list}
            contentContainerStyle={{ gap: responsiveSpacing.sm }}
            showsVerticalScrollIndicator={false}
          >
            {available.map((policy) => {
              const expanded = expandedId === policy.id;
              const affordable = cash >= policy.implementationCost;
              return (
                <PolicyRow
                  key={policy.id}
                  policy={policy}
                  expanded={expanded}
                  affordable={affordable}
                  darkMode={darkMode}
                  onToggle={() => setExpandedId(expanded ? null : policy.id)}
                  onEnact={() => {
                    onEnact(policy.id);
                    setExpandedId(null);
                  }}
                />
              );
            })}
          </ScrollView>
        )}
      </View>
    </Sheet>
  );
}

function PolicyRow({
  policy, expanded, affordable, darkMode, onToggle, onEnact,
}: {
  policy: Policy;
  expanded: boolean;
  affordable: boolean;
  darkMode: boolean;
  onToggle: () => void;
  onEnact: () => void;
}) {
  const theme = getThemeColors(darkMode);
  const approvalColor =
    policy.approvalImpact > 0
      ? accent.success
      : policy.approvalImpact < 0
      ? accent.danger
      : theme.textMuted;
  const ApprovalIcon =
    policy.approvalImpact > 0 ? TrendingUp : policy.approvalImpact < 0 ? TrendingDown : Minus;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: expanded ? accent.info : theme.border,
        },
      ]}
    >
      <Pressable accessibilityRole="button" onPress={onToggle} style={({ pressed }) => [styles.rowHeader, pressed && { opacity: PRESSED_OPACITY }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.policyName, { color: theme.text }]} numberOfLines={1}>
            {policy.name}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.tag, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.tagText, { color: theme.textSecondary }]}>{policy.type}</Text>
            </View>
            <View style={styles.approvalRow}>
              <ApprovalIcon size={scale(12)} color={approvalColor} />
              <Text style={[styles.approvalText, { color: approvalColor }]}>
                {policy.approvalImpact > 0 ? '+' : ''}
                {policy.approvalImpact}
              </Text>
            </View>
            <Text style={[styles.costText, { color: affordable ? theme.text : accent.danger }]}>
              {formatMoney(policy.implementationCost)}
            </Text>
          </View>
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.detail}>
          <Text style={[styles.desc, { color: theme.textSecondary }]}>{policy.description}</Text>

          {/* Effect summary - only show effects that are non-zero. */}
          <View style={styles.effectsBlock}>
            {policy.effects.money ? (
              // Paid ONCE at enactment (enactPolicy), not weekly - label honestly.
              <Effect label="One-time cash" value={`${policy.effects.money > 0 ? '+' : ''}${formatMoney(policy.effects.money)}`} theme={theme} />
            ) : null}
            {policy.effects.happiness ? (
              <Effect label="Happiness" value={`${policy.effects.happiness > 0 ? '+' : ''}${policy.effects.happiness}`} theme={theme} />
            ) : null}
            {policy.effects.health ? (
              <Effect label="Health" value={`${policy.effects.health > 0 ? '+' : ''}${policy.effects.health}`} theme={theme} />
            ) : null}
            {policy.effects.reputation ? (
              <Effect label="Reputation" value={`${policy.effects.reputation > 0 ? '+' : ''}${policy.effects.reputation}`} theme={theme} />
            ) : null}
          </View>

          <Pressable accessibilityRole="button"
            disabled={!affordable}
            onPress={onEnact}
            style={({ pressed }) => [
              styles.enactBtn,
              { backgroundColor: affordable ? accent.info : theme.border },
              pressed && { opacity: PRESSED_OPACITY },
            ]}
          >
            <Text style={styles.enactText}>
              {affordable ? 'Enact policy' : `Need ${formatMoney(policy.implementationCost)}`}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Effect({ label, value, theme }: { label: string; value: string; theme: any }) {
  return (
    <View style={styles.effectRow}>
      <Text style={[styles.effectLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.effectValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Panel layout (Stage 2 S2D): the Sheet owns fill, border, radius and shadow.
  sheetFrame: { maxHeight: '80%' },
  sheet: {
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.md,
    flexShrink: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
  },
  subtitle: {
    fontSize: responsiveFontSize.sm,
    marginTop: 2,
  },
  empty: {
    fontSize: responsiveFontSize.sm,
    paddingVertical: responsiveSpacing.md,
  },
  list: {
    // Was `maxHeight: '90%'`. A cap on the LIST is the same defect as the fixed
    // `scale(360)` caps the banking sheets shipped: it cannot give space back,
    // so with the header and the sheet's own padding the column still exceeded
    // the 80% sheet and the overflow - including the bottom policy's Enact
    // button - landed outside it, unscrollable. The bound belongs on the sheet;
    // the list shrinks within it. See __tests__/render/modalListsShrink.test.ts.
    flexShrink: 1,
  },
  row: {
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },
  policyName: {
    fontSize: responsiveFontSize.md,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tagText: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  approvalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  approvalText: {
    fontSize: responsiveFontSize.xs,
    fontWeight: typography.weight.bold,
  },
  costText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: typography.weight.bold,
    marginLeft: 'auto',
  },
  detail: {
    paddingHorizontal: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },
  desc: {
    fontSize: responsiveFontSize.sm,
    lineHeight: responsiveFontSize.sm * 1.4,
  },
  effectsBlock: {
    gap: 4,
  },
  effectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  effectLabel: {
    fontSize: responsiveFontSize.xs,
  },
  effectValue: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
  },
  enactBtn: {
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.md,
    alignItems: 'center',
    marginTop: 4,
  },
  enactText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
});
