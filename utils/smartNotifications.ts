import { GameState } from '@/contexts/game/types';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { showAchievementToast } from './achievementToast';
import { FeedbackSystem } from './feedbackSystem';
import { friendsOf } from '@/lib/events/socialCircle';
import { homeTipVitalOnScreen } from '@/lib/goals/vitalAlerts';


/**
 * Net worth rose at least 10% (and $1,000) between the two latest
 * `netWorthHistory` samples, and the latest sample was taken this week - the
 * only weeks on which "grown significantly" is a reading of the save rather
 * than a guess. The samples are written every 10 weeks by the tick.
 */
export function wealthGrewRecently(state: GameState): boolean {
  const history = state.lifetimeStatistics?.netWorthHistory;
  if (!Array.isArray(history) || history.length < 2) return false;
  const latest = history[history.length - 1];
  const before = history[history.length - 2];
  if (!latest || !before || latest.week !== (state.weeksLived || 0)) return false;
  const gain = latest.value - before.value;
  return gain >= 1000 && gain >= Math.abs(before.value) * 0.1;
}

export interface SmartNotification {
  id: string;
  type: 'achievement' | 'milestone' | 'warning' | 'tip' | 'reminder' | 'celebration' | 'suggestion';
  title: string;
  message: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: 'wealth' | 'health' | 'social' | 'career' | 'family' | 'education' | 'general';
  icon?: string;
  /**
   * Gem reward for a GENUINE achievement notification. Only notifications that are
   * both `type: 'achievement'` and carry a positive `rewardGems` are allowed to use
   * the "ACHIEVEMENT UNLOCKED!" popup (see `displayNotification`). Every other
   * notification — tips, warnings, celebrations, milestones, reminders, suggestions
   * and the legacy 0-reward "achievement" entries — surfaces in the notification
   * center instead. Undefined/0 means "not a rewarded achievement": no popup.
   */
  rewardGems?: number;
  action?: {
    label: string;
    onPress: () => void;
  };
  autoDismiss?: boolean;
  dismissAfter?: number; // milliseconds
  showOnce?: boolean;
  conditions?: {
    minAge?: number;
    maxAge?: number;
    minMoney?: number;
    maxMoney?: number;
    minHealth?: number;
    maxHealth?: number;
    minHappiness?: number;
    maxHappiness?: number;
    minEnergy?: number;
    maxEnergy?: number;
    hasJob?: boolean;
    hasSpouse?: boolean;
    hasChildren?: boolean;
    hasCompany?: boolean;
    hasProperty?: boolean;
    hasCrypto?: boolean;
    hasDebt?: boolean;
    isInJail?: boolean;
    hasDiseases?: boolean;
    /**
     * A disease was cured in the last week. "Disease Cured!" used to key on
     * `hasDiseases: false` alone, which is true for every healthy player, so it
     * fired every 12 hours from the first week of a life that had never been
     * ill (tester pass, 2026-10-10).
     */
    curedDiseaseRecently?: boolean;
    /**
     * VIS-25: stand down while Home's contextual tip is already warning about
     * this vital ON SCREEN. The toast and the tip used to show at once with
     * different copy and different advice; the tip names the free fix and
     * routes to it, so it owns the warning. A dismissed tip, or a player on
     * any other screen (the HUD advances the week from every tab), leaves the
     * toast as the reminder. Read from `homeTipVitalOnScreen`
     * (lib/goals/vitalAlerts), which Home's tip host reports while it is
     * focused (review N5).
     */
    unlessHomeTipShows?: 'health' | 'happiness' | 'energy';
    hasCriticalDisease?: boolean;
    hasDeathWarning?: boolean;
    /**
     * Weeks into THIS life (v43 `lifeStartWeek` baseline) the player must have
     * lived before the notification is eligible. A celebration for "all stats
     * above 90" fired on the first tick of every new life, when the stats had
     * started at 100 and done nothing but fall - praise for a week the player
     * had not yet played, delivered on top of the first wage and the first
     * daily reward. Program 6.
     */
    minWeeksInLife?: number;
    /** At least one relationship of type `friend` (not the seeded parents). */
    hasFriend?: boolean;
    /** Any income has been earned this life (`lifetimeStatistics.totalMoneyEarned`). */
    hasEarnedIncome?: boolean;
    /**
     * Net worth rose at least 10% (and $1,000) between the two latest
     * `netWorthHistory` samples, and the latest was taken this week.
     */
    wealthGrewRecently?: boolean;
  };
  cooldown?: number; // hours between notifications
  lastShown?: number;
}

