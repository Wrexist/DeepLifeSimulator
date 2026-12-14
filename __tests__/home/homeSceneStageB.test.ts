/**
 * Immersive 2 Stage B (IM2 W2, W7, W15) on Home's scene table: owned houses
 * keep all three lights, the three cheapest rentals stop sharing one bake,
 * and the static season strip follows the calendar. Pure.
 */
import fs from 'fs';
import path from 'path';
import { createTestGameState } from '../helpers/createTestGameState';
import {
  HOME_SCENE_PARTS,
  SEASON_WORDS,
  resolveHomeScene,
  rentalSceneId,
  seasonStripId,
  type HomeSceneId,
} from '@/lib/home/homeScene';
import { getCurrentSeason } from '@/lib/events/seasonalEvents';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { RealEstate } from '@/contexts/game/types';

const HOUSES: HomeSceneId[] = ['houseStudio', 'houseCondo', 'houseTownhouse', 'houseSuburban', 'housePenthouse', 'houseMansion'];

describe('W2: owned houses light the job and the bond', () => {
  it.each(HOUSES)('%s maps window, screen and lamp to masks the bake ships', (id) => {
    const parts = HOME_SCENE_PARTS[id];
    expect(parts).toEqual({ window: 'window', screen: 'screen', lamp: 'lamp' });
    const masks = studioNightArt[id].masks as Record<string, unknown>;
    for (const part of Object.values(parts)) expect(masks[part as string]).toBeDefined();
  });

  it('an owned home exposes the same three regions as the rented room', () => {
    const owned = createTestGameState({
      rental: undefined,
      realEstate: [{ id: 'sub-house', name: 'Suburban house', price: 400000, owned: true, currentResidence: true } as RealEstate],
    });
    const scene = resolveHomeScene(owned);
    expect(scene.sceneId).toBe('houseSuburban');
    expect(Object.keys(scene.parts).sort()).toEqual(Object.keys(HOME_SCENE_PARTS.room).sort());
  });
});

describe('W7: distinct rental rooms', () => {
  it('shared room, bedsit and rented studio each get their own bake', () => {
    const ids = ['shared-room', 'bedsit', 'rented-studio'].map(rentalSceneId);
    expect(ids).toEqual(['roomShared', 'roomBedsit', 'room']);
    // Jest maps every image require to one stub, so compare the shipped files.
    const registry = fs.readFileSync(path.join(__dirname, '../../components/stage/studioNightArt.ts'), 'utf8');
    const files = ['room', 'room-shared', 'room-bedsit'].map((f) => {
      expect(registry).toContain(`studio-night/${f}.webp'`);
      return fs.readFileSync(path.join(__dirname, `../../assets/images/studio-night/${f}.webp`)).toString('base64');
    });
    expect(new Set(files).size).toBe(3);
  });

  it.each(['roomShared', 'roomBedsit'] as HomeSceneId[])('%s has the room parts plus the death candle', (id) => {
    expect(HOME_SCENE_PARTS[id]).toEqual(HOME_SCENE_PARTS.room);
    expect(Object.keys(studioNightArt[id].masks).sort()).toEqual(['candle', 'lamp', 'screen', 'window']);
  });
});

describe('W15: season strip', () => {
  it('follows the calendar season for every week of a year, and every strip ships', () => {
    const seen = new Set<string>();
    for (let w = 0; w < 52; w++) {
      const id = seasonStripId(w);
      const season = getCurrentSeason(w).season;
      expect(SEASON_WORDS[id]).toBe(season === 'fall' ? 'autumn' : season);
      expect(studioNightArt[id].base).toBeDefined();
      seen.add(id);
    }
    expect(seen.size).toBe(4);
  });

  it('degrades a missing or bad week to the first week of the year', () => {
    expect(seasonStripId(undefined)).toBe(seasonStripId(0));
    expect(seasonStripId(Number.NaN)).toBe(seasonStripId(0));
  });
});
