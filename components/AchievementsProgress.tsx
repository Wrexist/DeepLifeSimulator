/**
 * AchievementsProgress - the trophy cabinet (immersive Stage 6, S2 P2).
 *
 * A 3-column grid of ~104 pt tiles (`TrophyTile`, DepthCard e1). An EARNED
 * achievement shows its illustration in full colour over a quiet glow in its
 * rarity hue; a LOCKED one shows the SAME image as a silhouette (RN Image
 * `tintColor`), so the art is the reward again instead of being given away.
 * A secret nobody has started reads "???". Tap -> `TrophySheet`: the art as a
 * hero, the description, the progress as a number ("62 / 100"), the reward and
 * the claim button, wired to the same `claimProgressAchievement` handler.
 *
 * Stage 8 (S2 M8): when a claim actually lands (the open achievement flips
 * to claimed in game state), the sheet closes and the moment follows one
 * modal handoff later - a `MilestoneSheet` for a legendary, the art toast
 * otherwise (`components/moments/AchievementMilestone`). The claim handler
 * itself is passed through untouched.
 *
 * Unchanged on purpose: the claimed / ready / in-progress counts, the sort
 * (completed first, the early-game beginner bias, then the chosen order), the
 * category routing and the secret filter. Filters are one neutral chip style;
 * the word carries the meaning.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  useWindowDimensions,
  Pressable,
} from 'react-native';
import type { ListRenderItem } from 'react-native';
import { useGameActions } from '@/contexts/GameContext';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { Trophy, Filter, Eye, EyeOff } from 'lucide-react-native';
import { useAchievements } from '@/hooks/useAchievements';
import type { GroupedAchievement } from '@/hooks/useAchievements';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { accent, colors, elevation, radius } from '@/lib/config/theme';
import { kicker, rhythm, tier1Title, tier3, tier4 } from '@/lib/config/hierarchy';
import { achievementRarity, type AchievementRarity } from '@/lib/profile/profileHall';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import {
  RARITY_LABEL,
  TrophySheet,
  TrophyTile,
  trophyArtFor,
  type TrophyAchievement,
} from '@/components/profile/AchievementTrophy';
import AchievementMilestone, {
  isFreshClaim,
  gemsForClaim,
  type AchievementClaimMoment,
  type ClaimSnapshot,
} from '@/components/moments/AchievementMilestone';
import { MODAL_HANDOFF_MS, PRESSED_OPACITY } from '@/lib/config/motion';
import { readyToClaimCount } from '@/lib/profile/achievementClaims';

type AchievementCategory = 'all' | 'career' | 'wealth' | 'social' | 'travel' | 'family' | 'health' | 'crime' | 'special';

interface CategoryInfo {
  id: AchievementCategory;
  label: string;
}

/** One neutral chip per category: the word carries the meaning, not a hue. */
const CATEGORIES: CategoryInfo[] = [
  { id: 'all', label: 'All' },
  { id: 'career', label: 'Career' },
  { id: 'wealth', label: 'Wealth' },
  { id: 'social', label: 'Social' },
  { id: 'travel', label: 'Travel' },
  { id: 'family', label: 'Family' },
  { id: 'health', label: 'Health' },
  { id: 'crime', label: 'Crime' },
  { id: 'special', label: 'Special' },
];

const CATEGORY_LABEL: Record<AchievementCategory, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.id === 'all' ? 'Milestone' : c.label]),
) as Record<AchievementCategory, string>;

