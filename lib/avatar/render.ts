/**
 * The one avatar render pipeline, with the art package injected.
 *
 * `VectorAvatar` and `scripts/render-avatar-figurine.mjs` both call this, so
 * the contact sheet the art is judged on is the code that ships. The DiceBear
 * style is passed in as `create` because `lib/` stays free of the ESM-only art
 * package (see the note in `./style`).
 *
 * Order matters and is fixed here:
 *   options -> paint the colours -> DiceBear -> child proportions (moves the
 *   raw art's groups) -> light and paint the fills (finds the same groups) ->
 *   frame on the head -> stand on the plinth (figure mode only).
 */
import { ageEffects } from './aging';
import { ART_ZOOM, frameArt } from './depth';
import { detailForSize, paintArt, paintStyleOptions, standOnPlinth } from './figurine';
import { applyChildProportions } from './proportions';
import { normalizeAvatar } from './random';
import { buildStyleOptions } from './style';
import type { AvatarConfig, AvatarSex } from './types';

/** Renders DiceBear options to an SVG string. */
export type CreateArt = (options: Record<string, unknown>) => string;

export interface RenderAvatarOptions {
  age: number;
  size: number;
  zoom?: number;
  /** Bust cut to the plinth with a contact shadow, instead of a portrait in a disc. */
  figure?: boolean;
  /** Unique per rendered instance: namespaces every id in the SVG. */
  uid: string;
  /** Extra DiceBear options, e.g. `{ eyes: ['closed'] }` for the blink frame. */
  extra?: Record<string, unknown>;
}

export function renderAvatarSvg(
  create: CreateArt,
  config: AvatarConfig,
  sex: AvatarSex,
  { age, size, zoom = ART_ZOOM, figure = false, uid, extra }: RenderAvatarOptions,
): string {
  const safe = normalizeAvatar(config);
  const base = { ...buildStyleOptions(safe, sex, ageEffects(age, sex)), ...extra };
  const { options, roles } = paintStyleOptions(base);
  const eyes = Array.isArray(options.eyes) ? String(options.eyes[0]) : undefined;
  const raw = applyChildProportions(create({ size, ...options }), age);
  const painted = paintArt(raw, { roles, uid, eyes, detail: detailForSize(size) });
  const framed = frameArt(painted, zoom);
  return figure ? standOnPlinth(framed, uid) : framed;
}
