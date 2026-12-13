import AmountSlider from '@/components/ui/AmountSlider';
import { parseAmount } from '@/utils/parseAmount';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X } from 'lucide-react-native';
import { BankAccount, Crypto } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  cryptos: Crypto[];
  accounts: BankAccount[];
  cashAvailable?: number;
  darkMode: boolean;
  onClose: () => void;
  onSubmit: (input: {
    cryptoId: string;
    amount: number;
    fromAccountId: string;
    cadence: 'weekly' | 'monthly';
  }) => void;
}

export default function DCAModal({ visible, cryptos, accounts, cashAvailable, darkMode, onClose, onSubmit }: Props) {
  const theme = getThemeColors(darkMode);
  const [cryptoId, setCryptoId] = useState<string>(cryptos[0]?.id ?? '');
  const [amountText, setAmountText] = useState('');
  const [cadence, setCadence] = useState<'weekly' | 'monthly'>('weekly');
  // Memoized so it isn't a new array reference every render - otherwise it (and
  // its use in the reset effect below) re-fired the effect on every keystroke,
  // wiping the amount field and leaving the Schedule button permanently disabled.
  const checkingAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'checking'),
    [accounts]
  );
  const [accountId, setAccountId] = useState<string>(checkingAccounts[0]?.id ?? '');

  // Reset the form only when the modal opens (deriving defaults from the latest
  // props at that moment), never on every render while it's open.
  useEffect(() => {
    if (!visible) return;
    setCryptoId(cryptos[0]?.id ?? '');
    setAmountText('');
    setCadence('weekly');
    setAccountId(checkingAccounts[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const amount = parseAmount(amountText) ?? 0;
  const canSubmit = cryptos.some(c => c.id === cryptoId) && amount > 0 && checkingAccounts.some(a => a.id === accountId);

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
      testID="dca-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Recurring buy</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Invest a fixed cash amount on each due week. If cash is insufficient, that buy is skipped and retried on the next scheduled date.
          </Text>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Coin</Text>
            <View style={styles.chipRow}>
              {cryptos.map((c) => (
                <Chip
                  key={c.id}
                  label={c.symbol}
                  active={cryptoId === c.id}
                  theme={theme}
                  onPress={() => setCryptoId(c.id)}
                />
              ))}
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Amount per buy (USD)</Text>
            <View style={[styles.fieldRow, { borderColor: theme.border }]}>
              <AmountSlider value={amountText} onChangeText={setAmountText} accessibilityLabel="Recurring buy amount in dollars" initialRange={Math.max(cashAvailable ?? 1000, 1000)} darkMode={darkMode} />
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Cadence</Text>
            <View style={styles.chipRow}>
              <Chip label="Weekly" active={cadence === 'weekly'} theme={theme} onPress={() => setCadence('weekly')} />
              <Chip label="Every 4 weeks" active={cadence === 'monthly'} theme={theme} onPress={() => setCadence('monthly')} />
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>From account</Text>
            <View style={styles.chipRow}>
              {checkingAccounts.length === 0 ? (
                <Text style={[styles.warning, { color: accent.dangerText }]}>
                  Open a checking account first.
                </Text>
              ) : (
                checkingAccounts.map((a) => (
                  <Chip
                    key={a.id}
                    label={`${a.name} ($${Math.round(a.id === 'checking-default' && cashAvailable !== undefined ? cashAvailable : a.balance).toLocaleString('en-US')})`}
                    active={accountId === a.id}
                    theme={theme}
                    onPress={() => setAccountId(a.id)}
                  />
                ))
              )}
            </View>
          </View>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            First buy in {cadence === 'weekly' ? '1 week' : '4 weeks'}. {amount > 0 ? `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} per buy.` : 'Enter the amount for each purchase.'}
          </Text>
          {amountText.trim() !== '' && parseAmount(amountText) === null && <Text accessibilityRole="alert" style={[styles.warning, { color: accent.dangerText }]}>Enter a complete amount, such as 1,000.50.</Text>}
        </ScrollView>

        {amount > 0 && <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          ${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cadence === 'weekly' ? 'every week' : 'every 4 weeks'}
        </Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Schedule recurring buy"
          accessibilityState={{ disabled: !canSubmit }}
          disabled={!canSubmit}
          onPress={() => { if (canSubmit) onSubmit({ cryptoId, amount, fromAccountId: accountId, cadence }); }}
          style={({ pressed }) => [styles.confirm, { backgroundColor: canSubmit ? accent.info : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Text style={styles.confirmText}>Schedule</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

function Chip({
  label,
  active,
  theme,
  onPress,
}: {
  label: string;
  active: boolean;
  theme: ReturnType<typeof getThemeColors>;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: active ? accent.info : theme.border,
          backgroundColor: active ? accent.info : theme.surfaceElevated,
        },
        pressed && { opacity: PRESSED_OPACITY },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? 'white' : theme.text }]}>{label}</Text>
    </Pressable>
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
    flexShrink: 1, fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  subtitle: { fontSize: responsiveFontSize.sm },
  fieldLabel: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    marginBottom: responsiveSpacing.xs,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    paddingHorizontal: responsiveSpacing.md,
    gap: responsiveSpacing.xs,
  },
  currency: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  input: {
    flex: 1,
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
    paddingVertical: responsiveSpacing.md,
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
  chipText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  warning: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  confirmText: { color: 'white', fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
});
