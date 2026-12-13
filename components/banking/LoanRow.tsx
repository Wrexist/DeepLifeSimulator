import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { CreditCard, ChevronRight, AlertTriangle } from 'lucide-react-native';
import { Loan } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';
import { getGlassCard, getGlassIconContainer } from '@/utils/glassmorphismStyles';

import { formatMoney } from '@/utils/moneyFormatting';

interface Props {
  loan: Loan;
  darkMode: boolean;
  onPress?: () => void;
}

function loanTypeLabel(type: Loan['type']): string {
  switch (type) {
    case 'personal':
      return 'Personal Loan';
    case 'auto':
      return 'Auto Loan';
    case 'business':
      return 'Business Loan';
    case 'mortgage':
      return 'Mortgage';
  }
}

export default function LoanRow({ loan, darkMode, onPress }: Props) {
  const theme = getThemeColors(darkMode);
  const progress = loan.principal > 0 ? 1 - loan.remaining / loan.principal : 0;
  const fillPct = Math.max(0, Math.min(1, progress));
  const hasMissed = (loan.latePayments ?? 0) > 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: responsiveBorderRadius.xl }, pressed && { opacity: onPress ? 0.7 : 1 }]}
    >
      <View style={styles.headerRow}>
        <View style={[getGlassIconContainer(darkMode, 36), { backgroundColor: withAlpha(colors.palette.info, 0.15), borderWidth: 1, borderColor: withAlpha(colors.palette.info, 0.3) }]}>
          <CreditCard size={scale(18)} color={accent.info} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {loan.name || loanTypeLabel(loan.type)}
          </Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            {loanTypeLabel(loan.type)} · {(loan.rateAPR * 100).toFixed(2)}% APR
          </Text>
        </View>
        <View style={styles.tail}>
          <Text style={[styles.remaining, { color: theme.text }]}>{formatMoney(loan.remaining)}</Text>
          <Text style={[styles.tailSub, { color: theme.textMuted }]}>remaining</Text>
        </View>
        {onPress && <ChevronRight size={scale(16)} color={theme.textMuted} />}
      </View>

      <View style={[styles.track, { backgroundColor: theme.surfaceElevated }]}>
        <View style={[styles.fill, { width: `${fillPct * 100}%`, backgroundColor: accent.info }]} />
      </View>

      <View style={styles.footRow}>
        <Text style={[styles.foot, { color: theme.textMuted }]}>
          {Math.round(fillPct * 100)}% paid · {loan.weeksRemaining}w left
        </Text>
        <Text style={[styles.foot, { color: theme.textMuted }]}>{formatMoney(loan.weeklyPayment)}/wk</Text>
      </View>

      {hasMissed && (
        <View style={styles.warningRow}>
          <AlertTriangle size={scale(12)} color={accent.danger} />
          <Text style={styles.warningText}>
            {loan.latePayments} late {loan.latePayments === 1 ? 'payment' : 'payments'} on file
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  body: {
    flex: 1,
  },
  name: {
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
  sub: {
    fontSize: responsiveFontSize.sm,
    marginTop: 2,
  },
  tail: {
    alignItems: 'flex-end',
  },
  remaining: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  tailSub: {
    fontSize: responsiveFontSize.xs,
  },
  track: {
    height: scale(6),
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: responsiveBorderRadius.full,
  },
  footRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  foot: {
    fontSize: responsiveFontSize.xs,
    fontVariant: ['tabular-nums'],
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  warningText: {
    fontSize: responsiveFontSize.xs,
    color: accent.dangerText,
    fontWeight: '600',
  },
});
