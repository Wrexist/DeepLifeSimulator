import { actionColors, colors, elevationStyle, getThemeColors, radius, uiPalette, withAlpha } from '@/lib/config/theme';
import React, { useState } from 'react';
import { View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Dimensions } from 'react-native';
import Sheet from '@/components/ui/Sheet';
// import { BlurView } from 'expo-blur'; // Removed - TurboModule crash fix
import {
  Bell,
  BellOff,
  X,
  Settings,
  Check,
  AlertCircle,
  Info,
  Lightbulb,
  Calendar,
  PartyPopper,
  MessageSquare,
  Trash2,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { SmartNotification, NotificationContext, useSmartNotifications, smartNotificationSystem, resolveNotificationPrefs, type NotificationPrefKey } from '@/utils/smartNotifications';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { useFeedback } from '@/utils/feedbackSystem';
import { CLOSE_BUTTON_A11Y, hitSlopToMinTarget } from '@/utils/touchTargets';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface SmartNotificationCenterProps {
  visible: boolean;
  onClose: () => void;
}

const { width: _width, height } = Dimensions.get('window');

export default function SmartNotificationCenter({
  visible,
  onClose,
}: SmartNotificationCenterProps) {
  const { gameState } = useGame();
  const { buttonPress, haptic } = useFeedback();
  // Surfaces and chips resolve from the theme tokens. The filter chips and the
  // cards used to hard-code light-theme fills (lightSurface / white), so the
  // shipped dark sheet showed white pills with dark text (VIS2-12).
  const theme = getThemeColors(gameState.settings.darkMode);
  const themed = {
    filterChip: { backgroundColor: theme.surfaceInteractive, borderColor: theme.border },
    filterChipActive: { backgroundColor: actionColors.primary, borderColor: actionColors.primary },
    filterText: { color: theme.textSecondary },
    card: { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
    panel: { backgroundColor: theme.surfaceElevated },
  };
  
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'unread' | 'achievement' | 'warning' | 'tip'>('all');
  const [showSettings, setShowSettings] = useState(false);
  // Read from the save, not component state (CMP-4): local state reset on
  // every close and the weekly ticker never saw it.
  const setGameState = useSetGameState();
  const notificationPreferences = resolveNotificationPrefs(gameState.settings);


  // Create notification context
  const notificationContext: NotificationContext = {
    gameState,
    timeOfDay: getTimeOfDay(),
    dayOfWeek: new Date().getDay(),
    season: getSeason(),
    recentActions: [], // This would be populated from game state
    userPreferences: notificationPreferences,
  };

  const { notifications, showNotification, clearHistory } = useSmartNotifications(notificationContext);

  // The slide-up and fade are the Sheet's (Stage 2 S2D).

  // "Unread" = never shown, read from the two places a show is actually
  // recorded: this session's history and the save's `shownNotificationIds`.
  // It used to test `notification.lastShown`, a field nothing writes, so the
  // tab listed everything (CMP-5).
  const sessionShown = smartNotificationSystem.getNotificationHistory();
  const savedShown = new Set(gameState.shownNotificationIds ?? []);
  const filteredNotifications = notifications.filter(notification => {
    switch (selectedFilter) {
      case 'unread':
        return !sessionShown.has(notification.id) && !savedShown.has(notification.id);
      case 'achievement':
        return notification.type === 'achievement';
      case 'warning':
        return notification.type === 'warning';
      case 'tip':
        return notification.type === 'tip';
      default:
        return true;
    }
  });

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'achievement': return <Check size={20} color={colors.palette.success} />;
      case 'milestone': return <Calendar size={20} color={colors.palette.info} />;
      case 'warning': return <AlertCircle size={20} color={colors.palette.warning} />;
      case 'tip': return <Lightbulb size={20} color={colors.palette.warning} />;
      case 'reminder': return <Bell size={20} color={uiPalette.lightMuted} />;
      case 'celebration': return <PartyPopper size={20} color={colors.palette.fitness} />;
      case 'suggestion': return <MessageSquare size={20} color="#06B6D4" />;
      default: return <Info size={20} color={uiPalette.lightMuted} />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return '#DC2626';
      case 'high': return colors.palette.danger;
      case 'medium': return colors.palette.warning;
      case 'low': return uiPalette.lightMuted;
      default: return uiPalette.lightMuted;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'wealth': return colors.palette.success;
      case 'health': return colors.palette.danger;
      case 'social': return colors.palette.info;
      case 'career': return colors.palette.warning;
      case 'family': return colors.palette.fitness;
      case 'education': return '#06B6D4';
      case 'general': return uiPalette.lightMuted;
      default: return uiPalette.lightMuted;
    }
  };

  const handleNotificationPress = (notification: SmartNotification) => {
    buttonPress();
    haptic('light');
    showNotification(notification);
  };

  const handleClearAll = () => {
    buttonPress();
    haptic('medium');
    clearHistory();
  };

  const handleFilterChange = (filter: typeof selectedFilter) => {
    buttonPress();
    haptic('light');
    setSelectedFilter(filter);
  };

  const handlePreferenceToggle = (key: NotificationPrefKey) => {
    buttonPress();
    haptic('light');
    // Toggle against `prev`, inside the updater, so a double tap in one batch
    // flips twice rather than reading a stale value twice.
    setGameState(prev => {
      const current = resolveNotificationPrefs(prev.settings);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          notificationPrefs: {
            showTips: current.showTips,
            showMilestones: current.showMilestones,
            showWarnings: current.showWarnings,
            showSuggestions: current.showSuggestions,
            [key]: !current[key],
          },
        },
      };
    });
  };

  if (!visible) return null;

  return (
    // A bottom Sheet (Stage 2 S2D): scrim, surface, motion, safe area. Back,
    // the header's close and a swipe down close; a tap outside never did.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="bottom"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      containerStyle={styles.container}
      testID="smart-notifications-sheet"
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Bell size={24} color={colors.palette.info} />
          <Text style={[styles.headerTitle, gameState.settings.darkMode && styles.headerTitleDark]}>
            Smart Notifications
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              buttonPress();
              haptic('light');
              setShowSettings(!showSettings);
            }}
            style={({ pressed }) => [styles.headerButton, pressed && { opacity: PRESSED_OPACITY }]}
            hitSlop={hitSlopToMinTarget(36)}
            accessibilityRole="button"
            accessibilityLabel="Notification preferences"
            accessibilityState={{ expanded: showSettings }}
          >
            <Settings size={20} color={gameState.settings.darkMode ? uiPalette.white : uiPalette.slate} />
          </Pressable>
          <Pressable
            onPress={() => {
              buttonPress();
              haptic('light');
              onClose();
            }}
            style={({ pressed }) => [styles.headerButton, pressed && { opacity: PRESSED_OPACITY }]}
            hitSlop={hitSlopToMinTarget(36)}
            {...CLOSE_BUTTON_A11Y}
          >
            <X size={20} color={gameState.settings.darkMode ? uiPalette.white : uiPalette.slate} />
          </Pressable>
        </View>
      </View>

      {/* Settings Panel */}
      {showSettings && (
        <View style={[styles.settingsPanel, themed.panel]}>
          <Text style={[styles.settingsTitle, gameState.settings.darkMode && styles.settingsTitleDark]}>
            Notification Preferences
          </Text>
          
          <View style={styles.settingsList}>
            <Pressable
              onPress={() => handlePreferenceToggle('showTips')}
              style={({ pressed }) => [styles.settingItem, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="switch"
              accessibilityLabel="Show Tips"
              accessibilityState={{ checked: !!notificationPreferences.showTips }}
            >
              <View style={styles.settingInfo}>
                <Lightbulb size={20} color={colors.palette.warning} />
                <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                  Show Tips
                </Text>
              </View>
              {notificationPreferences.showTips ? (
                <Check size={20} color={colors.palette.success} />
              ) : (
                <X size={20} color={uiPalette.lightMuted} />
              )}
            </Pressable>

            <Pressable
              onPress={() => handlePreferenceToggle('showMilestones')}
              style={({ pressed }) => [styles.settingItem, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="switch"
              accessibilityLabel="Show Milestones"
              accessibilityState={{ checked: !!notificationPreferences.showMilestones }}
            >
              <View style={styles.settingInfo}>
                <Calendar size={20} color={colors.palette.info} />
                <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                  Show Milestones
                </Text>
              </View>
              {notificationPreferences.showMilestones ? (
                <Check size={20} color={colors.palette.success} />
              ) : (
                <X size={20} color={uiPalette.lightMuted} />
              )}
            </Pressable>

            <Pressable
              onPress={() => handlePreferenceToggle('showWarnings')}
              style={({ pressed }) => [styles.settingItem, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="switch"
              accessibilityLabel="Show Warnings"
              accessibilityState={{ checked: !!notificationPreferences.showWarnings }}
            >
              <View style={styles.settingInfo}>
                <AlertCircle size={20} color={colors.palette.warning} />
                <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                  Show Warnings
                </Text>
              </View>
              {notificationPreferences.showWarnings ? (
                <Check size={20} color={colors.palette.success} />
              ) : (
                <X size={20} color={uiPalette.lightMuted} />
              )}
            </Pressable>

            <Pressable
              onPress={() => handlePreferenceToggle('showSuggestions')}
              style={({ pressed }) => [styles.settingItem, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="switch"
              accessibilityLabel="Show Suggestions"
              accessibilityState={{ checked: !!notificationPreferences.showSuggestions }}
            >
              <View style={styles.settingInfo}>
                <MessageSquare size={20} color="#06B6D4" />
                <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                  Show Suggestions
                </Text>
              </View>
              {notificationPreferences.showSuggestions ? (
                <Check size={20} color={colors.palette.success} />
              ) : (
                <X size={20} color={uiPalette.lightMuted} />
              )}
            </Pressable>
          </View>

          <Pressable accessibilityRole="button"
            onPress={handleClearAll}
            style={({ pressed }) => [styles.clearButton, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Trash2 size={16} color={colors.palette.danger} />
            <Text style={styles.clearButtonText}>Clear All History</Text>
          </Pressable>
        </View>
      )}

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filters}>
            {[
              { key: 'all', label: 'All' },
              { key: 'unread', label: 'Unread' },
              { key: 'achievement', label: 'Achievements' },
              { key: 'warning', label: 'Warnings' },
              { key: 'tip', label: 'Tips' },
            ].map(filter => (
              <Pressable accessibilityRole="button"
                key={filter.key}
                onPress={() => handleFilterChange(filter.key as typeof selectedFilter)}
                testID={`notif-filter-${filter.key}`}
                accessibilityState={{ selected: selectedFilter === filter.key }}
                style={({ pressed }) => [[
                  styles.filterButton,
                  themed.filterChip,
                  selectedFilter === filter.key && themed.filterChipActive,
                ], pressed && { opacity: PRESSED_OPACITY }]}
              >
                <Text style={[
                  styles.filterButtonText,
                  themed.filterText,
                  selectedFilter === filter.key && styles.filterButtonTextActive,
                ]}>
                  {filter.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Notifications List */}
      <ScrollView style={styles.notificationsList} showsVerticalScrollIndicator={false}>
        {filteredNotifications.length === 0 ? (
          <View style={styles.emptyState}>
            <BellOff size={48} color={uiPalette.lightMuted} />
            <Text style={[styles.emptyStateText, gameState.settings.darkMode && styles.emptyStateTextDark]}>
              No notifications
            </Text>
            <Text style={[styles.emptyStateSubtext, gameState.settings.darkMode && styles.emptyStateSubtextDark]}>
              {selectedFilter === 'all' 
                ? 'You\'re all caught up' 
                : `No ${selectedFilter} notifications`}
            </Text>
          </View>
        ) : (
          filteredNotifications.map(notification => (
            <Pressable accessibilityRole="button"
              key={notification.id}
              onPress={() => handleNotificationPress(notification)}
              style={({ pressed }) => [[styles.notificationCard, themed.card], pressed && { opacity: 0.8 }]}
              testID={`notif-card-${notification.id}`}
            >
              <View style={styles.notificationHeader}>
                <View style={styles.notificationIcon}>
                  {getNotificationIcon(notification.type)}
                </View>
                <View style={styles.notificationInfo}>
                  <Text style={[styles.notificationTitle, gameState.settings.darkMode && styles.notificationTitleDark]}>
                    {notification.title}
                  </Text>
                  <Text style={[styles.notificationMessage, gameState.settings.darkMode && styles.notificationMessageDark]}>
                    {notification.message}
                  </Text>
                </View>
                <View style={styles.notificationMeta}>
                  <View style={[
                    styles.priorityIndicator,
                    { backgroundColor: getPriorityColor(notification.priority) }
                  ]} />
                  <View style={[
                    styles.categoryIndicator,
                    { backgroundColor: getCategoryColor(notification.category) }
                  ]} />
                </View>
              </View>
              
              <View style={styles.notificationFooter}>
                <Text style={[styles.notificationCategory, gameState.settings.darkMode && styles.notificationCategoryDark]}>
                  {notification.category}
                </Text>
                <Text style={[styles.notificationPriority, gameState.settings.darkMode && styles.notificationPriorityDark]}>
                  {notification.priority}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </Sheet>
  );
}

// Helper functions
const getTimeOfDay = (): 'morning' | 'afternoon' | 'evening' | 'night' => {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
};

const getSeason = (): 'spring' | 'summer' | 'autumn' | 'winter' => {
  const month = new Date().getMonth();
  if (month >= 2 && month < 5) return 'spring';
  if (month >= 5 && month < 8) return 'summer';
  if (month >= 8 && month < 11) return 'autumn';
  return 'winter';
};

const styles = StyleSheet.create({
  // Layout only: the Sheet owns fill, radius, clip, shadow and position.
  container: {
    height: height * 0.8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    ...tier1Title,
    color: uiPalette.surface,
    marginLeft: 12,
  },
  headerTitleDark: {
    color: uiPalette.white,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerButton: {
    padding: 8,
    backgroundColor: withAlpha(colors.palette.info, 0.1),
    borderRadius: radius.control,
  },
  settingsPanel: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: radius.card,
    padding: 16,
  },
  settingsTitle: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: uiPalette.slate,
    marginBottom: 12,
  },
  settingsTitleDark: {
    color: uiPalette.secondary,
  },
  settingsList: {
    gap: 8,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingLabel: {
    fontSize: fontScale(14),
    color: uiPalette.slate,
  },
  settingLabelDark: {
    color: uiPalette.secondary,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 8,
    backgroundColor: withAlpha(colors.palette.danger, 0.1),
    borderRadius: radius.control,
  },
  clearButtonText: {
    fontSize: fontScale(14),
    fontWeight: '500',
    color: colors.palette.danger,
  },
  filtersContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  filterButtonText: {
    fontSize: fontScale(14),
    fontWeight: '500',
  },
  filterButtonTextActive: {
    color: uiPalette.white,
  },
  notificationsList: {
    flex: 1,
    paddingHorizontal: 20,
  },
  emptyState: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    ...tier2,
    color: uiPalette.slate,
    marginTop: 16,
  },
  emptyStateTextDark: {
    color: uiPalette.secondary,
  },
  emptyStateSubtext: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    marginTop: 4,
    textAlign: 'left',
  },
  emptyStateSubtextDark: {
    color: uiPalette.muted,
  },
  notificationCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    ...elevationStyle('e1'),
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  notificationIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: withAlpha(colors.palette.info, 0.1),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  notificationInfo: {
    flex: 1,
  },
  notificationTitle: {
    ...tier2,
    color: uiPalette.surface,
    marginBottom: 4,
  },
  notificationTitleDark: {
    color: uiPalette.white,
  },
  notificationMessage: {
    fontSize: fontScale(14),
    color: uiPalette.lightMuted,
    lineHeight: fontScale(20),
  },
  notificationMessageDark: {
    color: uiPalette.muted,
  },
  notificationMeta: {
    alignItems: 'center',
    gap: 4,
  },
  priorityIndicator: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  categoryIndicator: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  notificationFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notificationCategory: {
    fontSize: fontScale(12),
    fontWeight: '500',
    color: uiPalette.lightMuted,
    textTransform: 'capitalize',
  },
  notificationCategoryDark: {
    color: uiPalette.muted,
  },
  notificationPriority: {
    fontSize: fontScale(12),
    fontWeight: '500',
    color: uiPalette.lightMuted,
    textTransform: 'capitalize',
  },
  notificationPriorityDark: {
    color: uiPalette.muted,
  },
});

