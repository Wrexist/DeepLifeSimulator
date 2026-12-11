import { workArtwork, allWorkArtKeys, DEFAULT_CAREER_ART, STREET_JOB_ART } from '@/lib/config/workArtwork';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { ADVANCED_CAREERS } from '@/lib/careers/advancedCareers';

/**
 * Work art is the studio-night workplace set (Stage 6, S2 §1): every key this
 * module can return must be registered in `studioNightArt`, since `lib/` can
 * only name the table by type.
 */
describe('contextual work art (studio-night)', () => {
  it('every mapped key is a registered studio-night asset', () => {
    for (const key of allWorkArtKeys()) {
      expect(studioNightArt).toHaveProperty(key);
      expect(studioNightArt[key].base).toBeTruthy();
    }
  });

  it('maps careers by title, in the brief order', () => {
    expect(workArtwork('fast_food', 'Fast Food Worker', true)).toBe('businessRestaurant');
    expect(workArtwork('chef', 'Line Cook', true)).toBe('businessRestaurant');
    expect(workArtwork('fast_food', 'Assistant Manager', true)).toBe('businessRestaurant');
    expect(workArtwork('doctor', 'Medical Intern', true)).toBe('destinationClinic');
    expect(workArtwork('nurse', 'Nursing Assistant', true)).toBe('destinationClinic');
    expect(workArtwork('janitor', 'Janitor', true)).toBe('workCleaning');
    expect(workArtwork('retail', 'Retail Associate', true)).toBe('workRetail');
    expect(workArtwork('teacher', 'Teaching Assistant', true)).toBe('destinationUniversity');
    expect(workArtwork('truck_driver', 'Delivery Driver', true)).toBe('workVehicle');
    expect(workArtwork('software', 'Engineering Manager', true)).toBe('businessAi');
    expect(workArtwork('bank', 'VP of Retail Banking', true)).toBe('businessBank');
    expect(workArtwork('accountant', 'Accounting Clerk', true)).toBe('businessBank');
    expect(workArtwork('corporate', 'Analyst', true)).toBe('businessBank');
    expect(workArtwork(undefined, 'Office Assistant', true)).toBe('businessRealestate');
    expect(workArtwork('musician', 'Street Performer', true)).toBe('destinationStudio');
    expect(workArtwork('graphic_designer', 'Junior Designer', true)).toBe('destinationStudio');
    expect(workArtwork('athlete', 'Rookie', true)).toBe('destinationGym');
  });

  it('every career has a place: unknown titles fall back to the office', () => {
    expect(workArtwork(undefined, 'Unknown career', true)).toBe(DEFAULT_CAREER_ART);
    expect(DEFAULT_CAREER_ART).toBe('businessRealestate');
    const s = createTestGameState();
    for (const c of [...s.careers, ...ADVANCED_CAREERS]) {
      for (const level of c.levels) {
        expect(studioNightArt).toHaveProperty(workArtwork(c.id, level.name, true) as string);
      }
    }
  });

  it('street jobs keep their stable ids, even when labels are translated', () => {
    expect(workArtwork('steal_from_cars', 'Hitta saker', false)).toBe('workLostItems');
    expect(workArtwork('dog_walking', 'Promenera', false)).toBe('workPetCare');
    expect(workArtwork('food_delivery', 'Leverans', false)).toBe('workDelivery');
    expect(workArtwork('hack_public_wifi', 'x', false)).toBe('workNetwork');
    expect(workArtwork('lawn_mowing', 'x', false)).toBe('workGarden');
    expect(workArtwork('tutoring', 'x', false)).toBe('workStudy');
    expect(workArtwork('recycling', 'x', false)).toBe('workRecycling');
    expect(workArtwork('wash_cars', 'x', false)).toBe('workCleaning');
    expect(workArtwork('car_theft', 'x', false)).toBe('workVehicle');
    for (const key of Object.values(STREET_JOB_ART)) expect(key.startsWith('work')).toBe(true);
  });

  it('unmapped street work gets no unrelated art', () => {
    expect(workArtwork('unknown', 'Unknown action', false)).toBeUndefined();
    expect(workArtwork('beg', 'Beg for Money', false)).toBeUndefined();
  });
});
