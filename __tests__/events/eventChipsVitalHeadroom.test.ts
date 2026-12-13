/**
 * HOME-13 (swarm 3 U1-1): event choice chips promised gains a full vital cannot
 * take. "Health +20" at 95 health delivers 5, because the stat clamps at 100.
 * The chip now shows the headroom, and "(at max)" when there is none. The
 * resolver preview (`previewEventStatDelta`) is unchanged on purpose.
 */
import { eventChoiceChips } from '@/lib/events/eventStage';
import { previewEventStatDelta } from '@/lib/events/statEffects';
import type { EventChoice } from '@/lib/events/engine';

const choice = (stats: Record<string, number>): EventChoice => ({ id: 'c', text: 'c', effects: { stats } });
const chipText = (stats: Record<string, number>, current: Record<string, number>, key: string) =>
  eventChoiceChips(choice(stats), { netWorth: 0, stats: current }).find((c) => c.key === `stat-${key}`)?.text;

describe('event chips cap vital gains to the headroom', () => {
  it('health +20 at 95 shows +5 (failed before: +20)', () => {
    expect(chipText({ health: 20 }, { health: 95 }, 'health')).toBe('Health +5');
  });

  it('energy +10 at 100 shows +0 (at max)', () => {
    expect(chipText({ energy: 10 }, { energy: 100 }, 'energy')).toBe('Energy +0 (at max)');
  });

  it('happiness at 100 shows +0 (at max)', () => {
    expect(chipText({ happiness: 15 }, { happiness: 100 }, 'happiness')).toBe('Happiness +0 (at max)');
  });

  it('a gain inside the headroom is unchanged, and losses are never capped', () => {
    expect(chipText({ health: 10 }, { health: 50 }, 'health')).toBe('Health +10');
    expect(chipText({ health: -10 }, { health: 100 }, 'health')).toBe('Health -10');
  });

  it('without a current value the chip shows the authored gain', () => {
    expect(eventChoiceChips(choice({ health: 20 }), { netWorth: 0 }).find((c) => c.key === 'stat-health')?.text).toBe('Health +20');
  });

  it('previewEventStatDelta still reports the un-clamped delta', () => {
    expect(previewEventStatDelta('health', 95, 20)).toBe(20);
  });
});
