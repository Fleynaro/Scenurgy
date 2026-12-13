import type { SurfaceRange } from "@scenurgy/asset-sdk";
import type { SitePoint } from "./stream";

/** Only an independent, unfurled Nature grass ribbon has this topology.
 * A blade's first two source vertices are its basal cross-rail. The
 * renderer can swap winding, so index 1 need not be the second foot.
 * The soil is measured at the midpoint of the actual rail after yaw and
 * scaling. Translate the WHOLE strip: no change to width, tilt, twist,
 * normals, winding, optical identity, or horizontal footprint.
 *
 * @param surface - One non-ribbed grass strip, not its central bud.
 * @param raw - Private source indices before Site page unrolling.
 * @param points - World-oriented vertices in the local survey frame.
 * @param soil - Original signed dry fan; no result beyond its collar.
 * @param base - Height of the old shared clump plane in metres. */
export function seatBlade(
  surface: SurfaceRange,
  raw: Uint16Array | Uint32Array,
  points: SitePoint[],
  soil: (x: number, z: number) => number | undefined,
  base: number,
) {
  const first = surface.firstIndex,
    start = Number(raw[first]);
  const a = points[start],
    b = points[start + 1];
  // A two- or three-segment strip has 2n+1 vertices and 2n-1 faces.
  // Verify this narrow primitive rather than interpreting an arbitrary
  // foliage slot as a group of disjoint blades.
  const count = 2 + surface.indexCount / 3;
  if (!a || !b || (count !== 5 && count !== 7)) throw Error("Unsupported grass strip");
  let seen = 0;
  for (let k = 0; k < surface.indexCount; k++) {
    const i = Number(raw[first + k]) - start;
    if (!(i >= 0 && i < count)) throw Error("Grass strip crosses a patch");
    seen |= 1 << i;
  }
  if (seen !== (1 << count) - 1) throw Error("Missing grass strip rail");
  const h = soil((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
  const left = soil(a[0], a[2]),
    right = soil(b[0], b[2]);
  if (h === undefined || left === undefined || right === undefined) return;
  // Preserve the native below-soil tuck. A twisted cross-rail may
  // otherwise just touch the plane after Float32 conversion.
  const centre = h - Math.max(base, (a[1] + b[1]) / 2 + 0.001);
  // At the apex of a crease the midpoint can touch but BOTH indexed
  // ends still float. Require a second witness at one real endpoint.
  const dy = Math.min(centre, Math.max(left - a[1], right - b[1]) - 0.001);
  if (!dy) return;
  for (let j = start; j < start + count; ++j) {
    const p = points[j];
    if (!p) throw Error("Missing grass vertex");
    points[j] = [p[0], p[1] + dy, p[2]];
  }
}
