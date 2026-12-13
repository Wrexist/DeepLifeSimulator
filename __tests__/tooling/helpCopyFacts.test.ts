/**
 * Swarm 3 TXT-6: the Help screen named street jobs, an age gate and diseases
 * the game does not have. These checks read the Help source against the data
 * it describes, so the next rename fails here instead of in a player's hands.
 */
import fs from 'fs';
import path from 'path';
import { initialGameState } from '@/contexts/game/initialState';
import { DISEASE_DEFINITIONS } from '@/lib/diseases/diseaseDefinitions';

const help = fs.readFileSync(path.resolve(__dirname, '../../components/HelpModal.tsx'), 'utf-8');

describe('Help copy matches the game data', () => {
  it('every street job the Help names exists, with its real requirement', () => {
    const jobs = new Map(initialGameState.streetJobs.map(j => [j.name, j]));
    const named = ['Beg for Money', 'Dumpster Dive', 'Dog Walking', 'Wash Cars', 'Delivery Cycle', 'Food Delivery', 'Street Hustle', 'Network Testing'];
    for (const name of named) {
      expect(help).toContain(name);
      expect(`${name}: ${jobs.has(name) ? 'exists' : 'missing'}`).toBe(`${name}: exists`);
    }
    expect(jobs.get('Delivery Cycle')?.requirements).toContain('bike');
    expect(jobs.get('Food Delivery')?.requirements).toContain('bike');
    expect(help).not.toMatch(/Legal jobs: Delivery, Construction, Retail/);
  });

  it('no career age gate is promised (careers have none)', () => {
    expect(help).not.toMatch(/CEO at age/);
    expect(help).not.toMatch(/available from age 18 with no requirements/);
  });

  it('every disease example the Help gives is a real disease', () => {
    const names = new Set(DISEASE_DEFINITIONS.map(d => d.name));
    const line = help.split('\n').find(l => l.includes('Mild: Small stat penalties')) ?? '';
    const examples = [...line.matchAll(/Examples: ([^.]+)\./g)].flatMap(m => m[1].split(',').map(x => x.trim()));
    expect(examples.length).toBeGreaterThanOrEqual(8);
    for (const ex of examples) expect(`${ex}: ${names.has(ex) ? 'real' : 'invented'}`).toBe(`${ex}: real`);
  });

  it('the phone is not said to unlock its apps outright (they open by chapter)', () => {
    expect(help).not.toMatch(/Buy a phone to unlock mobile apps/);
    expect(help).not.toMatch(/unlocks apps\)/);
  });
});
