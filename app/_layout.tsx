import GameAudioBridge from '@/components/feedback/GameAudioBridge';
import { uiPalette, withAlpha, colors, typography } from '@/lib/config/theme';
/**
 * Root Layout Component
 *
 * CRITICAL: This file now contains ALL initialization logic that was previously in entry.ts
 * to comply with Cursor Rule #1: "entry.ts stays dumb".
 * Error handling, module loading, and app initialization all happen here.
 */

// Import error type definitions
import type {
  EarlyError,
  QueuedError,
  ErrorHandler,
  UnhandledRejectionEvent,
} from '@/lib/types/errors';
import {
  toErrorObject,
  createErrorObject,
  truncateError,
  truncateStack
} from '@/lib/types/errors';

import { useSegments, usePathname, Slot, router } from 'expo-router';
import Constants from 'expo-constants';
import { BUILD_TAG } from '@/lib/config/buildTag';

// CRITICAL: Lazy load StatusBar to prevent TurboModule crash
// import { StatusBar } from 'expo-status-bar'; // REMOVED - lazy load instead
import StatusBarFallback from '@/components/fallbacks/StatusBarFallback';

import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, StyleSheet, Platform, Text, ScrollView, InteractionManager, LogBox, Pressable } from 'react-native';

import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { useTrailingFlag } from '@/hooks/useTrailingFlag';
import { MODAL_HANDOFF_MS, PRESSED_OPACITY } from '@/lib/config/motion';
import { useGameSelector, useSetGameState, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { initializeDebugContext, setStateGetter } from '@/src/debug/aiDebugConfig';
import { STATE_VERSION } from '@/contexts/game/initialState';
import TopStatsBar from '@/components/TopStatsBar';
import { useFullscreenApp } from '@/utils/fullscreenAppStore';
import { scale, fontScale, responsiveBorderRadius } from '@/utils/scaling';
import ErrorBoundary from '@/components/ErrorBoundary';
import DeathFallback from '@/components/DeathFallback';
import OfflineIndicator from '@/components/OfflineIndicator';
// Keep always-rendered components as eager imports to reduce bundler memory pressure
import AchievementToast from '@/components/anim/AchievementToast';
import UIUXOverlay from '@/components/UIUXOverlay';
import AlertHost from '@/components/ui/AlertHost';
import { hydrateSectionCollapse } from '@/utils/sectionCollapse';
import { Component, useEffect, useState, lazy, Suspense } from 'react';
import { iapService } from '@/services/IAPService';
import { useSaveNotifications } from '@/hooks/useSaveNotifications';
// expo-tracking-transparency is in package.json AND wired via the config plugin
// in app.config.js (see P0-13). The runtime helper below is loaded lazily.
import { requestTrackingPermission } from '@/utils/trackingTransparency';
import { isUsageAnalyticsAllowed } from '@/utils/usageAnalyticsConsent';
import { observeAnalyticsConsentLifecycle } from '@/utils/analyticsConsentLifecycle';
import { logger } from '@/utils/logger';
import { safeAsyncStorage } from '@/utils/storageWrapper';
import { showGlobalToast } from '@/utils/toastBridge';
import { isLastSaveOnDisk } from '@/utils/lastSaveOnDisk';
import { AppProviders } from '@/contexts/AppProviders';
import { markBootStage, markFirstFrameRendered, getBreadcrumbs } from '@/lib/utils/bootBreadcrumbs';
import { isFeatureEnabled, logFeatureFlags } from '@/lib/config/featureFlags';
import { startupOrchestrator, createSafeServiceTask } from '@/lib/utils/startupOrchestrator';
import { analytics } from '@/lib/analytics';
import { trackStartupDuration } from '@/lib/analytics/reliability';
import { initLiveOpsContent } from '@/lib/liveops/content';
import { AnalyticsTracker } from '@/lib/analytics/AnalyticsTracker';
import { SubscriptionReconciler } from '@/components/SubscriptionReconciler';
import { startupCircuitBreaker } from '@/lib/utils/startupCircuitBreaker';
import { initMotionPrefs } from '@/lib/a11y/motionPrefs';

// Type alias for compatibility
type EarlyInitError = EarlyError;

interface IOSVersionInfo {
  version: string | null;
  isBeta: boolean;
  isIOS26Beta: boolean;
}

interface StartupHealthCheck {
  criticalModules: string[];
  availableModules: string[];
  failedModules: string[];
  ready: boolean;
}

interface ErrorUtilsBridge {
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
  getGlobalHandler?: () => ErrorHandler | undefined;
}

// Store any early errors so the app can surface them later.
// H5: the capture below runs at module-eval time, long before RootLayout mounts,
// and every handler in this file writes to it asynchronously. A snapshot taken at
// module scope is therefore frozen at `null` forever, which made the fatal-error
// screen dead code. The listener set makes the value OBSERVABLE after mount -
// capture semantics are unchanged; this only adds a read path.
let layoutEarlyError: EarlyError | null = null;
const earlyErrorListeners = new Set<(error: EarlyError | null) => void>();

function setEarlyError(error: EarlyError): void {
  layoutEarlyError = error;
  earlyErrorListeners.forEach((listener) => {
    try {
      listener(error);
    } catch {
      // A bad listener must never break error capture.
    }
  });
}

function subscribeEarlyInitError(listener: (error: EarlyError | null) => void): () => void {
  earlyErrorListeners.add(listener);
  return () => {
    earlyErrorListeners.delete(listener);
  };
}

// STAB-5: the global handlers below are installed for the whole session, and
// RootLayout subscribes to `setEarlyError` live (H5). Without a scope, an
// uncaught error in any onPress or timer 200 weeks into a life unmounted the
// whole provider tree (losing everything since the last save) and showed
// "App Initialization Error ... incompatible iOS version". The fatal screen is
// for BOOT: once the first frame has rendered, a global error is logged and the
// game stays mounted. Render errors never come through here - those are caught
// by the error boundaries, which have their own recovery UI.
let layoutBootComplete = false;
let reportingGlobalError = false;

function markLayoutBootComplete(): void {
  layoutBootComplete = true;
}

function isLayoutBootComplete(): boolean {
  return layoutBootComplete;
}

// E3: after boot a global error is only logged, and the owner has no crash
// reporter, so a FATAL one left both the player and the owner seeing nothing.
// RootLayout subscribes here and shows one non-blocking toast. Same pattern as
// `earlyErrorListeners`: module-level, session-only, nothing in the save.
const postBootFatalListeners = new Set<(error: EarlyError) => void>();
// At most one toast per JS session: a module boolean, not a timer, so an error
// loop cannot turn into a toast loop.
let postBootFatalNotified = false;

/** The toast copy. The save sentence is a claim, so it needs a verified save. */
function postBootFatalToastText(saveSafe: boolean): string {
  return saveSafe ? 'Something went wrong. Your last save is safe.' : 'Something went wrong.';
}

function subscribePostBootFatalError(listener: (error: EarlyError) => void): () => void {
  postBootFatalListeners.add(listener);
  return () => {
    postBootFatalListeners.delete(listener);
  };
}

function notifyPostBootFatal(error: EarlyError): void {
  if (postBootFatalNotified || postBootFatalListeners.size === 0) return;
  postBootFatalNotified = true;
  postBootFatalListeners.forEach((listener) => {
    try {
      listener(error);
    } catch {
      // A bad listener must never break error capture.
    }
  });
}

/**
 * The one door every global capture site goes through. During boot it raises
 * the fatal screen exactly as before; after boot it logs, and - only when the
 * caller is the ErrorUtils global handler (`notifyPlayer`) and the error is
 * fatal - tells the player once per session (E3). Unhandled rejections never
 * pass `notifyPlayer`.
 */
function reportGlobalError(
  error: EarlyError,
  source: string,
  options: { notifyPlayer?: boolean } = {}
): void {
  if (!layoutBootComplete) {
    setEarlyError(error);
    return;
  }
  if (reportingGlobalError) return;
  reportingGlobalError = true;
  try {
    logger.error(`[RootLayout] ${source} after boot; the game stays running`, {
      message: error.message,
      isFatal: error.isFatal,
      stack: error.stack,
    });
  } catch {
    // Logging must never throw out of a global handler.
  } finally {
    reportingGlobalError = false;
  }
  if (options.notifyPlayer && error.isFatal) {
    notifyPostBootFatal(error);
  }
}

// CRITICAL: iOS version detection and module audit
let iosVersionInfo: IOSVersionInfo | null = null;

// PHASE 1.1: Safe require helper for react-native
function safeRequireReactNative(): { Platform?: any; NativeModules?: any } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native');
  } catch (error) {
    if (__DEV__) {
      console.warn('[RootLayout] Failed to require react-native:', error);
    }
    return null;
  }
}

function getErrorUtilsBridge(): ErrorUtilsBridge | null {
  if (typeof global === 'undefined' || !('ErrorUtils' in global)) {
    return null;
  }

  const candidate = (global as { ErrorUtils?: unknown }).ErrorUtils;
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }

  return candidate as ErrorUtilsBridge;
}