export interface NotificationContext {
  gameState: GameState;
  previousGameState?: GameState;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
  dayOfWeek: number;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  recentActions: string[];
  userPreferences: {
    showTips: boolean;
    showMilestones: boolean;
    showWarnings: boolean;
    showSuggestions: boolean;
    notificationFrequency: 'low' | 'medium' | 'high';
  };
}

/** The four category toggles a player can switch off in the notification panel. */
export type NotificationPrefKey = 'showTips' | 'showMilestones' | 'showWarnings' | 'showSuggestions';

/**
 * The player's notification categories, read from the SAVE (CMP-4, v57).
 *
 * The panel's toggles used to live in component `useState`: they reset to "all
 * on" every time the panel closed, and the weekly ticker - the only place a
 * notification surfaces on its own - hard-coded all four on and never saw them.
 * Switching warnings off therefore did nothing at all. `settings.notificationPrefs`
 * is a carve-out: absent, or any key absent, means ON, which is what every
 * save written before v57 showed.
 */
export function resolveNotificationPrefs(
  settings: { notificationPrefs?: Partial<Record<NotificationPrefKey, boolean>> } | null | undefined,
): NotificationContext['userPreferences'] {
  const stored = settings?.notificationPrefs;
  const on = (key: NotificationPrefKey) => !(stored && typeof stored === 'object' && stored[key] === false);
  return {
    showTips: on('showTips'),
    showMilestones: on('showMilestones'),
    showWarnings: on('showWarnings'),
    showSuggestions: on('showSuggestions'),
    notificationFrequency: 'medium',
  };
}

class SmartNotificationSystem {
  private static instance: SmartNotificationSystem;
  private notifications: SmartNotification[] = [];
  private feedbackSystem: FeedbackSystem;
  private notificationHistory: Map<string, number> = new Map();

  private constructor() {
    this.feedbackSystem = FeedbackSystem.getInstance();
    this.initializeNotifications();
  }

  static getInstance(): SmartNotificationSystem {
    if (!SmartNotificationSystem.instance) {
      SmartNotificationSystem.instance = new SmartNotificationSystem();
    }
    return SmartNotificationSystem.instance;
  }

