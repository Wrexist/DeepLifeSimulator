import SegmentedControl from '@/components/ui/SegmentedControl';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { saveBeforeLeaving } from '@/utils/saveBeforeLeaving';
import { Volume2, VolumeX , X, Vibrate,
  VibrateOff,
  Save, HelpCircle, Calendar, Settings, Sparkles, RefreshCw, MessageCircle, Users, Shield, Code, DollarSign, Gem, Gift, Megaphone, Bell, BellOff, Bug, Trash2 } from 'lucide-react-native';
import { actionColors, uiPalette, colors, withAlpha } from '@/lib/config/theme';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, Switch, Linking, Animated, Platform, StyleSheet } from 'react-native';
import AlertHost from '@/components/ui/AlertHost';
// import { BlurView } from 'expo-blur'; // Removed - TurboModule crash fix
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// Leaf contexts, not the @/contexts/GameContext barrel (avoids the production
// require-cycle from the barrel's eager `export * from './game'`).
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { safeSettings } from "@/utils/safeGameState";
import { useGameState } from '@/contexts/game/GameStateContext';
import { useRouter, type Href } from 'expo-router';

import LegacyOverviewTab from './LegacyOverviewTab';
import LifeGoalsPanel from './settings/LifeGoalsPanel';
import BugReportSheet from './settings/BugReportSheet';
import DangerZone from './settings/DangerZone';
import CloudBackupRow from './settings/CloudBackupRow';
import WhatsNewModal from './WhatsNewModal';
import { useTranslation } from '@/hooks/useTranslation';
// import AsyncStorage from '@react-native-async-storage/async-storage'; // Unused but may be needed
import { setHapticsEnabled } from '@/utils/haptics';
import { scale, fontScale, responsiveSpacing } from '@/utils/scaling';
import { iapService, restoreAlertCopy } from '@/services/IAPService';
import { requestSubscriptionReconcile } from '@/components/SubscriptionReconciler';
import { areAdsRemoved } from '@/lib/ads/rewardedAd';
import { useGemStore, type GemStoreTab } from '@/contexts/GemStoreContext';
import { logger } from '@/utils/logger';
import { styles } from '@/components/SettingsModalStyles';
import { DISCORD_URL, PRIVACY_POLICY_URL, SUPPORT_EMAIL } from '@/lib/config/appConfig';
import { reportAdMailUrl } from '@/lib/ads/reportAd';
import { buildPrivacyRequest, privacyRequestMailUrl } from '@/utils/privacyRequest';
import { discordJoinRewardMoney } from '@/lib/config/gameConstants';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  readDiscordClaim,
  beginDiscordClaim,
  finalizeDiscordClaim,
  applyDiscordRewardGrant,
} from '@/utils/discordRewardClaim';
import { suspendLifeAutosave, resumeLifeAutosave } from '@/utils/autosaveSuspension';
import { gameAlert } from '@/utils/gameAlert';
import { isFeatureEnabled } from '@/lib/config/featureFlags';
import { analytics } from '@/lib/analytics';
import { nothingToRestoreMessage } from '@/lib/shop/storeAccount';
import { firebaseAnalyticsService } from '@/services/FirebaseAnalyticsService';
import { hasUsageAnalyticsConsent, isUsageAnalyticsAllowed, saveUsageAnalyticsConsent } from '@/utils/usageAnalyticsConsent';
const HelpModal = React.lazy(() => import('./HelpModal'));

// Dev/QA tooling is gated behind a build-time flag so the heavy simulator +
// debug graph (DevToolsModal → TestRunner / AIDebugMenu → SimulationRunner →
// lib/simulation/*, ~10k LOC) is dead-code-eliminated from production App Store
// builds. SettingsModal is reached from every screen via TopStatsBar, so a
// static import of DevToolsModal pulled that entire graph into the release
// bundle. __DEV__ is false in every release build; set
// EXPO_PUBLIC_ENABLE_DEVTOOLS=true to opt a TestFlight/internal build back in.
// Kept as a plain module-level constant + conditional require (not via
// featureFlags) so Metro can statically fold the branch and drop the chain.
const DEV_TOOLS_ENABLED =
  __DEV__ || process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS === 'true';

const DevToolsModal: React.ComponentType<{ visible: boolean; onClose: () => void }> | null =
  DEV_TOOLS_ENABLED ? require('./DevToolsModal').default : null;

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

