import { runnelFan, type RunnelCut } from "./runnel";
import type { SitePlan } from "../../site/model";
import { mix, type SitePoint, type Stock } from "./stream";
import type { GroundSample } from "./terrain-surface";

/** Signed correction in metres at the centre of one station quad. */
export type ContourField = (column: number, row: number) => number;
const ramp = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// A reserved pad, footprint spill or landing has both cover fields
// cleared. Keep a conservative untreated collar even around artist-clear
// stations. Missing or off-map readings cannot license refinement.
function free(p: SitePlan, x: number, z: number, end: number) {
  if (Math.min(x, z) < 1 || Math.max(x, z) + end >= p.size) return false;
  for (let j = z - 1; j <= z + end; ++j)
    for (let k = x - 1; k <= x + end; ++k) {
      const t = p.tiles[j * p.size + k];
      if (!t || t.water || t.road || t.bridge || t.excluded || (!t.vegetation && !t.rock))
        return false;
    }
  return true;
}

/** @param p - Haloed terrain. @param x - Local station. @param z - Local row.
 * @param strength - Installation pressure. @param up - Grade cosine.
 * @param tint - Original sRGB dry pigment. @param patch - Signed soil variation.
 * @returns Less snow or topsoil on steep shoulders. Measure each station
 * independently, even where neighbouring quads have different diagonals.
 * The earth material and its filtered physical grain stay the same. */
export function exposedTint(
  p: SitePlan,
  x: number,
  z: number,
  strength: number,
  up: number,
  tint: number,
  patch: number,
) {
  const bare = ramp((0.96 - up) / 0.38);
  if (!bare || !free(p, x, z, 1)) return tint;
  const mineral = mix(0x2e3438, 0x675346, patch);
  return mix(tint, mineral, bare * strength * (0.82 - 0.23 * patch));
}

/** @param p - Survey or signed local field with its existing two-station halo.
 * @param strength - Installed interpolation strength, never a render option.
 * @param frame - Signed local zero and width of the retained square.
 * @returns A bounded saddle correction. Keep the original station-to-station
 * edges on every side, including edges shared with a non-refined neighbour.
 * A four-by-four stencil leaves a full station of clearance around hydraulic
 * cuts, roads, suppressed cover (including graded pads) and rim half-cells.
 * Neighbouring observers can recompute this from their halo without waiting
 * for another block, sharing mutable state or iterating the world. */
export function contourField(
  p: SitePlan,
  strength?: number,
  frame?: { readonly baseX: number; readonly baseZ: number; readonly retained: number },
): ContourField | undefined {
  if (!strength) return;
  const { size: n, tiles, cellSize: pitch } = p;
  return (x, z) => {
    if (Math.min(x, z) < 1 || Math.max(x, z) + 2 >= n) return 0;
    if (frame) {
      const gx = x + frame.baseX,
        gz = z + frame.baseZ;
      // The frontier also halves these two grid lines beyond the
      // survey corners. A fan belongs only to a complete, unsplit quad.
      if (gx === -1 || gz === -1 || gx === frame.retained - 1 || gz === frame.retained - 1)
        return 0;
      if (gx + 2 >= 0 && gz + 2 >= 0 && gx - 1 < frame.retained && gz - 1 < frame.retained)
        return 0;
    }
    const i = z * n + x,
      a = tiles[i],
      b = tiles[i + n],
      c = tiles[i + n + 1],
      d = tiles[i + 1];
    if (!a || !b || !c || !d) throw Error("Missing dry contour");
    // On a plane both diagonals already agree. Fade in the extra two
    // facets only for a visible twist and a slope. The target midpoint
    // is the bilinear one, a convex blend of the four measured heights;
    // stop early on severe artificial pins rather than levelling the hill.
    const twist = (b.y + d.y - a.y - c.y) * 0.25;
    const gain = ramp((Math.abs(twist) / pitch - 0.015) / 0.075);
    if (!gain) return 0;
    const grade =
      Math.max(Math.abs(a.y - b.y), Math.abs(b.y - c.y), Math.abs(c.y - d.y), Math.abs(d.y - a.y)) /
      pitch;
    const cross = ramp((grade - 0.2) / 0.5);
    if (!cross) return 0;
    if (!free(p, x, z, 2)) return 0;
    return Math.max(-0.19 * pitch, Math.min(0.19 * pitch, twist)) * strength * gain * cross;
  };
}

/** @param field - The same signed centre displacement as construction.
 * @param x - Fractional stationary column. @param z - Fractional stationary row.
 * @returns Exact difference from the old piecewise planar surface. Every
 * child triangle lies inside one old parent, has one centre and two unchanged
 * corners. The centre's barycentric weight is twice the nearest edge distance.
 * This is not bilinear interpolation of a jittered root. The optional
 * runnel never cuts a collar. Over a wider canopy this returns the safe
 * uncut upper envelope, NOT an alternate ground or raycast service. */
export function contourLift(field: ContourField, x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j;
  return field(i, j) * 2 * Math.min(u, v, 1 - u, 1 - v);
}

const facets = [0, 1, 2, 1, 3, 2, 3, 4, 2, 4, 0, 2];

/** @param s - Existing terrain batch. @param a - Front left. @param b - Back left.
 * @param c - Back right. @param d - Front right. @param lift - Interior correction.
 * @param incision - Optional signed fluting below steep parent sectors.
 * Keep first-use index order: the untreated five vertices and four triangles cost
 * 248 charged bytes, below the 264 bytes of the old disjoint pair. */
export function contourFan(
  s: Stock,
  a: GroundSample,
  b: GroundSample,
  c: GroundSample,
  d: GroundSample,
  lift: number,
  incision?: RunnelCut,
) {
  const centre: SitePoint = [
    (a.pos[0] + c.pos[0]) / 2,
    (a.pos[1] + c.pos[1]) / 2 + lift,
    (a.pos[2] + c.pos[2]) / 2,
  ];
  // Area-weighted normal of the fan. Opposite faces cancel the unknown
  // centre height; this is the gradient of the local bilinear target.
  const x = a.pos[1] + b.pos[1] - c.pos[1] - d.pos[1],
    y = 2 * (d.pos[0] - a.pos[0]),
    z = a.pos[1] + d.pos[1] - b.pos[1] - c.pos[1];
  const length = Math.hypot(x, y, z);
  const normal: SitePoint = [x / length, y / length, z / length];
  const tint = mix(mix(a.tint, c.tint, 0.5), mix(b.tint, d.tint, 0.5), 0.5);
  if (incision && runnelFan(s, [a, b, c, d], { pos: centre, normal, tint }, incision)) return;
  const points = [a.pos, b.pos, centre, c.pos, d.pos],
    shading = [a.normal, b.normal, normal, c.normal, d.normal],
    tints = [a.tint, b.tint, tint, c.tint, d.tint];
  if (s.mesh.indexed) {
    s.mesh.indexed(null, "ground", "earth", points, shading, tints, facets);
    return;
  }
  // Independent observation sinks can consume individual faces instead.
  for (const [u, v] of [
    [a, b],
    [b, c],
    [c, d],
    [d, a],
  ] as const)
    s.mesh.face(
      null,
      "ground",
      "earth",
      0,
      [u.pos, v.pos, centre],
      [u.normal, v.normal, normal],
      [u.tint, v.tint, tint],
    );
}
