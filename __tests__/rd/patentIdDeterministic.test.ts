/**
 * The patent id was `patent_<tech>_<week>_<Date.now()>`: a wall-clock read
 * written into saved state. It is a function of game state now, like the
 * research id, and stays unique within a company.
 */
import { createPatent } from '@/lib/rd/patents';

describe('createPatent id', () => {
  let now: jest.SpyInstance | undefined;
  afterEach(() => now?.mockRestore());

  it('never reads the clock and is the same for the same filing', () => {
    now = jest.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('clock read');
    });
    const a = createPatent('ml_models', 'ML Models', 812, 'advanced');
    const b = createPatent('ml_models', 'ML Models', 812, 'advanced');
    expect(a.id).toBe('patent_ml_models_812');
    expect(b).toEqual(a);
  });

  it('a refiled patent (a later week) and another technology get different ids', () => {
    const first = createPatent('ml_models', 'ML Models', 812, 'basic');
    const refiled = createPatent('ml_models', 'ML Models', 812 + first.totalDuration, 'basic');
    const other = createPatent('quantum_computing', 'QC', 812, 'basic');
    expect(new Set([first.id, refiled.id, other.id]).size).toBe(3);
  });
});
