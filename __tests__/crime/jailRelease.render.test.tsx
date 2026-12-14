/**
 * IM3-06: arrest and release are announced by ONE app-level watcher
 * (`components/jail/JailWatcher`), so an arrest from anywhere (a street job,
 * the dark web, an event in the tick) shows the solemn moment before the jail
 * view, and any release the quiet one. Exactly once each; never on load, a
 * rewind, a jump of weeks or a new life. The Work tab no longer runs its own
 * watcher, and keeps the jail view behind the arrest sheet.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import Work from '@/app/(tabs)/work';
import JailScreen from '@/components/jail/JailScreen';
import JailWatcher from '@/components/jail/JailWatcher';
import { ArrestMoment, ReleaseMoment } from '@/components/jail/JailMoments';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import MomentSheet from '@/components/stage/MomentSheet';
import { HANDOFF_SETTLE_MS, INTERRUPTION_PRIORITY, useInterruptionSlot } from '@/contexts/InterruptionContext';
import type { GameState } from '@/contexts/game/types';
import {
  jailLifeKey,
  isArrestSheetOpen,
  jailTransition,
  noteArrestCause,
  noteBailPosted,
  resetJailMoments,
  takeArrestCause,
  type JailSnapshot,
} from '@/lib/moments/jailMoments';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

let setState: ReturnType<typeof useSetGameState>;
function Seed({ children, jailWeeks = 0 }: { children: React.ReactNode; jailWeeks?: number }) {
  setState = useSetGameState();
  useEffect(() => {
    setState((s: GameState) => ({ ...s, jailWeeks, weeksLived: 300, lineageId: 'life-a', generationNumber: 1, lifeStartWeek: 0 }));
  }, [jailWeeks]);
  return <>{children}</>;
}

type View = ReturnType<typeof renderWithProviders>;
const arrestSheets = (v: View) => v.renderer.root.findAllByType(ArrestMoment);
const releaseSheets = (v: View) => v.renderer.root.findAllByType(ReleaseMoment);

beforeEach(() => resetJailMoments());

describe('jailTransition', () => {
  const s = (weeksLived: number, jailWeeks: number, lifeKey = 'a:1:0'): JailSnapshot => ({ lifeKey, weeksLived, jailWeeks });
  it('arrest is 0 -> >0, release >0 -> 0, in the same week or one landed week', () => {
    expect(jailTransition(s(10, 0), s(10, 3))).toBe('arrest');
    expect(jailTransition(s(10, 0), s(11, 3))).toBe('arrest');
    expect(jailTransition(s(10, 2), s(10, 0))).toBe('release');
    expect(jailTransition(s(10, 1), s(11, 0))).toBe('release');
    expect(jailTransition(s(10, 3), s(11, 2))).toBeNull();
  });
  it('a new life, a rewind or a jump of weeks is not a transition', () => {
    expect(jailTransition(s(10, 0), s(10, 3, 'b:1:0'))).toBeNull();
    expect(jailTransition(s(10, 2), s(10, 0, 'b:1:0'))).toBeNull();
    expect(jailTransition(s(10, 0), s(9, 3))).toBeNull();
    expect(jailTransition(s(10, 0), s(40, 3))).toBeNull();
  });
  it('notes are read once, and only for their life and week', () => {
    noteArrestCause('a:1:0', 10, { jobId: 'car_theft' });
    expect(takeArrestCause('a:1:0', 11)).toBeNull();
    noteArrestCause('a:1:0', 10, { jobId: 'car_theft' });
    expect(takeArrestCause('a:1:0', 10)).toEqual({ jobId: 'car_theft' });
    expect(takeArrestCause('a:1:0', 10)).toBeNull();
  });
});

describe('JailWatcher', () => {
  it('an arrest from anywhere (no street job note) shows the solemn moment once', () => {
    const view = renderWithProviders(<Seed><JailWatcher /></Seed>);
    act(() => {});
    expect(arrestSheets(view)).toHaveLength(0);
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 4 })); });
    const a = arrestSheets(view);
    expect(a).toHaveLength(1);
    expect(a[0].props.visible).toBe(true);
    expect(a[0].props.weeks).toBe(4);
    expect(a[0].props.jobId).toBeUndefined();
    expect(a[0].props.bailCost).toBeGreaterThan(0);
    // Serving a week is not a second arrest.
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 3, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    act(() => { a[0].props.onContinue(); });
    expect(arrestSheets(view)[0].props.visible).toBe(false);
    view.unmount();
  });

  it('a street job arrest carries the job the Work tab noted', () => {
    const view = renderWithProviders(<Seed><JailWatcher /></Seed>);
    act(() => {});
    act(() => {
      noteArrestCause(jailLifeKey({ lineageId: 'life-a', generationNumber: 1, lifeStartWeek: 0 }), 300, { jobId: 'car_theft', jobName: 'Car theft' });
      setState((s: GameState) => ({ ...s, jailWeeks: 2 }));
    });
    const a = arrestSheets(view)[0];
    expect(a.props.jobId).toBe('car_theft');
    expect(a.props.jobName).toBe('Car theft');
    view.unmount();
  });

  it('a loaded save already in jail is not an arrest', () => {
    const view = renderWithProviders(<Seed jailWeeks={3}><JailWatcher /></Seed>);
    act(() => {});
    expect(arrestSheets(view)).toHaveLength(0);
    view.unmount();
  });

  it('time served opens the Released moment (served)', () => {
    const view = renderWithProviders(<Seed jailWeeks={1}><JailWatcher /></Seed>);
    act(() => {});
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    const r = releaseSheets(view);
    expect(r).toHaveLength(1);
    expect(r[0].props.visible).toBe(true);
    expect(r[0].props.via).toBe('served');
    view.unmount();
  });

  it('bail noted this week reads as bail', () => {
    const view = renderWithProviders(<Seed jailWeeks={3}><JailWatcher /></Seed>);
    act(() => {});
    act(() => {
      noteBailPosted(jailLifeKey({ lineageId: 'life-a', generationNumber: 1, lifeStartWeek: 0 }), 300, 1_500);
      setState((s: GameState) => ({ ...s, jailWeeks: 0 }));
    });
    const r = releaseSheets(view)[0];
    expect(r.props.via).toBe('bail');
    expect(r.props.bailPaid).toBe(1_500);
    view.unmount();
  });

  it('a new life that starts at zero is not a release', () => {
    const view = renderWithProviders(<Seed jailWeeks={2}><JailWatcher /></Seed>);
    act(() => {});
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, lineageId: 'life-b' })); });
    expect(releaseSheets(view)).toHaveLength(0);
    view.unmount();
  });
});

describe('Work tab', () => {
  it('runs no watcher of its own, and keeps the jail view behind the arrest sheet', () => {
    const view = renderWithProviders(<Seed><Work /><JailWatcher /></Seed>);
    act(() => {});
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 2 })); });
    // One arrest sheet in the tree: the watcher's.
    expect(arrestSheets(view)).toHaveLength(1);
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(0);
    act(() => { arrestSheets(view)[0].props.onContinue(); });
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(1);
    // Release: one sheet, the watcher's.
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    expect(releaseSheets(view)).toHaveLength(1);
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(0);
    view.unmount();
  });
});

/** Stands in for the week's event Modal, already holding the slot. */
let setEventUp: (up: boolean) => void = () => {};
function EventModal() {
  const [up, setUp] = React.useState(true);
  setEventUp = setUp;
  useInterruptionSlot('event:inbox', INTERRUPTION_PRIORITY.LIFE_MOMENT, up, { countsTowardBudget: false });
  return null;
}
const arrestShown = (v: View) =>
  v.renderer.root.findAllByType(ArrestMoment).flatMap((a) => a.findAllByType(MomentSheet)).some((m) => m.props.shown === true);
