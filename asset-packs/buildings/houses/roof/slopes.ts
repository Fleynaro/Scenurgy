import type { Draft, Finish, V } from "../draft";
import type { House } from "../parameters";
import { buildDormer, type Cut } from "./dormer";

/** One trapezoidal roof plane, possibly triangular, before dormer cuts. */
export interface Plane {
  /** Permanent side address, independent of tessellation. */ readonly id: string;
  /** Eave half-length in metres. */ readonly span: number;
  /** Ridge half-length, zero at a tip. */ readonly top: number;
  /** Horizontal run from the eave to the ridge in metres. */ readonly distance: number;
  /** Ridge height above the eave in metres. */ readonly rise: number;
  /** Vertical deck section in metres. */ readonly gauge: number;
  /** Finish of exposed fascia boards. */ readonly trim: Finish;
  /** @param u - Signed station along the eave in metres.
   * @param r - Horizontal run towards the ridge.
   * @param lift - Optional vertical offset from the underside.
   * @returns House-space position in metres. */
  readonly point: (u: number, r: number, lift?: number) => V;
}

/** Choose an approximately 36 cm exposed course measured on the incline. At large scales
 * the 36-row cap bounds detail work. This grid is shared by the dormer and the cladding.
 * @param f - Supporting plane.
 * @returns Nonzero number of whole rows. */
export function rows(f: Plane): number {
  return Math.min(36, Math.ceil(Math.hypot(f.distance, f.rise) / 0.36));
}

/**
 * Construct a supporting sheet, then apply lapped courses and raised metal or tile seams.
 * @param d - Output draft.
 * @param p - Style and weathering parameters.
 * @param f - Local plane frame and finite boundary.
 * @param cut - Optional shed opening restricted to a rectangular gable plane.
 */
export function slope(d: Draft, p: House, f: Plane, cut?: Cut): void {
  const { id, point, span, top, distance, gauge, trim } = f;
  d.group(id, "RoofSlope", point(0, distance / 2), "roof");
  const options = { parent: id };
  const deck = id + ".deck";
  const up: V = [0, 1, 0],
    down: V = [0, -1, 0];
  // Linear interpolation gives the *exact* intersection of the slanted hip edge and
  // a course at r. At a triangular tip emit one vertex, never a degenerate quad.
  const reach = (r: number) => span - (span - top) * (r / distance);

  /**
   * Each interval has at most two rectangular wings around the dormer opening.
   * @param a - Start of interval measured from the eave in metres.
   * @param b - End of interval, no farther than the ridge.
   * @param wing - Zero for intact spans. Negative and positive select the two uncut sides.
   * @param row - Optional zero-based course. A missing number emits both deck skins.
   */
  function band(a: number, b: number, wing: number, row?: number): void {
    const edge = cut?.half ?? 0;
    // For the left wing, the lower u limit still follows the roof edge, and only
    // the upper limit stops at the opening. The right wing has the opposite clip.
    const lo = (r: number) => (wing > 0 ? edge : -reach(r));
    const hi = (r: number) => (wing < 0 ? -edge : reach(r));
    const corners = (low: number, high: number): V[] => {
      const points = [point(lo(a), a, low), point(hi(a), a, low), point(hi(b), b, high)];
      if (top > 0 || b < distance) points.push(point(lo(b), b, high));
      return points;
    };
    if (row === undefined) {
      d.face(deck, "RoofDeck", "roof", up, corners(gauge, gauge), options);
      d.face(deck + ".lining", "RoofDeck", "wood", down, corners(0, 0), options);
      return;
    }
    const key = id + ".course." + String(row) + (wing === 0 ? "" : "." + String(wing));
    // Let worn courses expose the substrate. Its aperture and continuous water plane
    // survive loss of a decorative course or an omitted level of visual detail.
    if (d.random(key) < p.abandonment * 0.15) return;
    const material = d.random(key + ".weather") < p.abandonment * 0.24 ? "worn" : "roof";
    // A 38 mm exposed edge and a 3 mm upstand prevent coplanar flashing.
    const lip = gauge + 0.038;
    d.face(key, "RoofCourse", material, up, corners(lip, gauge + 0.003), options);
    const edgePoint = point(0, 0);
    const outward: V = [edgePoint[0], 0, edgePoint[2]];
    d.face(
      key,
      "RoofCourse",
      material,
      outward,
      [point(lo(a), a, gauge), point(hi(a), a, gauge), point(hi(a), a, lip), point(lo(a), a, lip)],
      options,
    );
  }
  if (cut) {
    band(0, cut.start, 0);
    band(cut.start, cut.stop, -1);
    band(cut.start, cut.stop, 1);
    band(cut.stop, distance, 0);
    buildDormer(d, p, f, cut);
  } else band(0, distance, 0);

  // A continuous eave closes the vertical deck section on every side. The modest drop
  // masks projecting rafter ends without intruding into the highest storey's openings.
  d.beam(
    id + ".fascia",
    "Fascia",
    trim,
    point(-span, 0, 0.052),
    point(span, 0, 0.052),
    0.26,
    0.11,
    options,
  );
  if (d.level === 2) return;
  d.beam(
    id + ".drip",
    "Cornice",
    "metal",
    point(-span, 0, gauge + 0.024),
    point(span, 0, gauge + 0.024),
    0.047,
    0.15,
    options,
  );
  // The opening and shed above were cut in the real supporting deck.
  // Folded metal joints are procedural at street scale; the fascia,
  // drip edge, ridge, hip irons and any chimney keep their silhouettes.
  if (d.sheetCourses) return;
  const count = rows(f);
  // Modern roofs use upright standing seams. Clay and wood roofs lap the next lower
  // course instead. A hybrid can retain the rolled pan ridges over horizontal courses.
  const sheet = Math.max(p.modern, p.scifi, p.industrial);
  if (sheet < 0.72)
    for (let i = 0; i < count; i++) {
      const a = distance * (i / count),
        b = distance * ((i + 1) / count);
      if (cut && i >= cut.first && i < cut.last) {
        band(a, b, -1, i);
        band(a, b, 1, i);
      } else band(a, b, 0, i);
    }
  if (d.level === 0 || sheet >= 0.72) {
    const tile = p.mediterranean;
    // Cap seam density so that short clipped hip ends cannot dominate a wide elevation.
    const ribs = Math.min(48, Math.ceil((2 * span) / (0.64 - 0.25 * tile)));
    const width = 0.047 + 0.051 * tile;
    for (let i = 1; i < ribs; i++) {
      if (d.level === 1 && i % 2 === 1) continue; // Keep alternating standing folds on metal roofs.
      const u = span * ((2 * i) / ribs - 1);
      const key = id + ".seam." + String(i);
      if (d.random(key) < p.abandonment * 0.28) continue;
      // Solve |u| + halfWidth <= reach(r). A rectangular face has no taper to divide by.
      const end =
        top === span
          ? distance
          : distance * Math.min(1, (span - Math.abs(u) - width / 2) / (span - top));
      const seam = (a: number, b: number) => {
        d.beam(
          key,
          "RoofSeam",
          "roof",
          point(u, a, gauge + 0.024),
          point(u, b, gauge + 0.024),
          0.075,
          width,
          options,
        );
      };
      if (cut && Math.abs(u) < cut.half + width / 2) {
        seam(0, cut.start);
        seam(cut.stop, end);
      } else seam(0, end);
    }
  }
  if (d.level !== 0) return;
  const tails = Math.ceil((2 * (span - p.overhang)) / 0.82);
  if (Math.max(p.alpine, p.russian, p.japanese, p.medieval, p.ornament) > 0.3)
    for (let i = 0; i < tails; i++) {
      const u = (span - p.overhang) * ((2 * (i + 0.5)) / tails - 1);
      d.beam(
        id + ".rafter." + String(i),
        "RafterTail",
        "beam",
        point(u, 0.04, -0.067),
        point(u, p.overhang, -0.067),
        0.14,
        0.11,
        options,
      );
    }
}

