import { uiPalette, typography, colors, accent, radius } from '@/lib/config/theme';
import React, { useState, useMemo } from 'react';
import { scale, fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { View, Text, SectionList, StyleSheet, Dimensions, Pressable } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { FamilyTree, FamilyMemberNode } from '@/lib/legacy/familyTree';
import { X } from 'lucide-react-native';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import Sheet from '@/components/ui/Sheet';
import { PRESSED_OPACITY } from '@/lib/config/motion';

const { width, height } = Dimensions.get('window');

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function FamilyTreeModal({ visible, onClose }: Props) {
  const familyTreeData = useGameSelector((s) => s.familyTreeData);
  const settings = useGameSelector((s) => safeSettings(s), shallowEqual);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  // Reconstruct tree from data
  const tree = useMemo(() => {
    if (!familyTreeData) return null;
    const t = new FamilyTree(familyTreeData.lineageId);
    t.members = familyTreeData.members;
    return t;
  }, [familyTreeData]);

  // Group members by generation
  const generations = useMemo(() => {
    if (!tree) return [];
    const gens: Record<number, FamilyMemberNode[]> = {};
    Object.values(tree.members).forEach(member => {
      if (!gens[member.generation]) gens[member.generation] = [];
      gens[member.generation].push(member);
    });
    
    return Object.entries(gens)
      .sort((a, b) => Number(a[0]) - Number(b[0])) // Sort by generation ascending (1, 2, 3...)
      .map(([gen, members]) => ({
        gen: Number(gen),
        title: `Generation ${gen}`,
        data: members.sort((a, b) => a.birthYear - b.birthYear),
      }));
  }, [tree]);

  const renderMemberNode = (member: FamilyMemberNode) => {
    const isSelected = selectedMemberId === member.id;
    
    return (
      <Pressable accessibilityRole="button"
        key={member.id}
        style={({ pressed }) => [styles.nodeContainer,
          isSelected && styles.nodeSelected,
          settings.darkMode ? styles.nodeDark : styles.nodeLight, pressed && { opacity: PRESSED_OPACITY }]}
        onPress={() => setSelectedMemberId(isSelected ? null : member.id)}
      >
        <View style={styles.avatarContainer}>
          {/* A dead ancestor is drawn at the age they died; the living at a
              default adult age. One component either way - the branch is only
              about which age to pass. */}
          <CharacterAvatar
            seed={member.id}
            sex={member.gender}
            age={member.deathYear ? member.deathYear - member.birthYear : 25}
            size={40}
          />
        </View>
        <View style={styles.nodeInfo}>
          <Text style={[styles.nodeName, settings.darkMode && styles.textDark]}>
            {member.firstName} {member.lastName}
          </Text>
          <Text style={[styles.nodeDetails, settings.darkMode && styles.textDarkSecondary]}>
            {member.birthYear} - {member.deathYear || 'Present'}
          </Text>
        </View>
        
        {isSelected && (
          <View style={styles.expandedDetails}>
             <Text style={[styles.detailText, settings.darkMode && styles.textDarkSecondary]}>
               Net Worth: ${member.netWorth?.toLocaleString('en-US') || 0}
             </Text>
             <Text style={[styles.detailText, settings.darkMode && styles.textDarkSecondary]}>
               Occupation: {member.occupation || 'Unknown'}
             </Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    // Sheet owns scrim, surface and motion (Stage 2 S2D). Back and the X
    // close; a tap outside never did. The list virtualizes itself.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="center"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      containerStyle={styles.content}
      testID="family-tree-sheet"
    >
    <View style={styles.header}>
      <Text style={[styles.title, settings.darkMode && styles.textDark]}>
        Family Tree
      </Text>
      <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.closeButton, minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]}
          hitSlop={hitSlopToMinTarget(scale(24))}
          {...CLOSE_BUTTON_A11Y}
        >
        <X size={24} color={settings.darkMode ? uiPalette.white : colors.palette.black} />
      </Pressable>
    </View>

    {/* C-2: Virtualized with SectionList to prevent OOM on large family trees */}
    {generations.length === 0 ? (
      <View style={[styles.scrollContainer, styles.emptyState]}>
        <Text style={[styles.emptyText, settings.darkMode && styles.textDarkSecondary]}>
          No family history yet.
        </Text>
      </View>
    ) : (
      <SectionList
        style={styles.scrollContainer}
        sections={generations}
        keyExtractor={(item) => item.id}
        initialNumToRender={15}
        maxToRenderPerBatch={10}
        windowSize={5}
        renderSectionHeader={({ section }) => (
          <View style={styles.generationLabel}>
            <Text style={[styles.genText, settings.darkMode && styles.textDark]}>
              {section.title}
            </Text>
            <View style={styles.line} />
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.membersGrid}>
            {renderMemberNode(item)}
          </View>
        )}
      />
    )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // Layout only: the Sheet owns fill, border, radius and shadow.
  content: {
    width: width * 0.95,
    height: height * 0.85,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    ...tier1Title,
    color: uiPalette.navy,
  },
  closeButton: {
    padding: 5,
  },
  scrollContainer: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
    marginTop: 100,
  },
  emptyText: {
    fontSize: fontScale(16),
    color: uiPalette.lightMuted,
  },
  generationLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  genText: {
    fontSize: fontScale(14),
    fontWeight: typography.weight.bold,
    color: uiPalette.lightSecondary,
    marginRight: 10,
    width: 100,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: uiPalette.lightSecondary,
  },
  membersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  nodeContainer: {
    width: '48%', // 2 columns
    backgroundColor: uiPalette.white,
    borderRadius: responsiveBorderRadius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: uiPalette.line,
    marginBottom: 8,
  },
  nodeSelected: {
    borderColor: accent.info,
    backgroundColor: '#EFF6FF',
  },
  nodeLight: {
    backgroundColor: uiPalette.white,
  },
  avatarContainer: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: uiPalette.slate,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  nodeInfo: {
    flex: 1,
  },
  nodeName: {
    ...tier2,
    color: uiPalette.navy,
  },
  nodeDetails: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
  },
  expandedDetails: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: uiPalette.lightSecondary,
  },
  detailText: {
    fontSize: fontScale(12),
    color: uiPalette.lightSecondary,
    marginBottom: 2,
  },
  textDark: {
    color: uiPalette.white,
  },
  textDarkSecondary: {
    color: uiPalette.muted,
  },
  nodeDark: {
    backgroundColor: uiPalette.slate,
    borderColor: uiPalette.lightSecondary,
  },
});
