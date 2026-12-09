/**
 * PLAY-7: a save whose character had died was labelled "Playable" on the
 * Save Slots screen, and Continue opened the death screen.
 */
import { extractSaveSlotMeta, saveSlotStatusText } from '@/utils/saveSlotMeta';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

function deadSave() {
  const s = createTestGameState();
  return {
    ...s,
    userProfile: { ...s.userProfile, firstName: 'Jason', lastName: 'Brooks' },
    date: { ...s.date, age: 18 },
    showDeathPopup: true,
  };
}

describe('dead save slot', () => {
  it('the summary records that the life has ended', () => {
    expect(extractSaveSlotMeta(deadSave())?.isDead).toBe(true);
    const alive = { ...deadSave(), showDeathPopup: false };
    expect(extractSaveSlotMeta(alive)?.isDead).toBeUndefined();
  });

  it('the status chip is not "Playable" for a dead save', () => {
    const meta = extractSaveSlotMeta(deadSave());
    const status = saveSlotStatusText({ hasData: true, isDead: meta?.isDead, age: meta?.age });
    expect(status).not.toBe('Playable');
    expect(status).toBe('Died at 18');
  });

  it('a living save is still Playable, and empty / unreadable slots keep their labels', () => {
    expect(saveSlotStatusText({ hasData: true })).toBe('Playable');
    expect(saveSlotStatusText({ hasData: false })).toBe('Empty');
    expect(saveSlotStatusText({ hasData: false, error: true })).toBe('Recovery Needed');
  });
});
