import { responsiveSpacing, getTabBarSafePadding, scale } from '@/utils/scaling';
import { formatHudMoney } from '@/utils/moneyFormatting';
import PortraitSheet from '@/components/avatar/PortraitSheet';
import SettingsModal from '@/components/SettingsModal';
import HelpModal from '@/components/HelpModal';
import MotionPressable from '@/components/ui/MotionPressable';
import {
  Settings,
  CircleHelp,
  Trophy,
  Target,
  Bell,
  BookOpen,
  Brain,
  Palette,
  Sparkles,
  Crown,
  Flag,
} from 'lucide-react-native';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { useAchievements } from '@/hooks/useAchievements';

import AchievementsModal from '@/components/AchievementsModal';
import Journal from '@/components/Journal';
import YourStoryModal, { type StorySurface } from '@/components/story/YourStoryModal';
import SmartNotificationCenter from '@/components/SmartNotificationCenter';
import FamilyRecordsCard from '@/components/FamilyRecordsCard';
import { isPrestigeAvailable } from '@/lib/prestige/prestigeTypes';
import { prestigeHeroDestination } from '@/lib/progress/prestigeHero';
import PrestigeHistoryModal from '@/components/PrestigeHistoryModal';
import PrestigeShopModal from '@/components/PrestigeShopModal';
import PrestigeModal from '@/components/PrestigeModal';
import PrestigePreviewCard from '@/components/PrestigePreviewCard';
import ActivityCommitmentModal from '@/components/ActivityCommitmentModal';
import ErrorBoundary from '@/components/ErrorBoundary';
import LifeStoryModal from '@/components/LifeStoryModal';
import LifeTimelineModal from '@/components/LifeTimelineModal';
import ShareLifeCard from '@/components/ShareLifeCard';
import SkillTreeModal from '@/components/SkillTreeModal';
import HobbiesModal from '@/components/HobbiesModal';
import LegacyPassModal from '@/components/LegacyPassModal';
import SubscriptionModal from '@/components/SubscriptionModal';
import LifeGoalsPanel from '@/components/settings/LifeGoalsPanel';
import { ClaimableBadge } from '@/components/ClaimableBadge';
import { getClaimableContracts } from '@/lib/legacy/contracts';
import {
  getClaimableCount,
  getTierForXp,
  xpIntoCurrentTier,
  XP_PER_TIER,
  MAX_TIER,
} from '@/lib/legacyPass/legacyPass';
import { getThemeColors, accent } from '@/lib/config/theme';
import { rhythm, tier2, tier4 } from '@/lib/config/hierarchy';
import { achievementRarity, recentEarnedAchievements } from '@/lib/profile/profileHall';
import ScreenHeader from '@/components/ui/ScreenHeader';
import StatStrip from '@/components/ui/StatStrip';
import Sheet from '@/components/ui/Sheet';
import ProgressRing from '@/components/ui/ProgressRing';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import ProfileHall from '@/components/profile/ProfileHall';
import ProfileChapterCard from '@/components/profile/ProfileChapterCard';
import TrophyShelf from '@/components/profile/TrophyShelf';
import LifeRibbon from '@/components/profile/LifeRibbon';
import LifeRibbonSheet from '@/components/profile/LifeRibbonSheet';
import { GroupedRow, GroupedSection } from '@/components/profile/GroupedList';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { readyToClaimCount } from '@/lib/profile/achievementClaims';
import { useOpenPassDeepLink } from '@/hooks/useOpenPassDeepLink';
import { useReducedMotion } from '@/hooks/useReducedMotion';

function ProgressionScreen() {
  return (
    <ErrorBoundary>
      <ProgressionScreenContent />
    </ErrorBoundary>
  );
}

