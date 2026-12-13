import { uiPalette, getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, CreditCard, Gift, AlertCircle } from 'lucide-react-native';
import { CreditCardTier } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { PRESSED_OPACITY } from '@/lib/config/motion';


interface CardProduct {
  tier: CreditCardTier;
  name: string;
  description: string;
  creditLimit: number;
  baseAPR: number;
  rewardsRate: number;
  minCreditScore: number;
  annualFee: number;
  color: string;
}

const PRODUCTS: CardProduct[] = [
  {
    tier: 'starter',
    name: 'Starter Card',
    description: 'Build credit from scratch. Low limit, no fee.',
    creditLimit: 500,
    baseAPR: 0.25,
    rewardsRate: 0.005,
    minCreditScore: 580,
    annualFee: 0,
    color: uiPalette.lightMuted,
  },
  {
    tier: 'standard',
    name: 'Standard Card',
    description: '1% cashback on all purchases. Solid daily driver.',
    creditLimit: 3000,
    baseAPR: 0.21,
    rewardsRate: 0.01,
    minCreditScore: 670,
    annualFee: 0,
    color: accent.info,
  },
  {
    tier: 'gold',
    name: 'Gold Card',
    description: '2% cashback. $95 annual fee. Travel perks.',
    creditLimit: 10000,
    baseAPR: 0.19,
    rewardsRate: 0.02,
    minCreditScore: 740,
    annualFee: 95,
    color: '#ca8a04',
  },
  {
    tier: 'platinum',
    name: 'Platinum Card',
    description: '3% cashback. $495 annual fee. Concierge & lounges.',
    creditLimit: 25000,
    baseAPR: 0.17,
    rewardsRate: 0.03,
    minCreditScore: 800,
    annualFee: 495,
    // Was #0f172a - near-black, which read as "no colour at all" against the
    // dark surface even on the icon. Now the tier colour is also the row's
    // border it has to actually be visible, so this uses the lighter slate
    // that CreditCardRow already switched to for the same reason.
    color: uiPalette.lightSecondary,
  },
];

interface Props {
  visible: boolean;
  creditScore: number;
  darkMode: boolean;
  onApply: (tier: CreditCardTier, baseAPR: number) => void;
  onClose: () => void;
}

export default function ApplyCardModal({ visible, creditScore, darkMode, onApply, onClose }: Props) {
  const theme = getThemeColors(darkMode);
  const [selected, setSelected] = useState<CardProduct | null>(null);

  useEffect(() => {
    if (!visible) setSelected(null);
  }, [visible]);

  const canApply = selected != null && creditScore >= selected.minCreditScore;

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
      testID="apply-card-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Apply for a Credit Card</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Your credit score: <Text style={{ color: theme.text, fontWeight: typography.weight.bold }}>{creditScore}</Text>
        </Text>

        {/*
          `flexShrink: 1`, not a fixed `maxHeight: scale(360)`.

          The sheet is `maxHeight: '90%'` and holds a column: header, subtitle,
          this list, a conditional rejection notice, and the Apply button. A
          fixed max-height cannot give space back when that column is taller
          than the sheet, so on a short screen the button is pushed outside the
          sheet's bounds - and there is nothing to scroll to reach it, because
          only this inner list scrolls and the sheet itself does not.

          Shrinking instead means the list takes whatever is left after the
          header and the button on any screen size: the button stays reachable,
          and the list scrolls exactly when it needs to.
        */}
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.sm }}>
          {PRODUCTS.map((p) => {
            const active = selected?.tier === p.tier;
            const eligible = creditScore >= p.minCreditScore;
            return (
              <Pressable accessibilityRole="button"
                key={p.tier}
                onPress={() => setSelected(p)}
                disabled={!eligible}
                // Hard Rule #7: the tier read as a scale(6) coloured bar down
                // the left edge, same banned stripe as CreditCardRow. The
                // colour moves to a full border on all four sides - which
                // this row was already doing when selected - so the tier is
                // still legible at a glance and selection still reads as the
                // heavier rim.
                style={({ pressed }) => [
                  styles.product,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: p.color,
                    borderWidth: active ? 2 : 1,
                    opacity: eligible ? 1 : 0.5,
                  },
                  pressed && { opacity: PRESSED_OPACITY },
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.productHeader}>
                    <View style={styles.productHeadLeft}>
                      <CreditCard size={scale(16)} color={p.color} />
                      <Text style={[styles.productName, { color: theme.text }]}>{p.name}</Text>
                    </View>
                    <Text style={[styles.minScore, { color: eligible ? accent.success : accent.danger }]}>
                      Min {p.minCreditScore}
                    </Text>
                  </View>
                  <Text style={[styles.productDesc, { color: theme.textMuted }]}>{p.description}</Text>
                  <View style={styles.statsRow}>
                    <Stat label="Limit" value={`$${p.creditLimit.toLocaleString('en-US')}`} theme={theme} />
                    <Stat label="APR" value={`${(p.baseAPR * 100).toFixed(0)}%`} theme={theme} />
                    <Stat label="Rewards" value={`${(p.rewardsRate * 100).toFixed(1)}%`} theme={theme} />
                    {/* v22 Wave A honesty fix: the annual fee is never charged in
                        Wave A (the living-card loop lands in Wave B), so we no longer
                        advertise a "$X/yr" fee the player would never actually pay.
                        The annualFee data itself is untouched (ZERO REMOVAL). */}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {selected && !canApply && (
          <View style={styles.rejected}>
            <AlertCircle size={scale(14)} color={accent.danger} />
            <Text style={styles.rejectedText}>
              Need credit score ≥ {selected.minCreditScore} (you have {creditScore})
            </Text>
          </View>
        )}

        <Pressable accessibilityRole="button"
          disabled={!canApply}
          onPress={() => selected && onApply(selected.tier, selected.baseAPR)}
          style={({ pressed }) => [styles.confirm, { backgroundColor: canApply ? accent.info : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Gift size={scale(16)} color="white" />
          <Text style={styles.confirmText}>Apply Now</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

function Stat({ label, value, theme }: { label: string; value: string; theme: ReturnType<typeof getThemeColors> }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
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
  subtitle: {
    fontSize: responsiveFontSize.sm,
  },
  product: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: responsiveBorderRadius.lg,
  },
  productHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: responsiveSpacing.md,
    paddingBottom: 0,
  },
  productHeadLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  productName: {
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
  minScore: {
    fontSize: responsiveFontSize.xs,
    fontWeight: typography.weight.bold,
  },
  productDesc: {
    fontSize: responsiveFontSize.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: responsiveSpacing.md,
    padding: responsiveSpacing.md,
    paddingTop: 4,
  },
  stat: {
    alignItems: 'flex-start',
  },
  statLabel: {
    fontSize: responsiveFontSize.xs,
  },
  statValue: {
    fontSize: responsiveFontSize.sm,
    fontWeight: typography.weight.bold,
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
  confirm: {
    flexDirection: 'row',
    gap: responsiveSpacing.xs,
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: typography.weight.bold,
  },
});