// PHASE 1.2: Initialize global object if undefined
if (typeof global === 'undefined') {
  (global as any) = {}; // TypeScript requires this cast for global assignment
}
markBootStage('layout_init_start');

// OPTIMIZATION: Defer circuit breaker initialization - not needed for first render
// Circuit breaker is only needed for crash recovery, not critical for initial render
// CRITICAL: Use requestAnimationFrame when available for better timing on iOS 26
if (typeof requestAnimationFrame !== 'undefined') {
  requestAnimationFrame(() => {
    try {
      startupCircuitBreaker.initialize().catch((error) => {
        if (__DEV__) {
          console.warn('[RootLayout] Failed to initialize circuit breaker:', error);
        }
      });
    } catch (error) {
      // Ignore - circuit breaker is not critical
      if (__DEV__) {
        console.warn('[RootLayout] Circuit breaker init error:', error);
      }
    }
  });
} else {
  setTimeout(() => {
    try {
      startupCircuitBreaker.initialize().catch(() => { });
    } catch {
      // Ignore
    }
  }, 100); // Slightly longer delay for fallback
}

// PHASE 5.1: Early error detection for native crash indicators
// Check for native crash state from previous launch
let nativeCrashDetected = false;
try {
  // Check if there's a native crash indicator stored
  if (typeof global !== 'undefined' && global.__NATIVE_CRASH_DETECTED__) {
    nativeCrashDetected = true;
    if (__DEV__) {
      console.warn('[RootLayout] Native crash detected from previous launch');
    }
    // Clear the flag
    global.__NATIVE_CRASH_DETECTED__ = false;
  }
} catch {
  // Ignore errors checking for native crash state
}

// H5: the PHASE 5.2 "Metro bundler connection health check" lived here. It was
// assigned inside a `setTimeout`, and its only reader was a `useState` initializer
// that had already run - so the MetroConnectionError fatal screen could never
// fire. The check itself could only ever return `false` when `require` is not a
// function, i.e. in a bundle that could not have executed this file. Deleted
// rather than repaired: it was ~60 lines of unreachable dev-only diagnostic.

// PHASE 5.1: Store crash recovery state for next launch
if (typeof global !== 'undefined') {
  global.__CRASH_RECOVERY_STATE__ = {
    hasNativeCrash: nativeCrashDetected,
    timestamp: Date.now(),
    entryPoint: 'layout.tsx',
  };
}

// OPTIMIZATION: Defer iOS version detection - not needed for first render, only for compatibility checks
setTimeout(() => {
  try {
    const rn = safeRequireReactNative();
    const { Platform } = rn || {};
    if (Platform?.OS === 'ios') {
      const versionString = Platform.Version as string;
      const parts = versionString.split('.').map(Number);
      const major = parts[0] || 0;
      const isBeta = major >= 26; // iOS 26+ is likely beta

      iosVersionInfo = {
        version: versionString,
        isBeta,
        isIOS26Beta: major === 26 && isBeta,
      };

      if (__DEV__) {
        console.log(`[RootLayout] iOS Version detected: ${versionString} (Beta: ${isBeta})`);
      }
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('[RootLayout] Failed to detect iOS version:', error);
    }
  }

  // Expose iOS version info globally after detection
  if (typeof global !== 'undefined') {
    global.__IOS_VERSION_INFO__ = () => iosVersionInfo;
  }
}, 0);

// 1) Global ErrorUtils guard – force non-fatal behavior (CRITICAL PATH - optimized)
// Defer markBootStage to avoid blocking
setTimeout(() => markBootStage('layout_error_handlers_setup'), 0);

try {
  const errorUtils = getErrorUtilsBridge();
  if (errorUtils?.setGlobalHandler) {
    // Cache original handler lookup - only do it once
    let cachedOriginalHandler: ErrorHandler | undefined;
    const getOriginalHandler = () => {
      if (cachedOriginalHandler === undefined) {
        cachedOriginalHandler = errorUtils.getGlobalHandler?.() as ErrorHandler | undefined;
      }
      return cachedOriginalHandler;
    };

    // Ultra-lightweight error handler - minimal work in critical path
    errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      // Fast path: minimal synchronous work
      try {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        reportGlobalError({
          message: message || 'Unknown initialization error',
          stack: stack ? stack.substring(0, 200) : undefined, // Reduced truncation
          isFatal: !!isFatal,
        } as EarlyError, 'Uncaught JS error', { notifyPlayer: true });

        // Defer ALL heavy operations
        if (__DEV__) {
          setTimeout(() => {
            try {
              const originalHandler = getOriginalHandler();
              if (typeof originalHandler === 'function') {
                const errorObj = toErrorObject(error);
                originalHandler(errorObj, false);
              }
            } catch {
              // ignore
            }
          }, 0);
        }
        return undefined;
      } catch {
        return undefined;
      }
    });
  }
} catch {
  // ignore
}

// 2) Stub RCTFatal immediately to block native aborts
if (typeof global !== 'undefined') {
  global.RCTFatal = () => { };
}

// 3) There is deliberately NO ExceptionsManager interception here (E9).
// A block used to overwrite `NativeModules.ExceptionsManager.reportException`
// and `reportFatalException`. Under the New Architecture (on since RN 0.81),
// RN reports through the TurboModule captured by `NativeExceptionsManager` at
// module load, so the assignment patched an object RN never calls. Had it ever
// taken effect it would have been harmful: before boot every `console.error`
// (every production `logger.error`) would have raised the fatal "App
// Initialization Error" screen. Uncaught errors are covered by
// `setGlobalHandler` above, which replaces the default handler that would have
// called ExceptionsManager. `__tests__/startup/errorHandling.test.ts` pins it.

// 5) Expose early error getter
if (typeof global !== 'undefined') {
  global.__EARLY_INIT_ERROR__ = () => layoutEarlyError;
}

// 6) React Native Reanimated status
const reanimatedLoaded = false;
if (typeof global !== 'undefined') {
  global.__REANIMATED_LOADED__ = reanimatedLoaded;
}

// 7) Unhandled Promise Rejection Handler
if (typeof global !== 'undefined' && typeof global.Promise !== 'undefined') {
  const originalUnhandledRejection =
    typeof global.onunhandledrejection === 'function'
      ? (global.onunhandledrejection as (this: unknown, event: unknown) => void).bind(globalThis)
      : null;

  function handleUnhandledRejection(event: UnhandledRejectionEvent | unknown): boolean {
    try {
      const rejectionEvent = (event && typeof event === 'object')
        ? event as UnhandledRejectionEvent
        : { reason: event };
      const reason = rejectionEvent.reason || event;
      const errorObj = toErrorObject(reason);

      // Check if this is a splash screen error - silently ignore it
      const errorMessage = errorObj.message || String(reason);
      if (errorMessage.includes('No native splash screen registered') ||
        errorMessage.includes('Call \'SplashScreen.show\'')) {
        // This is a known iOS issue - splash screen will auto-hide
        // Silently handle it to prevent error logs
        if (rejectionEvent && typeof rejectionEvent.preventDefault === 'function') {
          rejectionEvent.preventDefault();
        }
        return true; // Prevent default error handling
      }

      // STAB-5: after boot a rejection is logged and nothing else. It is not a
      // startup failure, so it must neither raise the boot fatal screen nor
      // count toward the circuit breaker's "Startup Protection" lockout, and it
      // must not sit in the queue the boot-time crash check reads.
      const bootPhase = !isLayoutBootComplete();
      if (!layoutEarlyError || !bootPhase) {
        reportGlobalError(
          createErrorObject(
            truncateError(errorObj.message || 'Unhandled Promise Rejection'),
            {
              stack: truncateStack(errorObj.stack),
              isFatal: false,
            }
          ),
          'Unhandled promise rejection'
        );
      }

      // OPTIMIZATION: Defer circuit breaker call - not critical for error handling
      // Error is already captured in layoutEarlyError, circuit breaker is for crash recovery
      if (bootPhase) {
        setTimeout(() => {
          startupCircuitBreaker.recordFailure('error', errorObj.message).catch(() => {
            // Ignore circuit breaker errors to prevent cascading failures
          });
        }, 0);
      }

      if (__DEV__) {
        console.error('[UNHANDLED PROMISE REJECTION]', reason);
      }

      if (bootPhase && typeof global !== 'undefined') {
        if (typeof global.__errorQueue === 'undefined') {
          global.__errorQueue = [] as QueuedError[];
        }
        const errorQueue = global.__errorQueue as QueuedError[];
        const queuedError: QueuedError = {
          message: truncateError(errorObj.message || 'Unhandled Promise Rejection'),
          stack: truncateStack(errorObj.stack),
          isFatal: false,
          time: Date.now(),
          type: 'unhandledRejection',
        };
        errorQueue.push(queuedError);

        if (errorQueue.length > 50) {
          errorQueue.shift();
        }
      }

      if (originalUnhandledRejection) {
        try {
          originalUnhandledRejection(event);
        } catch {
          // Ignore
        }
      }

      if (rejectionEvent && typeof rejectionEvent.preventDefault === 'function') {
        rejectionEvent.preventDefault();
      }

      return true;
    } catch (handlerError) {
      if (__DEV__) {
        console.error('[RootLayout] Rejection handler threw an error:', handlerError);
      }
      return true;
    }
  }

  global.onunhandledrejection = handleUnhandledRejection;
}

