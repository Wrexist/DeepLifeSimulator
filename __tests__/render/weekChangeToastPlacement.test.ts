/**
 * HOME-5: the week toast must not sit under the docked Decisions pill.
 * A11Y-8: the spoken summary signs the vitals like it signs the cash.
 */
import { weekChangeLabel, weekToastBottom } from '@/components/feedback/WeekChangeToast';
import { eventPillPlacement, EVENT_PILL_MIN_HEIGHT } from '@/utils/scaling';

describe('weekToastBottom', () => {
  for (const inset of [0, 34]) {
    it(`clears the pill's top edge with a ${inset} pt bottom inset`, () => {
      const pillTop = eventPillPlacement(inset).bottom + EVENT_PILL_MIN_HEIGHT;
      expect(weekToastBottom(inset, true)).toBeGreaterThanOrEqual(pillTop);
    });
  }
  it('keeps its old place when no pill is showing', () => {
    expect(weekToastBottom(34, false)).toBeLessThan(weekToastBottom(34, true));
  });
});

describe('weekChangeLabel', () => {
  it('speaks vital changes with a sign, not as levels', () => {
    const label = weekChangeLabel({ money: 420, health: 3, happiness: 2, energy: -10 });
    expect(label).toContain('Cash +$420');
    expect(label).toContain('Health +3');
    expect(label).toContain('happiness +2');
    expect(label).toContain('energy -10');
    expect(weekChangeLabel({ money: 0, health: 0, happiness: 0.2, energy: 0 })).toContain('Health 0, happiness 0, energy 0');
  });
});