export function ProgressionScreenContent({ embedded = false }: { embedded?: boolean }) {
  // A11Y-2: sheets fade instead of sliding under Reduce Motion.
  const reducedMotion = useReducedMotion();
  // PERF-3: the selector store, not `useGame()` (which also carried the
  // loading UI flags). `useAchievements` below still reads `useGame()`.
  // whole-state: `useAchievements` re-renders this screen on every commit
  // anyway (its grouped list moves with money and most stats), and
  // `isPrestigeAvailable` / `getClaimableContracts` read net worth, so a
  // narrow selector here would cost a compare and save nothing. Narrow
  // `useAchievements` first (swarm 3 PERF-1 follow-up).
  const gameState = useGameSelector((s) => s);
  const { achievements: liveAchievements } = useAchievements();
  const { settings } = gameState;
  const insets = useSafeAreaInsets();
  const legacyClaimable = getClaimableCount(gameState.legacyPass);
  // Legacy Contracts live on the Dynasty tab of the prestige shop - the sixth of
  // six scrolling tabs, below the Dynasty board. This card is the Progress
  // screen's door to that shop, so a completed contract gets counted here too;
  // without it `getClaimableContracts` was surfaced nowhere in the app.
  const contractsClaimable = getClaimableContracts(gameState).length;
  // Screen defaults to dark unless darkMode is explicitly false.
  const isDark = settings?.darkMode !== false;
  const theme = getThemeColors(isDark);

  // ONE modal at a time, one piece of state. This screen used to carry twelve
  // independent `useState` booleans - twelve ways for two modals to be open at
  // once, and twelve things to reset - while TopStatsBar in this same codebase
  // already did it correctly with a single union. 2026-09-01 UI audit.
  type ModalName =
    | 'notifications'
    | 'prestigeHistory'
    | 'prestigeShop'
    | 'prestige'
    | 'commitments'
    | 'story'
    | 'lifeStory'
    | 'lifeTimeline'
    | 'lifeRibbon'
    | 'journal'
    | 'shareCard'
    | 'skillTree'
    | 'hobbies'
    | 'legacyPass'
    | 'subscription'
    | 'settings'
    | 'help'
    | 'portrait'
    | 'achievements'
    | 'lifeGoals'
    | null;
  const [openModal, setOpenModal] = useState<ModalName>(null);
  const closeModal = useCallback(() => setOpenModal(null), []);
  /** A Your Story row: swap the hub for the surface it names. */
  const openLegacyPassFromLink = useCallback(() => setOpenModal('legacyPass'), []);
  const openStorySurface = useCallback((surface: StorySurface) => {
    setOpenModal(
      surface === 'story' ? 'lifeStory'
        : surface === 'timeline' ? 'lifeTimeline'
          : surface === 'journal' ? 'journal'
            : 'shareCard'
    );
  }, []);

  // Deep link: the premium-pass promo popup routes here with ?openPass=1 to open
  // the Legacy Pass directly, so the upsell is a single tap, not a scavenger hunt.
  // Consumed once per push, so a second tap on the promo opens it again (WLP-15).
  useOpenPassDeepLink(openLegacyPassFromLink);

  // (Removed: a `checkAchievements()` effect keyed to a per-render
  // `achievementSignal` string. It called `evaluateAchievements`, which is an
  // explicitly documented no-op returning [], and discarded the result - so it
  // fired on every money/health/relationship/item/week change to do nothing.
  //
  // Its P2-7 comment was the real cost: it defended tuning "the full
  // achievement sweep" that GP-3 had already replaced with the live store read
  // below, which tells the next reader the effect is load-bearing and
  // expensive. `checkAchievements` remains on the context - featureGauntlet
  // asserts it survives a minimal state - only this dead call site is gone.)

  // Read the LIVE achievement store, not `gameState.achievements[].completed`.
  //
  // That array ships 52 entries all `completed: false`, and the only writer of
  // `completed: true` anywhere in the repo is one `luxury_life` special case -
  // `evaluateAchievements` is an explicitly documented no-op. So this headline
  // read "0/42 · 0% complete" for the entire game, forever. Same defect and
  // same fix as lib/careers/advancedCareers.ts, whose comment records that
  // every achievement-gated career was permanently locked for the same reason.
  // 2026-07-30 audit GP-3.

  // The LIVE achievement store, not `gameState.achievements[].completed`.
  //
  // That array ships 52 entries all `completed: false` and its only writer is
  // one `luxury_life` special case, so reading it made this headline say
  // "0/42 · 0% complete" forever (audit GP-3). `deadAchievementSweep.test.ts`
  // pins this read for exactly that reason.
  //
  // This card is also the door to the catalogue: it opens AchievementsModal,
  // the same live 159-entry browser Home's summary card opens. The inline
  // `ProgressOverview` browser that used to sit under "Browse achievements"
  // listed the dead 52-entry `gameState.achievements` array (42 non-secret,
  // nothing ever completed), so the screen said "0/159" up here and "0/42" a
  // scroll below for the same player. One count, one source (Stage 0, task C).
  const completedAchievements = liveAchievements.filter(a => a.claimed).length;
  const totalAchievements = liveAchievements.length;
  // Done but not yet claimed (WLP-4): the same predicate the achievements
  // screen's header counts with, so the shelf and the list agree.
  const readyAchievements = readyToClaimCount(liveAchievements);

  // The trophy shelf: the five most recently CLAIMED (the count's definition),
  // ordered by the existing claim stamp (`achievementUnlocks`), then the claim
  // list's order. Presentation only.
  const achievementUnlocks = gameState.achievementUnlocks;
  const claimedOrder = gameState.claimedProgressAchievements;
  const shelf = useMemo(
    () =>
      recentEarnedAchievements(liveAchievements, achievementUnlocks, claimedOrder, 5).map((a) => ({
        id: a.id,
        title: a.title,
        icon: a.icon,
        rarity: achievementRarity(a.goldReward, a.stackIndex),
      })),
    [liveAchievements, achievementUnlocks, claimedOrder],
  );

  // Prestige + Legacy Pass data.
  const prestige = gameState.prestige;
  const prestigeLevel = prestige?.prestigeLevel ?? 0;
  const prestigePoints = prestige?.prestigePoints ?? 0;
  // Derived - the stored flag is never set true in normal play (UX-1). The
  // same gate Home's lead card uses.
  const prestigeAvailable = isPrestigeAvailable(gameState);

  // Where the Prestige row goes, and the line that says so - one pure
  // resolver so the tap and the label can never disagree (ONB2-2).
  const prestigeDestination = prestigeHeroDestination({
    prestigeAvailable,
    prestigeLevel,
    prestigePoints,
    contractsClaimable,
  });

  const legacyXp = gameState.legacyPass?.xp ?? 0;
  const legacyTier = getTierForXp(legacyXp);
  const legacyInto = xpIntoCurrentTier(legacyXp);
  const legacyTierPct = legacyTier >= MAX_TIER ? 100 : Math.round((legacyInto / XP_PER_TIER) * 100);

  // The life's numbers, three of them (S2 P1): the rest live behind their own
  // screens. Peak net worth is the lifetime statistics record.
  const peakNetWorth = gameState.lifetimeStatistics?.peakNetWorth ?? 0;
  const stats = [
    { label: 'Weeks lived', value: String(weeksInThisLife(gameState)) },
    { label: 'Relationships', value: String((gameState.relationships || []).length) },
    { label: 'Peak net worth', value: formatHudMoney(Number.isFinite(peakNetWorth) ? peakNetWorth : 0) },
  ];

  // The tools, as ONE grouped list (S2 P1). Same handlers as the old launcher
  // tiles. No per-row colour (VIS2-9): one neutral chip, the icon shape tells
  // them apart. Notifications stays: this screen is SmartNotificationCenter's
  // ONLY mount. Life Goals (the perks catalogue) moved here from the Settings
  // tab bar; Settings keeps a row to it too, so it is never unreachable.
  const tools: { key: string; label: string; icon: React.ComponentType<{ size?: number; color?: string }>; onPress: () => void }[] = [
    { key: 'skills', label: 'Life Skills', icon: Brain, onPress: () => setOpenModal('skillTree') },
    { key: 'hobbies', label: 'Hobbies', icon: Palette, onPress: () => setOpenModal('hobbies') },
    { key: 'story', label: 'Your Story', icon: BookOpen, onPress: () => setOpenModal('story') },
    { key: 'commit', label: 'Commitments', icon: Target, onPress: () => setOpenModal('commitments') },
    { key: 'notif', label: 'Notifications', icon: Bell, onPress: () => setOpenModal('notifications') },
    { key: 'goals', label: 'Life Goals', icon: Flag, onPress: () => setOpenModal('lifeGoals') },
  ];

  const headerIcons = (
    <View style={styles.headerIcons}>
      <MotionPressable
        accessibilityLabel="Help & support"
        onPress={() => setOpenModal('help')}
        style={styles.headerIcon}
        testID="profile-header-help"
      >
        <CircleHelp size={scale(20)} color={theme.textSecondary} />
      </MotionPressable>
      <MotionPressable
        accessibilityLabel="Settings"
        onPress={() => setOpenModal('settings')}
        style={styles.headerIcon}
        testID="profile-header-settings"
      >
        <Settings size={scale(20)} color={theme.textSecondary} />
      </MotionPressable>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: embedded ? 'transparent' : theme.background }]}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header - hidden when embedded, where the host supplies its own.
            Settings and Help are its right-slot icons (they were a chip pair
            at the bottom of the page). */}
        {!embedded && (
          <ScreenHeader
            title="Profile"
            icon={<Trophy size={scale(18)} color={accent.muted} />}
            right={headerIcons}
            style={styles.embeddedHeaderReset}
          />
        )}

        {/* The hall: the character on the plinth in their own home. */}
        {!embedded && <ProfileHall onOpenPortrait={() => setOpenModal('portrait')} />}

        {/* IM4-08: the life ribbon is the body of the tab. The milestones
            of this life, newest first, read from saved fields; the full
            record is one tap away (it was two menus deep behind Your Story). */}
        <LifeRibbon state={gameState} darkMode={isDark} onSeeAll={() => setOpenModal('lifeRibbon')} />

        {/* The ONE tier-1 card: the prestige decision when it is waiting
            (the card that lived on Home, opening PrestigeModal as it always
            did), otherwise the next chapter goal. */}
        {prestigeAvailable ? (
          <PrestigePreviewCard onPress={() => setOpenModal('prestige')} />
        ) : (
          <ProfileChapterCard />
        )}

        {/* The trophy shelf, and the door to the live catalogue (the same
            claimed / live count as before, audit GP-3). */}
        <TrophyShelf
          trophies={shelf}
          claimed={completedAchievements}
          total={totalAchievements}
          readyToClaim={readyAchievements}
          onBrowse={() => setOpenModal('achievements')}
        />

        <View style={styles.strip} testID="profile-stat-strip">
          <StatStrip items={stats} />
        </View>

        {/* Prestige and the Legacy Pass as two rows. Prestige keeps its one
            contextual destination (the meta line names it); no red badge -
            the meta says "N contracts ready" in words. */}
        <GroupedSection title="Legacy" testID="profile-legacy-group">
          <GroupedRow
            key="prestige"
            testID="profile-row-prestige"
            icon={Sparkles}
            iconTestID="tool-chip-prestige"
            label={`Prestige · Lv ${prestigeLevel}`}
            secondary={prestigeDestination.meta}
            onPress={() => setOpenModal(prestigeDestination.modal)}
            accessibilityLabel={`Prestige level ${prestigeLevel}. ${prestigeDestination.meta}`}
          />
          <GroupedRow
            key="legacyPass"
            testID="profile-row-legacy-pass"
            icon={Crown}
            iconTestID="tool-chip-legacy-pass"
            label="Legacy Pass"
            onPress={() => setOpenModal('legacyPass')}
            accessibilityLabel={`Legacy Pass tier ${legacyTier} of ${MAX_TIER}, ${legacyTierPct} percent to the next tier`}
            trailing={
              <View style={styles.tierTrail}>
                <ClaimableBadge count={legacyClaimable} />
                <ProgressRing
                  value={legacyTierPct}
                  size={scale(26)}
                  strokeWidth={scale(3)}
                  showPill={false}
                  ambient={false}
                  accentColor={accent.gold}
                  trackColor={theme.surfaceInset}
                  label={`Legacy Pass tier progress ${legacyTierPct} percent`}
                />
                <Text style={[styles.tierText, { color: theme.text }]} testID="profile-legacy-tier">
                  Tier {legacyTier} / {MAX_TIER}
                </Text>
              </View>
            }
          />
        </GroupedSection>

        {/* Family records - the dynasty's personal bests and where this life
            stands. Derived from previousLives; renders null on a first life. */}
        <FamilyRecordsCard />

        {/* One grouped list for the tools (same handlers). */}
        <GroupedSection title="Your life" testID="profile-tools-group">
          {tools.map((tool) => (
            <GroupedRow
              key={tool.key}
              testID={`profile-row-${tool.key}`}
              icon={tool.icon}
              iconTestID={`tool-chip-${tool.key}`}
              label={tool.label}
              onPress={tool.onPress}
            />
          ))}
        </GroupedSection>
      </ScrollView>

      {/* Modals - one at a time, mounted only while open. Several of these
          subscribe to the whole GameState (and SmartNotificationCenter
          evaluates the full notification catalogue before its own visibility
          check), so a closed one left mounted re-rendered on every tap and
          every week (CMP-6) - the same fix home.tsx made for PrestigeModal. */}
      {openModal === 'portrait' && <PortraitSheet onClose={closeModal} />}
      {openModal === 'achievements' && <AchievementsModal visible onClose={closeModal} />}
      {openModal === 'settings' && <SettingsModal visible onClose={closeModal} />}
      {openModal === 'lifeGoals' && (
        <Sheet visible onClose={closeModal} title="Life Goals" surface="dark" testID="profile-life-goals">
          <LifeGoalsPanel />
        </Sheet>
      )}
      {openModal === 'help' && <HelpModal visible onClose={closeModal} />}
      {openModal === 'notifications' && <SmartNotificationCenter visible onClose={closeModal} />}
      {openModal === 'commitments' && <ActivityCommitmentModal visible onClose={closeModal} />}
      {openModal === 'story' && (
        <YourStoryModal
          visible
          onClose={closeModal}
          onOpen={openStorySurface}
        />
      )}
      {openModal === 'lifeStory' && <LifeStoryModal visible onClose={closeModal} />}
      {openModal === 'lifeTimeline' && <LifeTimelineModal visible onClose={closeModal} />}
      {openModal === 'lifeRibbon' && <LifeRibbonSheet visible onClose={closeModal} state={gameState} darkMode={isDark} />}
      {/* Journal renders inline (it is a View, not a Modal), so it gets a
          wrapper here - the same treatment ShareLifeCard below already needed. */}
      <Modal
        visible={openModal === 'journal'}
        animationType={reducedMotion ? 'fade' : 'slide'}
        transparent={false}
        onRequestClose={closeModal}
      >
        <View style={[styles.journalSheet, { backgroundColor: theme.background, paddingTop: insets.top }]}>
          {/* Journal draws its own "Life Journal" title, so the sheet head
              only carries the Done button (it used to show two titles). */}
          <View style={styles.journalSheetHead}>
            <Pressable style={({ pressed }) => [pressed && { opacity: PRESSED_OPACITY }]}
              onPress={closeModal}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Close journal"
            >
              <Text style={[styles.journalSheetClose, { color: theme.textSecondary }]}>Done</Text>
            </Pressable>
          </View>
          {/* No ScrollView around it: Journal's entry list is a FlatList, and
              nesting it in an unbounded ScrollView made it measure to full
              height and render every entry - undoing the virtualization that
              stops a long journal running out of memory (CMP-7). */}
          <View style={styles.journalBody}>
            {openModal === 'journal' && <Journal bottomInset={insets.bottom + scale(24)} />}
          </View>
        </View>
      </Modal>
      {/* ShareLifeCard renders a full-bleed card rather than its own Modal, so it
          gets wrapped here. It covers the gap the death-screen obituary does
          not: sharing a life while it is still being lived. */}
      <Modal
        visible={openModal === 'shareCard'}
        animationType={reducedMotion ? 'fade' : 'slide'}
        transparent={false}
        onRequestClose={closeModal}
      >
        <ShareLifeCard gameState={gameState} onClose={closeModal} />
      </Modal>
      {openModal === 'skillTree' && <SkillTreeModal visible onClose={closeModal} />}
      {openModal === 'hobbies' && <HobbiesModal visible onClose={closeModal} />}
      {openModal === 'legacyPass' && (
        <LegacyPassModal
          visible
          onClose={closeModal}
          onSubscribe={() => setOpenModal('subscription')}
        />
      )}
      {openModal === 'subscription' && <SubscriptionModal visible onClose={closeModal} />}
      {openModal === 'prestigeHistory' && <PrestigeHistoryModal visible onClose={closeModal} />}
      {openModal === 'prestigeShop' && <PrestigeShopModal visible onClose={closeModal} />}
      {openModal === 'prestige' && <PrestigeModal visible onClose={closeModal} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  contentInner: {
    padding: responsiveSpacing.md,
    gap: rhythm.section,
  },
  embeddedHeaderReset: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: {
    minWidth: MIN_TARGET,
    minHeight: MIN_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strip: { paddingVertical: rhythm.micro },
  tierTrail: { flexDirection: 'row', alignItems: 'center', gap: rhythm.tight },
  tierText: { ...tier4, fontVariant: ['tabular-nums'] },
  // Journal sheet
  journalSheet: { flex: 1 },
  journalBody: { flex: 1 },
  journalSheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
  },
  journalSheetClose: { ...tier2 },
});

export default React.memo(ProgressionScreen);
