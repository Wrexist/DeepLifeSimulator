/**
 * IM3-04: what the purchase moment says for a Market possession. Every art key
 * is pinned against the shipped studio-night table (no new art this stage),
 * and the copy names what the phone and computer open from the unlock line.
 */
import { ACQUIRE_DEFAULT_ART, ACQUIRE_FALLBACK_ART, acquireArtFor, acquireCopy } from '@/lib/market/acquireMoment';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { initialGameState } from '@/contexts/game/initialState';

describe('acquireArtFor', () => {
  it('every catalogue item resolves to a shipped bake', () => {
    for (const item of initialGameState.items) {
      expect(studioNightArt[acquireArtFor(item.id)]).toBeDefined();
    }
    expect(studioNightArt[ACQUIRE_DEFAULT_ART]).toBeDefined();
    for (const key of Object.values(ACQUIRE_FALLBACK_ART)) expect(studioNightArt[key]).toBeDefined();
  });

  it('baked possessions keep their own object; the passport is the suitcase; the rest a box', () => {
    expect(acquireArtFor('computer')).toBe('laptop');
    expect(acquireArtFor('smartphone')).toBe('phone');
    expect(acquireArtFor('gym_membership')).toBe('card');
    expect(acquireArtFor('passport')).toBe('suitcase');
    expect(acquireArtFor('bike')).toBe('giftBox');
    expect(acquireArtFor('mystery')).toBe('giftBox');
  });
});

describe('acquireCopy', () => {
  it('the computer moment names what it opens, from the apps line', () => {
    const c = acquireCopy('computer', 'Computer', { appsLine: 'This opens Real Estate now.' });
    expect(c).toEqual({ kicker: 'New computer', title: 'Your computer is set up', accentLine: 'This opens Real Estate now.' });
  });

  it('plain copy: sentence case, no exclamation, no em dash', () => {
    for (const item of initialGameState.items) {
      const c = acquireCopy(item.id, item.name, { appsLine: 'x', description: item.description });
      for (const line of [c.kicker, c.title, c.accentLine ?? '']) {
        expect(line).not.toMatch(/[!—]/);
      }
      expect(c.kicker.charAt(0)).toBe('N');
      expect(c.kicker.slice(1)).toBe(c.kicker.slice(1).toLowerCase());
    }
  });

  it('falls back to the item description', () => {
    expect(acquireCopy('guitar', 'Guitar', { description: 'Plays music.' })).toEqual({
      kicker: 'New guitar',
      title: 'The guitar is yours',
      accentLine: 'Plays music.',
    });
  });
});