// On-theme action row for the Settings list: the game's dark surface, a
// NEUTRAL icon chip and a left-aligned label. The chips used to be tinted per
// row (blue, green, purple, amber, indigo) - five satellite accents on a plain
// list, which blueprint §13 retires (VIS-8). The icon shape already tells the
// rows apart. `badge` is an optional small trailing chip (e.g. Discord's
// "NEW · $5,000") - the row itself never gets a fill.
function SettingsActionButton({
  icon: Icon,
  label,
  badge,
  onPress,
  disabled = false,
  accessibilityLabel,
}: {
  icon: React.ComponentType<{ size?: number; color?: string }>;
  label: string;
  badge?: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      style={[styles.actionButtonContainer, disabled ? styles.actionButtonDisabled : undefined]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
    >
      <View
        style={styles.glassActionButton}
      >
        <View style={[styles.glassActionIconChip, localStyles.neutralIconChip]}>
          <Icon size={scale(18)} color={colors.dark.textSecondary} />
        </View>
        <Text style={styles.glassActionLabel}>{label}</Text>
        {badge ? (
          <View style={localStyles.badge}>
            <Text style={localStyles.badgeText} maxFontSizeMultiplier={1.3}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function SettingsModal({ visible, onClose }: SettingsModalProps) {
  const { gameState, setGameState } = useGameState();
  const { saveGame } = useGameActions();
  const reducedMotion = useReducedMotion();
  const { openStore } = useGemStore();
  const settings = safeSettings(gameState); // R3-D: defensive - see utils/safeGameState.ts
  // Both the Remove Ads IAP and DeepLife+ set settings.adsRemoved, so this flag
  // is authoritative (lib/ads/rewardedAd.ts). Used to hide the Remove Ads row
  // once the player already owns an ad-free entitlement.
  const adsRemoved = areAdsRemoved(gameState);
  // Wealth-scaled Discord join reward, computed once so every display below AND
  // the grant in handleJoinDiscord use the identical figure (shown == granted).
  // Memoized: calculateNetWorth walks every asset collection - too heavy to
  // re-run on each render of a modal that re-renders with global state.
  const discordReward = useMemo(
    () => discordJoinRewardMoney(calculateNetWorth(gameState)),
    [gameState]
  );
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const [switchingSlot, setSwitchingSlot] = useState(false);
  const slotSwitchBusy = useRef(false);
  const settingsVisible = useRef(visible);
  const settingsRevision = useRef(0);
  useEffect(() => {
    settingsVisible.current = visible;
    return () => { settingsVisible.current = false; settingsRevision.current++; };
  }, [visible]);
  const switchSaveSlot = async () => {
    if (slotSwitchBusy.current) return;
    const revision = settingsRevision.current;
    slotSwitchBusy.current = true;
    setSwitchingSlot(true);
    let leavingStarted = false;
    try {
      const left = await saveBeforeLeaving(saveGame, () => {
        leavingStarted = true;
        suspendLifeAutosave('settings -> switch save slot');
        onClose();
        const saveSlotsPath: Href = '/(onboarding)/SaveSlots';
        router.push(saveSlotsPath);
      }, () => settingsVisible.current && settingsRevision.current === revision);
      if (!left && settingsVisible.current && settingsRevision.current === revision) {
        gameAlert('Progress not saved', 'Your life is still open. Try switching slots again after saving completes.');
      }
    } catch (error) {
      if (leavingStarted) resumeLifeAutosave();
      logger.error('[Settings] Save before slot switch failed', error);
      if (settingsVisible.current && settingsRevision.current === revision) gameAlert('Could not switch slots', 'Your life is still open. Please try again.');
    } finally {
      slotSwitchBusy.current = false;
      setSwitchingSlot(false);
    }
  };

  const [activeSettingsTab, setActiveSettingsTab] = useState<'settings' | 'lifeGoals'>('settings');
  const [showBugReport, setShowBugReport] = useState(false);
  const [showLegacyOverview, setShowLegacyOverview] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const openWhatsNew = useCallback(() => setShowWhatsNew(true), []);
  // Help & FAQ lives here now - the HUD lost its dedicated help circle in the
  // phase-2 de-clutter (four icon circles was two too many for a permanent bar).
  const [showHelp, setShowHelp] = useState(false);
  const closeWhatsNew = useCallback(() => setShowWhatsNew(false), []);
  const [isRestoringPurchases, setIsRestoringPurchases] = useState(false);
  const [isOpeningAdPrivacy, setIsOpeningAdPrivacy] = useState(false);
  const [privacyRequest, setPrivacyRequest] = useState<string | null>(null);
  const [preparingPrivacy, setPreparingPrivacy] = useState(false);
  const privacyRequestRevision = useRef(0);

  useEffect(() => {
    const requestRevision = privacyRequestRevision;
    if (!visible) {
      requestRevision.current++;
      setPrivacyRequest(null);
      setPreparingPrivacy(false);
    }
    return () => { requestRevision.current++; };
  }, [visible]);

  const preparePrivacyRequest = async () => {
    const revision = ++privacyRequestRevision.current;
    setPreparingPrivacy(true);
    const body = await buildPrivacyRequest({
      purchases: async () => (await import('@/services/RevenueCatService')).revenueCatService.getPrivacyRequestId(),
      analytics: () => firebaseAnalyticsService.getPrivacyRequestId(),
    });
    if (revision !== privacyRequestRevision.current) return;
    setPrivacyRequest(body);
    setPreparingPrivacy(false);
  };
  const [usageAnalytics, setUsageAnalytics] = useState(false);
  const [changingAnalytics, setChangingAnalytics] = useState(false);
  const analyticsChangePending = useRef(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void hasUsageAnalyticsConsent().then(allowed => {
      if (active && !analyticsChangePending.current) setUsageAnalytics(allowed);
    });
    return () => { active = false; };
  }, [visible]);

  const handleUsageAnalytics = async (granted: boolean) => {
    if (analyticsChangePending.current) return;
    analyticsChangePending.current = true;
    setChangingAnalytics(true);
    analytics.setConsent(false);
    setUsageAnalytics(false);
    const nativeFirebase = Platform.OS !== 'web' && isFeatureEnabled('firebaseAnalytics');
    try {
      if (nativeFirebase) await firebaseAnalyticsService.setConsent(false);
      await saveUsageAnalyticsConsent(granted);
      const allowed = await isUsageAnalyticsAllowed();
      if (nativeFirebase) await firebaseAnalyticsService.setConsent(allowed);
      analytics.setConsent(allowed && await isUsageAnalyticsAllowed());
      setUsageAnalytics(granted);
    } catch {
      gameAlert('Privacy choice not saved', 'Usage analytics is off for this session. Please try again before closing the app so your choice can be saved.');
    } finally {
      analyticsChangePending.current = false;
      setChangingAnalytics(false);
    }
  };

  const handleAdPrivacy = async () => {
    if (isOpeningAdPrivacy) return;
    setIsOpeningAdPrivacy(true);
    try {
      const { adMobService } = await import('@/services/AdMobService');
      const result = await adMobService.openPrivacyOptions();
      if (result === 'not-required') {
        gameAlert('Ad privacy choices', 'No additional ad privacy choices are currently required for this device. You can also manage tracking permission in your device settings.');
      } else if (result === 'unavailable') {
        gameAlert('Ad privacy choices', 'Privacy choices could not be opened. Please try again when you are connected.');
      }
    } catch {
      gameAlert('Ad privacy choices', 'Privacy choices could not be opened. Please try again when you are connected.');
    } finally {
      setIsOpeningAdPrivacy(false);
    }
  };
  const [discordRewardClaimed, setDiscordRewardClaimed] = useState(false);
  // Game Dev Tools surface - only reachable when DEV_TOOLS_ENABLED (dev builds
  // or an explicit EXPO_PUBLIC_ENABLE_DEVTOOLS opt-in). Stripped from prod.
  const [showDevTools, setShowDevTools] = useState(false);
  const [showRewardPopup, setShowRewardPopup] = useState(false);
  const [rewardPopupMessage, setRewardPopupMessage] = useState('');
  // Frozen at claim time: after updateMoney lands, net worth (and thus the live
  // discordReward memo) grows, so rendering the memo in the popup would show a
  // larger figure than was actually granted. Shown must equal granted.
  const [rewardPopupAmount, setRewardPopupAmount] = useState(0);

  // Animation for Discord button
  const rewardScaleAnim = useRef(new Animated.Value(0)).current;
  const rewardOpacityAnim = useRef(new Animated.Value(0)).current;
  const rewardGemAnim = useRef(new Animated.Value(0)).current;

  // Check if Discord reward has been claimed. Treat BOTH a finalized marker AND
  // a pending (in-flight) claim as claimed - a claim already begun must never
  // re-offer the reward (the home reconciler will complete a pending one).
  useEffect(() => {
    const checkDiscordReward = async () => {
      const claim = await readDiscordClaim();
      setDiscordRewardClaimed(claim !== 'unclaimed');
    };
    checkDiscordReward();
  }, []);

  // Only toggles whose state is actually consumed somewhere remain here.
  // The previous list also included showDecimalsInStats, autoProgression,
  // showStatArrows, and a language picker - all of those saved to state but
  // had no consumers, so the UI was misleading. `notificationsEnabled` was in
  // that group and is BACK, because it now has a real consumer:
  // `utils/toastPolicy.ts`, read by ToastContext on every toast.
  // Dark Mode toggle removed: light mode was never fully implemented (the game
  // is dark-first and immersive) and produced a broken half-themed look. Saves
  // are coerced back to dark on load (utils/saveValidation.ts).
  const settingItems = [
    {
      id: 'soundEnabled',
      title: 'Sound Effects',
      description: 'Soft feedback for weeks, rewards and important actions. Respects silent mode.',
      icon: settings.soundEnabled ? Volume2 : VolumeX,
      type: 'toggle' as const,
      value: settings.soundEnabled !== false,
    },
    {
      id: 'hapticFeedback',
      title: t('settings.hapticFeedback'),
      description: t('settings.hapticFeedbackDescription'),
      icon: settings.hapticFeedback ? Vibrate : VibrateOff,
      type: 'toggle' as const,
      value: settings.hapticFeedback,
    },
    {
      id: 'autoSave',
      title: 'Save Indicator',
      description: 'Show the small auto-save indicator while playing (saving itself is always on)',
      icon: Save,
      type: 'toggle' as const,
      value: settings.autoSave,
    },
    {
      id: 'weeklySummaryEnabled',
      title: 'Week Summary',
      description: 'Show the weekly recap after each week. Turn off to skip it.',
      icon: Calendar,
      type: 'toggle' as const,
      value: settings.weeklySummaryEnabled,
    },
    {
      id: 'notificationsEnabled',
      title: 'Pop-up Notifications',
      // States the exemption plainly: a player who turns this off and still
      // sees a "not enough money" toast should have been told it would stay.
      description: 'Show the small banners that confirm what you just did. Warnings and errors always show.',
      icon: settings.notificationsEnabled ? Bell : BellOff,
      type: 'toggle' as const,
      value: settings.notificationsEnabled,
    },
  ];

  const handleToggle = (settingId: string, value: boolean) => {
    setGameState(prev => ({
      ...prev,
      settings: {
        ...prev.settings,
        [settingId]: value,
      },
    }));

    // Sync standalone haptic utility
    if (settingId === 'hapticFeedback') {
      setHapticsEnabled(value);
    }
  };

  const handleRestorePurchases = async () => {
    if (isRestoringPurchases) {
      return;
    }

    setIsRestoringPurchases(true);

    try {
      logger.info('Starting purchase restoration from Settings...');
      const result = await iapService.restorePurchases();
      // Re-apply DeepLife+ / Remove Ads to this save now (see the helper).
      requestSubscriptionReconcile();

      if (result.status === 'restored') {
        // Reload IAP state to refresh purchases
        await iapService.loadPurchases();
      }

      // Error / nothing / restored each get their own copy - see MON-3, MON-5.
      const copy = restoreAlertCopy(result, nothingToRestoreMessage(Platform.OS));
      gameAlert(copy.title, copy.message, [{ text: 'OK', style: 'default' }]);
    } catch (error) {
      logger.error('Restore purchases error:', error);
      gameAlert(
        'Restore Failed',
        'Unable to restore purchases. Please try again or contact support.',
        [{ text: 'OK', style: 'default' }]
      );
    } finally {
      setIsRestoringPurchases(false);
    }
  };

  /**
   * Open Apple's OWN offer-code redemption sheet.
   *
   * The App-Store-sanctioned replacement for the custom promo-code feature
   * removed for guideline 3.1.1: codes are created in App Store Connect
   * against a real IAP/subscription, Apple validates them, and the product
   * arrives as a normal StoreKit transaction that IAPService fulfils on its
   * existing purchase listener. This screen grants nothing itself.
   */
  const handleRedeemOfferCode = async () => {
    const presented = await iapService.presentCodeRedemptionSheet();
    if (presented) return;
    // Never silently no-op: say why, and where to redeem instead. (The sheet
    // is iOS-only and does not exist on the simulator.)
    gameAlert(
      'Redeem a code',
      Platform.OS === 'ios'
        ? 'The App Store redemption sheet could not be opened on this device. You can also redeem a code in the App Store app: tap your profile picture, then "Redeem Gift Card or Code".'
        : 'Codes are redeemed in the Google Play Store app: tap your profile picture, then Payments and subscriptions, then Redeem code.',
      [{ text: 'OK', style: 'default' }]
    );
  };

  const showRewardAnimation = (message: string, amount: number) => {
    setRewardPopupAmount(amount);
    setRewardPopupMessage(message);
    setShowRewardPopup(true);
    // Start the pop at 0.9 (not 0) so the reward scales in gently instead of
    // popping from nothing; the spring below settles it to 1.
    rewardScaleAnim.setValue(0.9);
    rewardOpacityAnim.setValue(0);
    rewardGemAnim.setValue(0);

    Animated.parallel([
      Animated.spring(rewardScaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(rewardOpacityAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(300),
        Animated.spring(rewardGemAnim, {
          toValue: 1,
          friction: 5,
          tension: 60,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const dismissRewardPopup = () => {
    Animated.parallel([
      Animated.timing(rewardScaleAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(rewardOpacityAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => setShowRewardPopup(false));
  };

  // ── Store bridge (stacked-modal safety) ────────────────────────────────────
  // The gem store is an app-root RN Modal. Presenting it while THIS Settings
  // Modal is still on screen is the iOS stacked-modal hazard fixed elsewhere in
  // this PR (rewarded ad, LuxuryApp sheet). So a store row stashes the target
  // tab, dismisses Settings via onClose(), and opens the store only AFTER the
  // dismiss settles - never while Settings is still presented.
  //
  // Unlike RewardedAdModal (which stays mounted with visible=false), Settings is
  // UNMOUNTED on close by its parents (TopStatsBar / MainMenu gate it on a show
  // flag), so Modal.onDismiss can't be relied on and the deferred open MUST
  // outlive this component's unmount. openStore targets the always-mounted
  // app-level GemStoreProvider, so firing it post-unmount is safe - hence a
  // plain, deliberately un-cleared timer (clearing it on unmount would cancel
  // the open). onDismiss is kept as an iOS fast path for any mount that DOES
  // keep Settings alive; flushPendingStore is idempotent so they can't
  // double-open.
  const pendingStoreTabRef = useRef<GemStoreTab | null>(null);

  const flushPendingStore = () => {
    const tab = pendingStoreTabRef.current;
    if (!tab) return;
    pendingStoreTabRef.current = null;
    openStore(tab);
  };

  const openStoreAfterClose = (tab: GemStoreTab) => {
    pendingStoreTabRef.current = tab;
    onClose();
    setTimeout(flushPendingStore, 550);
  };

  const handleJoinDiscord = async () => {
    try {
      const discordUrl = DISCORD_URL;

      // Check if reward already claimed
      if (discordRewardClaimed) {
        const canOpen = await Linking.canOpenURL(discordUrl);
        if (canOpen) {
          await Linking.openURL(discordUrl);
        } else {
          gameAlert('Error', `Could not open Discord link. Please visit ${DISCORD_URL} in your browser.`);
        }
        return;
      }

      // Freeze the amount at claim time so the pending marker, the grant and the
      // reward popup can never drift (shown == granted).
      const amount = discordReward;
      // EXACTLY-ONCE: durably record the pending marker BEFORE minting any cash.
      // Shares `discord_reward_claimed` with the in-game CommunityRewardPopup so
      // the reward is claimed exactly once across both entry points. On failure,
      // grant NOTHING and leave it claimable - never mint uncommitted cash.
      const begun = await beginDiscordClaim(amount);
      if (!begun) {
        logger.warn('Could not persist Discord reward claim; granting nothing');
        gameAlert("Couldn't save your claim", 'Please try again in a moment.');
        return;
      }
      setDiscordRewardClaimed(true);
      // Grant money + flag in ONE atomic, idempotent state update (canonical
      // applyMoneyDelta folded in, so the money and the flag persist together).
      setGameState(prev => applyDiscordRewardGrant(prev, amount));
      // Let the commit + GameActions ref-sync flush before saving (saveGame reads
      // gameStateRef.current, which lags the commit by one passive-effect cycle),
      // otherwise the PRE-grant state would hit disk.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      try {
        // Finalize only a grant that reached disk. saveGame RESOLVES false when
        // it skips (e.g. Settings opened from the Main Menu suspends autosave),
        // and finalizing then lost the reward once a life was loaded.
        if ((await saveGame()) === true) {
          await finalizeDiscordClaim();
        } else {
          logger.warn('Discord reward claim save did not persist; will reconcile next launch');
        }
      } catch (err) {
        // saveGame rejected - DO NOT finalize. The pending marker + the home
        // reconciler (single owner; Settings is transient) complete the grant on
        // next launch (the designed recovery).
        logger.warn('Discord reward claim save failed; will reconcile next launch', { error: err });
      }

      // Open Discord link (last)
      const canOpen = await Linking.canOpenURL(discordUrl);
      if (canOpen) {
        await Linking.openURL(discordUrl);
      }

      // Show liquid glass reward popup with the amount that was ACTUALLY granted
      // (frozen above - the live discordReward memo recomputes upward once the
      // grant raises net worth).
      showRewardAnimation(
        canOpen
          ? `You received ${formatMoney(amount)} for joining our Discord!\nWelcome to the community!`
          : `You received ${formatMoney(amount)}!\nVisit ${DISCORD_URL} to join our Discord.`,
        amount
      );
    } catch (error) {
      logger.error('Error joining Discord:', error);
      gameAlert('Error', `Could not open Discord link. Please visit ${DISCORD_URL} in your browser.`);
    }
  };

  // Always use dark mode - no conditional styles needed

  // Removed upcoming features tab

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={onClose}
      onDismiss={flushPendingStore}
    >
      <View style={[styles.overlay, styles.overlayDark, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.blurOverlay, { backgroundColor: 'rgba(0, 0, 0, 0.7)' }]}>
          <View style={styles.modal}>
          {/* Enhanced Header with Glass */}
          <View style={styles.glassHeader}>
            <View style={styles.headerContent}>
              <View style={styles.titleContainer}>
                <View style={styles.glassTitleIcon}>
                        <Settings size={24} color={uiPalette.white} />
                </View>
                <Text style={[styles.title,  styles.titleDark]}>{t('settings.title')}</Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.glassCloseButton} accessibilityRole="button" accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <X size={20} color={uiPalette.white} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.content} pointerEvents={switchingSlot ? 'none' : 'auto'} showsVerticalScrollIndicator={true}>
            <SegmentedControl
              // 'General', not 'Settings': the modal's own title already says Settings (VIS-19).
              segments={[{ key: 'settings', label: 'General' }, { key: 'lifeGoals', label: 'Life Goals' }]}
              value={activeSettingsTab}
              onChange={setActiveSettingsTab}
              style={styles.tabContainer}
            />

            {activeSettingsTab === 'settings' ? (
              <>
                {/* Toggle rows share SettingsActionButton's surface and
                    NEUTRAL icon chip (VIS2-8). They used to be grey gradient
                    cards with a green gradient chip, one satellite accent per
                    row; green now lives on the Switch track only, where it
                    means "on". */}
                {settingItems.map(item => (
                  <View key={item.id} style={styles.actionButtonContainer}>
                    <View style={styles.glassActionButton}>
                      <View
                        testID={`setting-toggle-chip-${item.id}`}
                        style={[styles.glassActionIconChip, localStyles.neutralIconChip]}
                      >
                        <item.icon size={scale(18)} color={colors.dark.textSecondary} />
                      </View>
                      <View style={styles.settingTextContainer}>
                        <Text style={[styles.settingTitle, styles.settingTitleDark]}>
                          {item.title}
                        </Text>
                        <Text style={[styles.settingDescription, styles.settingDescriptionDark]}>
                          {item.description}
                        </Text>
                      </View>
                      <Switch
                        value={item.value}
                        onValueChange={(value) => handleToggle(item.id, value)}
                        trackColor={{ false: uiPalette.lightSecondary, true: colors.palette.success }}
                        thumbColor={item.value ? uiPalette.white : uiPalette.lightSurface}
                        ios_backgroundColor={uiPalette.lightSecondary}
                        accessibilityLabel={item.title}
                        accessibilityHint={`Toggle ${item.title.toLowerCase()}. Currently ${item.value ? 'enabled' : 'disabled'}`}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: item.value }}
                      />
                    </View>
                  </View>
                ))}

                {/* Game Dev Tools - dev/QA only; gated so the simulator graph is stripped from production. */}
                {DEV_TOOLS_ENABLED && (
                  <SettingsActionButton
                    icon={Code}
                    label="Game Dev Tools"
                    onPress={() => setShowDevTools(true)}
                    accessibilityLabel="Open Game Dev Tools"
                  />
                )}

                {/* What's New - player-facing update log. Opens a sheet NESTED
                    inside this Settings Modal (the DevToolsModal nesting). */}
                <SettingsActionButton
                  icon={Megaphone}
                  label="What's New"
                  onPress={openWhatsNew}
                  accessibilityLabel="See what's new in the latest update"
                />

                <SettingsActionButton
                  icon={HelpCircle}
                  label="Help & FAQ"
                  onPress={() => setShowHelp(true)}
                  accessibilityLabel="Open help and frequently asked questions"
                />

                {/* Support, not danger (VIS-19): it used to sit inside the red
                    Danger Zone as a peer of Restart Game. */}
                <SettingsActionButton
                  icon={Bug}
                  label={t('settings.reportBug')}
                  onPress={() => setShowBugReport(true)}
                />

                {/* Enhanced Action Buttons */}
                <SettingsActionButton
                  icon={Users}
                  label="Legacy & Lineage"
                  onPress={() => setShowLegacyOverview(true)}
                />

                <SettingsActionButton
                  icon={Save}
                  label={switchingSlot ? 'Saving progress...' : t('settings.switchSaveSlot')}
                  disabled={switchingSlot}
                  onPress={switchSaveSlot}
                />

                {/* Discord - a plain list row like its neighbours (VIS-8). It
                    was a violet gradient card with a pulsing halo; the reward
                    now rides in a small trailing chip until it is claimed. */}
                <SettingsActionButton
                  icon={MessageCircle}
                  label="Join Our Discord"
                  badge={discordRewardClaimed ? undefined : `NEW · ${formatMoney(discordReward)}`}
                  onPress={() => { void handleJoinDiscord(); }}
                  accessibilityLabel={discordRewardClaimed ? 'Join Our Discord' : `Join Our Discord, reward ${formatMoney(discordReward)}`}
                />

                {/* Gem Shop & Offers - a first-class entry into the IAP store.
                    Dismiss Settings first, then open the store from onDismiss
                    (stacked-modal safety). */}
                <SettingsActionButton
                  icon={Gem}
                  label="Gem Shop & Offers"
                  onPress={() => openStoreAfterClose('store')}
                  accessibilityLabel="Open the Gem Shop and offers"
                />

                {/* Redeem an App Store offer code. Opens APPLE's redemption
                    sheet - the sanctioned path (guideline 3.1.1); the app never
                    unlocks content from a code itself. */}
                <SettingsActionButton
                  icon={Gift}
                  label="Redeem Code"
                  onPress={handleRedeemOfferCode}
                  accessibilityLabel={Platform.OS === 'ios' ? 'Redeem an App Store code' : 'Redeem a Google Play code'}
                />

                {/* Remove Ads - the genre is majority ad-monetized, so this
                    deserves a first-class path. Hidden once the player already
                    owns an ad-free entitlement. */}
                {!adsRemoved && (
                  <SettingsActionButton
                    icon={Sparkles}
                    label="Remove Ads"
                    onPress={() => openStoreAfterClose('store')}
                    accessibilityLabel="Remove ads"
                  />
                )}

                {/* Restore Purchases */}
                <SettingsActionButton
                  icon={RefreshCw}
                  label={isRestoringPurchases ? 'Restoring...' : 'Restore Purchases'}
                  onPress={handleRestorePurchases}
                  disabled={isRestoringPurchases}
                />

                {/* Privacy Policy & Terms */}
                {(isFeatureEnabled('firebaseAnalytics') || isFeatureEnabled('telemetry')) && (
                  <View style={[styles.settingItem, styles.settingItemGradient]}>
                    <View style={styles.settingInfo}>
                      <Text style={[styles.settingTitle, styles.settingTitleDark]}>Usage analytics (optional)</Text>
                      <Text style={[styles.settingDescription, styles.settingDescriptionDark]}>
                        Help improve DeepLife by sharing gameplay interactions and device identifiers with our analytics providers, including Google Firebase. Off by default; turn off anytime. This does not grant advertising permission.
                      </Text>
                    </View>
                    <Switch
                      value={usageAnalytics}
                      disabled={changingAnalytics}
                      onValueChange={handleUsageAnalytics}
                      hitSlop={{ top: scale(8), bottom: scale(8), left: scale(8), right: scale(8) }}
                      accessibilityLabel="Share optional usage analytics"
                      accessibilityHint="Shares app interactions and device identifiers for app improvement. Does not grant advertising permission."
                      accessibilityState={{ checked: usageAnalytics, disabled: changingAnalytics }}
                    />
                  </View>
                )}
                {Platform.OS !== 'web' && isFeatureEnabled('adMob') && (
                  <SettingsActionButton
                    icon={Shield}
                    label={isOpeningAdPrivacy ? 'Opening privacy choices...' : 'Ad Privacy Choices'}
                    onPress={handleAdPrivacy}
                    disabled={isOpeningAdPrivacy}
                  />
                )}
                {/* App Review 2.5.18: an app that shows ads must let the player
                    report one. Opens an editable draft; nothing is sent. */}
                {Platform.OS !== 'web' && isFeatureEnabled('adMob') && (
                  <SettingsActionButton
                    icon={MessageCircle}
                    label="Report an Ad"
                    onPress={() => {
                      Linking.openURL(reportAdMailUrl(Platform.OS)).catch(() => {
                        gameAlert('Email unavailable', `Email ${SUPPORT_EMAIL} and describe the ad: what it showed, where it appeared and roughly when.`);
                      });
                    }}
                  />
                )}
                <SettingsActionButton
                  icon={Shield}
                  label="Privacy Policy"
                  onPress={() => {
                    Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
                      gameAlert('Error', `Could not open privacy policy. Please visit ${PRIVACY_POLICY_URL} in your browser.`);
                    });
                  }}
                />

                {/* Cloud backup - renders nothing unless the `cloudSave` flag
                    is on (preview-first rollout). */}
                <CloudBackupRow />

                <SettingsActionButton
                  icon={Trash2}
                  label={preparingPrivacy ? 'Preparing request...' : 'Request Personal Data Deletion'}
                  disabled={preparingPrivacy}
                  onPress={() => { void preparePrivacyRequest(); }}
                />
                {privacyRequest !== null && (
                  <View>
                    <Text style={[styles.settingDescription, styles.settingDescriptionDark]}>
                      Review these details before opening your email app. Nothing is sent automatically. You can select and copy this text if email is unavailable. Keep identifiers private.
                    </Text>
                    <Text selectable style={[styles.settingDescription, styles.settingDescriptionDark]}>{privacyRequest}</Text>
                    <SettingsActionButton
                      icon={MessageCircle}
                      label="Open Email Draft"
                      onPress={() => {
                        Linking.openURL(privacyRequestMailUrl(privacyRequest)).catch(() => {
                          gameAlert('Email unavailable', `Copy the request text and email ${SUPPORT_EMAIL}. No request has been sent.`);
                        });
                      }}
                    />
                    <SettingsActionButton
                      icon={X}
                      label="Hide Request Details"
                      onPress={() => setPrivacyRequest(null)}
                    />
                  </View>
                )}

                {/* Danger Zone - Restart Game only */}
                <DangerZone onModalClose={onClose} />
              </>
            ) : activeSettingsTab === 'lifeGoals' ? (
              <LifeGoalsPanel />
            ) : null}
          </ScrollView>
          </View>
        </View>
      </View>

      <BugReportSheet visible={showBugReport} onClose={() => setShowBugReport(false)} />

      <LegacyOverviewTab visible={showLegacyOverview} onClose={() => setShowLegacyOverview(false)} />
      {/* Game Dev Tools modal mount - only present in dev/QA builds (see DEV_TOOLS_ENABLED). */}
      {showHelp && (
        <React.Suspense fallback={null}>
          <HelpModal visible onClose={() => setShowHelp(false)} />
        </React.Suspense>
      )}
      {DEV_TOOLS_ENABLED && DevToolsModal ? (
        <DevToolsModal visible={showDevTools} onClose={() => setShowDevTools(false)} />
      ) : null}

      {/* What's New update log - NESTED inside this presented Modal (the
          iOS-safe nesting DevToolsModal uses) so it never stacks a sibling
          root Modal on iOS. */}
      <WhatsNewModal visible={showWhatsNew} onClose={closeWhatsNew} />

      {/* Liquid Glass Reward Popup */}
      {showRewardPopup && (
        <Animated.View style={[styles.rewardOverlay, { opacity: rewardOpacityAnim }]}>
          {/* Tap-anywhere dismiss stays, but the wrapper is NOT an accessible
              element: as one it hid the title, amount and button from
              VoiceOver. The "Awesome!" button is the named exit. */}
          <TouchableOpacity style={styles.rewardOverlayTouch} activeOpacity={1} onPress={dismissRewardPopup} accessible={false}>
            <Animated.View style={[
              styles.rewardCard,
              localStyles.rewardCardNeutral,
              {
                transform: [
                  { scale: rewardScaleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                ],
              },
            ]}>
              {/* A neutral surface with ONE accent (the brand-tinted badge and
                  the primary button). It was an indigo film, an indigo stripe
                  across the top, an indigo gem disc and a green "$" with
                  lilac amount text: four tints on one card. */}
              <View testID="discord-reward-card" style={[styles.rewardGradient, localStyles.rewardBodyTop]}>

                {/* Gem icon with bounce */}
                <Animated.View style={[
                  styles.rewardGemContainer,
                  {
                    transform: [
                      { scale: rewardGemAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1.15] }) },
                    ],
                  },
                ]}>
                  <View style={[styles.rewardGemCircle, localStyles.rewardBadgeAccent]}>
                    <Sparkles size={scale(28)} color={colors.palette.primaryLight} />
                  </View>
                </Animated.View>

                {/* Title */}
                <Text style={styles.rewardTitle}>Reward Claimed!</Text>

                {/* Cash amount */}
                <View style={[styles.rewardAmountRow, localStyles.rewardAmountNeutral]}>
                  <Text style={[styles.rewardAmountText, localStyles.rewardAmountTextNeutral]}>+{formatMoney(rewardPopupAmount)}</Text>
                  <DollarSign size={scale(16)} color={colors.dark.textSecondary} />
                  <Text style={[styles.rewardAmountLabel, localStyles.rewardAmountLabelNeutral]}>Cash</Text>
                </View>

                {/* Message */}
                <Text style={styles.rewardMessage}>{rewardPopupMessage}</Text>

                {/* Dismiss button */}
                <TouchableOpacity style={styles.rewardDismissButton} onPress={dismissRewardPopup} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Awesome! Dismiss">
                  {/* Flat brand primary, the one CTA fill (VIS2-7). */}
                  <View style={[styles.rewardDismissGradient, localStyles.primaryFill]}>
                    <Text style={styles.rewardDismissText}>Awesome!</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </TouchableOpacity>
        </Animated.View>
      )}
      {/* iOS presents an RN Modal from the view controller nearest its mount
          point, so the ROOT AlertHost's dialog cannot present while this Modal
          covers the screen - the tap that raised it looks dead. This nested
          host registers on top of the gameAlert stack while this Modal is up.
          See __tests__/tooling/nestedAlertHosts.test.ts. */}
      <AlertHost />
    </Modal>
  );
}

export default React.memo(SettingsModal);

const localStyles = StyleSheet.create({
  primaryFill: {
    backgroundColor: actionColors.primary,
  },
  // Discord reward popup: neutral card, one accent (brand tint + primary CTA).
  rewardCardNeutral: {
    backgroundColor: colors.dark.surface,
    borderColor: colors.dark.border,
    shadowColor: '#000000',
  },
  // The removed accent stripe carried the top spacing (3pt + 20pt margin).
  rewardBodyTop: {
    paddingTop: scale(28),
  },
  rewardBadgeAccent: {
    backgroundColor: withAlpha(colors.palette.primary, 0.16),
    borderColor: withAlpha(colors.palette.primaryLight, 0.4),
    shadowOpacity: 0,
    elevation: 0,
  },
  rewardAmountNeutral: {
    backgroundColor: colors.dark.surfaceInset,
    borderColor: colors.dark.border,
  },
  rewardAmountTextNeutral: {
    color: colors.dark.text,
  },
  rewardAmountLabelNeutral: {
    color: colors.dark.textSecondary,
  },
  neutralIconChip: {
    backgroundColor: colors.dark.surfaceInset,
    borderColor: colors.dark.border,
  },
  badge: {
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: scale(3),
    borderRadius: scale(999),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.primaryLight, 0.4),
    backgroundColor: withAlpha(colors.palette.primary, 0.14),
  },
  badgeText: {
    fontSize: fontScale(11),
    fontWeight: '600',
    color: colors.palette.primaryLight,
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
});
