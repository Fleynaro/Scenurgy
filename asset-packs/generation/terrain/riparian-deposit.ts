import type { Context } from "../contracts";
import { fade, noise, type Knot } from "./fields";

/** Optical soil stock only. Positive signed metres are dry; no change to
 * a single water vertex, road grade, collider, shadow or authored contour.
 * Float RGB is linear albedo, never illumination.
 * @param seed - Map seed shared by every page and visual tier.
 * @param p - Existing terrain station with analytic forest, mountain and
 * water distances. Its nearest water must be a literal river or lake.
 * @param context - Resolved local programme, not the map-wide default.
 * @param reach - Existing mesoscale soil field in [-1,1].
 * @param grain - Existing ten-metre grain in [-1,1].
 * @returns A mixture of open sand/gravel and fine organic deposits where
 * there is an unpaved natural margin. No feature or polygon IDs participate. */
export function riparianDeposit(
  seed: number,
  p: Knot,
  context: Context | undefined,
  reach: number,
  grain: number,
) {
  if (
    !p.literalMargin ||
    !context ||
    context.region !== "russia" ||
    (context.era !== undefined && context.era !== "modern") ||
    context.landUse === "industrial" ||
    context.landUse === "service" ||
    (context.riverfront ?? 0) > 0 ||
    (p.riverfront ?? 0) > 0 ||
    (context.snow ?? 0) > 0 ||
    (context.winter ?? 0) > 0 ||
    p.road <= 9 ||
    p.major <= 13 ||
    p.field < 3
  )
    return;
  const moisture = context.wetness ?? 0.46;
  const cover = fade(p.forest - 2, 27) * (context.plantCover ?? 1);
  const rock = fade(p.mountain - 3, 38);
  // A broad sinuous bar widens into unwooded dry floodplain, rather than
  // painting an equal-distance stripe around every bend. The independent
  // fine branch frays only the deposit edge, not the survey geometry.
  const bar = Math.min(
    1,
    Math.max(0, 0.52 + 0.48 * reach + 0.28 * noise(seed ^ 11657, p.x + 0.32 * p.z, p.z, 24)),
  );
  const fines = Math.min(
    1,
    Math.max(0, 0.14 + 0.44 * cover + 0.49 * moisture - 0.24 * bar - 0.15 * rock),
  );
  const width = 3.0 + 9.7 * bar + 2.6 * (1 - moisture) + 1.2 * grain;
  const support = fade(p.fresh - width + 3.1, 3.1) * (1 - fade(p.fresh + 6, 3.0));
  const shoulder = (1 - fade(p.road - 9, 8)) * (1 - fade(p.major - 13, 9));
  const weight = support * shoulder * (0.81 - 0.22 * p.urbanity);
  if (weight <= 0) return;
  // Saturated mineral substrate darkens close to stage; a dry upper bench
  // can be locally sand-coloured or gravel-grey, whereas wooded margins
  // remain organically dark. No foam or fictitious reflection is baked in.
  const saturation = fade(p.fresh - 0.8 - 1.6 * moisture, 3.8);
  const gravel = Math.min(1, 0.17 + 0.63 * rock + 0.2 * bar);
  const light = (1 - 0.31 * saturation) * (1 + 0.11 * grain);
  return {
    weight,
    rgb: [
      light * ((0.39 - 0.11 * gravel) * (1 - fines) + 0.135 * fines),
      light * ((0.321 - 0.054 * gravel) * (1 - fines) + 0.139 * fines),
      light * ((0.211 + 0.025 * gravel) * (1 - fines) + 0.089 * fines),
    ],
  };
}
