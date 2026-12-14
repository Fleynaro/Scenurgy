import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";

/** Per-draw choice, shared by the dry sizing pass and the actual writer.
 * Never infer the geometry budget from texture tier, pixel ratio or seed. */
export interface CurveBudget {
  readonly level: number;
  readonly geometryQuality: GalleryGeometryQuality;
}

/** Explicitly ordered counts let an author keep cardinal points, mirror axes,
 * material seams and the underside of a rolling tyre on exact sample stations. */
type Stations = readonly [eco: number, standard: number, high: number, ultra: number];

/** @param writer - Current immutable build profile.
 * @param near - Close inspection counts.
 * @param mid - Lower cap once the surface is no longer in close-up.
 * @param far - Existing low-cost representation, even on an Ultra desktop.
 * @returns Steps for a continuous span only. Do not resample a creased panel,
 * inventory, number of spokes, physical hard points or collision surfaces. */
export function curveSamples(writer: CurveBudget, near: Stations, mid: Stations, far: number) {
  if (writer.level >= 2) return far;
  const counts = writer.level === 0 ? near : mid;
  const q = writer.geometryQuality;
  return q === "eco" ? counts[0] : q === "high" ? counts[2] : q === "ultra" ? counts[3] : counts[1];
}