  private initializeNotifications() {
    this.notifications = [
      // Achievement Notifications
      {
        id: 'first_money',
        type: 'achievement',
        title: 'First Earnings!',
        message: 'Congratulations! You earned your first money. Keep working to build your wealth!',
        priority: 'medium',
        category: 'wealth',
        icon: '💰',
        // Earned, not held: every life starts with cash, so `minMoney` alone
        // congratulated a player who had earned nothing (2026-10-21 audit).
        conditions: { hasEarnedIncome: true },
        showOnce: true,
      },
      {
        id: 'first_million',
        type: 'achievement',
        title: 'Millionaire!',
        message: 'Incredible! You\'ve reached your first million. You\'re on your way to financial freedom!',
        priority: 'high',
        category: 'wealth',
        icon: '🎉',
        conditions: { minMoney: 1000000 },
        showOnce: true,
      },
      {
        id: 'first_job',
        type: 'achievement',
        title: 'First Job!',
        message: 'Great! You got your first job. This is the start of your career journey!',
        priority: 'medium',
        category: 'career',
        icon: '💼',
        conditions: { hasJob: true },
        showOnce: true,
      },
      {
        id: 'first_friend',
        type: 'achievement',
        title: 'First Friend!',
        message: 'Wonderful! You made your first friend. Building relationships is key to happiness!',
        priority: 'medium',
        category: 'social',
        icon: '👥',
        // A real friend, not just being 18 (2026-10-21 audit).
        conditions: { hasFriend: true },
        showOnce: true,
      },
      {
        id: 'married',
        type: 'achievement',
        title: 'Married!',
        message: 'Congratulations on getting married! May your life together be filled with joy!',
        priority: 'high',
        category: 'family',
        icon: '💍',
        conditions: { hasSpouse: true },
        showOnce: true,
      },
      {
        id: 'first_child',
        type: 'achievement',
        title: 'First Child!',
        message: 'Amazing! You\'re now a parent. This is one of life\'s greatest adventures!',
        priority: 'high',
        category: 'family',
        icon: '👶',
        conditions: { hasChildren: true },
        showOnce: true,
      },

      // Milestone Notifications
      {
        id: 'age_milestone_25',
        type: 'milestone',
        title: 'Quarter Century!',
        message: 'You\'ve reached 25! This is a great time to focus on your career and relationships.',
        priority: 'medium',
        category: 'general',
        icon: '🎂',
        conditions: { minAge: 25, maxAge: 25 },
        showOnce: true,
      },
      {
        id: 'age_milestone_30',
        type: 'milestone',
        title: 'Dirty Thirty!',
        message: 'Welcome to your 30s! Time to focus on stability and long-term goals.',
        priority: 'medium',
        category: 'general',
        icon: '🎂',
        conditions: { minAge: 30, maxAge: 30 },
        showOnce: true,
      },
      {
        id: 'age_milestone_50',
        type: 'milestone',
        title: 'Half Century!',
        message: 'You\'ve reached 50! This is a time for reflection and enjoying the fruits of your labor.',
        priority: 'medium',
        category: 'general',
        icon: '🎂',
        conditions: { minAge: 50, maxAge: 50 },
        showOnce: true,
      },
      {
        id: 'centenarian',
        type: 'milestone',
        title: 'Centenarian!',
        message: 'Incredible! You\'ve lived to 100! You\'ve truly mastered the art of living.',
        priority: 'high',
        category: 'general',
        icon: '🎂',
        conditions: { minAge: 100, maxAge: 100 },
        showOnce: true,
      },

      // Disease Notifications
      {
        id: 'new_disease',
        type: 'warning',
        title: 'New Health Condition',
        message: 'You\'ve contracted a health condition. Visit a doctor or hospital for treatment.',
        priority: 'high',
        category: 'health',
        icon: '🏥',
        conditions: { hasDiseases: true },
        cooldown: 72, // 72 hours between notifications (was 24)
      },
      {
        id: 'disease_cured',
        type: 'celebration',
        title: 'Disease Cured!',
        message: 'Great news! Your health condition has been successfully treated.',
        priority: 'medium',
        category: 'health',
        icon: '✅',
        conditions: { hasDiseases: false, curedDiseaseRecently: true },
        cooldown: 12,
      },
      {
        id: 'critical_disease_warning',
        type: 'warning',
        title: 'Critical Health Warning',
        message: 'You have a critical health condition requiring immediate treatment!',
        priority: 'critical',
        category: 'health',
        icon: '🚨',
        conditions: { hasCriticalDisease: true },
        cooldown: 24, // Was 6h — less spammy
      },
      {
        id: 'death_warning_disease',
        type: 'warning',
        title: 'Death Warning',
        message: 'URGENT: Your condition is life-threatening! Seek treatment immediately!',
        priority: 'critical',
        category: 'health',
        icon: '💀',
        conditions: { hasDeathWarning: true },
        cooldown: 6, // Was 1h — still urgent but less spammy
      },

      // Warning Notifications
      {
        id: 'low_health_warning',
        type: 'warning',
        title: 'Health Warning',
        message: 'Health is low. A walk in Life → Health is free; food in the Market helps too.',
        priority: 'high',
        category: 'health',
        icon: '⚠️',
        conditions: { minHealth: 0, maxHealth: 15, unlessHomeTipShows: 'health' },
        cooldown: 72, // Was 24h, threshold was 30 — only warn when truly critical
      },
      {
        id: 'low_happiness_warning',
        type: 'warning',
        title: 'Happiness Warning',
        message: 'Happiness is low. Meditation and a walk in Life → Health are free.',
        priority: 'high',
        category: 'health',
        icon: '😢',
        conditions: { minHappiness: 0, maxHappiness: 15, unlessHomeTipShows: 'happiness' },
        cooldown: 72, // Was 24h, threshold was 30
      },
      {
        id: 'low_energy_warning',
        type: 'warning',
        title: 'Energy Warning',
        message: 'Low energy. Each week restores some; food in Life → Market restores it now.',
        priority: 'medium',
        category: 'health',
        icon: '😴',
        conditions: { minEnergy: 0, maxEnergy: 10, unlessHomeTipShows: 'energy' },
        cooldown: 48, // Was 12h, threshold was 20
      },
      {
        id: 'debt_warning',
        type: 'warning',
        title: 'Debt Warning',
        message: 'You\'re in debt! Consider finding ways to increase your income or reduce expenses.',
        priority: 'high',
        category: 'wealth',
        icon: '💸',
        conditions: { hasDebt: true },
        cooldown: 168, // Was 48h — once per week is enough
      },
      {
        id: 'jail_warning',
        type: 'warning',
        title: 'Jail Time',
        message: 'You\'re in jail! Use this time to reflect on your choices and plan for the future.',
        priority: 'critical',
        category: 'general',
        icon: '🔒',
        conditions: { isInJail: true },
        cooldown: 168, // Was 72h — player already knows they're in jail
      },

      // Tip Notifications
      {
        id: 'investment_tip',
        type: 'tip',
        title: 'Investment Tip',
        message: 'Consider investing in stocks or crypto to grow your wealth over time. Start small and diversify!',
        priority: 'low',
        category: 'wealth',
        icon: '💡',
        conditions: { minMoney: 10000, hasCrypto: false },
        cooldown: 168, // 1 week
      },
      {
        id: 'real_estate_tip',
        type: 'tip',
        title: 'Real Estate Tip',
        message: 'Real estate can be a great investment! Consider buying property to build long-term wealth.',
        priority: 'low',
        category: 'wealth',
        icon: '🏠',
        conditions: { minMoney: 50000, hasProperty: false },
        cooldown: 168,
      },
      {
        id: 'education_tip',
        type: 'tip',
        title: 'Education Tip',
        message: 'Education can open doors to better career opportunities. Consider investing in your skills!',
        priority: 'low',
        category: 'education',
        icon: '🎓',
        conditions: { minAge: 18, maxAge: 40 },
        cooldown: 168,
      },
      {
        id: 'health_tip',
        type: 'tip',
        title: 'Health Tip',
        message: 'Regular exercise and a healthy diet can improve your stats and help you live longer!',
        priority: 'low',
        category: 'health',
        icon: '💪',
        conditions: { minAge: 20 },
        cooldown: 168,
      },
      {
        id: 'social_tip',
        type: 'tip',
        title: 'Social Tip',
        message: 'Strong relationships are key to happiness. Make time for friends and family!',
        priority: 'low',
        category: 'social',
        icon: '👥',
        conditions: { minAge: 18 },
        cooldown: 168,
      },

      // Reminder Notifications
      {
        id: 'weekly_reminder',
        type: 'reminder',
        title: 'Weekly Reminder',
        message: 'Time to advance to the next week! Make sure to check your stats and plan your activities.',
        priority: 'medium',
        category: 'general',
        icon: '📅',
        cooldown: 168, // 1 week
      },
      {
        id: 'save_reminder',
        type: 'reminder',
        title: 'Save Reminder',
        message: 'Your game saves automatically after every week and every major action.',
        priority: 'low',
        category: 'general',
        icon: '💾',
        cooldown: 336, // 2 weeks
      },

      // Celebration Notifications
      {
        id: 'perfect_week',
        type: 'celebration',
        title: 'Perfect Week!',
        message: 'Amazing! You had a perfect week with all stats above 90. Keep up the great work!',
        priority: 'high',
        category: 'general',
        icon: '🌟',
        conditions: { minHealth: 90, minHappiness: 90, minEnergy: 90, minWeeksInLife: 4 },
        cooldown: 168,
      },
      {
        id: 'wealth_growth',
        type: 'celebration',
        title: '📈 Wealth Growth!',
        message: 'Excellent! Your net worth has grown significantly over the last ten weeks. You\'re on the right track!',
        priority: 'medium',
        category: 'wealth',
        icon: '📈',
        // It had no condition at all, so it congratulated every life every week.
        conditions: { wealthGrewRecently: true },
        cooldown: 168,
      },

      // Suggestion Notifications
      {
        id: 'career_suggestion',
        type: 'suggestion',
        title: 'Career Suggestion',
        message: 'Consider advancing your career or starting a business to increase your income potential.',
        priority: 'low',
        category: 'career',
        icon: '💼',
        conditions: { hasJob: true, minAge: 25 },
        cooldown: 336,
      },
      {
        id: 'family_suggestion',
        type: 'suggestion',
        title: 'Family Suggestion',
        message: 'Ready to settle down? Consider getting married and starting a family for a fulfilling life.',
        priority: 'low',
        category: 'family',
        icon: '👨‍👩‍👧‍👦',
        conditions: { minAge: 25, hasSpouse: false },
        cooldown: 336,
      },
      {
        id: 'retirement_suggestion',
        type: 'suggestion',
        title: 'Retirement Suggestion',
        message: 'You\'ve worked hard! Consider retiring and enjoying the fruits of your labor.',
        priority: 'low',
        category: 'career',
        icon: '🏖️',
        // `hasJob`: retiring clears the job, so without it a player who had
        // ALREADY retired was told to consider retiring, every month.
        conditions: { minAge: 60, minMoney: 1000000, hasJob: true },
        cooldown: 720, // 1 month
      },
    ];
  }

