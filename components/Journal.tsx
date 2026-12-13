import { uiPalette, accent, colors, financeColors, withAlpha, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * Journal Component
 * 
 * Full-featured life diary system with categories, search, timeline,
 * and detailed entry views
 */
import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, FlatList, TextInput, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import {
  BookOpen,
  Search,
  Filter,
  Briefcase,
  Heart,
  Trophy,
  Plane,
  Users,
  AlertTriangle,
  Activity,
  X,
  ChevronRight,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { safeSettings } from "@/utils/safeGameState";
import { JournalEntry } from '@/contexts/game/types';
import { scale, fontScale } from '@/utils/scaling';
import { minTouchTargetStyle } from '@/utils/touchTargets';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { getPlatformShadows } from '@/utils/glassmorphismStyles';

type JournalCategory = 'all' | 'career' | 'relationship' | 'achievement' | 'travel' | 'family' | 'crime' | 'health' | 'other';

interface CategoryInfo {
  id: JournalCategory;
  label: string;
  icon: any;
  color: string;
  bgColor: string;
}

const CATEGORIES: CategoryInfo[] = [
  { id: 'all', label: 'All', icon: BookOpen, color: colors.palette.gems, bgColor: '#EEF2FF' },
  { id: 'career', label: 'Career', icon: Briefcase, color: accent.info, bgColor: '#DBEAFE' },
  { id: 'relationship', label: 'Relationships', icon: Heart, color: '#EC4899', bgColor: '#FCE7F3' },
  { id: 'achievement', label: 'Achievements', icon: Trophy, color: accent.warning, bgColor: '#FEF3C7' },
  { id: 'travel', label: 'Travel', icon: Plane, color: '#8B5CF6', bgColor: '#EDE9FE' },
  { id: 'family', label: 'Family', icon: Users, color: accent.success, bgColor: '#D1FAE5' },
  { id: 'crime', label: 'Crime', icon: AlertTriangle, color: accent.danger, bgColor: '#FEE2E2' },
  { id: 'health', label: 'Health', icon: Activity, color: '#14B8A6', bgColor: '#CCFBF1' },
];

// Helper to determine category from entry content
function getCategoryFromEntry(entry: JournalEntry): JournalCategory {
  const title = entry.title.toLowerCase();
  const details = (entry.details || '').toLowerCase();
  const combined = title + ' ' + details;

  if (combined.includes('job') || combined.includes('work') || combined.includes('career') || combined.includes('promoted') || combined.includes('hired') || combined.includes('salary')) {
    return 'career';
  }
  if (combined.includes('relationship') || combined.includes('dating') || combined.includes('married') || combined.includes('partner') || combined.includes('love') || combined.includes('broke up')) {
    return 'relationship';
  }
  if (combined.includes('achievement') || combined.includes('unlocked') || combined.includes('completed') || combined.includes('milestone')) {
    return 'achievement';
  }
  if (combined.includes('travel') || combined.includes('visited') || combined.includes('trip') || combined.includes('vacation') || combined.includes('country')) {
    return 'travel';
  }
  if (combined.includes('family') || combined.includes('child') || combined.includes('baby') || combined.includes('parent') || combined.includes('heir')) {
    return 'family';
  }
  if (combined.includes('crime') || combined.includes('jail') || combined.includes('arrested') || combined.includes('steal') || combined.includes('hack')) {
    return 'crime';
  }
  if (combined.includes('health') || combined.includes('sick') || combined.includes('hospital') || combined.includes('died') || combined.includes('disease')) {
    return 'health';
  }
  return 'other';
}

interface JournalProps {
  compact?: boolean;
  /** Bottom padding for the entry list (e.g. the home-indicator inset). */
  bottomInset?: number;
}

export default function Journal({ compact = false, bottomInset }: JournalProps) {
  const settings = useGameSelector((s) => safeSettings(s), shallowEqual);
  const entries = useGameSelector((s) => s.journal) || [];
  // `atWeek` is the ABSOLUTE weeksLived, seeded from the starting age, so an
  // age-25 start showed its first entry as "Week 365" / "Year 8" while the HUD
  // said week 1 (CLAUDE.md §4.2). Labels count from the start of this life.
  const lifeStartWeek = useGameSelector((s) => s.lifeStartWeek);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<JournalCategory>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Add category to each entry
  const categorizedEntries = useMemo(() => {
    return entries.map(entry => ({
      ...entry,
      category: getCategoryFromEntry(entry),
    }));
  }, [entries]);

  // Filter and sort entries
  const filteredEntries = useMemo(() => {
    let result = [...categorizedEntries];

    // Filter by category
    if (selectedCategory !== 'all') {
      result = result.filter(entry => entry.category === selectedCategory);
    }

    // Filter by search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        entry =>
          entry.title.toLowerCase().includes(query) ||
          (entry.details || '').toLowerCase().includes(query)
      );
    }

    // Sort
    result.sort((a, b) => {
      const aWeek = a.atWeek || 0;
      const bWeek = b.atWeek || 0;
      return sortOrder === 'newest' ? bWeek - aWeek : aWeek - bWeek;
    });

    return result;
  }, [categorizedEntries, selectedCategory, searchQuery, sortOrder]);

  // Statistics
  const stats = useMemo(() => {
    const byCategory: Record<string, number> = {};
    categorizedEntries.forEach(entry => {
      byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
    });
    return {
      total: categorizedEntries.length,
      byCategory,
    };
  }, [categorizedEntries]);

  const getCategoryInfo = useCallback((categoryId: JournalCategory): CategoryInfo => {
    return CATEGORIES.find(c => c.id === categoryId) || CATEGORIES[0];
  }, []);

  const formatWeek = useCallback((week: number) => {
    const rel = weeksSinceLifeStart(week, lifeStartWeek);
    const year = Math.floor(rel / WEEKS_PER_YEAR) + 1;
    const weekInYear = (rel % WEEKS_PER_YEAR) + 1;
    return `Year ${year}, Week ${weekInYear}`;
  }, [lifeStartWeek]);

  // Compact view for embedding
  if (compact) {
    return (
      <View style={[styles.compactContainer, settings.darkMode && styles.containerDark]}>
        <View style={styles.compactHeader}>
          <BookOpen size={18} color={settings.darkMode ? financeColors.investment : colors.palette.gems} />
          <Text style={[styles.compactTitle, settings.darkMode && styles.textDark]}>
            Journal
          </Text>
          <View style={styles.compactBadge}>
            <Text style={styles.compactBadgeText}>{entries.length}</Text>
          </View>
        </View>
        {entries.length === 0 ? (
          <Text style={[styles.emptyText, settings.darkMode && styles.textMuted]}>
            No journal entries yet. Your life events will be recorded here.
          </Text>
        ) : (
          <View style={styles.compactEntries}>
            {filteredEntries.slice(0, 3).map(entry => {
              const categoryInfo = getCategoryInfo(entry.category);
              const CategoryIcon = categoryInfo.icon;
              return (
                <Pressable accessibilityRole="button"
                  key={entry.id}
                  style={({ pressed }) => [styles.compactEntry, settings.darkMode && styles.compactEntryDark, pressed && { opacity: PRESSED_OPACITY }]}
                  onPress={() => setSelectedEntry(entry)}
                >
                  <View style={[styles.compactIconContainer, { backgroundColor: settings.darkMode ? withAlpha(categoryInfo.color, 0.19) : categoryInfo.bgColor }]}>
                    <CategoryIcon size={14} color={categoryInfo.color} />
                  </View>
                  <View style={styles.compactEntryContent}>
                    <Text style={[styles.compactEntryTitle, settings.darkMode && styles.textDark]} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text style={[styles.compactEntryMeta, settings.darkMode && styles.textMuted]}>
                      {formatLifeWeek(entry.atWeek, lifeStartWeek)}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={settings.darkMode ? uiPalette.muted : uiPalette.muted} />
                </Pressable>
              );
            })}
            {entries.length > 3 && (
              <Text style={[styles.moreEntriesText, settings.darkMode && styles.textMuted]}>
                +{entries.length - 3} more entries
              </Text>
            )}
          </View>
        )}
        {renderEntryModal()}
      </View>
    );
  }

  // Render entry detail modal
  function renderEntryModal() {
    if (!selectedEntry) return null;

    const categoryInfo = getCategoryInfo((selectedEntry as any).category || 'other');
    const CategoryIcon = categoryInfo.icon;

    return (
      // Sheet owns scrim, surface and motion (Stage 2 S2D). Back and the X
      // close; a tap outside never did.
      <Sheet
        visible={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
        variant="center"
        hideCloseButton
        dismissOnScrim={false}
        scrollable={false}
        flush
        maxHeightFraction={0.8}
        containerStyle={styles.modalContent}
        testID="journal-entry-sheet"
      >
        {/* Header */}
        <View style={[styles.modalHeader, { backgroundColor: categoryInfo.color }]}>
          <View style={styles.modalHeaderContent}>
            <CategoryIcon size={28} color={uiPalette.white} />
            <View style={styles.modalHeaderText}>
              <Text style={styles.modalTitle}>{selectedEntry.title}</Text>
              <Text style={styles.modalMeta}>
                {formatWeek(selectedEntry.atWeek || 0)}
              </Text>
            </View>
          </View>
          <Pressable
            style={({ pressed }) => [styles.modalCloseButton, pressed && { opacity: PRESSED_OPACITY }]}
            onPress={() => setSelectedEntry(null)}
            accessibilityRole="button"
            accessibilityLabel="Close entry"
          >
            <X size={24} color={uiPalette.white} />
          </Pressable>
        </View>

        {/* Content */}
        <ScrollView style={styles.modalBody}>
          <Text style={[styles.modalDetails, settings.darkMode && styles.textDark]}>
            {selectedEntry.details || 'No additional details.'}
          </Text>

          {/* Category Badge */}
          <View style={styles.modalCategorySection}>
            <Text style={[styles.modalSectionLabel, settings.darkMode && styles.textMuted]}>
              Category
            </Text>
            <View style={[styles.categoryBadge, { backgroundColor: settings.darkMode ? withAlpha(categoryInfo.color, 0.19) : categoryInfo.bgColor }]}>
              <CategoryIcon size={14} color={categoryInfo.color} />
              <Text style={[styles.categoryBadgeText, { color: categoryInfo.color }]}>
                {categoryInfo.label}
              </Text>
            </View>
          </View>
        </ScrollView>
      </Sheet>
    );
  }

  // Full view
  return (
    <View style={[styles.container, settings.darkMode && styles.containerDark]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <BookOpen size={24} color={settings.darkMode ? financeColors.investment : colors.palette.gems} />
          <Text style={[styles.title, settings.darkMode && styles.textDark]}>
            Life Journal
          </Text>
        </View>
        <View style={[styles.headerStats, settings.darkMode && styles.headerStatsDark]}>
          <Text style={[styles.statsText, settings.darkMode && styles.statsTextDark]}>
            {stats.total} entries
          </Text>
        </View>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchContainer, settings.darkMode && styles.searchContainerDark]}>
        <Search size={18} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />
        <TextInput accessibilityLabel="Search entries"
          style={[styles.searchInput, settings.darkMode && styles.searchInputDark]}
          placeholder="Search entries..."
          placeholderTextColor={settings.darkMode ? uiPalette.muted : uiPalette.muted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        <Pressable
          style={({ pressed }) => [styles.filterButton, pressed && { opacity: PRESSED_OPACITY }]}
          onPress={() => setShowFilters(!showFilters)}
          accessibilityRole="button"
          accessibilityLabel="Filter entries by category"
          accessibilityState={{ expanded: showFilters }}
        >
          <Filter size={18} color={showFilters ? colors.palette.gems : (settings.darkMode ? uiPalette.muted : uiPalette.lightMuted)} />
        </Pressable>
      </View>

      {/* Category Filters */}
      {showFilters && (
        <View style={styles.filtersSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
            {CATEGORIES.map(category => {
              const CategoryIcon = category.icon;
              const isActive = selectedCategory === category.id;
              const count = category.id === 'all' ? stats.total : (stats.byCategory[category.id] || 0);

              return (
                <Pressable accessibilityRole="button"
                  key={category.id}
                  style={({ pressed }) => [
                    styles.categoryChip,
                    isActive && { backgroundColor: category.color },
                    !isActive && settings.darkMode && styles.categoryChipDark, pressed && { opacity: PRESSED_OPACITY }]}
                  onPress={() => setSelectedCategory(category.id)}
                >
                  <CategoryIcon size={14} color={isActive ? uiPalette.white : category.color} />
                  <Text style={[
                    styles.categoryChipText,
                    isActive && styles.categoryChipTextActive,
                    !isActive && settings.darkMode && styles.textMuted,
                  ]}>
                    {category.label} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Sort Control */}
          <Pressable accessibilityRole="button"
            style={({ pressed }) => [styles.sortButton, pressed && { opacity: PRESSED_OPACITY }]}
            onPress={() => setSortOrder(sortOrder === 'newest' ? 'oldest' : 'newest')}
          >
            <Clock size={14} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />
            <Text style={[styles.sortButtonText, settings.darkMode && styles.textMuted]}>
              {sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}
            </Text>
            {sortOrder === 'newest' ? (
              <ChevronDown size={14} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />
            ) : (
              <ChevronUp size={14} color={settings.darkMode ? uiPalette.muted : uiPalette.lightMuted} />
            )}
          </Pressable>
        </View>
      )}

      {/* Entries List - C-1: Virtualized with FlatList to prevent OOM on large journals */}
      {filteredEntries.length === 0 ? (
        <View style={[styles.entriesContainer, styles.emptyState]}>
          <BookOpen size={48} color={settings.darkMode ? uiPalette.lightSecondary : uiPalette.secondary} />
          <Text style={[styles.emptyStateTitle, settings.darkMode && styles.textDark]}>
            {searchQuery || selectedCategory !== 'all'
              ? 'No matching entries'
              : 'No journal entries yet'}
          </Text>
          <Text style={[styles.emptyStateText, settings.darkMode && styles.textMuted]}>
            {searchQuery || selectedCategory !== 'all'
              ? 'Try adjusting your filters or search query'
              : 'Your life events will be recorded here as you play.'}
          </Text>
        </View>
      ) : (
        <FlatList
          style={styles.entriesContainer}
          contentContainerStyle={bottomInset ? { paddingBottom: bottomInset } : undefined}
          data={filteredEntries}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          initialNumToRender={20}
          maxToRenderPerBatch={15}
          windowSize={7}
          renderItem={({ item: entry, index }) => {
            const categoryInfo = getCategoryInfo(entry.category);
            const CategoryIcon = categoryInfo.icon;

            // Check if we should show a date separator
            const prevEntry = index > 0 ? filteredEntries[index - 1] : null;
            const currentYear = Math.floor((entry.atWeek || 0) / WEEKS_PER_YEAR) + 1;
            const prevYear = prevEntry ? Math.floor((prevEntry.atWeek || 0) / WEEKS_PER_YEAR) + 1 : null;
            const showYearSeparator = currentYear !== prevYear;

            return (
              <View>
                {showYearSeparator && (
                  <View style={styles.yearSeparator}>
                    <View style={[styles.yearLine, settings.darkMode && styles.yearLineDark]} />
                    <Text style={[styles.yearText, settings.darkMode && styles.textMuted]}>
                      Year {currentYear}
                    </Text>
                    <View style={[styles.yearLine, settings.darkMode && styles.yearLineDark]} />
                  </View>
                )}
                <Pressable accessibilityRole="button"
                  style={({ pressed }) => [styles.entryCard, settings.darkMode && styles.entryCardDark, pressed && { opacity: PRESSED_OPACITY }]}
                  onPress={() => setSelectedEntry(entry)}
                >
                  {/* Timeline dot */}
                  <View style={styles.timelineDot}>
                    <View style={[styles.dot, { backgroundColor: categoryInfo.color }]} />
                    {index < filteredEntries.length - 1 && (
                      <View style={[styles.timelineLine, settings.darkMode && styles.timelineLineDark]} />
                    )}
                  </View>

                  {/* Entry content */}
                  <View style={styles.entryContent}>
                    <View style={styles.entryHeader}>
                      <View style={[styles.entryIconContainer, { backgroundColor: settings.darkMode ? withAlpha(categoryInfo.color, 0.19) : categoryInfo.bgColor }]}>
                        <CategoryIcon size={16} color={categoryInfo.color} />
                      </View>
                      <View style={styles.entryHeaderText}>
                        <Text style={[styles.entryTitle, settings.darkMode && styles.textDark]}>
                          {entry.title}
                        </Text>
                        <Text style={[styles.entryMeta, settings.darkMode && styles.textMuted]}>
                          {formatLifeWeek(entry.atWeek, lifeStartWeek)}
                        </Text>
                      </View>
                    </View>
                    {entry.details && (
                      <Text
                        style={[styles.entryDetails, settings.darkMode && styles.textMuted]}
                        numberOfLines={2}
                      >
                        {entry.details}
                      </Text>
                    )}
                  </View>
                </Pressable>
              </View>
            );
          }}
        />
      )}

      {renderEntryModal()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: uiPalette.white,
    borderRadius: scale(16),
    overflow: 'hidden',
    ...getPlatformShadows(6, 0.25, 4, 14),
  },
  containerDark: {
    backgroundColor: uiPalette.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: scale(16),
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.lightSecondary,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    color: uiPalette.navy,
    marginLeft: scale(10),
  },
  headerStats: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: scale(10),
    paddingVertical: scale(4),
    borderRadius: scale(12),
  },
  statsText: {
    fontSize: fontScale(12),
    color: colors.palette.gems,
    fontWeight: '600',
  },
  // Dark mode: a tinted chip with accent text. The light chip (#EEF2FF) used
  // to stay in dark mode with slate text on it, about 2.4:1 contrast (CMP-17).
  headerStatsDark: {
    backgroundColor: withAlpha(financeColors.investment, 0.16),
  },
  statsTextDark: {
    color: '#C4B5FD',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: scale(16),
    marginBottom: scale(8),
    backgroundColor: uiPalette.lightSurface,
    borderRadius: scale(12),
    paddingHorizontal: scale(12),
    paddingVertical: scale(10),
  },
  searchContainerDark: {
    backgroundColor: uiPalette.slate,
  },
  searchInput: {
    flex: 1,
    fontSize: fontScale(14),
    color: uiPalette.navy,
    marginLeft: scale(10),
    marginRight: scale(10),
  },
  searchInputDark: {
    color: uiPalette.paper,
  },
  // A11Y-10: 26 pt -> the 44 pt minimum.
  filterButton: {
    padding: scale(4),
    ...minTouchTargetStyle,
  },
  filtersSection: {
    paddingHorizontal: scale(16),
    marginBottom: scale(8),
  },
  categoriesScroll: {
    paddingVertical: scale(8),
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: uiPalette.lightSurface,
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    borderRadius: scale(20),
    marginRight: scale(8),
  },
  categoryChipDark: {
    backgroundColor: uiPalette.slate,
  },
  categoryChipText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.lightSecondary,
    marginLeft: scale(6),
  },
  categoryChipTextActive: {
    color: uiPalette.white,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    marginTop: scale(8),
  },
  sortButtonText: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginHorizontal: scale(4),
  },
  entriesContainer: {
    flex: 1,
    paddingHorizontal: scale(16),
  },
  yearSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: scale(16),
  },
  yearLine: {
    flex: 1,
    height: 1,
    backgroundColor: uiPalette.line,
  },
  yearLineDark: {
    backgroundColor: uiPalette.slate,
  },
  yearText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.lightMuted,
    marginHorizontal: scale(12),
  },
  entryCard: {
    flexDirection: 'row',
    marginBottom: scale(4),
  },
  entryCardDark: {},
  timelineDot: {
    alignItems: 'center',
    marginRight: scale(12),
    width: scale(20),
  },
  dot: {
    width: scale(10),
    height: scale(10),
    borderRadius: scale(5),
    marginTop: scale(6),
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: uiPalette.line,
    marginTop: scale(4),
  },
  timelineLineDark: {
    backgroundColor: uiPalette.slate,
  },
  entryContent: {
    flex: 1,
    backgroundColor: uiPalette.slate,
    borderRadius: scale(12),
    padding: scale(12),
    marginBottom: scale(8),
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  entryIconContainer: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(8),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scale(10),
  },
  entryHeaderText: {
    flex: 1,
  },
  entryTitle: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.navy,
  },
  entryMeta: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginTop: scale(2),
  },
  entryDetails: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
    marginTop: scale(8),
    lineHeight: fontScale(18),
  },
  emptyState: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: scale(60),
  },
  emptyStateTitle: {
    fontSize: fontScale(18),
    fontWeight: '600',
    color: uiPalette.navy,
    marginTop: scale(16),
  },
  emptyStateText: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    marginTop: scale(8),
    textAlign: 'left',
  },
  // Compact styles
  compactContainer: {
    backgroundColor: uiPalette.white,
    borderRadius: scale(12),
    padding: scale(16),
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: scale(12),
  },
  compactTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.navy,
    marginLeft: scale(8),
    flex: 1,
  },
  compactBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: scale(8),
    paddingVertical: scale(2),
    borderRadius: scale(10),
  },
  compactBadgeText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: colors.palette.gems,
  },
  compactEntries: {},
  compactEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scale(10),
    borderBottomWidth: 1,
    borderBottomColor: uiPalette.lightSurface,
  },
  compactEntryDark: {
    borderBottomColor: uiPalette.slate,
  },
  compactIconContainer: {
    width: scale(28),
    height: scale(28),
    borderRadius: scale(6),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scale(10),
  },
  compactEntryContent: {
    flex: 1,
  },
  compactEntryTitle: {
    fontSize: fontScale(14),
    fontWeight: '500',
    color: uiPalette.navy,
  },
  compactEntryMeta: {
    fontSize: fontScale(11),
    color: uiPalette.lightMuted,
    marginTop: scale(2),
  },
  moreEntriesText: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    textAlign: 'left',
    marginTop: scale(12),
  },
  emptyText: {
    fontSize: fontScale(13),
    color: uiPalette.lightMuted,
    textAlign: 'left',
  },
  // Modal styles
  // Layout only: the Sheet owns fill, border, radius, clip and shadow.
  modalContent: {
    maxWidth: scale(400),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: scale(16),
  },
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalHeaderText: {
    marginLeft: scale(12),
    flex: 1,
  },
  modalTitle: {
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
  modalMeta: {
    fontSize: fontScale(13),
    color: withAlpha(uiPalette.white, 0.8),
    marginTop: scale(2),
  },
  // A11Y-10: 32 pt -> the 44 pt minimum.
  modalCloseButton: {
    padding: scale(4),
    ...minTouchTargetStyle,
  },
  modalBody: {
    padding: scale(16),
    // Pairs with `modalContent`'s `maxHeight: '80%'`. RN defaults flexShrink to
    // 0, so without this a long entry's details keep their full height, overflow
    // the sheet, and get clipped by its `overflow: 'hidden'` with no way to
    // scroll to the rest. See __tests__/render/modalListsShrink.test.ts.
    flexShrink: 1,
  },
  modalDetails: {
    fontSize: fontScale(15),
    color: uiPalette.slate,
    lineHeight: fontScale(22),
  },
  modalCategorySection: {
    marginTop: scale(20),
  },
  modalSectionLabel: {
    fontSize: fontScale(12),
    color: uiPalette.lightMuted,
    marginBottom: scale(8),
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    borderRadius: scale(16),
  },
  categoryBadgeText: {
    fontSize: fontScale(13),
    fontWeight: '600',
    marginLeft: scale(6),
  },
  textDark: {
    color: uiPalette.paper,
  },
  textMuted: {
    color: uiPalette.muted,
  },
});

