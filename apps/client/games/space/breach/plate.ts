import type { FractureHit, GalleryDamageSession } from "@scenurgy/asset-runtime";
import { witnessAperture, type Aperture } from "./aperture";

/** The same presentation budget applies to worker snapshots and the scene. */
export const ventsPerHull = 3;

/** @param sites - Bounded local effect anchors, never the history of edits.
 * @param stock - Already committed native drawing; no access to mutation.
 * @param hit - Confirmed capital surface mark, absent for a collision.
 * @param radius - Nominal radius in builder units, not an authorisation.
 * Recheck nearby mouths, including those a collision could tear away.
 * A saturated scene still receives the full, unmodified drawing delta. */
export function updateVents(
  sites: Aperture[],
  stock: Pick<GalleryDamageSession, "pick">,
  hit: FractureHit | undefined,
  radius: number,
) {
  for (let i = sites.length - 1; i >= 0; i--) {
    const site = sites[i];
    if (!site) continue;
    const current = witnessAperture(stock, site, site.brush);
    if (current) sites[i] = current;
    else sites.splice(i, 1);
  }
  if (!hit || sites.length >= ventsPerHull) return;
  const mouth = witnessAperture(stock, hit, radius);
  if (!mouth || sites.some(({ point, radius: r }) =>
    Math.hypot(point[0] - hit.point[0], point[1] - hit.point[1], point[2] - hit.point[2])
      < 2 * Math.max(r, mouth.radius))) return;
  sites.push(mouth);
}
