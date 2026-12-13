/**
 * Swarm 3 F2-4. The art catalogue mirrors `achievementsData.ts`; the dating
 * targets were lowered in code and the catalogue kept the old numbers. This
 * pins the five dating rows to the code's own description and goal.
 */
import fs from 'fs';
import path from 'path';
import { achievements } from '@/src/features/onboarding/achievementsData';

const catalogue = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'art', 'achievement-illustrations-v2', 'catalogue.json'), 'utf8'),
) as { achievements: { id: string; description: string }[] };

const DATING: Record<string, number> = {
  spark_serial_swiper: 20,
  social_dating_casanova: 12,
  spark_heartbreaker: 15,
  relationship_serial_dater: 20,
  spark_celebrity_dater: 22,
};

describe('achievement art catalogue: dating targets (F2-4)', () => {
  it.each(Object.entries(DATING))('%s states the goal the code checks (%d)', (id, goal) => {
    const code = achievements.find((a) => a.id === id);
    const row = catalogue.achievements.find((a) => a.id === id);
    expect(code).toBeDefined();
    expect(row).toBeDefined();
    const spec = code!.progressSpec as { goal?: number } | undefined;
    expect(spec?.goal).toBe(goal);
    expect(row!.description).toBe(code!.description);
    expect(row!.description).toContain(String(goal));
  });
});
