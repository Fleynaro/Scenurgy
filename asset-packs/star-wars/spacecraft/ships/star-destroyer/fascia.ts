import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import type { Paint } from "./materials";
import type { ImperialMesh } from "./mesh";

/** Local patch winding follows two station edges from sill to lintel.
 * Each XYZ corner is in the ship's right-handed 1,600 m reference frame.
 */
export type Skin = readonly [a: Vec3, b: Vec3, c: Vec3, d: Vec3];

/** @param a - First XYZ edge endpoint. @param b - Last XYZ edge endpoint.
 * @param t - Fraction in [0,1]. @returns The affine point, still in metres.
 */
function along(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Map a normalized sub-rectangle onto an actual sloping skin. Interpolate
 * opposing edges first so each column follows its own local deck height.
 * @param skin - Parent patch in reference metres.
 * @param u - Left station fraction. @param v - Bottom height fraction.
 * @param endU - Right station fraction. @param endV - Top height fraction.
 * @returns Ordered corners suitable for either port or starboard extrusion.
 */
export function inset([a, b, c, d]: Skin, u: number, v: number, endU: number, endV: number): Skin {
  const lo = along(a, d, v),
    hi = along(a, d, endV),
    rightLo = along(b, c, v),
    rightHi = along(b, c, endV);
  return [
    along(lo, rightLo, u),
    along(lo, rightLo, endU),
    along(hi, rightHi, endU),
    along(hi, rightHi, u),
  ];
}

/** Extrude an open-backed plate. Skirts point away from the centre of the
 * rectangle, so the same construction also works on reflected station runs.
 * @param m - Active semantic owner and facade writer.
 * @param paint - Finish of the exposed face.
 * @param out - Unit outward direction in the ship frame.
 * @param base - Four contact corners on the backing surface, in metres.
 * @param depth - Positive outward offset in metres, also used for inlaid trim.
 * @param skirt - Optional side paint. Flush markings need only the outer quad.
 * @returns The outer patch on which the next strip or window can be laid.
 */
export function plate(
  m: ImperialMesh,
  paint: Paint,
  out: Vec3,
  base: Skin,
  depth: number,
  skirt?: Paint,
): Skin {
  /** @param p - Contact corner. @returns Same corner displaced along the plate normal. */
  const raise = (p: Vec3): Vec3 => [
    p[0] + depth * out[0],
    p[1] + depth * out[1],
    p[2] + depth * out[2],
  ];
  const [a, b, c, d] = base;
  const top: Skin = [raise(a), raise(b), raise(c), raise(d)];
  m.face(paint, out, ...top);
  if (skirt) {
    // A vector from each opposing edge into its mate has positive projection
    // on that mate's outward normal, even when the height varies across a bay.
    const width: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const rise: Vec3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    m.face(skirt, [-rise[0], -rise[1], -rise[2]], a, b, top[1], top[0]);
    m.face(skirt, rise, d, c, top[2], top[3]);
    m.face(skirt, [-width[0], -width[1], -width[2]], a, d, top[3], top[0]);
    m.face(skirt, width, b, c, top[2], top[1]);
  }
  return top;
}

/** Fold a narrow strip into a triangular stiffener, including both end
 * caps. A rectangular box would require ten exposed triangles. The fold
 * needs six and catches light even when seen straight down the wall normal.
 * @param m - Active wing or terrace writer.
 * @param out - Unit extrusion direction pointing out of the wall.
 * @param strip - Footprint, first edge across the fold, last edge along it.
 * @param depth - Distance to the crest above the footprint in metres.
 * @returns Nothing. Emits the two differently lit flanks and both mitres.
 */
function fold(m: ImperialMesh, out: Vec3, [a, b, c, d]: Skin, depth: number): void {
  /** @param u - First foot. @param v - Second foot. @returns An off-centre
   * ridge point. The 40/60 split makes one bright flank and one broad shade.
   */
  const crest = (u: Vec3, v: Vec3): Vec3 => [
    0.6 * u[0] + 0.4 * v[0] + depth * out[0],
    0.6 * u[1] + 0.4 * v[1] + depth * out[1],
    0.6 * u[2] + 0.4 * v[2] + depth * out[2],
  ];
  const low = crest(a, b),
    high = crest(d, c);
  m.face("pearl", out, a, low, high, d);
  m.face("ash", out, low, b, c, high);
  // The length vector is a valid outward hint for the far cap in either
  // orientation, including a horizontal channel running along a raked deck.
  m.face("steel", [a[0] - d[0], a[1] - d[1], a[2] - d[2]], a, b, low);
  m.face("slate", [d[0] - a[0], d[1] - a[1], d[2] - a[2]], d, c, high);
}

/** Fill a shadowed gallery with machinery, cross-members and rows of lamps.
 * A semantic owner represents the whole structural bay. Its separate metal
 * and emissive ranges retain the actual visible boundaries for picking.
 * @param m - Writer already bound to a terrace or command wing.
 * @param seed - Ship-wide prepared variation.
 * @param address - Distinct station and side number, independent of LOD.
 * @param out - Unit horizontal vector away from this wall.
 * @param wall - Outward rectangular or trapezoidal recess in reference metres.
 * @returns Nothing. Only the active part receives facets.
 */
export function gallery(
  m: ImperialMesh,
  seed: number,
  address: number,
  out: Vec3,
  wall: Skin,
): void {
  const [a, b] = wall;
  // Three roughly 8 m high storeys per band. A 24 m bay spans a machinery
  // rack and its inspection lane. A final short bay is distributed uniformly
  // across the run to prevent a sliver at the next change of heading.
  const columns = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 24);
  // Each run reserves 32 columns × 3 storeys × 8 samples plus a separate
  // 4-pane lighting mask per column. The longest run is under 160 m, well
  // within 32 bays. Rounding up to 1024 keeps adjacent address blocks disjoint.
  const origin = address * 1024;
  /** @param j - Boundary index from zero through columns inclusive.
   * @returns Stable horizontal fraction shared by adjacent bays. Interior
   * stations may move 20% of one pitch either way, leaving a minimum of
   * 60% in every bay. Reserve the final address block for these boundaries.
   */
  const boundary = (j: number) =>
    j === 0 || j === columns
      ? j / columns
      : (j + 0.4 * (sample(seed, origin + 32 * 28 + j) - 0.5)) / columns;
  for (let i = 0; i < columns; i++) {
    // LOD1 keeps alternating bays. LOD2 keeps the first actual light bank
    // on a broad wall and never invents lit windows over an empty gallery.
    if (m.level > 0 && i % 2 !== 0) continue;
    const id = origin + 24 * i;
    const start = boundary(i),
      pitch = boundary(i + 1) - start;
    // Adjacent pairs can share a long duct in place of two rack panels.
    // Choose the upper or lower shelf for each pair independently. The
    // remaining shelves are free to change height from one bay to the next.
    const pair = i - (i % 2),
      shared = origin + pair * 24;
    const trim = sample(seed, shared + 6) < 0.5 ? 0 : 2;
    const duct = pair + 1 < columns && sample(seed, shared + 7) < 0.65;
    // Ducts have a common 24% shelf. Ordinary breaks vary over 13..36%
    // of the gallery wall so vertical seams stop at different heights.
    const low = trim === 0 && duct ? 0.24 : 0.13 + 0.23 * sample(seed, id + 14);
    const high = trim === 2 && duct ? 0.76 : 0.87 - 0.23 * sample(seed, id + 15);
    const lit = sample(seed, id) < 0.45;
    const lightRow = sample(seed, id + 23) < 0.62 ? 1 : 2 - trim;
    if (m.level === 0 && sample(seed, id + 22) < 0.45) {
      // Short braces extend across one or two shelves. Keep their roots
      // inside the free 10% gutter alongside each equipment rack.
      const brace = inset(
        wall,
        start + 0.01 * pitch,
        0.04 + 0.35 * sample(seed, id + 8),
        start + 0.085 * pitch,
        0.96 - 0.31 * sample(seed, id + 16),
      );
      fold(m, out, brace, 2.5);
    }
    for (let row = 0; row < 3; row++) {
      const site = id + row * 8,
        lights = lit && row === lightRow;
      if (m.level > 0 && row === trim) continue;
      if (m.level === 2 && (!lights || columns === 1)) continue;
      // Interior rows share boundaries, while end shelves stop just shy
      // of the bevels. A full-density recipe still leaves a narrow gap.
      const v0 = row === 0 ? 0.02 : row === 1 ? low : high;
      const v1 = row === 0 ? low : row === 1 ? high : 0.98;
      const height = v1 - v0;
      if (row === trim && duct) {
        if (i === pair) {
          // Reverse the strip axes to turn the fold across two bays.
          // Its dark backing and bright lip cost eight triangles per pair,
          // exactly the same as two separate thin caps with their trim.
          const recess = inset(
            wall,
            start + 0.1 * pitch,
            v0 + height * 0.12,
            boundary(i + 2) - 0.1 * pitch,
            v1 - height * 0.08,
          );
          const channel = plate(m, "steel", out, recess, 0.16);
          const [p, q, r, s] = inset(channel, 0.04, 0.2, 0.96, 0.72);
          fold(m, out, [p, s, r, q], 1.8);
        }
        continue;
      }
      // Keep part of the installed plant on the cleanest ship. Filling
      // optional sites is monotone as the percentage moves from 0 to 100.
      if (!lights && sample(seed, site + 1) > 0.32 + 0.0068 * m.params.panelDensity) continue;
      const pad = inset(
        wall,
        start + pitch * 0.1,
        v0 + height * 0.09,
        start + pitch * (0.96 - 0.29 * sample(seed, site + 2)),
        v0 + height * (0.54 + 0.42 * sample(seed, site + 3)),
      );
      if (m.level === 2) {
        plate(m, "window", out, inset(pad, 0.08, 0.35, 0.92, 0.59), 0.25);
        return;
      }
      // At most two projecting racks per column in LOD0 and one in LOD1.
      // All lenses have an opaque projecting backplate. A quarter of the
      // remaining outer racks are recessed, breaking up the regular grid.
      const tint = sample(seed, site + 4);
      const flush =
        row === trim || (!lights && (m.level === 1 ? lit || row !== 1 : row !== 1 && tint < 0.25));
      const face = plate(
        m,
        lights ? "dark" : tint < 0.18 ? "plate" : tint < 0.58 ? "ash" : "steel",
        out,
        pad,
        flush ? 0.18 : 0.8 + 2.1 * sample(seed, site + 5),
        flush ? undefined : "slate",
      );
      // The glass sits 16 cm above the backing to survive depth rounding.
      // Three panes, at least one lit, use the separate occupancy mask.
      if (lights) {
        for (let pane = 0; pane < 3; pane++) {
          if (sample(seed, origin + 32 * 24 + 4 * i + pane) < 0.24 && pane !== 1) continue;
          plate(
            m,
            "window",
            out,
            inset(face, (pane + 0.18) / 3, 0.35, (pane + 0.73) / 3, 0.59),
            0.16,
          );
        }
      } else if (m.level === 0 && tint < 0.69) {
        // Offset vents and shorter silver conduits distinguish machinery
        // from the dark glass row. Narrow flat covers take only one line.
        if (tint < 0.36 && !flush) {
          for (const v of [0.24, 0.58])
            plate(m, "slate", out, inset(face, 0.12, v, 0.89, v + 0.14), 0.11);
        } else plate(m, "pearl", out, inset(face, 0.04, 0.55, 0.53 + 0.42 * tint, 0.74), 0.11);
      }
    }
  }
}
