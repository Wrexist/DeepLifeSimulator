import AmountSlider from '@/components/ui/AmountSlider';
import { parseAmount } from '@/utils/parseAmount';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, AlertCircle } from 'lucide-react-native';
import { GameState, Loan } from '@/contexts/game/types';
import { getLoanQuote } from '@/contexts/game/actions/LoanActions';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  gameState: GameState;
  /** Weekly take-home income (career + passive + partner). Caller computes this. */
  weeklyIncome: number;
  darkMode: boolean;
  onAccept: (spec: { principal: number; termWeeks: number; type: Loan['type']; name: string; depositAccountId: string }) => void;
  onClose: () => void;
}

// Mortgage and auto rates are only sold with the property or vehicle they
// secure (D7) - see STANDALONE_LOAN_TYPES. Financing lives in those apps.
const LOAN_TYPES: { type: Loan['type']; label: string }[] = [
  { type: 'personal', label: 'Personal' },
  { type: 'business', label: 'Business' },
];

const TERM_OPTIONS = [
  { weeks: 26, label: '6 mo' },
  { weeks: 52, label: '1 yr' },
  { weeks: 104, label: '2 yr' },
  { weeks: 260, label: '5 yr' },
];

export default function LoanQuoteModal({ visible, gameState, weeklyIncome, darkMode, onAccept, onClose }: Props) {
  const theme = getThemeColors(darkMode);
  const [type, setType] = useState<Loan['type']>('personal');
  const [termWeeks, setTermWeeks] = useState<number>(52);
  const [principalText, setPrincipalText] = useState('');

  useEffect(() => {
    if (!visible) {
      setType('personal');
      setTermWeeks(52);
      setPrincipalText('');
    }
  }, [visible]);

  const parsedPrincipal = parseAmount(principalText);
  const principal = parsedPrincipal ?? 0;
  const checking = useMemo(
    () => gameState.banking?.accounts.find((a) => a.type === 'checking'),
    [gameState.banking]
  );

  const quote = useMemo(() => {
    if (principal <= 0) return null;
    return getLoanQuote(gameState, { principal, termWeeks, type, weeklyIncome });
  }, [gameState, principal, termWeeks, type, weeklyIncome]);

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
      testID="loan-quote-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Apply for a Loan</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Type</Text>
            <View style={styles.chipRow}>
              {LOAN_TYPES.map((t) => (
                <Pressable
                  key={t.type}
                  accessibilityRole="radio"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: type === t.type }}
                  onPress={() => setType(t.type)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      borderColor: type === t.type ? accent.info : theme.border,
                      backgroundColor: type === t.type ? accent.info : theme.surfaceElevated,
                    },
                    pressed && { opacity: PRESSED_OPACITY },
                  ]}
                >
                  <Text style={[styles.chipText, { color: type === t.type ? 'white' : theme.text }]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Term</Text>
            <View style={styles.chipRow}>
              {TERM_OPTIONS.map((t) => (
                <Pressable
                  key={t.weeks}
                  accessibilityRole="radio"
                  accessibilityLabel={`${t.weeks} week loan term`}
                  accessibilityState={{ selected: termWeeks === t.weeks }}
                  onPress={() => setTermWeeks(t.weeks)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      borderColor: termWeeks === t.weeks ? accent.info : theme.border,
                      backgroundColor: termWeeks === t.weeks ? accent.info : theme.surfaceElevated,
                    },
                    pressed && { opacity: PRESSED_OPACITY },
                  ]}
                >
                  <Text style={[styles.chipText, { color: termWeeks === t.weeks ? 'white' : theme.text }]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Principal</Text>
            <View style={[styles.inputWrap, { borderColor: theme.border }]}>
              <AmountSlider value={principalText} onChangeText={setPrincipalText} accessibilityLabel="Loan amount in dollars" initialRange={Math.max(weeklyIncome * 52, 10000)} darkMode={darkMode} />
            </View>
          </View>

          {principalText.trim() !== '' && parsedPrincipal === null && (
            <Text accessibilityRole="alert" style={styles.rejectedText}>Enter a valid amount, such as 1,000.50.</Text>
          )}
          {quote && quote.rejected && (
            <View style={styles.rejected}>
              <AlertCircle size={scale(14)} color={accent.danger} />
              <Text style={styles.rejectedText}>{quote.reason}</Text>
            </View>
          )}

          {quote && !quote.rejected && (
            <View style={[styles.quoteCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Text style={[styles.quoteTitle, { color: theme.text }]}>Offer</Text>
              <QuoteRow theme={theme} label="APR" value={`${(quote.offeredAPR! * 100).toFixed(2)}%`} />
              <QuoteRow theme={theme} label="Weekly payment" value={formatMoney(quote.weeklyPayment!)} />
              <QuoteRow theme={theme} label="Total repaid" value={formatMoney(quote.totalRepaid!)} />
              <QuoteRow
                theme={theme}
                label="Interest"
                value={formatMoney(quote.totalRepaid! - principal)}
              />
              {/* MP08: upfront + next-week deltas. The sheet quoted the APR
                  and the payment but not where the money lands or how heavy
                  the payment is against income. */}
              {checking && (
                <QuoteRow
                  theme={theme}
                  label="Checking after loan"
                  value={formatMoney((checking.id === 'checking-default' ? gameState.stats.money : checking.balance) + principal)}
                />
              )}
              {weeklyIncome > 0 && (
                <QuoteRow
                  theme={theme}
                  label="Share of weekly income"
                  value={`${Math.round((quote.weeklyPayment! / weeklyIncome) * 100)}%`}
                />
              )}
            </View>
          )}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Accept loan"
          accessibilityState={{ disabled: !quote || quote.rejected || !checking }}
          disabled={!quote || quote.rejected || !checking}
          onPress={() => {
            if (!quote || quote.rejected || !checking) return;
            onAccept({
              principal,
              termWeeks,
              type,
              name: `${LOAN_TYPES.find((t) => t.type === type)?.label} ${formatMoney(principal)}`,
              depositAccountId: checking.id,
            });
          }}
          style={({ pressed }) => [
            styles.confirm,
            { backgroundColor: quote && !quote.rejected && checking ? accent.info : theme.border },
            pressed && { opacity: PRESSED_OPACITY },
          ]}
        >
          <Text style={styles.confirmText}>Accept Loan</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

function QuoteRow({ theme, label, value }: { theme: ReturnType<typeof getThemeColors>; label: string; value: string }) {
  return (
    <View style={styles.quoteRow}>
      <Text style={[styles.quoteLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.quoteValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Panel layout (Stage 2 S2D): the Sheet owns fill, border, radius and shadow.
  sheetFrame: { maxHeight: '90%' },
  sheet: {
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.md,
    flexShrink: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
  },
  fieldLabel: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    marginBottom: responsiveSpacing.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.xs,
  },
  chip: {
    minHeight: scale(44),
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  chipText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    paddingHorizontal: responsiveSpacing.md,
  },
  currency: {
    fontSize: responsiveFontSize.xl,
    fontWeight: typography.weight.bold,
  },
  input: {
    flex: 1,
    fontSize: responsiveFontSize.xl,
    fontWeight: typography.weight.bold,
    paddingVertical: responsiveSpacing.md,
    paddingLeft: responsiveSpacing.xs,
  },
  rejected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    backgroundColor: withAlpha(colors.palette.danger, 0.1),
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
  },
  rejectedText: {
    flex: 1,
    fontSize: responsiveFontSize.sm,
    color: accent.dangerText,
    fontWeight: '600',
  },
  quoteCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    gap: responsiveSpacing.xs,
  },
  quoteTitle: {
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
    marginBottom: responsiveSpacing.xs,
  },
  quoteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  quoteLabel: {
    fontSize: responsiveFontSize.sm,
  },
  quoteValue: {
    fontSize: responsiveFontSize.sm,
    fontWeight: typography.weight.bold,
  },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  confirmText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
});
