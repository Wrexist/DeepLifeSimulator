import AmountSlider, { plainAmountText } from '@/components/ui/AmountSlider';
import { getThemeColors, accent, typography } from '@/lib/config/theme';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X } from 'lucide-react-native';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, touchTargets } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';

import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { parseAmount } from '@/utils/parseAmount';
import { PRESSED_OPACITY } from '@/lib/config/motion';


interface Props {
  visible: boolean;
  title: string;
  /** Helper text shown under the title, e.g. "From: Checking · Available $1,200". */
  subtitle?: string;
  /** Confirm button label. Default "Confirm". */
  confirmLabel?: string;
  /** Hard cap on the entered amount (e.g. account balance). Submit is disabled above this. */
  maxAmount?: number;
  /** Suggestions shown as quick chips. */
  presets?: number[];
  /** Allow confirming 0 (e.g. "enter 0 to clear a budget cap"). Default false. */
  allowZero?: boolean;
  /**
   * Unit the amount is denominated in. 'usd' (default) renders $-prefixed
   * presets and the full available Max; 'btc' renders ₿ amounts with decimals kept -
   * flooring a sub-1 BTC Max to 0 made the chip a no-op.
   */
  currency?: 'usd' | 'btc';
  darkMode: boolean;
  onConfirm: (amount: number) => void;
  onClose: () => void;
}

/**
 * The amount as the confirm button and the max line show it. Cash is whole
 * dollars or exactly two decimals: `maximumFractionDigits: 20` turned 50% of
 * $4,635 into "Deposit $2,317.5" (PLAY-9). BTC keeps its full precision.
 */
export function formatModalAmount(n: number, currency: 'usd' | 'btc' = 'usd'): string {
  if (currency === 'btc') return `₿${n.toLocaleString('en-US', { maximumFractionDigits: 20 })}`;
  const fractional = Math.round(n * 100) % 100 !== 0;
  const digits = fractional ? 2 : 0;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export default function AmountInputModal({
  visible,
  title,
  subtitle,
  confirmLabel = 'Confirm',
  maxAmount,
  presets,
  allowZero = false,
  currency = 'usd',
  darkMode,
  onConfirm,
  onClose,
}: Props) {
  const isBtc = currency === 'btc';
  const unitPrefix = isBtc ? '₿' : '$';
  const formatAmount = (n: number) => formatModalAmount(n, isBtc ? 'btc' : 'usd');
  const theme = getThemeColors(darkMode);
  const [text, setText] = useState('');

  useEffect(() => {
    if (visible) setText('');
  }, [visible]);

  // Caller-tuned quick amounts (APP-6): 26 call sites passed these - a goal's
  // weekly/fortnightly/monthly saving, BTC chips - and none was ever rendered.
  // Only finite, positive, affordable ones are offered.
  const presetChips = (presets ?? []).filter(
    (p, i, all) => Number.isFinite(p) && p > 0 && (maxAmount == null || p <= maxAmount) && all.indexOf(p) === i,
  );

  const amount = parseAmount(text);
  const valid = amount !== null && (allowZero ? amount >= 0 : amount > 0) && (maxAmount == null || amount <= maxAmount);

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
      testID="amount-input-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>
        {subtitle && <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text>}

        <View style={[styles.inputWrap, { borderColor: valid || text === '' ? theme.border : accent.danger, backgroundColor: theme.surfaceElevated }]}>
          <AmountSlider value={text} onChangeText={setText} accessibilityLabel={`${title} amount in ${isBtc ? 'bitcoin' : 'dollars'}`} maxAmount={maxAmount} unit={unitPrefix} precision={isBtc ? 8 : 2} darkMode={darkMode} />
        </View>

        {presetChips.length > 0 && (
          <View style={styles.presets}>
            {presetChips.map((p) => {
              const label = formatAmount(isBtc ? p : Math.round(p * 100) / 100);
              return (
                <Pressable
                  key={p}
                  onPress={() => setText(plainAmountText(isBtc ? p : Math.round(p * 100) / 100))}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${label}`}
                  style={({ pressed }) => [styles.preset, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}
                >
                  <Text style={[styles.presetText, { color: theme.text }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {text.trim() !== '' && amount === null && (
          <Text accessibilityRole="alert" style={styles.error}>Enter a valid amount, such as 1,000.50.</Text>
        )}
        {maxAmount != null && amount !== null && amount > maxAmount && (
          <Text accessibilityRole="alert" style={styles.error}>Exceeds available {formatAmount(maxAmount)}</Text>
        )}

        <Pressable
          disabled={!valid}
          accessibilityRole="button"
          accessibilityLabel={valid ? `${confirmLabel} ${formatAmount(amount!)}` : confirmLabel}
          accessibilityState={{ disabled: !valid }}
          onPress={() => { if (valid && amount !== null) onConfirm(amount); }}
          style={({ pressed }) => [styles.confirmWrap, valid && getPlatformShadows(5, 0.3, 2, 8), pressed && { opacity: PRESSED_OPACITY }]}
        >
          <View style={[styles.confirm, { backgroundColor: valid ? accent.fill : theme.surfaceElevated }]}>
            <Text style={[styles.confirmText, !valid && { color: theme.textMuted }]}>{valid && amount !== null ? `${confirmLabel} ${formatAmount(amount)}` : confirmLabel}</Text>
          </View>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Panel layout (Stage 2 S2D): the Sheet owns fill, border, radius and shadow.
  sheetFrame: {},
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
  subtitle: {
    fontSize: responsiveFontSize.sm,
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
    fontSize: responsiveFontSize['2xl'],
    fontWeight: typography.weight.bold,
    paddingVertical: responsiveSpacing.md,
    paddingLeft: responsiveSpacing.xs,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.xs,
  },
  preset: {
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  presetText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
  },
  error: {
    fontSize: responsiveFontSize.sm,
    color: accent.dangerText,
  },
  confirmWrap: {
    borderRadius: responsiveBorderRadius.full,
  },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTargets.minimum,
  },
  confirmText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
});
