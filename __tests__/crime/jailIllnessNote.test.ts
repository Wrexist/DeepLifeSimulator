/**
 * EDGE-4: a terminal illness's countdown pauses in jail and the cure is on the
 * Health tab jail hides. The jail screen says so in one plain line.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { jailIllnessNote } from '@/components/jail/JailScreen';

const disease = (extra: Record<string, unknown>) =>
  ({ id: 'd', name: 'Illness', severity: 'critical', effects: {}, treatmentRequired: true, curable: true, ...extra }) as never;

describe('jail screen illness line', () => {
  it('shows the infirmary line when a disease has a death countdown', () => {
    const state = createTestGameState({ jailWeeks: 20, diseases: [disease({ weeksUntilDeath: 8 })] });
    const note = jailIllnessNote(state);
    expect(note).toBe('The prison infirmary is keeping your illness stable. Treatment is available after release.');
    expect(note).not.toMatch(/—/);
  });

  it('says nothing for a healthy prisoner or an illness with no countdown', () => {
    expect(jailIllnessNote(createTestGameState({ jailWeeks: 20, diseases: [] }))).toBeNull();
    expect(jailIllnessNote(createTestGameState({ jailWeeks: 20, diseases: [disease({})] }))).toBeNull();
  });
});