// Helper to determine achievement category from title/description and group
function getCategoryFromAchievement(title: string, description: string, group?: string): AchievementCategory {
  const combined = (title + ' ' + description).toLowerCase();

  // Check group field first for accurate routing
  if (group) {
    const g = group.toLowerCase();
    if (g === 'travel') return 'travel';
    if (g === 'health' || g === 'fitness' || g === 'happiness' || g === 'fun_all_nighter') return 'health';
    if (g === 'crime' || g === 'street') return 'crime';
    if (g === 'career' || g === 'company' || g === 'workforce' || g === 'education' || g === 'politics') return 'career';
    if (g === 'relationship' || g === 'family') return 'family';
    if (g === 'social' || g === 'reputation') return 'social';
    if (g === 'wealth' || g === 'savings' || g === 'networth' || g === 'financial' || g === 'gold' || g === 'real_estate' || g === 'crypto_value' || g === 'crypto_portfolio' || g === 'fun_crypto') return 'wealth';
    if (g === 'prestige' || g === 'milestone' || g === 'longevity' || g === 'collector') return 'special';
  }

  // Fallback: keyword matching on text
  if (combined.includes('job') || combined.includes('work') || combined.includes('career') || combined.includes('promot') || combined.includes('salary') || combined.includes('hired') || combined.includes('perform') || combined.includes('election') || combined.includes('politi')) {
    return 'career';
  }
  if (combined.includes('cash') || combined.includes('money') || combined.includes('wealth') || combined.includes('rich') || combined.includes('million') || combined.includes('billion') || combined.includes('net worth') || combined.includes('savings') || combined.includes('debt')) {
    return 'wealth';
  }
  if (combined.includes('health') || combined.includes('fitness') || combined.includes('disease') || combined.includes('vaccin') || combined.includes('cure')) {
    return 'health';
  }
  if (combined.includes('crime') || combined.includes('jail') || combined.includes('prison') || combined.includes('wanted') || combined.includes('hack') || combined.includes('escape') || combined.includes('criminal')) {
    return 'crime';
  }
  if (combined.includes('travel') || combined.includes('visit') || combined.includes('destination') || combined.includes('passport') ||  /\btrip\b/.test(combined) || combined.includes('voyage') || combined.includes('flight')) {
    return 'travel';
  }
  if (combined.includes('friend') || combined.includes('relationship') || combined.includes('social') || combined.includes('follower') || combined.includes('match') || combined.includes('dating')) {
    return 'social';
  }
  if (combined.includes('family') || combined.includes('child') || combined.includes('marry') || combined.includes('married') || combined.includes('spouse') || combined.includes('generation') || combined.includes('heir')) {
    return 'family';
  }
  if (combined.includes('secret') || combined.includes('hidden') || combined.includes('special')) {
    return 'special';
  }
  return 'all';
}

type DisplayAchievement = GroupedAchievement & TrophyAchievement & {
  category: AchievementCategory;
  rarity: AchievementRarity;
  isSecret: boolean;
};

const keyOfAchievement = (a: DisplayAchievement) => a.id;

/** The grid: three tiles a row inside the 680 pt reading column. */
const COLUMNS = 3;
const MAX_WIDTH = 680;
const GRID_GAP = responsiveSpacing.sm;

interface AchievementsProgressProps {
  /** Extra bottom padding inside the scrolling list (safe-area inset etc.). */
  contentPaddingBottom?: number;
}