  public evaluateNotifications(context: NotificationContext): SmartNotification[] {
    const activeNotifications: SmartNotification[] = [];
    const now = Date.now();
    // Resolved ONCE per evaluation: the save's own record, or the seed derived
    // from state for a save written before v50. See `resolveShownIds`.
    const alreadyShown = new Set(this.resolveShownIds(context));

    for (const notification of this.notifications) {
      // Check if notification should be shown
      if (!this.shouldShowNotification(notification, context, now)) {
        continue;
      }

      // Check conditions
      if (notification.conditions && !this.checkConditions(notification.conditions, context.gameState)) {
        continue;
      }

      // Check cooldown
      if (notification.cooldown && this.isOnCooldown(notification.id, notification.cooldown, now)) {
        continue;
      }

      // Check if already shown (for showOnce notifications)
      if (notification.showOnce && this.hasBeenShown(notification.id, alreadyShown)) {
        continue;
      }

      // Check user preferences
      if (!this.matchesUserPreferences(notification, context.userPreferences)) {
        continue;
      }

      activeNotifications.push(notification);
    }

    // Sort by priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    activeNotifications.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return activeNotifications;
  }

  public showNotification(notification: SmartNotification, _context: NotificationContext): void {
    const now = Date.now();
    // Mark as shown
    this.notificationHistory.set(notification.id, now);
    
    // Show the notification
    this.displayNotification(notification);
    
    // Trigger appropriate feedback
    this.triggerFeedback(notification);
  }

