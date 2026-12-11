/**
 * The Street Hustle board's presentation split (immersive Stage 6, S2 §1 W3).
 *
 * Subsistence work (begging, dumpster diving, panhandling) leads the board for
 * a broke life and is noise for a rich one: a $9M player scrolled past "Beg
 * for Money" first. Past `ODD_JOBS_FOLD_NET_WORTH` those jobs fold into one
 * "Odd jobs" disclosure. Presentation only: every job keeps its handler, its
 * gate and its pay.
 */

/** Street-job ids that are subsistence work. */
export const ODD_JOB_IDS: readonly string[] = ['beg', 'dumpster', 'panhandle'];

/** Net worth above which odd jobs fold away. */
export const ODD_JOBS_FOLD_NET_WORTH = 50_000;

export function splitOddJobs<T extends { id: string }>(jobs: readonly T[], netWorth: number): { main: T[]; odd: T[] } {
  if (!(netWorth > ODD_JOBS_FOLD_NET_WORTH)) return { main: [...jobs], odd: [] };
  return {
    main: jobs.filter((j) => !ODD_JOB_IDS.includes(j.id)),
    odd: jobs.filter((j) => ODD_JOB_IDS.includes(j.id)),
  };
}
