import { uiPalette, accent, colors, withAlpha, typography } from '@/lib/config/theme';
import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, TextInput, Pressable } from 'react-native';
import { X, Calendar, Users, DollarSign, Check, MapPin, Heart } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { safeSettings } from "@/utils/safeGameState";
import { planWedding } from '@/contexts/game/actions/DatingActions';
import {
  WEDDING_VENUES,
  WEDDING_ADDONS,
  calculateWeddingCost,
  calculateWeddingHappinessBonus,
  calculateWeddingReputationBonus,
  getVenueTypeColor,
} from '@/lib/dating/weddingVenues';
import { WeddingPlan } from '@/contexts/game/types';
import { scale, fontScale } from '@/utils/scaling';
import { getShadow } from '@/utils/shadow';
import { logger } from '@/utils/logger';
import { formatMoney } from '@/utils/moneyFormatting';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface WeddingPlanningModalProps {
  visible: boolean;
  onClose: () => void;
  partnerId: string;
  partnerName: string;
}

export default function WeddingPlanningModal({ visible, onClose, partnerId, partnerName }: WeddingPlanningModalProps) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const { gameState, setGameState, saveGame } = useGame();
  const settings = safeSettings(gameState); // R3-D: defensive - see utils/safeGameState.ts
  const isDarkMode = settings?.darkMode ?? false;

  // Debug: Log venues on mount
  React.useEffect(() => {
    if (__DEV__ && visible) {
      logger.info(`[WeddingPlanningModal] Venues count: ${WEDDING_VENUES.length}`);
    }
  }, [visible]);

  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [guestCount, setGuestCount] = useState<string>('50');
  const [catering, setCatering] = useState(false);
  const [photography, setPhotography] = useState(false);
  const [music, setMusic] = useState(false);
  const [decorations, setDecorations] = useState(false);

  const selectedVenue = useMemo(() => {
    return selectedVenueId ? WEDDING_VENUES.find(v => v.id === selectedVenueId) : null;
  }, [selectedVenueId]);

  const guestCountNum = useMemo(() => {
    const num = parseInt(guestCount, 10);
    return isNaN(num) ? 0 : Math.max(1, Math.min(selectedVenue?.guestCapacity || 300, num));
  }, [guestCount, selectedVenue]);

  const totalCost = useMemo(() => {
    if (!selectedVenueId) return 0;
    const plan: Partial<WeddingPlan> & { venueId: string; guestCount: number } = {
      venueId: selectedVenueId,
      guestCount: guestCountNum,
      catering,
      photography,
      music,
      decorations,
    };
    return calculateWeddingCost(plan);
  }, [selectedVenueId, guestCountNum, catering, photography, music, decorations]);

  // D12: what the wedding day grants, from the same calculators the weekly
  // tick applies when the balance is paid - so the screen cannot promise a
  // number the wedding does not deliver.
  const weddingBonus = useMemo(() => {
    if (!selectedVenueId) return null;
    const plan = { venueId: selectedVenueId, guestCount: guestCountNum, catering, photography, music, decorations };
    return {
      happiness: calculateWeddingHappinessBonus(plan),
      reputation: calculateWeddingReputationBonus(plan),
    };
  }, [selectedVenueId, guestCountNum, catering, photography, music, decorations]);

  const deposit = useMemo(() => {
    return Math.floor(totalCost * 0.25);
  }, [totalCost]);

  const canAfford = gameState.stats.money >= deposit;

  const handlePlanWedding = useCallback(() => {
    if (!selectedVenueId) {
      gameAlert('Select Venue', 'Please select a wedding venue first.');
      return;
    }

    if (guestCountNum < 1) {
      gameAlert('Invalid Guest Count', 'Please enter a valid number of guests.');
      return;
    }

    if (!canAfford) {
      gameAlert('Not enough money', `You need ${formatMoney(deposit)} for the deposit.`);
      return;
    }

    const result = planWedding(
      gameState,
      setGameState,
      partnerId,
      selectedVenueId,
      guestCountNum,
      4, // 4 weeks from now
      { catering, photography, music, decorations }
    );

    if (result.success) {
      saveGame();
      gameAlert(
        'Wedding planned',
        `Your wedding at ${selectedVenue?.name} is scheduled for 4 weeks from now. Deposit paid: $${deposit.toLocaleString('en-US')}`,
        [{ text: 'OK', onPress: onClose }]
      );
    } else {
      gameAlert('Error', result.message);
    }
  }, [selectedVenueId, guestCountNum, catering, photography, music, decorations, canAfford, deposit, gameState, setGameState, partnerId, selectedVenue, saveGame, onClose]);

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, isDarkMode && styles.containerDark]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <Heart size={scale(24)} color={isDarkMode ? '#F472B6' : '#EC4899'} />
              <Text style={[styles.title, isDarkMode && styles.titleDark]}>Plan wedding</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityLabel="Close wedding planning modal"
              accessibilityRole="button"
              hitSlop={hitSlopToMinTarget(scale(32))}
            >
              <X size={scale(24)} color={isDarkMode ? uiPalette.white : colors.palette.black} />
            </Pressable>
          </View>

          {/* Stats Bar */}
          <View style={[styles.statsBar, isDarkMode && styles.statsBarDark]}>
            <View style={styles.statItem}>
              <DollarSign size={scale(16)} color="#10B981" />
              <Text style={[styles.moneyText, isDarkMode && styles.textMuted]}>
                {formatMoney(gameState.stats.money)}
              </Text>
            </View>
            <View style={styles.statItem}>
              <Calendar size={scale(16)} color="#8B5CF6" />
              <Text style={[styles.statText, isDarkMode && styles.textMuted]}>
                Wedding in 4 weeks
              </Text>
            </View>
            {!canAfford && deposit > 0 && (
              <View style={[styles.warningBadge, isDarkMode && styles.warningBadgeDark]}>
                <Text style={styles.warningText}>
                  Need {formatMoney(deposit - gameState.stats.money)} more
                </Text>
              </View>
            )}
          </View>

          <ScrollView 
            style={styles.content} 
            showsVerticalScrollIndicator={true}
            contentContainerStyle={styles.contentContainer}
            nestedScrollEnabled={true}
          >
            {/* Partner Info */}
            <View style={[styles.partnerCard, isDarkMode && styles.partnerCardDark]}>
              <Heart size={scale(20)} color="#EC4899" />
              <Text style={[styles.partnerName, isDarkMode && styles.textDark]}>
                Planning with {partnerName}
              </Text>
            </View>

            {/* Venue Selection */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                Select Venue
              </Text>
              {WEDDING_VENUES.length === 0 ? (
                <View style={[styles.emptyState, isDarkMode && styles.emptyStateDark]}>
                  <Text style={[styles.emptyStateText, isDarkMode && styles.emptyStateTextDark]}>
                    No venues available
                  </Text>
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={true}
                  // Card-by-card, locked to its axis: a free-coasting carousel
                  // inside this modal's vertical scroller drifted past venues
                  // and fought the page scroll.
                  snapToInterval={scale(192)}
                  decelerationRate="fast"
                  directionalLockEnabled
                  style={styles.venueScroll}
                  contentContainerStyle={styles.venueScrollContent}
                >
                  {WEDDING_VENUES.map(venue => {
                  const isSelected = selectedVenueId === venue.id;
                  const venueColor = getVenueTypeColor(venue.type);
                  return (
                    <Pressable
                      key={venue.id}
                      onPress={() => setSelectedVenueId(venue.id)}
                      style={({ pressed }) => [styles.venueCard, isSelected && styles.venueCardSelected, pressed && { opacity: PRESSED_OPACITY }]}
                    >
                      <View style={[
                        styles.venueCardContent,
                        isDarkMode && styles.venueCardContentDark,
                        isSelected && { borderColor: venueColor, borderWidth: 2 }
                      ]}>
                        <MapPin size={scale(20)} color={isSelected ? venueColor : (isDarkMode ? uiPalette.muted : uiPalette.lightMuted)} />
                        <Text style={[
                          styles.venueName, 
                          isDarkMode && styles.venueNameDark,
                          isSelected && { color: venueColor }
                        ]}>
                          {venue.name}
                        </Text>
                        <Text style={[styles.venueCapacity, isDarkMode && styles.venueCapacityDark]}>
                          Up to {venue.guestCapacity} guests
                        </Text>
                        <Text style={[styles.venueCost, isDarkMode && styles.venueCostDark]}>
                          ${venue.baseCost.toLocaleString('en-US')}
                        </Text>
                        <Text style={[styles.venueCapacity, isDarkMode && styles.venueCapacityDark]}>
                          +{venue.happinessBonus} happiness · +{venue.reputationBonus} rep
                        </Text>
                        {isSelected && (
                          <View style={[styles.selectedBadge, { backgroundColor: venueColor }]}>
                            <Check size={scale(14)} color={uiPalette.white} />
                          </View>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
                </ScrollView>
              )}
              {selectedVenue && (
                <View style={[styles.venueDescriptionCard, isDarkMode && styles.venueDescriptionCardDark]}>
                  <Text style={[styles.venueDescription, isDarkMode && styles.venueDescriptionDark]}>
                    {selectedVenue.description}
                  </Text>
                </View>
              )}
            </View>

            {/* Guest Count */}
            {selectedVenueId && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                  Guest Count
                </Text>
                <View style={[styles.guestInputContainer, isDarkMode && styles.guestInputContainerDark]}>
                  <Users size={scale(20)} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
                  <TextInput accessibilityLabel="Number of guests"
                    style={[styles.guestInput, isDarkMode && styles.guestInputDark]}
                    value={guestCount}
                    onChangeText={setGuestCount}
                    keyboardType="numeric"
                    placeholder="Enter number of guests"
                    placeholderTextColor={isDarkMode ? uiPalette.muted : uiPalette.lightMuted}
                    maxLength={3}
                  />
                  <Text style={[styles.guestHint, isDarkMode && styles.guestHintDark]}>
                    Max: {selectedVenue?.guestCapacity || 0}
                  </Text>
                </View>
              </View>
            )}

            {/* Optional Services */}
            {selectedVenueId && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                  Optional Services
                </Text>
                
                {[
                  { key: 'catering', state: catering, setState: setCatering, addon: WEDDING_ADDONS.catering, cost: WEDDING_ADDONS.catering.baseCostPerGuest * guestCountNum },
                  { key: 'photography', state: photography, setState: setPhotography, addon: WEDDING_ADDONS.photography, cost: WEDDING_ADDONS.photography.cost },
                  { key: 'music', state: music, setState: setMusic, addon: WEDDING_ADDONS.music, cost: WEDDING_ADDONS.music.cost },
                  { key: 'decorations', state: decorations, setState: setDecorations, addon: WEDDING_ADDONS.decorations, cost: WEDDING_ADDONS.decorations.cost },
                ].map(({ key, state, setState, addon, cost }) => (
                  <Pressable
                    key={key}
                    style={({ pressed }) => [styles.serviceOption, isDarkMode && styles.serviceOptionDark, pressed && { opacity: PRESSED_OPACITY }]}
                    onPress={() => setState(!state)}
                  >
                    <View style={[styles.checkbox, state && styles.checkboxChecked]}>
                      {state && <Check size={scale(12)} color={uiPalette.white} />}
                    </View>
                    <View style={styles.serviceInfo}>
                      <Text style={[styles.serviceName, isDarkMode && styles.serviceNameDark]}>
                        {addon.name}
                      </Text>
                      <Text style={[styles.serviceDescription, isDarkMode && styles.serviceDescriptionDark]}>
                        {addon.description}
                      </Text>
                    </View>
                    <Text style={[styles.serviceCost, isDarkMode && styles.serviceCostDark]}>
                      ${cost.toLocaleString('en-US')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {/* Cost Breakdown */}
            {selectedVenueId && totalCost > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, isDarkMode && styles.sectionTitleDark]}>
                  Cost Breakdown
                </Text>
                <View style={[styles.costBreakdown, isDarkMode && styles.costBreakdownDark]}>
                  <View style={styles.costRow}>
                    <Text style={[styles.costLabel, isDarkMode && styles.costLabelDark]}>Total cost:</Text>
                    <Text style={[styles.costValue, isDarkMode && styles.costValueDark]}>
                      ${totalCost.toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={styles.costRow}>
                    <Text style={[styles.costLabel, isDarkMode && styles.costLabelDark]}>Deposit (25%):</Text>
                    <Text style={[styles.costValue, isDarkMode && styles.costValueDark]}>
                      ${deposit.toLocaleString('en-US')}
                    </Text>
                  </View>
                  <View style={[styles.costRow, styles.costRowTotal]}>
                    <Text style={[styles.costLabel, isDarkMode && styles.costLabelDark]}>Due at Wedding:</Text>
                    <Text style={[styles.costValue, isDarkMode && styles.costValueDark]}>
                      ${(totalCost - deposit).toLocaleString('en-US')}
                    </Text>
                  </View>
                  {weddingBonus && (
                    <>
                      <View style={styles.costRow}>
                        <Text style={[styles.costLabel, isDarkMode && styles.costLabelDark]}>On the day:</Text>
                        <Text style={[styles.costValue, isDarkMode && styles.costValueDark]}>
                          +{weddingBonus.happiness} happiness · +{weddingBonus.reputation} rep
                        </Text>
                      </View>
                      <Text style={[styles.serviceDescription, isDarkMode && styles.serviceDescriptionDark]}>
                        Granted when the balance is paid on the wedding week. Add-ons raise happiness
                        and every 20 guests adds 1 reputation. A happier life gains less happiness.
                      </Text>
                    </>
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer, isDarkMode && styles.footerDark]}>
            <Pressable
              style={({ pressed }) => [styles.cancelButton, isDarkMode && styles.cancelButtonDark, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={onClose}
            >
              <Text style={[styles.cancelButtonText, isDarkMode && styles.cancelButtonTextDark]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.confirmButton, (!selectedVenueId || !canAfford) && styles.confirmButtonDisabled, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={handlePlanWedding}
              disabled={!selectedVenueId || !canAfford}
            >
              <View
                style={[
                  styles.confirmButtonGradient,
                  { backgroundColor: (!selectedVenueId || !canAfford) ? uiPalette.muted : accent.fill },
                ]}
              >
                <Heart size={scale(18)} color={uiPalette.white} />
                <Text style={styles.confirmButtonText}>Plan wedding</Text>
              </View>
            </Pressable>
          </View>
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
  overlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    alignItems: 'center',
    padding: scale(20),
  },
  container: {
    width: '100%',
    maxWidth: scale(500),
    height: '90%',
    maxHeight: scale(700),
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
    padding: scale(16),
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(colors.palette.black, 0.1),
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
  },
  title: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
  },
  titleDark: {
    color: uiPalette.paper,
  },
  closeButton: {
    padding: scale(4),
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scale(16),
    paddingVertical: scale(10),
    backgroundColor: uiPalette.lightSurface,
  },
  statsBarDark: {
    backgroundColor: uiPalette.slate,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
  },
  statText: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    fontWeight: '500',
  },
  textMuted: {
    color: uiPalette.muted,
  },
  moneyText: {
    fontSize: fontScale(13),
    color: accent.success,
    fontWeight: typography.weight.bold,
  },
  warningBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: scale(8),
    paddingVertical: scale(4),
    borderRadius: scale(8),
  },
  warningBadgeDark: {
    backgroundColor: '#7F1D1D',
  },
  warningText: {
    fontSize: fontScale(11),
    color: '#DC2626',
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: scale(16),
    paddingBottom: scale(20),
    flexGrow: 1,
  },
  partnerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    padding: scale(12),
    borderRadius: scale(12),
    backgroundColor: '#FEF3C7',
    marginBottom: scale(16),
  },
  partnerCardDark: {
    backgroundColor: '#78350F',
  },
  partnerName: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: '#92400E',
  },
  textDark: {
    color: uiPalette.paper,
  },
  section: {
    marginBottom: scale(24),
  },
  sectionTitle: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
    marginBottom: scale(12),
  },
  sectionTitleDark: {
    color: uiPalette.white,
  },
  venueScroll: {
    marginHorizontal: scale(-16),
    marginVertical: scale(8),
  },
  venueScrollContent: {
    paddingHorizontal: scale(16),
    paddingVertical: scale(4),
  },
  emptyState: {
    padding: scale(20),
    alignItems: 'flex-start',
    backgroundColor: uiPalette.lightSurface,
    borderRadius: scale(12),
  },
  emptyStateDark: {
    backgroundColor: uiPalette.slate,
  },
  emptyStateText: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
  },
  emptyStateTextDark: {
    color: uiPalette.muted,
  },
  venueCard: {
    width: scale(180),
    marginRight: scale(12),
  },
  venueCardSelected: {
    // Selection handled by border
  },
  venueCardContent: {
    padding: scale(16),
    borderRadius: scale(12),
    backgroundColor: uiPalette.paper,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    minHeight: scale(140),
    justifyContent: 'center',
  },
  venueCardContentDark: {
    backgroundColor: uiPalette.slate,
  },
  venueName: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: uiPalette.surface,
    marginTop: scale(8),
    textAlign: 'center',
  },
  venueNameDark: {
    color: uiPalette.white,
  },
  venueCapacity: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginTop: scale(4),
  },
  venueCapacityDark: {
    color: uiPalette.muted,
  },
  venueCost: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: accent.success,
    marginTop: scale(8),
  },
  venueCostDark: {
    color: colors.palette.successLight,
  },
  selectedBadge: {
    position: 'absolute',
    top: scale(8),
    right: scale(8),
    width: scale(24),
    height: scale(24),
    borderRadius: scale(12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  venueDescriptionCard: {
    marginTop: scale(12),
    padding: scale(12),
    borderRadius: scale(10),
    backgroundColor: uiPalette.lightSurface,
  },
  venueDescriptionCardDark: {
    backgroundColor: uiPalette.slate,
  },
  venueDescription: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    fontStyle: 'italic',
    lineHeight: fontScale(20),
  },
  venueDescriptionDark: {
    color: uiPalette.muted,
  },
  guestInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
    padding: scale(12),
    borderRadius: scale(12),
    backgroundColor: uiPalette.lightSurface,
    borderWidth: 1,
    borderColor: uiPalette.line,
  },
  guestInputContainerDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  guestInput: {
    flex: 1,
    fontSize: fontScale(16),
    color: uiPalette.surface,
  },
  guestInputDark: {
    color: uiPalette.white,
  },
  guestHint: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  guestHintDark: {
    color: uiPalette.muted,
  },
  serviceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: scale(12),
    borderRadius: scale(12),
    backgroundColor: uiPalette.paper,
    marginBottom: scale(8),
    borderWidth: 1,
    borderColor: uiPalette.line,
  },
  serviceOptionDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
  checkbox: {
    width: scale(20),
    height: scale(20),
    borderRadius: scale(6),
    borderWidth: 2,
    borderColor: uiPalette.muted,
    marginRight: scale(12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#EC4899',
    borderColor: '#EC4899',
  },
  serviceInfo: {
    flex: 1,
  },
  serviceName: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.surface,
    marginBottom: scale(2),
  },
  serviceNameDark: {
    color: uiPalette.white,
  },
  serviceDescription: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  serviceDescriptionDark: {
    color: uiPalette.muted,
  },
  serviceCost: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: accent.success,
  },
  serviceCostDark: {
    color: colors.palette.successLight,
  },
  costBreakdown: {
    padding: scale(16),
    borderRadius: scale(12),
    backgroundColor: uiPalette.lightSurface,
  },
  costBreakdownDark: {
    backgroundColor: uiPalette.slate,
  },
  costRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: scale(8),
  },
  costRowTotal: {
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.palette.black, 0.1),
    paddingTop: scale(8),
    marginTop: scale(4),
  },
  costLabel: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
  },
  costLabelDark: {
    color: uiPalette.muted,
  },
  costValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
    color: uiPalette.surface,
  },
  costValueDark: {
    color: uiPalette.white,
  },
  footer: {
    flexDirection: 'row',
    gap: scale(12),
    padding: scale(16),
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.palette.black, 0.1),
  },
  footerDark: {
    borderTopColor: colors.dark.border,
  },
  cancelButton: {
    flex: 1,
    padding: scale(14),
    borderRadius: scale(12),
    backgroundColor: uiPalette.lightSurface,
    alignItems: 'center',
  },
  cancelButtonDark: {
    backgroundColor: uiPalette.slate,
  },
  cancelButtonText: {
    fontSize: fontScale(16),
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
  confirmButtonDisabled: {
    opacity: 0.5,
  },
  confirmButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: scale(14),
    gap: scale(8),
  },
  confirmButtonText: {
    fontSize: fontScale(16),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
});
