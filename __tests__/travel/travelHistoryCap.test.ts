/**
 * Juror P2-4: the life ribbon calls a trip the FIRST only while the capped
 * travel history provably still reaches it. These pin the numbers it trusts
 * against the two places that cut the history.
 */
import * as fs from 'fs';
import * as path from 'path';
import { TRAVEL_HISTORY_CAP, TRAVEL_HISTORY_COMPLETE_BELOW, travelHistoryIsComplete } from '@/lib/travel/historyCap';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

describe('travel history cap', () => {
  it('TravelActions caps with the shared constant', () => {
    const src = read('contexts/game/actions/TravelActions.ts');
    expect(src).toContain("from '@/lib/travel/historyCap'");
    expect(src).toContain('.slice(-TRAVEL_HISTORY_CAP)');
    expect(src).not.toMatch(/const TRAVEL_HISTORY_CAP\s*=/);
  });

  it('the save prune never cuts below the complete-below length', () => {
    const src = read('utils/saveQueue.ts');
    const prune = /travelHistory: tail\(pruned\.travel\.travelHistory, cap\((\d+)\)\)/.exec(src);
    expect(prune).not.toBeNull();
    expect(Number(prune![1])).toBe(TRAVEL_HISTORY_CAP);
    // cap(n) = max(20, floor(n * k)) with k = 0.5 on the aggressive pass.
    expect(src).toMatch(/const k = aggressive \? 0\.5 : 1;/);
    expect(src).toMatch(/const cap = \(n: number\) => Math\.max\(20, Math\.floor\(n \* k\)\);/);
    expect(Math.max(20, Math.floor(TRAVEL_HISTORY_CAP * 0.5))).toBe(TRAVEL_HISTORY_COMPLETE_BELOW);
  });

  it('only a history shorter than any cut is complete', () => {
    expect(travelHistoryIsComplete(0)).toBe(true);
    expect(travelHistoryIsComplete(TRAVEL_HISTORY_COMPLETE_BELOW - 1)).toBe(true);
    expect(travelHistoryIsComplete(TRAVEL_HISTORY_COMPLETE_BELOW)).toBe(false);
    expect(travelHistoryIsComplete(TRAVEL_HISTORY_CAP)).toBe(false);
  });
});
