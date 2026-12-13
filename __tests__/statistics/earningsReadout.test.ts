/**
 * Acceptance §4: Statistics printed "Weekly earnings $0/wk" for an employed
 * life because the earnings history was empty and its average defaulted to 0.
 * An empty history is shown as missing data, never as a zero.
 */
import { earningsReadout } from '@/components/computer/StatisticsApp';
import { trendOf } from '@/lib/statistics/trends';

describe('Statistics: Weekly earnings readout', () => {
  it('with no paid weeks sampled: a dash and the reason, no $0 anywhere', () => {
    const r = earningsReadout(trendOf([]));
    expect(r.current).toBe('-');
    expect(r.note).toBe('No paid weeks yet');
    expect(JSON.stringify(r)).not.toMatch(/\$0/);
  });

  it('with history: the recent average per week and a real sample size', () => {
    const r = earningsReadout(trendOf([3750, 3750, 3750, 3750]));
    expect(r.current).toBe('$3,750/wk');
    expect(r.note).toBeUndefined();
    expect(r.footer.find((f) => f.label === 'Sample')?.value).toBe('4 wk');
  });

  it('a sampled week that really earned nothing still reads $0 (that is data)', () => {
    expect(earningsReadout(trendOf([0, 0])).current).toBe('$0/wk');
  });
});
