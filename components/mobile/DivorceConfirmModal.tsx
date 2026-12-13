import { uiPalette, accent, colors, withAlpha, typography } from '@/lib/config/theme';
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { X, AlertTriangle, DollarSign, Heart, Gem, Scale, TrendingDown, Shield, Star } from 'lucide-react-native';
import { scale, fontScale } from '@/utils/scaling';
import { getShadow } from '@/utils/shadow';
import { DIVORCE_LAWYERS, getLawyerExpectedValue } from '@/lib/dating/divorceLawyers';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  projectDivorcePayment,
  DIVORCE_FORCED_STOCK_RATE,
  DIVORCE_FORCED_PROPERTY_RATE,
  DIVORCE_SETTLEMENT_DEBT_APR,
  DIVORCE_SETTLEMENT_DEBT_TERM_WEEKS,
  type DivorceLiquidity,
} from '@/contexts/game/actions/DatingActions';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface DivorceConfirmModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (lawyerId?: string) => void;
  spouseName: string;
  estimatedSettlement: number;
  lawyerFees: number;
  /**
   * Everything the settlement is paid from (cash, savings, forced stock and
   * property sales), from `calculateDivorceCosts`. SOC-5: the screen used to
   * read cash alone, so its "Money After" was wrong whenever savings or assets
   * were involved, it never mentioned a forced sale or a settlement loan, and
   * it refused a divorce the action would have handled.
   */
  liquidity: DivorceLiquidity;
  currentGems: number;
  netWorth: number;
  isDarkMode: boolean;
}

