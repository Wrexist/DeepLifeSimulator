import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, Modal, StyleSheet, ScrollView, Pressable } from 'react-native';
import { X, AlertCircle, Home, CheckCircle2 } from 'lucide-react-native';
import { GameState, RealEstate } from '@/contexts/game/types';
import { isCommercialCatalogId } from '@/lib/realEstate/catalog';
import { currentHome } from '@/lib/realEstate/residence';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';
import {
  DownPaymentTier,
  MortgageTerm,
  quotePropertyPurchase,
  DOWN_PAYMENT_FRACTIONS,
} from '@/contexts/game/actions/RealEstateActions';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  property: RealEstate | null;
  gameState: GameState;
  weeklyIncome: number;
  darkMode: boolean;
  onClose: () => void;
  onConfirm: (spec: {
    tier: DownPaymentTier;
    term: MortgageTerm;
    asResidence: boolean;
  }) => void;
}

const TIER_LABEL: Record<DownPaymentTier, string> = {
  low: '10% down',
  standard: '20% down',
  high: '40% down',
  cash: 'Pay cash',
};

const TERM_LABEL: Record<MortgageTerm, string> = {
  '15y': '15-year',
  '30y': '30-year',
};

export default function BuyPropertyModal({ visible, property, gameState, weeklyIncome, darkMode, onClose, onConfirm }: Props) {
  // Commercial listings (office tower, warehouse) can't be a home - the rest
  // of the app gates comfort/energy off for them, so offering the residence
  // toggle here produced a dead "living in a warehouse" outcome.
  const commercial = property ? isCommercialCatalogId(property.id) : false;
  const theme = getThemeColors(darkMode);
  const [tier, setTier] = useState<DownPaymentTier>('standard');
  const [term, setTerm] = useState<MortgageTerm>('30y');
  const [asResidence, setAsResidence] = useState<boolean>(false);

  // Where the player lives now - the same reading the weekly tick charges the
  // homeless penalty by. The toggle used to default OFF for everyone, so a
  // player with nowhere to live who bought a house without spotting it kept
  // sleeping rough (-2 health, -4 happiness, -5 energy a week) in front of the
  // house they had just paid for. With no home it now defaults ON; anyone who
  // already lives somewhere keeps the opt-in, because moving is their call.
  const home = currentHome(gameState);
  const defaultAsResidence = home.homeless && !commercial;

  // Read at OPEN time only. With the default in the dependency list, any state
  // change that flipped "homeless" while the sheet was open re-ran the reset and
  // silently wiped the tier, term and toggle the player had already chosen.
  const defaultAsResidenceRef = useRef(defaultAsResidence);
  defaultAsResidenceRef.current = defaultAsResidence;
  useEffect(() => {
    if (visible) {
      setTier('standard');
      setTerm('30y');
      setAsResidence(defaultAsResidenceRef.current);
    }
  }, [visible]);

  // What the toggle actually does, stated next to it.
  const residenceNote = asResidence
    ? home.ownedHomeName
      ? `You move out of ${home.ownedHomeName}.`
      : home.leaseName
      ? `Your lease on the ${home.leaseName} ends this week - no more rent.`
      : ''
    : home.homeless
    ? 'You have nowhere to live - leave this off and you keep sleeping rough. You can move in later from Manage.'
    : '';

  const cash = gameState.stats?.money ?? 0;
  const quote = useMemo(
    () => (property ? quotePropertyPurchase(gameState, property, tier, term, weeklyIncome) : null),
    [gameState, property, tier, term, weeklyIncome]
  );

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
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.text }]}>Buy {property?.name}</Text>
              <Text style={[styles.subtitle, { color: theme.textMuted }]}>
                {formatMoney(quote?.effectivePrice ?? property?.price ?? 0)} · Cash on hand {formatMoney(cash)}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
            <View>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Down payment</Text>
              <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Down payment">
                {(Object.keys(DOWN_PAYMENT_FRACTIONS) as DownPaymentTier[]).map((t) => (
                  <Pressable accessibilityRole="radio"
                    accessibilityState={{ checked: tier === t }}
                    accessibilityLabel={`Down payment, ${TIER_LABEL[t]}`}
                    key={t}
                    onPress={() => setTier(t)}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        borderColor: tier === t ? accent.tintBorder : theme.border,
                        backgroundColor: tier === t ? accent.tint : theme.surfaceElevated,
                      },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: tier === t ? accent.brandText : theme.text }]}>
                      {TIER_LABEL[t]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {tier !== 'cash' && (
              <View>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Term</Text>
                <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Term">
                  {(['15y', '30y'] as MortgageTerm[]).map((tt) => (
                    <Pressable accessibilityRole="radio"
                      accessibilityState={{ checked: term === tt }}
                      accessibilityLabel={`Term, ${TERM_LABEL[tt]}`}
                      key={tt}
                      onPress={() => setTerm(tt)}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          borderColor: term === tt ? accent.tintBorder : theme.border,
                          backgroundColor: term === tt ? accent.tint : theme.surfaceElevated,
                        },
                        pressed && { opacity: PRESSED_OPACITY },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: term === tt ? accent.brandText : theme.text }]}>
                        {TERM_LABEL[tt]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {!commercial && (
              <Pressable
                onPress={() => setAsResidence(!asResidence)}
                style={({ pressed }) => [styles.residenceRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
                accessibilityRole="checkbox"
                accessibilityLabel="Make this my primary residence"
                accessibilityState={{ checked: asResidence }}
              >
                {asResidence ? (
                  <CheckCircle2 size={scale(18)} color={accent.info} />
                ) : (
                  <Home size={scale(18)} color={theme.textMuted} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.residenceLabel, { color: theme.text }]}>
                    Make this my primary residence
                  </Text>
                  {residenceNote ? (
                    <Text style={[styles.residenceNote, { color: theme.textMuted }]}>{residenceNote}</Text>
                  ) : null}
                </View>
              </Pressable>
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
                {/* MP08: the upfront delta. The sheet showed the down payment
                    but not what the player's cash becomes the moment they
                    commit - buyers had to subtract in their head. */}
                <Row
                  theme={theme}
                  label="Cash after purchase"
                  value={formatMoney(cash - (quote.downPaymentUSD ?? 0))}
                />
                {(quote.loanPrincipal ?? 0) > 0 && (
                  <>
                    <Row theme={theme} label="Financed" value={formatMoney(quote.loanPrincipal ?? 0)} />
                    <Row theme={theme} label="APR" value={`${((quote.offeredAPR ?? 0) * 100).toFixed(2)}%`} />
                    <Row theme={theme} label="Weekly payment" value={formatMoney(quote.weeklyPayment ?? 0)} />
                    <Row
                      theme={theme}
                      label="Total cost over term"
                      value={formatMoney(quote.totalCost ?? 0)}
                    />
                  </>
                )}
              </View>
            )}
          </ScrollView>

          <Pressable accessibilityRole="button"
            disabled={!quote || quote.rejected}
            onPress={() => onConfirm({ tier, term, asResidence: commercial ? false : asResidence })}
            style={({ pressed }) => [
              styles.confirm,
              { backgroundColor: quote && !quote.rejected ? accent.fill : theme.border },
              pressed && { opacity: PRESSED_OPACITY },
            ]}
          >
            <Text style={styles.confirmText}>
              {tier === 'cash' ? 'Buy with Cash' : 'Sign Mortgage'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Row({ theme, label, value, highlight }: { theme: ReturnType<typeof getThemeColors>; label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: highlight ? theme.text : theme.textSecondary, fontWeight: highlight ? '800' : '600' }]}>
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
  title: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  subtitle: { fontSize: responsiveFontSize.sm, marginTop: 2 },
  fieldLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600', marginBottom: responsiveSpacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  chip: {
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  chipText: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  residenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
  },
  residenceLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  residenceNote: { fontSize: responsiveFontSize.xs, marginTop: 2 },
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