// 8) Initialize crash recovery system
setTimeout(async () => {
  try {
    // TYPED lazy require. The DEFERRAL is deliberate - this runs 100ms after
    // module evaluation so crash-recovery's storage access never sits on the
    // boot path - but the untyped `require()` returned `any`, so a rename of
    // `initializeCrashRecovery` would have compiled, read `undefined`, hit the
    // optional-call guard below and silently disabled crash recovery at boot
    // (2026-08-16 audit L2). `as typeof import(...)` restores the types without
    // moving the evaluation: `import type` is erased by tsc, so this adds no
    // runtime edge. CLAUDE.md §5, the typed-lazy-getter pattern.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, no-restricted-syntax
    const crashRecoveryModule = require('../utils/crashRecovery') as typeof import('../utils/crashRecovery');
    if (crashRecoveryModule?.initializeCrashRecovery) {
      await crashRecoveryModule.initializeCrashRecovery();
      if (__DEV__) {
        console.log('[RootLayout] Crash recovery system initialized');
      }
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('[RootLayout] Failed to initialize crash recovery:', error);
    }
  }
}, 100);

// 9) Native module audit
setTimeout(async () => {
  try {
    // TYPED lazy require - same reasoning as the crash-recovery block above
    // (2026-08-16 audit L2). The 500ms deferral is the point: `nativeModuleAudit`
    // reads `NativeModules` at call time, which must not happen during module
    // evaluation. `as typeof import(...)` is erased by tsc, so the types come
    // back without adding a runtime import edge.
    // eslint-disable-next-line @typescript-eslint/no-require-imports, no-restricted-syntax
    const auditModule = require('../utils/nativeModuleAudit') as typeof import('../utils/nativeModuleAudit');
    if (!auditModule) {
      if (__DEV__) {
        console.warn('[RootLayout] Native module audit module not available');
      }
      return;
    }
    if (__DEV__ && auditModule.logAuditReport) {
      auditModule.logAuditReport();
    }

    const auditReport = auditModule.getAuditReport ? auditModule.getAuditReport() : null;
    if (typeof global !== 'undefined' && auditReport) {
      global.__MODULE_AUDIT_REPORT__ = auditReport;
    }

    if (auditReport?.isIOS26Beta && auditReport?.summary?.incompatible > 0) {
      if (__DEV__) {
        console.warn('[RootLayout] WARNING: Incompatible modules detected on iOS 26 beta');
        auditReport.modules
          ?.filter((m: { iosCompatible?: boolean }) => m.iosCompatible === false)
          .forEach((m: { moduleName?: string; compatibilityReason?: string }) => {
            console.warn(`  - ${m.moduleName || 'unknown'}: ${m.compatibilityReason || 'Unknown reason'}`);
          });
      }
    }

    // Store audit report globally
    if (typeof global !== 'undefined') {
      global.__MODULE_AUDIT_REPORT__ = auditReport;
    }
  } catch (error) {
    if (__DEV__) {
      console.warn('[RootLayout] Failed to run module audit:', error);
    }
  }
}, 500);

// 10) Startup health check
let startupHealthCheck: StartupHealthCheck = {
  criticalModules: [],
  availableModules: [],
  failedModules: [],
  ready: false,
};

if (typeof global !== 'undefined') {
  global.__STARTUP_HEALTH_CHECK__ = () => startupHealthCheck;
}

// OPTIMIZATION: Defer startup health check - diagnostic only, not critical for render
setTimeout(() => {
  try {
    safeRequireReactNative();
    startupHealthCheck.ready = true;
  } catch (platformError) {
    if (__DEV__) {
      console.warn('[RootLayout] Platform check failed:', platformError);
    }
    startupHealthCheck.ready = true;
  }
}, 0);

// Read early error from our initialization
function getEarlyInitError(): EarlyInitError | null {
  try {
    const globalEarlyErrorGetter = typeof global !== 'undefined' ? global.__EARLY_INIT_ERROR__ : null;
    if (typeof globalEarlyErrorGetter === 'function') {
      return globalEarlyErrorGetter();
    }
  } catch {
    // If reading global fails, return null (defensive)
  }
  return null;
}
// H5: deliberately NOT snapshotted into a module const here - that ran on the same
// synchronous pass that installs the handlers, so it was always null and every
// reader below was dead code. RootLayout reads it at mount and then subscribes.

// P1-9: only suppress *known-benign* library warnings. Substring matches like
// `[RootLayout]` and `[StatusBarWrapper]` hid real signals (state leaks, render
// loops) for months. `Sending onAnimatedValueUpdate` is a real animation-loop
// signal - leave it visible so future loop regressions are caught early.
LogBox.ignoreLogs([
  'Network monitoring disabled',
  'Require cycle:',
  'Non-serializable values were found in the navigation state',
  'ViewPropTypes will be removed',
  'AsyncStorage has been extracted',
  'Overwriting fontFamily',
]);

// OPTIMIZATION: Only lazy load conditional modal components that are rarely shown
// This reduces bundler memory pressure while still optimizing startup
const SicknessModal = lazy(() => import('@/components/SicknessModal'));
const CureSuccessModal = lazy(() => import('@/components/CureSuccessModal'));
const DeathPopup = lazy(() => import('@/components/DeathPopup'));
const WeddingPopup = lazy(() => import('@/components/WeddingPopup'));
// Stage 8 (S2 M6 / M10): the birth and new-home moments. Presentation only:
// each watches game state and shows the shared MilestoneSheet.
const BirthMilestone = lazy(() => import('@/components/moments/BirthMilestone'));
// Stage 8 (S2 M2 / M3): the generation handover after an heir or a prestige.
const GenerationHandover = lazy(() => import('@/components/moments/GenerationHandover'));
// Immersive 2 Stage C (IM3-01): graduation, hired, first $1M, ambition and
// chapter as moments, at most one a week. Presentation only.
const LifeMilestones = lazy(() => import('@/components/moments/LifeMilestones'));
// Immersive 2 Stage C cleanup (IM3-06): every arrest and release, from
// anywhere, as one solemn / one quiet moment. Presentation only.
const JailWatcher = lazy(() => import('@/components/jail/JailWatcher'));
// ZeroStatPopup removed from the week-advance flow - low health/happiness is now
// surfaced passively in the player card "Health Issues" section instead of as a
// popup, so it is no longer rendered here.

// The route-tree boundary. It started as the R8 diagnostic for the 2.5.0 launch
// crash (the functional ExpoRouterErrorBoundary below only surfaces the JS
// stack; this class captures errorInfo.componentStack, so a production
// "Element type is invalid: undefined" names the exact missing component).
// That diagnostic shipped AS the player's screen: "Screen failed to render ...
// paste it to me" over a raw component stack, with no way out but killing the
// app, and because it catches before the outer ErrorBoundary, the real
// recovery UI was unreachable for every route-level render error (STAB-1).
// It now offers Try Again and Go Home, resets itself when the route changes,
// and keeps the diagnostic behind a Details disclosure.
export const SLOT_BOUNDARY_MAX_RETRIES = 3;

interface SlotRenderBoundaryProps {
  children: React.ReactNode;
  pathname?: string;
  /** Injectable for tests; defaults to the router's replace to the main menu. */
  onGoHome?: () => void;
}

interface SlotRenderBoundaryState {
  error: Error | null;
  componentStack: string | null;
  showDetails: boolean;
  retryCount: number;
}

function goToMainMenu(): void {
  try {
    router.replace('/(onboarding)/MainMenu');
  } catch (navError) {
    logger.warn('[SlotRenderBoundary] could not navigate to the main menu', { error: navError });
  }
}

