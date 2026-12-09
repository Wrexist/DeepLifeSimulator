/**
 * VIS-2: the obituary card, its share text and the ribbon record read
 * `userProfile.name` - the handle, 'Player' on every new life - instead of the
 * character's name. They now share `characterName` with DeathPopup.
 */
import { generateObituary } from '@/lib/legacy/obituaryGenerator';
import { addRibbonToCollection, RIBBONS } from '@/lib/legacy/ribbonSystem';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

function sarah() {
  const s = createTestGameState();
  return {
    ...s,
    userProfile: { ...s.userProfile, firstName: 'Sarah', lastName: 'Bailey', name: 'Player' },
  };
}

describe('obituary name', () => {
  it('names the character, not the handle', () => {
    const obit = generateObituary(sarah());
    expect(obit.card.name).toBe('Sarah Bailey');
    expect(obit.headline).toContain('Sarah Bailey');
    expect(obit.shareText).toContain('RIP Sarah Bailey');
    expect(obit.shareText).not.toContain('Player');
  });

  it('falls back to the handle on a save with no first or last name', () => {
    const s = createTestGameState();
    const state = { ...s, userProfile: { ...s.userProfile, firstName: '', lastName: '', name: 'Legacy' } };
    expect(generateObituary(state).card.name).toBe('Legacy');
  });
});

describe('ribbon record name', () => {
  it('records the character name on the earned ribbon', () => {
    const out = addRibbonToCollection(undefined, RIBBONS[0], sarah());
    expect(out.earned[0].lifeName).toBe('Sarah Bailey');
  });
});
