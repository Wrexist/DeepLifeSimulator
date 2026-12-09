/**
 * PLAY-9: small copy/format slips seen in play.
 */
import { formatModalAmount } from '@/components/banking/AmountInputModal';
import { buildNewGameState, deriveSocialIdentity } from '@/src/features/onboarding/gameStateBuilder';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

describe('AmountInputModal amount format', () => {
  it('shows a fractional cash amount with exactly two decimals', () => {
    expect(formatModalAmount(2317.5)).toBe('$2,317.50');
  });

  it('keeps whole dollars whole', () => {
    expect(formatModalAmount(4635)).toBe('$4,635');
  });

  it('keeps BTC precision', () => {
    expect(formatModalAmount(0.00012345, 'btc')).toBe('₿0.00012345');
  });
});

describe('a new life gets its own Pulse handle', () => {
  it('derives the handle from the character name', () => {
    const template = createTestGameState();
    const state = buildNewGameState({
      initialGameState: template,
      stateVersion: template.version ?? 1,
      firstName: 'Sarah',
      lastName: 'Bailey',
      sex: 'female',
      sexuality: 'straight',
      scenario: { id: 'food_courier', start: { age: 20, cash: 500 } },
      selectedPerks: [],
      permanentPerks: [],
      selectedMindset: null,
    });
    expect(state.userProfile.handle).toBe('@sarahbailey');
    expect(state.userProfile.username).toBe('sarahbailey');
    expect(state.userProfile.displayName).toBe('Sarah Bailey');
  });

  it('folds accents and drops punctuation', () => {
    expect(deriveSocialIdentity('Åsa', "O'Brien").handle).toBe('@asaobrien');
  });

  it('keeps the template identity for an empty name', () => {
    expect(deriveSocialIdentity('', '')).toEqual({ handle: '@player', username: 'player', displayName: 'Player' });
  });
});
