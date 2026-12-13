/** HOME-17: the daily reward does not promise "tomorrow" when a claim also needs a played week. */
import { nextClaimLine } from '@/components/DailyRewardPopup';

it('names both conditions of the next claim', () => {
  const line = nextClaimLine(50);
  expect(line).not.toMatch(/Tomorrow/);
  expect(line).toContain('+50 gems');
  expect(line).toContain('after you play a week');
});