  private shouldShowNotification(
    notification: SmartNotification,
    context: NotificationContext,
    _now: number
  ): boolean {
    // Check time-based conditions
    if (notification.conditions) {
      // Check age range
      if (notification.conditions.minAge && context.gameState.date.age < notification.conditions.minAge) {
        return false;
      }
      if (notification.conditions.maxAge && context.gameState.date.age > notification.conditions.maxAge) {
        return false;
      }

      // Check money range
      if (notification.conditions.minMoney && context.gameState.stats.money < notification.conditions.minMoney) {
        return false;
      }
      if (notification.conditions.maxMoney && context.gameState.stats.money > notification.conditions.maxMoney) {
        return false;
      }
    }

    return true;
  }

  private checkConditions(conditions: any, gameState: GameState): boolean {
    for (const [key, value] of Object.entries(conditions)) {
      switch (key) {
        case 'minWeeksInLife':
          if (weeksSinceLifeStart(gameState.weeksLived, gameState.lifeStartWeek) < (value as number)) return false;
          break;
        case 'minHealth':
          if (gameState.stats.health < (value as number)) return false;
          break;
        case 'maxHealth':
          if (gameState.stats.health > (value as number)) return false;
          break;
        case 'minHappiness':
          if (gameState.stats.happiness < (value as number)) return false;
          break;
        case 'maxHappiness':
          if (gameState.stats.happiness > (value as number)) return false;
          break;
        case 'minEnergy':
          if (gameState.stats.energy < (value as number)) return false;
          break;
        case 'maxEnergy':
          if (gameState.stats.energy > (value as number)) return false;
          break;
        case 'hasJob':
          if (!!gameState.currentJob !== (value as boolean)) return false;
          break;
        case 'hasSpouse':
          if (!!gameState.family?.spouse !== (value as boolean)) return false;
          break;
        case 'hasChildren':
          if ((gameState.family?.children?.length || 0) > 0 !== (value as boolean)) return false;
          break;
        case 'hasCompany':
          if ((gameState.companies?.length || 0) > 0 !== (value as boolean)) return false;
          break;
        case 'hasProperty':
          if ((gameState.realEstate?.filter(r => r.owned).length || 0) > 0 !== (value as boolean)) return false;
          break;
        case 'hasCrypto':
          if ((gameState.cryptos?.some(c => c.owned > 0) || false) !== (value as boolean)) return false;
          break;
        case 'hasDebt': {
          // Cash is clamped at 0 everywhere, so `money < 0` alone never fired.
          // Unpaid bills are the arrears bucket (v31 `overdueBalance`).
          const inDebt = gameState.stats.money < 0 || (gameState.overdueBalance ?? 0) > 0;
          if (inDebt !== (value as boolean)) return false;
          break;
        }
        case 'hasFriend':
          if ((friendsOf(gameState).length > 0) !== (value as boolean)) return false;
          break;
        case 'hasEarnedIncome':
          if (((gameState.lifetimeStatistics?.totalMoneyEarned ?? 0) > 0) !== (value as boolean)) return false;
          break;
        case 'wealthGrewRecently':
          if (wealthGrewRecently(gameState) !== (value as boolean)) return false;
          break;
        case 'isInJail':
          if ((gameState.jailWeeks > 0) !== (value as boolean)) return false;
          break;
        case 'hasDiseases':
          if ((gameState.diseases?.length || 0) > 0 !== (value as boolean)) return false;
          break;
        case 'unlessHomeTipShows':
          if (homeTipVitalOnScreen() === value) return false;
          break;
        case 'curedDiseaseRecently': {
          const now = gameState.weeksLived || 0;
          const recent = (gameState.diseaseHistory?.diseases || []).some(
            d => typeof d.curedWeek === 'number' && now - d.curedWeek <= 1
          );
          if (recent !== (value as boolean)) return false;
          break;
        }
        case 'hasCriticalDisease':
          const hasCritical = (gameState.diseases || []).some(d => d.severity === 'critical');
          if (hasCritical !== (value as boolean)) return false;
          break;
        case 'hasDeathWarning':
          const hasDeathWarning = (gameState.diseases || []).some(d => 
            'weeksUntilDeath' in d && typeof d.weeksUntilDeath === 'number' && d.weeksUntilDeath <= 4
          );
          if (hasDeathWarning !== (value as boolean)) return false;
          break;
      }
    }
    return true;
  }

