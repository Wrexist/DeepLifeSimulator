/**
 * Stage 6 (S2 L1) - the Health segment's presentation rules, as pure functions.
 */
import { accent } from '@/lib/config/theme';
import { initialGameState } from '@/contexts/game/initialState';
import type { Disease } from '@/contexts/game/types';
import {
  MONITOR_HUE,
  activityGroup,
  bestTreatmentId,
  diseaseWeeksLine,
  groupActivities,
  isConfirmWorthy,
  monitorBand,
  signedEffect,
} from '@/lib/health/healthPresentation';

describe('heart monitor band (60 / 30)', () => {
  it.each([
    [100, 'good'], [60, 'good'], [59.9, 'warning'], [30, 'warning'], [29.9, 'critical'], [0, 'critical'],
  ] as const)('health %p -> %s', (h, band) => {
    expect(monitorBand(h)).toBe(band);
  });

  it('a missing value is not a crisis', () => {
    expect(monitorBand(undefined)).toBe('good');
    expect(monitorBand(Number.NaN)).toBe('good');
  });

  it('each band lights the monitor in its own semantic token', () => {
    expect(MONITOR_HUE.good).toBe(accent.success);
    expect(MONITOR_HUE.warning).toBe(accent.warning);
    expect(MONITOR_HUE.critical).toBe(accent.danger);
  });
});

describe('activity groups: Free · Paid · Medical', () => {
  const catalogue = initialGameState.healthActivities ?? [];

  it('medical is the catalogue medical list, whatever the price', () => {
    for (const id of ['doctor', 'hospital', 'experimental', 'flu_shot', 'pneumonia_vaccine']) {
      expect(activityGroup(id, 0)).toBe('medical');
      expect(activityGroup(id, 500)).toBe('medical');
    }
  });

  it('the rest split on the CHARGED price', () => {
    expect(activityGroup('walk', 0)).toBe('free');
    expect(activityGroup('yoga', 100)).toBe('paid');
    // A policy that made yoga free would move it, because the charged price moved.
    expect(activityGroup('yoga', 0)).toBe('free');
  });

  it('groups the real catalogue in order and drops empty groups', () => {
    const groups = groupActivities(catalogue, (a) => a.price);
    expect(groups.map((g) => g.group)).toEqual(['free', 'paid', 'medical']);
    expect(groups[0].items.map((a) => a.id)).toEqual(['walk', 'meditation']);
    expect(groups[2].items.map((a) => a.id)).toEqual(
      expect.arrayContaining(['doctor', 'hospital', 'experimental', 'flu_shot', 'pneumonia_vaccine']),
    );
    expect(groupActivities(catalogue.filter((a) => a.price === 0), (a) => a.price).map((g) => g.group)).toEqual(['free']);
  });

  it('a paid row is confirm-worthy only above 5% of cash', () => {
    expect(isConfirmWorthy(0, 0)).toBe(false);
    expect(isConfirmWorthy(100, 10_000)).toBe(false);
    expect(isConfirmWorthy(500, 10_000)).toBe(false);
    expect(isConfirmWorthy(501, 10_000)).toBe(true);
    expect(isConfirmWorthy(50, 0)).toBe(true);
  });
});

describe('the lead card treatment', () => {
  const flu: Disease = { id: 'flu', name: 'Flu', severity: 'serious', effects: {}, curable: true, treatmentRequired: true };
  const heart: Disease = { id: 'heart', name: 'Heart Disease', severity: 'critical', effects: {}, curable: true };
  const permanent: Disease = { id: 'p', name: 'Permanent', severity: 'mild', effects: {}, curable: false };
  const all = () => true;
  const none = () => false;

  it('critical curable -> experimental', () => {
    expect(bestTreatmentId([flu, heart], all, [])).toBe('experimental');
  });
  it('non-critical -> hospital, the doctor when the hospital is out of reach', () => {
    expect(bestTreatmentId([flu], all, [])).toBe('hospital');
    expect(bestTreatmentId([flu], (id) => id === 'doctor', [])).toBe('doctor');
    expect(bestTreatmentId([flu], none, [])).toBe('doctor');
  });
  it('nothing a clinic can do -> the first doable free recovery, else the first one', () => {
    expect(bestTreatmentId([permanent], all, ['walk', 'meditation'])).toBe('walk');
    expect(bestTreatmentId([], (id) => id === 'meditation', ['walk', 'meditation'])).toBe('meditation');
    expect(bestTreatmentId([], none, ['walk'])).toBe('walk');
    expect(bestTreatmentId([], all, [])).toBeNull();
  });

  it('weeks left reads the disease record', () => {
    expect(diseaseWeeksLine({ ...heart, weeksUntilDeath: 3 })).toBe('3 weeks left untreated');
    expect(diseaseWeeksLine({ ...heart, weeksUntilDeath: 1 })).toBe('1 week left untreated');
    expect(diseaseWeeksLine({ ...flu, naturalRecoveryWeeks: 1.5 })).toBe('Clears in about 2 weeks');
    expect(diseaseWeeksLine(flu)).toBeNull();
  });

  it('effects carry their sign', () => {
    expect(signedEffect(8)).toBe('+8');
    expect(signedEffect(-4)).toBe('-4');
    expect(signedEffect(0)).toBe('0');
  });
});