export class SlotRenderBoundary extends Component<SlotRenderBoundaryProps, SlotRenderBoundaryState> {
  state: SlotRenderBoundaryState = {
    error: null,
    componentStack: null,
    showDetails: false,
    retryCount: 0,
  };
  static getDerivedStateFromError(error: Error): Partial<SlotRenderBoundaryState> {
    return { error, componentStack: null, showDetails: false };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.setState({ error, componentStack: info?.componentStack ?? null });
    try {
      logger.error('[SlotRenderBoundary] route render crashed', {
        route: this.props.pathname,
        message: error?.message,
        componentStack: info?.componentStack,
      });
    } catch {
      /* ignore */
    }
  }
  componentDidUpdate(prevProps: SlotRenderBoundaryProps) {
    // Navigating away (the tab bar is gone with the crashed tree, but a deep
    // link or Go Home still moves the router) is a fresh screen: clear the
    // error so the new route gets a chance to render.
    if (this.state.error && prevProps.pathname !== this.props.pathname) {
      this.setState({ error: null, componentStack: null, showDetails: false, retryCount: 0 });
    }
  }
  private handleRetry = () => {
    if (this.state.retryCount >= SLOT_BOUNDARY_MAX_RETRIES) return;
    this.setState((prev) => ({
      error: null,
      componentStack: null,
      showDetails: false,
      retryCount: prev.retryCount + 1,
    }));
  };
  private handleGoHome = () => {
    this.setState({ error: null, componentStack: null, showDetails: false, retryCount: 0 });
    // After the reset commits, so the route tree is mounted again before the
    // router moves it (the same order ErrorBoundary.handleGoHome uses).
    const goHome = this.props.onGoHome ?? goToMainMenu;
    setTimeout(goHome, 0);
  };
  private toggleDetails = () => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };
  render() {
    if (this.state.error) {
      const retriesLeft = this.state.retryCount < SLOT_BOUNDARY_MAX_RETRIES;
      // Single SELECTABLE block so it can be copied on-device (no clipboard
      // module is installed). Stamped with BUILD_TAG, the hardcoded marker we
      // control (the native build number is unreadable in SDK 54), so a report
      // says exactly which code is running.
      const diag = [
        `build: ${BUILD_TAG}`,
        `Route: ${this.props.pathname || '(none)'}`,
        '',
        `ERROR: ${this.state.error.message}`,
        '',
        this.state.componentStack ?? '(no component stack)',
      ].join('\n');
      return (
        <SafeAreaView style={[styles.safeArea, styles.safeAreaFatal]} edges={['top', 'left', 'right', 'bottom']}>
          <ScrollView contentContainerStyle={styles.fatalScrollContainer}>
            <View style={styles.fatalContainer}>
              <Text style={styles.fatalTitle}>Something went wrong</Text>
              <Text style={styles.fatalSubtitle}>
                This screen hit a problem.
              </Text>
              <Text style={styles.fatalHint}>
                {retriesLeft
                  ? 'Try again, or go back to the main menu.'
                  : 'This screen keeps failing. Go back to the main menu.'}
              </Text>
              {retriesLeft ? (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.fatalButton, pressed && { opacity: 0.8 }]}
                  onPress={this.handleRetry}
                >
                  <Text style={styles.fatalButtonText}>Try Again</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.fatalButton, styles.fatalButtonSecondary, pressed && { opacity: 0.8 }]}
                onPress={this.handleGoHome}
              >
                <Text style={styles.fatalButtonText}>Go Home</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: this.state.showDetails }}
                style={({ pressed }) => [styles.fatalDetailsToggle, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={this.toggleDetails}
              >
                <Text style={styles.fatalDetailsToggleText}>
                  {this.state.showDetails ? 'Hide details' : 'Details'}
                </Text>
              </Pressable>
              {this.state.showDetails ? (
                <View style={styles.fatalErrorBox}>
                  <Text style={styles.fatalStack} selectable>{diag}</Text>
                </View>
              ) : null}
            </View>
          </ScrollView>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

// Functional wrapper so the class boundary can report the active route path -
// which directly identifies the screen whose component resolved to undefined.
function SlotBoundary({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const segments = useSegments();
  // Include segments (which KEEP the group, e.g. ["(tabs)"] vs
  // ["(onboarding)","MainMenu"]) so we can pinpoint the exact route file -
  // usePathname strips groups and can't disambiguate.
  const label = `${pathname}  ·  segments=[${segments.join(', ')}]`;
  return <SlotRenderBoundary pathname={label}>{children}</SlotRenderBoundary>;
}

// Expo Router Error Boundary Component
function ExpoRouterErrorBoundary({ children }: { children: React.ReactNode }) {
  const [routerError, setRouterError] = useState<Error | null>(null);

  useEffect(() => {
    // Set up a global handler for Expo Router errors
    if (typeof global !== 'undefined') {
      global.__EXPO_ROUTER_ERROR_HANDLER__ = (error: Error) => {
        if (__DEV__) {
          console.error('[ExpoRouter] Router initialization error:', error);
        }
        setRouterError(error);
      };
    }
  }, []);

  if (routerError) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.safeAreaFatal]} edges={['top', 'left', 'right', 'bottom']}>
        <ScrollView contentContainerStyle={styles.fatalScrollContainer}>
          <View style={styles.fatalContainer}>
            <Text style={styles.fatalTitle}>Router Initialization Error</Text>
            <Text style={styles.fatalSubtitle}>
              The app navigation system failed to initialize
            </Text>
            <View style={styles.fatalErrorBox}>
              <Text style={styles.fatalMessage}>{routerError.message}</Text>
              {routerError.stack ? (
                <Text style={styles.fatalStack} numberOfLines={10} ellipsizeMode="tail">
                  {routerError.stack}
                </Text>
              ) : null}
            </View>
            <Text style={styles.fatalHint}>
              This usually indicates a routing configuration issue. Try restarting the app.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.fatalButton, { marginTop: 16 }, pressed && { opacity: 0.8 }]}
              onPress={() => setRouterError(null)}
            >
              <Text style={styles.fatalButtonText}>Try Again</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <ErrorBoundary
      onError={(error, errorInfo) => {
        if (__DEV__) {
          console.error('[ExpoRouterErrorBoundary] Router error:', error);
          console.error('[ExpoRouterErrorBoundary] Error info:', errorInfo);
        }
        setRouterError(error);
      }}
    >
      {children}
    </ErrorBoundary>
  );
}

// OPTIMIZATION: Defer feature flag logging - dev-only, not needed for production startup
if (__DEV__) {
  setTimeout(() => {
    logFeatureFlags();
  }, 0);
}