export default function DivorceConfirmModal({
  visible,
  onClose,
  onConfirm,
  spouseName,
  estimatedSettlement,
  lawyerFees,
  liquidity,
  currentGems,
  netWorth,
  isDarkMode,
}: DivorceConfirmModalProps) {
  const [selectedLawyer, setSelectedLawyer] = useState<string | null>(null);
  
  const baseTotalCost = estimatedSettlement + lawyerFees;

  const settlementPercent = useMemo(() => {
    if (netWorth === 0) return 0;
    return ((estimatedSettlement / netWorth) * 100).toFixed(1);
  }, [estimatedSettlement, netWorth]);

  // Calculate lawyer outcomes
  const lawyerOutcomes = useMemo(() => {
    return DIVORCE_LAWYERS.map(lawyer => {
      const expected = getLawyerExpectedValue(estimatedSettlement, lawyer);
      const lawyerCost = expected.lawyerCost; // Use dynamic cost
      const totalCost = lawyerFees + lawyerCost;
      const finalCost = expected.expectedSettlement + totalCost;
      const netSavings = expected.expectedSavings;
      
      return {
        lawyer,
        expected,
        lawyerCost, // Dynamic cost
        totalCost,
        finalCost,
        netSavings,
      };
    });
  }, [estimatedSettlement, lawyerFees]);

  const selectedLawyerData = selectedLawyer 
    ? lawyerOutcomes.find(o => o.lawyer.id === selectedLawyer)
    : null;

  const finalTotalCost = selectedLawyerData 
    ? selectedLawyerData.finalCost
    : baseTotalCost;

  // The same waterfall `fileDivorce` runs - nothing here can refuse the
  // divorce, because the action never does: what cash and savings cannot
  // cover is sold, and what sales cannot cover becomes a settlement loan.
  const projection = projectDivorcePayment(liquidity, finalTotalCost);
  const finalMoneyAfter = projection.moneyAfter;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, isDarkMode && styles.containerDark]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <AlertTriangle size={scale(24)} color="#EF4444" />
              <Text style={[styles.title, isDarkMode && styles.titleDark]}>Confirm divorce</Text>
            </View>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={hitSlopToMinTarget(scale(24) + 8)} {...CLOSE_BUTTON_A11Y}>
              <X size={scale(24)} color={isDarkMode ? uiPalette.white : colors.palette.black} />
            </Pressable>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={true}>
            {/* Warning Message */}
            <View style={[styles.warningBox, isDarkMode && styles.warningBoxDark]}>
              <Text style={[styles.warningText, isDarkMode && styles.warningTextDark]}>
                This cannot be undone.
              </Text>
              <Text style={[styles.warningSubtext, isDarkMode && styles.warningSubtextDark]}>
                You are about to divorce {spouseName}. This will permanently end your marriage.
              </Text>
            </View>

            {/* Base Divorce Costs */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                Base divorce costs
              </Text>
              
              <View style={[styles.infoCard, isDarkMode && styles.infoCardDark]}>
                <View style={styles.infoRow}>
                  <DollarSign size={scale(18)} color="#10B981" />
                  <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                    Estimated settlement
                  </Text>
                  <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                    {formatMoney(estimatedSettlement)}
                  </Text>
                </View>
                <Text style={[styles.infoSubtext, isDarkMode && styles.infoSubtextDark]}>
                  ({settlementPercent}% of your {formatMoney(netWorth)} net worth)
                </Text>
                
                <View style={styles.divider} />
                
                <View style={styles.infoRow}>
                  <DollarSign size={scale(18)} color="#F59E0B" />
                  <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                    Base lawyer fees
                  </Text>
                  <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                    ${lawyerFees.toLocaleString('en-US')}
                  </Text>
                </View>
                
                <View style={styles.divider} />
                
                <View style={[styles.infoRow, styles.totalRow]}>
                  <Text style={[styles.totalLabel, isDarkMode && styles.totalLabelDark]}>
                    Base total cost
                  </Text>
                  <Text style={[styles.totalValue, isDarkMode && styles.totalValueDark]}>
                    {formatMoney(baseTotalCost)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Fight the Settlement Section */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Scale size={scale(20)} color="#8B5CF6" />
                <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                  Fight the settlement
                </Text>
              </View>
              <Text style={[styles.sectionDescription, isDarkMode && styles.sectionDescriptionDark]}>
                Hire a lawyer to potentially reduce your settlement amount. Better lawyers have higher success rates and can save you more money.
              </Text>

              {/* Lawyer Options */}
              <View style={styles.lawyerContainer}>
                {lawyerOutcomes.map((outcome) => {
                  const isSelected = selectedLawyer === outcome.lawyer.id;
                  return (
                    <Pressable
                      key={outcome.lawyer.id}
                      style={({ pressed }) => [styles.lawyerCard,
                        isSelected && styles.lawyerCardSelected,
                        isDarkMode && styles.lawyerCardDark, pressed && { opacity: PRESSED_OPACITY }]}
                      onPress={() => setSelectedLawyer(
                        selectedLawyer === outcome.lawyer.id ? null : outcome.lawyer.id
                      )}
                    >
                      <View
                        style={[
                          styles.lawyerCardGradient,
                          {
                            backgroundColor: isSelected
                              ? (isDarkMode ? uiPalette.slate : uiPalette.lightSurface)
                              : (isDarkMode ? uiPalette.surface : uiPalette.paper),
                          },
                        ]}
                      >
                        {/* Lawyer Header */}
                        <View style={styles.lawyerHeader}>
                          <View style={styles.lawyerHeaderLeft}>
                            <View style={[
                              styles.lawyerTierBadge,
                              { backgroundColor: outcome.lawyer.tier === 'premium' ? '#FFD700' : 
                                                outcome.lawyer.tier === 'standard' ? uiPalette.blue : accent.warning }
                            ]}>
                              <Star 
                                size={scale(12)} 
                                color={uiPalette.white}
                                fill={isSelected ? uiPalette.white : 'transparent'}
                              />
                            </View>
                            <View style={styles.lawyerNameContainer}>
                              <Text style={[
                                styles.lawyerName,
                                isDarkMode && styles.lawyerNameDark,
                                isSelected && styles.lawyerNameSelected
                              ]}>
                                {outcome.lawyer.name}
                              </Text>
                              <Text style={[
                                styles.lawyerTagline,
                                isDarkMode && styles.lawyerTaglineDark
                              ]}>
                                {outcome.lawyer.tagline}
                              </Text>
                            </View>
                          </View>
                          {isSelected && (
                            <View style={styles.selectedBadge}>
                              <Text style={styles.selectedBadgeText}>✓</Text>
                            </View>
                          )}
                        </View>

                        {/* Lawyer Stats */}
                        <View style={styles.lawyerStats}>
                          <View style={styles.lawyerStatRow}>
                            <Shield size={scale(14)} color="#10B981" />
                            <Text style={[styles.lawyerStatLabel, isDarkMode && styles.lawyerStatLabelDark]}>
                              Success rate
                            </Text>
                            <Text style={[styles.lawyerStatValue, isDarkMode && styles.lawyerStatValueDark]}>
                              {(outcome.lawyer.successRate * 100).toFixed(0)}%
                            </Text>
                          </View>
                          <View style={styles.lawyerStatRow}>
                            <TrendingDown size={scale(14)} color="#8B5CF6" />
                            <Text style={[styles.lawyerStatLabel, isDarkMode && styles.lawyerStatLabelDark]}>
                              Reduction
                            </Text>
                            <Text style={[styles.lawyerStatValue, isDarkMode && styles.lawyerStatValueDark]}>
                              {(outcome.lawyer.minReduction * 100).toFixed(0)}-{(outcome.lawyer.maxReduction * 100).toFixed(0)}%
                            </Text>
                          </View>
                        </View>

                        {/* Expected Outcome */}
                        <View style={[styles.lawyerOutcome, isDarkMode && styles.lawyerOutcomeDark]}>
                          <Text style={[styles.lawyerOutcomeTitle, isDarkMode && styles.lawyerOutcomeTitleDark]}>
                            Expected outcome
                          </Text>
                          <View style={styles.lawyerOutcomeRow}>
                            <Text style={[styles.lawyerOutcomeLabel, isDarkMode && styles.lawyerOutcomeLabelDark]}>
                              Expected settlement
                            </Text>
                            <Text style={[styles.lawyerOutcomeValue, isDarkMode && styles.lawyerOutcomeValueDark]}>
                              ${Math.round(outcome.expected.expectedSettlement).toLocaleString('en-US')}
                            </Text>
                          </View>
                          <View style={styles.lawyerOutcomeRow}>
                            <Text style={[styles.lawyerOutcomeLabel, isDarkMode && styles.lawyerOutcomeLabelDark]}>
                              Net savings
                            </Text>
                            <Text style={[
                              styles.lawyerOutcomeValue,
                              outcome.netSavings > 0 ? styles.positiveSavings : styles.negativeSavings
                            ]}>
                              {outcome.netSavings > 0 ? '+' : ''}${Math.round(outcome.netSavings).toLocaleString('en-US')}
                            </Text>
                          </View>
                          {outcome.expected.roi > 0 && (
                            <Text style={[styles.lawyerROI, isDarkMode && styles.lawyerROIDark]}>
                              ROI: {outcome.expected.roi.toFixed(1)}%
                            </Text>
                          )}
                        </View>

                        {/* Cost */}
                        <View style={styles.lawyerCostRow}>
                          <Text style={[styles.lawyerCostLabel, isDarkMode && styles.lawyerCostLabelDark]}>
                            Lawyer cost
                          </Text>
                          <Text style={[styles.lawyerCostValue, isDarkMode && styles.lawyerCostValueDark]}>
                            ${outcome.lawyerCost.toLocaleString('en-US')}
                          </Text>
                        </View>

                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* No Lawyer Option */}
              <Pressable
                style={({ pressed }) => [styles.noLawyerOption,
                  !selectedLawyer && styles.noLawyerOptionSelected,
                  isDarkMode && styles.noLawyerOptionDark, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => setSelectedLawyer(null)}
              >
                <Text style={[
                  styles.noLawyerText,
                  isDarkMode && styles.noLawyerTextDark,
                  !selectedLawyer && styles.noLawyerTextSelected
                ]}>
                  {!selectedLawyer ? '✓ ' : ''}Accept settlement without fighting
                </Text>
              </Pressable>
            </View>

            {/* Final Costs Summary */}
            {selectedLawyerData && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                  Final costs with a lawyer
                </Text>
                
                <View style={[styles.infoCard, styles.finalCostCard, isDarkMode && styles.infoCardDark]}>
                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                      Expected settlement
                    </Text>
                    <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                      ${Math.round(selectedLawyerData.expected.expectedSettlement).toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                      Base fees
                    </Text>
                    <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                      ${lawyerFees.toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                      Lawyer cost
                    </Text>
                    <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                      ${selectedLawyerData.lawyerCost.toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={[styles.infoRow, styles.totalRow]}>
                    <Text style={[styles.totalLabel, isDarkMode && styles.totalLabelDark]}>
                      Expected total
                    </Text>
                    <Text style={[styles.totalValue, styles.finalTotalValue, isDarkMode && styles.totalValueDark]}>
                      ${Math.round(selectedLawyerData.finalCost).toLocaleString('en-US')}
                    </Text>
                  </View>
                  {selectedLawyerData.netSavings > 0 && (
                    <View style={styles.savingsHighlight}>
                      <Text style={styles.savingsText}>
                        Expected savings: ${Math.round(selectedLawyerData.netSavings).toLocaleString('en-US')}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* What You Keep */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                What you keep
              </Text>
              
              <View style={[styles.infoCard, isDarkMode && styles.infoCardDark]}>
                <View style={styles.infoRow}>
                  <DollarSign size={scale(18)} color="#10B981" />
                  <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                    Money after divorce
                  </Text>
                  <Text style={[styles.infoValue, isDarkMode && styles.infoValueDark]}>
                    {formatMoney(finalMoneyAfter)}
                  </Text>
                </View>
                <Text style={[styles.infoSubtext, isDarkMode && styles.infoSubtextDark]}>
                  (Minimum $1,000 will be preserved)
                </Text>
                
                <View style={styles.divider} />
                
                <View style={styles.infoRow}>
                  <Gem size={scale(18)} color="#FFD700" />
                  <Text style={[styles.infoLabel, isDarkMode && styles.infoLabelDark]}>
                    Your gems
                  </Text>
                  <Text style={[styles.infoValue, styles.gemValue]}>
                    {currentGems.toLocaleString('en-US')}
                  </Text>
                </View>
                <Text style={[styles.infoSubtext, styles.gemSubtext, isDarkMode && styles.infoSubtextDark]}>
                  Gems are never affected by divorce
                </Text>
              </View>
            </View>

            {/* Other Effects */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                Other effects
              </Text>
              
              <View style={[styles.effectsList, isDarkMode && styles.effectsListDark]}>
                <View style={styles.effectItem}>
                  <Heart size={scale(16)} color="#EF4444" />
                  <Text style={[styles.effectText, isDarkMode && styles.effectTextDark]}>
                    -40 happiness
                  </Text>
                </View>
                <View style={styles.effectItem}>
                  <Text style={[styles.effectText, isDarkMode && styles.effectTextDark]}>
                    -10 reputation
                  </Text>
                </View>
                <View style={styles.effectItem}>
                  <Text style={[styles.effectText, isDarkMode && styles.effectTextDark]}>
                    Spouse relationship removed
                  </Text>
                </View>
              </View>
            </View>

            {(projection.usesAssets || projection.projectedDebt > 0) && (
              <View style={[styles.errorBox, isDarkMode && styles.errorBoxDark]}>
                <Text style={styles.errorTitle}>Your cash and savings will not cover this</Text>
                {projection.usesAssets && (
                  <Text style={styles.errorText}>
                    Stocks are sold at {Math.round(DIVORCE_FORCED_STOCK_RATE * 100)}% of their value, then
                    property at {Math.round(DIVORCE_FORCED_PROPERTY_RATE * 100)}% (after its mortgage), until the
                    settlement is paid. Your home is sold last, but it can be sold.
                  </Text>
                )}
                {projection.projectedDebt > 0 && (
                  <Text style={styles.errorText}>
                    The remaining {formatMoney(projection.projectedDebt)} becomes a settlement loan at{' '}
                    {Math.round(DIVORCE_SETTLEMENT_DEBT_APR * 100)}% APR, repaid weekly over{' '}
                    {DIVORCE_SETTLEMENT_DEBT_TERM_WEEKS} weeks.
                  </Text>
                )}
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer, isDarkMode && styles.footerDark]}>
            <Pressable
              style={({ pressed }) => [styles.cancelButton, isDarkMode && styles.cancelButtonDark, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={onClose}
            >
              <Text style={[styles.cancelButtonText, isDarkMode && styles.cancelButtonTextDark]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.confirmButton, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={() => onConfirm(selectedLawyer || undefined)}
            >
              <View style={[styles.confirmButtonGradient, { backgroundColor: accent.danger }]}>
                <Text style={styles.confirmButtonText}>
                  {selectedLawyer ? 'Divorce with lawyer' : 'Divorce'}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    alignItems: 'center',
    padding: scale(20),
  },
  container: {
    width: '95%',
    maxWidth: scale(600),
    height: '90%',
    maxHeight: scale(800),
    backgroundColor: uiPalette.white,
    borderRadius: scale(20),
    overflow: 'hidden',
    ...getShadow(20, colors.palette.black),
  },
  containerDark: {
    backgroundColor: uiPalette.surface,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: scale(20),
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(colors.palette.black, 0.1),
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
  },
  title: {
    fontSize: fontScale(24),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
  },
  titleDark: {
    color: uiPalette.paper,
  },
  closeButton: {
    padding: scale(4),
  },
  content: {
    flex: 1,
    padding: scale(20),
  },
  warningBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: scale(12),
    padding: scale(20),
    marginBottom: scale(24),
    borderWidth: 2,
    borderColor: '#FEE2E2',
  },
  warningBoxDark: {
    backgroundColor: '#7F1D1D',
    borderColor: '#991B1B',
  },
  warningText: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: '#DC2626',
    marginBottom: scale(10),
  },
  warningTextDark: {
    color: '#FCA5A5',
  },
  warningSubtext: {
    fontSize: fontScale(15),
    color: '#991B1B',
    lineHeight: fontScale(22),
  },
  warningSubtextDark: {
    color: '#FCA5A5',
  },
  section: {
    marginBottom: scale(24),
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    marginBottom: scale(8),
  },
  sectionTitle: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
    marginBottom: scale(16),
  },
  sectionTitleDark: {
    color: uiPalette.white,
  },
  sectionDescription: {
    fontSize: fontScale(15),
    color: uiPalette.lightMuted,
    marginBottom: scale(16),
    lineHeight: fontScale(21),
  },
  sectionDescriptionDark: {
    color: uiPalette.muted,
  },
  infoCard: {
    backgroundColor: uiPalette.paper,
    borderRadius: scale(12),
    padding: scale(20),
    borderWidth: 1,
    borderColor: uiPalette.line,
  },
  infoCardDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  finalCostCard: {
    borderWidth: 2,
    borderColor: '#8B5CF6',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    marginBottom: scale(4),
  },
  infoLabel: {
    flex: 1,
    fontSize: fontScale(15),
    color: uiPalette.lightMuted,
  },
  infoLabelDark: {
    color: uiPalette.muted,
  },
  infoValue: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  infoValueDark: {
    color: uiPalette.white,
  },
  gemValue: {
    color: '#FFD700',
    fontWeight: typography.weight.bold,
  },
  infoSubtext: {
    fontSize: fontScale(12),
    color: uiPalette.muted,
    marginLeft: scale(26),
    marginTop: scale(4),
  },
  infoSubtextDark: {
    color: uiPalette.muted,
  },
  gemSubtext: {
    color: accent.success,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: uiPalette.line,
    marginVertical: scale(12),
  },
  totalRow: {
    marginTop: scale(4),
  },
  totalLabel: {
    flex: 1,
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
  },
  totalLabelDark: {
    color: uiPalette.white,
  },
  totalValue: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: accent.dangerText,
  },
  totalValueDark: {
    color: '#FCA5A5',
  },
  finalTotalValue: {
    color: '#8B5CF6',
    fontSize: fontScale(18),
  },
  savingsHighlight: {
    marginTop: scale(12),
    padding: scale(12),
    backgroundColor: '#D1FAE5',
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: accent.success,
  },
  savingsText: {
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
    color: '#059669',
  },
  lawyerContainer: {
    gap: scale(12),
    marginBottom: scale(12),
  },
  lawyerCard: {
    borderRadius: scale(12),
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  lawyerCardSelected: {
    borderColor: '#8B5CF6',
  },
  lawyerCardDark: {
    // Handled by gradient
  },
  lawyerCardGradient: {
    padding: scale(18),
  },
  lawyerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: scale(12),
  },
  lawyerHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    flex: 1,
  },
  lawyerTierBadge: {
    width: scale(24),
    height: scale(24),
    borderRadius: scale(12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  lawyerNameContainer: {
    flex: 1,
  },
  lawyerName: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
    marginBottom: scale(4),
  },
  lawyerNameDark: {
    color: uiPalette.white,
  },
  lawyerNameSelected: {
    color: '#8B5CF6',
  },
  lawyerTagline: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    fontStyle: 'italic',
  },
  lawyerTaglineDark: {
    color: uiPalette.muted,
  },
  selectedBadge: {
    width: scale(24),
    height: scale(24),
    borderRadius: scale(12),
    backgroundColor: '#8B5CF6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedBadgeText: {
    color: uiPalette.white,
    fontWeight: typography.weight.bold,
    fontSize: fontScale(14),
  },
  lawyerStats: {
    marginBottom: scale(12),
    gap: scale(6),
  },
  lawyerStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  lawyerStatLabel: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    flex: 1,
  },
  lawyerStatLabelDark: {
    color: uiPalette.muted,
  },
  lawyerStatValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  lawyerStatValueDark: {
    color: uiPalette.white,
  },
  lawyerOutcome: {
    backgroundColor: 'rgba(139, 92, 246, 0.1)',
    borderRadius: scale(8),
    padding: scale(10),
    marginBottom: scale(10),
  },
  lawyerOutcomeDark: {
    backgroundColor: 'rgba(139, 92, 246, 0.2)',
  },
  lawyerOutcomeTitle: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: '#8B5CF6',
    marginBottom: scale(8),
  },
  lawyerOutcomeTitleDark: {
    color: '#C4B5FD',
  },
  lawyerOutcomeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: scale(4),
  },
  lawyerOutcomeLabel: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
  },
  lawyerOutcomeLabelDark: {
    color: uiPalette.muted,
  },
  lawyerOutcomeValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  lawyerOutcomeValueDark: {
    color: uiPalette.white,
  },
  positiveSavings: {
    color: accent.success,
  },
  negativeSavings: {
    color: accent.dangerText,
  },
  lawyerROI: {
    fontSize: fontScale(12),
    color: '#8B5CF6',
    marginTop: scale(4),
    fontStyle: 'italic',
  },
  lawyerROIDark: {
    color: '#C4B5FD',
  },
  lawyerCostRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: scale(8),
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.palette.black, 0.1),
  },
  lawyerCostLabel: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  lawyerCostLabelDark: {
    color: uiPalette.white,
  },
  lawyerCostValue: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: accent.warning,
  },
  lawyerCostValueDark: {
    color: colors.palette.warningLight,
  },
  noLawyerOption: {
    padding: scale(12),
    borderRadius: scale(10),
    backgroundColor: uiPalette.lightSurface,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
  },
  noLawyerOptionSelected: {
    borderColor: accent.success,
    backgroundColor: '#D1FAE5',
  },
  noLawyerOptionDark: {
    backgroundColor: uiPalette.slate,
  },
  noLawyerText: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  noLawyerTextDark: {
    color: uiPalette.muted,
  },
  noLawyerTextSelected: {
    color: '#059669',
    fontWeight: typography.weight.bold,
  },
  effectsList: {
    backgroundColor: uiPalette.paper,
    borderRadius: scale(12),
    padding: scale(12),
  },
  effectsListDark: {
    backgroundColor: uiPalette.slate,
  },
  effectItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    marginBottom: scale(8),
  },
  effectText: {
    fontSize: fontScale(15),
    color: uiPalette.lightMuted,
  },
  effectTextDark: {
    color: uiPalette.muted,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: scale(12),
    padding: scale(16),
    marginTop: scale(12),
    borderWidth: 2,
    borderColor: '#FEE2E2',
  },
  errorBoxDark: {
    backgroundColor: '#7F1D1D',
    borderColor: '#991B1B',
  },
  errorTitle: {
    fontSize: fontScale(16),
    color: '#DC2626',
    fontWeight: '600',
    marginBottom: scale(6),
  },
  errorText: {
    fontSize: fontScale(14),
    color: '#DC2626',
    fontWeight: '500',
    marginTop: scale(4),
  },
  footer: {
    flexDirection: 'row',
    gap: scale(12),
    padding: scale(20),
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.palette.black, 0.1),
  },
  footerDark: {
    borderTopColor: colors.dark.border,
  },
  cancelButton: {
    flex: 1,
    padding: scale(16),
    borderRadius: scale(12),
    backgroundColor: uiPalette.lightSurface,
    alignItems: 'center',
  },
  cancelButtonDark: {
    backgroundColor: uiPalette.slate,
  },
  cancelButtonText: {
    fontSize: fontScale(18),
    fontWeight: '600',
    color: uiPalette.lightMuted,
  },
  cancelButtonTextDark: {
    color: uiPalette.muted,
  },
  confirmButton: {
    flex: 2,
    borderRadius: scale(12),
    overflow: 'hidden',
  },
  confirmButtonGradient: {
    padding: scale(16),
    alignItems: 'center',
  },
  confirmButtonText: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
});
