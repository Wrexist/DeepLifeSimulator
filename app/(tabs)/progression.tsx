import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale, scale, responsiveSpacing, responsiveBorderRadius, getTabBarSafePadding } from '@/utils/scaling';
import { countOf } from '@/utils/grammar';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import PortraitSheet from '@/components/avatar/PortraitSheet';
import SettingsModal from '@/components/SettingsModal';
import HelpModal from '@/components/HelpModal';
import MotionPressable from '@/components/ui/MotionPressable';
import { Settings, CircleHelp,
  Trophy,
  Target,
  Star,
  TrendingUp,
  Crown,
  Zap,
  Bell,
  BookOpen,
  Brain,
  Palette,
  ChevronRight,
  Sparkles,
  CalendarDays,
} from 'lucide-react-native';
import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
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
import ActivityCommitmentModal from '@/components/ActivityCommitmentModal';
import ErrorBoundary from '@/components/ErrorBoundary';
import LifeStoryModal from '@/components/LifeStoryModal';
import LifeTimelineModal from '@/components/LifeTimelineModal';
import ShareLifeCard from '@/components/ShareLifeCard';
import SkillTreeModal from '@/components/SkillTreeModal';
import HobbiesModal from '@/components/HobbiesModal';
import LegacyPassModal from '@/components/LegacyPassModal';
import SubscriptionModal from '@/components/SubscriptionModal';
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

import { rhythm, tier1Value, tier3, tier4 } from '@/lib/config/hierarchy';
import ScreenHeader from '@/components/ui/ScreenHeader';
import CollapsibleSection from '@/components/ui/CollapsibleSection';

function ProgressionScreen() {
  return (
    <ErrorBoundary>
      <ProgressionScreenContent />
    </ErrorBoundary>
  );
}

