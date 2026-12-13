import { uiPalette, accent, colors, withAlpha, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * Ring selection for marriage proposals.
 *
 * Surfaces the engagement-ring catalog (lib/dating/engagementRings) that the
 * canonical proposeMarriage action prices in - the previous UI propose flow
 * charged a flat $5,000 and never offered a ring at all.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, Pressable } from 'react-native';
import { X, Gem, Heart } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { safeSettings } from '@/utils/safeGameState';
import {
  ENGAGEMENT_RINGS,
  calculateProposalSuccessRate,
  getTierColor,
} from '@/lib/dating/engagementRings';
import { scale, fontScale } from '@/utils/scaling';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';
import { useReducedMotion } from '@/hooks/useReducedMotion';

interface RingSelectionModalProps {
  visible: boolean;
  onClose: () => void;
  partnerName: string;
  relationshipScore: number;
  datesCount: number;
  livingTogether: boolean;
  /** Called with the chosen ring id; the caller runs proposeMarriage. */
  onPropose: (ringId: string) => void;
}

export default function RingSelectionModal({
  visible,
  onClose,
  partnerName,
  relationshipScore,
  datesCount,
  livingTogether,
  onPropose,
}: RingSelectionModalProps) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const { gameState } = useGame();
  const settings = safeSettings(gameState);
  const darkMode = settings?.darkMode ?? false;
  const money = gameState.stats?.money ?? 0;

  const [selectedRingId, setSelectedRingId] = useState<string | null>(null);

  const rings = useMemo(
    () =>
      ENGAGEMENT_RINGS.map((ring) => ({
        ring,
        affordable: money >= ring.price,
        successRate: calculateProposalSuccessRate(relationshipScore, ring, datesCount, livingTogether),
      })),
    [money, relationshipScore, datesCount, livingTogether]
  );

  const selected = rings.find((r) => r.ring.id === selectedRingId);

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.content, darkMode && styles.contentDark]}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Gem size={22} color="#8B5CF6" />
              <Text style={[styles.title, darkMode && styles.textDark]}>Choose a ring</Text>
            </View>
            <Pressable onPress={onClose} {...CLOSE_BUTTON_A11Y} hitSlop={hitSlopToMinTarget(24)} style={({ pressed }) => pressed && { opacity: PRESSED_OPACITY }}>
              <X size={24} color={darkMode ? uiPalette.paper : uiPalette.navy} />
            </Pressable>
          </View>

          <Text style={[styles.subtitle, darkMode && styles.textMuted]}>
            Proposing to {partnerName} - the ring affects your chances of a “yes”.
          </Text>

          <ScrollView style={[styles.list, { flexShrink: 1 }]} showsVerticalScrollIndicator={false}>
            {rings.map(({ ring, affordable, successRate }) => {
              const isSelected = ring.id === selectedRingId;
              return (
                <Pressable
                  key={ring.id}
                  disabled={!affordable}
                  onPress={() => setSelectedRingId(ring.id)}
                  style={({ pressed }) => [styles.ringCard,
                    darkMode && styles.ringCardDark,
                    isSelected && { borderColor: getTierColor(ring.qualityTier), borderWidth: 2 },
                    !affordable && styles.ringCardDisabled, pressed && { opacity: PRESSED_OPACITY }]}
                >
                  <View style={[styles.tierDot, { backgroundColor: getTierColor(ring.qualityTier) }]} />
                  <View style={styles.ringInfo}>
                    <Text style={[styles.ringName, darkMode && styles.textDark]}>{ring.name}</Text>
                    <Text style={[styles.ringDescription, darkMode && styles.textMuted]} numberOfLines={2}>
                      {ring.description}
                    </Text>
                    <View style={styles.ringStatsRow}>
                      <Text style={[styles.ringPrice, !affordable && styles.priceUnaffordable]}>
                        ${ring.price.toLocaleString('en-US')}
                      </Text>
                      <View style={styles.successChip}>
                        <Heart size={12} color="#EC4899" />
                        <Text style={styles.successText}>{Math.round(successRate)}% yes</Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            disabled={!selected}
            onPress={() => {
              if (selected) onPropose(selected.ring.id);
            }}
            style={({ pressed }) => [styles.proposeButton, !selected && { opacity: 0.5 }, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <View style={[styles.proposeGradient, { backgroundColor: selected ? accent.fill : uiPalette.lightMuted }]}>
              <Gem size={18} color={uiPalette.white} />
              <Text style={styles.proposeText}>
                {selected
                  ? `Propose with ${selected.ring.name} ($${selected.ring.price.toLocaleString('en-US')})`
                  : 'Select a ring'}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.55),
    justifyContent: 'flex-end',
  },
  content: {
    maxHeight: '85%',
    backgroundColor: uiPalette.white,
    borderTopLeftRadius: scale(24),
    borderTopRightRadius: scale(24),
    padding: scale(20),
    ...getPlatformShadows(6, 0.25, 4, 14),
  },
  contentDark: {
    backgroundColor: uiPalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scale(4),
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
  },
  title: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
  },
  subtitle: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
    marginBottom: scale(12),
  },
  list: {
    marginBottom: scale(12),
  },
  ringCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: uiPalette.paper,
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: uiPalette.line,
    padding: scale(12),
    marginBottom: scale(8),
  },
  ringCardDark: {
    backgroundColor: uiPalette.navy,
    borderColor: uiPalette.slate,
  },
  ringCardDisabled: {
    opacity: 0.45,
  },
  tierDot: {
    width: scale(10),
    height: scale(10),
    borderRadius: scale(5),
    marginRight: scale(10),
  },
  ringInfo: {
    flex: 1,
  },
  ringName: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.navy,
  },
  ringDescription: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    marginTop: scale(2),
  },
  ringStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scale(6),
  },
  ringPrice: {
    fontSize: fontScale(13),
    fontWeight: typography.weight.bold,
    color: accent.success,
  },
  priceUnaffordable: {
    color: accent.dangerText,
  },
  successChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
    backgroundColor: 'rgba(236, 72, 153, 0.1)',
    paddingHorizontal: scale(8),
    paddingVertical: scale(2),
    borderRadius: scale(8),
  },
  successText: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: '#EC4899',
  },
  proposeButton: {
    borderRadius: scale(12),
    overflow: 'hidden',
  },
  proposeGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(8),
    paddingVertical: scale(14),
  },
  proposeText: {
    color: uiPalette.white,
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
  },
  textDark: {
    color: uiPalette.paper,
  },
  textMuted: {
    color: uiPalette.muted,
  },
});
