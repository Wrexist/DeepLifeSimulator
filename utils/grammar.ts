/**
 * Small English helpers for player-facing strings built from data.
 *
 * Two classes of visible error kept recurring where a name or a count is
 * interpolated into fixed copy: "the proud owner of a Exotic Supercar" and
 * "1 weeks remaining" / "Owned 3 property(s)". These are the one place the
 * rule lives, so call sites stop restating it (or skipping it).
 */

/**
 * `name` with the indefinite article it takes: "an Exotic Supercar",
 * "a Sedan". Decided on the first letter, which is right for every name the
 * game currently interpolates; the few English exceptions ("an hour",
 * "a unicorn") do not occur in its catalogues.
 */
export function withArticle(name: string): string {
  const trimmed = (name ?? '').trim();
  return `${takesAn(trimmed) ? 'an' : 'a'} ${trimmed}`;
}

/**
 * Whether `text` is read with "an". Words: a leading vowel letter. Numbers
 * are read aloud, so "an 80% chance", "an 8-day trial", "an 11-week wait",
 * "an 18,000 bill" take "an" and "a 10% chance" does not.
 */
function takesAn(text: string): boolean {
  if (/^\d/.test(text)) {
    if (text.startsWith('8')) return true;
    // eleven / eighteen, alone or leading a thousands group (11,000; 18000).
    const lead = /^\d+/.exec(text.replace(/,/g, ''))?.[0] ?? '';
    return /^1[18]$/.test(lead) || (/^1[18]\d{3}(\d{3})*$/.test(lead));
  }
  return /^[aeiou]/i.test(text);
}

/** `text` with its first letter upper-cased: "an Engineer role" -> "An Engineer role". */
export function capitalizeFirst(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/** The singular or plural form for `count`: plural(1, 'week') === 'week'. */
export function plural(count: number, singular: string, pluralForm: string = `${singular}s`): string {
  return Math.abs(count) === 1 ? singular : pluralForm;
}

/** `count` followed by the right form: countOf(1, 'week') === '1 week'. */
export function countOf(count: number, singular: string, pluralForm?: string): string {
  return `${count} ${plural(count, singular, pluralForm)}`;
}
