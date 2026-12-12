/**
 * officeStage - where a politician works, as the Political Office stage art
 * (S3 §B8, Stage 7 wave D).
 *
 * S3 wants five scenes (a lectern with mic and flag for a citizen or
 * candidate, then council chamber, mayor's desk, governor's office and the
 * presidential desk). The studio-night art budget is full, so this maps the
 * office rank onto art that already exists:
 *
 *   rank 0 (Citizen / candidate)  the briefcase, clasp dark: nothing held yet
 *   rank 1-6 (any office)         the desk, its lamp lit: the seat is yours
 *
 * Pure and presentation-only: it reads the rank the screen already shows
 * (`politics.careerLevel`, 0 = Citizen ... 6 = President) and changes nothing.
 * The lit lamp keeps its own light colour (`accent.brand`); the politics hue
 * belongs to the stage's glow pool only.
 */
import type { ImageSourcePropType } from 'react-native';
import { accent } from '@/lib/config/theme';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { GlowMaskPart } from '@/components/stage/GlowMask';

export type OfficeStageArtId = 'briefcase' | 'desk';

export interface OfficeStageArt {
  id: OfficeStageArtId;
  source: ImageSourcePropType;
  masks: GlowMaskPart[];
  /** Read out: the object is content here (it says whether you hold office). */
  accessibilityLabel: string;
}

export function officeStageArt(careerLevel: number | null | undefined): OfficeStageArt {
  const rank = Number.isFinite(careerLevel) ? Math.max(0, Math.floor(careerLevel as number)) : 0;
  if (rank >= 1) {
    return {
      id: 'desk',
      source: studioNightArt.desk.base,
      masks: [{ part: 'lamp', source: studioNightArt.desk.masks.lamp, active: true, hue: accent.brand }],
      accessibilityLabel: 'Your office desk, the lamp on',
    };
  }
  return {
    id: 'briefcase',
    source: studioNightArt.briefcase.base,
    masks: [{ part: 'clasp', source: studioNightArt.briefcase.masks.clasp, active: false, hue: accent.brand }],
    accessibilityLabel: 'A campaign briefcase',
  };
}

/** The election result, read from what `runForOffice` already returns. */
export type ElectionOutcome = 'won' | 'lost' | 'refused';

/**
 * `runForOffice` returns `{ success, message }`: a win is `success`, and the
 * one failure that reached the ballot is its loss message (every other failure
 * is a gate that returned before the roll, and keeps its alert). Matching the
 * action's literal is pinned by a test that drives the real action to a loss.
 */
export function electionOutcome(result: { success: boolean; message: string }): ElectionOutcome {
  if (result.success) return 'won';
  return /^You lost the election/.test(result.message) ? 'lost' : 'refused';
}