export default function RootLayout() {
  // Defer markBootStage to avoid blocking render
  // P2-3: moved markBootStage + debug-logging side effects out of the render
  // body into useEffect - they used to fire on every render of RootLayout
  // (and twice under StrictMode).
  useEffect(() => {
    markBootStage('layout_start');
    // A11Y-1: ask the OS for Reduce Motion / Reduce Transparency once, at boot,
    // so every sheet and moment mounted later reads the real answer on its
    // first frame (lib/a11y/motionPrefs.ts). Never throws.
    void initMotionPrefs();
  }, []);

  useFrameworkReady();
  const segments = useSegments();
  // H5: live early-init error. Read at first render (catching anything captured
  // between module eval and mount) and kept current by the module subscriber, so
  // an error thrown by the global handler AFTER mount actually reaches the screen.
  const [earlyInitError, setEarlyInitError] = useState<EarlyInitError | null>(() => getEarlyInitError());
  const [fatalError, setFatalError] = useState<EarlyInitError | null>(() => getEarlyInitError());

  useEffect(() => {
    // Re-read on mount: an error captured between the useState initializer and
    // the effect would otherwise be missed (no listener was registered yet).
    const current = getEarlyInitError();
    if (current) {
      setEarlyInitError(current);
    }
    return subscribeEarlyInitError((error) => {
      setEarlyInitError(error);
    });
  }, []);

  // E3: a fatal error after boot keeps the game mounted (STAB-5) but should not
  // be silent. One non-blocking toast through the app's toast host; no modal,
  // no navigation. The save sentence only when a verified save is on disk.
  useEffect(() => {
    return subscribePostBootFatalError(() => {
      void (async () => {
        let saveSafe = false;
        try {
          saveSafe = await isLastSaveOnDisk();
        } catch {
          saveSafe = false;
        }
        try {
          showGlobalToast(postBootFatalToastText(saveSafe), 'error', 6000, 'top');
        } catch {
          // A toast must never throw out of an error path.
        }
      })().catch(() => {});
    });
  }, []);
  const [circuitBreakerStatus, setCircuitBreakerStatus] = useState<any>(null);
  const [isRecovering, setIsRecovering] = useState(false);

  // Only show TopStatsBar when we're in the main game tabs, not in onboarding or other screens
  const isOnboarding = segments[0] === '(onboarding)' || segments[0] === 'preview';
  const isMainGame = segments[0] === '(tabs)';
  const showStatsBar = isMainGame && !isOnboarding;

  // Additional safety check: never show TopStatsBar if we're in onboarding routes
  const currentPath = segments.join('/');
  const isInOnboardingPath = currentPath.includes('(onboarding)') || currentPath.includes('MainMenu') || currentPath.includes('Scenarios') || currentPath.includes('Customize') || currentPath.includes('Perks') || currentPath.includes('SaveSlots');
  const finalShowStatsBar = showStatsBar && !isInOnboardingPath;

  // P2-3: dev-only debug logging now runs from an effect on dep change rather
  // than firing setTimeout on every render.
  useEffect(() => {
    if (!__DEV__) return;
    logger.debug('Current segments:', { segments });
    logger.debug('Stats bar decision:', { showStatsBar, isOnboarding, isMainGame, currentPath, isInOnboardingPath, finalShowStatsBar });
  }, [segments, showStatsBar, isOnboarding, isMainGame, currentPath, isInOnboardingPath, finalShowStatsBar]);

  // Track first frame rendered state
  const [isFirstFrameRendered, setIsFirstFrameRendered] = useState(false);

  // Remembered collapse state for the game's collapsible sections. Hydrated
  // here, at boot, because the sections read it SYNCHRONOUSLY on their first
  // render - an async read inside each section would paint them all open and
  // then snap them shut a frame later.
  useEffect(() => {
    void hydrateSectionCollapse();
  }, []);

  // Check circuit breaker status on mount
  useEffect(() => {
    const checkCircuitBreaker = async () => {
      try {
        const status = startupCircuitBreaker.shouldAllowStartup();
        setCircuitBreakerStatus(status);

        if (!status.allowed) {
          if (__DEV__) {
            console.warn('[RootLayout] Startup blocked by circuit breaker:', status);
          }
        }
      } catch (error) {
        if (__DEV__) {
          console.warn('[RootLayout] Error checking circuit breaker:', error);
        }
      }
    };

    checkCircuitBreaker();
  }, []);

  // Mark first frame rendered (safe to persist breadcrumbs now)
  useEffect(() => {
    // Use requestAnimationFrame to ensure we're after first paint
    requestAnimationFrame(() => {
      markFirstFrameRendered();
      // STAB-5: from here on a global error is logged, not raised as the boot
      // fatal screen (see reportGlobalError).
      markLayoutBootComplete();
      markBootStage('app_ready');
      setIsFirstFrameRendered(true);

      // Record successful startup with circuit breaker
      startupCircuitBreaker.recordSuccess().catch(() => {
        // Ignore circuit breaker errors during success recording
      });
    });
  }, []);

  // RELEASE FIX: Check for previous crash AFTER first frame is rendered AND interactions complete
  // This ensures AsyncStorage is only accessed after first frame and all interactions are complete (extra safe)
  useEffect(() => {
    // Only proceed if first frame is rendered
    if (!isFirstFrameRendered) {
      return;
    }

    const checkPreviousCrash = async () => {
      try {
        // First, check for errors queued by the early error handler
        if (global.__errorQueue && Array.isArray(global.__errorQueue)) {
          const queuedErrors = global.__errorQueue;
          if (queuedErrors.length > 0) {
            const latestError = queuedErrors[queuedErrors.length - 1];
            logger.warn('Queued error from early handler:', latestError);
            setFatalError({
              message: latestError.message || 'Unknown error',
              stack: latestError.stack
            });
            // Clear the queue
            global.__errorQueue = [];
            return;
          }
        }

        // Then check AsyncStorage for persisted errors (safe now - first frame rendered + interactions complete)
        // PHASE 2.2: Use safeAsyncStorage with retry logic
        const lastError = await safeAsyncStorage.getItem('last_fatal_error', null);
        if (lastError && !fatalError) {
          let displayed = false;
          let parseFailed = false;
          try {
            // safeAsyncStorage already parses JSON; tolerate older string-shaped entries.
            const parsed = typeof lastError === 'string' ? JSON.parse(lastError) : lastError;
            if (parsed && typeof parsed === 'object') {
              // Only show if it's recent (within last 30 seconds)
              if (parsed.time && Date.now() - parsed.time < 30000) {
                logger.warn('Previous fatal error detected:', parsed);
                setFatalError({
                  message: parsed.message || 'Unknown error',
                  stack: parsed.stack,
                });
                displayed = true;
              }
            }
          } catch {
            parseFailed = true;
            logger.warn('Failed to parse last_fatal_error - keeping for next attempt');
          }
          // P2-5: only remove the persisted error when we *displayed* it.
          // Removing on parse failure threw away the breadcrumb we needed to
          // diagnose endless-crash-on-startup loops.
          if (displayed) {
            await safeAsyncStorage.removeItem('last_fatal_error');
          } else if (!parseFailed) {
            // Old (>30s) entry - archive then remove so we don't show it again
            // but the breadcrumb is still recoverable from device storage if needed.
            try {
              await safeAsyncStorage.setItem('last_fatal_error_archive', lastError);
            } catch {
              // archive is best-effort
            }
            await safeAsyncStorage.removeItem('last_fatal_error');
          }
        }
      } catch {
        // Ignore errors reading previous crash
      }
    };

    // Only check if we didn't have an early init error
    if (!earlyInitError) {
      // HIGH PRIORITY FIX: Wait for InteractionManager to ensure all interactions are complete
      // This provides extra safety margin for AsyncStorage access
      InteractionManager.runAfterInteractions(() => {
        checkPreviousCrash();
      });
    } else {
      // If we have an early init error, make sure it's set in state
      setFatalError(earlyInitError);
    }
  }, [fatalError, isFirstFrameRendered, earlyInitError]);

  // CRITICAL: DO NOT set up another error handler here!
  // The early error handler (set up before imports) is the ONLY handler we need.
  // Setting up a second handler would overwrite the early one and cause crashes.
  // The early handler is already set up and will catch all errors.

  const clearFatalError = async () => {
    setIsRecovering(true);
    try {
      // Clear any stored errors
      await safeAsyncStorage.removeItem('last_fatal_error');
      // Clear error queue
      if (global.__errorQueue) {
        global.__errorQueue = [];
      }

      // Reset circuit breaker if it was blocking startup
      if (circuitBreakerStatus && !circuitBreakerStatus.allowed) {
        await startupCircuitBreaker.forceReset();
        setCircuitBreakerStatus(null);
      }

      // Reset state. `earlyInitError` is now live state, so it must be cleared
      // too - otherwise the effect above would immediately re-raise the screen
      // the player just dismissed. The module-level capture is left intact
      // (it is the diagnostic record); only this session's surfacing is reset.
      setEarlyInitError(null);
      setFatalError(null);
    } catch {
      // ignore
    } finally {
      setIsRecovering(false);
    }
  };

  // Show error screen if there was an early init error, runtime error, or circuit breaker blocks startup
  if (fatalError || (circuitBreakerStatus && !circuitBreakerStatus.allowed)) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.safeArea, styles.safeAreaFatal]} edges={['top', 'left', 'right', 'bottom']}>
          <ScrollView contentContainerStyle={styles.fatalScrollContainer}>
            <View style={styles.fatalContainer}>
              <Text style={styles.fatalTitle}>
                {circuitBreakerStatus && !circuitBreakerStatus.allowed
                  ? 'Startup Protection Active'
                  : 'App Initialization Error'
                }
              </Text>
              <Text style={styles.fatalSubtitle}>
                {circuitBreakerStatus && !circuitBreakerStatus.allowed
                  ? 'Multiple startup failures detected - protecting against crash loops'
                  : earlyInitError
                    ? 'The app failed to start properly'
                    : 'An error occurred'
                }
              </Text>
              {fatalError && (
                <View style={styles.fatalErrorBox}>
                  <Text style={styles.fatalMessage}>{fatalError.message}</Text>
                  {fatalError.stack ? (
                    <Text style={styles.fatalStack} numberOfLines={10} ellipsizeMode="tail">
                      {fatalError.stack}
                    </Text>
                  ) : null}
                </View>
              )}
              {circuitBreakerStatus && !circuitBreakerStatus.allowed && (
                <View style={styles.fatalErrorBox}>
                  <Text style={styles.fatalMessage}>
                    Circuit Breaker: {circuitBreakerStatus.reason || 'Too many startup failures'}
                  </Text>
                  <Text style={styles.fatalStack}>
                    Recommended action: {circuitBreakerStatus.recommendedAction}
                    {circuitBreakerStatus.waitTimeMs
                      ? `\nWait time: ${Math.ceil(circuitBreakerStatus.waitTimeMs / 1000)}s`
                      : ''
                    }
                  </Text>
                </View>
              )}
              <Text style={styles.fatalHint}>
                {circuitBreakerStatus && !circuitBreakerStatus.allowed
                  ? circuitBreakerStatus.recommendedAction === 'nuclear'
                    ? 'Critical failure pattern detected. Try clearing app data or reinstalling the app.'
                    : circuitBreakerStatus.recommendedAction === 'escalate'
                      ? 'Persistent issues detected. Try restarting your device or updating the app.'
                      : 'The app is temporarily blocked to prevent crash loops. Please wait before retrying.'
                  : Platform.OS === 'ios'
                    ? 'This may be caused by an incompatible iOS version. Try updating the app or contact support.'
                    : 'Try restarting the app. If the issue persists, please contact support.'
                }
              </Text>
              <Pressable
                style={({ pressed }) => [styles.fatalButton, isRecovering && styles.fatalButtonDisabled, pressed && { opacity: 0.8 }]}
                onPress={clearFatalError}
                disabled={isRecovering}
              >
                <Text style={styles.fatalButtonText}>
                  {isRecovering ? 'Retrying...' : 'Try Again'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary
        onError={(error, errorInfo) => {
          logger.error('RootLayout ErrorBoundary triggered:', {
            error: error?.message || String(error),
            errorStack: error?.stack,
            componentStack: errorInfo?.componentStack,
            errorName: error?.name,
            fullError: error,
            fullErrorInfo: errorInfo,
          });
          if (__DEV__) {
            console.error('[RootLayout] Full error details:', error);
            console.error('[RootLayout] Error info:', errorInfo);
          }
        }}
      >
        <SafeAreaProvider>
          <InnerLayout showStatsBar={finalShowStatsBar} />
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );

}

