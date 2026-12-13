import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { duration } from '@/lib/config/motion';
import { soundManager } from '@/utils/soundManager';
import { cue } from '@/utils/cue';

/** Settings and lifecycle only. Observes committed weeks; never runs a tick. */
export default function GameAudioBridge() {
  const { enabled, week, life } = useGameSelector(s => ({ enabled: s.settings?.soundEnabled !== false, week: s.weeksLived, life: `${s.lineageId}:${s.generationNumber}` }), shallowEqual);
  const previous = useRef({ week, life });
  const reduced = useReducedMotion();
  const landTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const apply = () => soundManager.setEnabled(enabled && AppState.currentState === 'active');
    apply();
    if (enabled) void soundManager.initialize();
    const listener = AppState.addEventListener('change', apply);
    return () => { listener.remove(); soundManager.setEnabled(false); };
  }, [enabled]);
  // The week sound plays when the numbers LAND, not at commit (SYSTEM 3.8
  // step 6): the HUD rings and cash animate over `duration.reveal`, and the
  // land cue (TopStatsBar `announceWeekLanded`) fires its haptic at the same
  // moment with its own sound off, so this stays the one player of `week`.
  // Reduce Motion has nothing to wait for, so it plays at once. A newer week
  // or an unmount cancels a pending play rather than stacking two.
  useEffect(() => {
    const committedNext = life === previous.current.life && week === previous.current.week + 1;
    previous.current = { week, life };
    if (!committedNext) return;
    if (landTimer.current !== null) clearTimeout(landTimer.current);
    // The SOUND half of `weekAdvance`, through the cue map (IM1-03); the
    // haptic half is the HUD's land cue. Its own key, so the two halves never
    // de-dupe each other.
    const play = () => cue('weekAdvance', { hapticsEnabled: false, key: `week-sound:${life}:${week}` });
    if (reduced) {
      landTimer.current = null;
      play();
      return;
    }
    landTimer.current = setTimeout(() => {
      landTimer.current = null;
      play();
    }, duration.reveal);
  }, [week, life, reduced]);
  useEffect(() => () => {
    if (landTimer.current !== null) clearTimeout(landTimer.current);
  }, []);
  return null;
}