export function ProgressionScreenContent({ embedded = false }: { embedded?: boolean }) {
  // PERF-3: the selector store, not `useGame()` (which also carried the
  // loading UI flags). `useAchievements` below still reads `useGame()`.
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
    | null;
  const [openModal, setOpenModal] = useState<ModalName>(null);
  const closeModal = useCallback(() => setOpenModal(null), []);
  /** A Your Story row: swap the hub for the surface it names. */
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
  const params = useLocalSearchParams<{ openPass?: string }>();
  useEffect(() => {
    if (params?.openPass === '1') setOpenModal('legacyPass');
  }, [params?.openPass]);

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
  const completionPct = totalAchievements > 0 ? Math.round((completedAchievements / totalAchievements) * 100) : 0;

  const profile = gameState.userProfile;
  const playerName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || 'Player';
  const profileFrame = gameState.equippedCosmetics?.frame ? getCosmetic(gameState.equippedCosmetics.frame) : undefined;
  const profileTheme = gameState.equippedCosmetics?.theme ? getCosmetic(gameState.equippedCosmetics.theme) : undefined;

  // Prestige + Legacy Pass hero data.
  const prestige = gameState.prestige;
  const prestigeLevel = prestige?.prestigeLevel ?? 0;
  const prestigePoints = prestige?.prestigePoints ?? 0;
  // Derived - the stored flag is never set true in normal play (UX-1).
  const prestigeAvailable = isPrestigeAvailable(gameState);

  // Where the Prestige hero card goes, and the line that says so - one pure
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

  // Compact launcher entries. NINE tiles once lived here - including two
  // paywalls sitting between a diary and a hobby list, and four separate
  // launchers (Life Story / Timeline / Journal / Share) for the one question
  // "what happened in my life?". The paywalls moved to where their systems
  // live (the Legacy Pass hero card above; the store button in the HUD), the
  // four became one "Your Story" hub, and what is left is a short list of
  // tools that are actually tools. 2026-09-01 UI audit §2 item 6.
  //
  // Notifications stays despite reading like a duplicate of the tabs-layer
  // ticker: this screen is `SmartNotificationCenter`'s ONLY mount, so removing
  // the tile would orphan the feature rather than de-duplicate it.
  //
  // No per-row colour (VIS2-9): each tile used to bring its own tint (green,
  // purple, violet, amber, blue) - the satellite-accent pattern VIS-8 retired
  // in Settings. Every chip is the same neutral; the icon shape tells them apart.
  const tools: { key: string; label: string; icon: React.ComponentType<{ size?: number; color?: string }>; onPress: () => void; badge?: number }[] = [
    { key: 'skills', label: 'Life Skills', icon: Brain, onPress: () => setOpenModal('skillTree') },
    { key: 'hobbies', label: 'Hobbies', icon: Palette, onPress: () => setOpenModal('hobbies') },
    { key: 'story', label: 'Your Story', icon: BookOpen, onPress: () => setOpenModal('story') },
    { key: 'commit', label: 'Commitments', icon: Target, onPress: () => setOpenModal('commitments') },
    { key: 'notif', label: 'Notifications', icon: Bell, onPress: () => setOpenModal('notifications') },
  ];

  return (
    <View style={[styles.container, { backgroundColor: embedded ? 'transparent' : theme.background }]}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentInner, { paddingBottom: getTabBarSafePadding(insets.bottom) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header - hidden when embedded in the Life tab, which supplies its own
            title + segmented control above this content. */}
        {!embedded && (
          <ScreenHeader
            title="Profile"
            // VIS-8: muted, like Life - no per-tab header colour.
            icon={<Trophy size={scale(18)} color={accent.muted} />}
            style={styles.embeddedHeaderReset}
          />
        )}

        {!embedded && (
          <MotionPressable
            accessibilityLabel={`Your look, ${playerName}`}
            onPress={() => setOpenModal('portrait')}
            style={[styles.profileIdentity, { backgroundColor: profileTheme ? `${profileTheme.color}33` : theme.surface, borderColor: theme.border }]}
          >
            <View>
              <CharacterAvatar source={profile} seed={playerName} sex={profile?.sex || profile?.gender || 'male'} age={gameState.date?.age ?? 18} size={scale(48)} alive />
              {profileFrame && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.profileFrame, { borderColor: profileFrame.color }]} />}
            </View>
            <View style={styles.profileIdentityText}>
              <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>{playerName}</Text>
              <Text style={[styles.heroMeta, { color: theme.textSecondary }]}>Generation {gameState.generationNumber ?? 1} · Your look</Text>
            </View>
            <ChevronRight size={scale(16)} color={theme.textMuted} />
          </MotionPressable>
        )}

        {/* Overall achievement progress, and the door to the live catalogue
            (see the count derivation above). */}
        <MotionPressable
          accessibilityLabel={`Achievements, ${completedAchievements} of ${totalAchievements} complete. Browse all`}
          onPress={() => setOpenModal('achievements')}
          style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <View style={styles.progressRow}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Achievements</Text>
            <View style={styles.progressCountRow}>
              <Text style={[styles.progressCount, { color: theme.textSecondary }]}>
                {completedAchievements}/{totalAchievements}
              </Text>
              <ChevronRight size={scale(16)} color={theme.textMuted} />
            </View>
          </View>
          <View style={[styles.progressBar, { backgroundColor: theme.surfaceElevated }]}>
            <View style={[styles.progressFill, { width: `${completionPct}%`, backgroundColor: accent.warning }]} />
          </View>
          <Text style={[styles.progressPct, { color: accent.warning }]}>{completionPct}% complete</Text>
        </MotionPressable>

        {/* Life Stats */}
        <CollapsibleSection
          id="progression.lifeStats"
          defaultCollapsed={!embedded}
          title="Life Stats"
          compact
          summary={`Age ${Math.floor(gameState.date?.age ?? 18)} · ${countOf(weeksInThisLife(gameState), 'week')}`}
        >
        <View style={styles.statsGrid}>
          <StatCard theme={theme} icon={TrendingUp} value={String(Math.floor(gameState.date?.age ?? 18))} label="Age" />
          <StatCard theme={theme} icon={CalendarDays} value={String(weeksInThisLife(gameState))} label="Weeks Lived" />
          <StatCard theme={theme} icon={Star} value={String((gameState.relationships || []).length)} label="Relationships" />
          <StatCard theme={theme} icon={Zap} value={String((gameState.items || []).filter(i => i.owned).length)} label="Items Owned" />
        </View>
        </CollapsibleSection>

        {/* Legacy follows this life's progress. Keep the existing contextual
            destination and claimable badges; the pass is its supporting row. */}
        <TouchableOpacity
          activeOpacity={0.85}
          // ONE destination, and the meta line under the value NAMES it.
          // This tap used to fan out to four different modals depending on
          // invisible state while the card said only "N points" - the same
          // gesture doing four undiscoverable things (2026-09-01 UI audit).
          // The order is unchanged, because it was right: the card whose meta
          // reads "Ready to prestige" must be the card that starts one, and a
          // badge must lead to the thing it counts.
          onPress={() => setOpenModal(prestigeDestination.modal)}
          style={[styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel={`Prestige level ${prestigeLevel}. ${prestigeDestination.meta}`}
        >
          <View style={styles.heroCardHead}>
            <Sparkles size={scale(14)} color={accent.purple} />
            <Text style={[styles.heroLabel, { color: theme.textSecondary }]}>Prestige</Text>
            <ClaimableBadge count={contractsClaimable} />
          </View>
          <Text style={[styles.heroValue, { color: theme.text }]} maxFontSizeMultiplier={1.3}>
            Lv {prestigeLevel}
          </Text>
          <Text style={[styles.heroMeta, { color: prestigeAvailable ? accent.success : theme.textMuted }]}>
            {prestigeDestination.meta}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setOpenModal('legacyPass')}
          style={[styles.supportRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel={`Legacy Pass tier ${legacyTier} of ${MAX_TIER}, ${legacyTierPct} percent to the next tier`}
        >
          <Crown size={scale(14)} color={accent.gold} />
          <Text style={[styles.supportLabel, { color: theme.textSecondary }]}>Legacy Pass</Text>
          <ClaimableBadge count={legacyClaimable} />
          <View style={[styles.supportBar, { backgroundColor: theme.surfaceElevated }]}>
            <View style={[styles.heroBarFill, { width: `${legacyTierPct}%`, backgroundColor: accent.gold }]} />
          </View>
          <Text style={[styles.supportValue, { color: theme.text }]}>
            Tier {legacyTier}<Text style={{ color: theme.textMuted }}>/{MAX_TIER}</Text>
          </Text>
        </TouchableOpacity>

        {/* No PrestigeStatsCard here. Prestige was rendered up to three times
            on this one screen (hero card, full card, contract badges); the
            full card already lives on Home, and the hero card above links to
            the history and the shop where the detail is. 2026-09-01 UI audit. */}

        {/* Family records - the dynasty's personal bests and where this life
            stands. Derived from previousLives; renders null on a first life. */}
        <FamilyRecordsCard />

        {/* The Journal is no longer inline: it is one of the four surfaces
            behind the "Your Story" tile, so the diary and the three things
            like it are found in one place instead of four. */}

        {/* Tools & More - compact launcher tiles */}
        <View style={styles.toolsSection}>
          <CollapsibleSection
            id="progression.tools"
            title="Tools & More"
            compact
            summary={`${tools.length} tools`}
          >
          <View style={styles.toolsGrid}>
            {tools.map(tool => {
              const ToolIcon = tool.icon;
              return (
                <TouchableOpacity
                  key={tool.key}
                  activeOpacity={0.8}
                  onPress={tool.onPress}
                  style={[styles.toolTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <View testID={`tool-chip-${tool.key}`} style={[styles.toolIcon, { backgroundColor: theme.surfaceInset, borderColor: theme.border }]}>
                    <ToolIcon size={scale(16)} color={theme.textSecondary} />
                    <ClaimableBadge count={tool.badge ?? 0} />
                  </View>
                  <Text style={[styles.toolLabel, { color: theme.text }]} numberOfLines={1}>{tool.label}</Text>
                  <ChevronRight size={scale(14)} color={theme.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
          </CollapsibleSection>
        </View>
        {!embedded && (
          <View style={styles.profileActions}>
            {([{ label: 'Settings', icon: Settings, modal: 'settings' }, { label: 'Help & support', icon: CircleHelp, modal: 'help' }] as const).map(action => <MotionPressable key={action.modal} accessibilityLabel={action.label} onPress={() => setOpenModal(action.modal)} style={[styles.profileAction, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <action.icon color={accent.info} size={20} />
              <Text style={{ color: theme.text, fontSize: fontScale(12) }}>{action.label}</Text>
            </MotionPressable>)}
          </View>
        )}
      </ScrollView>

      {/* Modals - one at a time, mounted only while open. Several of these
          subscribe to the whole GameState (and SmartNotificationCenter
          evaluates the full notification catalogue before its own visibility
          check), so a closed one left mounted re-rendered on every tap and
          every week (CMP-6) - the same fix home.tsx made for PrestigeModal. */}
      {openModal === 'portrait' && <PortraitSheet onClose={closeModal} />}
      {openModal === 'achievements' && <AchievementsModal visible onClose={closeModal} />}
      {openModal === 'settings' && <SettingsModal visible onClose={closeModal} />}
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
      {/* Journal renders inline (it is a View, not a Modal), so it gets a
          wrapper here - the same treatment ShareLifeCard below already needed. */}
      <Modal
        visible={openModal === 'journal'}
        animationType="slide"
        transparent={false}
        onRequestClose={closeModal}
      >
        <View style={[styles.journalSheet, { backgroundColor: theme.background, paddingTop: insets.top }]}>
          {/* Journal draws its own "Life Journal" title, so the sheet head
              only carries the Done button (it used to show two titles). */}
          <View style={styles.journalSheetHead}>
            <TouchableOpacity
              onPress={closeModal}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Close journal"
            >
              <Text style={[styles.journalSheetClose, { color: theme.textSecondary }]}>Done</Text>
            </TouchableOpacity>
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
        animationType="slide"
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

/**
 * A neutral tile with ONE accent. The four tiles used to bring four tints
 * (blue, green, purple, gold) for four plain counts; the icon shape already
 * tells them apart, so the chip is neutral and every icon uses the brand
 * accent.
 */
const PROFILE_STAT_ICON_COLOR = accent.info;

function StatCard({
  theme,
  icon: Icon,
  value,
  label,
}: {
  theme: ReturnType<typeof getThemeColors>;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  value: string;
  label: string;
}) {
  return (
    <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View testID="profile-stat-icon-chip" style={[styles.statIcon, { backgroundColor: theme.surfaceInset }]}>
        <Icon size={scale(16)} color={PROFILE_STAT_ICON_COLOR} />
      </View>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: layoutSpace.compact, padding: layoutSpace.compact, borderRadius: layoutRadius.lg, borderWidth: StyleSheet.hairlineWidth },
  profileIdentityText: { flex: 1, gap: layoutSpace.xs },
  profileFrame: { borderRadius: layoutRadius.full, borderWidth: 2 },
  profileActions: { flexDirection: 'row', flexWrap: 'wrap', gap: layoutSpace.sm, marginVertical: layoutSpace.compact },
  profileAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: layoutSpace.sm, padding: layoutSpace.compact, borderRadius: layoutRadius.lg, borderWidth: 1 },
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  contentInner: {
    padding: responsiveSpacing.md,
    gap: layoutSpace.compact,
  },
  embeddedHeaderReset: {
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  // Hero
  heroCard: {
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    gap: layoutSpace.xs,
  },
  heroCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
  },
  heroLabel: {
    fontSize: fontScale(12),
    fontWeight: '600',
    flex: 1,
  },
  heroValue: {
    ...tier1Value,
  },
  /** Legacy Pass as a supporting row under the lead: tier 3 label, tier 4 value. */
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.sm,
    marginTop: rhythm.tight,
    paddingVertical: layoutSpace.sm,
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: scale(44),
  },
  supportLabel: {
    ...tier3,
    fontWeight: '500',
  },
  supportBar: {
    flex: 1,
    height: scale(4),
    borderRadius: layoutRadius.sm,
    overflow: 'hidden',
    marginHorizontal: layoutSpace.xs,
  },
  supportValue: {
    ...tier4,
    fontVariant: ['tabular-nums'],
  },
  heroMeta: {
    fontSize: fontScale(11),
    fontWeight: '600',
  },
  heroBarFill: {
    height: '100%',
    borderRadius: layoutRadius.sm,
  },
  // Generic card
  card: {
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    gap: layoutSpace.sm,
  },
  cardTitle: {
    fontSize: fontScale(16),
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
  },
  progressCount: {
    fontSize: fontScale(13),
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressBar: {
    height: scale(8),
    borderRadius: layoutRadius.sm,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: layoutRadius.sm,
  },
  progressPct: {
    fontSize: fontScale(11),
    fontWeight: '700',
  },
  // Stats
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: layoutSpace.compact,
  },
  statCard: {
    flexGrow: 1,
    flexBasis: '46%',
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    alignItems: 'center',
    gap: layoutSpace.xs,
  },
  statIcon: {
    width: scale(34),
    height: scale(34),
    borderRadius: layoutRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: fontScale(22),
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: fontScale(11),
    fontWeight: '600',
    textAlign: 'center',
  },
  // Tools
  journalSheet: {
    flex: 1,
  },
  journalBody: {
    flex: 1,
  },
  journalSheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
  },
  journalSheetClose: {
    fontSize: fontScale(15),
    fontWeight: '600',
  },
  toolsSection: {
    gap: layoutSpace.sm,
  },
  toolsGrid: {
    gap: layoutSpace.sm,
  },
  toolTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.compact,
    borderRadius: responsiveBorderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: layoutSpace.compact,
    paddingHorizontal: responsiveSpacing.md,
  },
  toolIcon: {
    width: scale(32),
    height: scale(32),
    borderRadius: layoutRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolLabel: {
    flex: 1,
    fontSize: fontScale(14),
    fontWeight: '600',
  },});

export default React.memo(ProgressionScreen);