/**
 * A short duct on technical roofs and a taller masonry stack elsewhere share the same
 * perpendicular flashing collar and stepped crown. Omit the whole assembly at zero.
 * @param d - Output draft.
 * @param p - Chimney intensity, styles and weathering.
 * @param x - Centre along X on the left run, in metres.
 * @param z - Centre along Z, in metres.
 * @param y - Finished roof height at the centre excluding the small lapped seams.
 * @param k - Local dy/dx. A nonnegative value inclines the collar towards the ridge.
 */
export function chimney(d: Draft, p: House, x: number, z: number, y: number, k: number): void {
  if (p.chimney === 0) return;
  const tech = Math.max(p.modern, p.scifi, p.industrial);
  const width = 0.48 + 0.29 * p.chimney;
  const depth = width * 0.84;
  // Measure from the high corner and embed to the low corner. Neither rotation nor a
  // larger chimney can create a gap under its downhill edge.
  const low = y - (k * width) / 2 - 0.07;
  const high = y + (k * width) / 2 + 0.4 + 1.05 * p.chimney * (1 - 0.62 * tech);
  const parent = "roof.chimney";
  const finish = tech > 0.5 ? "metal" : p.classical > 0.5 ? "stone" : "brick";
  d.group(parent, "Chimney", [x, y, z], "roof");
  d.box(
    parent + ".stack",
    "ChimneyStack",
    finish,
    [x, (low + high) / 2, z],
    [width, high - low, depth],
    { parent, solid: true },
  );
  d.box(
    parent + ".crown",
    "ChimneyCrown",
    tech > 0.5 ? "metal" : "stone",
    [x, high + 0.065, z],
    [width + 0.13, 0.13, depth + 0.13],
    { parent },
  );
  if (d.level < 2) {
    // The sloping length per horizontal metre is sqrt(1+k²). The collar follows the
    // exterior instead of being a horizontal square that floats off steep roofs.
    d.box(
      parent + ".flashing",
      "ChimneyFlashing",
      "metal",
      [x, y + 0.035, z],
      [(width + 0.23) * Math.hypot(1, k), 0.074, depth + 0.23],
      { parent, rotateZ: Math.atan(k) },
    );
    d.box(
      parent + ".band",
      "ChimneyCrown",
      "dark",
      [x, high - 0.106, z],
      [width + 0.066, 0.066, depth + 0.066],
      { parent },
    );
  }
  const pot = 0.16 + 0.14 * p.chimney;
  for (const side of [-1, 1]) {
    const id = parent + ".pot." + String(side);
    if (p.abandonment > 0.75 && side > 0) continue;
    const cx = x + side * width * 0.24;
    d.box(
      id,
      "ChimneyPot",
      finish,
      [cx, high + 0.13 + pot / 2, z],
      [width * 0.32, pot, depth * 0.48],
      { parent },
    );
    if (d.level === 0)
      d.box(
        id + ".rim",
        "ChimneyCrown",
        "dark",
        [cx, high + 0.13 + pot, z],
        [width * 0.38, 0.052, depth * 0.55],
        { parent },
      );
  }
}