  private isOnCooldown(notificationId: string, cooldownHours: number, now: number): boolean {
    const lastShown = this.notificationHistory.get(notificationId);
    if (!lastShown) return false;
    
    const cooldownMs = cooldownHours * 60 * 60 * 1000;
    return (now - lastShown) < cooldownMs;
  }

  private hasBeenShown(notificationId: string, alreadyShown: ReadonlySet<string>): boolean {
    // Session Map OR the set persisted in the save. The Map still matters within
    // a session: the state write is asynchronous, so a second evaluation can run
    // before the appended id has landed.
    return this.notificationHistory.has(notificationId) || alreadyShown.has(notificationId);
  }

  /**
   * Ids of every `showOnce` notification whose conditions are satisfied RIGHT
   * NOW, ignoring any record of having shown them.
   *
   * This is what a save with no `shownNotificationIds` seeds itself from. A save
   * where `hasSpouse` is true has already been told about the wedding - many
   * times over, which is the bug being fixed - so deriving the set from the
   * state is not a guess about the past, it is a reading of it.
   */
  public earnedShowOnceIds(context: NotificationContext): string[] {
    const now = Date.now();
    // The FULL eligibility test, conditions included. Checking only the
    // age/money ranges seeded 'married' and 'first_child' into every legacy
    // save - unmarried and childless ones too - and suppressed those moments
    // forever (2026-10-21 audit).
    return this.notifications
      .filter((n) =>
        n.showOnce &&
        this.shouldShowNotification(n, context, now) &&
        (!n.conditions || this.checkConditions(n.conditions, context.gameState)))
      .map((n) => n.id);
  }

