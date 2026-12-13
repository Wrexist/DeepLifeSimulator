/** WLP-5: the child sheet printed the stored enum ("highSchool", "specialized"). */
import { childEducationLabel } from '@/lib/family/childEducation';

describe('childEducationLabel', () => {
  it('maps every adult outcome to words', () => {
    expect(childEducationLabel({ age: 18, educationLevel: 'highSchool' })).toBe('High school');
    expect(childEducationLabel({ age: 30, educationLevel: 'university' })).toBe('University');
    expect(childEducationLabel({ age: 22, educationLevel: 'specialized' })).toBe('Specialist training');
    expect(childEducationLabel({ age: 19, educationLevel: 'none' })).toBe('No degree');
    expect(childEducationLabel({ age: 19, educationLevel: undefined })).toBe('No degree');
  });

  it('a minor reads where they are now, not a level they have not finished', () => {
    expect(childEducationLabel({ age: 3, educationLevel: 'none' })).toBe('Not yet in school');
    expect(childEducationLabel({ age: 8, educationLevel: 'highSchool' })).toBe('In school');
    expect(childEducationLabel({ age: 17.9, educationLevel: 'highSchool' })).toBe('In school');
  });

  it('never prints a camelCase enum', () => {
    for (const level of ['none', 'highSchool', 'university', 'specialized'] as const) {
      for (const age of [2, 10, 18, 40]) {
        expect(childEducationLabel({ age, educationLevel: level })).not.toMatch(/[a-z][A-Z]/);
      }
    }
  });
});