function NotificationHandler() {
  // This component initializes save notifications
  useSaveNotifications();
  return null;
}

function InnerLayout({ showStatsBar }: { showStatsBar: boolean }) {
  const insets = useSafeAreaInsets();

  // Initialize AI Debug Context
  useEffect(() => {
    markBootStage('layout_providers_init');
    const appVersion = Constants.expoConfig?.version || '2.2.7';
    // `Constants.expoConfig.ios.buildNumber` is a hardcoded config placeholder
    // (EAS remote versioning owns the real store build number), so it can't
    // identify which build is running. Pair it with the JS-baked BUILD_TAG -
    // the marker we actually control and bump per build - for diagnostics.
    const buildNumber = `${Constants.expoConfig?.ios?.buildNumber || 'dev'} (${BUILD_TAG})`;
    initializeDebugContext({
      appVersion,
      buildNumber,
      stateVersion: STATE_VERSION,
      environment: __DEV__ ? 'dev' : 'prod',
    });

    if (__DEV__) {
      logger.info('[AI Debug] Context initialized');
    }
  }, []);

  // Initialize optional services using StartupOrchestrator
  // CRITICAL: Services initialize AFTER first frame renders (InteractionManager)
  // Each service is wrapped in try/catch with timeout - failures don't crash app
  useEffect(() => {

    // Clear any existing tasks
    startupOrchestrator.clear();

    // Use feature flags to control optional systems
    const enableAdMob = Platform.OS !== 'web' && isFeatureEnabled('adMob');
    const enableIAP = isFeatureEnabled('iap');
    const enableATT = Platform.OS === 'ios' && isFeatureEnabled('att');
    const enableTelemetry = isFeatureEnabled('telemetry');
    const enableFirebase = Platform.OS !== 'web' && isFeatureEnabled('firebaseAnalytics');
    const stopConsentLifecycle = Platform.OS !== 'web' && (enableTelemetry || enableFirebase)
      ? observeAnalyticsConsentLifecycle(enableFirebase) : undefined;
    // Cloud device backup - pure JS, no native SDK, so unlike the flags above
    // it is NOT disabled by Boring Build (see featureFlags.ts) and runs in the
    // `preview` profile. Still a deferred task: nothing may touch the network
    // before the first frame.
    const enableCloudSave = isFeatureEnabled('cloudSave');

    if (!enableAdMob && !enableIAP && !enableATT && !enableTelemetry) {
      logger.info('[Boring Build] All optional systems disabled via feature flags');
    }

    // Usage analytics has a separate opt-in, with ATT as an additional limit.
    // Prepare the native sink before emitting the first consented session event.
    //
    // GATED ON EITHER SINK, not on `telemetry` alone. `AnalyticsService.track()`
    // documents two INDEPENDENT sinks - the self-hosted HTTP queue (needs
    // `telemetry` + an endpoint) and Firebase (needs neither) - and forwards to
    // Firebase before the queue's `active` check precisely so one cannot
    // silence the other. This call site used to defeat that: `analytics.init()`
    // and `setConsent()` ran ONLY under `enableTelemetry`, so in any profile
    // that enables Firebase without also setting EXPO_PUBLIC_ENABLE_ANALYTICS
    // - which is exactly what `production` does - consent stayed false forever
    // and every custom event was dropped at the top of `track()`. Firebase
    // still collected its own automatic events, so the dashboard looked alive
    // while the entire product funnel (session_start, week_advanced, death,
    // the paywall and purchase events, and now the goal/offer/week-ahead
    // events) reached nothing. The independence has to hold at the call site
    // too, or it does not hold at all.
    if (enableTelemetry || enableFirebase) {
      const telemetryTask = createSafeServiceTask(
        'Telemetry Service',
        async () => {
          await analytics.init();
          let usageAllowed = await isUsageAnalyticsAllowed();
          if (usageAllowed && enableFirebase) {
            const { firebaseAnalyticsService } = await import('@/services/FirebaseAnalyticsService');
            await firebaseAnalyticsService.initialize();
            usageAllowed = await isUsageAnalyticsAllowed();
          }
          analytics.setConsent(usageAllowed);
          if (usageAllowed) {
            // `trackSessionStart`, not `track('session_start', …)` - it folds
            // this launch into the install's retention cohort and attaches the
            // day index. Calling `track` directly here would emit a session
            // with no cohort, which is the state that made D1/D7/D30
            // uncomputable in the first place.
            analytics.trackSessionStart({ platform: Platform.OS });
            // Cold-start duration. The number already EXISTS - boot breadcrumbs
            // have recorded `elapsed` since `entry_start` for every stage since
            // they were added - and nothing has ever counted it, so a startup
            // regression is currently only findable by someone watching a
            // device. `first_screen_visible` is the honest stage to report:
            // time to the first frame the player sees, from JS entry. It does
            // NOT include native launch, which JS cannot observe without a
            // native module, and this repo does not add one for telemetry.
            //
            // Read here rather than at the mark, because this task runs
            // `runAfterFirstFrame` - the stage is already recorded, and doing
            // it here keeps the analytics dependency out of the boot-critical
            // breadcrumb module.
            const firstFrame = getBreadcrumbs().find((b) => b.stage === 'first_screen_visible');
            if (firstFrame) trackStartupDuration(firstFrame.elapsed);
          }
        },
        { timeout: 3000, critical: false, enabled: enableTelemetry || enableFirebase }
      );
      if (telemetryTask) {
        startupOrchestrator.addTask(telemetryTask);
      }
    }

    // Live Ops content - its OWN task, deliberately ungated.
    //
    // This started life inside the telemetry task above, which was wrong twice
    // over. Live-ops definitions are game CONTENT, not telemetry: gating them
    // on `enableTelemetry || enableFirebase` meant remote content never loaded
    // in a Boring Build - the default in `__DEV__` and the whole `preview`
    // profile - and nesting the call inside `if (trackingAllowed)` additionally
    // made shipping an event require the player to accept AD TRACKING. Neither
    // failure is visible: the compiled-in catalogue keeps working, so the game
    // looks fine while every published event silently never arrives.
    //
    // Ungated for the same reason cloud save is (see featureFlags.ts): this is
    // pure JS over `fetch`, it initializes nothing native, and it touches the
    // network only after the first frame. Fire-and-forget, because the
    // compiled-in catalogue is already in force synchronously - a slow or
    // failed fetch costs the upgrade and nothing else (lib/liveops/remote.ts,
    // the fallback ladder).
    const liveOpsTask = createSafeServiceTask(
      'Live Ops Content',
      async () => {
        await initLiveOpsContent();
      },
      { timeout: 9000, critical: false, enabled: true }
    );
    if (liveOpsTask) {
      startupOrchestrator.addTask(liveOpsTask);
    }

    // ATT prompt FIRST, then the ad SDK (MON-4).
    //
    // This task used to await the prompt under a 3s race timeout. The player
    // reads the system alert for longer than that, so the orchestrator moved
    // on, AdMob initialized while the alert was still up, read ATT as
    // `undetermined`, and served non-personalized ads for the whole session
    // (and UMP could present its form over the alert). The ordering is now
    // owned by the ATT gate (`utils/attGate.ts`): this task only STARTS the
    // prompt, and `adMobService.initialize()` waits for the answer itself,
    // with a long safety timeout only for a native prompt that never settles.
    // Neither holds the orchestrator, so IAP and cloud backup are not queued
    // behind a dialog the player is still reading.
    if (enableATT) {
      const attTask = createSafeServiceTask(
        'ATT Permission',
        () => {
          void requestTrackingPermission();
        },
        { timeout: 3000, critical: false, enabled: enableATT }
      );
      if (attTask) {
        startupOrchestrator.addTask(attTask);
      }
    }

    // Add AdMob task (if enabled). Fire-and-forget: initialization waits for
    // the ATT decision and the UMP form, both paced by the player, so a race
    // timeout here would only log a false failure.
    if (enableAdMob) {
      const adMobTask = createSafeServiceTask(
        'AdMob Service',
        async () => {
          const { adMobService } = await import('@/services/AdMobService');
          adMobService.initialize().catch((error: unknown) => {
            logger.warn('AdMob initialization failed', { error });
          });
        },
        { timeout: 5000, critical: false, enabled: enableAdMob }
      );
      if (adMobTask) {
        startupOrchestrator.addTask(adMobTask);
      }
    }

    // Add Firebase Analytics task (if enabled). Native SDK - opt-in only via
    // EXPO_PUBLIC_ENABLE_FIREBASE. Collection is consent-gated inside the service.
    //
    // Initialization must wait for the player's ATT answer (N3): the ATT task
    // above only STARTS the prompt, and `initialize()` reads
    // `isUsageAnalyticsAllowed()`, which treats an undetermined ATT status as
    // "not allowed". Initializing while the alert is still up therefore turned
    // collection off for the whole session for a player who had opted in. It
    // waits on the same gate AdMob uses (bounded by its safety timeout, never
    // rejects), and is fire-and-forget like AdMob so the orchestrator is not
    // held behind a dialog the player is still reading.
    if (enableFirebase) {
      const firebaseTask = createSafeServiceTask(
        'Firebase Analytics',
        async () => {
          const [{ firebaseAnalyticsService }, { waitForAttDecision }] = await Promise.all([
            import('@/services/FirebaseAnalyticsService'),
            import('@/utils/attGate'),
          ]);
          void waitForAttDecision()
            .then(() => firebaseAnalyticsService.initialize())
            .catch((error: unknown) => {
              logger.warn('Firebase Analytics initialization failed', { error });
            });
        },
        { timeout: 4000, critical: false, enabled: enableFirebase }
      );
      if (firebaseTask) {
        startupOrchestrator.addTask(firebaseTask);
      }
    }

    // Add IAP task (if enabled)
    if (enableIAP) {
      const iapTask = createSafeServiceTask(
        'IAP Service',
        async () => {
          const success = await iapService.initialize();
          if (!success) {
            logger.warn('IAP service initialization failed - running in simulation mode');
          }
        },
        { timeout: 5000, critical: false, enabled: enableIAP }
      );
      if (iapTask) {
        startupOrchestrator.addTask(iapTask);
      }
    }

    // Add Cloud Backup task (if enabled). `start()` is the ONLY thing that arms
    // the service's network listener and periodic drain - the module is inert on
    // import by design (see services/CloudSyncService.ts), and the dynamic import
    // keeps it off this screen's module-init graph.
    if (enableCloudSave) {
      const cloudSaveTask = createSafeServiceTask(
        'Cloud Backup',
        async () => {
          const { getCloudSyncService } = await import('@/services/CloudSyncService');
          getCloudSyncService().start();
        },
        { timeout: 3000, critical: false, enabled: enableCloudSave }
      );
      if (cloudSaveTask) {
        startupOrchestrator.addTask(cloudSaveTask);
      }
    }

    // Run all tasks after first frame
    startupOrchestrator.runAfterFirstFrame().catch((error: any) => {
      // Orchestrator handles errors internally, but log if something goes wrong
      logger.error('[StartupOrchestrator] Unexpected error:', error);
    });

    // Cleanup on unmount
    return () => {
      stopConsentLifecycle?.();
      startupOrchestrator.cancel();
    };
  }, []);

  // PHASE 3.1: Provider error fallback component
  const ProviderErrorFallback = () => (
    <SafeAreaView style={[styles.safeArea, styles.safeAreaFatal]} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.fatalContainer}>
        <Text style={styles.fatalTitle}>Provider Initialization Error</Text>
        <Text style={styles.fatalSubtitle}>
          The app failed to initialize properly. Please try restarting the app.
        </Text>
        <Text style={styles.fatalHint}>
          If the issue persists, please contact support.
        </Text>
      </View>
    </SafeAreaView>
  );

  return (
    <ErrorBoundary
      fallback={<ProviderErrorFallback />}
      onError={(error, errorInfo) => {
        logger.error('[RootLayout] Provider initialization error:', {
          error: error?.message || String(error),
          errorStack: error?.stack,
          componentStack: errorInfo?.componentStack,
          errorName: error?.name,
          fullError: error,
          fullErrorInfo: errorInfo,
        });
        if (__DEV__) {
          console.error('[RootLayout] Full error details:', error);
          console.error('[RootLayout] Error info:', errorInfo);
        }
      }}
    >
      <AppProviders>
        <NotificationHandler />
        <AnalyticsTracker />
        <SubscriptionReconciler />
        <StatusBarWrapper showStatsBar={showStatsBar} insets={insets} />
      </AppProviders>
    </ErrorBoundary>
  );
}

