import AmountSlider from '@/components/ui/AmountSlider';
import { parseAmount } from '@/utils/parseAmount';
import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X } from 'lucide-react-native';
import { BankAccount, BudgetCategory } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  accounts: BankAccount[];
  cashAvailable?: number;
  currentWeek: number;
  darkMode: boolean;
  onAdd: (rule: {
    label: string;
    category: BudgetCategory;
    amount: number;
    fromAccountId: string;
    cadence: 'weekly' | 'monthly';
    nextDueWeek: number;
    source: 'subscription' | 'utility' | 'manual';
  }) => void;
  onClose: () => void;
}

const CATEGORIES: { id: BudgetCategory; label: string }[] = [
  { id: 'housing', label: 'Housing' },
  { id: 'food', label: 'Food' },
  { id: 'transport', label: 'Transport' },
  { id: 'health', label: 'Health' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'other', label: 'Other' },
];

export default function AddBillModal({ visible, accounts, cashAvailable, currentWeek, darkMode, onAdd, onClose }: Props) {
  const theme = getThemeColors(darkMode);
  const [label, setLabel] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState<BudgetCategory>('lifestyle');
  const [cadence, setCadence] = useState<'weekly' | 'monthly'>('monthly');
  const [accountId, setAccountId] = useState<string>(accounts.find(a => a.type === 'checking')?.id ?? '');

  useEffect(() => {
    if (!visible) {
      setLabel('');
      setAmountText('');
      setCategory('lifestyle');
      setCadence('monthly');
      setAccountId(accounts.find(a => a.type === 'checking')?.id ?? '');
    }
  }, [visible, accounts]);

  const amount = parseAmount(amountText);
  const checkingAccounts = accounts.filter((a) => a.type === 'checking');
  const selectedAccountId = checkingAccounts.some(a => a.id === accountId) ? accountId : checkingAccounts[0]?.id;
  const canAdd = label.trim().length > 0 && amount !== null && amount > 0 && !!selectedAccountId;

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
      testID="add-bill-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Add Bill</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
            Creates a separate recurring expense. Existing rent and loan payments already run automatically.
          </Text>
          <Field label="Label" theme={theme}>
            <TextInput
              value={label}
              onChangeText={setLabel}
              accessibilityLabel="Bill name"
              maxLength={60}
              placeholder="Phone plan, club dues…"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.text }]}
            />
          </Field>

          <Field label="Amount" theme={theme}>
            <AmountSlider value={amountText} onChangeText={setAmountText} accessibilityLabel="Bill amount in dollars" initialRange={Math.max(cashAvailable ?? 1000, 1000)} darkMode={darkMode} />
          </Field>

          {amountText.trim() !== '' && amount === null && (
            <Text accessibilityRole="alert" style={[styles.fieldLabel, { color: accent.dangerText }]}>Enter a valid amount, such as 1,000.50.</Text>
          )}
          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Category</Text>
            <View style={styles.chipRow}>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c.id}
                  label={c.label}
                  active={category === c.id}
                  theme={theme}
                  onPress={() => setCategory(c.id)}
                />
              ))}
            </View>
          </View>

          <View>
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Cadence</Text>
            <View style={styles.chipRow}>
              <Chip label="Weekly" active={cadence === 'weekly'} theme={theme} onPress={() => setCadence('weekly')} />
              <Chip label="Every 4 weeks" active={cadence === 'monthly'} theme={theme} onPress={() => setCadence('monthly')} />
            </View>
          </View>

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
            First payment in {cadence === 'weekly' ? '1 week' : '4 weeks'}. Keep the account funded to avoid missed payments and late fees.
          </Text>
          <View>
            {checkingAccounts.length === 0 && <Text accessibilityRole="alert" style={[styles.fieldLabel, { color: accent.dangerText }]}>A checking account is required.</Text>}
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>From account</Text>
            <View style={styles.chipRow}>
              {checkingAccounts.map((a) => (
                <Chip
                  key={a.id}
                  label={`${a.name} ($${Math.round(a.id === 'checking-default' && cashAvailable !== undefined ? cashAvailable : a.balance).toLocaleString('en-US')})`}
                  active={selectedAccountId === a.id}
                  theme={theme}
                  onPress={() => setAccountId(a.id)}
                />
              ))}
            </View>
          </View>
        </ScrollView>

        {amount !== null && amount > 0 && (
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
            ${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} {cadence === 'weekly' ? 'every week' : 'every 4 weeks'}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add bill"
          accessibilityState={{ disabled: !canAdd }}
          disabled={!canAdd}
          onPress={() => {
            if (!canAdd || amount === null || !selectedAccountId) return;
            onAdd({
              label: label.trim(),
              category,
              amount,
              fromAccountId: selectedAccountId,
              cadence,
              nextDueWeek: currentWeek + (cadence === 'weekly' ? 1 : 4),
              source: 'subscription',
            });
          }}
          style={({ pressed }) => [styles.confirm, { backgroundColor: canAdd ? accent.info : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Text style={styles.confirmText}>Add Bill</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

function Field({ label, theme, children }: { label: string; theme: ReturnType<typeof getThemeColors>; children: React.ReactNode }) {
  return (
    <View>
      <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{label}</Text>
      <View style={[styles.fieldRow, { borderColor: theme.border }]}>{children}</View>
    </View>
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
    fontSize: responsiveFontSize.lg,
    fontWeight: typography.weight.bold,
  },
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
    paddingVertical: responsiveSpacing.sm,
    gap: responsiveSpacing.xs,
  },
  input: {
    flex: 1,
    fontSize: responsiveFontSize.md,
    fontWeight: '600',
  },
  currency: {
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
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
