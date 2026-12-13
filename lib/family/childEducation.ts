/**
 * The child sheet's Education value, in words (WLP-5).
 *
 * `ChildInfo.educationLevel` stores an enum ('none' | 'highSchool' |
 * 'university' | 'specialized'), written by the child simulation: minors aged
 * 6-17 carry 'highSchool' while they are still at school, and the adult outcome
 * is settled at 18. The sheet printed the raw value ("highSchool"), so this maps
 * it to a label, and for a minor says where they are now rather than a level
 * they have not finished.
 */
import type { ChildInfo } from '@/contexts/game/types';

export const ADULT_EDUCATION_LABEL: Record<NonNullable<ChildInfo['educationLevel']>, string> = {
  none: 'No degree',
  highSchool: 'High school',
  university: 'University',
  specialized: 'Specialist training',
};

/** School starts at 6 in the child simulation (`lib/legacy/childSimulation.ts`). */
const SCHOOL_START_AGE = 6;
const ADULT_AGE = 18;

export function childEducationLabel(child: Pick<ChildInfo, 'age' | 'educationLevel'>): string {
  const age = Number.isFinite(child.age) ? Math.floor(child.age) : 0;
  if (age < ADULT_AGE) return age >= SCHOOL_START_AGE ? 'In school' : 'Not yet in school';
  const level = child.educationLevel;
  return level && level in ADULT_EDUCATION_LABEL ? ADULT_EDUCATION_LABEL[level] : 'No degree';
}