interface StatusBarWrapperProps {
  showStatsBar: boolean;
  insets: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
}

function StatusBarWrapper({ showStatsBar, insets }: StatusBarWrapperProps) {
  /**
   * PERF-A1 - narrowed. This sits at the root and wraps <Slot/>, the TopStatsBar
   * and every global popup, and it used to subscribe to the WHOLE game state via
   * `useGameState()`: every money change and every weekly stat decay re-rendered
   * the root SafeAreaView, the router slot and all its siblings.
   *
   * What it actually reads is narrow - `settings.darkMode`, whether `stats`
   * exists, and two popup flags - so those are selected one primitive at a time.
   * The two things that looked like they needed the full subscription do not:
   * `dismissPopupOnError` writes through `useSetGameState` (a stable setter with
   * no subscription, CLAUDE.md 4.1), and the AI debug getter reads through
   * `useGameStateGetter` (a stable read with no subscription).
   */
  const darkMode = useGameSelector((s) => s?.settings?.darkMode !== false);
  const hasStats = useGameSelector((s) => !!s?.stats);
  const showDeathPopup = useGameSelector((s) => !!s?.showDeathPopup);
  const showWeddingPopup = useGameSelector((s) => !!s?.showWeddingPopup);
  const weddingUp = useTrailingFlag(showWeddingPopup, MODAL_HANDOFF_MS);
  const deathUp = useTrailingFlag(showDeathPopup, MODAL_HANDOFF_MS);
  // The two health modals below subscribe to the WHOLE state (`useGame()`), and
  // they used to be mounted for the entire session - re-rendering on every
  // mutation to decide they had nothing to show. Mounted only while their own
  // flag is up, the subscription exists only while one is actually open.
  const showSicknessModal = useGameSelector((s) => !!s?.showSicknessModal);
  const showCureSuccessModal = useGameSelector(
    (s) => !!s?.showCureSuccessModal && (s?.curedDiseases?.length ?? 0) > 0
  );
  const setGameState = useSetGameState();
  const getGameState = useGameStateGetter();
  // Hide the top chrome (notch spacer + TopStatsBar) while a phone app runs
  // full-screen - but NOT the critical popups below, which render regardless
  // of `showStatsBar`/`showTopChrome` entirely (see the two gates further
  // down). A death or wedding outcome can be set from a screen the router
  // hasn't yet resolved into `(tabs)` - onboarding tail, a nested modal route,
  // a path segment that happens to match the `isInOnboardingPath` substring
  // check - and `home.tsx`'s `blockingModalUp` already treats these two flags
  // as blocking UNCONDITIONALLY. Gating the popup ITSELF on `showStatsBar`
  // used to mean the flag could go true with nothing on screen to clear it:
  // the game reads as blocked with no way out. Player report, 2026-08-27
  // ("stuck on the you're married screen", Week 1 / WeeksLived 0 - the wedding
  // fired before the router had settled into `(tabs)`).
  const fullscreenApp = useFullscreenApp();
  const showTopChrome = showStatsBar && !fullscreenApp;

  // P0-14: per-popup auto-dismiss handler. When a lazy modal fails to mount
  // (chunk-load failure, render error), clear its show flag so the game can
  // continue instead of freezing on an invisible popup.
  // TICK-2: NOT for the death popup. `showDeathPopup` is the tick's only death
  // gate, so clearing it on a render error revived the character for free.
  const dismissPopupOnError = (flag: 'showZeroStatPopup' | 'showWeddingPopup' | 'showSicknessModal') =>
    (error: Error) => {
      logger.error(`[StatusBarWrapper] ${flag} popup failed to render - auto-dismissing:`, { error: error?.message });
      setGameState(prev => ({ ...prev, [flag]: false }));
    };

  // TICK-2: a death screen that fails to render keeps the death. The boundary
  // shows the eager, maths-free DeathFallback instead; "Try Again" remounts the
  // real screen by bumping the boundary key.
  const [deathBoundaryKey, setDeathBoundaryKey] = useState(0);
  const logDeathPopupError = (error: Error) => {
    logger.error('[StatusBarWrapper] DeathPopup failed to render - showing fallback:', { error: error?.message });
  };
  const deathFallback = <DeathFallback onRetry={() => setDeathBoundaryKey((k) => k + 1)} />;

  // CRITICAL FIX: Always use StatusBarFallback - do NOT dynamically load StatusBar
  // Dynamic loading causes React Hook violations because StatusBar uses hooks internally
  // and cannot be loaded asynchronously. Since expo-status-bar is unavailable on iOS 26,
  // we always use the fallback which is a safe no-op component.
  const StatusBar = StatusBarFallback;

  // Register game state getter with AI Debug Context. Registered once; the
  // store getter always reads the live state, so nothing needs re-registering.
  useEffect(() => {
    try {
      setStateGetter(() => getGameState());
    } catch (error) {
      if (__DEV__) {
        console.warn('[StatusBarWrapper] Failed to set state getter:', error);
      }
    }
  }, [getGameState]);
  return (
    <SafeAreaView style={[styles.safeArea, darkMode && styles.safeAreaDark]} edges={['left', 'right', 'bottom']}>
      {/* Only show status bar space and TopStatsBar when in main game (and not
          while a phone app is full-screen). */}
      {showTopChrome && <View style={[styles.statusBar, darkMode && styles.statusBarDark, { height: insets.top }]} />}
      {/* Show TopStatsBar only in main game, not in onboarding */}
      {/* TopStatsBar is wrapped in ErrorBoundary via AppProviders, so it's safe to render */}
      {showTopChrome && hasStats && (
        <ErrorBoundary
          fallback={null}
          onError={(error) => {
            if (__DEV__) {
              console.warn('[StatusBarWrapper] TopStatsBar error (non-fatal):', error);
            }
          }}
        >
          <TopStatsBar />
        </ErrorBoundary>
      )}

      {/* Render the current route with proper spacing */}
      <View style={{ flex: 1 }}>
        <ExpoRouterErrorBoundary>
          <SlotBoundary>
            <Slot />
          </SlotBoundary>
        </ExpoRouterErrorBoundary>
      </View>
      {/* Global popups & overlays */}
      <GameAudioBridge />
      <AchievementToast />
      {/* Only show game-related popups when in an active game session (not in main menu/onboarding) */}
      {/* Lazy load conditional modals to reduce bundler memory pressure */}
      {/* Modal priority: DeathPopup > WeddingPopup > SicknessModal/CureSuccessModal.
          The SicknessModal no longer auto-opens on week advance - it only shows
          when the player taps the TopStatsBar disease badge. */}
      {/* Deliberately NOT gated on showStatsBar - these two also drive
          home.tsx's blockingModalUp UNCONDITIONALLY, so hiding the popup
          behind route/onboarding state while the block still applied
          elsewhere was a soft lock with nothing on screen to clear it. */}
      {showDeathPopup && (
        <ErrorBoundary key={deathBoundaryKey} fallback={deathFallback} onError={logDeathPopupError}>
          <Suspense fallback={null}>
            <DeathPopup />
          </Suspense>
        </ErrorBoundary>
      )}
      {!showDeathPopup && showWeddingPopup && (
        <ErrorBoundary fallback={null} onError={dismissPopupOnError('showWeddingPopup')}>
          <Suspense fallback={null}>
            <WeddingPopup />
          </Suspense>
        </ErrorBoundary>
      )}
      {/* Stage 8 birth moment (S2 M6). Mounted for the whole game session so
          it sees each life's baseline on load (nothing already in the save
          ever replays); never while the death popup is up. The wedding is
          gated by its own flag, not the queue, so the birth is held while it
          is up AND while its Modal is still dismissing (`weddingUp`). The
          birth sheet also waits in the interruption queue. (M10, the new
          home, is the Market's own AcquireSheet.) */}
      {/* Immersive 2 Stage C life milestones (IM3-01) share the birth's
          mount rule (the whole session, so each life gets its baseline on
          load; never under the death popup; held while the wedding is) AND
          its one Suspense boundary. A second root-level Suspense sibling,
          even around an empty lazy component, sent React 19's act() flush
          into an endless suspend/retry loop in the startup suite
          (`__tests__/startup/errorHandling.test.ts` ran out of memory), so
          the lazy moments suspend together. Each keeps its own error
          boundary, so one failing cannot take the others down. The jail
          watcher (IM3-06) joins them under the same rule and boundary: an
          arrest or release seen from load would be a replay, so it needs the
          same whole-session baseline. */}
      {hasStats && !showDeathPopup && (
        <Suspense fallback={null}>
          <ErrorBoundary fallback={null} onError={(error) => logger.error('[StatusBarWrapper] BirthMilestone failed:', { error: error?.message })}>
            <BirthMilestone held={weddingUp} />
          </ErrorBoundary>
          <ErrorBoundary fallback={null} onError={(error) => logger.error('[StatusBarWrapper] LifeMilestones failed:', { error: error?.message })}>
            <LifeMilestones held={weddingUp} />
          </ErrorBoundary>
          <ErrorBoundary fallback={null} onError={(error) => logger.error('[StatusBarWrapper] JailWatcher failed:', { error: error?.message })}>
            <JailWatcher />
          </ErrorBoundary>
        </Suspense>
      )}
      {/* Stage 8 generation handover (S2 M2 "On commit", M3 "Land"). Mounted
          for the whole game session, death popup included, because it must
          see the dying life's last week to prove the handover it then shows;
          it is HELD (never presented) while the death popup is up or still
          dismissing (`deathUp`), and while the wedding is (`weddingUp`). A
          load or slot switch never fires it. Not a queue interruption: the
          player confirmed the heir / prestige. */}
      {hasStats && (
        <ErrorBoundary fallback={null} onError={(error) => logger.error('[StatusBarWrapper] GenerationHandover failed:', { error: error?.message })}>
          <Suspense fallback={null}>
            <GenerationHandover held={showDeathPopup || deathUp || weddingUp} />
          </Suspense>
        </ErrorBoundary>
      )}
      {showStatsBar && !showDeathPopup && showSicknessModal && (
        <ErrorBoundary fallback={null} onError={dismissPopupOnError('showSicknessModal')}>
          <Suspense fallback={null}>
            <SicknessModal />
          </Suspense>
        </ErrorBoundary>
      )}
      {showStatsBar && !showDeathPopup && showCureSuccessModal && (
        // CureSuccessModal has no show-flag (it self-gates on `cureSuccessMessage`).
        // If it fails to render, just swallow - there's nothing to dismiss.
        <ErrorBoundary fallback={null} onError={(error) => logger.error('[StatusBarWrapper] CureSuccessModal failed:', { error: error?.message })}>
          <Suspense fallback={null}>
            <CureSuccessModal />
          </Suspense>
        </ErrorBoundary>
      )}
      <UIUXOverlay />
      {/* In-game alerts. Renders whatever `gameAlert()` raises - the themed
          replacement for the OS `Alert.alert` dialog. */}
      <AlertHost />
      {/* StatusBar is always StatusBarFallback (safe no-op component) */}
      <StatusBar style="light" />

      {/* Offline Indicator */}
      {showStatsBar && <OfflineIndicator />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: uiPalette.white,
  },
  safeAreaDark: {
    // #020617 matches the app's canvas (MainMenu, home). The ONLY visible part
    // of this background is the bottom home-indicator inset strip (edges pad
    // 'bottom'), which read as a stray gray bar under every screen when it was
    // the lighter #0F172A.
    backgroundColor: uiPalette.navy,
  },
  statusBar: {
    backgroundColor: uiPalette.white,
  },
  statusBarDark: {
    backgroundColor: uiPalette.navy,
  },
  safeAreaFatal: {
    backgroundColor: uiPalette.navy,
  },
  fatalScrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  fatalContainer: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  fatalTitle: {
    fontSize: 24,
    fontWeight: typography.weight.bold,
    color: uiPalette.white,
  },
  fatalSubtitle: {
    fontSize: 16,
    color: uiPalette.muted,
    marginBottom: 8,
  },
  fatalErrorBox: {
    backgroundColor: withAlpha(colors.palette.danger, 0.1),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.3),
    borderRadius: responsiveBorderRadius.lg,
    padding: 16,
    gap: 8,
  },
  fatalMessage: {
    fontSize: 14,
    color: '#fca5a5',
    fontWeight: '500',
  },
  fatalStack: {
    fontSize: 11,
    color: uiPalette.muted,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    backgroundColor: withAlpha(colors.palette.black, 0.3),
    padding: 12,
    borderRadius: responsiveBorderRadius.md,
    marginTop: 8,
  },
  fatalHint: {
    fontSize: 14,
    color: uiPalette.lightMuted,
    lineHeight: 20,
  },
  fatalButton: {
    marginTop: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    backgroundColor: colors.palette.info,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  fatalButtonSecondary: {
    marginTop: 0,
    backgroundColor: withAlpha(colors.palette.white, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.3),
  },
  fatalDetailsToggle: {
    alignSelf: 'center',
    paddingVertical: scale(8),
    paddingHorizontal: scale(16),
  },
  fatalDetailsToggleText: {
    color: uiPalette.muted,
    fontSize: fontScale(14),
    textDecorationLine: 'underline',
  },
  fatalButtonDisabled: {
    backgroundColor: '#1e40af',
    opacity: 0.7,
  },
  fatalButtonText: {
    color: uiPalette.white,
    fontWeight: '600',
    fontSize: 16,
  },
});
