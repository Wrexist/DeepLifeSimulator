import AmountSlider from '@/components/ui/AmountSlider';
import React, { useState, useEffect } from 'react';
import { askRentOverage } from '@/lib/realEstate/askRentGuidance';
import { View, Text, Modal, StyleSheet, ScrollView, Pressable } from 'react-native';
import { X, Wrench, Users, DoorOpen, Trash2, Building2, Sparkles, Plus, ArrowUpCircle, Home } from 'lucide-react-native';
import { RealEstate } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, colors, typography } from '@/lib/config/theme';
import { maintenanceCost, quotePropertySale, SALE_CLOSING_COST_RATE, SaleQuote } from '@/lib/realEstate/operations';
import { PROPERTY_GAINS_TAX_RATE } from '@/lib/economy/taxLedger';
import { DECOR_ITEMS, ROOM_ADDITIONS, getUpgradeTier, getUpgradeTierCost, getUpgradeRentBonus } from '@/lib/realEstate/housing';
import { RENT_MODE_PARAMS, RentMode } from '@/lib/realEstate/tenancy';
import { isCommercialCatalogId } from '@/lib/realEstate/catalog';
import { canMoveIn, moveInConsequence, movesBackInOnStopRenting } from '@/lib/realEstate/residence';
import { makePropertyHome } from '@/contexts/game/actions/RealEstateActions';
import { shallowEqual, useGameSelector, useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';

import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { PRESSED_OPACITY } from '@/lib/config/motion';

/** Whole dollars - the sale dialog states exact figures, not `formatMoney`'s "$162.35K". */
const dollars = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
const percent = (rate: number): string => `${Math.round(rate * 100)}%`;

/**
 * The sale confirmation, itemised from `quotePropertySale` - the function
 * `sellProperty` commits - so the "Net to you" line is the cash the sale pays.
 * It used to read value - mortgage, skipping the closing costs and the gains
 * tax: a $216k quote paid $162k.
 */
function saleConfirmMessage(name: string, q: SaleQuote): string {
  const lines = [
    `${name} sells for ${dollars(q.salePrice)}.`,
    `Closing costs (${percent(SALE_CLOSING_COST_RATE)}): -${dollars(q.closingCost)}`,
  ];
  if (q.capitalGainsTax > 0) {
    lines.push(`Tax on your ${dollars(q.capitalGain)} gain (${percent(PROPERTY_GAINS_TAX_RATE)}): -${dollars(q.capitalGainsTax)}`);
  }
  if (q.mortgageRemaining > 0) lines.push(`Mortgage payoff: -${dollars(q.mortgagePayoff)}`);
  lines.push(`Net to you: ${dollars(q.proceeds)}`);
  if (q.residualDebt > 0) {
    lines.push(`The sale does not cover the mortgage - ${dollars(q.residualDebt)} stays owed on the loan.`);
  }
  return lines.join('\n');
}

interface Props {
  visible: boolean;
  property: RealEstate | null;
  mortgageRemaining?: number;
  availableCash: number;
  /** True if commercial-mode is allowed (e.g. the new system enables it). */
  allowCommercial?: boolean;
  darkMode: boolean;
  onClose: () => void;
  onSetRentMode: (mode: RentMode, weeklyRent: number) => void;
  onStopRenting: () => void;
  onEvict: () => void;
  onMaintain: () => void;
  onSell: () => void;
  onToggleLaunderingFront?: () => void;
  /** Improve flow (Wave A): install decor / add room / bump upgrade tier. */
  onInstallDecor?: (decorId: string) => void;
  onAddRoom?: (roomId: string) => void;
  onUpgrade?: () => void;
}

const MODE_LABEL: Record<RentMode, string> = {
  longTerm: 'Long-term',
  airbnb: 'Airbnb',
  commercial: 'Commercial',
};

export default function ManagePropertyModal({
  visible,
  property,
  mortgageRemaining,
  availableCash,
  allowCommercial = true,
  darkMode,
  onClose,
  onSetRentMode,
  onStopRenting,
  onEvict,
  onMaintain,
  onSell,
  onToggleLaunderingFront,
  onInstallDecor,
  onAddRoom,
  onUpgrade,
}: Props) {
  const theme = getThemeColors(darkMode);
  const [chosenMode, setChosenMode] = useState<RentMode>('longTerm');
  const [rentText, setRentText] = useState('');

  // "Make this my home" is wired here rather than through a parent prop: the
  // verdict needs the live tenancy and every other property, which this sheet
  // was never given. The button, its hint and the action all read `canMoveIn`,
  // so the sheet cannot offer a move the action refuses.
  const propertyId = property?.id;
  const moveIn = useGameSelector((s) => canMoveIn(s, propertyId), shallowEqual);
  const movesBackIn = useGameSelector((s) => movesBackInOnStopRenting(s, propertyId));
  const setGameState = useSetGameState();
  const getGameState = useGameStateGetter();
  const { saveGame } = useGameActions();

  useEffect(() => {
    if (visible && property) {
      setChosenMode(property.rentMode ?? 'longTerm');
      const value = property.currentValue ?? property.price;
      const suggested = Math.round(value * RENT_MODE_PARAMS[property.rentMode ?? 'longTerm'].weeklyYieldMean);
      setRentText(String(property.rent ?? suggested));
    }
  }, [visible, property]);

  if (!property) return null;

  const rent = parseFloat(rentText) || 0;
  const value = property.currentValue ?? property.price;
  const equity = Math.max(0, value - (mortgageRemaining ?? 0));
  const maintCost = maintenanceCost(property);
  const commercial = isCommercialCatalogId(property.id);
  const sale = quotePropertySale(property, mortgageRemaining ?? 0);

  const handleMakeHome = () => {
    const r = makePropertyHome(getGameState(), setGameState, property.id);
    gameAlert(r.success ? 'Moved in' : 'Cannot move in', r.message);
    if (r.success) saveGame().catch(() => {});
  };

  // Improve flow (Wave A): what's still available to install/add/upgrade.
  const showImprove = !!(onInstallDecor || onAddRoom || onUpgrade);
  const installedDecor = property.interior ?? [];
  const installedRooms = property.rooms ?? [];
  const availableDecor = DECOR_ITEMS.filter((d) => !installedDecor.includes(d.id));
  const availableRooms = ROOM_ADDITIONS.filter((r) => !installedRooms.includes(r.id));
  const nextTier = getUpgradeTier((property.upgradeLevel ?? 0) + 1);
  // The same price the charge uses - never `nextTier.cost`, which is only the floor.
  const nextTierCost = nextTier ? getUpgradeTierCost(nextTier, property) : Infinity;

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
              <Text style={[styles.title, { color: theme.text }]}>{property.name}</Text>
              <Text style={[styles.subtitle, { color: theme.textMuted }]}>
                Value {formatMoney(value)} · Equity {formatMoney(equity)} · Cond. {Math.round(property.condition ?? 90)}%
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
              <X size={scale(20)} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
            {/* Commercial listings are never a home (0 comfort, 0 energy), so
                the section is not offered for them at all. */}
            {!commercial && (
              <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <View style={styles.sectionHeader}>
                  <Home size={scale(14)} color={theme.text} />
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>Home</Text>
                </View>
                {property.currentResidence ? (
                  <Text style={[styles.helpText, { color: theme.textMuted }]}>You live here.</Text>
                ) : (
                  <>
                    <Text style={[styles.helpText, { color: theme.textMuted }]}>{moveInConsequence(moveIn)}</Text>
                    <Pressable
                      disabled={!moveIn.allowed}
                      onPress={handleMakeHome}
                      style={({ pressed }) => [styles.btn, { backgroundColor: moveIn.allowed ? accent.fill : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
                      accessibilityRole="button"
                      accessibilityLabel="Make this my home"
                      accessibilityState={{ disabled: !moveIn.allowed }}
                    >
                      <Text style={styles.btnText}>Make this my home</Text>
                    </Pressable>
                  </>
                )}
              </View>
            )}

            <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <View style={styles.sectionHeader}>
                <Users size={scale(14)} color={theme.text} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Rental mode</Text>
              </View>

              <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Rental mode">
                {(['longTerm', 'airbnb', ...(allowCommercial ? ['commercial' as RentMode] : [])] as RentMode[]).map((m) => (
                  <Pressable accessibilityRole="radio"
                    accessibilityState={{ checked: chosenMode === m }}
                    accessibilityLabel={`Rental mode, ${MODE_LABEL[m]}`}
                    key={m}
                    onPress={() => setChosenMode(m)}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        borderColor: chosenMode === m ? accent.tintBorder : theme.border,
                        backgroundColor: chosenMode === m ? accent.tint : theme.surfaceElevated,
                      },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: chosenMode === m ? accent.brandText : theme.text }]}>
                      {MODE_LABEL[m]}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={[styles.inputRow, { borderColor: theme.border }]}>
                <AmountSlider value={rentText} onChangeText={setRentText} accessibilityLabel="Weekly rent in dollars" initialRange={Math.max(value * 0.01, 1000)} darkMode={darkMode} />
                <Text style={[styles.inputSuffix, { color: theme.textMuted }]}>/wk</Text>
              </View>

              {/* An over-ask is accepted and then clamped by `effectiveAskRent`
                  at payout. Stating the collectable amount only when the ask
                  exceeds the cap keeps this out of the way on a normal ask -
                  a warning shown every time is noise. */}
              {(() => {
                const over = askRentOverage(rent, value);
                if (!over) return null;
                return (
                  <Text style={[styles.capNote, { color: accent.warning }]}>
                    Tenants top out at ${Math.round(over.collected).toLocaleString('en-US')}/wk for this property - asking more collects the same.
                  </Text>
                );
              })()}

              {/* `setRentMode` clears the residence flag - say so before the tap. */}
              {property.currentResidence && (
                <Text style={[styles.capNote, { color: accent.warning }]}>
                  This is your home - renting it out moves you out of it.
                </Text>
              )}

              <View style={styles.btnRow}>
                <Pressable accessibilityRole="button"
                  disabled={rent <= 0}
                  onPress={() => onSetRentMode(chosenMode, rent)}
                  style={({ pressed }) => [styles.btn, { backgroundColor: rent > 0 ? accent.fill : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
                >
                  <Text style={styles.btnText}>Rent out</Text>
                </Pressable>
                {property.status === 'rented' && (
                  <Pressable accessibilityRole="button"
                    onPress={onStopRenting}
                    style={({ pressed }) => [styles.btn, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }, pressed && { opacity: PRESSED_OPACITY }]}
                  >
                    <Text style={[styles.btnText, { color: theme.textSecondary }]}>Stop renting</Text>
                  </Pressable>
                )}
              </View>

              {/* The same predicate `resolveStopRenting` commits by. */}
              {property.status === 'rented' && movesBackIn && (
                <Text style={[styles.helpText, { color: theme.textMuted }]}>
                  You have nowhere else to live, so stopping the rental moves you back in.
                </Text>
              )}

              {property.tenant && (
                <View style={styles.tenantRow}>
                  <Text style={[styles.tenantText, { color: theme.textSecondary }]}>
                    Current tenant: <Text style={{ color: theme.text, fontWeight: typography.weight.bold }}>{property.tenant.name}</Text> (
                    sat {Math.round(property.tenant.satisfaction)}%)
                  </Text>
                  <Pressable
                    onPress={onEvict}
                    style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]}
                    hitSlop={hitSlopToMinTarget(scale(14))}
                    accessibilityRole="button"
                    accessibilityLabel="Evict the tenant"
                  >
                    <Trash2 size={scale(14)} color={accent.danger} />
                  </Pressable>
                </View>
              )}
            </View>

            <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <View style={styles.sectionHeader}>
                <Wrench size={scale(14)} color={theme.text} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Maintenance</Text>
              </View>
              <Text style={[styles.helpText, { color: theme.textMuted }]}>
                Restore condition to 100%. Cost scales with property value and how much damage there is.
              </Text>
              <Pressable accessibilityRole="button"
                disabled={maintCost === 0 || availableCash < maintCost}
                onPress={onMaintain}
                style={({ pressed }) => [
                  styles.btn,
                  {
                    backgroundColor:
                      maintCost > 0 && availableCash >= maintCost ? accent.success : theme.border,
                  },
                  pressed && { opacity: PRESSED_OPACITY },
                ]}
              >
                <Text style={styles.btnText}>
                  {maintCost === 0 ? 'Property in mint condition' : `Pay ${formatMoney(maintCost)} to fix up`}
                </Text>
              </Pressable>
            </View>

            {showImprove && (
              <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: accent.success }]}>
                <View style={styles.sectionHeader}>
                  <Sparkles size={scale(14)} color={accent.success} />
                  <Text style={[styles.sectionTitle, { color: accent.success }]}>Improve</Text>
                </View>
                <Text style={[styles.helpText, { color: theme.textMuted }]}>
                  Upgrades lift value + rent; furnishings and rooms add comfort when this is your home.
                </Text>

                {/* Upgrade tier */}
                {onUpgrade && (
                  <Pressable accessibilityRole="button"
                    disabled={!nextTier || availableCash < nextTierCost}
                    onPress={onUpgrade}
                    style={({ pressed }) => [
                      styles.improveRow,
                      { borderColor: theme.border, opacity: nextTier && availableCash >= nextTierCost ? 1 : 0.5 },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <ArrowUpCircle size={scale(15)} color={accent.success} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.improveName, { color: theme.text }]}>
                        {nextTier ? `Upgrade to tier ${nextTier.level}` : `Max upgrade tier (${property.upgradeLevel ?? 0})`}
                      </Text>
                      {nextTier && (
                        <Text style={[styles.improveMeta, { color: theme.textMuted }]}>
                          +${getUpgradeRentBonus(nextTier, property).toLocaleString('en-US')}/wk rent when rented
                        </Text>
                      )}
                    </View>
                    {nextTier && <Text style={[styles.improveCost, { color: accent.success }]}>{formatMoney(nextTierCost)}</Text>}
                  </Pressable>
                )}

                {/* Room additions */}
                {onAddRoom && availableRooms.length > 0 && (
                  <>
                    <Text style={[styles.improveGroup, { color: theme.textSecondary }]}>Add a room</Text>
                    {availableRooms.map((r) => {
                      const affordable = availableCash >= r.cost;
                      return (
                        <Pressable accessibilityRole="button"
                          key={r.id}
                          disabled={!affordable}
                          onPress={() => onAddRoom(r.id)}
                          style={({ pressed }) => [styles.improveRow, { borderColor: theme.border, opacity: affordable ? 1 : 0.5 }, pressed && { opacity: PRESSED_OPACITY }]}
                        >
                          <Plus size={scale(15)} color={accent.info} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.improveName, { color: theme.text }]}>{r.name}</Text>
                            <Text style={[styles.improveMeta, { color: theme.textMuted }]}>+{r.happinessBonus} comfort/wk</Text>
                          </View>
                          <Text style={[styles.improveCost, { color: theme.textSecondary }]}>{formatMoney(r.cost)}</Text>
                        </Pressable>
                      );
                    })}
                  </>
                )}

                {/* Decoration items */}
                {onInstallDecor && availableDecor.length > 0 && (
                  <>
                    <Text style={[styles.improveGroup, { color: theme.textSecondary }]}>Furnish</Text>
                    {availableDecor.map((d) => {
                      const affordable = availableCash >= d.cost;
                      return (
                        <Pressable accessibilityRole="button"
                          key={d.id}
                          disabled={!affordable}
                          onPress={() => onInstallDecor(d.id)}
                          style={({ pressed }) => [styles.improveRow, { borderColor: theme.border, opacity: affordable ? 1 : 0.5 }, pressed && { opacity: PRESSED_OPACITY }]}
                        >
                          <Sparkles size={scale(15)} color={theme.textMuted} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.improveName, { color: theme.text }]}>{d.name}</Text>
                            <Text style={[styles.improveMeta, { color: theme.textMuted }]}>+{d.happiness} comfort/wk · {d.room}</Text>
                          </View>
                          <Text style={[styles.improveCost, { color: theme.textSecondary }]}>{formatMoney(d.cost)}</Text>
                        </Pressable>
                      );
                    })}
                  </>
                )}

                {availableDecor.length === 0 && availableRooms.length === 0 && !nextTier && (
                  <Text style={[styles.helpText, { color: theme.textMuted }]}>
                    Fully improved - every upgrade, room, and furnishing is installed.
                  </Text>
                )}
              </View>
            )}

            {property.rentMode === 'commercial' && onToggleLaunderingFront && (
              <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: accent.purple }]}>
                <View style={styles.sectionHeader}>
                  <Building2 size={scale(14)} color={accent.purple} />
                  <Text style={[styles.sectionTitle, { color: accent.premiumText }]}>Laundering front</Text>
                </View>
                <Text style={[styles.helpText, { color: theme.textMuted }]}>
                  Use this commercial property to launder dark-web BTC. Each active front cuts mixer fees and shortens delays.
                </Text>
                <Pressable accessibilityRole="button"
                  onPress={onToggleLaunderingFront}
                  style={({ pressed }) => [styles.btn, { backgroundColor: property.launderingFront ? accent.danger : accent.purple }, pressed && { opacity: PRESSED_OPACITY }]}
                >
                  <Text style={styles.btnText}>
                    {property.launderingFront ? 'Disable front' : 'Enable as front'}
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <View style={styles.sectionHeader}>
                <DoorOpen size={scale(14)} color={accent.danger} />
                <Text style={[styles.sectionTitle, { color: accent.dangerText }]}>Sell</Text>
              </View>
              <Text style={[styles.helpText, { color: theme.textMuted }]}>
                Sells at market value. {percent(SALE_CLOSING_COST_RATE)} closing costs and {percent(PROPERTY_GAINS_TAX_RATE)} tax
                on any gain come out first, then any mortgage is paid off. You would receive {dollars(sale.proceeds)}.
              </Text>
              <Pressable accessibilityRole="button"
                onPress={() => {
                  gameAlert(
                    'Sell property?',
                    saleConfirmMessage(property.name, sale),
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Sell', style: 'destructive', onPress: onSell },
                    ]
                  );
                }}
                style={({ pressed }) => [styles.btn, { backgroundColor: accent.danger }, pressed && { opacity: PRESSED_OPACITY }]}
              >
                <Text style={styles.btnText}>Sell for {formatMoney(value)}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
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
  subtitle: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  section: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  sectionTitle: { fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
  helpText: { fontSize: responsiveFontSize.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  chip: {
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
  },
  chipText: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    paddingHorizontal: responsiveSpacing.md,
  },
  inputPrefix: { fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
  inputSuffix: { fontSize: responsiveFontSize.xs },
  capNote: { fontSize: responsiveFontSize.xs, marginTop: responsiveSpacing.xs, lineHeight: responsiveFontSize.md },
  input: { flex: 1, fontSize: responsiveFontSize.md, fontWeight: '600', paddingVertical: responsiveSpacing.sm },
  btnRow: { flexDirection: 'row', gap: responsiveSpacing.xs },
  btn: { flex: 1, paddingVertical: responsiveSpacing.sm, borderRadius: responsiveBorderRadius.lg, alignItems: 'center' },
  btnText: { color: 'white', fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  tenantRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  tenantText: { flex: 1, fontSize: responsiveFontSize.xs },
  improveGroup: { fontSize: responsiveFontSize.xs, fontWeight: typography.weight.bold, marginTop: responsiveSpacing.xs },
  improveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  improveName: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  improveMeta: { fontSize: responsiveFontSize.xs, marginTop: 1 },
  improveCost: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
});
