import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, StyleSheet, ScrollView, Pressable } from 'react-native';
import { X, Car, AlertCircle } from 'lucide-react-native';
import { GameState } from '@/contexts/game/types';
import { quoteVehiclePurchase } from '@/contexts/game/actions/VehicleActions';
import { AutoDownTier, AutoTerm, AUTO_DOWN_FRACTIONS } from '@/lib/vehicles/auto';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Template {
  id: string;
  name: string;
  price: number;
  description?: string;
}

interface Props {
  visible: boolean;
  template: Template | null;
  gameState: GameState;
  weeklyIncome: number;
  darkMode: boolean;
  onClose: () => void;
  onConfirm: (tier: AutoDownTier, term: AutoTerm) => void;
}

const TIER_LABEL: Record<AutoDownTier, string> = {
  low: '10% down',
  standard: '20% down',
  high: '50% down',
  cash: 'Pay cash',
};

const TERM_LABEL: Record<AutoTerm, string> = {
  '3y': '3-year',
  '5y': '5-year',
  '7y': '7-year',
};

export default function BuyVehicleModal({ visible, template, gameState, weeklyIncome, darkMode, onClose, onConfirm }: Props) {
  const theme = getThemeColors(darkMode);
  const [tier, setTier] = useState<AutoDownTier>('standard');
  const [term, setTerm] = useState<AutoTerm>('5y');

  useEffect(() => {
    if (visible) {
      setTier('standard');
      setTerm('5y');
    }
  }, [visible]);

  const quote = useMemo(
    () => (template ? quoteVehiclePurchase(gameState, template.id, tier, term, weeklyIncome) : null),
    [gameState, template, tier, term, weeklyIncome]
  );

  if (!template) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable /* press-exempt: backdrop dismiss */
          style={styles.backdropTouch}
          onPress={onClose}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <View style={[styles.iconBubble, { backgroundColor: accent.info }]}>
              <Car size={scale(20)} color="white" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.text }]}>{template.name}</Text>
              <Text style={[styles.subtitle, { color: theme.textMuted }]}>{formatMoney(template.price)}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
            {template.description && (
              <Text style={[styles.body, { color: theme.textSecondary }]}>{template.description}</Text>
            )}

            <View>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Down payment</Text>
              <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Down payment">
                {(Object.keys(AUTO_DOWN_FRACTIONS) as AutoDownTier[]).map((t) => (
                  <Pressable accessibilityRole="radio"
                    accessibilityState={{ checked: tier === t }}
                    accessibilityLabel={`Down payment, ${TIER_LABEL[t]}`}
                    key={t}
                    onPress={() => setTier(t)}
                    style={({ pressed }) => [
                      styles.chip,
                      { borderColor: tier === t ? accent.tintBorder : theme.border, backgroundColor: tier === t ? accent.tint : theme.surfaceElevated },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: tier === t ? accent.brandText : theme.text }]}>{TIER_LABEL[t]}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {tier !== 'cash' && (
              <View>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Term</Text>
                <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Term">
                  {(['3y', '5y', '7y'] as AutoTerm[]).map((tt) => (
                    <Pressable accessibilityRole="radio"
                      accessibilityState={{ checked: term === tt }}
                      accessibilityLabel={`Term, ${TERM_LABEL[tt]}`}
                      key={tt}
                      onPress={() => setTerm(tt)}
                      style={({ pressed }) => [
                        styles.chip,
                        { borderColor: term === tt ? accent.tintBorder : theme.border, backgroundColor: term === tt ? accent.tint : theme.surfaceElevated },
                        pressed && { opacity: PRESSED_OPACITY },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: term === tt ? accent.brandText : theme.text }]}>{TERM_LABEL[tt]}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {quote && quote.rejected && (
              <View style={[styles.errorRow, { backgroundColor: withAlpha(colors.palette.danger, 0.1) }]}>
                <AlertCircle size={scale(14)} color={accent.danger} />
                <Text style={[styles.errorText, { color: accent.dangerText }]}>{quote.reason}</Text>
              </View>
            )}

            {quote && !quote.rejected && (
              <View style={[styles.quoteCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Row theme={theme} label="Down payment" value={formatMoney(quote.downPaymentUSD ?? 0)} highlight />
                {(quote.loanPrincipal ?? 0) > 0 && (
                  <>
                    <Row theme={theme} label="Financed" value={formatMoney(quote.loanPrincipal ?? 0)} />
                    <Row theme={theme} label="APR" value={`${((quote.offeredAPR ?? 0) * 100).toFixed(2)}%`} />
                    <Row theme={theme} label="Weekly payment" value={formatMoney(quote.weeklyPayment ?? 0)} />
                    <Row theme={theme} label="Total cost over term" value={formatMoney(quote.totalCost ?? 0)} />
                  </>
                )}
              </View>
            )}
          </ScrollView>

          <Pressable accessibilityRole="button"
            disabled={!quote || quote.rejected}
            onPress={() => onConfirm(tier, term)}
            style={({ pressed }) => [styles.confirm, { backgroundColor: quote && !quote.rejected ? accent.fill : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Text style={styles.confirmText}>
              {tier === 'cash' ? 'Buy with Cash' : 'Sign Auto Loan'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Row({
  theme,
  label,
  value,
  highlight,
}: {
  theme: ReturnType<typeof getThemeColors>;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text
        style={[
          styles.rowValue,
          { color: highlight ? theme.text : theme.textSecondary, fontWeight: highlight ? '800' : '600' },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    padding: responsiveSpacing.lg,
  },
  backdropTouch: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.md,
    maxHeight: '90%',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  iconBubble: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  subtitle: { fontSize: responsiveFontSize.sm, marginTop: 2 },
  body: { fontSize: responsiveFontSize.sm },
  fieldLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600', marginBottom: responsiveSpacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  chip: {
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  chipText: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
  },
  errorText: { flex: 1, fontSize: responsiveFontSize.sm, fontWeight: '600' },
  quoteCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    gap: 4,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowLabel: { fontSize: responsiveFontSize.sm },
  rowValue: { fontSize: responsiveFontSize.sm },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  confirmText: { color: 'white', fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
});
