import { useEffect, useRef } from 'react';
import { useGameSelector, useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import { smartNotificationSystem, NotificationContext, resolveNotificationPrefs } from '@/utils/smartNotifications';
import { lifeMilestoneFoldsBanner } from '@/lib/moments/lifeMilestones';
import { lifeKeyOf } from '@/lib/moments/sessionMoments';

/**
 * Auto-surfaces the single most urgent SmartNotification after each week
 * advance. The smart-notification system (milestones, warnings, tips with
 * conditions + cooldowns) was previously reachable ONLY via the Bell on the
 * Progression tab, so its authored moments were almost never seen.
 *
 * Noise discipline: only `critical` and `high` priority fire automatically
 * (health collapsing, broke, death warnings) - at most ONE per week, delayed
 * past the week-advance animations. Tips/milestones stay in the manual center.
 * Renders nothing; display goes through the system's own non-blocking toast.
 */
function getTimeOfDay(): NotificationContext['timeOfDay'] {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 21) return 'evening';
  return 'night';
}
function getSeason(): NotificationContext['season'] {
  const m = new Date().getMonth();
  if (m <= 1 || m === 11) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

const PRIORITY_RANK: Record<string, number> = { critical: 3, high: 2, medium: 1, low: 0 };

export default function SmartNotificationTicker() {
  // Subscribes to ONE number. This is mounted for the whole session in the tab
  // layout, and it used to take the full state through `useGame()` purely to
  // keep a ref fresh - so it re-rendered on every mutation of anything. The
  // timer reads the live state through the getter instead (CLAUDE.md 4.1,
  // the AdRewardOrb pattern).
  const weeksLived = useGameSelector((s) => s?.weeksLived ?? 0);
  const getGameState = useGameStateGetter();
  const setGameState = useSetGameState();
  const prevWeekRef = useRef<number | null>(null);

  useEffect(() => {
    // First mount: just record the baseline, don't fire on load/restore.
    if (prevWeekRef.current === null) {
      prevWeekRef.current = weeksLived;
      return;
    }
    if (weeksLived <= prevWeekRef.current) {
      prevWeekRef.current = weeksLived;
      return;
    }
    prevWeekRef.current = weeksLived;

    // Let the week-result sheet / recap animations land first.
    const timer = setTimeout(() => {
      const gs = getGameState();
      if (!gs || gs.showDeathPopup) return;
      try {
        const context: NotificationContext = {
          gameState: gs,
          timeOfDay: getTimeOfDay(),
          dayOfWeek: new Date().getDay(),
          season: getSeason(),
          recentActions: [],
          // The player's own toggles from the panel (CMP-4). They used to be
          // hard-coded all-on here, so switching a category off did nothing.
          userPreferences: resolveNotificationPrefs(gs.settings),
        };
        /**
         * PLAYER REPORT (BBQ, 2026-08-31): "There are too many frequent pop ups
         * of events that have already happened. They pop up every time the game
         * is refreshed."
         *
         * The `showOnce` record lived in a Map on a module singleton, so it died
         * with the JS runtime while every milestone's condition (`hasSpouse`,
         * `hasChildren`, `minMoney`) stayed true in the save - and the backlog
         * re-armed on every launch. It is persisted now (STATE_VERSION 50), and
         * this is the one place that writes it.
         *
         * `resolveShownIds` also seeds a pre-v50 save from the milestones it has
         * demonstrably already passed, so persisting the resolved set here is
         * what stops the backlog firing that first time.
         */
        const shownBefore = smartNotificationSystem.resolveShownIds(context);
        const eligible = smartNotificationSystem
          .evaluateNotifications(context)
          .filter((n) => n.priority === 'critical' || n.priority === 'high')
          .sort((a, b) => (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0));
        const fired = eligible[0];
        // IM3-01: the first-million sheet stands in for the ticker's
        // Millionaire banner when both land on the same week. It is still
        // recorded as shown below, so it never fires later either.
        const foldedIntoSheet = !!fired && lifeMilestoneFoldsBanner(lifeKeyOf(gs), gs.weeksLived ?? -1, fired.id);
        if (fired && !foldedIntoSheet) {
          // showNotification records the cooldown so the same warning doesn't
          // re-fire every single week.
          smartNotificationSystem.showNotification(fired, context);
        }
        // Persist the record even when nothing fired: that write is the seed, and
        // without it a legacy save re-derives (and re-suppresses) it every week
        // while never actually gaining a record of its own.
        const nextIds = fired?.showOnce ? [...shownBefore, fired.id] : shownBefore;
        setGameState((prev) => {
          // Idempotent under a double-invoked updater: re-checked against `prev`
          // and deduped, so a repeated run cannot grow the list.
          const merged = Array.from(new Set([...(prev.shownNotificationIds ?? []), ...nextIds]));
          if (merged.length === (prev.shownNotificationIds?.length ?? -1)) return prev;
          return { ...prev, shownNotificationIds: merged };
        });
      } catch {
        // Never let notification evaluation break the week loop.
      }
    }, 1600);
    return () => clearTimeout(timer);
  }, [weeksLived, setGameState, getGameState]);

  return null;
}