  /**
   * The set to treat as already-shown for this evaluation: the save's own
   * record, or - for a save written before v50 - the seed above.
   */
  public resolveShownIds(context: NotificationContext): string[] {
    const stored = context.gameState?.shownNotificationIds;
    return Array.isArray(stored) ? stored : this.earnedShowOnceIds(context);
  }

  private matchesUserPreferences(notification: SmartNotification, preferences: any): boolean {
    switch (notification.type) {
      case 'tip':
        return preferences.showTips;
      case 'milestone':
        return preferences.showMilestones;
      case 'warning':
        return preferences.showWarnings;
      case 'suggestion':
        return preferences.showSuggestions;
      default:
        return true;
    }
  }

  private displayNotification(notification: SmartNotification): void {
    // The AchievementToast is the hard-branded "ACHIEVEMENT UNLOCKED!" popup (gem
    // reward chip + trophy). It is reserved for GENUINE achievements. Tips,
    // warnings (e.g. "You've contracted a health condition"), celebrations (e.g.
    // "perfect week"), milestones, reminders, suggestions and the legacy 0-reward
    // pseudo-"achievement" entries are NOT achievements — routing them here made
    // the popup fire for non-accomplishments awarding "+0". Those are surfaced by
    // the SmartNotificationCenter list (the Bell) and must never use this popup.
    //
    // Enqueue-site predicate (copy-agnostic): only a `type: 'achievement'`
    // notification that carries a positive gem reward may pop. No current entry
    // sets `rewardGems`, so today none pop here — but the gate stays correct if a
    // genuinely rewarded achievement notification is ever added. (utils/achievementToast
    // also enforces reward > 0 as a systemic backstop.)
    if (notification.type === 'achievement' && (notification.rewardGems ?? 0) > 0) {
      showAchievementToast(notification.title, notification.category, notification.rewardGems as number);
    }
  }

  private triggerFeedback(notification: SmartNotification): void {
    // The message used to be withheld here on purpose: the
    // feedbackSystem.{error,warning,info}(message) helpers rendered through the
    // "ACHIEVEMENT UNLOCKED!" popup, so forwarding copy made tips and warnings
    // mis-fire as achievements. Those helpers now route to the toast channel
    // instead, so the copy can travel with the buzz.
    //
    // That matters because the ticker fires once a week: a haptic and an error
    // SOUND with nothing on screen reads as a bug and teaches the player to
    // distrust the feedback. Only critical/high reach this path (the ticker
    // filters to those two), and both deserve to be readable.
    //
    // medium/low stay silent-with-no-copy: they are surfaced by the
    // notification center (the Bell) and are not worth an interruption.
    switch (notification.priority) {
      case 'critical':
        this.feedbackSystem.error(notification.message);
        break;
      case 'high':
        this.feedbackSystem.warning(notification.message);
        break;
      case 'medium':
      case 'low':
        this.feedbackSystem.info();
        break;
    }
  }

  public clearHistory(): void {
    this.notificationHistory.clear();
  }

  public getNotificationHistory(): Map<string, number> {
    return new Map(this.notificationHistory);
  }

  public addCustomNotification(notification: SmartNotification): void {
    this.notifications.push(notification);
  }

  public removeNotification(notificationId: string): void {
    this.notifications = this.notifications.filter(n => n.id !== notificationId);
  }
}

export const smartNotificationSystem = SmartNotificationSystem.getInstance();

// Hook for easy access
export const useSmartNotifications = (context: NotificationContext) => {
  const notifications = smartNotificationSystem.evaluateNotifications(context);
  
  const showNotification = (notification: SmartNotification) => {
    smartNotificationSystem.showNotification(notification, context);
  };

  const showAllNotifications = () => {
    notifications.forEach(notification => {
      smartNotificationSystem.showNotification(notification, context);
    });
  };

  return {
    notifications,
    showNotification,
    showAllNotifications,
    clearHistory: () => smartNotificationSystem.clearHistory(),
  };
};
