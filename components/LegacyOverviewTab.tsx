import { colors, withAlpha, typography, radius } from '@/lib/config/theme';
import { useTheme } from '@/hooks/useTheme';
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Dimensions, Pressable } from 'react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { X, Users, BookOpen, Crown } from 'lucide-react-native';
import FamilyTreeModal from './FamilyTreeModal';
import MemoryBookModal from './MemoryBookModal';
import { getDynastyProgress } from '@/lib/legacy/dynasty';
import { geneticTraitViews } from '@/lib/legacy/genetics';
import { tier1Title, tier1Value, tier2 } from '@/lib/config/hierarchy';
import { fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const { width, height } = Dimensions.get('window');

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function LegacyOverviewTab({ visible, onClose }: Props) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  const legacyBonuses = useGameSelector((s) => s.legacyBonuses);
  const generationNumber = useGameSelector((s) => s.generationNumber);
  const activeTraits = useGameSelector((s) => s.activeTraits);
  const genes = useMemo(() => geneticTraitViews(activeTraits), [activeTraits]);
  const dynastyStats = useGameSelector((s) => s.dynastyStats);
  const { theme } = useTheme();
  // VIS2-24 / VIS2-32: one neutral family and the one brand accent. The hero
  // was a purple gradient slab, the rank bar violet and the cards slate grey.
  const brand = colors.palette.primaryLight;
  const [showTree, setShowTree] = useState(false);
  const [showMemories, setShowMemories] = useState(false);

  // The dynasty rank. `getDynastyTier` shipped with six ranks and ZERO
  // consumers - a working, persisted, cross-life progression score no player
  // had ever seen. This is its first readout.
  const dynasty = dynastyStats ? getDynastyProgress(dynastyStats) : null;
  const bonuses = legacyBonuses || { incomeMultiplier: 1, learningMultiplier: 1, reputationBonus: 0 };

  return (
    <Modal visible={visible} animationType={reducedMotion ? 'fade' : 'slide'} transparent onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={[styles.content, { backgroundColor: theme.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>
              Legacy & Lineage
            </Text>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Close">
              <X size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.scrollContainer}>
            {/* Generation Header */}
            <View style={[styles.genHeader, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <View>
                <Text style={[styles.genLabel, { color: theme.textSecondary }]}>Current generation</Text>
                <Text style={[styles.genValue, { color: theme.text }]}>{generationNumber || 1}</Text>
              </View>
              <Crown size={40} color={brand} />
            </View>

            {/* Dynasty rank - the cross-life ladder. */}
            {dynasty && (
              <View style={[styles.rankCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <View style={styles.rankHead}>
                  <Text style={[styles.rankTitle, { color: theme.text }]}>
                    {dynasty.rank.title}
                  </Text>
                  <Text style={[styles.rankScore, { color: theme.text }]}>
                    {dynasty.score.toLocaleString('en-US')}
                  </Text>
                </View>
                <Text style={[styles.rankDesc, { color: theme.textSecondary }]}>
                  {dynasty.rank.description}
                </Text>
                <View style={[styles.rankTrack, { backgroundColor: theme.surfaceInset }]}>
                  <View
                    style={[
                      styles.rankFill,
                      { backgroundColor: brand },
                      { width: `${Math.max(3, dynasty.progress * 100)}%` },
                    ]}
                  />
                </View>
                <Text style={[styles.rankDesc, { color: theme.textSecondary }]}>
                  {dynasty.next
                    ? `${(dynasty.next.minScore - dynasty.score).toLocaleString('en-US')} to ${dynasty.next.title}`
                    : 'The highest rank a family can reach.'}
                </Text>
              </View>
            )}

            {/* Quick Actions */}
            <View style={styles.actionGrid}>
              <Pressable accessibilityRole="button" 
                style={({ pressed }) => [styles.actionButton, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => setShowTree(true)}
              >
                <Users size={24} color={theme.textSecondary} />
                <Text style={[styles.actionText, { color: theme.text }]}>Family Tree</Text>
              </Pressable>
              
              <Pressable accessibilityRole="button" 
                style={({ pressed }) => [styles.actionButton, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => setShowMemories(true)}
              >
                <BookOpen size={24} color={theme.textSecondary} />
                <Text style={[styles.actionText, { color: theme.text }]}>Memories</Text>
              </Pressable>
            </View>

            {/* SOC-5: an heir's genes, written into `activeTraits` at the
                handover. Shown from generation 2 on: a founder's genes apply to
                nothing (the retired Legacy Pass capstone's `strong_constitution`
                is passed on, not applied). Copy generated from the effects. */}
            {(generationNumber || 1) > 1 && (
              <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Genetic Traits</Text>
                {genes.length === 0 ? (
                  <Text style={[styles.bonusLabel, { color: theme.textSecondary }]}>No inherited traits.</Text>
                ) : (
                  genes.map((trait) => (
                    <View key={trait.id} style={styles.geneRow}>
                      <Text style={[styles.geneName, { color: theme.text }]}>{trait.name}</Text>
                      <Text style={[styles.bonusLabel, { color: theme.textSecondary }]}>{trait.lines.join(' · ')}</Text>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Legacy Bonuses */}
            <View style={[styles.section, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Inherited Bonuses</Text>
              <View style={styles.bonusRow}>
                <View style={styles.bonusItem}>
                  <Text style={[styles.bonusLabel, { color: theme.textSecondary }]}>Income</Text>
                  <Text style={[styles.bonusValue, { color: theme.text }]}>
                    +{(bonuses.incomeMultiplier * 100 - 100).toFixed(1)}%
                  </Text>
                </View>
                <View style={styles.bonusItem}>
                  <Text style={[styles.bonusLabel, { color: theme.textSecondary }]}>Learning</Text>
                  <Text style={[styles.bonusValue, { color: theme.text }]}>
                    +{(bonuses.learningMultiplier * 100 - 100).toFixed(1)}%
                  </Text>
                </View>
                <View style={styles.bonusItem}>
                  <Text style={[styles.bonusLabel, { color: theme.textSecondary }]}>Reputation</Text>
                  <Text style={[styles.bonusValue, { color: theme.text }]}>
                    +{bonuses.reputationBonus}
                  </Text>
                </View>
              </View>
            </View>

          </ScrollView>
        </View>

        {/* Nested Modals */}
        <FamilyTreeModal visible={showTree} onClose={() => setShowTree(false)} />
        <MemoryBookModal visible={showMemories} onClose={() => setShowMemories(false)} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: withAlpha(colors.palette.black, 0.5),
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: width * 0.95,
    height: height * 0.85,
    borderRadius: responsiveBorderRadius['2xl'],
    padding: 20,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    ...tier1Title,
  },
  closeButton: {
    padding: 5,
  },
  scrollContainer: {
    flex: 1,
  },
  genHeader: {
    padding: 20,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  genLabel: {
    fontSize: fontScale(14),
    fontWeight: '600',
    marginBottom: 4,
  },
  genValue: {
    ...tier1Value,
  },
  rankCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: radius.card,
    // Full border on all four sides - a one-sided coloured stripe is banned
    // app-wide (Hard Rule #7).
    borderWidth: 1,
  },
  rankHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rankTitle: { ...tier2 },
  rankScore: { fontSize: fontScale(15), fontWeight: typography.weight.bold, fontVariant: ['tabular-nums'] },
  rankDesc: { fontSize: fontScale(12), marginTop: 4 },
  rankTrack: {
    height: 8,
    borderRadius: responsiveBorderRadius.sm,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 6,
  },
  rankFill: { height: '100%', borderRadius: responsiveBorderRadius.sm },
  actionGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  actionButton: {
    flex: 1,
    padding: 16,
    borderRadius: radius.card,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
  },
  actionText: {
    fontWeight: '600',
  },
  section: {
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    ...tier2,
    marginBottom: 12,
  },
  bonusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bonusItem: {
    alignItems: 'center',
  },
  bonusLabel: {
    fontSize: fontScale(12),
    marginBottom: 4,
  },
  bonusValue: {
    ...tier2,
  },
  geneRow: {
    marginBottom: 8,
  },
  geneName: {
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
  },
});


