import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { DollarSign, Plus, Send, Bitcoin } from 'lucide-react-native';
import { PACPoolState } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { getThemeColors, accent, typography } from '@/lib/config/theme';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { MIN_TOUCH_TARGET } from '@/utils/touchTargets';

interface Props {
  pac: PACPoolState;
  darkMode: boolean;
  onRaiseClean?: () => void;
  onRaiseDirty?: () => void;
  onSpend?: () => void;
}

export default function PACCard({ pac, darkMode, onRaiseClean, onRaiseDirty, onSpend }: Props) {
  const theme = getThemeColors(darkMode);
  const total = (pac.cleanUSD ?? 0) + (pac.dirtyUSD ?? 0);
  const dirtyFraction = total > 0 ? (pac.dirtyUSD ?? 0) / total : 0;

  return (
    <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBubble, { backgroundColor: accent.info }]}>
          <DollarSign size={scale(16)} color="white" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: theme.textMuted }]}>PAC pool</Text>
          <Text style={[styles.total, { color: theme.text }]}>{formatMoney(total)}</Text>
        </View>
      </View>

      <View style={styles.splitRow}>
        <View style={styles.splitCell}>
          <Text style={[styles.splitLabel, { color: theme.textMuted }]}>Clean</Text>
          <Text style={[styles.splitValue, { color: accent.success }]}>{formatMoney(pac.cleanUSD ?? 0)}</Text>
        </View>
        <View style={styles.splitCell}>
          <Text style={[styles.splitLabel, { color: theme.textMuted }]}>Dirty</Text>
          <Text style={[styles.splitValue, { color: accent.warning }]}>{formatMoney(pac.dirtyUSD ?? 0)}</Text>
        </View>
      </View>

      {dirtyFraction > 0 && (
        <View style={[styles.track, { backgroundColor: theme.border }]}>
          <View style={[styles.fill, { width: `${(1 - dirtyFraction) * 100}%`, backgroundColor: accent.success }]} />
        </View>
      )}

      {(pac.lifetimeDirtyUSD ?? 0) > 0 && (
        <Text style={[styles.lifetimeText, { color: theme.textMuted }]}>
          Lifetime dirty funneled: {formatMoney(pac.lifetimeDirtyUSD ?? 0)} (raises scandal risk forever)
        </Text>
      )}

      <View style={styles.actionsRow}>
        {onRaiseClean && (
          <Pressable accessibilityRole="button" onPress={onRaiseClean} style={({ pressed }) => [styles.btn, pressed && { opacity: PRESSED_OPACITY }]}>
            <Plus size={scale(14)} color={accent.brand} />
            <Text style={styles.btnText}>Raise clean</Text>
          </Pressable>
        )}
        {onRaiseDirty && (
          <Pressable accessibilityRole="button" onPress={onRaiseDirty} style={({ pressed }) => [styles.btn, pressed && { opacity: PRESSED_OPACITY }]}>
            <Bitcoin size={scale(14)} color={accent.brand} />
            <Text style={styles.btnText}>Funnel BTC</Text>
          </Pressable>
        )}
        {onSpend && total > 0 && (
          <Pressable accessibilityRole="button" onPress={onSpend} style={({ pressed }) => [styles.btn, pressed && { opacity: PRESSED_OPACITY }]}>
            <Send size={scale(14)} color={accent.brand} />
            <Text style={styles.btnText}>Spend</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  iconBubble: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(18),
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  total: { fontSize: responsiveFontSize['2xl'], fontWeight: typography.weight.bold },
  splitRow: { flexDirection: 'row', gap: responsiveSpacing.md },
  splitCell: { flex: 1 },
  splitLabel: { fontSize: responsiveFontSize.xs },
  splitValue: { fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
  track: {
    height: scale(4),
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: responsiveBorderRadius.full },
  lifetimeText: { fontSize: responsiveFontSize.xs, fontStyle: 'italic' },
  actionsRow: { flexDirection: 'row', gap: responsiveSpacing.xs, flexWrap: 'wrap' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    // A11Y-5: white on success/warning/info fills was 2.2-3.7:1 and the
    // buttons were ~22 pt tall. Tonal button (accent.tint + brandText, 5.5:1)
    // at the 44 pt minimum.
    minHeight: MIN_TOUCH_TARGET,
    backgroundColor: accent.tint,
    borderWidth: 1,
    borderColor: accent.tintBorder,
  },
  btnText: { color: accent.brandText, fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
});