const tick = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

describe('P2-2: a tick arrest waits its turn, and the jail view never hides behind nothing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a tick arrest waits for the event Modal; Work shows the jail view meanwhile', () => {
    const view = renderWithProviders(<Seed><EventModal /><Work /><JailWatcher /></Seed>);
    tick(HANDOFF_SETTLE_MS + 50);
    // The week lands into a cell (step +1, the police encounter in the tick).
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 3, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    tick(HANDOFF_SETTLE_MS + 50);
    expect(arrestSheets(view)[0].props.fromTick).toBe(true);
    expect(arrestSheets(view)[0].props.visible).toBe(true);
    // Not granted: no sheet on screen, no flag, and JailScreen (with bail) is reachable.
    expect(arrestShown(view)).toBe(false);
    expect(isArrestSheetOpen()).toBe(false);
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(1);
    // The event closes: the arrest takes the slot after the handoff gap.
    act(() => setEventUp(false));
    tick(HANDOFF_SETTLE_MS + 50);
    expect(arrestShown(view)).toBe(true);
    expect(isArrestSheetOpen()).toBe(true);
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(0);
    act(() => { arrestSheets(view)[0].props.onContinue(); });
    expect(isArrestSheetOpen()).toBe(false);
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(1);
    view.unmount();
  });

  it('a player arrest (same week, a street job) shows at once, even with a claim up', () => {
    const view = renderWithProviders(<Seed><EventModal /><JailWatcher /></Seed>);
    tick(HANDOFF_SETTLE_MS + 50);
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 2 })); });
    expect(arrestSheets(view)[0].props.fromTick).toBe(false);
    expect(arrestShown(view)).toBe(true);
    expect(isArrestSheetOpen()).toBe(true);
    view.unmount();
    expect(isArrestSheetOpen()).toBe(false);
  });

  it('a tick arrest dropped before it was granted (released first) leaves no flag behind', () => {
    const view = renderWithProviders(<Seed><EventModal /><Work /><JailWatcher /></Seed>);
    tick(HANDOFF_SETTLE_MS + 50);
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 1, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    tick(HANDOFF_SETTLE_MS + 50);
    expect(isArrestSheetOpen()).toBe(false);
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    act(() => setEventUp(false));
    tick(HANDOFF_SETTLE_MS * 3);
    expect(arrestShown(view)).toBe(false);
    expect(isArrestSheetOpen()).toBe(false);
    view.unmount();
  });
});

describe('app/_layout mount', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs') as typeof import('fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('path') as typeof import('path');
  const src = fs.readFileSync(path.join(__dirname, '../../app/_layout.tsx'), 'utf8');
  it('mounts the watcher inside the moments\' one Suspense boundary, not a new sibling', () => {
    const open = src.lastIndexOf('<Suspense', src.indexOf('<LifeMilestones'));
    const close = src.indexOf('</Suspense>', src.indexOf('<LifeMilestones'));
    const block = src.slice(open, close);
    expect(block).toContain('<BirthMilestone');
    expect(block).toContain('<JailWatcher />');
    expect(src.match(/<JailWatcher \/>/g)).toHaveLength(1);
  });
});
