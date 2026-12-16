import type { FractureHit, GalleryDamageSession } from "@scenurgy/asset-runtime";
import { witnessAperture, type Aperture } from "./aperture";

/** Bounded cosmetic stock per live ship instance, not a scoring limit. */
export const capitalApertureLimit = 3;
const pressure = 0.57;
const footprint = 0.25;
// The old 1.1 extent was a diameter-scale gouge relative to the running
// model. This conservative upper bound includes the narrower prescription.
const localLimit = 0.012 * 1.04;

/** @param sites - Previously accepted per-occurrence local cavities.
 * @param stock - Native current model, not an intact second drawing.
 * @param hit - Current exact triangle witness on that model.
 * @returns A real staged cut, or a real but non-destructive optical mark.
 * Reject merging footprints before the draft solver runs. A refused whole
 * section never disappears; its flame/smoke source never goes live. */
export function markCapital(
  sites: Aperture[],
  stock: GalleryDamageSession,
  hit: FractureHit,
) {
  const limit = stock.scale * localLimit;
  const close = sites.length >= capitalApertureLimit || sites.some(({ point, brush }) =>
    Math.hypot(
      point[0] - hit.point[0],
      point[1] - hit.point[1],
      point[2] - hit.point[2],
    ) < 1.38 * (brush + limit));
  const review: { aperture?: Aperture } = {};
  const change = stock.impact(hit, pressure, footprint, {
    retainAssembly: true,
    ...(close
      ? { contactOnly: true as const }
      : { admit(candidate) {
          if (candidate.radius > limit || candidate.removed <= 0) return false;
          const aperture = witnessAperture(candidate, hit, candidate.radius);
          if (!aperture) return false;
          review.aperture = aperture;
          return true;
        } }),
  });
  const { aperture } = review;
  if (aperture && change.changed.length) sites.push(aperture);
  return { change, aperture };
}
