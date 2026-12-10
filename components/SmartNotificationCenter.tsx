import { actionColors, getThemeColors, uiPalette } from '@/lib/config/theme';
import React, { useState, useEffect, useRef } from 'react';
import { Platform, View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Modal,
  Dimensions } from 'react-native';
import Gradient from '@/components/ui/Gradient';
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
import { getPlatformShadows } from '@/utils/glassmorphismStyles';
import { tier1Title, tier2 } from '@/lib/config/hierarchy';
import { fontScale } from '@/utils/scaling';
const LinearGradient = Gradient;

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

  const slideAnim = useRef(new Animated.Value(height)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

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

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: height,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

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
      case 'achievement': return <Check size={20} color="#10B981" />;
      case 'milestone': return <Calendar size={20} color="#3B82F6" />;
      case 'warning': return <AlertCircle size={20} color="#F59E0B" />;
      case 'tip': return <Lightbulb size={20} color="#F59E0B" />;
      case 'reminder': return <Bell size={20} color={uiPalette.lightMuted} />;
      case 'celebration': return <PartyPopper size={20} color="#8B5CF6" />;
      case 'suggestion': return <MessageSquare size={20} color="#06B6D4" />;
      default: return <Info size={20} color={uiPalette.lightMuted} />;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return '#DC2626';
      case 'high': return '#EF4444';
      case 'medium': return '#F59E0B';
      case 'low': return uiPalette.lightMuted;
      default: return uiPalette.lightMuted;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'wealth': return '#10B981';
      case 'health': return '#EF4444';
      case 'social': return '#3B82F6';
      case 'career': return '#F59E0B';
      case 'family': return '#8B5CF6';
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
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
        <View style={[styles.blur, { backgroundColor: 'rgba(0, 0, 0, 0.5)' }]}>
          <Animated.View
            style={[
              styles.container,
              { transform: [{ translateY: slideAnim }] },
            ]}
          >
            <LinearGradient
              colors={gameState.settings.darkMode ? [uiPalette.surface, uiPalette.navy] : [uiPalette.paper, uiPalette.white]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gradient}
            >
              {/* Header */}
              <View style={styles.header}>
                <View style={styles.headerLeft}>
                  <Bell size={24} color="#3B82F6" />
                  <Text style={[styles.headerTitle, gameState.settings.darkMode && styles.headerTitleDark]}>
                    Smart Notifications
                  </Text>
                </View>
                <View style={styles.headerActions}>
                  <TouchableOpacity
                    onPress={() => {
                      buttonPress();
                      haptic('light');
                      setShowSettings(!showSettings);
                    }}
                    style={styles.headerButton}
                    hitSlop={hitSlopToMinTarget(36)}
                    accessibilityRole="button"
                    accessibilityLabel="Notification preferences"
                    accessibilityState={{ expanded: showSettings }}
                  >
                    <Settings size={20} color={gameState.settings.darkMode ? uiPalette.white : uiPalette.slate} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      buttonPress();
                      haptic('light');
                      onClose();
                    }}
                    style={styles.headerButton}
                    hitSlop={hitSlopToMinTarget(36)}
                    {...CLOSE_BUTTON_A11Y}
                  >
                    <X size={20} color={gameState.settings.darkMode ? uiPalette.white : uiPalette.slate} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Settings Panel */}
              {showSettings && (
                <View style={[styles.settingsPanel, themed.panel]}>
                  <Text style={[styles.settingsTitle, gameState.settings.darkMode && styles.settingsTitleDark]}>
                    Notification Preferences
                  </Text>
                  
                  <View style={styles.settingsList}>
                    <TouchableOpacity
                      onPress={() => handlePreferenceToggle('showTips')}
                      style={styles.settingItem}
                      accessibilityRole="switch"
                      accessibilityLabel="Show Tips"
                      accessibilityState={{ checked: !!notificationPreferences.showTips }}
                    >
                      <View style={styles.settingInfo}>
                        <Lightbulb size={20} color="#F59E0B" />
                        <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                          Show Tips
                        </Text>
                      </View>
                      {notificationPreferences.showTips ? (
                        <Check size={20} color="#10B981" />
                      ) : (
                        <X size={20} color={uiPalette.lightMuted} />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handlePreferenceToggle('showMilestones')}
                      style={styles.settingItem}
                      accessibilityRole="switch"
                      accessibilityLabel="Show Milestones"
                      accessibilityState={{ checked: !!notificationPreferences.showMilestones }}
                    >
                      <View style={styles.settingInfo}>
                        <Calendar size={20} color="#3B82F6" />
                        <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                          Show Milestones
                        </Text>
                      </View>
                      {notificationPreferences.showMilestones ? (
                        <Check size={20} color="#10B981" />
                      ) : (
                        <X size={20} color={uiPalette.lightMuted} />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handlePreferenceToggle('showWarnings')}
                      style={styles.settingItem}
                      accessibilityRole="switch"
                      accessibilityLabel="Show Warnings"
                      accessibilityState={{ checked: !!notificationPreferences.showWarnings }}
                    >
                      <View style={styles.settingInfo}>
                        <AlertCircle size={20} color="#F59E0B" />
                        <Text style={[styles.settingLabel, gameState.settings.darkMode && styles.settingLabelDark]}>
                          Show Warnings
                        </Text>
                      </View>
                      {notificationPreferences.showWarnings ? (
                        <Check size={20} color="#10B981" />
                      ) : (
                        <X size={20} color={uiPalette.lightMuted} />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handlePreferenceToggle('showSuggestions')}
                      style={styles.settingItem}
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
                        <Check size={20} color="#10B981" />
                      ) : (
                        <X size={20} color={uiPalette.lightMuted} />
                      )}
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={handleClearAll}
                    style={styles.clearButton}
                  >
                    <Trash2 size={16} color="#EF4444" />
                    <Text style={styles.clearButtonText}>Clear All History</Text>
                  </TouchableOpacity>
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
                      <TouchableOpacity accessibilityRole="button"
                        key={filter.key}
                        onPress={() => handleFilterChange(filter.key as typeof selectedFilter)}
                        testID={`notif-filter-${filter.key}`}
                        accessibilityState={{ selected: selectedFilter === filter.key }}
                        style={[
                          styles.filterButton,
                          themed.filterChip,
                          selectedFilter === filter.key && themed.filterChipActive,
                        ]}
                      >
                        <Text style={[
                          styles.filterButtonText,
                          themed.filterText,
                          selectedFilter === filter.key && styles.filterButtonTextActive,
                        ]}>
                          {filter.label}
                        </Text>
                      </TouchableOpacity>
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
                        ? 'You\'re all caught up!' 
                        : `No ${selectedFilter} notifications`}
                    </Text>
                  </View>
                ) : (
                  filteredNotifications.map(notification => (
                    <TouchableOpacity accessibilityRole="button"
                      key={notification.id}
                      onPress={() => handleNotificationPress(notification)}
                      style={[styles.notificationCard, themed.card]}
                      testID={`notif-card-${notification.id}`}
                      activeOpacity={0.8}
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
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </LinearGradient>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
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
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  blur: {
    flex: 1,
  },
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: height * 0.8,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    ...getPlatformShadows(6, 0.25, 4, 14),
  },
  gradient: {
    flex: 1,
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
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderRadius: 8,
  },
  settingsPanel: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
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
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
  },
  clearButtonText: {
    fontSize: fontScale(14),
    fontWeight: '500',
    color: '#EF4444',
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
    borderRadius: 20,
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
    alignItems: 'center',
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
    textAlign: 'center',
  },
  emptyStateSubtextDark: {
    color: uiPalette.muted,
  },
  notificationCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 2,
    ...Platform.select({
      web: { boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)' } as any,
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
    }),
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  notificationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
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
    borderRadius: 4,
  },
  categoryIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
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

