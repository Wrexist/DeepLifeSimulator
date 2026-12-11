/**
 * The Next Week reaction's signal (immersive Stage 5, SYSTEM 3.8).
 *
 * The HUD's Next Week button computes ONE reaction from the committed state
 * before and after the tick (`weekReaction`, `lib/home/weekReaction.ts`) and
 * emits it here. The Home stage listens and pulses the one glow region that
 * reaction names. Presentation only: nothing here reads or writes game state.
 *
 * A module store, not React context, because the producer (the HUD) and the
 * consumer (Home) live under different providers, and a pulse is a moment,
 * not state: a late subscriber must NOT replay an old pulse. `useWeekPulse`
 * therefore starts at the current sequence and only reacts to later ones.
 *
 * It also carries whether the Home stage is on screen, so the week toast can
 * stay quiet on Home (the stage and the recap row already say it).
 */
import { useEffect, useState } from 'react';

/** The glow regions a home scene can light (they map to systems, S1 H-target). */
export type WeekGlowRegion = 'screen' | 'window' | 'lamp';

export interface WeekReaction {
  /** The one region to pulse, or null for a quiet week. */
  region: WeekGlowRegion | null;
  /** 'cold' only when the week opened arrears: the window goes dark and cold. */
  tone: 'warm' | 'cold';
}

export interface WeekPulse {
  reaction: WeekReaction;
  /** Strictly increasing; a new pulse is a new number. */
  seq: number;
}

type Listener = (pulse: WeekPulse) => void;

let seq = 0;
const listeners = new Set<Listener>();
let homeStageVisible = false;

/** Fire one pulse. Listener errors are contained: a pulse is decoration. */
export function emitWeekPulse(reaction: WeekReaction): WeekPulse {
  seq += 1;
  const pulse: WeekPulse = { reaction, seq };
  for (const listener of Array.from(listeners)) {
    try {
      listener(pulse);
    } catch {
      // A broken listener must never break the week flow.
    }
  }
  return pulse;
}

export function subscribeWeekPulse(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The latest pulse fired AFTER mount, or null. Never replays a pulse that
 * fired before the component mounted.
 */
export function useWeekPulse(): WeekPulse | null {
  const [pulse, setPulse] = useState<WeekPulse | null>(null);
  useEffect(() => subscribeWeekPulse(setPulse), []);
  return pulse;
}

const visibilityListeners = new Set<(visible: boolean) => void>();

/**
 * HomeStage sets this while it is on screen (its one owner); the week toast
 * reads it and the tab layout hides the floating decisions pill on Home,
 * where the "Decisions" row in the feed opens the inbox instead.
 */
export function setHomeStageVisible(visible: boolean): void {
  if (homeStageVisible === visible) return;
  homeStageVisible = visible;
  for (const listener of Array.from(visibilityListeners)) {
    try {
      listener(visible);
    } catch {
      // Decoration only.
    }
  }
}

export function useHomeStageVisible(): boolean {
  const [visible, setVisible] = useState(homeStageVisible);
  useEffect(() => {
    setVisible(homeStageVisible);
    visibilityListeners.add(setVisible);
    return () => {
      visibilityListeners.delete(setVisible);
    };
  }, []);
  return visible;
}

type InboxListener = () => void;
const inboxListeners = new Set<InboxListener>();

/**
 * Ask the tab layout to open the weekly-event inbox (it owns that state and
 * the interruption slot). Used by Home's "Decisions" row. Returns false when
 * nothing is listening, so a caller can fall back.
 */
export function requestOpenEventInbox(): boolean {
  if (inboxListeners.size === 0) return false;
  for (const listener of Array.from(inboxListeners)) {
    try {
      listener();
    } catch {
      // The layout's own handler logs; a request must not throw into a tap.
    }
  }
  return true;
}

export function subscribeEventInboxRequests(listener: InboxListener): () => void {
  inboxListeners.add(listener);
  return () => {
    inboxListeners.delete(listener);
  };
}

export function isHomeStageVisible(): boolean {
  return homeStageVisible;
}

/** Test seam. */
export function __resetWeekPulseForTests(): void {
  seq = 0;
  listeners.clear();
  visibilityListeners.clear();
  inboxListeners.clear();
  homeStageVisible = false;
}