export default function AchievementsProgress({ contentPaddingBottom = 0 }: AchievementsProgressProps = {}) {
  const { claimProgressAchievement } = useGameActions();
  // R-perf: subscribe only to the slices this card reads (was the whole monolith
  // via useGame(), which re-rendered it on every tick). achievementUnlocks /
  // weeksLived change rarely, so it now stays put during routine stat decay ticks.
  const weeksLived = useGameSelector((s) => s?.weeksLived);
  const lifeStartWeek = useGameSelector((s) => s?.lifeStartWeek);
  const achievementUnlocks = useGameSelector((s) => s?.achievementUnlocks);
  // Stage 8: the claim moment reads the claim's outcome from these two lists
  // (one store snapshot per render, so they never disagree with each other).
  const claimedIds = useGameSelector((s) => s?.claimedProgressAchievements);
  const mintedIds = useGameSelector((s) => s?.prestige?.claimedAchievementIds);
  const { achievements } = useAchievements();
  const [sort, setSort] = useState<'progress' | 'title' | 'rarity'>('progress');
  const [selectedCategory, setSelectedCategory] = useState<AchievementCategory>('all');
  const [showSecret, setShowSecret] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  // The tile whose sheet is open (by id, so a filter change cannot swap it).
  const [openId, setOpenId] = useState<string | null>(null);
  const { width: screenWidth } = useWindowDimensions();

  // Add category and rarity to achievements
  const categorizedAchievements = useMemo((): DisplayAchievement[] => {
    return achievements.map(a => {
      const category = getCategoryFromAchievement(a.title, a.description || '', a.group);
      return {
      ...a,
      category,
      categoryLabel: CATEGORY_LABEL[category],
      rarity: achievementRarity(a.goldReward, a.stackIndex),
      isSecret: a.title.toLowerCase().includes('secret') || a.group === 'secret' || ('hidden' in a && (a as { hidden?: boolean }).hidden === true),
      };
    });
  }, [achievements]);

  // Filter achievements
  const filteredAchievements = useMemo(() => {
    let filtered = categorizedAchievements;

    // Filter by category
    if (selectedCategory !== 'all') {
      filtered = filtered.filter(a => a.category === selectedCategory);
    }

    // Filter secret achievements
    if (!showSecret) {
      filtered = filtered.filter(a => !a.isSecret || a.progress > 0);
    }

    return filtered;
  }, [categorizedAchievements, selectedCategory, showSecret]);

  // ENGAGEMENT: for the first 12 weeks, bias the not-started list to show
  // beginner-tier achievements first. Otherwise a brand-new player sees a wall
  // of $1B-cash targets at the top and feels the game is unwinnable.
  // Weeks into THIS life. The absolute `weeksLived` is seeded from the starting
  // age, so this bias never applied to any scenario starting past 18 - the
  // players it was written for. CLAUDE.md §4.2.
  const isEarlyGame = weeksSinceLifeStart(weeksLived, lifeStartWeek) <= 12;

  // Sort achievements - show completed ones first, then by sort option
  const sortedAchievements = useMemo(() => {
    return [...filteredAchievements].sort((a, b) => {
      // Always show completed/claimed achievements first, then in-progress, then not started
      const aCompleted = a.claimed || a.progress >= 1;
      const bCompleted = b.claimed || b.progress >= 1;
      const aInProgress = a.progress > 0 && a.progress < 1;
      const bInProgress = b.progress > 0 && b.progress < 1;

      // Completed achievements first
      if (aCompleted && !bCompleted) return -1;
      if (!aCompleted && bCompleted) return 1;

      // Within completed, sort by completion time (claimed first, then by progress)
      if (aCompleted && bCompleted) {
        if (a.claimed && !b.claimed) return -1;
        if (!a.claimed && b.claimed) return 1;
        if (sort === 'progress') {
          return b.progress - a.progress;
        }
      }

      // In-progress achievements next
      if (aInProgress && !bInProgress) return -1;
      if (!aInProgress && bInProgress) return 1;

      // Early-game bias: float beginner-tier achievements ahead of others.
      if (isEarlyGame) {
        const aIsBeginner = a.group === 'beginner';
        const bIsBeginner = b.group === 'beginner';
        if (aIsBeginner && !bIsBeginner) return -1;
        if (!aIsBeginner && bIsBeginner) return 1;
      }

      // Then apply the selected sort
      if (sort === 'progress') {
        return b.progress - a.progress;
      }
      if (sort === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sort === 'rarity') {
        const rarityOrder = { legendary: 4, epic: 3, rare: 2, common: 1 };
        return rarityOrder[b.rarity] - rarityOrder[a.rarity];
      }
      return 0;
    });
  }, [filteredAchievements, sort, isEarlyGame]);

  // Stats
  const stats = useMemo(() => {
    const byCategory: Record<string, { total: number; completed: number }> = {};
    categorizedAchievements.forEach(a => {
      if (!byCategory[a.category]) {
        byCategory[a.category] = { total: 0, completed: 0 };
      }
      byCategory[a.category].total++;
      if (a.progress >= 1) {
        byCategory[a.category].completed++;
      }
    });
    
    return {
      total: categorizedAchievements.length,
      inProgress: categorizedAchievements.filter(a => a.progress > 0 && a.progress < 1).length,
      completed: categorizedAchievements.filter(a => a.progress >= 1).length,
      // Profile's header counts CLAIMED (VIS2-14), so this screen leads with the
      // same number and names the done-but-unclaimed ones as ready, instead of
      // "39 completed" one tap away from "0/159" (Stage 0 evidence).
      claimed: categorizedAchievements.filter(a => a.claimed).length,
      readyToClaim: readyToClaimCount(categorizedAchievements),
      byCategory,
    };
  }, [categorizedAchievements]);

  const gridWidth = Math.min(screenWidth, MAX_WIDTH) - responsiveSpacing.md * 2;
  const tileWidth = Math.floor((gridWidth - GRID_GAP * (COLUMNS - 1)) / COLUMNS);

  const openTile = useCallback((id: string) => setOpenId(id), []);
  const closeTile = useCallback(() => setOpenId(null), []);
  const opened = openId ? categorizedAchievements.find((a) => a.id === openId) ?? null : null;

  // Stage 8 (S2 M8): the claim moment. Shown only when the open achievement
  // FLIPS to claimed in game state, i.e. after a claim that actually landed;
  // the flip happens once, so a double tap shows one moment. Gems come from
  // the state BEFORE the flip by the action's own rule (an id already minted
  // in any life mints nothing). Presentation only.
  const [moment, setMoment] = useState<AchievementClaimMoment | null>(null);
  const claimWatch = useRef<ClaimSnapshot | null>(null);
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!opened) {
      claimWatch.current = null;
      return;
    }
    const next: ClaimSnapshot = {
      id: opened.id,
      claimed: (claimedIds ?? []).includes(opened.id),
      mintedEver: (mintedIds ?? []).includes(opened.id),
    };
    const prev = claimWatch.current;
    claimWatch.current = next;
    if (!prev || !isFreshClaim(prev, next)) return;
    const unlock = achievementUnlocks?.[opened.id];
    const third =
      opened.stackSize > 1
        ? { label: 'Tier', value: `${opened.stackIndex + 1} of ${opened.stackSize}` }
        : { label: 'Rarity', value: RARITY_LABEL[opened.rarity] };
    const built: AchievementClaimMoment = {
      id: opened.id,
      title: opened.title,
      description: opened.description,
      rarity: opened.rarity,
      gems: gemsForClaim(prev.mintedEver, opened.goldReward),
      art: trophyArtFor(opened) || undefined,
      stats: unlock
        ? [{ label: 'Age', value: `${unlock.age}` }, { label: 'Year', value: `${unlock.year}` }, third]
        : [third],
    };
    // Close the trophy sheet first; the moment opens after the modal handoff
    // (two RN Modals swapped in one commit strand the closing layer on iOS).
    setOpenId(null);
    if (handoff.current) clearTimeout(handoff.current);
    handoff.current = setTimeout(() => {
      handoff.current = null;
      setMoment(built);
    }, MODAL_HANDOFF_MS);
  }, [opened, claimedIds, mintedIds, achievementUnlocks]);
  useEffect(() => () => {
    if (handoff.current) clearTimeout(handoff.current);
  }, []);
  const clearMoment = useCallback(() => setMoment(null), []);

  const renderItem = useCallback<ListRenderItem<DisplayAchievement>>(
    ({ item }) => (
      <View style={{ width: tileWidth }}>
        <TrophyTile a={item} onOpen={openTile} />
      </View>
    ),
    [tileWidth, openTile]
  );

  const listHeader = (
    <>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Milestones</Text>
        <Text accessibilityRole="header" style={styles.title}>Achievements</Text>
        <Text style={styles.statsText}>
          {stats.claimed} of {stats.total} claimed
          {stats.readyToClaim > 0 ? ` · ${stats.readyToClaim} ready to claim` : ''}
          {` · ${stats.inProgress} in progress`}
        </Text>
      </View>

      {/* Controls Row */}
      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showFilters }}
          aria-expanded={showFilters}
          onPress={() => setShowFilters(!showFilters)}
          style={({ pressed }) => [styles.chip, showFilters && styles.chipOn, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Filter size={scale(14)} color={showFilters ? colors.dark.text : colors.dark.textSecondary} />
          <Text style={[styles.chipText, showFilters && styles.chipTextOn]}>Filters</Text>
        </Pressable>

        <View style={styles.sortControls} accessibilityRole="radiogroup" accessibilityLabel="Sort achievements">
          {(['progress', 'rarity', 'title'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityLabel={`Sort by ${s}`}
              accessibilityState={{ checked: sort === s }}
              aria-checked={sort === s}
              onPress={() => setSort(s)}
              style={({ pressed }) => [styles.sortButton, sort === s && styles.chipOn, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <Text style={[styles.chipText, sort === s && styles.chipTextOn]}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Category Filters */}
      {showFilters && (
        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
            {CATEGORIES.map(category => {
              const isActive = selectedCategory === category.id;
              const categoryStats = stats.byCategory[category.id];
              const count = category.id === 'all' ? stats.total : (categoryStats?.total || 0);

              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  aria-pressed={isActive}
                  style={({ pressed }) => [styles.chip, isActive && styles.chipOn, pressed && { opacity: PRESSED_OPACITY }]}
                  onPress={() => setSelectedCategory(category.id)}
                  testID={`achievement-filter-${category.id}`}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextOn]}>
                    {category.label} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Secret Toggle */}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: showSecret }}
            aria-checked={showSecret}
            style={({ pressed }) => [styles.secretToggle, pressed && { opacity: PRESSED_OPACITY }]}
            onPress={() => setShowSecret(!showSecret)}
          >
            {showSecret ? (
              <Eye size={scale(14)} color={colors.dark.text} />
            ) : (
              <EyeOff size={scale(14)} color={colors.dark.textSecondary} />
            )}
            <Text style={[styles.chipText, showSecret && styles.chipTextOn]}>
              {showSecret ? 'Hide Secrets' : 'Show Secret Hints'}
            </Text>
          </Pressable>
        </View>
      )}

    </>
  );

  // PERF-1: the list owns the scrolling and windows its rows. It used to be a
  // plain .map() inside the sheet's ScrollView, which mounted all ~159 cards -
  // and decoded every 512px artwork - the moment the sheet opened.
  return (
    <>
      <FlatList
        data={sortedAchievements}
        keyExtractor={keyOfAchievement}
        renderItem={renderItem}
        numColumns={COLUMNS}
        key={`grid-${COLUMNS}`}
        columnWrapperStyle={styles.gridRow}
        extraData={tileWidth}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Trophy size={scale(40)} color={colors.dark.textMuted} />
            <Text style={styles.empty}>
              No achievements found in this category.
            </Text>
          </View>
        }
        initialNumToRender={12}
        maxToRenderPerBatch={9}
        windowSize={5}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        style={styles.list}
        contentContainerStyle={[styles.container, { paddingBottom: contentPaddingBottom }]}
      />
      <TrophySheet
        a={opened}
        unlock={opened ? achievementUnlocks?.[opened.id] : undefined}
        onClose={closeTile}
        onClaim={claimProgressAchievement}
      />
      <AchievementMilestone moment={moment} onDone={clearMoment} />
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  container: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: responsiveSpacing.md },
  header: { paddingTop: scale(12), paddingBottom: responsiveSpacing.lg, gap: rhythm.tight },
  eyebrow: { ...kicker, color: colors.dark.textMuted },
  title: { ...tier1Title, color: colors.dark.text },
  statsText: { ...tier3, color: colors.dark.textSecondary },
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: rhythm.tight, marginBottom: responsiveSpacing.md },
  sortControls: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(4) },
  // One neutral chip style for every control: e1 at rest, the brand tint when on.
  chip: {
    minHeight: MIN_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    paddingHorizontal: responsiveSpacing.compact,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: elevation.e1.fill,
    borderColor: elevation.e1.border ?? colors.dark.border,
    marginRight: scale(6),
  },
  sortButton: {
    minHeight: MIN_TARGET,
    justifyContent: 'center',
    paddingHorizontal: scale(10),
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  chipOn: { backgroundColor: accent.tint, borderColor: accent.tintBorder },
  chipText: { ...tier4, color: colors.dark.textSecondary },
  chipTextOn: { color: colors.dark.text },
  filtersContainer: { marginBottom: responsiveSpacing.md, gap: rhythm.tight },
  categoriesScroll: { paddingVertical: scale(4) },
  secretToggle: { minHeight: MIN_TARGET, flexDirection: 'row', alignItems: 'center', gap: scale(6) },
  gridRow: { gap: GRID_GAP, marginBottom: GRID_GAP },
  emptyState: { alignItems: 'flex-start', paddingVertical: responsiveSpacing.xl, gap: rhythm.tight },
  empty: { ...tier3, textAlign: 'left', color: colors.dark.textSecondary },
});
